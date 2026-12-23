"""Things held in the hand. Places are those of the game: x to the right, y up, z towards the muzzle."""

import bpy
import numpy as np

from . import sculpt, studio
from .sculpt import Field, mix, noise, rgb


def at(x, y, z):
    """From the game's axes to Blender's."""
    return (-x, -z, y)


class Layers:
    """One field for every substance, so each corner of the finished mesh knows what it is made of."""

    def __init__(self, low, high, voxel):
        a, b = at(*low), at(*high)
        corners = np.array([a, b])
        self.empty = Field(corners.min(axis=0), corners.max(axis=0), voxel)
        self.fields = {}

    def of(self, substance):
        return self.fields.setdefault(substance, self.empty.like())

    def box(self, substance, size, place, turn=0.0, rounded=0.0015, soft=0.0, carve=False, roll=0.0):
        """`size` is width, height and length. `turn` raises the front end, in degrees."""
        self.of(substance).block(at(*place), (size[0], size[2], size[1]), (turn, roll, 0), rounded, soft, carve)
        return self

    def rod(self, substance, a, b, thick, end=None, soft=0.0, carve=False, flat=1.0, across=(1, 0, 0)):
        self.of(substance).limb(at(*a), at(*b), thick, end or thick, soft, carve, flat, at(*across))
        return self

    def tube(self, substance, a, b, thick, soft=0.0, carve=False):
        """Like a rod, but with flat ends."""
        a, b = np.array(at(*a), dtype=np.float32), np.array(at(*b), dtype=np.float32)
        long = np.linalg.norm(b - a)
        way, middle = (b - a) / long, (a + b) / 2

        def distance(x, y, z):
            dx, dy, dz = x - middle[0], y - middle[1], z - middle[2]
            along = dx * way[0] + dy * way[1] + dz * way[2]
            around = np.sqrt(np.maximum(dx * dx + dy * dy + dz * dz - along * along, 0)) - thick
            end = np.abs(along) - long / 2
            return np.minimum(np.maximum(around, end), 0) + np.hypot(np.maximum(around, 0), np.maximum(end, 0))

        reach = long / 2 + thick
        self.of(substance)._apply(middle - reach, middle + reach, distance, soft, carve)
        return self

    def carve_all(self, draw):
        for name in list(self.fields):
            draw(self, name)
        return self

    def build(self, name, paint):
        whole = self.empty.like()
        names = list(self.fields)
        whole.values = np.minimum.reduce([self.fields[n].values for n in names])
        thing = whole.mesh(name + "-detailed")
        places = sculpt.places_of(thing)
        normal = sculpt.normals_of(thing)
        nearest = np.argmin(np.stack([self.fields[n].sample(places) for n in names]), axis=0)
        # Where a corner sticks out, its inside is thin.
        deep = 0.0028
        edge = np.clip((deep + whole.sample(places - normal * deep)) / deep * 2.2 - 0.12, 0, 1)
        colors = np.zeros((len(places), 3), dtype=np.float32)
        relief = np.zeros(len(places), dtype=np.float32)
        for index, substance in enumerate(names):
            here = nearest == index
            if not here.any():
                continue
            colors[here], relief[here] = paint(substance, places[here], normal[here], edge[here])
        sculpt.push(thing, relief)
        sculpt.paint(thing, colors)
        thing.data.materials.append(studio.painted_material("painted"))
        return thing


def substance(kind, places, normal, edge, seed=1):
    """Colour and relief of what weapons are made of."""
    broad, fine, grain = noise(places, 0.05, seed), noise(places, 0.012, seed + 1), noise(places, 0.003, seed + 2, 2)
    flat = np.zeros(len(places), dtype=np.float32)
    if kind in ("gunmetal", "dark"):
        base = rgb("#2b2e32" if kind == "gunmetal" else "#191a1c")
        color = base * (1 + 0.25 * broad + 0.2 * fine)[:, None]
        rust = np.clip(noise(places, 0.02, seed + 3) - 0.35, 0, 1) * 1.6
        color = mix(color, rgb("#5a3a24") * (1 + 0.5 * grain)[:, None], rust * 0.6)
        color = mix(color, rgb("#8d9398"), np.clip(edge * 1.5 + 0.35 * fine - 0.2, 0, 1) * 0.75)
        return color, 0.00008 * grain
    if kind == "steel":
        # Scratched along the blade, with rust that eats in from the back.
        along = noise(places * np.array([1, 0.05, 1]), 0.0025, seed + 4, 2)
        color = rgb("#7d8386") * (1 + 0.28 * along + 0.15 * broad)[:, None]
        rust = np.clip(noise(places, 0.035, seed + 5) + 0.15, 0, 1)
        color = mix(color, rgb("#5b3b26") * (1 + 0.5 * grain)[:, None], rust * 0.75)
        blood = np.clip(noise(places * np.array([1, 0.5, 1]), 0.03, seed + 6) - 0.25, 0, 1) * 1.8
        color = mix(color, rgb("#3d0c08"), np.clip(blood, 0, 0.85))
        return color, 0.0001 * along - 0.00015 * rust * np.abs(grain)
    if kind == "edge":
        along = noise(places * np.array([1, 0.05, 1]), 0.002, seed + 4, 2)
        return rgb("#c3c9cb") * (1 + 0.2 * along)[:, None], flat
    if kind == "wood":
        rings = np.sin((places[:, 2] * 900 + 6 * noise(places * np.array([1, 0.12, 1]), 0.02, seed + 7)) * 1.2)
        color = mix(rgb("#5c3d22"), rgb("#2f1c0f"), 0.5 + 0.35 * rings + 0.25 * fine)
        color = mix(color, rgb("#8a6a45"), np.clip(edge * 1.2 - 0.2 + 0.3 * fine, 0, 1) * 0.6)
        return color, 0.00012 * rings
    if kind == "brass":
        return rgb("#a07a35") * (1 + 0.25 * fine)[:, None], flat
    raise ValueError(kind)


def finish(detailed, name, count, size, roughness, metallic, reach=0.006):
    near = studio.reduced(detailed, name, count)
    studio.unwrap(near)
    color, relief = studio.bake(detailed, near, name, size, reach=reach, shade=0.6, distance=0.04)
    near.data.materials.append(studio.textured_material(name, color, relief, roughness, metallic))
    for layer in list(near.data.color_attributes):
        near.data.color_attributes.remove(layer)
    bpy.data.objects.remove(detailed)
    return near
