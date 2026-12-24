"""Whatever opens, breaks or is nailed up: doors, windows, containers, locks. The game stretches doors and windows to their size.

A leaf of a door begins at its hinge, at x = 0, and is as wide and high as LEAF in fittingShapes.ts says. A window stands on
its sill. The front is at +z.
"""

from blocky.kit import Kit, Piece, shade

LEAF = (1.2, 2.4)
WINDOW = (2.4, 1.3)
BRASS = "#d0a640"


def hinges(p, color="#5d6468"):
    for y in (0.35, LEAF[1] - 0.35):
        p.box("metal", color, (0.16, 0.07, 0.11), (0.09, y, 0))


def handle(p, color=BRASS):
    p.box("metal", color, (0.05, 0.2, 0.1), (LEAF[0] - 0.12, 1.05, 0)).box("metal", shade(color, 1.1), (0.13, 0.035, 0.17), (LEAF[0] - 0.17, 1.08, 0))


def leaf_bamboo(p):
    wide, high = LEAF
    for i in range(6):
        p.box("bamboo", ("#c9ad6e", "#b89a62", "#d4ba7c")[i % 3], (wide / 6 - 0.012, high - 0.05 - 0.03 * (i % 2), 0.05), ((i + 0.5) * wide / 6, high / 2, 0), grain="all")
    for y in (0.3, 1.25, 2.1):
        p.box("bamboo", "#8f7440", (wide - 0.05, 0.09, 0.1), (wide / 2, y, 0))
        for x in (0.2, 0.6, 1.0):
            p.box("webbing", "#6b5230", (0.05, 0.12, 0.115), (x, y, 0))
    p.rod("bamboo", "#8f7440", (0.1, 0.34, 0.04), (wide - 0.1, 1.2, 0.04), 0.06)
    p.box("webbing", "#8a6a3a", (0.05, 0.24, 0.12), (wide - 0.14, 1.05, 0))


def leaf_wood(p):
    wide, high = LEAF
    p.box("planks", "#a06a42", (wide - 0.02, high - 0.04, 0.06), (wide / 2, high / 2, 0), grain="all", density=22)
    for x in (0.09, wide - 0.09):
        p.box("wood", "#7d5133", (0.16, high - 0.04, 0.08), (x, high / 2, 0), grain="all")
    for y, tall in ((0.12, 0.2), (1.1, 0.16), (high - 0.11, 0.18)):
        p.box("wood", "#7d5133", (wide - 0.3, tall, 0.08), (wide / 2, y, 0))
    for y, tall in ((0.61, 0.62), (1.7, 0.86)):
        p.box("wood", "#b57c50", (wide - 0.52, tall - 0.12, 0.078), (wide / 2, y, 0), grain="all")
    hinges(p)
    handle(p)


def leaf_steel(p):
    wide, high = LEAF
    p.box("metal-plate", "#8fa0a8", (wide - 0.02, high - 0.03, 0.07), (wide / 2, high / 2, 0), density=22)
    for y in (0.16, 1.2, high - 0.16):
        p.box("metal", "#5d6b73", (wide - 0.06, 0.14, 0.1), (wide / 2, y, 0))
    p.box("hazard", "#ffffff", (wide - 0.1, 0.12, 0.085), (wide / 2, 0.42, 0)).box("rust", "#ffffff", (0.34, 0.3, 0.076), (0.3, 0.75, 0))
    for y in (0.7, 1.7):
        p.round("metal", "#c9ced0", 0.06, 0.62, (wide - 0.33, y, 0.0), axis="x")
    hinges(p, "#3f484d")
    p.box("metal", "#2f3639", (0.09, 0.3, 0.13), (wide - 0.12, 1.15, 0)).box("metal", "#d5dadc", (0.05, 0.24, 0.2), (wide - 0.2, 1.15, 0))


def stumps(p, tile, color, thick):
    """What stays on the hinges when a door gives way, with splinters on the floor."""
    for y, tall, wide, turn in ((0.42, 0.84, 0.17, 0), (0.98, 0.3, 0.1, 7), (2.16, 0.42, 0.22, -8)):
        p.box(tile, color, (wide, tall, thick), (wide / 2, y, 0), turn=(0, 0, turn), grain="all")
    for x, z, long, turn in ((0.45, -0.35, 0.7, 18), (0.8, 0.28, 0.5, -34), (0.3, 0.5, 0.36, 70), (0.95, -0.62, 0.44, 50)):
        p.box(tile, shade(color, 0.9), (long, 0.035, 0.12), (x, 0.03 + 0.012 * (turn % 3), z), turn=(0, turn, 0))


def remains_bamboo(p):
    stumps(p, "bamboo", "#b89a62", 0.05)


def remains_wood(p):
    stumps(p, "wood", "#8f5d3a", 0.07)
    p.box("metal", "#5d6468", (0.16, 0.07, 0.11), (0.09, 0.35, 0))


def remains_steel(p):
    p.box("metal-plate", "#8fa0a8", (0.3, 0.9, 0.07), (0.13, 0.46, 0.05), turn=(0, 24, 5), density=22).box("metal", "#5d6b73", (0.2, 0.5, 0.08), (0.1, 2.1, 0.03), turn=(0, 18, -7))
    p.box("metal-plate", "#7f9098", (0.8, 0.05, 0.62), (0.62, 0.04, -0.6), turn=(0, 24, 0), density=22)
    hinges(p, "#3f484d")


def window_frame(p):
    wide, high = WINDOW
    for y in (0.045, high - 0.045):
        p.box("wood", "#d8cfb8", (wide, 0.09, 0.13), (0, y, 0))
    p.box("concrete", "#c4beae", (wide + 0.12, 0.05, 0.4), (0, 0.0, 0))
    for x in (-wide / 2 + 0.045, wide / 2 - 0.045):
        p.box("wood", "#cbbfa6", (0.09, high, 0.12), (x, high / 2, 0), grain="all")
    p.box("wood", "#cbbfa6", (0.07, high, 0.1), (0, high / 2, 0), grain="all")
    p.box("wood", "#cbbfa6", (wide, 0.05, 0.08), (0, high * 0.68, 0))


def pane(p):
    wide, high = WINDOW
    p.box("plain", "#a9ccd4", (wide - 0.12, high - 0.12, 0.016), (0, high / 2, 0))
    for x, long in ((-0.72, 0.5), (-0.6, 0.3), (0.55, 0.62)):
        p.box("plain", "#ffffff", (0.05, long, 0.02), (x, high * 0.55, 0), turn=(0, 0, -32))


def shards(p):
    wide, high = WINDOW
    glass = "#bcd8de"
    for x, y, size, turn in ((-1.05, 0.14, 0.3, 40), (-0.7, 0.1, 0.16, 20), (-0.16, 0.12, 0.24, 52), (0.2, high - 0.13, 0.26, 40), (0.95, high - 0.12, 0.22, 24), (1.06, 0.18, 0.34, 35), (0.6, 0.1, 0.14, 60), (-1.08, high - 0.2, 0.26, 30)):
        p.box("plain", glass, (size, size, 0.016), (x, y, 0), turn=(0, 0, turn))
    for x, z, size, turn in ((-0.5, 0.45, 0.14, 20), (0.3, 0.55, 0.18, 50), (0.8, -0.5, 0.12, 10), (-0.9, -0.45, 0.16, 70)):
        # On the floor, below the sill.
        p.box("plain", glass, (size, 0.01, size * 0.7), (x, -0.88, z), turn=(0, turn, 0))


# Containers. Their sizes are those of CONTAINER_SIZES in shared/src/constants/furniture.ts.


def dark(p, size, place):
    p.box("plain", "#17130f", size, place)


def cabinet(p, open_):
    w, h, d = 1.4, 2.3, 0.6
    wood = "#96683f"
    if not open_:
        p.box("planks", wood, (w - 0.06, h - 0.16, d - 0.05), (0, h / 2, -0.02), grain="all", density=22)
    else:
        for x in (-1, 1):
            p.box("planks", wood, (0.05, h - 0.16, d - 0.05), (x * (w / 2 - 0.055), h / 2, -0.02), grain="all", density=22)
        p.box("planks", shade(wood, 0.6), (w - 0.1, h - 0.16, 0.04), (0, h / 2, -d / 2 + 0.03), density=22)
        for y in (0.75, 1.3, 1.85):
            p.box("planks", shade(wood, 0.9), (w - 0.1, 0.04, d - 0.1), (0, y, -0.02), density=22)
        p.box("cloth", "#4f6f8a", (0.42, 0.14, 0.3), (-0.3, 0.84, 0)).box("cloth", "#a8583f", (0.36, 0.1, 0.28), (0.3, 1.37, 0)).box("cardboard", "#d8b888", (0.3, 0.24, 0.26), (0.32, 0.89, -0.04))
    p.box("wood", shade(wood, 0.75), (w, 0.1, d), (0, 0.05, 0)).box("wood", shade(wood, 0.8), (w + 0.02, 0.08, d + 0.02), (0, h - 0.04, 0))
    for s in (-1, 1):
        turn = 0 if not open_ else s * 78
        with p.moved(s * (w / 2 - 0.05), h / 2, d / 2 - 0.02, (0, turn, 0)):
            x = -s * (w / 4 - 0.035)
            p.box("wood", shade(wood, 1.08), (w / 2 - 0.06, h - 0.24, 0.04), (x, 0, 0), grain="all")
            for y in (-0.52, 0.52):
                p.box("wood", shade(wood, 0.88), (w / 2 - 0.24, 0.78, 0.055), (x, y, 0), grain="all")
            p.box("metal", BRASS, (0.03, 0.16, 0.09), (x * 1.8, 0.0, 0))


def drawers(p, open_):
    w, h, d = 1.2, 0.95, 0.6
    wood = "#a5784c"
    p.box("planks", wood, (w - 0.04, h - 0.1, d - 0.06), (0, h / 2, -0.03), density=22).box("wood", shade(wood, 0.72), (w, 0.07, d), (0, 0.035, 0)).box("planks", shade(wood, 0.85), (w + 0.02, 0.05, d + 0.02), (0, h - 0.025, 0), density=22)
    for i, y in enumerate((0.21, 0.47, 0.73)):
        out = (0.02, 0.3, 0.17)[i] if open_ else 0
        p.box("wood", shade(wood, 1.12), (w - 0.12, 0.22, 0.05), (0, y, d / 2 - 0.035 + out))
        p.box("metal", BRASS, (0.26, 0.035, 0.05), (0, y + 0.02, d / 2 + out))
        if out > 0.1:
            for x in (-1, 1):
                p.box("wood", wood, (0.03, 0.17, out), (x * (w / 2 - 0.09), y, d / 2 - 0.05 + out / 2))
            p.box("wood", shade(wood, 0.6), (w - 0.2, 0.02, out), (0, y - 0.08, d / 2 - 0.05 + out / 2)).box("cloth", ("#c9b48a", "#7f97a3")[i - 1], (0.5, 0.09, out * 0.8), (-0.2, y - 0.02, d / 2 - 0.05 + out / 2))


def freezer(p, open_):
    w, h, d = 1.4, 0.95, 0.8
    white = "#e8ecea"
    p.box("rough", "#4a5256", (w - 0.06, 0.1, d - 0.06), (0, 0.05, 0)).box("metal", white, (w - 0.02, h - 0.18, d - 0.02), (0, h / 2 + 0.01, 0), skip=("top",) if open_ else ())
    p.box("plain", "#3f78b8", (w - 0.3, 0.12, 0.02), (0, 0.55, d / 2 - 0.005)).box("vents", "#9aa5a8", (0.3, 0.16, 0.02), (w / 2 - 0.26, 0.24, d / 2 - 0.005), fit=("front",))
    if not open_:
        p.box("metal", "#f6f8f6", (w, 0.1, d), (0, h - 0.05, 0)).box("metal", "#7f8a8e", (0.34, 0.04, 0.05), (0, h - 0.07, d / 2 + 0.01))
        return
    for s in (-1, 1):
        p.box("metal", white, (0.09, 0.1, d - 0.02), (s * (w / 2 - 0.055), h - 0.12, 0)).box("metal", white, (w - 0.02, 0.1, 0.09), (0, h - 0.12, s * (d / 2 - 0.055)))
    p.box("plain", "#5f7884", (w - 0.18, 0.02, d - 0.18), (0, h - 0.2, 0))
    for x, z, color in ((-0.4, 0.1, "#b8dcea"), (-0.1, -0.14, "#c9483a"), (0.3, 0.06, "#b8dcea"), (0.45, -0.16, "#e6c44a")):
        p.box("cardboard", color, (0.22, 0.1, 0.18), (x, h - 0.15, z), turn=(0, x * 50, 0))
    with p.moved(0, h - 0.06, -d / 2 + 0.05, (-68, 0, 0)):
        p.box("metal", "#f6f8f6", (w, 0.09, d), (0, 0, d / 2 - 0.02)).box("rough", "#4a5256", (w - 0.16, 0.02, d - 0.16), (0, -0.05, d / 2 - 0.02))


def medicine(p, open_):
    w, h, d = 1.2, 2.3, 0.6
    white = "#e6eee8"
    p.box("metal", "#8fb3a4", (w, 0.12, d), (0, 0.06, 0)).box("metal", "#8fb3a4", (w, 0.08, d), (0, h - 0.04, 0))
    for x in (-1, 1):
        p.box("metal", white, (0.05, h - 0.2, d - 0.05), (x * (w / 2 - 0.025), h / 2 + 0.02, -0.02))
    p.box("metal", shade(white, 0.7), (w - 0.1, h - 0.2, 0.04), (0, h / 2 + 0.02, -d / 2 + 0.03))
    p.box("metal", white, (w - 0.08, 0.72, d - 0.07), (0, 0.48, -0.02))
    for y in (0.86, 1.3, 1.74):
        p.box("metal", "#c9d6cf", (w - 0.1, 0.03, d - 0.1), (0, y, -0.02))
        for i in range(5):
            if (i + int(y * 10)) % (3 if open_ else 2) == 0:
                p.box("goods" if i % 2 else "metal", ("#ffffff", "#c9483a", "#f2f2ea", "#4f8fa8", "#ffffff")[i], (0.13, 0.2 + 0.04 * (i % 3), 0.13), (-0.42 + i * 0.21, y + 0.13, -0.05), fit=("front",))
    for s in (-1, 1):
        turn = 0 if not open_ else s * 82
        with p.moved(s * (w / 2 - 0.03), 1.55, d / 2 - 0.02, (0, turn, 0)):
            x = -s * (w / 4 - 0.02)
            for y in (-0.66, 0.66):
                p.box("metal", white, (w / 2 - 0.04, 0.1, 0.04), (x, y, 0))
            for dx in (-1, 1):
                p.box("metal", white, (0.07, 1.36, 0.04), (x + dx * (w / 4 - 0.055), 0, 0))
            p.box("metal", "#7f8a8e", (0.03, 0.16, 0.08), (x * 1.75, -0.1, 0))
    p.box("cross", "#ffffff", (0.4, 0.4, 0.02), (0, 0.48, d / 2 - 0.05), fit=("front",))


def weapon_case(p, open_):
    w, h, d = 1.4, 0.8, 0.6
    green = "#5f7048"
    low = 0.52
    p.box("metal", green, (w - 0.03, low, d - 0.03), (0, low / 2, 0), skip=("top",) if open_ else ())
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("metal", "#3a4236", (0.12, 0.12, 0.12), (x * (w / 2 - 0.06), 0.06, z * (d / 2 - 0.06)))
        p.box("webbing", "#3a3a2c", (0.07, low + 0.01, d + 0.01), (x * 0.45, low / 2, 0))
    p.box("label", "#ffffff", (0.34, 0.16, 0.01), (0, 0.3, d / 2 - 0.008), fit=("front",))
    for x in (-0.22, 0.22):
        p.box("metal", "#c9ced0", (0.09, 0.12, 0.05), (x, low - 0.02, d / 2 - 0.01))
    if not open_:
        p.box("metal", shade(green, 1.1), (w, h - low, d), (0, (h + low) / 2, 0))
        for x in (-1, 1):
            p.box("webbing", "#3a3a2c", (0.07, h - low + 0.02, d + 0.02), (x * 0.45, (h + low) / 2, 0))
        p.box("metal", "#2f3630", (0.4, 0.04, 0.05), (0, h + 0.02, 0))
        return
    for s in (-1, 1):
        p.box("metal", green, (0.04, 0.1, d - 0.03), (s * (w / 2 - 0.035), low - 0.05, 0)).box("metal", green, (w - 0.03, 0.1, 0.04), (0, low - 0.05, s * (d / 2 - 0.035)))
    p.box("rough", "#26282a", (w - 0.1, 0.02, d - 0.1), (0, low - 0.1, 0)).box("rough", "#4a4f52", (0.7, 0.04, 0.07), (-0.1, low - 0.07, -0.08)).box("rough", "#4a4f52", (0.08, 0.05, 0.2), (-0.32, low - 0.07, -0.01)).box("metal", BRASS, (0.2, 0.05, 0.12), (0.4, low - 0.07, 0.1))
    with p.moved(0, low, -d / 2 + 0.04, (-72, 0, 0)):
        p.box("metal", shade(green, 1.1), (w, h - low - 0.06, d), (0, 0.1, d / 2 - 0.03)).box("rough", "#26282a", (w - 0.1, 0.03, d - 0.1), (0, -0.02, d / 2 - 0.03))


def crate(p, open_):
    w, h, d = 1.6, 1.2, 1.6
    p.box("crate", "#e0c090", (w - 0.06, h - 0.04, d - 0.06), (0, h / 2, 0), fit=("sides", "ends") if open_ else ("sides", "ends", "top"), skip=("bottom", "top") if open_ else ("bottom",))
    for y in (0.06, h - 0.06):
        if open_ and y > 0.1:
            for s in (-1, 1):
                p.box("wood", "#b08a58", (w, 0.12, 0.09), (0, y, s * (d / 2 - 0.045))).box("wood", "#b08a58", (0.09, 0.12, d - 0.18), (s * (w / 2 - 0.045), y, 0))
        else:
            p.box("wood", "#b08a58", (w, 0.12, d), (0, y, 0), skip=("caps",) if y < 0.1 else ())
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("wood", "#a07a4a", (0.12, h - 0.2, 0.12), (x * (w / 2 - 0.05), h / 2, z * (d / 2 - 0.05)), skip=("caps",))
    if not open_:
        p.box("planks", "#c9a068", (w - 0.2, 0.02, d - 0.2), (0, h + 0.005, 0), skip=("bottom",))
        return
    p.box("blades", "#c9b070", (w - 0.18, 0.02, d - 0.18), (0, h - 0.24, 0))
    for x, z, turn in ((-0.35, 0.3, 14), (0.3, -0.2, -20), (0.4, 0.42, 40)):
        p.box("cardboard", "#d8b888", (0.4, 0.14, 0.3), (x, h - 0.17, z), turn=(0, turn, 0))
    # The lid stands behind it.
    with p.moved(0, 0.74, -d / 2 - 0.02, (-9, 0, 0)):
        p.box("planks", "#c9a068", (w - 0.06, d - 0.2, 0.05), (0, 0, 0))
        for x in (-0.5, 0.5):
            p.box("wood", "#a07a4a", (0.14, d - 0.25, 0.08), (x, 0, 0), grain="all")


# Locks.


def padlock(p):
    for x in (-1, 1):
        p.box("metal", "#5b6468", (0.3, 0.1, 0.05), (x * 0.32, 0, 0))
        for dx in (-0.1, 0.1):
            p.box("metal", "#c9ced0", (0.03, 0.03, 0.07), (x * 0.32 + dx, 0, 0))
    for x in (-0.19, 0, 0.19):
        p.box("metal", "#8f989c", (0.13, 0.05, 0.03), (x, 0.0, 0.045), turn=(0, 0, x * 90))
    p.box("metal", BRASS, (0.2, 0.18, 0.09), (0, -0.17, 0.07)).box("plain", "#2a2520", (0.03, 0.06, 0.095), (0, -0.18, 0.07))
    for x in (-0.065, 0.065):
        p.box("metal", "#d5dadc", (0.03, 0.14, 0.035), (x, -0.04, 0.07))
    p.box("metal", "#d5dadc", (0.16, 0.03, 0.035), (0, 0.035, 0.07))


def keypad(p, light):
    p.box("metal-plate", "#5b666b", (0.3, 0.46, 0.05)).box("rough", "#22272a", (0.25, 0.41, 0.075))
    p.box("lamp", light, (0.18, 0.05, 0.02), (0, 0.15, 0.04), material="glow")
    for row in range(4):
        for column in range(3):
            p.box("plain", "#d5dad4" if row < 3 else ("#c9483a", "#d5dad4", "#5fae6c")[column], (0.05, 0.05, 0.03), ((column - 1) * 0.072, 0.07 - row * 0.072, 0.035))


#: How long a ladder is, as LADDER_LENGTH in fittingShapes.ts.
LADDER = 4.4


def ladder(p):
    for side in (-1, 1):
        p.box("bamboo", "#c9ad6e", (0.08, LADDER, 0.09), (side * 0.26, LADDER / 2, 0), grain="all")
    for i in range(12):
        y = 0.3 + i * 0.36
        p.box("wood", ("#a07a4c", "#8f6c42")[i % 2], (0.52, 0.06, 0.06), (0, y, 0))
        for side in (-1, 1):
            p.box("webbing", "#6b5230", (0.1, 0.1, 0.11), (side * 0.26, y, 0))


CONTAINERS = {"cabinet": cabinet, "drawers": drawers, "freezer": freezer, "medicineCabinet": medicine, "weaponCase": weapon_case, "crate": crate}


def build(only=None):
    kit = Kit("props/fittings")

    def add(name, draw, *arguments, ground=False, density=26):
        piece = Piece(name, density=density)
        draw(piece, *arguments)
        kit.add(piece, ao=0.45, reach=0.5, ground=ground)

    for material, leaf, remains in (("bamboo", leaf_bamboo, remains_bamboo), ("wood", leaf_wood, remains_wood), ("steel", leaf_steel, remains_steel)):
        add(f"leaf-{material}", leaf)
        add(f"remains-{material}", remains, ground=True)
    add("windowFrame", window_frame)
    add("shards", shards)
    add("ladder", ladder, ground=True)
    add("pane", pane)
    for name, draw in CONTAINERS.items():
        add(name, draw, False, ground=True)
        add(f"{name}-open", draw, True, ground=True)
    add("padlock", padlock, density=60)
    add("keypad-locked", keypad, "#ff3a26", density=60)
    add("keypad-open", keypad, "#3dff6a", density=60)
    kit.export()
