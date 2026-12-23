"""Models made of boxes that share one picture.

Places are the game's: x to the right, y up, z to the front, in metres. Every asset is an object in a collection of its
own, and a kit is a group of them in one GLB. Runs in Blender with or without a window, and leaves other scenes alone.
"""

import math
import os
import random

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

from . import atlas, skeleton
from .compact import compact

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
MODELS = os.path.join(ROOT, "client", "src", "assets")
SOURCES = os.path.join(ROOT, "assets-src", "blend")
SCENE = "brownout"

#: Corners of each side as signs, from the lower left, seen from outside. In the game x runs to the left for whoever
#: looks at a front.
SIDES = {
    "front": ((1, -1, 1), (-1, -1, 1), (-1, 1, 1), (1, 1, 1)),
    "back": ((-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1)),
    "right": ((1, -1, -1), (1, -1, 1), (1, 1, 1), (1, 1, -1)),
    "left": ((-1, -1, 1), (-1, -1, -1), (-1, 1, -1), (-1, 1, 1)),
    "top": ((1, 1, 1), (-1, 1, 1), (-1, 1, -1), (1, 1, -1)),
    "bottom": ((1, -1, -1), (-1, -1, -1), (-1, -1, 1), (1, -1, 1)),
}
GROUPS = {"front": "ends", "back": "ends", "left": "sides", "right": "sides", "top": "caps", "bottom": "caps"}


def at(x, y, z):
    """The same place for Blender, which counts z up and has the front at -y."""
    return (-x, -z, y)


def rgb(color):
    """As the game reads colours: the plain numbers, without turning them into linear light."""
    return tuple(int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))


def mix(a, b, share):
    a, b = rgb(a), rgb(b)
    return "#" + "".join(f"{round((p + (q - p) * share) * 255):02x}" for p, q in zip(a, b))


def shade(color, factor):
    return "#" + "".join(f"{min(255, round(p * factor * 255)):02x}" for p in rgb(color))


def turned(x=0, y=0, z=0):
    """Degrees around each axis, in the order of Babylon.js: z first, then x, then y."""
    return Matrix.Rotation(math.radians(y), 4, "Y") @ Matrix.Rotation(math.radians(x), 4, "X") @ Matrix.Rotation(math.radians(z), 4, "Z")


class Piece:
    """One asset: boxes and flat shapes, each with a tile of the atlas and a colour that tints it."""

    def __init__(self, name, density=32, seed=None):
        """`density` is how many pixels of the picture cover a metre."""
        self.name = name
        self.density = density
        self.random = random.Random(seed if seed is not None else name)
        self.quads = []
        self.solids = []
        self.frame = Matrix.Identity(4)
        self.bone = None

    # What follows is drawn moved, turned and with a bone of its own until the block ends.
    def moved(self, x=0, y=0, z=0, turn=(0, 0, 0), scale=1, matrix=None, bone=None):
        piece = self

        class Moved:
            def __enter__(self):
                self.before = (piece.frame, piece.bone)
                move = matrix or Matrix.Translation((x, y, z)) @ turned(*turn) @ Matrix.Scale(scale, 4)
                piece.frame = piece.frame @ move
                piece.bone = bone or piece.bone
                return piece

            def __exit__(self, *_):
                piece.frame, piece.bone = self.before

        return Moved()

    def box(self, tile, color, size, place=(0, 0, 0), turn=None, skip=(), fit=(), grain=None, material="blocks", density=None, bone=None, matrix=None, jitter=0.03):
        """`tile` and `color` are one for all sides, or a dict by side, "ends", "sides", "caps" or "all".

        `fit` names sides (or "all") that show their tile whole. `grain` turns the picture on the named sides.
        """
        width, height, depth = (max(s, 1e-4) for s in size)
        local = Matrix.Translation(place) @ (turned(*turn) if turn else Matrix.Identity(4))
        if matrix:
            local = matrix @ local
        world = self.frame @ local
        half = Vector((width / 2, height / 2, depth / 2))
        self.solids.append((world.inverted(), half))
        light = 1 + self.random.uniform(-jitter, jitter)
        pick = lambda choice, side, fallback: choice.get(side, choice.get(GROUPS[side], choice.get("all", fallback))) if isinstance(choice, dict) else choice
        has = lambda names, side: names == "all" or side in names or GROUPS[side] in names or "all" in names
        for side, signs in SIDES.items():
            if side in skip or GROUPS[side] in skip:
                continue
            corners = [world @ Vector((s[0] * half.x, s[1] * half.y, s[2] * half.z)) for s in signs]
            self.face(pick(tile, side, "plain"), pick(color, side, "#ffffff"), corners, fit=has(fit, side), grain=bool(grain) and has(grain, side), material=material, density=density, bone=bone, light=light, solid=len(self.solids) - 1)
        return self

    def face(self, tile, color, corners, fit=False, grain=False, material="blocks", density=None, bone=None, light=1.0, solid=None):
        """Four corners from the lower left, seen from outside. Cut up where the picture has to start again."""
        a, b, c, d = corners
        scale = self.frame.to_scale().x
        density = (density or self.density) / scale
        wide, tall = (b - a).length, (d - a).length
        spot = atlas.region(tile)
        u0, v0, u1, v1 = spot
        if fit:
            uv = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]
            self.quads.append((corners, uv, rgb(color), material, bone or self.bone, light, solid))
            return
        size = atlas.TILE
        across, up = (tall, wide) if grain else (wide, tall)
        px, py = across * density, up * density
        # Small faces show any part of the tile, so that equal parts do not look equal.
        sx = self.random.randint(0, max(0, int(size - px))) if px < size - 1 else 0
        sy = self.random.randint(0, max(0, int(size - py))) if py < size - 1 else 0
        cuts = lambda length: [0.0, *[k * size for k in range(1, math.ceil(length / size - 0.04))], length]
        xs, ys = cuts(px), cuts(py)
        for x0, x1 in zip(xs, xs[1:]):
            for y0, y1 in zip(ys, ys[1:]):
                over = lambda p, q: (p / px, q / py)
                points = [over(x0, y0), over(x1, y0), over(x1, y1), over(x0, y1)]
                w, h = min(x1 - x0, size), min(y1 - y0, size)
                texels = [(sx, sy), (sx + w, sy), (sx + w, sy + h), (sx, sy + h)]
                # Upright pictures count from the bottom, so that the foot of a wall is always the foot of its tile.
                uv = [(u0 + (u1 - u0) * s / size, v1 - (v1 - v0) * t / size) for s, t in texels]
                if grain:
                    points = [(q, p) for p, q in points]
                    points, uv = [points[0], points[3], points[2], points[1]], [uv[0], uv[3], uv[2], uv[1]]
                place = [a.lerp(b, s).lerp(d.lerp(c, s), t) for s, t in points]
                self.quads.append((place, uv, rgb(color), material, bone or self.bone, light, solid))

    def flat(self, tile, color, corners, **options):
        """A face by its corners, as plain numbers."""
        self.face(tile, color, [self.frame @ Vector(c) for c in corners], **options)
        return self

    def limb(self, tile, color, start, end, wide, deep, beyond=(0, 0), **options):
        """A box from one joint to another. `beyond` makes it longer at both ends."""
        start, end = Vector(start), Vector(end)
        way = (end - start).normalized()
        start, end = start - way * beyond[0], end + way * beyond[1]
        up = -way
        ahead = Vector((0, 0, 1)) if abs(up.z) < 0.9 else Vector((0, 1, 0))
        ahead = (ahead - up * ahead.dot(up)).normalized()
        right = up.cross(ahead)
        middle = (start + end) / 2
        matrix = Matrix.Translation(middle) @ Matrix((right, up, ahead)).transposed().to_4x4()
        return self.box(tile, color, (wide, (end - start).length, deep), matrix=matrix, **options)

    def rod(self, tile, color, start, end, thick, **options):
        return self.limb(tile, color, start, end, thick, thick, **options)

    def round(self, tile, color, width, height, place=(0, 0, 0), axis="y", steps=2, **options):
        """Something round, out of crossed boxes, as wide as a cylinder of this width."""
        x, y, z = place
        turn = {"y": (0, 0, 0), "x": (0, 0, 90), "z": (90, 0, 0)}[axis]
        with self.moved(x, y, z, turn):
            for step in range(steps):
                share = (step + 0.5) / steps * math.pi / 2
                # Slightly different heights, or the ends would flicker.
                self.box(tile, color, (width * math.cos(share), height - step * 0.004 * width, width * math.sin(share)), **options)
        return self

    # From here on it becomes a mesh.
    def _hidden(self, corners, own):
        middle = sum(corners, Vector()) / 4
        normal = (corners[1] - corners[0]).cross(corners[3] - corners[0])
        if normal.length < 1e-12:
            return True
        # The game's space is mirrored, so the normal of a face seen from outside points inwards here.
        normal = -normal.normalized() * 1e-4
        points = [c.lerp(middle, 0.02) + normal for c in corners]
        for index, (inverse, half) in enumerate(self.solids):
            if index == own:
                continue
            if all(abs(p.x) <= half.x and abs(p.y) <= half.y and abs(p.z) <= half.z for p in (inverse @ q for q in points)):
                return True
        return False

    def _buried(self, corners, own):
        """Which corners lie inside another box, where their shade says nothing about what can be seen."""
        middle = sum(corners, Vector()) / 4
        normal = -(corners[1] - corners[0]).cross(corners[3] - corners[0]).normalized() * 1e-3
        points = [c.lerp(middle, 0.03) + normal for c in corners]
        found = [False] * 4
        for index, (inverse, half) in enumerate(self.solids):
            if index == own or ((inverse @ middle) - Vector()).length > half.length + (corners[0] - middle).length:
                continue
            for which, point in enumerate(points):
                p = inverse @ point
                if abs(p.x) <= half.x and abs(p.y) <= half.y and abs(p.z) <= half.z:
                    found[which] = True
        return found

    def finish(self, collection, ao=0.5, reach=None, ground=False, rig=None, place=(0, 0, 0)):
        """Leaves out what nobody can see, bakes the shade of corners into the colours, and makes the object."""
        quads = [q for q in self.quads if not self._hidden(q[0], q[6])]
        points = [Vector(at(*c)) for q in quads for c in q[0]]
        faces = [tuple(range(i, i + 4)) for i in range(0, len(points), 4)]
        low = np.min([tuple(p) for p in points], axis=0)
        high = np.max([tuple(p) for p in points], axis=0)
        reach = reach or min(0.9, max(high - low) * 0.22)
        solid, shapes = list(points), list(faces)
        if ground:
            # A floor just under everything, for the shade where things stand on it.
            first, wide = len(solid), 3
            floor = low[2] - 0.001
            solid += [Vector((low[0] - wide, low[1] - wide, floor)), Vector((high[0] + wide, low[1] - wide, floor)), Vector((high[0] + wide, high[1] + wide, floor)), Vector((low[0] - wide, high[1] + wide, floor))]
            shapes.append((first, first + 1, first + 2, first + 3))
        tree = BVHTree.FromPolygons(solid, shapes)
        colors = []
        rays = _rays()
        for index, (corners, uv, color, material, bone, light, box) in enumerate(quads):
            own = points[index * 4 : index * 4 + 4]
            middle = sum(own, Vector()) / 4
            normal = (own[1] - own[0]).cross(own[3] - own[0]).normalized()
            side = (own[1] - own[0]).normalized()
            up = normal.cross(side)
            if material != "blocks" or not ao:
                colors += [(*color, 1)] * 4
                continue
            blocks = []
            for corner in own:
                start = corner.lerp(middle, 0.06) + normal * reach * 0.01
                blocked = 0.0
                for x, y, z in rays:
                    hit = tree.ray_cast(start, side * x + up * y + normal * z, reach)
                    if hit[0] is not None:
                        blocked += 1 - 0.6 * hit[3] / reach
                blocks.append(min(1, 1.5 * blocked / len(rays)))
            buried = self._buried(corners, box)
            seen = [b for b, hidden in zip(blocks, buried) if not hidden] or [min(blocks)]
            for b, hidden in zip(blocks, buried):
                # A little darker still, because something does stand there.
                b = min(1, sum(seen) / len(seen) + 0.25) if hidden else b
                dark = light * (1 - ao * b)
                colors.append((*[min(1.0, c * dark) for c in color], 1))
        data = bpy.data.meshes.new(self.name)
        data.from_pydata([tuple(p) for p in points], [], faces)
        layer = data.uv_layers.new(name="UVMap")
        inset = 0.12 / atlas.SIZE
        flat = []
        for _, uv, *_ in quads:
            mu, mv = sum(u for u, _ in uv) / 4, sum(v for _, v in uv) / 4
            for u, v in uv:
                u += math.copysign(inset, mu - u) if abs(mu - u) > inset else 0
                v += math.copysign(inset, mv - v) if abs(mv - v) > inset else 0
                flat += [u, 1 - v]
        layer.data.foreach_set("uv", np.array(flat, dtype=np.float32))
        paint = data.color_attributes.new("shade", "FLOAT_COLOR", "CORNER")
        paint.data.foreach_set("color", np.array(colors, dtype=np.float32).ravel())
        names = sorted({q[3] for q in quads})
        for name in names:
            data.materials.append(material_named(name))
        data.polygons.foreach_set("material_index", [names.index(q[3]) for q in quads])
        data.update()
        thing = bpy.data.objects.new(self.name, data)
        collection.objects.link(thing)
        if rig:
            for bone in rig.data.bones:
                thing.vertex_groups.new(name=bone.name)
            for index, quad in enumerate(quads):
                if quad[4] is None:
                    raise ValueError(f"{self.name} has a face without a bone")
                thing.vertex_groups[quad[4]].add(range(index * 4, index * 4 + 4), 1, "REPLACE")
            thing.parent = rig
            thing.modifiers.new("rig", "ARMATURE").object = rig
        else:
            thing.location = at(*place)
        return thing


def _rays(count=14):
    """Directions spread over the half space in front of a face."""
    found = []
    for index in range(count):
        height = 0.12 + 0.86 * (index + 0.5) / count
        angle = index * 2.39996
        flat = math.sqrt(1 - height * height)
        found.append((math.cos(angle) * flat, math.sin(angle) * flat, height))
    return found


def material_named(name):
    """`blocks` shows the atlas, tinted by the colours of the corners. The rest shines; see the game's kits.ts."""
    found = bpy.data.materials.get(name)
    if found:
        return found
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 1
    picture = nodes.new("ShaderNodeTexImage")
    picture.image = atlas.image()
    picture.interpolation = "Closest"
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "shade"
    # The colours are screen values, and Blender expects light.
    light = nodes.new("ShaderNodeGamma")
    light.inputs["Gamma"].default_value = 2.2
    both = nodes.new("ShaderNodeVectorMath")
    both.operation = "MULTIPLY"
    links.new(paint.outputs["Color"], light.inputs["Color"])
    links.new(light.outputs["Color"], both.inputs[0])
    links.new(picture.outputs["Color"], both.inputs[1])
    links.new(both.outputs["Vector"], shader.inputs["Base Color"])
    if name != "blocks":
        links.new(both.outputs["Vector"], shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = 3
    return material


class Kit:
    """Builds the assets of one GLB in the scene "brownout", in a row, and writes both files."""

    def __init__(self, path):
        #: Such as "weapons/weapons".
        self.path = path
        self.name = os.path.basename(path)
        self.things = []
        self.rig = None
        self.cursor = 0.0
        scene = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
        scene.render.fps = 30
        if bpy.context.window:
            bpy.context.window.scene = scene
        self.scene = scene
        clear(scene)
        self.collection = bpy.data.collections.new(self.name)
        scene.collection.children.link(self.collection)

    def rigged(self, bones):
        """Everything added from here on moves with a skeleton."""
        self.rig = skeleton.skeleton(self.collection, bones)
        return self.rig

    def add(self, piece, row=True, **options):
        inside = bpy.data.collections.new(piece.name)
        self.collection.children.link(inside)
        thing = piece.finish(inside, rig=self.rig, **options)
        if row and not self.rig:
            wide = max(v.co.x for v in thing.data.vertices) - min(v.co.x for v in thing.data.vertices)
            thing.location.x = -(self.cursor + wide / 2)
            self.cursor += wide * 1.12 + 0.05
        self.things.append(thing)
        return thing

    def export(self, normals=False):
        """Without normals the file is a third smaller; the game works them out, as every face is flat."""
        target = os.path.join(MODELS, self.path + ".glb")
        os.makedirs(os.path.dirname(target), exist_ok=True)
        clips = self.rig is not None
        if clips:
            skeleton.rest(self.rig)
        with bpy.context.temp_override(scene=self.scene, view_layer=self.scene.view_layers[0]):
            layer = self.scene.view_layers[0]
            for thing in self.scene.objects:
                thing.select_set(True, view_layer=layer)
            layer.objects.active = self.rig or self.things[0]
            bpy.ops.export_scene.gltf(
                filepath=target,
                export_format="GLB",
                use_selection=True,
                use_active_scene=True,
                export_yup=True,
                export_apply=False,
                export_image_format="NONE",
                export_texcoords=True,
                export_normals=normals or clips,
                export_animations=clips,
                export_animation_mode="ACTIONS",
                export_force_sampling=True,
                export_optimize_animation_size=True,
                export_skins=clips,
                export_all_influences=False,
                export_tangents=False,
                export_vertex_color="ACTIVE",
            )
        compact(target)
        source = os.path.join(SOURCES, self.path + ".blend")
        os.makedirs(os.path.dirname(source), exist_ok=True)
        atlas.image().pack()
        actions = {a for a in bpy.data.actions if a.get("brownout")} if clips else set()
        bpy.data.libraries.write(source, {self.scene, *actions}, compress=True)
        faces = sum(len(t.data.polygons) for t in self.things)
        print(f"wrote {self.path}: {os.path.getsize(target) // 1024} KB, {len(self.things)} assets, {faces * 2} triangles")


def clear(scene):
    """Removes what an earlier kit left in our own scene, and nothing else."""
    for thing in list(scene.objects):
        data = thing.data
        bpy.data.objects.remove(thing)
        if data and data.users == 0:
            {bpy.types.Mesh: bpy.data.meshes, bpy.types.Armature: bpy.data.armatures, bpy.types.Camera: bpy.data.cameras}.get(type(data), bpy.data.lights if isinstance(data, bpy.types.Light) else bpy.data.meshes).remove(data)

    def drop(collection):
        for child in list(collection.children):
            drop(child)
            bpy.data.collections.remove(child)

    drop(scene.collection)
    for action in list(bpy.data.actions):
        if action.get("brownout"):
            bpy.data.actions.remove(action)
