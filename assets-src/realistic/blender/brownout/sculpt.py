"""Sculpting with distance fields: soft shapes that melt into each other, turned into one closed mesh.

Coordinates are Blender's: metres, z up, and characters look towards -y.
"""

import math

import bpy
import numpy as np
import openvdb
from mathutils import Euler, Matrix, Vector


class Field:
    """Distances to a surface on a grid. Negative is inside."""

    def __init__(self, low, high, voxel):
        self.low = np.array(low, dtype=np.float32)
        self.voxel = voxel
        self.shape = tuple(int(math.ceil((b - a) / voxel)) + 1 for a, b in zip(low, high))
        self.values = np.full(self.shape, 1.0, dtype=np.float32)

    def like(self):
        other = Field.__new__(Field)
        other.low, other.voxel, other.shape = self.low, self.voxel, self.shape
        other.values = np.full(self.shape, 1.0, dtype=np.float32)
        return other

    def _window(self, low, high):
        first = np.floor((np.array(low) - self.low) / self.voxel).astype(int)
        last = np.ceil((np.array(high) - self.low) / self.voxel).astype(int) + 1
        first = np.maximum(first, 0)
        last = np.minimum(last, self.shape)
        if np.any(last <= first):
            return None
        axes = [self.low[i] + self.voxel * np.arange(first[i], last[i]) for i in range(3)]
        x, y, z = np.meshgrid(*[a.astype(np.float32) for a in axes], indexing="ij", sparse=True)
        return tuple(slice(a, b) for a, b in zip(first, last)), x, y, z

    def _apply(self, low, high, distance, soft, carve):
        margin = soft + 4 * self.voxel
        window = self._window(np.array(low) - margin, np.array(high) + margin)
        if window is None:
            return self
        where, x, y, z = window
        new = distance(x, y, z)
        old = self.values[where]
        if carve:
            old, new = -old, new
        if soft > 0:
            h = np.clip(0.5 + 0.5 * (old - new) / soft, 0, 1)
            mixed = old + (new - old) * h - soft * h * (1 - h)
        else:
            mixed = np.minimum(old, new)
        self.values[where] = -mixed if carve else mixed
        return self

    def ball(self, at, radii, turn=(0, 0, 0), soft=0.0, carve=False):
        """An egg with three radii, turned by degrees around x, y and z."""
        radii = np.broadcast_to(np.array(radii, dtype=np.float32), 3)
        reach = float(max(radii))
        back = _rotation(turn).transposed()

        def distance(x, y, z):
            a, b, c = _turned(back, x - at[0], y - at[1], z - at[2])
            near = np.sqrt((a / radii[0]) ** 2 + (b / radii[1]) ** 2 + (c / radii[2]) ** 2)
            slope = np.sqrt((a / radii[0] ** 2) ** 2 + (b / radii[1] ** 2) ** 2 + (c / radii[2] ** 2) ** 2)
            return near * (near - 1) / np.maximum(slope, 1e-6)

        return self._apply(np.array(at) - reach, np.array(at) + reach, distance, soft, carve)

    def limb(self, a, b, thick_a, thick_b, soft=0.0, carve=False, flat=1.0, across=(1, 0, 0)):
        """A tapered stick with round ends. `flat` below 1 makes it thinner along `across`."""
        a, b = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
        along = b - a
        length = float(np.dot(along, along)) or 1e-9
        side = np.array(Vector(across).normalized(), dtype=np.float32)
        most = max(thick_a, thick_b)

        def distance(x, y, z):
            dx, dy, dz = x - a[0], y - a[1], z - a[2]
            t = np.clip((dx * along[0] + dy * along[1] + dz * along[2]) / length, 0, 1)
            dx, dy, dz = dx - t * along[0], dy - t * along[1], dz - t * along[2]
            squared = dx * dx + dy * dy + dz * dz
            if flat != 1.0:
                aside = dx * side[0] + dy * side[1] + dz * side[2]
                squared = squared + aside * aside * (1 / (flat * flat) - 1)
            return np.sqrt(squared) - (thick_a + (thick_b - thick_a) * t)

        return self._apply(np.minimum(a, b) - most, np.maximum(a, b) + most, distance, soft, carve)

    def block(self, at, size, turn=(0, 0, 0), rounded=0.0, soft=0.0, carve=False):
        """A box with rounded edges."""
        half = np.array(size, dtype=np.float32) / 2 - rounded
        reach = float(np.linalg.norm(np.array(size))) / 2
        back = _rotation(turn).transposed()

        def distance(x, y, z):
            a, b, c = _turned(back, x - at[0], y - at[1], z - at[2])
            a, b, c = np.abs(a) - half[0], np.abs(b) - half[1], np.abs(c) - half[2]
            outside = np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2 + np.maximum(c, 0) ** 2)
            return outside + np.minimum(np.maximum(a, np.maximum(b, c)), 0) - rounded

        return self._apply(np.array(at) - reach, np.array(at) + reach, distance, soft, carve)

    def points(self):
        axes = [self.low[i] + self.voxel * np.arange(self.shape[i], dtype=np.float32) for i in range(3)]
        return np.meshgrid(*axes, indexing="ij", sparse=True)

    def sample(self, places):
        """The distance at any places, as an array."""
        at = (np.asarray(places) - self.low) / self.voxel
        at = np.clip(at, 0, np.array(self.shape) - 1.001)
        i = np.floor(at).astype(int)
        f = at - i
        total = np.zeros(len(at), dtype=np.float32)
        for corner in range(8):
            step = np.array([corner & 1, corner >> 1 & 1, corner >> 2 & 1])
            weight = np.prod(np.where(step, f, 1 - f), axis=1)
            j = i + step
            total += weight * self.values[j[:, 0], j[:, 1], j[:, 2]]
        return total

    def mesh(self, name):
        """The surface as a Blender object, facing outwards."""
        band = 4 * self.voxel
        grid = openvdb.FloatGrid(band)
        grid.copyFromArray(np.clip(self.values, -band, band).astype(np.float64))
        points, quads = grid.convertToQuads(isovalue=0.0)
        points = points * self.voxel + self.low
        # Outwards is where the distance grows.
        a, b, c = (points[quads[:, i]] for i in range(3))
        normal = np.cross(b - a, c - a)
        length = np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-12)
        middle = (a + c) / 2
        out = self.sample(middle + normal / length * self.voxel) - self.sample(middle)
        if np.mean(out > 0) < 0.5:
            quads = quads[:, ::-1]
        data = bpy.data.meshes.new(name)
        data.from_pydata(points.tolist(), [], quads.tolist())
        data.update()
        thing = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(thing)
        data.shade_smooth()
        return thing


def _rotation(degrees):
    return Euler([math.radians(d) for d in degrees], "XYZ").to_matrix()


def _turned(m: Matrix, x, y, z):
    return tuple(m[i][0] * x + m[i][1] * y + m[i][2] * z for i in range(3))


def noise(places, scale, seed=0, octaves=3):
    """Soft random values between about -1 and 1. The same places always give the same values."""
    random = np.random.default_rng(seed)
    lattice = random.uniform(-1, 1, (32, 32, 32)).astype(np.float32)
    total = np.zeros(len(places), dtype=np.float32)
    strength, size = 1.0, 1.0 / np.broadcast_to(np.array(scale, dtype=np.float32), 3)
    for octave in range(octaves):
        at = np.asarray(places) * size + octave * 7.31
        i = np.floor(at).astype(int)
        f = at - i
        f = f * f * (3 - 2 * f)
        for corner in range(8):
            step = np.array([corner & 1, corner >> 1 & 1, corner >> 2 & 1])
            weight = np.prod(np.where(step, f, 1 - f), axis=1)
            j = (i + step) % 32
            total += strength * weight * lattice[j[:, 0], j[:, 1], j[:, 2]]
        strength *= 0.5
        size = size * 2.03
    return total * 1.2


def places_of(thing):
    data = thing.data
    flat = np.empty(len(data.vertices) * 3, dtype=np.float32)
    data.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def normals_of(thing):
    data = thing.data
    flat = np.empty(len(data.vertices) * 3, dtype=np.float32)
    data.vertex_normals.foreach_get("vector", flat)
    return flat.reshape(-1, 3)


def push(thing, amount):
    """Moves every corner along its normal by its own amount."""
    moved = places_of(thing) + normals_of(thing) * np.asarray(amount)[:, None]
    thing.data.vertices.foreach_set("co", moved.astype(np.float32).ravel())
    thing.data.update()


def rgb(hexadecimal):
    """A colour as in a style sheet, as linear light."""
    value = np.array([int(hexadecimal[i : i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def mix(a, b, share):
    share = np.clip(np.asarray(share, dtype=np.float32), 0, 1)
    return a + (b - a) * (share[:, None] if share.ndim == 1 else share)


def paint(thing, colors, name="paint"):
    """One linear colour per corner of the mesh."""
    layer = thing.data.color_attributes.new(name, "FLOAT_COLOR", "POINT")
    whole = np.ones((len(colors), 4), dtype=np.float32)
    whole[:, :3] = np.clip(colors, 0, 1)
    layer.data.foreach_set("color", whole.ravel())
