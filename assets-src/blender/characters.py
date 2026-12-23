"""The players: `characters:survivor`, whom teammates see, and `characters:arms`, which they see of themselves."""

from blocky.kit import Kit, Piece, shade
from blocky.skeleton import here, person, survivor as movements

SIDES = ((1, ".L"), (-1, ".R"))
SKINS = {"man-1": "#b98560", "man-2": "#9a6a48", "woman-1": "#c8936c", "woman-2": "#a87450"}
TROUSERS = "#4d5a72"
STRAP = "#3a3630"


def build(only=None):
    if only in (None, "survivor"):
        survivor()
    if only in (None, "arms"):
        arms()


def piece(name):
    return Piece(name, density=72)


def legs():
    """Jeans and boots, the same for everybody."""
    p = piece("legs")
    p.box("denim", TROUSERS, (0.35, 0.17, 0.225), (0, 0.935, 0), bone="hips")
    p.box("leather", "#3a2a1e", (0.365, 0.045, 0.24), (0, 1.005, 0), bone="hips")
    p.box("metal", "#c9b98a", (0.055, 0.05, 0.02), (0, 1.005, 0.118), bone="hips")
    p.box("leather", "#4a3626", (0.07, 0.11, 0.05), (0.19, 0.95, 0.02), bone="hips")
    for side, end in SIDES:
        a, b, c = (here(n, side) for n in ("hip", "knee", "ankle"))
        p.limb("denim", TROUSERS, a, b, 0.17, 0.18, beyond=(0.03, 0.035), bone="thigh" + end)
        p.limb("denim", shade(TROUSERS, 0.92), b, c, 0.15, 0.16, beyond=(0.02, -0.07), bone="shin" + end)
        p.box("denim", shade(TROUSERS, 1.12), (0.12, 0.11, 0.02), (b[0], b[1] + 0.01, 0.092), bone="thigh" + end)
        p.box("denim", shade(TROUSERS, 0.85), (0.02, 0.13, 0.12), (a[0] - side * 0.09, 0.74, 0), bone="thigh" + end)
        p.box("leather", "#4b3a2a", (0.155, 0.13, 0.17), (c[0], 0.15, c[2]), bone="shin" + end)
        p.box("leather", "#4b3a2a", (0.15, 0.09, 0.27), (c[0], 0.065, 0.045), bone="foot" + end)
        p.box("rough", "#1f1b17", (0.16, 0.03, 0.29), (c[0], 0.015, 0.045), bone="foot" + end)
        p.box("cloth", "#b9b09a", (0.06, 0.02, 0.09), (c[0], 0.115, 0.08), bone="foot" + end)
    return p


def shirt():
    """White, because the game gives every player a colour."""
    p = piece("shirt")
    p.box("cloth", "#ffffff", (0.36, 0.2, 0.225), (0, 1.105, 0), bone="spine")
    p.box("cloth", "#ffffff", (0.42, 0.25, 0.245), (0, 1.31, 0), bone="chest")
    p.box("cloth", "#d9d9d9", (0.375, 0.035, 0.235), (0, 1.025, 0), bone="spine")
    p.box("cloth", "#cfcfcf", (0.2, 0.035, 0.2), (0, 1.445, 0), bone="chest")
    p.box("cloth", "#dadada", (0.1, 0.09, 0.02), (-0.11, 1.34, 0.122), bone="chest")
    p.box("cloth", "#c4c4c4", (0.02, 0.2, 0.012), (0, 1.33, 0.124), bone="chest")
    for side, end in SIDES:
        a, b = here("shoulder", side), here("elbow", side)
        stop = [q + (r - q) * 0.62 for q, r in zip(a, b)]
        p.limb("cloth", "#ffffff", a, stop, 0.145, 0.15, beyond=(0.065, 0), bone="upperArm" + end)
        p.limb("cloth", "#d4d4d4", [q + (r - q) * 0.9 for q, r in zip(a, stop)], stop, 0.152, 0.157, beyond=(0, 0.004), bone="upperArm" + end)
    return p


def skin(name):
    """Head, neck and bare arms belong together, for the colour of the skin."""
    tone, woman = SKINS[name], name.startswith("woman")
    p = piece(name)
    for side, end in SIDES:
        a, b, c, f = (here(n, side) for n in ("shoulder", "elbow", "wrist", "fingers"))
        slim = 0.9 if woman else 1
        p.limb("skin", tone, a, b, 0.115 * slim, 0.12 * slim, beyond=(0, 0.02), bone="upperArm" + end)
        p.limb("skin", shade(tone, 0.97), b, c, 0.105 * slim, 0.11 * slim, beyond=(0.03, 0), bone="foreArm" + end)
        p.limb("skin", shade(tone, 0.93), c, f, 0.1 * slim, 0.075, beyond=(0, -0.01), bone="hand" + end)
        way = [r - q for q, r in zip(c, f)]
        for offset in (-0.032, 0, 0.032):
            start = (f[0], f[1], f[2] + offset)
            p.limb("skin", shade(tone, 0.88), start, [q + w * 0.45 for q, w in zip(start, way)], 0.05, 0.028, beyond=(0.012, 0), bone="hand" + end)
        thumb = [q + w * 0.2 for q, w in zip(c, way)]
        p.limb("skin", shade(tone, 0.9), (thumb[0], thumb[1], thumb[2] + 0.055), (f[0], f[1], f[2] + 0.075), 0.035, 0.03, bone="hand" + end)
    if name == "man-1":
        x, y, z = here("wrist", 1)
        p.limb("leather", "#26221e", *[[q + (r - q) * s for q, r in zip(here("elbow", 1), (x, y, z))] for s in (0.8, 0.95)], 0.118, 0.122, bone="foreArm.L")
    p.box("skin", shade(tone, 0.85), (0.12, 0.09, 0.12), (0, 1.465, 0), bone="neck")
    with p.moved(bone="head"):
        p.box({"front": f"face-{name}", "all": "skin"}, {"front": "#ffffff", "all": tone}, (0.3, 0.29, 0.28), (0, 1.635, 0), fit=("front",))
        p.box("skin", shade(tone, 0.95), (0.045, 0.06, 0.03), (0, 1.62, 0.15))
        for side in (-1, 1):
            p.box("skin", shade(tone, 0.92), (0.025, 0.07, 0.05), (side * 0.16, 1.625, 0))
        if name == "man-1":
            hair = "#2c211a"
            p.box("hair", hair, (0.32, 0.07, 0.3), (0, 1.79, -0.005)).box("hair", hair, (0.32, 0.17, 0.05), (0, 1.69, -0.135))
            p.box("hair", shade(hair, 1.25), (0.2, 0.04, 0.12), (0.03, 1.825, 0.07))
            for side in (-1, 1):
                p.box("hair", hair, (0.02, 0.09, 0.13), (side * 0.155, 1.72, -0.06))
        elif name == "man-2":
            # A cap, turned to the front as it should be.
            cap = "#7a2f28"
            p.box("cloth", cap, (0.325, 0.1, 0.305), (0, 1.785, -0.003)).box("cloth", shade(cap, 0.8), (0.27, 0.025, 0.13), (0, 1.75, 0.2))
            p.box("cloth", "#e6dcc4", (0.11, 0.06, 0.012), (0, 1.79, 0.153)).box("cloth", shade(cap, 1.2), (0.04, 0.02, 0.04), (0, 1.843, 0))
            p.box("hair", "#1c1511", (0.31, 0.12, 0.04), (0, 1.68, -0.135))
        elif name == "woman-1":
            hair = "#33221a"
            p.box("hair", hair, (0.325, 0.07, 0.305), (0, 1.79, -0.005)).box("hair", hair, (0.325, 0.22, 0.05), (0, 1.67, -0.14))
            for side in (-1, 1):
                p.box("hair", hair, (0.025, 0.24, 0.16), (side * 0.16, 1.67, -0.06))
            # A ponytail.
            p.box("cloth", "#c23a2a", (0.075, 0.04, 0.05), (0, 1.74, -0.185)).box("hair", shade(hair, 1.15), (0.09, 0.26, 0.07), (0, 1.6, -0.205), turn=(8, 0, 0))
            p.box("hair", shade(hair, 0.85), (0.06, 0.1, 0.05), (0, 1.44, -0.225), turn=(8, 0, 0))
        else:
            hair, scarf = "#1a1411", "#c49a34"
            p.box("hair", hair, (0.33, 0.07, 0.31), (0, 1.79, -0.005)).box("hair", hair, (0.33, 0.27, 0.055), (0, 1.65, -0.135))
            for side in (-1, 1):
                p.box("hair", hair, (0.03, 0.27, 0.22), (side * 0.162, 1.65, -0.03))
            p.box("cloth", scarf, (0.336, 0.04, 0.316), (0, 1.762, -0.003)).box("cloth", shade(scarf, 0.85), (0.07, 0.06, 0.04), (0.06, 1.75, -0.18))
    return p


def jacket(name, tile, color, trim, extra=None):
    """Open at the front, so the shirt that tells teammates apart stays visible."""
    p = piece(name)
    for bone, y, high, wide in (("spine", 1.1, 0.2, 0.39), ("chest", 1.315, 0.27, 0.45)):
        p.box(tile, color, (wide, high, 0.045), (0, y, -0.125), bone=bone)
        for side in (-1, 1):
            p.box(tile, color, (0.045, high, 0.27), (side * (wide / 2 - 0.01), y, 0), bone=bone)
            p.box(tile, shade(color, 0.95), (0.13, high, 0.035), (side * (wide / 2 - 0.055), y, 0.13), bone=bone)
            p.box("cloth", trim, (0.014, high, 0.04), (side * (wide / 2 - 0.12), y, 0.131), bone=bone)
    for side, end in SIDES:
        a, b, c = (here(n, side) for n in ("shoulder", "elbow", "wrist"))
        p.limb(tile, color, a, b, 0.165, 0.17, beyond=(0.075, 0.025), bone="upperArm" + end)
        p.limb(tile, shade(color, 0.93), b, c, 0.14, 0.145, beyond=(0.03, -0.045), bone="foreArm" + end)
        p.limb(tile, trim, [q + (r - q) * 0.78 for q, r in zip(b, c)], [q + (r - q) * 0.9 for q, r in zip(b, c)], 0.146, 0.151, bone="foreArm" + end)
    if extra:
        extra(p)
    return p


def vest(name, tile, color, trim, extra):
    p = piece(name)
    p.box(tile, color, (0.4, 0.17, 0.28), (0, 1.12, 0), bone="spine").box(tile, color, (0.455, 0.24, 0.3), (0, 1.3, 0), bone="chest")
    for side in (-1, 1):
        p.box("webbing", trim, (0.09, 0.05, 0.285), (side * 0.13, 1.44, 0), bone="chest")
    p.box("webbing", trim, (0.41, 0.045, 0.29), (0, 1.06, 0), bone="spine")
    extra(p)
    return p


def pack(name, tile, color, wide, high, deep, extra):
    p = piece(name)
    y, z = 1.42 - high / 2, -0.15 - deep / 2
    with p.moved(bone="chest"):
        p.box(tile, color, (wide, high, deep), (0, y, z)).box(tile, shade(color, 0.8), (wide + 0.02, 0.08, deep + 0.03), (0, y + high / 2 - 0.02, z))
        p.box(tile, shade(color, 0.88), (wide * 0.72, high * 0.38, 0.06), (0, y - high * 0.2, z - deep / 2 - 0.02))
        p.box("leather", STRAP, (wide * 0.74, 0.025, 0.065), (0, y - high * 0.08, z - deep / 2 - 0.022))
        for side in (-1, 1):
            p.box("webbing", STRAP, (0.05, 0.31, 0.03), (side * 0.15, 1.31, 0.157)).box("webbing", STRAP, (0.05, 0.03, 0.34), (side * 0.15, 1.475, 0))
            p.box("metal", "#b9b3a0", (0.055, 0.03, 0.036), (side * 0.15, 1.25, 0.158))
        extra(p, y, z)
    return p


def worn():
    def hood(p):
        with p.moved(bone="chest"):
            p.box("cloth", "#70767e", (0.3, 0.12, 0.13), (0, 1.46, -0.17)).box("cloth", "#4f545a", (0.2, 0.03, 0.09), (0, 1.52, -0.165))
        for side in (-1, 1):
            p.box("cloth", "#d8d8d4", (0.012, 0.11, 0.012), (side * 0.07, 1.36, 0.152), bone="chest")
            p.box("cloth", "#6d7278", (0.11, 0.1, 0.03), (side * 0.135, 1.1, 0.14), bone="spine")

    def denim(p):
        for side in (-1, 1):
            p.box("denim", "#5c82b3", (0.1, 0.03, 0.05), (side * 0.16, 1.37, 0.13), bone="chest").box("denim", "#46689a", (0.09, 0.08, 0.045), (side * 0.16, 1.32, 0.13), bone="chest")
            p.box("metal", "#d9b86a", (0.014, 0.014, 0.05), (side * 0.16, 1.35, 0.132), bone="chest")
        p.box("denim", "#5c82b3", (0.3, 0.05, 0.06), (0, 1.455, -0.12), bone="chest")
        p.box("cloth", "#c23a2a", (0.16, 0.16, 0.02), (0, 1.31, -0.145), bone="chest").box("plain", "#f2dd9a", (0.08, 0.08, 0.024), (0, 1.31, -0.145), turn=(0, 0, 45), bone="chest")

    def riding(p):
        for side, end in SIDES:
            a, b, c = (here(n, side) for n in ("shoulder", "elbow", "wrist"))
            p.limb("rough", "#c9642c", [q + (r - q) * 0.45 for q, r in zip(a, b)], [q + (r - q) * 0.6 for q, r in zip(a, b)], 0.171, 0.176, bone="upperArm" + end)
            p.box("leather", "#4a423d", (0.13, 0.055, 0.21), (side * -0.235, 1.445, 0), bone="chest")
            p.limb("leather", "#4a423d", b, [q + (r - q) * 0.35 for q, r in zip(b, c)], 0.15, 0.158, beyond=(0.03, 0), bone="foreArm" + end)
        p.box("rough", "#c9642c", (0.455, 0.045, 0.05), (0, 1.33, -0.126), bone="chest")

    def light(p):
        for y in (1.2, 1.34):
            p.box("plain", "#dfe3c0", (0.46, 0.03, 0.305), (0, y, 0), bone="chest")

    def police(p):
        with p.moved(bone="chest"):
            for face in (1, -1):
                p.box("plain", "#e6ebef", (0.25, 0.075, 0.01), (0, 1.35, face * 0.152))
                p.flat("sign-police", "#ffffff", [(face * 0.12, 1.317, face * 0.1585), (-face * 0.12, 1.317, face * 0.1585), (-face * 0.12, 1.383, face * 0.1585), (face * 0.12, 1.383, face * 0.1585)], fit=True)
            p.box("rough", "#15181d", (0.06, 0.12, 0.05), (0.15, 1.24, 0.17)).rod("rough", "#15181d", (0.17, 1.3, 0.17), (0.17, 1.42, 0.17), 0.012)
        for x in (-0.12, 0.0):
            p.box("webbing", "#18213a", (0.09, 0.11, 0.05), (x, 1.13, 0.16), bone="spine")

    def military(p):
        for x in (-0.13, 0, 0.13):
            p.box("webbing", "#6d7650", (0.11, 0.13, 0.065), (x, 1.13, 0.165), bone="spine").box("webbing", "#525b3a", (0.115, 0.035, 0.07), (x, 1.185, 0.166), bone="spine")
        with p.moved(bone="chest"):
            for y in (1.26, 1.32, 1.38):
                p.box("webbing", "#525b3a", (0.36, 0.025, 0.31), (0, y, 0))
            p.box("rough", "#2a2e22", (0.055, 0.14, 0.05), (-0.17, 1.32, 0.17)).rod("rough", "#2a2e22", (-0.185, 1.38, 0.17), (-0.185, 1.56, 0.16), 0.012)

    def plain_pack(p, y, z):
        p.box("leather", "#d9b86a", (0.03, 0.04, 0.01), (0, y - 0.03, z - 0.135))

    def hiking(p, y, z):
        p.round("cloth", "#5a93a0", 0.15, 0.42, (0, 1.5, z), axis="x")
        for x in (-0.12, 0.12):
            p.box("webbing", STRAP, (0.03, 0.17, 0.16), (x, 1.5, z))
        p.box("metal", "#c9ced0", (0.07, 0.17, 0.07), (0.235, y - 0.12, z)).box("rough", "#3a3f45", (0.075, 0.03, 0.075), (0.235, y - 0.02, z))
        p.rod("webbing", "#d8c89a", (-0.21, y - 0.2, z - 0.02), (-0.21, y + 0.1, z - 0.02), 0.05)

    def soldier(p, y, z):
        p.round("camo", "#8c9668", 0.16, 0.5, (0, 1.52, z), axis="x")
        for side in (-1, 1):
            p.box("camo", "#7d875c", (0.1, 0.27, 0.19), (side * 0.27, y - 0.12, z)).box("webbing", "#4a5236", (0.105, 0.04, 0.195), (side * 0.27, y + 0.02, z))
        for dy in (-0.05, 0.05):
            p.box("webbing", "#4a5236", (0.42, 0.025, 0.29), (0, y + dy + 0.08, z - 0.002))

    return [
        jacket("hoodie", "cloth", "#8a9098", "#6d7278", hood),
        jacket("denimJacket", "denim", "#4f76a8", "#c9b27a", denim),
        jacket("ridingJacket", "leather", "#38302c", "#6a625b", riding),
        vest("lightVest", "cloth", "#c5762f", "#8f9499", light),
        vest("policeVest", "webbing", "#2c3c64", "#18213a", police),
        vest("militaryVest", "camo", "#7d875c", "#525b3a", military),
        pack("smallBackpack", "leather", "#a87548", 0.34, 0.4, 0.15, plain_pack),
        pack("hikingBackpack", "cloth", "#c9642c", 0.38, 0.54, 0.2, hiking),
        pack("militaryBackpack", "camo", "#7d875c", 0.44, 0.62, 0.25, soldier),
    ]


def survivor():
    kit = Kit("characters/survivor")
    rig = kit.rigged(person())
    for part in (legs(), shirt(), *[skin(name) for name in SKINS], *worn()):
        kit.add(part, ao=0.5, reach=0.14)
    movements(rig)
    kit.export()


TONE = "#b98560"
SLEEVE = "#5d7082"


def hand(p, x, y, z, turn=(0, 0, 0), side=1, grip="fist"):
    """A closed hand around something along z, thumb towards the other hand."""
    with p.moved(x, y, z, turn):
        p.box("skin", TONE, (0.05, 0.062, 0.082), (side * 0.014, 0, 0))
        for index in range(4):
            dz = 0.031 - index * 0.021
            p.box("skin", shade(TONE, 0.95 - index * 0.02), (0.056, 0.02, 0.0185), (-side * 0.004, -0.03, dz)).box("skin", shade(TONE, 0.9 - index * 0.02), (0.019, 0.042, 0.0185), (-side * 0.029, -0.013, dz))
            p.box("skin", shade(TONE, 1.12), (0.012, 0.006, 0.013), (-side * 0.0385, 0.004, dz))
        if grip == "fist":
            p.box("skin", shade(TONE, 1.02), (0.02, 0.02, 0.05), (-side * 0.03, 0.022, 0.012), turn=(0, side * 14, 0))
        else:
            p.box("skin", shade(TONE, 1.02), (0.019, 0.019, 0.062), (-side * 0.024, 0.033, 0.022))


def forearm(p, start, end, side=1):
    """From the wrist back to where the picture ends."""
    way = [b - a for a, b in zip(start, end)]
    at = lambda s: [a + w * s for a, w in zip(start, way)]
    p.limb("skin", TONE, start, at(0.45), 0.056, 0.058)
    p.limb("cloth", SLEEVE, at(0.32), end, 0.086, 0.09).limb("cloth", shade(SLEEVE, 0.8), at(0.3), at(0.4), 0.092, 0.096)
    if side < 0:
        p.limb("leather", "#26221e", at(0.12), at(0.24), 0.063, 0.065).box("metal", "#c9ced0", (0.034, 0.012, 0.034), [a + b for a, b in zip(at(0.18), (0, 0.034, 0.0))])


def arms():
    """Drawn around the grip of what they hold, which is at the origin and points to +z."""
    kit = Kit("characters/arms")
    parts = {}

    def new(name):
        parts[name] = Piece(name, density=190)
        return parts[name]

    p = new("armsFists")
    for x, z, side in ((0.0, 0.0, 1), (-0.36, 0.06, -1)):
        hand(p, x, 0, z, (0, 0, -side * 20), side)
        forearm(p, (x + side * 0.012, -0.008, z - 0.035), (x + side * 0.08, -0.12, z - 0.34), side)
    p = new("armsHandle")
    hand(p, 0.004, 0, -0.07)
    forearm(p, (0.02, -0.012, -0.105), (0.1, -0.15, -0.4))
    p = new("armsBottle")
    with p.moved(0, 0, 0, (-90, 0, 0)):
        hand(p, 0.018, 0.0, 0.0)
    forearm(p, (0.035, -0.02, -0.035), (0.12, -0.2, -0.32))
    p = new("armsPistol")
    with p.moved(0, -0.046, -0.042, (-75, 0, 0)):
        hand(p, 0.004, 0, 0, grip="gun")
    p.box("skin", shade(TONE, 0.93), (0.017, 0.017, 0.06), (0.018, -0.006, 0.0))
    forearm(p, (0.02, -0.056, -0.068), (0.09, -0.16, -0.38))
    hand(p, -0.034, -0.062, -0.034, (-75, 25, 0), -1, grip="gun")
    forearm(p, (-0.052, -0.075, -0.055), (-0.21, -0.18, -0.33), -1)
    p = new("armsLong")
    with p.moved(0, -0.05, -0.115, (-65, 0, 0)):
        hand(p, 0.004, 0, 0, grip="gun")
    forearm(p, (0.022, -0.06, -0.14), (0.1, -0.17, -0.42))
    with p.moved(-0.004, -0.038, 0.21, (0, 0, 90)):
        hand(p, 0, 0, 0, side=1)
    forearm(p, (-0.03, -0.055, 0.19), (-0.24, -0.2, -0.12), -1)
    for part in parts.values():
        kit.add(part, ao=0.45, reach=0.05)
    kit.export()
