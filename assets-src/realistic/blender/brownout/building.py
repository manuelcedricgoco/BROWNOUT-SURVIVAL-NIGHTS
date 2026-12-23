"""Buildings out of flat pieces with pictures that repeat. Places are the game's: x right, y up, z to the front."""

import bpy
import numpy as np

from .held import at


class Building:
    """Collects faces per material. Corners run clockwise when seen from outside, as the game has x to the left there."""

    def __init__(self, scales):
        #: Metres that one repeat of each material's picture covers, across and up.
        self.scales = scales
        self.faces = {name: [] for name in scales}

    def quad(self, material, corners, uv=None, shade=(1, 1, 1, 1)):
        corners = [np.array(c, dtype=float) for c in corners]
        if uv is None:
            wide, tall = self.scales[material]
            across = corners[1] - corners[0]
            across /= np.linalg.norm(across)
            normal = np.cross(across, corners[2] - corners[0])
            up = np.cross(normal / np.linalg.norm(normal), across)
            # From one common point, so pictures run on over neighbouring faces.
            uv = [(np.dot(c, across) / wide, np.dot(c, up) / tall) for c in corners]
        self.faces[material].append((corners, uv, shade))

    def box(self, material, low, high, uv=None, shade=(1, 1, 1, 1), skip=()):
        """`skip` names sides nobody sees: left, right, down, up, back, front."""
        (a, b, c), (d, e, f) = low, high
        sides = {
            "front": [(a, b, f), (d, b, f), (d, e, f), (a, e, f)],
            "back": [(d, b, c), (a, b, c), (a, e, c), (d, e, c)],
            "right": [(d, b, f), (d, b, c), (d, e, c), (d, e, f)],
            "left": [(a, b, c), (a, b, f), (a, e, f), (a, e, c)],
            "up": [(a, e, f), (d, e, f), (d, e, c), (a, e, c)],
            "down": [(a, b, c), (d, b, c), (d, b, f), (a, b, f)],
        }
        for name, corners in sides.items():
            if name not in skip:
                self.quad(material, corners, uv, shade)

    def wall(self, material, start, end, low, high, holes, shade, deep=0.1):
        """From `start` to `end` as (x, z), left to right from outside, with holes as (from, to, bottom, top)."""
        start, end = np.array(start, dtype=float), np.array(end, dtype=float)
        length = np.linalg.norm(end - start)
        way = (end - start) / length
        # The inside is to the left of the way, seen from above with z towards the front.
        inside = np.array([way[1], -way[0]])
        place = lambda along, y, back=0.0: (*(start + way * along + inside * back)[[0]], y, (start + way * along + inside * back)[1])
        across = sorted({0.0, length, *(h[0] for h in holes), *(h[1] for h in holes)})
        rows = sorted({low, high, *(h[2] for h in holes), *(h[3] for h in holes), low + 0.6, high - 0.5})
        rows = [r for r in rows if low <= r <= high]
        for a, b in zip(across, across[1:]):
            for c, d in zip(rows, rows[1:]):
                if any(h[0] <= a and b <= h[1] and h[2] <= c and d <= h[3] for h in holes):
                    continue
                corners = [place(a, c), place(b, c), place(b, d), place(a, d)]
                self.quad(material, corners, shade=[shade(p[1]) for p in corners])
        for a, b, c, d in holes:
            for one, two in (((a, c), (a, d)), ((a, d), (b, d)), ((b, d), (b, c)), ((b, c), (a, c))):
                corners = [place(*one), place(*two), place(*two, deep), place(*one, deep)]
                self.quad(material, corners, shade=[(0.62, 0.6, 0.57, 1)] * 4)
        return lambda along, y, back=0.0: place(along, y, back)

    def objects(self, name, materials):
        """One mesh with a slot for each material."""
        points, faces, uvs, shades, slots = [], [], [], [], []
        for slot, material in enumerate(self.faces):
            for corners, uv, shade in self.faces[material]:
                first = len(points)
                points += [at(*c) for c in reversed(corners)]
                faces.append(tuple(range(first, first + len(corners))))
                uvs += reversed(uv)
                shades += reversed(shade) if isinstance(shade[0], (tuple, list)) else [shade] * len(corners)
                slots.append(slot)
        data = bpy.data.meshes.new(name)
        data.from_pydata(points, [], faces)
        layer = data.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", np.array(uvs, dtype=np.float32).ravel())
        color = data.color_attributes.new("shade", "FLOAT_COLOR", "CORNER")
        color.data.foreach_set("color", np.array(shades, dtype=np.float32).ravel())
        for material in self.faces:
            data.materials.append(materials[material])
        data.polygons.foreach_set("material_index", slots)
        data.update()
        thing = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(thing)
        return thing
