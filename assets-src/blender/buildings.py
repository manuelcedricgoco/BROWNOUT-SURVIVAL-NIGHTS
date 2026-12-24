"""Everything with walls: `buildings:landmarks`, `:places` and `:safehouse`.

The boxes are those that the server collides with, so walls fill them and nothing low sticks out of them.
"""

import math

from blocky.kit import mix, shade
from blocky.town import build_kits, door, gable, length_of, ruin, side, sign, slope, spread, tiers, town, window

SIDES = ("front", "back", "left", "right")
FOOT = "#8d8676"


def build(only=None):
    big = {"ao": 0.5, "reach": 1.1}
    build_kits(KITS, only, church=big, municipalHall=big, bunkerFloor={"ground": False}, buildingTop={"ground": False}, buildingRoof={"ground": False}, safehouseRoof={"ground": False}, mound={"ground": True}, pane={"ground": False, "reach": 0.2}, lintel={"ground": False})


def looks(variant, index):
    """Which windows are lit differs between houses."""
    return ("lit", "jalousie", "dark", "lit", "broken", "jalousie", "boarded")[(variant * 2 + index * 3) % 7]


def shell(p, w, h, d, tile, color, foot=FOOT, foot_tile="concrete", foot_high=0.45, corners=None):
    p.box(tile, color, (w, h, d), (0, h / 2, 0), skip=("caps",))
    p.box(foot_tile, foot, (w + 0.08, foot_high, d + 0.08), (0, foot_high / 2, 0), skip=("bottom",))
    if corners:
        for x in (-1, 1):
            for z in (-1, 1):
                p.box("concrete", corners, (0.26, h, 0.26), (x * (w / 2 - 0.08), h / 2, z * (d / 2 - 0.08)), skip=("caps",))


DARK = "#2a2825"


def sari_sari(p, w, h, d, variant):
    """The corner shop: a counter behind bars, sachets on strings, and a sign from a soft drink company."""
    paint = ("#7fa6b0", "#d2a06a")[variant]
    shell(p, w, h, d, "plaster-worn", paint, corners=shade(paint, 0.8))
    p.box("planks", shade(paint, 0.85), (w + 0.05, 1.0, d + 0.05), (0, 0.5, 0), skip=("bottom",))
    with side(p, "front", w, d):
        p.box("goods", "#ffffff", (2.3, 1.05, 0.05), (-0.45, 1.65, 0.0), fit=("front",), material="power-light")
        p.box("planks", "#c49a62", (2.6, 0.08, 0.15), (-0.45, 1.08, 0.07))
        for i in range(9):
            p.box("metal", "#3a3f42", (0.025, 1.08, 0.025), (-1.5 + i * 0.262, 1.65, 0.05), skip=("caps",))
        for y in (1.4, 1.95):
            p.box("metal", "#3a3f42", (2.3, 0.025, 0.025), (-0.45, y, 0.055))
        for i in range(7):
            color = ("#d8452e", "#e9c63f", "#4f9f52", "#3f78b8", "#e08a34")[(i * 3 + variant) % 5]
            p.box("plain", color, (0.13, 0.36 + 0.06 * (i % 3), 0.02), (-1.38 + i * 0.31, 2.0, 0.09))
        door(p, w / 2 - 0.62, 0.85, 1.95, color="#cfe0c4" if variant else "#e6c9a0", step=False)
        # An awning over the counter, in the stripes of every market.
        for i in range(8):
            p.limb("cloth", "#c23a2e" if i % 2 else "#efe6d0", (-1.6 + i * 0.33, 2.2, 0.7), (-1.6 + i * 0.33, 2.55, 0.02), 0.33, 0.035)
        sign(p, "sign-sari", 2.6, 0.62, -0.3, 2.95, 0.14)
    for name in ("left", "right"):
        with side(p, name, w, d):
            window(p, 0.6, 1.8, 0.9, 0.8, "jalousie" if name == "left" else "lit", bars=True)
            p.box("label", "#f4e0a0", (0.5, 0.7, 0.02), (-0.9, 1.7, 0.02), fit=("front",)).box("notice", "#ffffff", (0.4, 0.5, 0.02), (-1.6, 1.6, 0.02), fit=("front",))
    slope(p, "corrugated-rust", "#ffffff", w + 0.7, (h + 0.1, -d / 2 - 0.35), (h + 0.85, d / 2 + 0.2), 0.08)
    for i in range(4):
        # Closes the wedge below the roof.
        deep = d * (1 - (i + 0.6) / 4)
        p.box("planks-old", "#b39a74", (w, 0.2, deep), (0, h + 0.1 + i * 0.18, (d - deep) / 2 - 0.02), skip=("caps",))
    p.box("plaster", shade(paint, 0.9), (w, 0.8, 0.12), (0, h + 0.36, d / 2 - 0.08))


# Landmarks.


def church(p, w, h, d, _):
    """San Dalisay's old church of coral stone. The tower stands over its door."""
    stone, trim = "#cbbd9f", "#e0d4b6"
    p.box("stone", stone, (w, h, d), (0, h / 2, 0), skip=("caps",), density=12).box("stone", "#9a8d74", (w + 0.12, 0.9, d + 0.12), (0, 0.45, 0), skip=("bottom",))
    p.box("concrete", trim, (w + 0.2, 0.3, d + 0.2), (0, h - 0.15, 0))
    gable(p, w, d, h, 4.6, "corrugated", "#96503c", end=("stone", stone), over=0.55, along="z")
    for name in ("left", "right"):
        with side(p, name, w, d):
            for i, x in enumerate(spread(d, 4.2, 1.5)):
                lit = (i + (name == "left")) % 2 == 0
                p.box("window-lit" if lit else "window", "#ffd9a0" if lit else "#ffffff", (1.05, 2.5, 0.05), (x, 4.6, 0.01), skip=("back",), material="power-light" if lit else "blocks", density=16)
                for step, (wide, y) in enumerate(((1.5, 5.98), (1.05, 6.16), (0.6, 6.34))):
                    p.box("stone", trim, (wide, 0.18, 0.13), (x, y, 0.03), skip=("back",))
                p.box("stone", trim, (1.5, 0.2, 0.15), (x, 3.25, 0.04), skip=("back",))
                for s in (-1, 1):
                    p.box("stone", trim, (0.2, 2.7, 0.12), (x + s * 0.63, 4.6, 0.03), skip=("back",))
                # Buttresses against earthquakes, no deeper than a hand.
                p.box("stone", "#b3a68a", (0.7, 5.6, 0.14), (x + 2.1, 2.8, 0.06), skip=("back", "bottom"))
    with side(p, "front", w, d):
        for x in (-w / 2 + 0.5, -4.4, 4.4, w / 2 - 0.5):
            p.box("stone", trim, (0.55, h, 0.14), (x, h / 2, 0.06), skip=("back", "caps"))
            p.box("stone", trim, (0.8, 0.35, 0.18), (x, h - 0.5, 0.08), skip=("back",)).box("stone", trim, (0.8, 0.5, 0.15), (x, 0.25, 0.07), skip=("back", "bottom"))
        for x in (-6.1, 6.1):
            p.box("window", "#ffffff", (0.9, 1.9, 0.05), (x, 4.6, 0.01), fit=("front",)).box("stone", trim, (1.3, 0.2, 0.13), (x, 5.65, 0.04)).box("stone", trim, (1.3, 0.2, 0.13), (x, 3.55, 0.04))
            # Saints in their niches.
            p.box("stone", "#8d8068", (0.8, 1.5, 0.04), (x, 2.2, 0.01)).box("stone", "#e6dfcc", (0.34, 0.85, 0.12), (x, 1.95, 0.06)).box("stone", "#e6dfcc", (0.2, 0.22, 0.12), (x, 2.5, 0.06))
    # The tower.
    front = d / 2 - 2.05
    with p.moved(0, 0, front):
        for y0, y1, wide in ((0, 9.6, 4.2), (9.6, 14.6, 3.7)):
            p.box("stone", shade(stone, 1.03), (wide, y1 - y0, wide), (0, (y0 + y1) / 2, 0), skip=("caps",), density=12)
            p.box("concrete", trim, (wide + 0.4, 0.28, wide + 0.4), (0, y1, 0))
            for x in (-1, 1):
                for z in (-1, 1):
                    p.box("stone", trim, (0.42, y1 - y0, 0.42), (x * wide / 2 * 0.93, (y0 + y1) / 2, z * wide / 2 * 0.93), skip=("caps",))
        for name in SIDES:
            with side(p, name, 3.7, 3.7):
                # The openings of the belfry, and a bell in each.
                p.box("plain", "#17140f", (1.5, 2.5, 0.05), (0, 12.3, 0.01), skip=("back",))
                p.box("stone", trim, (1.9, 0.22, 0.14), (0, 13.65, 0.05)).box("stone", trim, (1.9, 0.18, 0.16), (0, 11.0, 0.06))
                p.box("metal", "#b98b3e", (0.62, 0.5, 0.1), (0, 12.6, 0.06)).box("metal", "#a87a30", (0.8, 0.16, 0.12), (0, 12.3, 0.06)).box("metal", "#8a6526", (0.14, 0.2, 0.08), (0, 12.15, 0.06))
        tiers(p, 3.7, 3.7, 14.7, 2.9, "corrugated", "#96503c", over=0.35, steps=6, top=0.14)
        p.box("metal", "#e6dcc0", (0.2, 2.1, 0.2), (0, 18.5, 0)).box("metal", "#e6dcc0", (1.15, 0.2, 0.2), (0, 18.9, 0))
        with side(p, "front", 4.2, 4.2):
            p.box("door", "#d8a878", (2.2, 3.4, 0.06), (0, 1.72, 0.02), fit=("front",))
            for s in (-1, 1):
                p.box("stone", trim, (0.36, 3.6, 0.14), (s * 1.28, 1.8, 0.05), skip=("bottom",))
            for wide, y in ((3.1, 3.72), (2.3, 4.0), (1.4, 4.26)):
                p.box("stone", trim, (wide, 0.28, 0.15), (0, y, 0.05))
            p.box("stone", "#8d8068", (1.3, 1.3, 0.06), (0, 7.4, 0.02)).box("window-lit", "#ffcf8a", (0.95, 0.95, 0.08), (0, 7.4, 0.03), fit=("front",), material="power-light").box("window-lit", "#ff9a6a", (0.62, 0.62, 0.1), (0, 7.4, 0.03), turn=(0, 0, 45), fit=("front",), material="power-light")
            p.box("concrete", "#a39d8e", (3.0, 0.12, 0.14), (0, 0.06, 0.07), skip=("bottom",))


def municipal_hall(p, w, h, d, _):
    """Two floors, columns, and the flag."""
    paint, trim = "#d8d0b4", "#f0ead6"
    p.box("plaster", paint, (w, h, d), (0, h / 2, 0), skip=("caps",), density=16).box("concrete", "#8d8676", (w + 0.1, 0.7, d + 0.1), (0, 0.35, 0), skip=("bottom",))
    for y in (4.0, h - 0.15):
        p.box("concrete", trim, (w + 0.22, 0.26, d + 0.22), (0, y, 0))
    index = 0
    for name in SIDES:
        with side(p, name, w, d):
            long = length_of(name, w, d)
            for y in (2.15, 5.85):
                for x in spread(long, 3.0, 1.0):
                    index += 1
                    if name == "front" and y < 3 and abs(x) < 1.8:
                        continue
                    window(p, x, y, 1.35, 1.6, ("lit", "dark", "jalousie", "broken", "lit", "dark", "boarded")[index * 3 % 7], frame="#5a7a62")
            if name in ("front", "back"):
                for x in (-w / 2 + 0.3, -6, -3, 3, 6, w / 2 - 0.3):
                    p.box("plaster", trim, (0.42, h, 0.15), (x, h / 2, 0.06), skip=("back", "caps")).box("concrete", trim, (0.62, 0.3, 0.2), (x, h - 0.45, 0.07), skip=("back",))
            if name == "front":
                door(p, 0, 2.0, 2.7, color="#d8a878", frame=trim)
                sign(p, "sign-hall", 6.4, 1.1, 0, 4.0, 0.2, board="#5a4a38")
                p.box("concrete", trim, (4.4, 0.18, 0.5), (0, 3.05, 0.2))
                p.rod("metal", "#c9ced0", (4.6, 4.6, 0.15), (5.1, 7.4, 1.0), 0.06)
                # The flag, torn by last year's storm.
                for i, (y, color) in enumerate(((0.2, "#3b5fa8"), (-0.12, "#b8372c"))):
                    p.box("cloth", color, (0.04, 0.32, 1.0 - 0.25 * i), (5.02, 6.75 + y, 0.32 - 0.12 * i))
                p.box("cloth", "#efe9d8", (0.05, 0.3, 0.3), (5.02, 6.8, 0.7), turn=(45, 0, 0))
    tiers(p, w, d, h, 2.5, "corrugated", "#5f7a6a", over=0.5, steps=5, top=0.3)
    p.box("plaster", paint, (2.2, 1.6, 2.2), (0, h + 2.7, 0)).box("gauge", "#ffffff", (1.1, 1.1, 0.06), (0, h + 2.85, 1.11), fit=("front",)).box("gauge", "#ffffff", (1.1, 1.1, 0.06), (0, h + 2.85, -1.11), fit=("back",))
    tiers(p, 2.2, 2.2, h + 3.5, 0.9, "corrugated", "#5f7a6a", over=0.2, steps=3)


def filling_station(p, w, h, d, _):
    """The shop of a petrol station. Its front and its back both face a road."""
    shell(p, w, h, d, "plaster-worn", "#e0d8c4", corners="#c23a2e")
    p.box("plain", "#c23a2e", (w + 0.06, 0.5, d + 0.06), (0, 1.0, 0)).box("plain", "#efe6d0", (w + 0.07, 0.1, d + 0.07), (0, 1.3, 0))
    p.box("plain", "#c23a2e", (w + 1.0, 0.55, d + 1.0), (0, h + 0.1, 0)).box("plain", "#efe6d0", (w + 1.04, 0.15, d + 1.04), (0, h + 0.1, 0)).box("concrete", "#8d8a80", (w + 0.8, 0.06, d + 0.8), (0, h + 0.4, 0))
    for name in ("front", "back"):
        with side(p, name, w, d):
            p.box("window-lit", "#ffffff", (3.2, 1.35, 0.05), (-2, 1.85, 0.01), material="power-light", skip=("back",))
            for i in range(4):
                p.box("metal", "#c9ced0", (0.07, 1.45, 0.08), (-3.55 + i * 1.04, 1.85, 0.04))
            for y in (1.14, 2.56):
                p.box("metal", "#c9ced0", (3.3, 0.08, 0.09), (-2, y, 0.04))
            door(p, 1.6, 1.1, 2.15, color="#cfe0e6", tile="door-steel")
            sign(p, "sign-gas", 4.6, 0.8, 0, h - 0.5, 0.14, board="#8e2a1b")
            # Pumps against the wall, long empty.
            p.box("metal", "#d8d2c0", (0.62, 1.5, 0.14), (3.4, 0.75, 0.07), skip=("back", "bottom")).box("metal", "#c23a2e", (0.64, 0.4, 0.15), (3.4, 1.35, 0.075)).box("gauge", "#ffffff", (0.36, 0.3, 0.02), (3.4, 1.36, 0.155), fit=("front",)).rod("rough", "#1f1f1f", (3.12, 1.1, 0.12), (3.12, 0.3, 0.12), 0.05)
    for name in ("left", "right"):
        with side(p, name, w, d):
            window(p, 1.2, 1.95, 1.2, 0.8, "jalousie")
            p.box("notice", "#ffffff", (0.7, 0.9, 0.03), (-1.4, 1.95, 0.02), fit=("front",))
    p.box("vents", "#a9b3b6", (1.2, 0.8, 1.0), (2.4, h + 0.8, 0))
    # The sign that can be seen from the road.
    for x in (-3.9, -2.9):
        p.box("metal", "#8d9499", (0.14, 2.6, 0.14), (x, h + 1.6, 0))
    p.box("plain", "#c23a2e", (2.4, 1.0, 0.24), (-3.4, h + 2.6, 0)).box("sign-gas", "#ffffff", (2.2, 0.75, 0.26), (-3.4, h + 2.6, 0), fit=("ends",), skip=("caps", "sides"))


def water_tower(p, w, h, d, _):
    foot, tank = w / 2 - 0.15, h - 4
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("metal-worn", "#8d979c", (0.24, tank, 0.24), (x * foot, tank / 2, z * foot), skip=("caps",)).box("concrete", "#8d8a80", (0.36, 0.3, 0.36), (x * (foot - 0.02), 0.15, z * (foot - 0.02)))
    levels = (0.4, 3.2, 6.0, tank)
    for name in SIDES:
        with side(p, name, foot * 2, foot * 2):
            for y0, y1 in zip(levels, levels[1:]):
                p.box("metal-worn", "#7d868b", (foot * 2, 0.12, 0.1), (0, y1 - 0.1, 0))
                p.rod("metal", "#7d868b", (-foot, y0, 0), (foot, y1 - 0.15, 0), 0.06).rod("metal", "#7d868b", (foot, y0, 0), (-foot, y1 - 0.15, 0), 0.06)
    p.box("planks-old", "#a3937a", (w + 0.3, 0.14, d + 0.3), (0, tank + 0.02, 0))
    p.round("metal-plate", "#a9bcbf", w, 3, (0, tank + 1.55, 0), steps=3).round("plain", "#3f8f68", w + 0.05, 0.6, (0, tank + 1.55, 0), steps=3)
    for i in range(3):
        p.round("corrugated-rust", "#d0d8d8", w + 0.2 - i * 0.95, 0.32, (0, tank + 3.2 + i * 0.3, 0), steps=2)
    p.round("metal", "#7d868b", 0.3, tank, (0, tank / 2, 0))
    for x in (-0.2, 0.2):
        p.box("metal", "#b9b3a0", (0.05, h - 1.6, 0.05), (x, (h - 1.6) / 2, d / 2 - 0.05))
    for i in range(24):
        p.box("metal", "#b9b3a0", (0.4, 0.04, 0.04), (0, 0.4 + i * 0.46, d / 2 - 0.05))


# Places that can be entered. The number of a look is that of the building.

WALLS = (
    ("plaster", "#dbe4dc", "#6fa396"),
    ("plaster", "#e0d3a4", "#5f8a5a"),
    ("blocks-wall", "#cdc7b6", "#6d8794"),
    ("plaster-worn", "#d9b48a", "#9a5a40"),
    ("plaster-worn", "#a9c3cc", "#4f7488"),
    ("plaster-worn", "#e0c880", "#a8683a"),
    ("planks", "#98a27a", "#5d6640"),
    ("concrete", "#98a27a", "#5d6640"),
)


def building_wall(p, w, h, d, look):
    tile, color, foot = WALLS[look]
    p.box(tile, color, (w, h, d), (0, h / 2, 0), skip=("bottom",), density=16)
    p.box("plaster-foot", foot, (w + 0.02, 1.0, d + 0.04), (0, 0.5, 0), skip=("bottom",), density=16)
    p.box("wood" if look in (1, 6) else "plain", shade(foot, 0.75), (w + 0.03, 0.07, d + 0.06), (0, 1.02, 0), skip=("bottom",))
    if look in (2, 7) and w > 5:
        for x in spread(w, 3.4, 0.4):
            p.box("concrete", "#a8a496", (0.36, h, d + 0.12), (x + 0.2, h / 2, 0), skip=("caps",))


def lintel(p, w, h, d, look):
    tile, color, foot = WALLS[look]
    p.box(tile, color, (w, h, d), (0, h / 2, 0), density=16)
    p.box("wood", shade(foot, 0.75), (w, 0.12, d + 0.08), (0, 0.06, 0))


def pane(p, w, h, d, look):
    """Both sides of a wall."""
    for turn in (0, 180):
        with p.moved(turn=(0, turn, 0)):
            with p.moved(0, 0, d / 2):
                window(p, 0, 0, w, h, ("lit", "jalousie", "broken")[look], bars=look == 2)


def flat_roof(p, w, h, d, color, eaves=0.4):
    """People walk on it, so its edge is low."""
    p.box("concrete", color, (w + 0.4, 0.25, d + eaves), (0, h + 0.125, 0), density=12)
    for s in (-1, 1):
        if eaves:
            p.box("concrete", shade(color, 0.85), (w + 0.4, 0.14, 0.2), (0, h + 0.315, s * ((d + eaves) / 2 - 0.1)), density=12)
        p.box("concrete", shade(color, 0.85), (0.2, 0.14, d + eaves - (0.4 if eaves else 0)), (s * (w / 2 + 0.1), h + 0.315, 0), density=12)


def tubes(p, h, places):
    """Lamps along the ceiling, which work while there is power."""
    for x, z in places:
        p.box("metal", "#d8d8d0", (1.3, 0.05, 0.2), (x, h - 0.03, z), skip=("top",)).box("lamp", "#ffffff", (1.15, 0.05, 0.07), (x, h - 0.08, z), material="power-light", skip=("top",))


def hatch(p, x, y, z):
    """Flat, because people walk over it."""
    p.box("metal-plate", "#8d979c", (1.3, 0.07, 1.1), (x, y + 0.03, z), skip=("bottom",)).box("rust", "#ffffff", (0.3, 0.05, 0.08), (x, y + 0.08, z + 0.35), skip=("bottom",))


def building_roof(p, w, h, d, look):
    """Of the places that a ladder reaches, with the lamps below. It can come down."""
    if look == 0:
        flat_roof(p, w, h, d, "#a3aca6")
        tubes(p, h, [(x, z) for x in (-9, -3, 3, 9) for z in (-5.5, 4.5)])
        with side(p, "back", w, d):
            sign(p, "sign-hospital", 7.2, 1.3, 0, h + 1.15, 0.3, board="#4f6a64")
            for x in (-3.2, 3.2):
                p.box("metal", "#7d868b", (0.12, 1.2, 0.12), (x, h + 0.6, 0.2))
            p.box("cross", "#ffffff", (1.5, 1.5, 0.12), (5.2, h + 1.2, 0.3), fit=("front",))
        for x, z in ((-7, 2), (4, 4), (8, -5)):
            hatch(p, x, h + 0.25, z)
    elif look in (3, 4, 5):
        flat_roof(p, w, h, d, ("#a39a8c", "#98a2a4", "#a8a08a")[look - 3], eaves=0)
        tubes(p, h, [(-2, 0), (2, 0)])
        hatch(p, 1.5 + look % 2, h + 0.25, -1.5 + look % 3)
    elif look == 6:
        gable(p, w, d, h, 1.55, "corrugated", "#6d7650", end=("planks", "#98a27a"), over=0.2)
        p.box("planks", "#a8a080", (w, 0.06, d), (0, h - 0.03, 0), skip=("top", "sides", "ends"), density=16)
        tubes(p, h - 0.05, [(x, 0) for x in (-4.5, 0, 4.5)])
    else:
        flat_roof(p, w, h, d, "#838870")
        tubes(p, h, [(-2.5, 0), (2.5, 0)])
        for x in (-4, -2.6, -1.2, 0.2):
            p.box("cloth-filthy", "#b3a176", (1.3, 0.3, 0.5), (x, h + 0.52, d / 2 - 0.05)).box("cloth-filthy", "#a8966c", (1.25, 0.28, 0.45), (x + 0.6, h + 0.79, d / 2 - 0.05))


def building_top(p, w, h, d, look):
    """The floor and the signs of a place, and the roof of those that no ladder reaches."""
    floors = (("floor-tiles", "#c9d6cf"), ("planks", "#a88a62"), ("concrete", "#a39d8e"), ("floor-tiles", "#c9b89a"), ("floor-tiles", "#a9b8bc"), ("floor-tiles", "#c9bb8a"), ("planks", "#8d8064"), ("concrete", "#8d8a80"))
    p.box(floors[look][0], floors[look][1], (w, 0.09, d), (0, 0.045, 0), skip=("bottom",), density=16)
    if look == 0:
        with side(p, "back", w, d):
            p.box("cross", "#ffffff", (1.25, 1.25, 0.1), (-4, 3.3, 0.06), fit=("front",))
            # The porch over the way in.
            p.box("concrete", "#c9d2cc", (4.2, 0.2, 1.7), (-4.4 + 0.2, 2.75, 0.85)).box("plain", "#6fa396", (4.24, 0.08, 1.74), (-4.2, 2.75, 0.85))
    elif look == 1:
        gable(p, w, d, h, 1.9, "corrugated", "#a04a38", end=("planks", "#e0d3a4"), over=0.6)
        p.box("planks", "#c9bb94", (w, 0.06, d), (0, h - 0.03, 0), skip=("top", "sides", "ends"), density=16)
        tubes(p, h - 0.05, [(x, -2.2) for x in (-9.5, -5, 5, 9.5)] + [(x, 2.9) for x in (-7, 0, 7)])
        with side(p, "front", w, d):
            sign(p, "sign-school", 8.8, 1.15, 0, 3.95, 0.1, board="#3f5a3a")
        for x in (-6.5, 6.5):
            # Blackboards, on the wall at the back of both rooms.
            with p.moved(x - 0.2 if x < 0 else x + 0.2, 0, -d / 2 + 0.41):
                p.box("wood", "#8a6a44", (3.3, 1.35, 0.05), (0, 2.65, 0)).box("blackboard", "#ffffff", (3.1, 1.15, 0.02), (0, 2.65, 0.03), fit=("front",)).box("wood", "#8a6a44", (3.1, 0.04, 0.1), (0, 2.02, 0.05))
        p.rod("metal", "#d8dcdc", (0, h + 1.8, 0), (0, h + 4.8, 0), 0.07).box("cloth", "#3b5fa8", (0.9, 0.28, 0.03), (0.48, h + 4.55, 0)).box("cloth", "#b8372c", (0.75, 0.28, 0.03), (0.4, h + 4.27, 0))
    elif look == 2:
        # A roof in two parts with a gap for the hot air, on open trusses.
        for s in (-1, 1):
            slope(p, "corrugated", "#7d949c" if s > 0 else "#74898f", w + 1.2, (h - 0.2, s * (d / 2 + 0.6)), (h + 2.0, s * 1.6), 0.09)
            slope(p, "corrugated", "#8aa0a6", 9, (h + 2.35, s * 2.3), (h + 3.1, 0), 0.09)
            p.box("slats", "#6d8794", (8.6, 0.5, 0.08), (0, h + 2.15, s * 1.75))
        for x in (-8.7, 8.7):
            for i in range(5):
                share = (i + 0.4) / 5
                p.box("corrugated", "#8a9ca2", (0.12, 0.42, (d - 0.2) * (1 - share * 0.8)), (x, h + 0.2 + i * 0.41, 0), skip=("caps",))
        for x in (-6, -2, 2, 6):
            p.box("metal-worn", "#6d777c", (0.12, 0.14, d - 0.6), (x, h - 0.12, 0)).box("metal", "#6d777c", (0.1, 2.2, 0.1), (x, h + 0.9, 0))
            for s in (-1, 1):
                p.rod("metal", "#6d777c", (x, h - 0.1, s * (d / 2 - 0.6)), (x, h + 1.75, s * 1.7), 0.1)
        tubes(p, h - 0.25, [(x, z) for x in (-4, 0, 4) for z in (-3.5, 3.5)])
        for name in ("front", "back"):
            with side(p, name, w, d):
                sign(p, "sign-market", 9.6, 1.2, 0, 4.15, 0.1, board="#8e2a1b")
        # Flags of plastic, left over from the fiesta.
        for z in (-2.2, 2.2):
            for i in range(28):
                p.box("cloth", ("#d8452e", "#e9c63f", "#4f9f52", "#3f78b8")[i % 4], (0.24, 0.26, 0.02), (-8.1 + i * 0.6, h - 0.55 - 0.18 * math.sin(i / 27 * math.pi), z))
    elif look in (3, 4, 5):
        name, board = (("sign-botika", "#2f5a48"), ("sign-hardware", "#2f4a66"), ("sign-grocery", "#8e4a1b"))[look - 3]
        with side(p, "left", w, d):
            sign(p, name, 6.6, 1.05, 0, h - 0.2, 0.2, board=board)
            for i in range(12):
                p.limb("cloth", (("#3f8f68", "#4f7fae", "#d08a34")[look - 3], "#efe6d0")[i % 2], (-3.85 + i * 0.7, 2.62, 1.0), (-3.85 + i * 0.7, 3.0, 0.05), 0.7, 0.04)
            for s in (-1, 1):
                # Rolled up shutters in their boxes.
                p.box("slats", "#8d979c", (0.3, 2.2, 0.1), (s * 4.25, 1.2, 0.02))
    elif look == 6:
        with side(p, "back", w, d):
            sign(p, "sign-camp", 4.4, 0.8, -4, h - 0.45, 0.1, board="#3f4a2c")
    else:
        with side(p, "front", w, d):
            p.box("hazard", "#ffffff", (4.4, 0.22, 0.06), (0, 2.62, 0.02)).box("radiation", "#ffffff", (0.8, 0.8, 0.05), (3.6, 1.9, 0.02), fit=("front",))


def bunker_wall(p, w, h, d, _):
    p.box("concrete", "#a9aca0", (w, h, d), (0, h / 2, 0), skip=("bottom",), density=16)
    p.box("plaster-foot", "#6d7a6c", (w + 0.03, 0.95, d + 0.04), (0, 0.47, 0), skip=("bottom",), density=16).box("hazard", "#ffffff", (w + 0.035, 0.12, d + 0.045), (0, 1.0, 0))
    if w > 5:
        for s in (-1, 1):
            p.round("metal-worn", "#8d8f86", 0.13, w - 0.3, (0, min(h, 2.8) - 0.35, s * (d / 2 + 0.07)), axis="x").round("rust", "#ffffff", 0.08, w - 0.3, (0, min(h, 2.8) - 0.52, s * (d / 2 + 0.05)), axis="x")


def bunker_floor(p, w, high, d, _):
    data = town()
    bunker, ramp = data["bunker"], data["ramp"]
    floor = bunker["floor"]
    p.box("floor-tiles", "#8d9088", (w, 0.2, d), (0, floor - 0.1, 0), skip=("bottom", "sides", "ends"), density=16)
    p.box("grate", "#7d8280", (1.4, 0.02, d - 2), (-1.4, floor + 0.01, 0), skip=("bottom",))
    # The way down, with boards against slipping.
    x0, x1 = ramp["fromX"] - bunker["x"], ramp["toX"] - bunker["x"]
    z = ramp["z"] - bunker["z"]
    long = math.hypot(x0 - x1, floor)
    slant = math.degrees(math.atan2(-floor, x0 - x1))
    middle = ((x0 + x1) / 2 + math.sin(math.radians(slant)) * 0.1, floor / 2 - math.cos(math.radians(slant)) * 0.1, z)
    with p.moved(*middle, (0, 0, slant)):
        p.box("concrete", "#a39f92", (long, 0.2, ramp["width"]), skip=("bottom",), density=16)
        for i in range(12):
            p.box("hazard" if i in (0, 11) else "metal", "#ffffff" if i in (0, 11) else "#7d8280", (0.12, 0.02, ramp["width"] - 0.2), (-long / 2 + 0.4 + i * (long - 0.8) / 11, 0.105, 0), skip=("bottom",))
    # Cages around the red lamps.
    for lx, lz in ((bunker["width"] / 2 - 0.1, 0), (0.3, 4.5), (0.3, -4.5), (-0.3, 4.5), (-0.3, -4.5)):
        for s in (-0.3, 0, 0.3):
            p.box("metal", "#5d6468", (0.17, 0.2, 0.03), (lx, bunker["ceiling"] - 0.2, lz + s))


def mound(p, w, h, d, _):
    """The hill over the bunker, with its ceiling below."""
    p.box("concrete", "#7d8078", (w, 0.2, d), (0, -0.1, 0), skip=("top", "sides", "ends"), density=16)
    p.box({"top": "turf", "all": "earth"}, {"top": "#8fa060", "all": "#a08a68"}, (w, h, d), (0, h / 2, 0), skip=("bottom",), density=12)
    p.box({"top": "turf", "all": "turf"}, "#7d8f52", (w + 0.06, 0.3, d + 0.06), (0, h - 0.13, 0), skip=("bottom",), density=12)
    for x, z in ((-6, 4), (3, -5)):
        p.round("metal-worn", "#8d979c", 0.6, 0.5, (x, h + 0.25, z)).round("metal", "#6d767b", 0.85, 0.12, (x, h + 0.55, z))
    p.box("metal-plate", "#7d868b", (1.4, 0.14, 1.4), (7, h + 0.07, 5)).box("rust", "#ffffff", (0.5, 0.08, 0.1), (7, h + 0.17, 5))
    for x, z, s in ((-9, -7, 0.7), (9.5, -6, 0.9), (-3, 7.5, 0.6), (5, 0, 0.5)):
        p.box("stone", "#a8a496", (s, s * 0.6, s * 0.8), (x, h + s * 0.2, z), turn=(0, x * 20, 0))


# Safehouse.


def safehouse_wall(p, w, h, d, _):
    p.box("blocks-wall", "#c2c8bc", (w, h, d), (0, h / 2, 0), skip=("bottom",), density=16)
    p.box("plaster-foot", "#5f9480", (w + 0.03, 1.05, d + 0.04), (0, 0.52, 0), skip=("bottom",), density=16).box("wood", "#3f6257", (w + 0.04, 0.08, d + 0.06), (0, 1.07, 0))
    if w > 3:
        # Boards and sheets that somebody nailed on.
        for s in (-1, 1):
            p.box("planks-old", "#b39a74", (1.7, 0.2, 0.05), (-w * 0.18, 1.75, s * (d / 2 + 0.025)), turn=(0, 0, 5 * s)).box("planks-old", "#a88f6a", (1.6, 0.2, 0.05), (-w * 0.16, 2.15, s * (d / 2 + 0.025)), turn=(0, 0, -4)).box("corrugated-rust", "#e6e6e6", (1.0, 1.35, 0.05), (w * 0.27, 1.6, s * (d / 2 + 0.03)), turn=(0, 0, 2 * s))


def safehouse_roof(p, w, h, d, _):
    """With the beams and the lamp below. It can come down."""
    p.box("planks", "#a8946c", (w + 0.5, 0.14, d + 0.5), (0, h + 0.09, 0), density=16)
    for x in (-4, -1.4, 1.4, 4):
        p.box("wood", "#7d6444", (0.14, 0.16, d), (x, h - 0.06, 0), grain=("bottom",))
    gable(p, w, d, h + 0.16, 1.9, "corrugated", "#4a7d6c", end=("planks", "#b8c0ac"), over=0.4)
    p.box("metal-plate", "#8d979c", (2.4, 0.04, 1.6), (2.6, h + 1.35, d / 4 + 0.2), turn=(21, 0, 0)).box("rust", "#ffffff", (1.6, 0.05, 1.1), (-3.2, h + 1.25, -d / 4 - 0.4), turn=(-21, 0, 0))
    p.box("metal", "#3a3f42", (0.03, 0.45, 0.03), (0, h - 0.3, 0)).box("metal", "#5f7a6a", (0.42, 0.12, 0.42), (0, h - 0.55, 0)).box("lamp", "#fff0c8", (0.2, 0.12, 0.2), (0, h - 0.65, 0), material="power-light")


def safehouse_top(p, w, h, d, _):
    """Floor and lintels, and the sign outside."""
    p.box("floor-tiles", "#a8a08a", (w, 0.08, d), (0, 0.04, 0), skip=("bottom",), density=16)
    p.box("cloth", "#8a4a3c", (3.0, 0.02, 2.0), (-1.2, 0.09, 0.5), skip=("bottom",)).box("cloth", "#c49a62", (2.6, 0.022, 1.6), (-1.2, 0.09, 0.5), skip=("bottom",))
    lintels = (((2.4, h - 2.2, 0.4), (0, (h + 2.2) / 2, d / 2)), ((2.4, h - 2.2, 0.4), (3.5, (h + 2.2) / 2, -d / 2)), ((0.4, 0.5, 2.4), (-w / 2, h - 0.25, 0)))
    for size, place in lintels:
        p.box("blocks-wall", "#c2c8bc", size, place, density=16)
    p.box("wood", "#6b5a40", (2.6, 0.14, 0.48), (0, 2.27, d / 2)).box("wood", "#6b5a40", (2.6, 0.14, 0.48), (3.5, 2.27, -d / 2))
    # Broken blocks around the hole in the wall.
    for y, z in ((2.62, -1.05), (2.6, 0.9), (2.66, 0.35)):
        p.box("blocks-wall", "#b3b9ae", (0.38, 0.24, 0.3), (-w / 2, y, z))
    with side(p, "front", w, d):
        sign(p, "sign-safe", 4.0, 0.66, 0, h - 0.5, 0.3, board="#3f4f42")


KITS = {
    "buildings/landmarks": {"church": church, "municipalHall": municipal_hall, "sariSari": sari_sari, "fillingStation": filling_station, "waterTower": water_tower},
    "buildings/places": {"buildingWall": building_wall, "lintel": lintel, "pane": pane, "buildingTop": building_top, "bunkerWall": bunker_wall, "bunkerFloor": bunker_floor, "mound": mound},
    "buildings/safehouse": {"safehouseWall": safehouse_wall, "safehouseTop": safehouse_top, "safehouseRoof": safehouse_roof, "buildingRoof": building_roof, "ruin": ruin},
}
