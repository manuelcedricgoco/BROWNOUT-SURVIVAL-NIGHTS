"""Plants, water and what stands along the streets: `environment:nature` and `environment:street`."""

import math

from blocky.kit import mix, shade
from blocky.town import build_kits

SEED = 7


def build(only=None):
    grown = {"ao": 0.6, "reach": 1.4, "ground": False}
    flat = {"ao": 0, "ground": False}
    build_kits(KITS, only, tree=grown, palm=grown, grass={"ao": 0.5, "reach": 0.5}, shrub={"ao": 0.6, "reach": 0.6}, water=flat, wire=flat, paddy={"ao": 0.35, "reach": 0.5}, waterTower=flat)


# Nature.


def tree(p, w, h, d, variant):
    """An acacia with a wide crown, or a mango tree with a dense one. Only the trunk can be bumped into."""
    bark = "#8a7358" if variant == 1 else "#6d5a48"
    p.box("bark", bark, (0.5, 2.6, 0.5), (0, 1.3, 0), skip=("caps",)).box("bark", shade(bark, 0.95), (0.42, 2.6, 0.42), (0.05, 3.7, 0.03), turn=(0, 20, 0), skip=("caps",))
    for turn in (20, 140, 260):
        with p.moved(turn=(0, turn, 0)):
            p.box("bark", shade(bark, 0.85), (0.16, 0.3, 0.2), (0, 0.13, 0.27), skip=("bottom", "back"))
    if variant == 1:
        greens = ("#8aa658", "#7a964c", "#98b264")
        crowns = ((0, 6.3, 0, 3.6, 1.0), (1.5, 5.5, 0.6, 2.7, 0.9), (-1.4, 5.7, -0.8, 2.8, 0.9), (0.2, 5.4, 1.6, 2.4, 0.8), (-0.3, 7.1, 0.2, 2.2, 0.7), (0.4, 5.6, -1.7, 2.2, 0.8))
        branches = ((1.4, 5.2, 0.6), (-1.3, 5.4, -0.7), (0.2, 5.1, 1.5), (0.4, 5.3, -1.6))
    else:
        greens = ("#5f8a48", "#527a3e", "#6d9852")
        crowns = ((0, 5.9, 0, 3.4, 2.2), (0.9, 5.1, 0.9, 2.3, 1.7), (-1.0, 5.2, -0.6, 2.4, 1.7), (0.7, 5.4, -1.1, 2.1, 1.5), (-0.4, 7.2, 0.3, 2.0, 0.9), (-0.8, 5.0, 1.2, 1.7, 1.2))
        branches = ((0.9, 4.7, 0.9), (-0.9, 4.8, -0.6))
    for x, y, z in branches:
        p.rod("bark", bark, (0.05, 3.7, 0.03), (x, y, z), 0.2, skip=("caps",))
    for i, (x, y, z, wide, high) in enumerate(crowns):
        p.box("leaves", greens[i % 3], (wide, high, wide * 0.92), (x, y, z), turn=(0, i * 17, 0), density=11)
    if variant == 2:
        for x, y, z in ((1.5, 4.1, 1.2), (-1.4, 4.2, 0.4), (0.4, 4.35, -1.7), (-0.2, 4.2, 1.7)):
            p.box("leaves", "#e0b040", (0.15, 0.2, 0.15), (x, y, z))


def stump(p, w, h, d, variant):
    """What an axe leaves, with fresh splinters around it. People step over it."""
    bark = "#6d5a48" if variant == 0 else "#7d6a58"
    wide = w * 0.76
    p.box({"all": "bark", "top": "rings"}, {"all": bark, "top": "#d9b884"}, (wide, h - 0.03, wide), (0, (h - 0.03) / 2, 0), skip=("bottom",), fit=("top",)).box("bark", bark, (wide * 0.5, 0.09, 0.05), (-wide * 0.2, h - 0.01, -wide / 2 + 0.03), turn=(0, 0, 4))
    for i, turn in enumerate((15, 100, 190, 285)):
        with p.moved(turn=(0, turn, 0)):
            p.box("bark", shade(bark, 0.85), (0.16, 0.2 - 0.03 * (i % 2), 0.2), (0, 0.08, wide / 2 + 0.03), skip=("bottom", "back"))
    for i in range(7):
        x, z = math.sin(i * 2.4) * (0.42 + 0.05 * i), math.cos(i * 2.4) * (0.42 + 0.05 * i)
        p.box("wood", ("#e0c08a", "#cfa870")[i % 2], (0.13, 0.02, 0.05), (x, 0.012, z), turn=(0, i * 47, 0), skip=("bottom",))


def heap(p, w, h, d, variant):
    """Metal that somebody threw together: sheets, pipes, a tyre, half a washing machine."""
    p.box("rust", "#a89c94", (w * 0.92, h * 0.3, d * 0.9), (0, h * 0.13, 0), turn=(0, 8, 0), skip=("bottom",)).box("earth", "#8a7a66", (w * 0.98, 0.05, d * 0.98), (0, 0.025, 0), skip=("bottom",))
    lying = (
        ("corrugated-rust", "#dfe3e4", (1.15, 0.04, 0.7), (-0.2, 0.42, 0.25), (12, 24, 8)),
        ("metal-worn", "#8fa3b3", (0.85, 0.05, 0.6), (0.35, 0.44, -0.3), (-14, -30, -10)),
        ("corrugated", "#c3cbce", (0.95, 0.04, 0.55), (0.05, 0.58, 0.05), (6, 70, -9)),
        ("metal", "#7d868b", (0.5, 0.05, 0.42), (-0.4, 0.6, -0.25), (18, 10, 14)),
    )
    for i, (tile, color, size, place, turn) in enumerate(lying):
        s = -1 if variant else 1
        p.box(tile, color if (i + variant) % 2 else shade(color, 0.92), size, (s * place[0], place[1], place[2]), turn=(turn[0], s * turn[1], s * turn[2]))
    s = -1 if variant else 1
    p.barrel("rust", "#ffffff", 0.11, 1.25, (s * 0.1, 0.68, -0.1), axis="x", sides=8).barrel("metal", "#a3adb1", 0.07, 1.1, (s * -0.3, 0.52, 0.42), axis="z", sides=8)
    with p.moved(s * 0.52, 0.3, 0.45, (62, s * 25, 0)):
        p.barrel("tyre", "#5a5a5c", 0.52, 0.16, sides=12, bevel=0.03, face="wheel")
    if variant:
        p.box("metal", "#e2e4de", (0.5, 0.52, 0.46), (0.42, 0.36, -0.42), turn=(0, 20, 9)).box("window", "#ffffff", (0.26, 0.26, 0.02), (0.5, 0.38, -0.17), turn=(0, 20, 9), fit=("front",))
    else:
        p.box("vents", "#c9ced0", (0.5, 0.32, 0.12), (-0.5, 0.36, -0.5), turn=(-20, 30, 0), fit=("ends",)).box("rust", "#ffffff", (0.4, 0.3, 0.34), (0.1, 0.52, 0.42), turn=(10, 40, 15))
    for i in range(3):
        a = i * 2.2 + variant
        p.rod("metal", ("#c9a24a", "#8d969b", "#6d7579")[i], (math.sin(a) * 0.5, 0.2, math.cos(a) * 0.5), (math.sin(a) * 0.2, h - 0.05 - i * 0.05, math.cos(a) * 0.1), 0.035)


def empty_heap(p, w, h, d, variant):
    """What nobody can use: the outline of the heap, until tomorrow."""
    p.box("earth", "#8a7a66", (w * 0.98, 0.05, d * 0.98), (0, 0.025, 0), skip=("bottom",)).box("rust", "#a89c94", (w * 0.6, 0.05, d * 0.5), (0.1, 0.055, 0), turn=(0, 14, 0), skip=("bottom",))
    s = -1 if variant else 1
    p.box("corrugated-rust", "#b8aca2", (0.6, 0.03, 0.36), (-0.4 * s, 0.1, 0.35), turn=(5, 30 * s, 6)).rod("rust", "#ffffff", (0.2 * s, 0.09, -0.5), (0.7 * s, 0.12, -0.1), 0.05)
    p.box("metal", "#5d6468", (0.18, 0.06, 0.14), (0.45 * s, 0.09, 0.45), turn=(0, 50, 0)).box("rust", "#ffffff", (0.14, 0.05, 0.2), (-0.5 * s, 0.08, -0.45), turn=(0, 20, 0))


def palm(p, w, h, d, variant):
    """A coconut palm that leans a little, with its crown at the full height."""
    lean = 0.5 if variant else 0.3
    points = [(0, 0, 0), (0.05, h * 0.3, 0.02), (lean * 0.4, h * 0.6, 0.05), (lean, h - 0.35, 0.1)]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        t = (0.4, 0.33, 0.27)[i]
        p.limb("palm-bark", "#a39074", a, b, t, t, beyond=(0, 0.05), skip=("caps",))
    p.box("palm-bark", "#8a785e", (0.52, 0.3, 0.52), (0, 0.14, 0), skip=("bottom",))
    top = points[-1]
    count = 8 if variant else 9
    for i in range(count):
        turn = i / count * 360 + 10 * variant
        green = ("#7f9c4a", "#8fae58", "#6f8c42")[i % 3]
        with p.moved(*top, turn=(0, turn, 0)):
            up = 0.55 if i % 2 else 0.2
            a, b, c = (0, 0.05, 0.1), (0, 0.15 + up, 1.35), (0, -0.55 + up, 2.6)
            for s, wide in (((a, b), 0.62), ((b, c), 0.7)):
                p.limb("frond", green, *s, wide, 0.05, skip=("caps", "sides"))
            p.limb("frond", shade(green, 0.85), c, (0, -1.25 + up, 3.05), 0.42, 0.05, skip=("caps", "sides"))
    for i in range(3 + variant):
        a = i * 2.1
        p.box("cloth", "#8a9a4a" if i % 2 else "#a8783a", (0.26, 0.28, 0.26), (top[0] + math.sin(a) * 0.3, top[1] - 0.18, top[2] + math.cos(a) * 0.3), turn=(0, i * 30, 0))
    if variant == 0:
        with p.moved(*top, turn=(0, 200, 0)):
            p.limb("frond", "#a8935a", (0, 0, 0.15), (0, -1.5, 0.5), 0.5, 0.05, skip=("caps", "sides"))


def grass(p, w, h, d, variant):
    """Stalks and seed heads, not much more than a few pixels each."""
    greens = ("#8aa050", "#9aae5c", "#7a9046")
    for i in range(7):
        x, z = math.sin(i * 2.4 + variant) * 0.34 * (0.4 + i / 9), math.cos(i * 2.4 + variant) * 0.34 * (0.4 + i / 9)
        high = 0.42 + (i * 37 % 10) * 0.045
        with p.moved(x, 0, z, ((i % 3 - 1) * 9, i * 50, (i % 2 * 2 - 1) * 8)):
            p.box("blades", greens[i % 3], (0.11, high, 0.035), (0, high / 2, 0), skip=("caps", "sides"), density=60)
            if variant and i % 3 == 0:
                p.box("cloth", "#c9b478", (0.05, 0.14, 0.05), (0, high + 0.04, 0), skip=("bottom",))
    if not variant:
        p.box("turf", "#7d9148", (0.5, 0.07, 0.4), (0, 0.03, 0), turn=(0, 30, 0), skip=("bottom",))


def shrub(p, w, h, d, variant):
    greens = ("#6f9048", "#7f9c4e") if variant else ("#5f8444", "#6d9250")
    for i, (x, y, z, wide, high) in enumerate(((0, 0.32, 0, 0.8, 0.6), (0.36, 0.22, 0.22, 0.55, 0.42), (-0.34, 0.24, -0.2, 0.58, 0.46), (0.05, 0.66, -0.05, 0.48, 0.3))):
        p.box("leaves", greens[i % 2], (wide, high, wide), (x, y, z), turn=(0, i * 25, 0), density=26, skip=("bottom",))
    if variant:
        # Gumamela.
        for x, y, z in ((0.4, 0.5, 0.3), (-0.2, 0.72, 0.24), (-0.5, 0.4, 0.05), (0.1, 0.45, 0.43)):
            p.box("cloth", "#d8452e", (0.13, 0.13, 0.13), (x, y, z), turn=(20, 40, 0)).box("plain", "#f2dc62", (0.04, 0.04, 0.16), (x, y + 0.02, z), turn=(-30, 20, 0))


def rock(p, w, h, d, variant):
    for x, z, s, turn in (((0, 0, 0.6, 20), (0.34, 0.24, 0.3, 50)) if variant else ((0, 0, 0.5, 65), (-0.32, 0.12, 0.34, 10), (0.2, 0.34, 0.2, 35))):
        p.box("stone", "#a8a59a", (s, s * 0.55, s * 0.8), (x, s * 0.2, z), turn=(4, turn, 6), skip=("bottom",))
        p.box("turf", "#7d9148", (s * 0.6, 0.04, s * 0.5), (x, s * 0.485, z), turn=(4, turn, 6), skip=("bottom",))


def paddy(p, w, h, d, _):
    """Rice in rows, and the low dikes that keep the water in."""
    for s in (-1, 1):
        p.box("earth", "#a08a62", (w, 0.16, 0.4), (0, 0.08, s * (d / 2 - 0.2)), skip=("bottom",), density=12).box("earth", "#a08a62", (0.4, 0.16, d - 0.8), (s * (w / 2 - 0.2), 0.08, 0), skip=("bottom", "ends"), density=12)
    rows = int((d - 1.4) / 1.2)
    for row in range(rows):
        z = (row - (rows - 1) / 2) * 1.2
        p.box("blades", "#94a850", (w - 1.4, 0.34, 0.1), (0, 0.17, z), skip=("bottom", "sides"), density=20)
        for i in range(int((w - 2) / 2.2)):
            x = -w / 2 + 1.4 + i * 2.2 + (row % 2) * 1.1
            p.box("blades", "#a8b860", (0.5, 0.46, 0.22), (x, 0.23, z), turn=(0, (i * 37 + row * 13) % 40 - 20, 0), skip=("bottom",), density=40)


def water(p, w, h, d, _):
    p.box("ripples", "#3f6a68", (w, 0.06, d), (0, 0.035, 0), skip=("bottom",), density=7)
    # Water lilies near the shore.
    for i in range(int(w * d / 26)):
        x, z = (((i * 0.754877) % 1) - 0.5) * (w - 1), (((i * 0.569841) % 1) - 0.5) * (d - 1)
        if max(abs(x) / (w / 2), abs(z) / (d / 2)) < 0.66:
            continue
        p.box("leaves", "#6f9a50", (0.7, 0.03, 0.6), (x, 0.075, z), turn=(0, i * 40, 0), skip=("bottom", "sides", "ends"))
        if i % 3 == 0:
            p.box("cloth", "#d8a0c0", (0.16, 0.14, 0.16), (x, 0.14, z), skip=("bottom",))


# Streets.


def lamp_pole(p, w, h, d, _):
    """The arm reaches to +z. Lines hang from both cross arms, and the bulb is where the light of the game is."""
    p.box("wood", "#8a7660", (0.24, h, 0.24), (0, h / 2, 0), skip=("bottom",)).box("concrete", "#a39d8e", (0.38, 0.35, 0.38), (0, 0.17, 0), skip=("bottom",))
    p.box("hazard", "#ffffff", (0.25, 0.5, 0.25), (0, 1.2, 0), skip=("caps",)).box("notice", "#ffffff", (0.22, 0.3, 0.02), (0, 1.75, 0.125), fit=("front",))
    for turn, y in ((0, 6.3), (90, 6.3)):
        with p.moved(turn=(0, turn, 0)):
            p.box("wood", "#6b5a48", (1.45, 0.1, 0.1), (0, y - 0.02 * (turn > 0), 0))
            for x in (-0.6, 0.6):
                p.box("plain", "#d8e0dc", (0.08, 0.12, 0.08), (x, y + 0.08, 0))
    p.box("metal", "#8d979c", (0.07, 0.07, 1.05), (0, 5.16, 0.55)).rod("metal", "#8d979c", (0, 4.6, 0.1), (0, 5.12, 0.6), 0.05)
    p.box("metal", "#7d868b", (0.34, 0.12, 0.46), (0, 5.13, 1.0)).box("lamp", "#ffe6b8", (0.24, 0.1, 0.34), (0, 5.03, 1.0), material="power-light", skip=("top",))
    p.round("metal", "#a9b3b3", 0.42, 0.62, (0, 5.75, -0.32)).box("rough", "#2a2825", (0.03, 0.7, 0.03), (0.13, 5.9, -0.2), turn=(10, 0, 0))


def wire(p, w, h, d, _):
    """One metre long and hanging one metre low. The game stretches it between two poles."""
    steps = 8
    at = lambda i: (i / steps - 0.5, ((i / steps - 0.5) ** 2) * 4 - 1, 0)
    for i in range(steps):
        a, b = at(i), at(i + 1)
        for y in (0.02, -0.02):
            up = 1 if y > 0 else -1
            corners = [(a[0], a[1] + y, 0.014 * up), (b[0], b[1] + y, 0.014 * up), (b[0], b[1] + y, -0.014 * up), (a[0], a[1] + y, -0.014 * up)]
            p.flat("plain", "#1f1e1c", corners)
        for s in (1, -1):
            c = [(a[0], a[1] - 0.02, 0.014 * s), (b[0], b[1] - 0.02, 0.014 * s), (b[0], b[1] + 0.02, 0.014 * s), (a[0], a[1] + 0.02, 0.014 * s)]
            p.flat("plain", "#1f1e1c", c[::-1] if s < 0 else c)


def low_wall(p, w, h, d, _):
    if d > 0.6:
        # Sandbags, as the soldiers left them.
        rows = int(h / 0.25)
        for row in range(rows):
            y = (row + 0.5) * h / rows
            count = int(w / 0.8)
            for i in range(count):
                x = (i - (count - 1) / 2) * w / count
                shift = (0.12 if row % 2 else -0.12) * (0 if abs(x) > w / 2 - 0.6 else 1)
                p.box("cloth-filthy", ("#b3a176", "#a8966c", "#bcab80")[(i + row) % 3], (w / count - 0.03, h / rows - 0.01, d - 0.06 * (row % 2)), (x + shift, y, 0), turn=(0, (i * 7 + row * 5) % 5 - 2, 0), density=26)
        return
    p.box("blocks-wall", "#c2bcae", (w, h, d), (0, h / 2, 0), skip=("bottom",), density=20).box("concrete", "#a8a294", (w + 0.14, 0.14, d + 0.14), (0, h, 0)).box("plaster-foot", "#8d9a80", (w + 0.03, 0.4, d + 0.03), (0, 0.2, 0), skip=("bottom",))
    for x in (-w / 2 + 0.25, w / 2 - 0.25):
        p.box("concrete", "#b3ada0", (0.5, h + 0.15, d + 0.1), (x, (h + 0.15) / 2, 0), skip=("bottom",))
    for s in (-1, 1):
        p.box("notice", "#ffffff", (0.5, 0.65, 0.02), (-1.2 * s, 0.85, s * (d / 2 + 0.01)), fit=("ends",)).box("label", "#f2dca0", (0.5, 0.6, 0.02), (0.6 * s, 0.9, s * (d / 2 + 0.01)), fit=("ends",))


def fence_panel(p, w, h, d, _):
    """Chain link is drawn with a few wires, or there would be nothing to see it by."""
    for x in (-w / 2 + 0.05, w / 2 - 0.05):
        p.box("metal-worn", "#a3adb0", (0.1, h, 0.1), (x, h / 2, 0), skip=("bottom",))
    p.box("metal", "#a3adb0", (w, 0.06, 0.06), (0, h - 0.25, 0), skip=("sides",)).box("metal", "#a3adb0", (w, 0.05, 0.05), (0, 0.15, 0), skip=("sides",))
    top, low = h - 0.27, 0.17
    count = 7
    for i in range(-count, count + 1):
        for s in (-1, 1):
            # Diagonals, cut off at the posts.
            x0, x1 = i * w / count, i * w / count + s * (top - low)
            a, b = (x0, low), (x1, top)
            limit = w / 2 - 0.05
            points = []
            for x in (-limit, limit):
                t = (x - a[0]) / (b[0] - a[0])
                if 0 < t < 1:
                    points.append((x, a[1] + (b[1] - a[1]) * t))
            ends = [q for q in (a, b) if abs(q[0]) <= limit] + points
            if len(ends) == 2:
                p.rod("plain", "#8d979a", (*ends[0], 0.008 * s), (*ends[1], 0.008 * s), 0.016, skip=("caps", "sides"))
    for y in (h - 0.12, h):
        p.box("metal", "#8d979a", (w, 0.02, 0.02), (0, y, 0.03), skip=("sides",))
        for i in range(6):
            p.box("metal", "#b9c1c3", (0.02, 0.09, 0.09), (-w / 2 + 0.25 + i * 0.5, y, 0.03), turn=(45, 0, 30))


def bamboo_panel(p, w, h, d, _):
    count = 9
    for i in range(count):
        high = h - 0.05 * (i * 5 % 3)
        p.box("bamboo", ("#c9ad6e", "#b89a62", "#d4ba7c")[i % 3], (w / count - 0.035, high, d * 0.5), ((i + 0.5) * w / count - w / 2, high / 2, 0), grain="all", skip=("bottom",))
    for y in (0.38, h - 0.35):
        p.box("bamboo", "#8f7440", (w, 0.08, d), (0, y, 0))
        for x in (-w / 3, 0, w / 3):
            p.box("webbing", "#6b5230", (0.06, 0.12, d + 0.01), (x, y, 0))


def board_panel(p, w, h, d, _):
    """Boards and old sheets, whatever there was."""
    for i in range(6):
        wide = w / 6
        sheet = i in (2, 3)
        high = h - (0.0, 0.08, 0.03, 0.03, 0.1, 0.02)[i]
        p.box("corrugated-rust" if sheet else "planks-old", "#d9cfc6" if sheet else ("#a8906a", "#b39a74", "#a8906a", "#a8906a", "#96805c", "#ab936c")[i], (wide - (0.0 if sheet else 0.025), high - 0.05, d * 0.4), ((i + 0.5) * wide - w / 2, high / 2 + 0.025, 0.02 * (i % 2)))
    for x in (-w / 2 + 0.05, w / 2 - 0.05):
        p.box("wood", "#6b5640", (0.1, h, d), (x, h / 2, 0), skip=("bottom",))
    for y in (0.36, h - 0.32):
        p.box("wood", "#7a6248", (w, 0.1, d * 0.45), (0, y, -d * 0.27))


def mast(p, w, h, d, _):
    foot = w / 2 - 0.1
    red, white = "#c2492f", "#e6e0d0"
    parts = 6
    for i in range(parts):
        y0, y1 = h * i / parts, h * (i + 1) / parts
        color = white if i % 2 else red
        for x in (-1, 1):
            for z in (-1, 1):
                p.box("metal", color, (0.12, y1 - y0, 0.12), (x * foot, (y0 + y1) / 2, z * foot), skip=("caps",))
    for i in range(11):
        y0, y1 = i * h / 11 + 0.05, (i + 1) * h / 11
        color = white if int((i + 0.5) * parts / 11) % 2 else red
        for turn in (0, 90, 180, 270):
            with p.moved(turn=(0, turn, 0)):
                p.box("metal", color, (foot * 2, 0.07, 0.07), (0, y1, foot), skip=("caps",) if i < 10 else ())
                p.rod("metal", color, (-foot, y0, foot), (foot, y1, foot), 0.05, skip=("caps",))
    p.box("concrete", "#a39d8e", (w, 0.2, d), (0, 0.1, 0), skip=("bottom",))
    for y, turn in ((h - 3, 30), (h - 5, 200), (h - 4.2, 110)):
        with p.moved(0, y, 0, (0, turn, 0)):
            p.round("plain", "#e6e6e0", 1.0, 0.16, (0, 0, foot + 0.3), axis="z").box("metal", "#8d979c", (0.1, 0.1, 0.4), (0, 0, foot + 0.1)).box("rough", "#3a3f42", (0.12, 0.12, 0.3), (0, 0, foot + 0.5))
    p.box("lamp", "#ff5a3c", (0.42, 0.36, 0.42), (0, h + 0.1, 0), material="power-light").box("metal", red, (w - 0.2, 0.08, d - 0.2), (0, h - 0.1, 0)).rod("metal", white, (0.4, h, 0.4), (0.4, h + 1.6, 0.4), 0.05)


def tent(p, w, h, d, variant):
    """Ridge along x. One end hangs open."""
    color = ("#8d9670", "#a39a6c")[variant]
    for s in (-1, 1):
        p.limb("camo", color if s > 0 else shade(color, 0.9), (0, 0.02, s * d / 2), (0, h, 0), w, 0.05, density=18)
        p.box("webbing", shade(color, 0.6), (w + 0.02, 0.07, 0.07), (0, h * 0.5, s * (d / 4 + 0.03)))
    p.box("webbing", shade(color, 0.6), (w + 0.1, 0.1, 0.16), (0, h, 0))
    for i in range(8):
        share = (i + 0.5) / 8
        for x in (-1, 1):
            deep = d * (1 - share)
            if x < 0 and share < 0.62:
                # The way in is dark, with a flap at each side.
                p.box("plain", "#1c1f18", (0.04, h / 8, deep - 0.1), (x * (w / 2 - 0.12), h * share, 0), skip=("caps", "right"))
                side = max(0.1, deep / 2 - 0.55)
                for z in (-1, 1):
                    p.box("camo", shade(color, 0.85), (0.05, h / 8, side), (x * (w / 2 - 0.04), h * share, z * (deep / 2 - side / 2)), skip=("caps",))
            else:
                p.box("camo", shade(color, 0.85), (0.05, h / 8, deep), (x * (w / 2 - 0.04), h * share, 0), skip=("caps",), density=18)
    p.box("wood", "#8a7050", (0.08, h + 0.12, 0.08), (-w / 2 + 0.05, (h + 0.12) / 2, 0)).box("cross" if variant else "radiation", "#ffffff", (0.02, 0.5, 0.5), (w / 2 + 0.0, 1.1, 0), fit=("right",))


KITS = {
    "environment/nature": {"tree": tree, "stump": stump, "palm": palm, "grass": grass, "shrub": shrub, "rock": rock, "paddy": paddy, "water": water},
    "environment/street": {"lampPole": lamp_pole, "wire": wire, "wall": low_wall, "fencePanel": fence_panel, "bambooPanel": bamboo_panel, "boardPanel": board_panel, "mast": mast, "tent": tent, "scrapHeap": heap, "emptyHeap": empty_heap},
}
