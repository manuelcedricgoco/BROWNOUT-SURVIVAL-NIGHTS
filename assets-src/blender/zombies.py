"""The infected, all nine kinds: `zombies:walker`, or `zombies` for all of them.

People share one skeleton and are drawn as tall as a person of 1.75 m; the game scales them. Beasts are as large as they
are. Each kind has a body to look at up close, a plain one for far away, and eyes that shine.
"""

import math

from blocky.kit import Kit, Piece, mix, shade
from blocky.skeleton import beast, crawling, here, infected, person, prowling

EYES = "#ff2a14"
BONE = "#d9d0b8"
FLESH = "#ffffff"
BARK = "#5b4a3a"
BARK_LIGHT = "#7d6a53"
SHOE = "#2b2622"
SIDES = ((1, ".L"), (-1, ".R"))


def kinds():
    return dict(walker=walker, runner=runner, brute=brute, crawler=crawler, mushroom=mushroom, root=root, mutation=mutation, dog=dog, carabao=carabao)


def build(only=None):
    for name, make in kinds().items():
        if only in (None, name):
            make()


class Body(Piece):
    """A piece with less in it when seen from far away."""

    def __init__(self, name, near):
        super().__init__(name, density=72)
        self.near = near


def finish(path, draw, bones, movements, eyes):
    kit = Kit(f"zombies/{path}")
    rig = kit.rigged(bones)
    for name, near in (("near", True), ("far", False)):
        body = Body(name, near)
        draw(body)
        kit.add(body, ao=0.55, reach=0.16)
    shine = Piece("eyes")
    eyes(shine)
    kit.add(shine, ao=0)
    movements(rig)
    kit.export()


def eyes_at(places, size, bone="head"):
    def draw(p):
        for x, y, z in places:
            p.box("plain", EYES, (size, size * 0.8, 0.02), (x, y, z), material="glow-eyes", bone=bone, skip=("back",))

    return draw


HUMAN_EYES = eyes_at(((-0.07, 1.645, 0.155), (0.07, 1.645, 0.155)), 0.042)


def head(p, face, skin, hair=None, jaw=True, size=0.31):
    """The face is on the front, the jaw hangs open a little below it."""
    with p.moved(bone="head"):
        y = 1.49 + size / 2
        p.box({"front": face, "all": "skin-dead"}, {"front": "#ffffff", "all": skin}, (size, size, size * 0.96), (0, y, 0), fit=("front",))
        if not p.near:
            if hair:
                p.box("hair", hair, (size + 0.02, 0.05, size), (0, y + size / 2, -0.01))
            return
        if jaw:
            p.box({"all": "skin-dead", "top": "flesh"}, {"all": shade(skin, 0.85), "top": "#ffffff"}, (0.21, 0.05, 0.2), (0.008, 1.475, 0.05), turn=(12, 0, 4))
            for x in (-0.07, -0.02, 0.04, 0.08):
                p.box("bone", BONE, (0.022, 0.028, 0.018), (x, 1.503, 0.145))
        for side in (-1, 1):
            p.box("skin-dead", shade(skin, 0.9), (0.03, 0.08, 0.05), (side * (size / 2 + 0.012), y - 0.01, -0.01))
        p.box("skin-dead", shade(skin, 1.06), (0.24, 0.03, 0.03), (0, y + 0.045, size * 0.49))
        if hair:
            p.box("hair", hair, (size + 0.03, 0.06, size * 0.97), (0, y + size / 2, -0.015))
            p.box("hair", shade(hair, 0.8), (size + 0.02, 0.17, 0.05), (0, y + 0.07, -size * 0.49))
            for x, wide, long in ((-0.12, 0.05, 0.11), (-0.03, 0.06, 0.06), (0.07, 0.05, 0.09)):
                p.box("hair", hair, (wide, long, 0.025), (x, y + size / 2 - long / 2 + 0.02, size * 0.5))


def trunk(p, skin, shirt, trousers, wide=1.0, deep=1.0, cloth="cloth-filthy", wound=True, bare=0.0):
    w, d = 0.42 * wide, 0.24 * deep
    p.box("denim", trousers, (0.35 * wide, 0.17, d * 0.92), (0, 0.935, 0), bone="hips")
    p.box("skin-dead", skin, (0.33 * wide, 0.2, d * 0.82), (0, 1.095, 0), bone="spine")
    p.box(cloth, shirt, (w, 0.29, d), (0, 1.295, 0), bone="chest")
    p.box("skin-dead", shade(skin, 0.9), (0.13, 0.09, 0.13), (0, 1.465, 0), bone="neck")
    if not p.near:
        p.box(cloth, shirt, (w * 0.96, 0.1, d * 0.96), (0, 1.11, 0), bone="spine")
        return
    p.box("leather", "#3a2a1e", (0.36 * wide, 0.04, d * 0.96), (0, 1.0, 0), bone="hips")
    p.box("metal", "#a9a18a", (0.05, 0.045, 0.02), (0.02, 1.0, d * 0.49), bone="hips")
    # The shirt hangs in shreds over a hollow belly.
    shreds = ((-0.42, 0.16, 0.13), (-0.16, 0.09, 0.17), (0.12, 0.2, 0.11), (0.38, 0.12, 0.15))
    for x, long, broad in shreds:
        for face in (1, -1):
            p.box(cloth, shade(shirt, 0.92), (broad * wide, long, 0.025), (x * 0.36 * wide, 1.16 - long / 2, face * d * 0.485), bone="spine")
    for side in (-1, 1):
        p.box(cloth, shade(shirt, 0.88), (0.025, 0.14, d * 0.8), (side * w * 0.475, 1.1, 0), bone="spine")
        p.box(cloth, shade(shirt, 1.08), (0.13 * wide, 0.045, d * 0.9), (side * 0.12 * wide, 1.445, 0), turn=(0, 0, -side * 14), bone="chest")
    p.box(cloth, shade(shirt, 0.75), (0.17, 0.035, 0.03), (0, 1.43, d * 0.5), bone="chest")
    for y in (1.06, 1.1, 1.14):
        p.box("bone", mix(skin, BONE, 0.3), (0.26 * wide, 0.016, d * 0.86), (0, y, 0), bone="spine")
    if wound:
        p.box("ribs", FLESH, (0.17 * wide, 0.2, 0.03), (-0.1 * wide, 1.28, d * 0.495), fit=("front",), bone="chest")
        p.box("flesh", FLESH, (0.1, 0.1, 0.03), (0.09 * wide, 1.33, -d * 0.495), bone="chest")


def arm(p, side, end, skin, shirt, thick=1.0, sleeve=0.6, cloth="cloth-filthy", claws=True, torn=False):
    a, b, c, f = (here(n, side) for n in ("shoulder", "elbow", "wrist", "fingers"))
    t = 0.12 * thick
    p.limb("skin-dead", skin, a, b, t, t, beyond=(0.05 * thick, 0.03), bone="upperArm" + end)
    p.limb("skin-dead", shade(skin, 0.95), b, c, t * 0.86, t * 0.86, beyond=(0.035, 0.0), bone="foreArm" + end)
    p.limb("skin-dead", shade(skin, 0.8), c, f, t * 0.95, t * 0.55, bone="hand" + end)
    if sleeve:
        stop = [p0 + (q - p0) * sleeve for p0, q in zip(a, b)]
        p.limb(cloth, shirt, a, stop, t * 1.22, t * 1.22, beyond=(0.065 * thick, 0), bone="upperArm" + end)
    if not p.near:
        return
    if sleeve:
        p.limb(cloth, shade(shirt, 0.85), stop, [q + (r - q) * 0.35 for q, r in zip(stop, b)], t * 0.5, t * 1.2, bone="upperArm" + end)
    if torn:
        with p.moved(bone="foreArm" + end):
            middle = [(q + r) / 2 for q, r in zip(b, c)]
            p.limb("flesh", FLESH, b, middle, t * 0.95, t * 0.7)
            p.limb("bone", BONE, middle, c, t * 0.4, t * 1.0)
    way = [r - q for q, r in zip(c, f)]
    for offset in (-0.34, 0, 0.34):
        start = (f[0], f[1], f[2] + offset * t)
        tip = [s + w * 0.55 for s, w in zip(start, way)]
        p.limb("skin-dead", shade(skin, 0.7), start, tip, t * 0.24, t * 0.22, bone="hand" + end)
        if claws:
            p.limb("bone", "#6d6250", tip, [s + w * 0.3 for s, w in zip(tip, way)], t * 0.13, t * 0.13, bone="hand" + end)


def leg(p, side, end, skin, trousers, thick=1.0, hem=0.5, shoe=SHOE, tile="denim"):
    a, b, c = (here(n, side) for n in ("hip", "knee", "ankle"))
    t = 0.165 * thick
    p.limb(tile, trousers, a, b, t, t * 1.05, beyond=(0.03, 0.03), bone="thigh" + end)
    p.limb("skin-dead", skin, b, c, t * 0.72, t * 0.74, beyond=(0, 0.02), bone="shin" + end)
    stop = [q + (r - q) * hem for q, r in zip(b, c)]
    if hem:
        p.limb(tile, shade(trousers, 0.94), b, stop, t * 0.92, t * 0.95, beyond=(0.03, 0), bone="shin" + end)
    x = c[0]
    bare = shoe is None
    p.box("skin-dead" if bare else "leather", shade(skin, 0.75) if bare else shoe, (0.125 * thick, 0.085, 0.25), (x, 0.043, 0.05), bone="foot" + end)
    if not p.near:
        return
    if hem:
        for offset, long in ((-0.3, 0.07), (0.05, 0.03), (0.32, 0.09)):
            p.box(tile, shade(trousers, 0.8), (t * 0.3, long, t * 0.97), (stop[0] + offset * t, stop[1] - long / 2, stop[2]), bone="shin" + end)
    p.box("flesh", FLESH, (t * 0.4, 0.09, 0.02), (b[0] + 0.02 * side, b[1] + 0.02, t * 0.53), bone="thigh" + end)
    if bare:
        for offset in (-0.04, 0, 0.04):
            p.box("skin-dead", shade(skin, 0.65), (0.03, 0.04, 0.05), (x + offset, 0.022, 0.19), bone="foot" + end)
    else:
        p.box("rough", shade(shoe, 0.6), (0.135 * thick, 0.025, 0.27), (x, 0.013, 0.05), bone="foot" + end)
        p.box("cloth", "#8b8577", (0.05, 0.02, 0.1), (x, 0.09, 0.07), bone="foot" + end)


def limbs(p, skin, shirt, trousers, **how):
    for side, end in SIDES:
        arm(p, side, end, skin, shirt, thick=how.get("arms", 1), sleeve=how.get("sleeve", 0.6), torn=side == how.get("torn", 1), cloth=how.get("cloth", "cloth-filthy"))
        leg(p, side, end, skin, trousers, thick=how.get("legs", 1), hem=how.get("hems", (0.75, 0.35))[side < 0], shoe=how.get("shoes", (SHOE, SHOE))[side < 0], tile=how.get("tile", "denim"))


def walker():
    """Someone from the town, dead for a while."""

    def draw(p):
        skin, shirt, trousers = "#9ba08f", "#7c8fa3", "#4a4c58"
        trunk(p, skin, shirt, trousers)
        limbs(p, skin, shirt, trousers, shoes=(SHOE, None))
        head(p, "face-walker", skin, "#3a332d")
        if p.near:
            # A name tag that nobody reads any more.
            p.box("label", "#ffffff", (0.09, 0.05, 0.012), (0.12, 1.36, 0.125), fit=("front",), bone="chest")

    finish("walker", draw, person(), infected, HUMAN_EYES)


def runner():
    """Thin, in the shorts and jersey of the town's basketball team."""

    def draw(p):
        skin, shirt, trousers = "#b5a99c", "#b23a2c", "#8f2f26"
        trunk(p, skin, shirt, trousers, wide=0.84, deep=0.82)
        limbs(p, skin, shirt, trousers, arms=0.84, legs=0.84, sleeve=0, hems=(0, 0), shoes=("#d8d3c6", "#d8d3c6"), tile="cloth-filthy")
        head(p, "face-runner", skin, "#5a4838", size=0.295)
        for face in (1, -1):
            p.box("plain", "#efe3c4", (0.03, 0.13, 0.012), (0.035 * face - 0.02, 1.3, face * 0.102), bone="chest")
            p.box("plain", "#efe3c4", (0.09, 0.03, 0.012), (0.035 * face, 1.355, face * 0.102), bone="chest")
        if p.near:
            for side, end in SIDES:
                x, y, z = here("knee", side)
                p.box("cloth", "#e6e0d0", (0.115, 0.07, 0.12), (x, 0.2, z - 0.005), bone="shin" + end)
                p.box("cloth-filthy", shade(trousers, 1.2), (0.03, 0.3, 0.15), (x - side * 0.07, 0.72, 0), bone="thigh" + end)
            p.box("cloth", "#efe3c4", (0.31, 0.035, 0.3), (0, 1.735, 0), bone="head")

    finish("runner", draw, person(), lambda rig: infected(rig, running=True), eyes_at(((-0.066, 1.638, 0.147), (0.066, 1.638, 0.147)), 0.042))


def brute():
    """A builder, swollen to twice his size, still in his safety vest."""

    def draw(p):
        skin, shirt, trousers = "#828a80", "#c9692a", "#4a4a3e"
        trunk(p, skin, shirt, trousers, wide=1.5, deep=1.5, wound=False)
        limbs(p, skin, shirt, trousers, arms=1.75, legs=1.45, sleeve=0, hems=(0.8, 0.8), shoes=("#4a3a28", "#4a3a28"), torn=-1)
        p.box("skin-dead", shade(skin, 0.95), (0.56, 0.2, 0.36), (0, 1.43, -0.07), turn=(-10, 0, 0), bone="chest")
        with p.moved(0, -0.05, 0.09):
            head(p, "face-brute", skin, size=0.28)
            with p.moved(bone="head"):
                p.box("rough", "#e2b72f", (0.32, 0.09, 0.31), (0, 1.8, -0.01)).box("rough", "#c99f22", (0.36, 0.025, 0.4), (0, 1.755, 0.02))
                p.box("rough", "#e2b72f", (0.06, 0.03, 0.3), (0, 1.855, -0.01))
        for y in (1.2, 1.34):
            p.box("plain", "#dfe0b0", (0.645, 0.035, 0.372), (0, y, 0), bone="chest")
        if p.near:
            p.box("ribs", FLESH, (0.2, 0.22, 0.03), (0.19, 1.28, 0.185), fit=("front",), bone="chest")
            p.box("flesh", FLESH, (0.32, 0.16, 0.03), (-0.04, 1.08, 0.155), bone="spine")
            for x, y, z in ((-0.2, 1.53, -0.12), (0.05, 1.55, -0.18), (0.22, 1.5, -0.1)):
                p.box("skin-dead", shade(skin, 0.8), (0.12, 0.08, 0.12), (x, y, z), turn=(10, 20, 8), bone="chest")
            # Reinforcing steel that somebody tried to stop it with.
            p.rod("rust", "#ffffff", (0.12, 1.42, 0.1), (0.26, 1.72, -0.42), 0.03, bone="chest")
            p.rod("rust", "#ffffff", (-0.24, 1.2, -0.1), (-0.3, 1.36, -0.5), 0.03, bone="chest")
            for side, end in SIDES:
                a, b = here("elbow", side), here("wrist", side)
                p.limb("rust", "#b9b2a8", a, [q + (r - q) * 0.3 for q, r in zip(a, b)], 0.21, 0.21, bone="foreArm" + end)

    finish("brute", draw, person(), infected, eyes_at(((-0.063, 1.58, 0.232), (0.063, 1.58, 0.232)), 0.04))


def crawler():
    """Lost its legs and pulls itself along."""

    def draw(p):
        skin, shirt = "#958c80", "#6f7a5c"
        trunk(p, skin, shirt, "#4a4238")
        for side, end in SIDES:
            arm(p, side, end, skin, shirt, thick=1.08, sleeve=0.45, torn=side < 0)
            a, b = here("hip", side), here("knee", side)
            stop = [q + (r - q) * (0.55 if side > 0 else 0.3) for q, r in zip(a, b)]
            p.limb("denim", "#4a4238", a, stop, 0.165, 0.17, beyond=(0.03, 0), bone="thigh" + end)
            p.limb("flesh", FLESH, stop, [q + (r - q) * 0.2 for q, r in zip(stop, b)], 0.13, 0.13, bone="thigh" + end)
            p.limb("bone", BONE, stop, [q + (r - q) * 0.45 for q, r in zip(stop, b)], 0.05, 0.05, bone="thigh" + end)
        head(p, "face-crawler", skin, "#4a3f34")
        if p.near:
            for y in (0.98, 1.05, 1.12, 1.19, 1.26, 1.33, 1.4):
                p.box("bone", BONE, (0.05, 0.035, 0.05), (0, y, -0.12), bone="hips" if y < 1.05 else "spine" if y < 1.2 else "chest")
            for x, long in ((-0.05, 0.3), (0.03, 0.42), (0.08, 0.22)):
                p.rod("flesh", FLESH, (x, 0.88, -0.03), (x * 1.6, 0.88 - long, -0.06), 0.035, bone="hips")

    finish("crawler", draw, person(), crawling, HUMAN_EYES)


def fungus(p, x, y, z, size, turn=(0, 0, 0), color="#a5523f", pale=False):
    """A mushroom: a stalk, gills and a cap in two steps."""
    cap = "#ddd2bd" if pale else color
    with p.moved(x, y, z, turn):
        p.box("gills", "#e2d9c4", (size * 0.3, size, size * 0.3), (0, size * 0.4, 0))
        p.box({"all": "cap-spots", "bottom": "gills"}, {"all": cap, "bottom": "#cbbfa6"}, (size * 1.3, size * 0.28, size * 1.3), (0, size * 0.92, 0))
        p.box("cap-spots", shade(cap, 1.08), (size * 0.85, size * 0.22, size * 0.85), (0, size * 1.16, 0))


def mushroom():
    """Its head has become a cap. Bursts into spores."""

    def draw(p):
        skin, shirt, trousers = "#aba99b", "#7d765f", "#55503f"
        trunk(p, skin, shirt, trousers, wide=1.04)
        limbs(p, skin, shirt, trousers, sleeve=0.8, hems=(0.5, 0.7), shoes=(None, SHOE))
        head(p, "face-mushroom", skin)
        with p.moved(bone="head"):
            p.box({"all": "cap-spots", "bottom": "gills"}, {"all": "#a5523f", "bottom": "#d8ccb2"}, (0.74, 0.1, 0.72), (0, 1.79, 0))
            p.box("cap-spots", "#b05a45", (0.58, 0.09, 0.56), (0, 1.88, 0)).box("cap-spots", "#ba6650", (0.36, 0.07, 0.34), (0, 1.955, 0))
            if p.near:
                p.box("gills", "#e6dcc6", (0.5, 0.05, 0.48), (0, 1.725, 0))
        if p.near:
            for place, size, turn, pale in (((-0.2, 1.42, 0), 0.15, (0, 0, 28), False), ((0.21, 1.42, -0.05), 0.12, (0, 0, -30), True), ((0.1, 1.3, 0.1), 0.1, (70, 0, 0), False), ((-0.08, 1.2, -0.1), 0.14, (-65, 0, 0), True), ((0.08, 1.36, -0.1), 0.11, (-60, 0, 0), False)):
                with p.moved(bone="chest"):
                    fungus(p, *place, size, turn, pale=pale)
            x, y, z = here("elbow", 1)
            with p.moved(bone="foreArm.L"):
                fungus(p, x - 0.04, y, z, 0.09, (0, 0, 60))

    finish("mushroom", draw, person(), infected, HUMAN_EYES)


def vine(p, points, thick, bone, colors=(BARK, BARK_LIGHT)):
    """A crooked root through these points, thinner towards the end."""
    count = len(points) - 1
    for index, (a, b) in enumerate(zip(points, points[1:])):
        t = thick * (1 - 0.65 * index / count)
        p.limb("roots", colors[index % 2], a, b, t, t, beyond=(t * 0.25, t * 0.25), bone=bone if isinstance(bone, str) else bone[min(index, len(bone) - 1)])


def rooted_arm(p, side, end, strands, thick):
    a, b, c, f = (here(n, side) for n in ("shoulder", "elbow", "wrist", "fingers"))
    bones = ("upperArm" + end, "upperArm" + end, "foreArm" + end, "foreArm" + end, "hand" + end, "hand" + end)
    half = lambda q, r, s=0.5: [m + (n - m) * s for m, n in zip(q, r)]
    far = [q + (q - r) * 1.6 for q, r in zip(f, c)]
    path = [a, half(a, b), b, half(b, c), c, f, far]
    for index in range(strands):
        turn = index / strands * math.tau
        off = lambda k: (math.cos(turn + k) * thick * 0.55, math.sin(k * 2 + turn) * thick * 0.35, math.sin(turn + k) * thick * 0.55)
        vine(p, [[q + o for q, o in zip(point, off(k))] for k, point in enumerate(path)], thick, bones)


def root():
    """A body that roots have grown through, with roots in place of arms."""

    def draw(p):
        skin = "#7d7466"
        with p.moved(bone="hips"):
            p.box("roots", BARK, (0.34, 0.2, 0.24), (0, 0.93, 0))
        p.box("roots", BARK_LIGHT, (0.3, 0.2, 0.2), (0, 1.1, 0), bone="spine")
        p.box("roots", BARK, (0.44, 0.32, 0.28), (0, 1.3, 0), bone="chest")
        p.box("roots", BARK_LIGHT, (0.15, 0.1, 0.15), (0, 1.465, 0), bone="neck")
        head(p, "face-root", skin, jaw=False)
        for side, end in SIDES:
            rooted_arm(p, side, end, 3 if p.near else 1, 0.1 if p.near else 0.15)
            a, b, c = (here(n, side) for n in ("hip", "knee", "ankle"))
            p.limb("roots", BARK, a, b, 0.17, 0.18, beyond=(0.03, 0.03), bone="thigh" + end)
            p.limb("roots", BARK_LIGHT, b, c, 0.13, 0.13, beyond=(0, 0.04), bone="shin" + end)
            for turn in (-35, 0, 40) if p.near else (0,):
                with p.moved(c[0], 0.035, c[2], (0, turn, 0), bone="foot" + end):
                    p.box("roots", BARK, (0.07, 0.07, 0.28), (0, 0, 0.09))
        if p.near:
            for x, lean in ((-0.13, 16), (0.02, -8), (0.14, -20)):
                p.box("roots", BARK_LIGHT, (0.06, 0.5, 0.3), (x, 1.2, 0), turn=(0, 0, lean), bone="chest")
            p.box("flesh", FLESH, (0.12, 0.14, 0.02), (0.07, 1.29, 0.142), bone="chest")
            p.box("cloth-filthy", "#8f8a72", (0.2, 0.22, 0.03), (-0.1, 1.27, -0.145), bone="chest")
            for x, z, lean, long in ((-0.12, 0, 26, 0.26), (-0.03, -0.08, 6, 0.36), (0.07, 0.03, -12, 0.3), (0.14, -0.05, -34, 0.22)):
                with p.moved(x, 1.78, z, (0, 0, lean), bone="head"):
                    p.box("roots", BARK, (0.045, long, 0.045), (0, long / 2, 0)).box("roots", BARK_LIGHT, (0.03, 0.13, 0.03), (0.04, long * 0.7, 0), turn=(0, 0, -50))
                    p.box("leaves", "#6f7a3c", (0.1, 0.03, 0.09), (0.02, long, 0.01), turn=(15, 30, 0))

    finish("root", draw, person(), infected, HUMAN_EYES)


def horn(p, side, x, y, z, size, color=BONE):
    """Out, then up and back, like a crescent."""
    points = [(x, y, z), (x + side * size * 0.6, y + size * 0.05, z), (x + side * size * 1.05, y + size * 0.32, z - size * 0.06), (x + side * size * 1.15, y + size * 0.72, z - size * 0.16), (x + side * size * 1.0, y + size * 1.02, z - size * 0.28)]
    for index, (a, b) in enumerate(zip(points, points[1:])):
        t = size * (0.27, 0.23, 0.17, 0.1)[index]
        p.limb("bone", shade(color, (0.62, 0.78, 0.9, 1)[index]), a, b, t, t, beyond=(t * 0.15, t * 0.15))


def mutation():
    """Human, carabao and roots in one."""

    def draw(p):
        skin, trousers = "#85797a", "#40382f"
        trunk(p, skin, skin, trousers, wide=1.5, deep=1.5, cloth="skin-dead", wound=False)
        p.box("fur", "#5d5d60", (0.74, 0.3, 0.46), (0, 1.4, -0.06), turn=(12, 0, 0), bone="chest")
        # One arm is a club of meat, the other a bundle of roots.
        arm(p, -1, ".R", skin, skin, thick=2.0, sleeve=0)
        rooted_arm(p, 1, ".L", 4 if p.near else 1, 0.13 if p.near else 0.2)
        p.box("roots", BARK, (0.26, 0.26, 0.28), (-0.33, 1.42, 0), turn=(0, 0, 20), bone="chest")
        for side, end in SIDES:
            leg(p, side, end, skin, trousers, thick=1.5, hem=0.4, shoe="#26221f")
        with p.moved(0, -0.06, 0.13):
            with p.moved(bone="head"):
                p.box({"front": "face-mutation", "all": "fur"}, {"front": "#ffffff", "all": "#6d676a"}, (0.3, 0.3, 0.3), (0, 1.64, 0), fit=("front",))
                p.box({"front": "snout", "all": "fur"}, {"front": "#ffffff", "all": "#5d5d60"}, (0.2, 0.12, 0.09), (0, 1.55, 0.19), fit=("front",))
                for side in (-1, 1):
                    horn(p, side, side * 0.13, 1.75, 0.02, 0.24)
        if p.near:
            p.box("ribs", FLESH, (0.26, 0.24, 0.03), (0.15, 1.27, 0.18), fit=("front",), bone="chest")
            p.box("flesh", FLESH, (0.3, 0.17, 0.03), (0.02, 1.09, 0.155), bone="spine")
            for x, lean in ((-0.2, 20), (-0.06, -10)):
                p.box("roots", BARK_LIGHT, (0.07, 0.55, 0.05), (x, 1.22, 0.18), turn=(0, 0, lean), bone="chest")
            with p.moved(bone="chest"):
                for place, size, turn, pale in (((-0.18, 1.55, -0.14), 0.18, (-20, 0, 16), False), ((0.04, 1.57, -0.2), 0.13, (-30, 0, 0), True), ((0.22, 1.52, -0.12), 0.16, (-10, 0, -22), False), ((0.1, 1.36, -0.27), 0.13, (-75, 0, 0), False)):
                    fungus(p, *place, size, turn, pale=pale)

    finish("mutation", draw, person(), lambda rig: infected(rig, charging=True), eyes_at(((-0.067, 1.585, 0.283), (0.067, 1.585, 0.283)), 0.045))


#: Places in Blender's space: y counts to the back.
DOG = dict(high=0.5, back=0.36, front=-0.2, head=-0.36, nose=-0.6, rise=0.12, tail=0.4, foreleg=-0.16, hindleg=0.33, wide=0.085, hip=0.44, knee=0.23, girth=0.12)
CARABAO = dict(high=1.05, back=0.85, front=-0.45, head=-0.75, nose=-1.2, rise=0.1, tail=0.92, foreleg=-0.28, hindleg=0.78, wide=0.24, hip=0.8, knee=0.42, girth=0.4)


def four_legs(p, s, skin, upper, lower, hoof):
    for side, end in SIDES:
        for name, y in (("fore", s["foreleg"]), ("hind", s["hindleg"])):
            x, z = -side * s["wide"], -y
            p.limb("fur", skin, (x, s["hip"], z), (x, s["knee"], z), upper, upper * 1.25, beyond=(upper * 0.5, upper * 0.12), bone=name + "Upper" + end)
            p.limb("fur", shade(skin, 0.8), (x, s["knee"], z), (x, 0.02, z), lower, lower * 1.1, bone=name + "Lower" + end)
            p.box("rough", hoof, (lower * 1.3, lower * 0.6, lower * 1.7), (x, lower * 0.3, z + lower * 0.25), bone=name + "Lower" + end)


def dog():
    """An askal, skin and bones."""
    s = DOG

    def draw(p):
        skin = "#8f867c"
        p.box("fur", skin, (0.2, 0.24, 0.32), (0, 0.5, 0.06), bone="chest")
        p.box("fur", shade(skin, 0.93), (0.15, 0.16, 0.24), (0, 0.53, -0.19), bone="body")
        p.box("fur", skin, (0.18, 0.2, 0.16), (0, 0.51, -0.34), bone="body")
        four_legs(p, s, skin, 0.075, 0.05, "#1f1b18")
        p.limb("fur", skin, (0, 0.52, 0.17), (0, 0.62, 0.36), 0.12, 0.13, beyond=(0.03, 0.02), bone="neck")
        with p.moved(bone="head"):
            p.box({"front": "face-dog", "all": "fur"}, {"front": "#ffffff", "all": skin}, (0.18, 0.16, 0.16), (0, 0.645, 0.42), fit=("front",))
            p.box({"front": "snout", "all": "fur"}, {"front": "#ffffff", "all": shade(skin, 0.85)}, (0.095, 0.07, 0.15), (0, 0.615, 0.56), fit=("front",))
            for side in (-1, 1):
                p.box("fur", shade(skin, 0.7), (0.05, 0.1, 0.03), (side * 0.065, 0.755 if side > 0 else 0.735, 0.38), turn=(0, 0, side * (-8 if side > 0 else 38)))
        p.box({"all": "fur", "top": "flesh"}, {"all": shade(skin, 0.75), "top": "#ffffff"}, (0.08, 0.03, 0.15), (0, 0.565, 0.54), bone="jaw")
        p.limb("fur", shade(skin, 0.85), (0, 0.55, -0.41), (0, 0.42, -0.64), 0.04, 0.04, bone="tail")
        if not p.near:
            return
        for x in (-0.03, 0.03):
            for z in (0.5, 0.55, 0.6):
                p.box("bone", BONE, (0.012, 0.022, 0.014), (x, 0.588, z), bone="jaw")
        for z in (-0.04, 0.02, 0.08, 0.14):
            p.box("bone", mix(skin, BONE, 0.35), (0.208, 0.15, 0.02), (0, 0.49, z), bone="chest")
        for z in (-0.4, -0.32, -0.24, -0.16, -0.08, 0.0, 0.08, 0.16):
            p.box("bone", mix(skin, BONE, 0.4), (0.035, 0.03, 0.04), (0, 0.625 if z > -0.1 else 0.615, z), bone="chest" if z > -0.1 else "body")
        p.box("ribs", FLESH, (0.02, 0.13, 0.15), (0.094, 0.5, -0.03), fit=("right",), bone="chest")
        p.box("flesh", FLESH, (0.03, 0.09, 0.1), (-0.075, 0.54, -0.2), bone="body")
        # Somebody's dog, once.
        p.box("leather", "#a5382c", (0.135, 0.03, 0.15), (0, 0.565, 0.25), turn=(-55, 0, 0), bone="neck")

    finish("dog", draw, beast(s), lambda rig: prowling(rig, s), eyes_at(((-0.055, 0.665, 0.505), (0.055, 0.665, 0.505)), 0.03))


def carabao():
    """The strongest animal of the farm."""
    s = CARABAO

    def draw(p):
        skin = "#6a6b6d"
        p.box("fur", skin, (0.76, 0.74, 0.72), (0, 1.02, 0.14), bone="chest")
        p.box("fur", shade(skin, 0.94), (0.68, 0.64, 0.5), (0, 1.02, -0.42), bone="body")
        p.box("fur", skin, (0.64, 0.62, 0.36), (0, 1.0, -0.78), bone="body")
        p.box("fur", shade(skin, 1.05), (0.5, 0.16, 0.5), (0, 1.42, 0.1), bone="chest")
        four_legs(p, s, skin, 0.23, 0.14, "#1f1c1a")
        p.limb("fur", skin, (0, 1.06, 0.4), (0, 1.14, 0.8), 0.42, 0.46, beyond=(0.05, 0.03), bone="neck")
        with p.moved(bone="head"):
            p.box({"front": "face-carabao", "all": "fur"}, {"front": "#ffffff", "all": skin}, (0.38, 0.36, 0.32), (0, 1.15, 0.92), fit=("front",))
            p.box({"front": "snout", "all": "fur"}, {"front": "#ffffff", "all": shade(skin, 0.8)}, (0.27, 0.2, 0.26), (0, 1.06, 1.18), fit=("front",))
            for side in (-1, 1):
                horn(p, side, side * 0.15, 1.31, 0.86, 0.4)
                p.box("fur", shade(skin, 0.7), (0.2, 0.09, 0.05), (side * 0.28, 1.2, 0.82), turn=(0, 0, side * 14))
        p.box({"all": "fur", "top": "flesh"}, {"all": shade(skin, 0.7), "top": "#ffffff"}, (0.23, 0.06, 0.3), (0, 0.935, 1.13), bone="jaw")
        p.limb("fur", shade(skin, 0.7), (0, 1.2, -0.95), (0, 0.55, -1.03), 0.05, 0.05, bone="tail")
        if not p.near:
            return
        p.box("hair", "#2a2726", (0.09, 0.16, 0.09), (0, 0.5, -1.035), bone="tail")
        p.box("hair", "#2f2b2a", (0.2, 0.1, 0.08), (0, 1.35, 0.99), bone="head")
        p.box("ribs", FLESH, (0.03, 0.36, 0.4), (0.335, 1.04, -0.42), fit=("right",), bone="body")
        p.box("flesh", FLESH, (0.03, 0.22, 0.28), (-0.372, 1.1, 0.16), bone="chest")
        p.box("bone", mix(skin, BONE, 0.35), (0.09, 0.05, 1.1), (0, 1.345, -0.45), bone="body")
        for z in (-0.02, 0.1, 0.22, 0.34):
            p.box("fur", shade(skin, 0.75), (0.775, 0.5, 0.03), (0, 0.98, z), bone="chest")
        # The rope it was led by, and roots that hold on to it.
        p.box("webbing", "#b59a66", (0.29, 0.04, 0.045), (0, 1.03, 1.24), bone="head")
        p.rod("webbing", "#b59a66", (0.14, 1.02, 1.24), (0.24, 0.5, 1.05), 0.03, bone="head")
        for points in (((0.3, 0.7, 0.42), (0.4, 1.0, 0.3), (0.36, 1.32, 0.12), (0.1, 1.52, -0.04)), ((-0.3, 0.68, 0.1), (-0.41, 0.95, 0.2), (-0.37, 1.3, 0.3), (-0.12, 1.51, 0.2))):
            vine(p, points, 0.08, "chest")

    finish("carabao", draw, beast(s), lambda rig: prowling(rig, s, charging=True), eyes_at(((-0.14, 1.16, 1.085), (0.14, 1.16, 1.085)), 0.05))
