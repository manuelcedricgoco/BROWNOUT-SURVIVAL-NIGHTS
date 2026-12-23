"""A small provincial house: plastered blocks, louvred windows and a rusty iron roof. 8 by 8 metres, walls of 4."""

import bpy
import numpy as np

from brownout import held, sculpt, studio, surfaces
from brownout.building import Building
from brownout.sculpt import mix, noise, rgb

HALF, WALL, RIDGE, EAVES = 4.0, 4.0, 1.9, 0.45
# Left, right, bottom and top of each piece, in metres in front of the camera that paints them.
WINDOW = (0.05, 1.45, 0.0, 1.3)
DOOR = (-1.15, -0.05, 0.0, 2.2)
PLANK = (0.05, 1.45, 1.4, 1.6)
SHEET = (-1.2, 1.5, -0.02, 2.68)


def fittings():
    """Door, window and boards, sculpted and painted onto flat pieces that share one picture."""
    g = held.Layers((-1.18, -0.02, -0.08), (1.48, 2.24, 0.08), 0.0055)
    a, b, c, d = WINDOW
    for x in (a + 0.045, (a + b) / 2, b - 0.045):
        g.box("frame", (0.09, d - c, 0.11), (x, (c + d) / 2, 0), rounded=0.008)
    for y in (c + 0.045, d - 0.045):
        g.box("frame", (b - a, 0.09, 0.11), ((a + b) / 2, y, 0), rounded=0.008)
    g.box("dark", (b - a, d - c, 0.02), ((a + b) / 2, (c + d) / 2, -0.06))
    middle = (a + b) / 2
    for pane, (left, right) in enumerate(((a + 0.09, middle - 0.045), (middle + 0.045, b - 0.09))):
        for index in range(10):
            if (pane, index) in ((0, 3), (1, 7), (1, 8)):
                continue
            tilt = 38 + (17 if (pane * 7 + index * 5) % 6 == 0 else 0)
            g.box("glass", (right - left, 0.115, 0.007), ((left + right) / 2, c + 0.145 + index * 0.112, -0.012), turn=tilt, rounded=0.002)
    a, b, c, d = DOOR
    for x in (a + 0.05, b - 0.05):
        g.box("frame", (0.1, d - c, 0.11), (x, (c + d) / 2, 0), rounded=0.008)
    g.box("frame", (b - a, 0.1, 0.11), ((a + b) / 2, d - 0.05, 0), rounded=0.008)
    planks = 6
    wide = (b - a - 0.2) / planks
    for index in range(planks):
        g.box("wood", (wide - 0.006, d - c - 0.12, 0.03), (a + 0.1 + wide * (index + 0.5), (c + d) / 2 - 0.05, -0.015 + 0.004 * (index % 3)), rounded=0.005)
    g.box("dark", (b - a, d - c, 0.02), ((a + b) / 2, (c + d) / 2, -0.055))
    for y in (0.3, 1.05, 1.85):
        g.box("wood", (b - a - 0.21, 0.13, 0.025), ((a + b) / 2, y, 0.012), rounded=0.005)
    g.rod("metal", (b - 0.17, 0.98, 0.02), (b - 0.17, 0.98, 0.055), 0.026)
    g.box("metal", (0.06, 0.16, 0.012), (b - 0.17, 0.99, 0.028), rounded=0.003)
    a, b, c, d = PLANK
    g.box("wood", (b - a + 0.04, (d - c) / 2 - 0.004, 0.03), ((a + b) / 2, c + (d - c) * 0.25, 0), rounded=0.004)
    g.box("wood", (b - a + 0.04, (d - c) / 2 - 0.004, 0.03), ((a + b) / 2, c + (d - c) * 0.75, 0.004), rounded=0.004)

    def paint(kind, places, normal, edge):
        fine, grain = noise(places, 0.06, 5), noise(places, 0.012, 6, 2)
        along = noise(places * np.array([1, 1, 0.07]), 0.014, 7, 2)
        level = noise(places * np.array([0.07, 1, 1]), 0.014, 8, 2)
        flat = np.where((places[:, 2] > 1.38) & (places[:, 0] < -0.04), True, False)
        lines = np.where(flat, level, along)
        damp = np.clip(1 - places[:, 2] / 0.35, 0, 1) * (places[:, 0] > 0.04)
        if kind == "glass":
            color = rgb("#4c5a5b") * (1 + 0.35 * fine)[:, None]
            return mix(color, rgb("#8c8878"), np.clip(noise(places, 0.1, 9) + 0.2, 0, 1) * 0.6), 0 * fine
        if kind == "dark":
            return np.tile(rgb("#0d0e0f"), (len(places), 1)), 0 * fine
        if kind == "metal":
            return mix(rgb("#6b5c44"), rgb("#4a2c18"), np.clip(fine + 0.4, 0, 1)), 0.0003 * grain
        base = rgb("#6f5a41") if kind == "wood" else rgb("#8f9a90")
        color = base * (1 + 0.3 * lines + 0.16 * fine)[:, None]
        # Paint that flakes off the frames.
        if kind == "frame":
            color = mix(color, rgb("#5b4833") * (1 + 0.4 * lines)[:, None], np.clip((noise(places, 0.07, 10) + 0.5 * edge - 0.25) * 4, 0, 1))
        color = mix(color, rgb("#2a231a"), np.clip(damp + 0.5 * fine * damp, 0, 1) * 0.8)
        return color, 0.0009 * lines + 0.0003 * grain

    detailed = g.build("fittings", paint)
    data = bpy.data.meshes.new("flat")
    points, faces = [], []
    for a, b, c, d in (WINDOW, DOOR, PLANK):
        first = len(points)
        points += [held.at(x, y, 0.0) for x, y in ((a, c), (b, c), (b, d), (a, d))]
        faces.append((first + 3, first + 2, first + 1, first))
    data.from_pydata(points, [], faces)
    layer = data.uv_layers.new(name="UVMap")
    for loop in data.loops:
        point = points[loop.vertex_index]
        layer.data[loop.index].uv = place(-point[0], point[2])
    flat = bpy.data.objects.new("flat", data)
    bpy.context.collection.objects.link(flat)
    color, relief = studio.bake(detailed, flat, "fittings", 512, reach=0.09, shade=0.85, distance=0.12)
    for thing in (detailed, flat):
        bpy.data.objects.remove(thing)
    return color, relief


def place(x, y):
    """Where something in front of the camera is in the picture."""
    a, b, c, d = SHEET
    return ((x - a) / (b - a), (y - c) / (d - c))


def piece(rectangle):
    a, b, c, d = rectangle
    return [place(a, c), place(b, c), place(b, d), place(a, d)]


def draw():
    house = Building({"walls": (5.2, 5.2), "roof": (1.25, 2.6), "fittings": (1.4, 1.4), "power-light": (1, 1)})
    foot, bright, under = 0.58, 1.0, 0.66

    def shade(y):
        # Mud splashed up from the ground, and the shade of the eaves.
        level = foot if y < 0.3 else under if y > WALL - 0.2 else bright
        return (level, level * (0.94 if y < 0.3 else 1), level * (0.86 if y < 0.3 else 1), 1)

    window = lambda middle: (middle - 0.7, middle + 0.7, 1.25, 2.55)
    door = (3.45, 4.55, 0.02, 2.22)
    walls = [
        ((-HALF, HALF), (HALF, HALF), [window(1.55), door, window(6.45)], (2,)),
        ((HALF, HALF), (HALF, -HALF), [window(2.1), window(5.9)], (0,)),
        ((HALF, -HALF), (-HALF, -HALF), [window(2.1), window(5.9)], (1,)),
        ((-HALF, -HALF), (-HALF, HALF), [window(2.1), window(5.9)], ()),
    ]
    for start, end, holes, lit in walls:
        at_wall = house.wall("walls", start, end, 0.0, WALL, holes, shade, deep=0.12)
        for index, (a, b, c, d) in enumerate(holes):
            corners = lambda back: [at_wall(a, c, back), at_wall(b, c, back), at_wall(b, d, back), at_wall(a, d, back)]
            if index not in lit:
                house.quad("fittings", corners(0.1), uv=piece(DOOR if c < 0.5 else WINDOW))
                continue
            # Someone left the light on. It goes out with the power.
            house.quad("power-light", corners(0.115), shade=(1, 0.77, 0.47, 1))
            for step in range(8):
                x = a + 0.03 + (b - a - 0.06) * step / 7
                bar(house, at_wall, x - 0.014, x + 0.014, c, d)
            for y in (c, (c + d) / 2 - 0.03, d - 0.06):
                bar(house, at_wall, a, b, y, y + 0.06, 0.05)
    # Posts at the corners, a beam under the roof and a sill below each window.
    for x in (-1, 1):
        for z in (-1, 1):
            low = (min(x * 3.78, x * 4.05), 0, min(z * 3.78, z * 4.05))
            high = (max(x * 3.78, x * 4.05), WALL, max(z * 3.78, z * 4.05))
            house.box("walls", low, high, shade=(0.82, 0.8, 0.76, 1), skip=("up", "down"))
    house.box("walls", (-4.06, 3.62, -4.06), (4.06, 3.86, 4.06), shade=(0.7, 0.68, 0.64, 1), skip=("up",))
    roof(house)
    return house


def bar(house, at_wall, a, b, c, d, back=0.07):
    corners = [at_wall(a, c, back), at_wall(b, c, back), at_wall(b, d, back), at_wall(a, d, back)]
    house.quad("fittings", corners, uv=piece(PLANK), shade=(0.6, 0.6, 0.6, 1))


def roof(house):
    out, top = HALF + EAVES, WALL + RIDGE
    low = WALL - EAVES * RIDGE / HALF * 0.55
    thick = 0.07
    dim, light = (0.5, 0.5, 0.5, 1), (1, 1, 1, 1)
    for side in (1, -1):
        eave, x = side * out, side * out
        # From the left to the right for someone who stands in front of this slope.
        upper = [(-x, low, eave), (x, low, eave), (x, top, 0), (-x, top, 0)]
        house.quad("roof", upper, uv=slope(out, top - low))
        lower = [(x, low - thick, eave), (-x, low - thick, eave), (-x, top - thick, 0), (x, top - thick, 0)]
        house.quad("roof", lower, uv=slope(out, top - low), shade=dim)
        house.quad("fittings", [(-x, low - 0.2, eave), (x, low - 0.2, eave), (x, low + 0.01, eave), (-x, low + 0.01, eave)], uv=along(2 * out))
        # Gable: a triangle of wall with a board along its slopes.
        end = side * HALF
        house.quad("walls", [(end, WALL, side * HALF), (end, WALL, -side * HALF), (end, WALL + RIDGE * 0.96, 0)], shade=[(0.75, 0.74, 0.7, 1)] * 2 + [(0.6, 0.59, 0.56, 1)])
        edge = side * out
        for front in (1, -1):
            a, b = (edge, low, front * side * out), (edge, top, 0)
            drop = lambda p: (p[0], p[1] - 0.2, p[2])
            corners = [drop(a), drop(b), b, a] if front > 0 else [drop(b), drop(a), a, b]
            house.quad("fittings", corners, uv=along(out))
    house.box("roof", (-out, top - 0.05, -0.16), (out, top + 0.035, 0.16), shade=(0.75, 0.75, 0.75, 1))
    # A sheet of iron over the door, on two struts.
    a, b = (2.38, HALF), (2.72, HALF)
    for face, tone in ((1, light), (-1, dim)):
        corners = [(-0.95, 2.4, HALF + 0.85), (0.95, 2.4, HALF + 0.85), (0.95, 2.78, HALF), (-0.95, 2.78, HALF)]
        lift = 0.0 if face > 0 else -0.03
        corners = [(x, y + lift, z) for x, y, z in corners]
        uv = [(0, 0), (1.5, 0), (1.5, 0.36), (0, 0.36)]
        house.quad("roof", corners if face > 0 else corners[::-1], uv=uv, shade=tone)
    for x in (-0.86, 0.82):
        house.quad("fittings", [(x, 2.0, HALF), (x + 0.05, 2.0, HALF), (x + 0.05, 2.4, HALF + 0.78), (x, 2.4, HALF + 0.78)][::-1], uv=piece(PLANK))
        house.quad("fittings", [(x, 2.05, HALF), (x + 0.05, 2.05, HALF), (x + 0.05, 2.45, HALF + 0.78), (x, 2.45, HALF + 0.78)], uv=piece(PLANK))


def slope(out, high):
    long = np.hypot(out, high)
    wide = 2 * out / 1.25
    return [(0, 0), (wide, 0), (wide, long / 2.6), (0, long / 2.6)]


def along(length):
    """A board of any length: only the picture of one plank, stretched."""
    return piece(PLANK)


def materials():
    made = {}
    for name, paint, rough, metal in (("walls", surfaces.plaster, 0.95, 0.0), ("roof", surfaces.corrugated, 0.62, 0.5)):
        color, relief = paint()
        made[name] = studio.textured_material(name, surfaces.picture(f"{name}-color", color), surfaces.picture(f"{name}-normal", relief, color=False), rough, metal)
    color, relief = fittings()
    made["fittings"] = studio.textured_material("fittings", color, relief, 0.8, 0.0)
    light = made["power-light"] = bpy.data.materials.new("power-light")
    light.use_nodes = True
    light.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    light.use_backface_culling = True
    return made


def build():
    studio.start()
    house = draw().objects("house", materials())
    studio.export("buildings/house.glb", (house,))
    show_shades(house)
    studio.picture("house-a", (0, 1.6, 2.4), 13.5, angle=28, height=0.12, size=(640, 480), lens=35)
    studio.picture("house-b", (0, 0, 2.4), 13.5, angle=215, height=0.5, size=(640, 480), lens=35)
    studio.picture("house-c", (1.4, -4, 1.7), 4.2, angle=15, height=0.0, size=(640, 480), lens=30)


def show_shades(thing):
    """Blender ignores the shades of the corners, so its own pictures need them mixed in."""
    for material in thing.data.materials:
        nodes, links = material.node_tree.nodes, material.node_tree.links
        shader = nodes["Principled BSDF"]
        source = shader.inputs["Base Color"].links[0].from_socket if shader.inputs["Base Color"].links else None
        shade = nodes.new("ShaderNodeVertexColor")
        shade.layer_name = "shade"
        multiply = nodes.new("ShaderNodeVectorMath")
        multiply.operation = "MULTIPLY"
        if source:
            links.new(source, multiply.inputs[0])
        else:
            multiply.inputs[0].default_value = (1, 1, 1)
        links.new(shade.outputs["Color"], multiply.inputs[1])
        links.new(multiply.outputs[0], shader.inputs["Base Color"])
