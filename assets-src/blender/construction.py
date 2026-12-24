"""What players build: `construction`, walls, roofs and barricades in the sizes of BUILD in shared/src/constants/building.ts.

A wall stands along x with its middle at x = 0, and its outer side at +z. A roof lies over a square, with the floor of the room at y = 0.
"""

from blocky.kit import Kit, Piece, shade

SQUARE, HIGH, THICK, LOW = 3.0, 2.6, 0.2, 1.1
LONG = SQUARE + THICK
OPENING, DOORWAY, WINDOW_TOP, SILL = 2.4, 2.4, 2.2, 0.9
POST = "#6b4f33"
SIDES = (-1, 1)


def build(only=None):
    kit = Kit("gameplay/parts")
    for name, draw in PARTS.items():
        piece = Piece(name, density=26)
        draw(piece)
        kit.add(piece, ao=0.45, reach=0.35, ground=not name.endswith("Roof"))
    kit.export()


def gaps(shape):
    """The solid pieces around the opening: width, from, to and middle."""
    if shape == "wall":
        return [(LONG, 0, HIGH, 0)]
    side = (LONG - OPENING) / 2
    pieces = [(side, 0, HIGH, s * (LONG - side) / 2) for s in SIDES]
    pieces.append((OPENING, DOORWAY if shape == "door" else WINDOW_TOP, HIGH, 0))
    if shape == "window":
        pieces.append((OPENING, 0, SILL, 0))
    return pieces


def frame(p, shape):
    """Posts and beams, which look out a little on both sides."""
    for s in SIDES:
        p.box("wood", POST, (0.13, HIGH - 0.01, THICK), (s * (LONG / 2 - 0.066), HIGH / 2, 0), grain="all")
    if shape == "wall":
        p.rod("wood", shade(POST, 0.9), (-1.4, 0.3, -0.075), (1.4, 2.3, -0.075), 0.07)
        return
    for s in SIDES:
        p.box("wood", shade(POST, 1.1), (0.08, HIGH - 0.02, THICK * 0.96), (s * (OPENING / 2 + 0.04), HIGH / 2, 0), grain="all")
    top = DOORWAY if shape == "door" else WINDOW_TOP
    p.box("wood", shade(POST, 1.1), (OPENING + 0.16, 0.08, THICK * 0.98), (0, top + 0.04, 0))
    if shape == "window":
        p.box("wood", shade(POST, 1.1), (OPENING + 0.2, 0.06, THICK + 0.06), (0, SILL - 0.03, 0))


def wooden(shape):
    def draw(p):
        colors = ("#b08654", "#a37a4a", "#bb925f", "#9a7245")
        for part, (wide, low, high, x) in enumerate(gaps(shape)):
            count = max(1, round((high - low) / 0.29))
            tall = (high - low) / count
            for i in range(count):
                y = low + (i + 0.5) * tall
                out = 0.008 * ((i + part) % 3)
                p.box("wood", colors[(i * 3 + part) % 4], (wide, tall - 0.012, 0.055), (x, y, 0.05 + out), skip=("sides",) if wide == LONG else ())
            # Behind the boards there is something thin, so nobody looks through the gaps.
            p.box("planks-old", "#8f7450", (wide, high - low, 0.05), (x, (low + high) / 2, 0.0))
        frame(p, shape)
        for s in SIDES:
            for y in (0.3, 1.0, 1.7, 2.35):
                p.box("metal", "#3f4447", (0.03, 0.03, 0.012), (s * (LONG / 2 - 0.16), y, 0.097), skip=("back",))

    return draw


def sheets(shape):
    def draw(p):
        colors = ("#c3cbce", "#b3bcc0", "#cfd5d6")
        for part, (wide, low, high, x) in enumerate(gaps(shape)):
            count = max(1, round(wide / 0.82))
            step = wide / count
            for i in range(count):
                rusty = (i + part) % 3 == 1
                p.box("corrugated-rust" if rusty else "corrugated", colors[(i + part) % 3], (step + 0.02, high - low - 0.02 * (i % 2), 0.05), (x - wide / 2 + (i + 0.5) * step, (low + high) / 2, 0.035 + 0.012 * (i % 2)))
            p.box("rust", "#d8d0c8", (wide, high - low, 0.03), (x, (low + high) / 2, -0.01))
        frame(p, shape)
        if shape == "wall":
            for y in (0.7, 1.9):
                p.box("metal", "#5d6468", (LONG - 0.26, 0.09, 0.03), (0, y, 0.085)).box("wood", shade(POST, 0.95), (LONG - 0.26, 0.09, 0.05), (0, y, -0.05))
        for s in SIDES:
            for y in (0.2, 0.9, 1.6, 2.4):
                p.box("metal", "#e2e8ea", (0.035, 0.035, 0.014), (s * (LONG / 2 - 0.16), y, 0.093), skip=("back",))

    return draw


def roof(tile, colors, under):
    def draw(p):
        for x in (-1.0, 0, 1.0):
            p.box("wood", POST, (0.1, 0.12, SQUARE), (x, HIGH - 0.03, 0), grain="all")
        p.box(under, "#a08258", (SQUARE, 0.03, SQUARE), (0, HIGH + 0.035, 0), skip=("sides", "ends"))
        count = len(colors)
        deep = SQUARE / count
        for i, color in enumerate(colors):
            # Each course lies a little on the next.
            p.box(tile, color, (SQUARE - 0.01 * (i % 2), 0.05, deep + 0.05), (0, HIGH + 0.075 + 0.012 * (i % 2), -SQUARE / 2 + (i + 0.5) * deep), turn=(1.2, 0, 0), grain=("top", "bottom") if tile == "wood" else ())
        for s in SIDES:
            p.box("wood", shade(POST, 1.15), (SQUARE, 0.1, 0.05), (0, HIGH + 0.04, s * (SQUARE / 2 - 0.025)))

    return draw


def barricade(p):
    for x in (-1.45, -0.5, 0.5, 1.45):
        p.box("wood", POST, (0.12, LOW, 0.12), (x, LOW / 2, 0), grain="all")
    for y, tall, color, turn in ((0.2, 0.24, "#a37a4a", 0.8), (0.52, 0.22, "#b08654", -1.0), (0.82, 0.24, "#9a7245", 0.5)):
        p.box("wood", color, (LONG - 0.04, tall, 0.05), (0, y, 0.085), turn=(0, 0, turn))
    p.box("planks-old", "#b39a74", (LONG, 0.06, 0.2), (0, LOW - 0.03, 0.02))
    p.rod("wood", shade(POST, 1.1), (-1.3, 0.15, -0.085), (1.3, 0.95, -0.085), 0.09)
    p.box("corrugated-rust", "#dfe3e4", (0.9, 0.7, 0.03), (0.75, 0.42, 0.125), turn=(0, 0, 3))
    for s in SIDES:
        # Props on the inner side.
        p.rod("wood", shade(POST, 0.9), (s * 1.0, 0.9, -0.04), (s * 1.0, 0.05, -0.42), 0.08)


PARTS = {
    "woodWall": wooden("wall"),
    "woodWindow": wooden("window"),
    "woodDoor": wooden("door"),
    "woodRoof": roof("wood", ("#a37a4a", "#b08654", "#9a7245", "#ab814f", "#b98f5b", "#a07848", "#ae8552"), "planks-old"),
    "barricade": barricade,
    "sheetWall": sheets("wall"),
    "sheetWindow": sheets("window"),
    "sheetDoor": sheets("door"),
    "sheetRoof": roof("corrugated-rust", ("#cfd5d6", "#c3b8ae", "#d6dadb", "#bfc6c9"), "rust"),
}
