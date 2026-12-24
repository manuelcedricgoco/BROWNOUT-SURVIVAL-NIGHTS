"""What lies around and goes into bags: `items:tools` and `items:supplies`. Centred, with the front towards -z."""

from blocky.kit import Kit, Piece, shade

BRASS = "#d9b86a"
TIN = "#d5d8d8"


def build(only=None):
    for path, items in (("tools/tools", TOOLS), ("gameplay/supplies", SUPPLIES)):
        if only and not path.endswith(only):
            continue
        kit = Kit(path)
        for name, draw in items.items():
            piece = Piece(name, density=88)
            # Drawn with the front to +z, like everything else.
            with piece.moved(turn=(0, 180, 0)):
                draw(piece)
            kit.add(piece, ao=0.5, reach=0.09)
        kit.export()


def ammo(color, label, long, wide):
    def draw(p):
        p.box("cardboard", color, (0.36, 0.17, 0.24), (0, -0.01, 0)).box("cardboard", shade(color, 0.8), (0.37, 0.02, 0.25), (0, 0.075, 0))
        p.box("label", label, (0.24, 0.1, 0.004), (0, -0.01, 0.122), fit=("front",)).box("label", label, (0.24, 0.1, 0.004), (0, -0.01, -0.122), fit=("back",))
        for x in (-0.12, -0.04, 0.04, 0.12):
            for z in (-0.05, 0.05):
                p.box("metal", BRASS, (wide, long * 0.62, wide), (x, 0.085 + long * 0.31, z)).box("metal", "#a5663a", (wide * 0.62, long * 0.4, wide * 0.62), (x, 0.085 + long * 0.8, z))

    return draw


def shells(p):
    p.box("cardboard", "#c0503a", (0.36, 0.17, 0.24), (0, -0.02, 0)).box("cardboard", "#8e3626", (0.37, 0.02, 0.25), (0, 0.065, 0))
    for side, face in ((1, "front"), (-1, "back")):
        p.box("label", "#f2dfa8", (0.24, 0.1, 0.004), (0, -0.02, side * 0.122), fit=(face,))
    for x in (-0.11, 0, 0.11):
        for z in (-0.05, 0.05):
            p.box("metal", BRASS, (0.068, 0.035, 0.068), (x, 0.09, z)).box("plain", "#c23a2a", (0.06, 0.08, 0.06), (x, 0.145, z)).box("plain", "#8e2a1b", (0.036, 0.006, 0.036), (x, 0.187, z))


def belt(p):
    p.box("metal-worn", "#7a8256", (0.42, 0.26, 0.2), (0, -0.01, 0)).box("metal", "#5f6741", (0.435, 0.045, 0.215), (0, 0.125, 0))
    p.box("metal", "#3a3f2a", (0.2, 0.02, 0.035), (0, 0.185, 0))
    for x in (-0.09, 0.09):
        p.box("metal", "#3a3f2a", (0.02, 0.045, 0.035), (x, 0.165, 0))
    for side, face in ((1, "front"), (-1, "back")):
        p.box("radiation", "#ffffff", (0.13, 0.13, 0.006), (-0.1, -0.02, side * 0.102), fit=(face,)).box("label", "#e6dfb8", (0.13, 0.08, 0.006), (0.09, -0.02, side * 0.102), fit=(face,))
    for i in range(7):
        x = 0.24 + (i % 2) * 0.004
        p.box("metal", BRASS, (0.03, 0.022, 0.12), (x, 0.09 - i * 0.034, 0.0)).box("metal", "#a5663a", (0.02, 0.015, 0.04), (x, 0.09 - i * 0.034, 0.075))


def can(p, wide, high, color, band, tall_label=True):
    p.round("plain", color, wide, high - 0.03).round("plain", band, wide + 0.006, high * 0.3, (0, high * 0.05, 0))
    for y in (-1, 1):
        p.round("metal", TIN, wide + 0.014, 0.02, (0, y * (high / 2 - 0.01), 0))
    p.round("metal", shade(TIN, 0.85), wide * 0.8, 0.01, (0, high / 2 + 0.002, 0)).box("metal", TIN, (wide * 0.14, 0.012, wide * 0.4), (0, high / 2 + 0.01, wide * 0.1))


def sardines(p):
    can(p, 0.2, 0.34, "#c23a2a", "#e9c63f")
    # A fish, so that everybody knows.
    with p.moved(0, 0.018, 0.108):
        p.box("plain", "#3b6f8f", (0.1, 0.036, 0.008)).box("plain", "#3b6f8f", (0.02, 0.055, 0.008), (0.055, 0, 0)).box("plain", "#dfe9ec", (0.07, 0.012, 0.01), (-0.005, -0.012, 0)).box("plain", "#14191c", (0.01, 0.01, 0.011), (-0.036, 0.006, 0))
    p.box("label", "#fff3cf", (0.08, 0.06, 0.004), (0, -0.09, 0.097), fit=("front",))


def corned_beef(p):
    for y, wide, deep in ((-0.09, 0.32, 0.24), (-0.03, 0.305, 0.225), (0.03, 0.29, 0.21), (0.085, 0.275, 0.195)):
        p.box("plain", "#8a3a30" if abs(y) > 0.05 else "#e8d9ac", (wide, 0.062, deep), (0, y, 0))
    p.box("metal", TIN, (0.335, 0.018, 0.255), (0, -0.122, 0)).box("metal", TIN, (0.29, 0.018, 0.21), (0, 0.122, 0))
    p.box("plain", "#6b2f2a", (0.15, 0.05, 0.01), (0, 0.0, 0.11)).box("plain", "#4d1f1b", (0.03, 0.04, 0.012), (-0.085, 0.012, 0.11)).box("plain", "#e6d9b0", (0.012, 0.028, 0.012), (-0.1, 0.04, 0.11))
    p.rod("metal", "#b9bec0", (0.06, 0.135, 0.02), (0.13, 0.15, 0.05), 0.014)


def cocktail(p):
    can(p, 0.32, 0.22, "#4f8f42", "#f0e6c4")
    for x, y, color in ((-0.08, 0.0, "#f09a34"), (-0.01, 0.015, "#d8452e"), (0.06, -0.005, "#f2dc62"), (0.105, 0.01, "#9ec94a")):
        p.box("plain", color, (0.055, 0.055, 0.03), (x, y, 0.15 if abs(x) < 0.07 else 0.137)).box("plain", shade(color, 1.25), (0.016, 0.016, 0.004), (x - 0.012, y + 0.012, 0.166 if abs(x) < 0.07 else 0.153))


def mre(p):
    p.box("cloth", "#9c8a5f", (0.35, 0.42, 0.085)).box("cloth", "#7f6f4a", (0.37, 0.035, 0.045), (0, 0.225, 0)).box("cloth", "#7f6f4a", (0.37, 0.035, 0.045), (0, -0.225, 0))
    for side, face in ((1, "front"), (-1, "back")):
        p.box("label", "#cfc094", (0.24, 0.22, 0.004), (0, 0.03, side * 0.045), fit=(face,))
        p.box("plain", "#3f4a2c", (0.24, 0.035, 0.005), (0, -0.13, side * 0.045))


def bottle(p, body, full=True):
    p.round("plain", body, 0.2, 0.3, (0, -0.05, 0)).round("plain", shade(body, 1.1), 0.15, 0.05, (0, 0.12, 0)).round("plain", shade(body, 1.15), 0.09, 0.05, (0, 0.165, 0))
    for y in (-0.14, -0.1) if full else (-0.14, -0.08, -0.02, 0.04):
        p.round("plain", shade(body, 0.85), 0.206, 0.012, (0, y, 0))
    if full:
        p.round("plain", "#eaf3f5", 0.21, 0.1, (0, 0.01, 0)).round("plain", "#2f6fae", 0.212, 0.025, (0, -0.02, 0)).round("plain", "#f4f7f7", 0.1, 0.045, (0, 0.205, 0))
        p.box("plain", "#2f6fae", (0.03, 0.05, 0.01), (0, 0.025, 0.103)).box("plain", "#2f6fae", (0.05, 0.02, 0.01), (0, 0.018, 0.103))
        p.box("plain", "#dff2fa", (0.014, 0.18, 0.01), (0.05, -0.09, 0.098))


def empty(p):
    with p.moved(turn=(0, 0, 70)):
        bottle(p, "#c5dde3", full=False)


def energy(p):
    can(p, 0.15, 0.38, "#26306e", "#26306e")
    for x, y in ((0.012, 0.07), (0, 0.025), (-0.012, -0.02), (0.014, -0.02), (0.002, -0.065), (-0.01, -0.11)):
        p.box("plain", "#e6ee4a", (0.035, 0.05, 0.012), (x, y, 0.076))


def cure(p):
    p.round("plain", "#dcecee", 0.095, 0.3, (0.0, 0, 0), axis="x").round("plain", "#63e070", 0.099, 0.17, (0.055, 0, 0), axis="x")
    for x in (-0.02, 0.03, 0.08, 0.13):
        p.box("plain", "#2f6b38", (0.006, 0.05, 0.012), (x, 0.02, 0.048))
    p.round("metal", TIN, 0.06, 0.04, (0.165, 0, 0), axis="x").box("metal", "#e6eaeb", (0.14, 0.012, 0.012), (0.25, 0, 0))
    p.round("plain", "#f4f6f6", 0.034, 0.11, (-0.2, 0, 0), axis="x").box("plain", "#f4f6f6", (0.018, 0.13, 0.13), (-0.26, 0, 0)).box("plain", "#e2e7e7", (0.02, 0.17, 0.07), (-0.155, 0, 0))


def bandage(p):
    p.round("cloth", "#f2ecdc", 0.26, 0.19, axis="z").round("cloth", "#d3cab2", 0.19, 0.196, axis="z").round("cloth", "#f2ecdc", 0.13, 0.202, axis="z").round("plain", "#7d7560", 0.06, 0.206, axis="z")
    p.box("cloth", "#f2ecdc", (0.2, 0.018, 0.19), (0.12, -0.121, 0)).box("cloth", "#e2dac4", (0.05, 0.016, 0.19), (0.235, -0.11, 0), turn=(0, 0, 25)).box("plain", "#c23a2a", (0.05, 0.004, 0.05), (0.13, -0.11, 0.03))


def first_aid(p):
    p.box("plain", "#eef3ee", (0.44, 0.13, 0.28), (0, -0.075, 0)).box("plain", "#f6f9f6", (0.45, 0.14, 0.29), (0, 0.065, 0)).box("plain", "#9aa79e", (0.446, 0.012, 0.286), (0, -0.007, 0))
    for side, face in ((1, "front"), (-1, "back")):
        p.box("cross", "#ffffff", (0.17, 0.17, 0.008), (0, 0.01, side * 0.146), fit=(face,))
    p.box("cross", "#ffffff", (0.15, 0.006, 0.15), (0, 0.137, 0), fit=("top",))
    for x in (-0.15, 0.15):
        p.box("metal", "#b9c0bd", (0.04, 0.05, 0.012), (x, 0, 0.148))
    p.box("rough", "#3a4a42", (0.17, 0.022, 0.035), (0, 0.185, 0))
    for x in (-0.075, 0.075):
        p.box("rough", "#3a4a42", (0.022, 0.05, 0.035), (x, 0.16, 0))


def pills(p):
    p.round("plain", "#e8812f", 0.19, 0.23, (0, -0.02, 0)).round("plain", "#f7f7f2", 0.21, 0.07, (0, 0.13, 0)).round("plain", "#dcdcd4", 0.216, 0.014, (0, 0.105, 0))
    p.box("label", "#ffffff", (0.13, 0.12, 0.006), (0, -0.02, 0.096), fit=("front",)).box("label", "#ffffff", (0.13, 0.12, 0.006), (0, -0.02, -0.096), fit=("back",))
    p.box("plain", "#ffc48a", (0.012, 0.19, 0.008), (0.07, -0.02, 0.087))


def battery(p):
    for x in (-0.085, 0.085):
        p.round("plain", "#e8c53a", 0.135, 0.17, (x, 0.04, 0)).round("plain", "#2f3134", 0.138, 0.09, (x, -0.085, 0)).round("metal", TIN, 0.12, 0.014, (x, 0.13, 0)).round("metal", TIN, 0.05, 0.03, (x, 0.148, 0))
        p.box("plain", "#2f3134", (0.045, 0.014, 0.01), (x, 0.08, 0.066)).box("plain", "#2f3134", (0.014, 0.045, 0.01), (x, 0.08, 0.066)).box("plain", "#c23a2a", (0.02, 0.05, 0.01), (x, 0.01, 0.067))


def garment(tile, color, trim, extra=None):
    """Laid out as if it hung from a line."""

    def draw(p):
        p.box(tile, color, (0.38, 0.46, 0.15), (0, -0.02, 0)).box(tile, shade(color, 0.85), (0.385, 0.045, 0.156), (0, -0.235, 0))
        for side in (-1, 1):
            with p.moved(side * 0.19, 0.17, 0, (0, 0, side * 16)):
                p.box(tile, shade(color, 0.95), (0.125, 0.3, 0.135), (side * 0.045, -0.12, 0)).box(tile, shade(color, 0.88), (0.115, 0.15, 0.125), (side * 0.045, -0.33, 0)).box(tile, trim, (0.122, 0.035, 0.131), (side * 0.045, -0.39, 0))
            p.box(tile, shade(color, 0.92), (0.115, 0.1, 0.02), (side * 0.11, -0.12, 0.08))
        p.box("cloth", trim, (0.02, 0.45, 0.01), (0, -0.02, 0.078)).box("plain", "#1f1c1a", (0.17, 0.02, 0.1), (0, 0.211, 0))
        if extra:
            extra(p)

    return draw


def hoodie(p):
    p.box("cloth", "#70767e", (0.27, 0.13, 0.12), (0, 0.24, -0.05)).box("cloth", "#4f545a", (0.18, 0.09, 0.03), (0, 0.24, 0.0))
    for side in (-1, 1):
        p.box("plain", "#e6e6e0", (0.012, 0.13, 0.012), (side * 0.045, 0.13, 0.082))


def denim(p):
    p.box("denim", "#5c82b3", (0.27, 0.05, 0.17), (0, 0.215, 0))
    for side in (-1, 1):
        p.box("denim", "#5c82b3", (0.105, 0.035, 0.03), (side * 0.11, 0.11, 0.08)).box("denim", "#46689a", (0.095, 0.08, 0.02), (side * 0.11, 0.055, 0.08)).box("metal", BRASS, (0.016, 0.016, 0.035), (side * 0.11, 0.1, 0.082))
    p.box("cloth", "#c23a2a", (0.16, 0.16, 0.012), (0, 0.03, -0.08)).box("plain", "#f2dd9a", (0.08, 0.08, 0.016), (0, 0.03, -0.08), turn=(0, 0, 45))


def riding(p):
    p.box("rough", "#c9642c", (0.386, 0.05, 0.156), (0, 0.06, 0)).box("leather", "#4a423d", (0.25, 0.05, 0.165), (0, 0.215, 0)).box("metal", TIN, (0.03, 0.2, 0.014), (0.07, 0.05, 0.079), turn=(0, 0, 20))
    for side in (-1, 1):
        p.box("leather", "#4a423d", (0.12, 0.05, 0.17), (side * 0.2, 0.19, 0), turn=(0, 0, -side * 18))


def vest(tile, color, trim, extra):
    def draw(p):
        p.box(tile, color, (0.43, 0.36, 0.17), (0, -0.07, 0)).box(tile, shade(color, 0.85), (0.32, 0.12, 0.15), (0, 0.15, 0)).box("plain", "#1f1c1a", (0.13, 0.04, 0.12), (0, 0.195, 0.0))
        for side in (-1, 1):
            p.box("webbing", trim, (0.085, 0.11, 0.19), (side * 0.13, 0.215, 0)).box("webbing", trim, (0.02, 0.07, 0.1), (side * 0.222, -0.08, 0))
        extra(p)

    return draw


def light_vest(p):
    for y in (-0.16, -0.02):
        p.box("plain", "#e6ebc4", (0.436, 0.035, 0.176), (0, y, 0))
    p.box("metal", TIN, (0.012, 0.36, 0.01), (0, -0.07, 0.088))


def police_vest(p):
    for side, face in ((1, "front"), (-1, "back")):
        p.box("sign-police", "#ffffff", (0.28, 0.1, 0.008), (0, 0.03, side * 0.088), fit=(face,))
    for x in (-0.13, 0, 0.13):
        p.box("webbing", "#18213a", (0.1, 0.12, 0.05), (x, -0.16, 0.1)).box("webbing", "#24304f", (0.105, 0.03, 0.055), (x, -0.105, 0.1))
    p.box("rough", "#15181d", (0.05, 0.1, 0.04), (0.16, 0.06, 0.1))


def military_vest(p):
    for x in (-0.14, 0, 0.14):
        p.box("webbing", "#6d7650", (0.12, 0.15, 0.065), (x, -0.13, 0.11)).box("webbing", "#525b3a", (0.125, 0.04, 0.07), (x, -0.065, 0.111))
    for y in (0.0, 0.05, 0.1):
        p.box("webbing", "#525b3a", (0.33 if y > 0.08 else 0.436, 0.022, 0.176), (0, y, 0))


def pack(tile, color, dark, size, extra=None):
    def draw(p):
        with p.moved(scale=size):
            p.box(tile, color, (0.38, 0.46, 0.2), (0, -0.02, 0)).box(tile, dark, (0.4, 0.1, 0.225), (0, 0.2, 0)).box(tile, shade(color, 0.9), (0.27, 0.19, 0.07), (0, -0.1, 0.13)).box(tile, dark, (0.28, 0.05, 0.075), (0, -0.02, 0.131))
            p.box("metal", BRASS, (0.035, 0.035, 0.01), (0, -0.045, 0.172)).box("leather", "#3a2d24", (0.1, 0.03, 0.03), (0, 0.265, -0.05))
            for side in (-1, 1):
                p.box("webbing", "#4a4036", (0.055, 0.4, 0.03), (side * 0.11, 0.0, -0.115)).box("leather", "#3a2d24", (0.025, 0.16, 0.012), (side * 0.1, 0.13, 0.116)).box("metal", BRASS, (0.035, 0.025, 0.014), (side * 0.1, 0.08, 0.117))
        if extra:
            extra(p)

    return draw


def hiking(p):
    p.round("cloth", "#5a93a0", 0.15, 0.44, (0, 0.34, 0), axis="x")
    for x in (-0.13, 0.13):
        p.box("webbing", "#3a3630", (0.03, 0.165, 0.165), (x, 0.34, 0))
    p.box("metal", "#c9ced0", (0.07, 0.18, 0.07), (0.24, -0.08, 0)).box("rough", "#3a3f45", (0.076, 0.03, 0.076), (0.24, 0.025, 0)).box("webbing", "#d8c89a", (0.045, 0.25, 0.09), (-0.225, 0.0, 0))


def soldier(p):
    p.round("camo", "#8c9668", 0.16, 0.52, (0, 0.4, 0), axis="x")
    for side in (-1, 1):
        p.box("camo", "#7d875c", (0.1, 0.29, 0.2), (side * 0.29, -0.11, 0)).box("webbing", "#4a5236", (0.106, 0.045, 0.206), (side * 0.29, 0.02, 0)).box("webbing", "#4a5236", (0.03, 0.175, 0.175), (side * 0.16, 0.4, 0))


def key(color, mark):
    """Larger than life, or nobody would ever find one. The tag tells which vehicle it is for."""

    def draw(p):
        steel = "#d5d9da"
        p.box("rough", "#2c2f33", (0.14, 0.12, 0.045), (-0.14, 0.13, 0)).box("plain", color, (0.06, 0.05, 0.05), (-0.14, 0.135, 0))
        p.box("metal", steel, (0.22, 0.045, 0.02), (0.04, 0.13, 0))
        for x, long in ((0.05, 0.035), (0.09, 0.05), (0.13, 0.03)):
            p.box("metal", steel, (0.022, long, 0.02), (x, 0.108 - long / 2, 0))
        for x, y in ((-0.2, 0.045), (-0.16, 0.045)):
            p.box("metal", steel, (0.014, 0.07, 0.016), (x, y, 0))
        p.box("metal", steel, (0.054, 0.014, 0.016), (-0.18, 0.015, 0))
        p.box("leather", color, (0.25, 0.19, 0.035), (-0.05, -0.09, 0)).box("leather", shade(color, 0.7), (0.262, 0.202, 0.02), (-0.05, -0.09, 0)).box("metal", steel, (0.03, 0.03, 0.04), (-0.15, -0.02, 0))
        for z in (0.019, -0.019):
            with p.moved(-0.045, -0.1, z):
                mark(p)

    return draw


def _tricycle(p):
    for x in (-0.06, 0, 0.06):
        p.box("plain", "#2c2313", (0.035, 0.035, 0.006), (x, -0.035, 0))
    p.box("plain", "#2c2313", (0.13, 0.05, 0.006), (0.01, 0.02, 0))


def _motorcycle(p):
    for x in (-0.055, 0.055):
        p.box("plain", "#f6ecdc", (0.055, 0.055, 0.006), (x, -0.025, 0)).box("plain", "#6a2019", (0.022, 0.022, 0.008), (x, -0.025, 0))
    p.box("plain", "#f6ecdc", (0.12, 0.025, 0.006), (0, 0.025, 0))


def _police(p):
    p.box("plain", "#f1f3f5", (0.09, 0.09, 0.006)).box("plain", "#f1f3f5", (0.09, 0.09, 0.006), turn=(0, 0, 45)).box("plain", "#c9a33a", (0.045, 0.045, 0.009))


def _sports(p):
    for i in range(4):
        for j in range(3):
            if (i + j) % 2 == 0:
                p.box("plain", "#f7f4e2", (0.04, 0.04, 0.006), (-0.06 + i * 0.04, -0.04 + j * 0.04, 0))


def wood(p):
    for y, turn, color in ((-0.085, 4, "#b98a56"), (-0.02, -9, "#a87a48"), (0.045, 3, "#c49a66")):
        p.box({"all": "wood", "sides": "rings"}, color, (0.92, 0.055, 0.19), (0, y, 0), turn=(0, turn, 0))
    for x in (-0.25, 0.25):
        p.box("webbing", "#cdbb8c", (0.03, 0.21, 0.225), (x, -0.02, 0))
    p.box("metal", "#8d9499", (0.02, 0.03, 0.02), (0.38, 0.08, 0.04))


def scrap(p):
    p.box("corrugated-rust", "#dfe3e4", (0.42, 0.04, 0.3), (0, -0.09, 0), turn=(6, 12, 10)).box("metal-worn", "#a3abb0", (0.3, 0.035, 0.22), (0.04, 0.0, 0.02), turn=(-10, -25, -14))
    p.round("rust", "#ffffff", 0.07, 0.46, (-0.02, 0.05, -0.06), axis="x")
    with p.moved(0.08, 0.1, 0.05, (60, 20, 0)):
        p.round("metal", "#8d969b", 0.2, 0.04)
        for turn in (0, 45, 90, 135):
            p.box("metal", "#8d969b", (0.25, 0.036, 0.05), turn=(0, turn, 0))
        p.round("plain", "#1f2224", 0.07, 0.046)
    p.rod("metal", "#c9a24a", (-0.18, 0.02, 0.1), (-0.05, 0.13, 0.13), 0.03)


def fuel(p):
    p.box("metal", "#d8452e", (0.36, 0.42, 0.2), (0, -0.04, 0)).box("metal", "#c23a24", (0.3, 0.07, 0.19), (-0.02, 0.2, 0))
    for turn in (45, -45):
        for z in (0.102, -0.102):
            p.box("plain", "#a32d1b", (0.34, 0.035, 0.008), (0, -0.05, z), turn=(0, 0, turn))
    p.box("plain", "#f0e6c4", (0.12, 0.12, 0.012), (0, -0.05, 0.103)).box("plain", "#c23a24", (0.035, 0.06, 0.014), (0, -0.055, 0.104)).box("plain", "#c23a24", (0.06, 0.03, 0.014), (0, -0.065, 0.104))
    p.box("metal", "#8e2a1b", (0.2, 0.03, 0.05), (-0.05, 0.29, 0))
    for x in (-0.14, 0.04):
        p.box("metal", "#8e2a1b", (0.03, 0.07, 0.05), (x, 0.255, 0))
    p.round("rough", "#2c2c2c", 0.08, 0.07, (0.13, 0.25, 0)).box("metal", "#e0a43a", (0.1, 0.02, 0.03), (0.13, 0.29, 0)).box("rust", "#ffffff", (0.09, 0.03, 0.206), (0.11, -0.24, 0))


def cloth(p):
    for y, color, wide in ((-0.075, "#8fb0ca", 0.44), (-0.015, "#a3c1d8", 0.43), (0.045, "#8fb0ca", 0.42)):
        p.box("cloth", color, (wide, 0.055, 0.33), (0, y, 0)).box("cloth", shade(color, 0.85), (0.02, 0.055, 0.33), (-wide / 2 - 0.006, y, 0))
    for x in (-0.12, -0.08, 0.1):
        p.box("cloth", "#c9553f", (0.024, 0.004, 0.332), (x, 0.0745, 0)).box("cloth", "#c9553f", (0.024, 0.055, 0.004), (x, 0.045, 0.1655))


def tape(p):
    with p.moved(turn=(62, 0, 0)):
        for wide, high, color in ((0.36, 0.11, "#b9c0c4"), (0.21, 0.116, "#d9b98a"), (0.17, 0.12, "#2a2622")):
            p.round("metal" if wide > 0.3 else "cardboard" if wide > 0.2 else "plain", color, wide, high, steps=3)
        p.box("metal", "#a4acb0", (0.1, 0.1, 0.012), (0.2, 0, 0.08), turn=(0, 30, 0))


def nails(p):
    p.box("planks", "#c39a62", (0.34, 0.03, 0.24), (0, -0.135, 0))
    for side in (-1, 1):
        p.box("planks", "#b98f58", (0.34, 0.12, 0.022), (0, -0.075, side * 0.11)).box("planks", "#a88150", (0.022, 0.12, 0.24), (side * 0.16, -0.075, 0))
    p.box("rough", "#6d7377", (0.29, 0.06, 0.19), (0, -0.09, 0))
    for x, z, lean, turn in ((-0.1, -0.04, 22, 10), (-0.05, 0.05, -14, -20), (0.0, -0.03, 6, 0), (0.05, 0.04, -28, 15), (0.1, -0.02, 16, 30)):
        with p.moved(x, -0.06, z, (turn, 0, lean)):
            p.box("metal", "#b9c1c5", (0.018, 0.21, 0.018), (0, 0.1, 0)).box("metal", "#dde2e4", (0.045, 0.014, 0.045), (0, 0.208, 0))


def gunpowder(p):
    p.round("metal", "#4d5258", 0.26, 0.26, (0, -0.02, 0)).round("plain", "#e0ab3e", 0.264, 0.09, (0, -0.02, 0)).round("metal", "#2f3338", 0.27, 0.02, (0, 0.11, 0)).round("rough", "#2f3338", 0.13, 0.06, (0, 0.15, 0)).round("rough", "#1f2225", 0.15, 0.02, (0, 0.185, 0))
    # A flame, as a warning.
    p.box("plain", "#c23a2a", (0.07, 0.05, 0.012), (0, -0.035, 0.134)).box("plain", "#c23a2a", (0.045, 0.04, 0.012), (0.005, 0.0, 0.134)).box("plain", "#f7ecd0", (0.03, 0.026, 0.014), (0, -0.04, 0.134))


def steel_plate(p):
    with p.moved(turn=(-14, 0, 0)):
        p.box("metal-plate", "#a9b3b9", (0.6, 0.44, 0.028), fit=("front", "back"))
        for x in (-0.25, 0.25):
            for y in (-0.17, 0.17):
                p.box("metal", "#dfe5e8", (0.045, 0.045, 0.05), (x, y, 0))
        p.box("hazard", "#ffffff", (0.44, 0.05, 0.034), (0, -0.17, 0)).box("rust", "#ffffff", (0.1, 0.04, 0.031), (0.14, 0.2, 0))


def ladder(p):
    """Much shorter than it is, like everything large that lies on the ground."""
    for side in (-1, 1):
        p.box("bamboo", "#c9ad6e", (1.1, 0.055, 0.055), (0, 0, side * 0.16), grain="all")
    for i in range(5):
        x = -0.42 + i * 0.21
        p.box("wood", "#a07a4c", (0.045, 0.045, 0.32), (x, 0.015, 0))
        for side in (-1, 1):
            p.box("webbing", "#6b5230", (0.065, 0.07, 0.07), (x, 0, side * 0.16))


def wooden_door(p):
    """As large as fits in the hands, like the ladder."""
    p.box("planks", "#a06a42", (0.4, 0.66, 0.04), density=60).box("metal", BRASS, (0.03, 0.05, 0.08), (0.15, -0.02, 0))
    for y in (-0.27, 0.0, 0.27):
        p.box("wood", "#7d5133", (0.4, 0.06, 0.056), (0, y, 0))
    for x in (-0.18, 0.18):
        p.box("wood", "#7d5133", (0.045, 0.66, 0.055), (x, 0, 0), grain="all")
    for y in (-0.2, 0.2):
        p.box("metal", "#5d6468", (0.06, 0.03, 0.066), (-0.19, y, 0))


def metal_door(p):
    p.box("metal-plate", "#8fa0a8", (0.4, 0.66, 0.045), density=60).box("hazard", "#ffffff", (0.36, 0.05, 0.052), (0, -0.2, 0)).box("rust", "#ffffff", (0.14, 0.1, 0.049), (-0.08, 0.1, 0))
    for y in (-0.29, 0.0, 0.29):
        p.box("metal", "#5d6b73", (0.4, 0.05, 0.062), (0, y, 0))
    for y in (-0.2, 0.2):
        p.box("metal", "#3f484d", (0.06, 0.035, 0.07), (-0.19, y, 0))
    p.box("metal", "#d5dadc", (0.025, 0.11, 0.09), (0.15, 0.02, 0))


def canteen(full):
    """What soldiers drink from. The empty one hangs open, without its cover."""

    def draw(p):
        cover, dark = ("#6d7a48", "#4d5833") if full else ("#a3abb0", "#7d868b")
        tile = "cloth" if full else "metal-worn"
        for y, wide in ((-0.17, 0.2), (-0.12, 0.27), (-0.03, 0.3), (0.06, 0.27), (0.11, 0.2)):
            p.box(tile, cover, (wide, 0.092, 0.13 if abs(y) < 0.1 else 0.115), (0, y, 0))
        p.box("webbing" if full else "metal", dark, (0.306, 0.03, 0.136), (0, -0.03, 0))
        p.barrel("metal", "#b9bec0", 0.075, 0.04, (0, 0.175, 0), sides=10)
        cap = (0, 0.215, 0) if full else (0.11, 0.17, 0.05)
        p.barrel("rough", "#2b2b2e", 0.095, 0.045, cap, sides=10)
        if full:
            for s in (-1, 1):
                p.box("webbing", "#8a7f5a", (0.02, 0.3, 0.05), (s * 0.155, 0.0, 0))
            p.box("label", "#e6dfb8", (0.1, 0.07, 0.004), (0, 0.045, 0.067), fit=("front",)).box("label", "#e6dfb8", (0.1, 0.07, 0.004), (0, 0.045, -0.067), fit=("back",))
        else:
            p.rod("metal", "#7d868b", (0.03, 0.18, 0.02), (0.09, 0.19, 0.045), 0.012)

    return draw


TOOLS = {
    "cure": cure,
    "bandage": bandage,
    "firstAidKit": first_aid,
    "pills": pills,
    "battery": battery,
    "tricycleKey": key("#e0a82f", _tricycle),
    "motorcycleKey": key("#c23a2e", _motorcycle),
    "policeKey": key("#2f57ad", _police),
    "sportsKey": key("#2f9560", _sports),
    "wood": wood,
    "scrap": scrap,
    "fuel": fuel,
    "cloth": cloth,
    "tape": tape,
    "nails": nails,
    "gunpowder": gunpowder,
    "steelPlate": steel_plate,
    "ladder": ladder,
    "woodenDoor": wooden_door,
    "metalDoor": metal_door,
}

SUPPLIES = {
    "pistolAmmo": ammo("#c99a46", "#f2dfa8", 0.09, 0.036),
    "shotgunAmmo": shells,
    "semiAutoAmmo": ammo("#6b8a4c", "#e6e6c8", 0.14, 0.028),
    "machineGunAmmo": belt,
    "sniperAmmo": ammo("#46698c", "#dfe8ee", 0.18, 0.034),
    "sardines": sardines,
    "cornedBeef": corned_beef,
    "fruitCocktail": cocktail,
    "mre": mre,
    "water": lambda p: bottle(p, "#5aa3cc"),
    "emptyBottle": empty,
    "canteen": canteen(True),
    "emptyCanteen": canteen(False),
    "energyDrink": energy,
    "hoodie": garment("cloth", "#8a9098", "#6d7278", hoodie),
    "denimJacket": garment("denim", "#4f76a8", "#c9b27a", denim),
    "ridingJacket": garment("leather", "#38302c", "#6a625b", riding),
    "lightVest": vest("cloth", "#c5762f", "#8f9499", light_vest),
    "policeVest": vest("webbing", "#2c3c64", "#18213a", police_vest),
    "militaryVest": vest("camo", "#7d875c", "#525b3a", military_vest),
    "smallBackpack": pack("leather", "#a87548", "#7a5232", 0.85),
    "hikingBackpack": pack("cloth", "#c9642c", "#3a3f45", 1.05, hiking),
    "militaryBackpack": pack("camo", "#7d875c", "#525b3a", 1.2, soldier),
}
