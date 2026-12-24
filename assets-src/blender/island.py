"""What makes the island: mountains, the Bulwark, other trees, and what stands alone. `island:island` and `island:sights`."""

import math

from blocky.kit import shade
from blocky.town import build_kits

TOWNS = ("dalisay", "habagat", "ulap", "hiraya", "tanglaw", "abuhan", "kalawang")
#: Colours of the plains, the highlands and the ash: what grows on top, and the rock below.
TOPS = (("turf", "#8fa060"), ("turf", "#6d8a5a"), ("earth", "#8d8a86"), ("stone", "#4a4542"))
ROCKS = ("#a89a80", "#8f958c", "#6d6965")


def build(only=None):
    flat = {"ao": 0, "ground": False}
    rock = {"ao": 0.55, "reach": 1.2, "ground": False}
    grown = {"ao": 0.6, "reach": 1.4, "ground": False}
    build_kits(KITS, only, cliffTop=flat, cliffFace=rock, bulwarkPanel={"ao": 0.4, "reach": 0.8}, boulder={"ao": 0.6, "reach": 1.2}, pine=grown, deadTree=grown, wayBoard=flat)


def cliff_top(p, w, h, d, look):
    """The upper side of a square of mountain, at 0 and below it. All of them are joined, so nothing may stick out."""
    tile, color = TOPS[look]
    p.box({"top": tile, "all": tile}, {"top": color, "all": shade(color, 0.86)}, (w, 0.55, d), (0, -0.275, 0), skip=("bottom",), density=8)
    if look == 3:
        # What is left of the last eruption still glows.
        for x, z, wide, deep, turn in ((0, 0, 3.4, 2.2, 20), (1.9, 1.7, 1.8, 1.0, 70), (-2.2, -1.6, 2.0, 0.8, 130), (-1.6, 2.4, 0.9, 1.4, 10)):
            p.box("roots", "#ff7a2a", (wide, 0.06, deep), (x, 0.0, z), turn=(0, turn, 0), skip=("bottom",), material="glow", density=10)
            p.box("roots", "#ffc04a", (wide * 0.5, 0.08, deep * 0.45), (x, 0.0, z), turn=(0, turn, 0), skip=("bottom",), material="glow", density=10)
        return
    if look == 2:
        for x, z, s in ((-2.4, 1.6, 0.9), (2.1, -2.3, 0.7), (1.2, 2.6, 0.5)):
            p.box("stone", "#77736d", (s, s * 0.5, s * 0.8), (x, s * 0.12, z), turn=(0, x * 40, 5), skip=("bottom",), density=12)
        return
    for x, z, s in ((-2.3, 1.9, 1.0), (2.5, -1.6, 0.8)):
        p.box("stone", ROCKS[look], (s, s * 0.6, s * 0.8), (x, s * 0.1, z), turn=(0, x * 30, 6), skip=("bottom",), density=12)
    for i, (x, z) in enumerate(((1.6, 2.4), (-0.6, -2.7), (3.0, 0.8), (-3.1, -0.9))):
        p.box("leaves", ("#7f9c4e", "#5f8444")[look], (0.9 - i * 0.1, 0.5, 0.9 - i * 0.1), (x, 0.2, z), turn=(0, i * 25, 0), skip=("bottom",), density=20)


def cliff_face(p, w, h, d, variant):
    """One side of a layer of rock, looking to +z. Nothing sticks out of the box that stops players."""
    look, higher = divmod(variant, 2)
    color = ROCKS[look]
    p.box("stone", shade(color, 0.72), (w, h, 0.1), (0, h / 2, -0.5), skip=("back", "caps", "sides"), density=8)
    # Rows of blocks, one behind the other, as if the rock had split along them.
    rows = ((0, 1.5), (1.5, 1.35), (2.85, 1.15))
    for row, (y, high) in enumerate(rows):
        x = -w / 2
        index = 0
        while x < w / 2 - 0.01:
            wide = min((2.7, 1.9, 2.3, 1.5)[(index + row * 2 + variant) % 4], w / 2 - x)
            if w / 2 - x - wide < 0.7:
                wide = w / 2 - x
            out = (0.02, 0.3, 0.12, 0.38, 0.2)[(index * 2 + row * 3 + variant) % 5] + (0.12 if row == 2 else 0)
            p.box("stone", shade(color, (1.0, 0.9, 1.08, 0.95)[(index + row + variant) % 4]), (wide, high, 0.6), (x + wide / 2, y + high / 2, -0.3 - out), skip=("back", "bottom"), density=8)
            x += wide
            index += 1
    if not higher:
        for x, s in ((-2.9, 0.42), (0.6, 0.34), (2.6, 0.46)):
            p.box("stone", shade(color, 0.95), (s * 1.9, s, 0.4), (x, s / 2 - 0.02, -0.22), skip=("bottom", "back"), density=12)
    elif look < 2:
        # Roots and creepers that hang down from above.
        for x, long in ((-2.2, 1.4), (1.9, 0.9), (3.1, 1.7)):
            p.box("leaves", ("#6f8c42", "#527a3e")[look], (0.6, long, 0.08), (x, h - 0.5 - long / 2, -0.1), skip=("back", "caps"), density=16)


def boulder(p, w, h, d, variant):
    """Large enough to hide behind."""
    color = ("#a8a59a", "#77736d")[variant]
    for x, y, z, wide, high, deep in ((0, 0.75, 0, 1.0, 0.5, 0.96), (-0.06, 1.95, 0.05, 0.82, 0.36, 0.8), (0.1, 2.9, -0.05, 0.5, 0.24, 0.56), (0.36, 0.4, 0.33, 0.27, 0.24, 0.3), (-0.34, 1.0, -0.36, 0.3, 0.6, 0.26)):
        p.box("stone", shade(color, 0.9 + (y * 7 % 3) * 0.06), (w * wide, h * high, d * deep), (x * w, max(y, h * high / 2 - 0.02), z * d), skip=("bottom",), density=11)
    if variant == 0:
        p.box("turf", "#7d9148", (w * 0.42, 0.06, d * 0.46), (0.1 * w, 2.9 + h * 0.12 + 0.02, -0.05 * d), skip=("bottom",)).box("turf", "#7d9148", (w * 0.3, 0.06, d * 0.7), (-0.28 * w, 1.95 + h * 0.18 + 0.02, 0.05 * d), skip=("bottom",))


def bulwark_panel(p, w, h, d, variant):
    """The wall that was to keep the city in. Concrete below, plates and wire above."""
    p.box("concrete", "#a39d92", (w, h, d), (0, h / 2, 0), skip=("bottom", "sides"), density=12)
    for s in (-1, 1):
        p.box("concrete", "#8d877c", (w, 0.9, 0.12), (0, 0.45, s * (d / 2 - 0.02)), skip=("bottom", "sides"), density=12)
        p.box("hazard", "#ffffff", (w, 0.3, 0.05), (0, h - 0.7, s * (d / 2 + 0.005)), skip=("sides",), density=20)
        p.box("concrete", "#7d776d", (0.4, h, 0.14), (-w / 2 + 0.2, h / 2, s * (d / 2 - 0.02)), skip=("bottom",), density=12)
        with p.moved(0, 0, 0, (0, 0 if s > 0 else 180, 0)):
            if variant == 0:
                p.box("metal-plate", "#7d868b", (1.7, 1.9, 0.06), (0.7, 2.3, d / 2 + 0.01), skip=("back",)).box("rust", "#ffffff", (1.7, 0.3, 0.02), (0.7, 1.55, d / 2 + 0.035), skip=("back",))
            else:
                p.box("radiation", "#ffffff", (0.9, 0.9, 0.03), (0.5, 2.7, d / 2 + 0.005), fit=("front",), skip=("back",)).box("notice", "#ffffff", (0.7, 0.9, 0.03), (0.5, 1.6, d / 2 + 0.005), fit=("front",), skip=("back",))
    for z in (-0.6, 0.6):
        p.box("metal", "#5d6468", (0.06, 0.8, 0.06), (-w / 2 + 0.2, h + 0.4, z), skip=("bottom",))
        for i in range(5):
            p.box("metal", "#a9b3b6", (0.5, 0.5, 0.025), (-w / 2 + 0.6 + i * 0.75, h + 0.36, z), turn=(0, 62, 45 + i * 11), skip=("caps", "sides"))
        for y in (0.4, 0.75):
            p.box("metal", "#8d979c", (w, 0.025, 0.025), (0, h + y, z), skip=("sides",))


def pine(p, w, h, d, variant):
    """Benguet pines, tall and with their branches in steps."""
    bark, green = "#7d5f48", ("#4f7a48", "#456d44")[variant]
    p.box("bark", bark, (0.44, h * 0.6, 0.44), (0, h * 0.3, 0), skip=("caps",)).box("bark", shade(bark, 0.95), (0.3, h * 0.35, 0.3), (0, h * 0.72, 0), skip=("caps",))
    steps = 6 if variant else 5
    for i in range(steps):
        share = i / (steps - 1)
        wide = 3.6 * (1 - share) + 0.8
        y = h * (0.34 + 0.6 * share)
        p.box("leaves", shade(green, 0.9 + 0.07 * (i % 3)), (wide, 0.62, wide), (0.12 * math.sin(i * 2), y, 0.12 * math.cos(i * 2)), turn=(0, i * 31, 0), density=12)
        if i < steps - 1:
            p.box("leaves", shade(green, 0.8), (wide * 0.62, 0.55, wide * 0.62), (0, y + 0.55, 0), turn=(0, i * 31 + 40, 0), density=12, skip=("bottom",))
    p.box("leaves", green, (0.4, 0.7, 0.4), (0, h - 0.25, 0), density=16)


def dead_tree(p, w, h, d, variant):
    bark = ("#5a504a", "#6d625a")[variant]
    p.box("bark", bark, (0.44, h * 0.5, 0.44), (0, h * 0.25, 0), skip=("bottom",)).limb("bark", bark, (0, h * 0.48, 0), (0.3, h * 0.85, 0.15), 0.3, 0.3, beyond=(0.1, 0))
    arms = ((0.0, 2.6, 0.0, 1.2, 3.9, 0.5), (0.05, 3.2, 0.0, -1.2, 4.6, -0.3), (0.2, 4.3, 0.1, 0.0, 5.6, -0.8), (0.3, 5.0, 0.15, 0.9, 6.0, 0.4)) if variant else ((0.0, 2.4, 0.0, -1.1, 3.6, 0.6), (0.1, 3.6, 0.0, 1.3, 4.7, -0.5), (0.3, 5.0, 0.15, -0.3, 6.0, 0.5))
    for x0, y0, z0, x1, y1, z1 in arms:
        p.rod("bark", shade(bark, 0.9), (x0, y0, z0), (x1, y1, z1), 0.17)
        p.rod("bark", shade(bark, 0.85), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 * 0.5 + z1 * 0.8, y1 + 0.25, z1 * 0.5 - x1 * 0.5), 0.09)
    for turn in (20, 150, 270):
        with p.moved(turn=(0, turn, 0)):
            p.box("bark", shade(bark, 0.85), (0.16, 0.26, 0.22), (0, 0.12, 0.27), skip=("bottom", "back"))


def way_post(p, w, h, d, _):
    p.box("wood", "#8a7660", (w, h, d), (0, h / 2, 0), skip=("bottom",)).box("concrete", "#a39d8e", (w + 0.14, 0.2, d + 0.14), (0, 0.1, 0), skip=("bottom",)).box("wood", "#6b5a48", (w + 0.06, 0.08, d + 0.06), (0, h + 0.03, 0))


def way_board(p, w, h, d, town):
    """Points to +x, with the name of a town on both sides."""
    red = TOWNS[town] == "kalawang"
    edge = "#7a2f26" if red else "#33503a"
    p.box("way-" + TOWNS[town], "#ffffff", (1.52, h, d), (0.6, h / 2, 0), fit=("ends",), skip=("sides", "caps"))
    p.box("wood", edge, (1.56, 0.03, d + 0.02), (0.6, 0, 0)).box("wood", edge, (1.56, 0.03, d + 0.02), (0.6, h, 0)).box("wood", edge, (0.03, h, d + 0.02), (-0.17, h / 2, 0))
    for i in range(3):
        p.box("wood", edge, (0.09, h * (0.9 - i * 0.3), d), (1.405 + i * 0.09, h / 2, 0))


# What stands alone.


def silo(p, w, h, d, _):
    wall = h - 1.8
    p.round("metal-plate", "#b9c0bd", w * 1.03, wall, (0, wall / 2, 0), steps=3).round("concrete", "#a39d8e", w * 1.04, 0.4, (0, 0.2, 0), steps=3)
    for y in (2.2, 4.4, 6.6):
        p.round("metal", "#8d979a", w, 0.12, (0, y, 0), steps=3)
    for i in range(4):
        p.round("corrugated", shade("#96a09e", 1 - 0.05 * i), (w + 0.25) * (1 - i * 0.22), 0.5, (0, wall + 0.22 + i * 0.42, 0), steps=2)
    p.box("label", "#e6dcc0", (1.2, 0.9, 0.03), (0, 3.4, d / 2 - 0.02), fit=("front",), skip=("back",))
    for x in (-0.22, 0.22):
        p.box("metal", "#6d767b", (0.05, wall, 0.05), (x + 1.2, wall / 2, d / 2 - 0.32))
    for i in range(int(wall / 0.45)):
        p.box("metal", "#6d767b", (0.44, 0.04, 0.04), (1.2, 0.3 + i * 0.45, d / 2 - 0.32))


def lighthouse(p, w, h, d, _):
    """White and red, and the only light on the coast that still turns when there is power."""
    tower = h - 4.4
    bands = 6
    for i in range(bands):
        wide = w - 0.1 - i * 0.36
        p.round("plaster", "#e8e0cc" if i % 2 == 0 else "#b8452f", wide, tower / bands, (0, (i + 0.5) * tower / bands, 0), steps=3)
    p.round("stone", "#a39a88", w, 0.7, (0, 0.35, 0), steps=3)
    top = w - 0.1 - (bands - 1) * 0.36
    p.round("concrete", "#8d877c", top + 1.1, 0.3, (0, tower + 0.1, 0), steps=3)
    for i in range(12):
        a = i / 12 * math.tau
        p.box("metal", "#3a3f42", (0.05, 0.9, 0.05), (math.cos(a) * (top + 0.8) / 2, tower + 0.7, math.sin(a) * (top + 0.8) / 2), skip=("caps",))
    p.round("metal", "#3a3f42", top + 0.9, 0.06, (0, tower + 1.15, 0), steps=3)
    p.round("lamp", "#ffe9b0", 1.5, 1.9, (0, tower + 1.2, 0), steps=2, material="power-light")
    for i in range(8):
        a = i / 8 * math.tau
        p.box("metal", "#4b4f52", (0.08, 2.0, 0.08), (math.cos(a) * 0.95, tower + 1.25, math.sin(a) * 0.95), skip=("caps",))
    for i in range(4):
        p.round("corrugated", shade("#a5482f", 1 - 0.05 * i), 2.6 - i * 0.62, 0.42, (0, tower + 2.4 + i * 0.36, 0), steps=2)
    p.rod("metal", "#c9ced0", (0, h - 0.8, 0), (0, h + 0.8, 0), 0.06)
    p.box("door", "#8a9aa0", (1.0, 2.0, 0.08), (0, 1.35, d / 2 - 0.04), fit=("front",), skip=("back",))
    for i in range(1, 5):
        a = i * 1.3
        p.box("plain", "#1c2226", (0.5, 0.8, 0.1), (math.sin(a) * (w - i * 0.5) / 2 * 0.95, 1.8 + i * 3, math.cos(a) * (w - i * 0.5) / 2 * 0.95), turn=(0, math.degrees(a), 0))


def boat(p, w, h, d, variant):
    """A bangka with its outriggers, or a ship that ran out of fuel at the quay. The bow is at +x."""
    if w < 10:
        color, trim = (("#3f7f9a", "#e8dcc0"), ("#c2583c", "#e9c63f"))[variant]
        for i, (long, y, wide) in enumerate(((0.62, 0.22, 0.7), (0.78, 0.55, 0.95), (0.94, 0.86, 1.1))):
            p.box("planks", shade(color, 0.85 + i * 0.08), (w * long, 0.36, wide), (0.1, y, 0), density=20)
        p.box("wood", trim, (w * 0.96, 0.1, 1.2), (0.1, 1.08, 0)).box("plain", "#2a2520", (w * 0.7, 0.03, 0.85), (-0.1, 1.13, 0), skip=("bottom",))
        p.limb("planks", color, (w * 0.44, 0.85, 0), (w * 0.49, 1.7, 0), 0.16, 0.3)
        for x in (-1.9, 0.3, 2.2):
            p.box("planks-old", "#b39a74", (0.35, 0.08, 1.0), (x, 1.16, 0))
        for x in (-2.0, 1.8):
            p.box("bamboo", "#b89a62", (0.1, 0.1, d - 0.1), (x, 1.25, 0), grain="all")
        for s in (-1, 1):
            p.box("bamboo", "#c9aa6c", (w * 0.8, 0.14, 0.14), (0, 0.5, s * (d / 2 - 0.1)), grain="all")
            for x in (-2.0, 1.8):
                p.box("bamboo", "#b89a62", (0.08, 0.75, 0.08), (x, 0.88, s * (d / 2 - 0.1)))
        for x in (-2.2, 0.6):
            for s in (-1, 1):
                p.box("bamboo", "#a88a55", (0.07, h - 1.2, 0.07), (x, 1.1 + (h - 1.2) / 2, s * 0.45))
        p.box("cloth", ("#3f6f9c", "#d8c8a0")[variant], (3.3, 0.05, 1.5), (-0.8, h - 0.04, 0))
        p.box("cloth-filthy", "#8d9a94", (0.9, 0.3, 0.7), (-2.9, 1.25, 0), turn=(0, 12, 0))
        return
    color, trim = (("#5a6f7c", "#a33c2c"), ("#3f7f68", "#c2a23a"))[variant]
    deck = h * 0.42
    for i, (long, wide) in enumerate(((0.8, 0.66), (0.88, 0.84), (0.95, 0.96), (1.0, 1.0))):
        p.box("metal-plate" if i else "metal-worn", trim if i == 0 else shade(color, 0.85 + i * 0.06), (w * long, deck / 4 + 0.02, d * wide), (-(1 - long) * w * 0.2, (i + 0.5) * deck / 4, 0), density=16)
    p.box("planks-old", "#a3937a", (w - 0.5, 0.08, d - 0.5), (0, deck + 0.02, 0), skip=("bottom",), density=16)
    for s in (-1, 1):
        p.box("metal", "#d8d2c0", (w, 0.5, 0.12), (0, deck + 0.25, s * (d / 2 - 0.06)))
    p.box("metal", "#d8d2c0", (0.12, 0.5, d), (w / 2 - 0.06, deck + 0.25, 0)).box("metal", "#d8d2c0", (0.12, 0.5, d), (-w / 2 + 0.06, deck + 0.25, 0))
    # The bridge, at the stern.
    house = h - deck - 0.4
    with p.moved(-w * 0.26, deck, 0):
        p.box("metal-worn", "#e0dac8", (3.6, house, d * 0.62), (0, house / 2, 0), skip=("bottom",), density=20).box("metal", trim, (3.9, 0.14, d * 0.7), (0, house, 0)).box("metal", trim, (3.62, 0.2, d * 0.63), (0, 0.6, 0))
        for name, turn, out, long in (("a", 90, 1.8, d * 0.5), ("b", 0, d * 0.31, 2.8), ("c", 180, d * 0.31, 2.8)):
            with p.moved(turn=(0, turn, 0)):
                p.box("window", "#ffffff", (long, 0.7, 0.03), (0, house * 0.68, out + 0.005), skip=("back",), density=32)
        p.rod("metal", "#d8d2c0", (-0.8, house, 0), (-0.8, house + 1.6, 0), 0.1).round("metal", trim, 0.7, 0.9, (-1.4, house + 0.4, 0.8))
    for x, z, s in ((1.2, 0.6, 1.2), (2.7, -0.7, 1.4), (4.4, 0.4, 1.0)):
        p.box("crate", "#ffffff", (s, s, s), (x, deck + 0.05 + s / 2, z), fit="all", skip=("bottom",), turn=(0, x * 9, 0))
    p.rod("metal", "#c2a23a", (w * 0.36, deck, 0), (w * 0.36, h + 0.8, 0), 0.16).rod("metal", "#c2a23a", (w * 0.36, h * 0.8, 0), (w * 0.1, h + 0.6, 0), 0.1)
    for x in (-3, 0, 3):
        for s in (-1, 1):
            p.round("tyre", "#4a4a4a", 0.7, 0.1, (x, deck * 0.7, s * (d / 2 - 0.04)), axis="z")


def plane(p, w, h, d, _):
    """The last flight out never left. Its nose is at +x."""
    body, mark = "#c9ced0", "#a33c2c"
    y = h * 0.42
    for x, long, thick in ((0.4, 6.6, 1.5), (4.1, 1.4, 1.3), (5.0, 0.8, 0.9), (-3.6, 2.0, 1.15), (-5.0, 1.6, 0.75)):
        p.round("metal-plate", body, thick, long, (x, y, 0), axis="x", steps=2)
    p.round("plain", mark, 0.4, 0.5, (5.6, y, 0), axis="x")
    p.box("window", "#a9bcc4", (0.9, 0.5, 1.1), (3.4, y + 0.7, 0), fit=("ends", "sides"))
    for s in (-1, 1):
        p.box("metal", body, (1.9, 0.16, d / 2 - 0.3), (0.9, y + 0.65, s * (d / 4 + 0.1)), density=16).box("metal", mark, (1.92, 0.17, 0.5), (0.9, y + 0.65, s * (d / 2 - 0.35)))
        p.round("metal-worn", "#a9b1b3", 0.7, 1.9, (1.5, y + 0.45, s * 2.3), axis="x").box("rough", "#2a2c2e", (0.06, 1.9, 0.18), (2.5, y + 0.45, s * 2.3), turn=(24 * s, 0, 0))
        p.box("metal", "#7d868b", (0.1, 0.9, 0.1), (0.9, 0.7, s * 1.5)).round("tyre", "#4a4a4a", 0.7, 0.26, (0.9, 0.35, s * 1.5), axis="z")
        p.box("metal", body, (0.9, 0.1, 1.5), (-5.2, y + 0.3, s * 0.85))
        with p.moved(turn=(0, 0 if s > 0 else 180, 0)):
            for i in range(5):
                p.box("plain", "#23303a", (0.32, 0.32, 0.03), (s * (-2.4 + i * 1.1), y + 0.2, 0.72), skip=("back",))
    p.box("metal", mark, (1.3, 1.5, 0.12), (-5.3, h - 0.75, 0)).box("metal", body, (1.0, 0.5, 0.14), (-5.0, y + 0.7, 0))
    p.round("tyre", "#4a4a4a", 0.5, 0.2, (4.4, 0.25, 0), axis="z").box("metal", "#7d868b", (0.08, 0.7, 0.08), (4.4, 0.6, 0.0))
    p.box("rough", "#2b2725", (1.2, 0.6, 0.02), (1.6, y + 0.1, 0.76), skip=("back",))


def tank(p, w, h, d, _):
    """For oil, or for water beside the runway."""
    big = w > 7
    color, band = ("#d0cabb", "#b8452f") if big else ("#a9b8bc", "#3f7f9a")
    p.round("metal-plate", color, w * 1.03, h - 0.4, (0, (h - 0.4) / 2, 0), steps=3).round("concrete", "#a39d8e", w * 1.04, 0.35, (0, 0.17, 0), steps=3).round("metal", band, w * 1.035, 0.6, (0, h * 0.68, 0), steps=3)
    p.round("metal", shade(color, 0.85), w, 0.14, (0, h - 0.36, 0), steps=3).round("metal", shade(color, 0.92), w * 0.6, 0.3, (0, h - 0.2, 0), steps=2)
    if big:
        p.box("hazard", "#ffffff", (1.4, 0.9, 0.04), (0, 2, d / 2 - 0.03), fit=("front",), skip=("back",))
        p.box("rust", "#ffffff", (0.8, 1.8, 0.02), (1.3, h * 0.42, d / 2 - 0.05), skip=("back",))
    for x in (-0.22, 0.22):
        p.box("metal", "#6d767b", (0.05, h, 0.05), (x - 1.2, h / 2, d / 2 - 0.1 - w * 0.03))
    for i in range(int(h / 0.45)):
        p.box("metal", "#6d767b", (0.44, 0.04, 0.04), (-1.2, 0.3 + i * 0.45, d / 2 - 0.1 - w * 0.03))
    p.round("metal-worn", "#8d979c", 0.3, w * 0.5, (w * 0.2, 0.5, d / 2 - 0.35), axis="x")


KITS = {
    "environment/island": {"cliffTop": cliff_top, "cliffFace": cliff_face, "boulder": boulder, "bulwarkPanel": bulwark_panel, "pine": pine, "deadTree": dead_tree, "wayPost": way_post, "wayBoard": way_board},
    "environment/sights": {"silo": silo, "lighthouse": lighthouse, "boat": boat, "plane": plane, "tank": tank},
}
