"""The buildings that all towns share: `plans:homes`, `plans:shops` and `plans:works`.

Their walls come from the plans of the game, so whoever walks through a doorway here walks through it there. The look
after the ordinary ones is burnt, for the red zone.
"""

from blocky.kit import mix, shade
from blocky.town import build_kits, door, gable, hipped, length_of, side, sign, spread, tiers, town, window

SIDES = ("front", "back", "left", "right")
#: The upper floors of tall buildings are only seen from outside.
CEILING = 3.6
#: Below this a roof is a piece of its own, because it can come down. So walls need a top. As in roofs.ts.
REACHED = 4.5
SOOT = "#2b2725"


def build(only=None):
    high = {"ao": 0.5, "reach": 1.0}
    build_kits(KITS, only, **{kind: high for painters in KITS.values() for kind in painters})


def char(color, share=0.6):
    return mix(color, SOOT, share)


class Look:
    """What a building is made of."""

    def __init__(self, tile, color, foot, inside, floor, frame="#d8cfb8", panes=("lit", "jalousie", "dark"), burnt=False, bars=False):
        self.burnt = burnt
        dim = char if burnt else (lambda c: c)
        self.tile, self.color, self.foot, self.inside = tile, dim(color), dim(foot), dim(inside)
        self.floor = (floor[0], dim(floor[1]))
        self.frame = dim(frame)
        self.panes = ("broken", "boarded", "broken") if burnt else panes
        self.bars = bars


def inner_side(wall, w, d):
    """Which side of an outer wall looks into the building, or None for a wall between two rooms."""
    if abs(wall["z"]) + wall["depth"] / 2 > d / 2 - 0.05 and wall["width"] >= wall["depth"]:
        return "back" if wall["z"] > 0 else "front"
    if abs(wall["x"]) + wall["width"] / 2 > w / 2 - 0.05 and wall["depth"] > wall["width"]:
        return "left" if wall["x"] > 0 else "right"
    return None


def within(turn, along, inside):
    """Whether a pane that is turned like this is on the inner side of its wall."""
    return inside == (("front", "back") if along else ("right", "left"))[turn // 180]


def ceiling(p, look, w, d, top):
    p.box("planks", shade(look.inside, 0.95), (w - 0.1, 0.06, d - 0.1), (0, top - 0.03, 0), skip=("top", "sides", "ends"), density=16)


def shell(p, name, w, h, d, look, windows=True, every=2.6):
    """Floor, walls with windows, what closes them above the doorways, and the ceiling."""
    plan = town()["plans"][name]
    top = CEILING if h > 5 else h
    open_top = ("bottom",) if h <= REACHED else ("caps",)
    p.box(look.floor[0], look.floor[1], (w, 0.09, d), (0, 0.045, 0), skip=("bottom",), density=16)
    for number, wall in enumerate(plan["walls"]):
        inside = inner_side(wall, w, d)
        high = h if inside else top
        size, x, z = (wall["width"], high, wall["depth"]), wall["x"], wall["z"]
        color = {"all": look.color, inside: look.inside} if inside else look.inside
        p.box(look.tile, color, size, (x, high / 2, z), skip=open_top, density=16)
        p.box("plaster-foot", look.foot, (size[0] + 0.02, 0.9, size[2] + 0.02), (x, 0.45, z), skip=("caps",), density=16)
        along = size[0] >= size[2]
        long = max(size[0], size[2])
        if not inside or not windows or long < 1.7:
            continue
        for i in range(max(1, int((long - 0.4) / every))):
            step = (i - (max(1, int((long - 0.4) / every)) - 1) / 2) * every
            pane = look.panes[(number * 2 + i) % len(look.panes)]
            at = (x + step, 1.95, z) if along else (x, 1.95, z + step)
            for turn in (0, 180):
                with p.moved(*at, turn=(0, turn + (0 if along else 90), 0)):
                    with p.moved(0, 0, min(size[0], size[2]) / 2):
                        if within(turn, along, inside):
                            # Plainer than outside, because there are so many.
                            p.box("wood", look.frame, (1.31, 1.16, 0.03), (0, 0, 0.0), skip=("back", "caps", "sides"))
                            p.box({"lit": "window-lit", "dark": "window", "jalousie": "jalousie"}.get(pane, "window-broken"), "#ffffff", (1.15, 1.0, 0.05), (0, 0, 0.0), fit=("front",), skip=("back", "caps", "sides"), material="power-light" if pane == "lit" else "blocks")
                            continue
                        window(p, 0, 0, 1.15, 1.0, pane, frame=look.frame, bars=look.bars and pane != "boarded", sill=False)
                        if look.burnt:
                            p.box("rough", "#1b1917", (1.3, 0.75, 0.015), (0.05, 0.92, 0.004), skip=("back", "caps", "sides"))
    for sill in plan["sills"]:
        inside = inner_side(sill, w, d)
        p.box(look.tile, {"all": look.color, inside: look.inside}, (sill["width"], 0.9, sill["depth"]), (sill["x"], 0.45, sill["z"]), skip=("bottom",), density=16)
        p.box("plaster-foot", look.foot, (sill["width"] + 0.02, 0.88, sill["depth"] + 0.02), (sill["x"], 0.44, sill["z"]), skip=("caps",), density=16)
    for gap in plan["lintels"]:
        inside = inner_side(gap, w, d)
        high = h if inside else top
        color = {"all": look.color, inside: look.inside} if inside else look.inside
        p.box(look.tile, color, (gap["width"], high - gap["bottom"], gap["depth"]), (gap["x"], (high + gap["bottom"]) / 2, gap["z"]), skip=() if h <= REACHED else ("top",), density=16)
        along = gap["width"] >= gap["depth"]
        p.box("wood", shade(look.frame, 0.8), (gap["width"] + (0.0 if along else 0.06), 0.1, gap["depth"] + (0.06 if along else 0.0)), (gap["x"], gap["bottom"] + 0.05, gap["z"]))
    if h > REACHED:
        ceiling(p, look, w, d, top)
    return top


def lamps(p, look, y, places, long=0.9):
    """Tubes along the ceiling. They work while there is power, but not where everything has burnt."""
    for x, z in places:
        p.box("metal", "#d8d8d0", (long + 0.12, 0.05, 0.16), (x, y - 0.08, z), skip=("top",))
        p.box("lamp", "#5a5650" if look.burnt else "#ffffff", (long, 0.05, 0.07), (x, y - 0.13, z), material="blocks" if look.burnt else "power-light", skip=("top",))


def floors(p, w, d, look, first, last, high=3.2, every=2.8, balconies=False):
    """Windows of the upper floors, simple ones because there are many."""
    index = 0
    for name in SIDES:
        with side(p, name, w, d):
            long = length_of(name, w, d)
            y = first
            while y + 1.2 < last:
                p.box("concrete", shade(look.color, 0.8), (long + 0.1, 0.18, 0.08), (0, y - 1.55, 0.02), skip=("back", "sides"), density=12)
                for x in spread(long, every, 1.0):
                    index += 1
                    pane = look.panes[(index * 5 + int(y)) % len(look.panes)]
                    tile = {"lit": "window-lit", "dark": "window", "jalousie": "jalousie"}.get(pane, "window-broken")
                    p.box(tile, "#ffffff" if not look.burnt else "#8d8a86", (1.5, 1.4, 0.03), (x, y, 0.005), fit=("front",), skip=("back", "caps", "sides"), material="power-light" if pane == "lit" else "blocks")
                    p.box("concrete", look.frame, (1.7, 0.1, 0.12), (x, y - 0.75, 0.04), skip=("back", "sides"))
                    if look.burnt and index % 3 == 0:
                        p.box("rough", "#1b1917", (1.7, 1.0, 0.012), (x + 0.1, y + 1.05, 0.0), skip=("back", "caps", "sides"))
                    if balconies and name == "front":
                        p.box("concrete", shade(look.color, 0.85), (2.2, 0.12, 0.8), (x, y - 1.1, 0.4))
                        for rail in range(8):
                            p.box("metal", "#3a3f42", (0.03, 0.7, 0.03), (x - 1.05 + rail * 0.3, y - 0.7, 0.77), skip=("caps",))
                        p.box("metal", "#3a3f42", (2.2, 0.05, 0.05), (x, y - 0.34, 0.77))
                        p.box("cloth", ("#c98a5a", "#7fa0b0", "#d8ceb0")[index % 3] if not look.burnt else "#3a3633", (0.7, 0.55, 0.03), (x + 0.4 - 0.5 * (index % 2), y - 0.62, 0.81))
                y += high


def flat_roof(p, w, h, d, color, over=0.3, curb=0.45):
    p.box("concrete", color, (w + over, 0.22, d + over), (0, h + 0.11, 0), density=12)
    for s in (-1, 1):
        p.box("concrete", shade(color, 0.85), (w + over, curb, 0.18), (0, h + 0.215 + curb / 2, s * ((d + over) / 2 - 0.09)), density=12)
        p.box("concrete", shade(color, 0.85), (0.18, curb, d + over - 0.36), (s * ((w + over) / 2 - 0.09), h + 0.215 + curb / 2, 0), density=12)


def hatch(p, x, y, z):
    """Flat, because people walk over it."""
    p.box("metal-plate", "#8d979c", (1.1, 0.07, 1.1), (x, y + 0.03, z), skip=("bottom",)).box("rust", "#ffffff", (0.3, 0.05, 0.08), (x, y + 0.08, z + 0.35), skip=("bottom",))


def tank(p, x, y, z, color="#4f7f9a"):
    p.round("plain", color, 1.0, 1.1, (x, y + 0.65, z), steps=2).box("wood", "#6b5a40", (1.1, 0.12, 1.1), (x, y + 0.06, z), skip=("bottom",))


# Homes and shops.


def kubo_look(variant):
    return Look("sawali", ("#d9bd84", "#c9ad7a", "#c9ad7a")[variant], "#a88a55", "#c9ad7a", ("bamboo", "#b89a62"), "#a88a55", ("dark", "lit", "dark"), variant == 2)


def kubo(p, w, h, d, variant):
    burnt = variant == 2
    look = kubo_look(variant)
    shell(p, "kubo", w, h, d, look, every=2.2)
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("bark", "#8a7050" if not burnt else SOOT, (0.24, h, 0.24), (x * (w / 2 - 0.06), h / 2, z * (d / 2 - 0.06)), skip=("caps",))
    for name in SIDES:
        with side(p, name, w, d):
            p.box("bamboo", "#a88a55", (w, 0.1, 0.05), (0, h - 0.3, 0.01), grain="all", skip=("back",))


def kubo_roof(p, w, h, d, variant):
    look = kubo_look(variant)
    ceiling(p, look, w, d, h)
    hipped(p, w, d, h, 2.35, 0.88, "thatch", ("#c9a866", "#b3935a", "#4a4038")[variant])
    p.box("bamboo", "#a88a55", (1.4, 0.1, 0.14), (0, h + 2.5, 0), grain="all")
    lamps(p, look, h, [(0, 0)], 0.3)


def small_house_look(variant):
    return (
        Look("plaster", "#e8d9b0", "#8a4a38", "#e0d8c0", ("floor-tiles", "#c9b89a"), bars=True),
        Look("planks", "#a9c4bd", "#d9d3c0", "#c9d2c4", ("planks", "#a88a62"), "#e6e0cc", ("jalousie", "lit", "dark")),
        Look("blocks-wall", "#cdc8bc", "#8d8676", "#c4beb0", ("concrete", "#a39d8e"), panes=("dark", "lit", "boarded")),
        Look("plaster-worn", "#c9b494", "#6d5a4c", "#a89a88", ("concrete", "#8d8880"), burnt=True),
    )[variant]


SMALL_ROOFS = (("corrugated", "#a5543f"), ("corrugated", "#6f8a86"), ("corrugated-rust", "#ffffff"), ("corrugated-rust", "#6d625c"))


def small_house(p, w, h, d, variant):
    look, roof = small_house_look(variant), SMALL_ROOFS[variant]
    shell(p, "smallHouse", w, h, d, look)
    with side(p, "front", w, d):
        # A little roof over the door, high enough to walk under.
        p.limb("corrugated", shade(roof[1], 0.9), (1, 2.5, 0.75), (1, 2.85, 0), 2.6, 0.06)
        p.box("label", "#ffffff", (0.2, 0.14, 0.02), (2.5, 1.55, 0.02), fit=("front",))


def small_house_roof(p, w, h, d, variant):
    look = small_house_look(variant)
    ceiling(p, look, w, d, h)
    gable(p, w, d, h, 1.7, *SMALL_ROOFS[variant], end=(look.tile, look.color), over=0.2)
    lamps(p, look, h, [(0.4, 0)], 0.6)
    if variant == 1:
        p.rod("metal", "#c9ced0", (-w * 0.3, h + 1.1, 0), (-w * 0.3, h + 3.2, 0), 0.04)
        for y, long in ((3.1, 0.9), (2.9, 0.7), (2.7, 0.5)):
            p.box("metal", "#c9ced0", (long, 0.03, 0.03), (-w * 0.3, h + y, 0))
    elif variant == 2:
        # Tyres hold the sheets down in a storm.
        for x, z in ((-1.9, 1.7), (1.7, -1.9)):
            p.round("tyre", "#4a4a4a", 0.6, 0.16, (x, h + 1.7 * (1 - abs(z) / (d / 2)) + 0.12, z))


def large_house_look(variant):
    return (
        Look("plaster", "#e3d2b8", "#7f9a86", "#e8e0cc", ("floor-tiles", "#c9d0c0"), "#efe8d6", bars=True),
        Look("bricks", "#c49a80", "#8d8676", "#d9d0bc", ("planks", "#a88a62"), "#e6e0cc", ("jalousie", "dark", "lit")),
        Look("plaster-worn", "#cdb9a0", "#6d5a4c", "#a89a88", ("concrete", "#8d8880"), burnt=True),
    )[variant]


def large_house_roof(p, w, h, d, variant):
    look = large_house_look(variant)
    ceiling(p, look, w, d, h)
    hipped(p, w, d, h, 1.94, 0.75, "corrugated-rust" if variant == 2 else "corrugated", ("#7a4a3c", "#5f7a72", "#6d625c")[variant])
    lamps(p, look, h, [(-2.4, 0), (3.2, 2), (3.2, -2)])


def large_house(p, w, h, d, variant):
    look = large_house_look(variant)
    shell(p, "largeHouse", w, h, d, look)
    with side(p, "front", w, d):
        # The porch hangs from the wall, so nobody runs into its posts.
        p.box("concrete", look.frame, (4.2, 0.16, 1.1), (-2, 2.75, 0.55))
        for x in (-3.9, -0.1):
            p.rod("wood", "#6b5a40", (x, 2.68, 1.0), (x, 2.45, 0.03), 0.08)


def shop_look(variant):
    return (
        Look("plaster", "#d2a06a", "#8a4a38", "#e0d4b8", ("floor-tiles", "#c9b89a"), panes=("lit", "dark", "jalousie"), bars=True),
        Look("plaster", "#7fa6b0", "#4f7488", "#dbe0d8", ("floor-tiles", "#a9b8bc"), panes=("jalousie", "lit", "dark"), bars=True),
        Look("plaster-worn", "#c4a888", "#6d5a4c", "#a89a88", ("concrete", "#8d8880"), burnt=True),
    )[variant]


def shop_roof(p, w, h, d, variant):
    look = shop_look(variant)
    ceiling(p, look, w, d, h)
    flat_roof(p, w, h, d, ("#a39a8c", "#98a2a4", "#5f5954")[variant], curb=0.14)
    lamps(p, look, h, [(-1.6, 1.6), (1.6, 1.6), (0, -2)])
    hatch(p, 2.2, h + 0.22, -1.5)


def shop(p, w, h, d, variant):
    look = shop_look(variant)
    shell(p, "shop", w, h, d, look)
    with side(p, "front", w, d):
        name, board = (("sign-grocery", "#8e4a1b"), ("sign-botika", "#2f5a48"), ("sign-hardware", "#2f3a40"))[variant]
        sign(p, name, 5.2, 0.85, 0, h - 0.05, 0.16, board=board)
        if variant != 2:
            stripe = ("#3f8f68", "#c23a2e")[variant]
            for i in range(12):
                p.limb("cloth", (stripe, "#efe6d0")[i % 2], (-3.85 + i * 0.7, 2.6, 0.95), (-3.85 + i * 0.7, 2.98, 0.04), 0.7, 0.04)
        for s in (-1, 1):
            # Shutters, pushed aside.
            p.box("slats", "#8d979c" if variant != 2 else "#5a5552", (0.3, 2.4, 0.08), (s * 1.75, 1.25, 0.02), skip=("back",))


def apartments(p, w, h, d, variant):
    look = (
        Look("plaster", "#d8c4a0", "#8d8676", "#dcd6c6", ("floor-tiles", "#b8b4a4"), panes=("lit", "dark", "jalousie", "dark")),
        Look("plaster-worn", "#c4b09a", "#6d5a4c", "#a09488", ("concrete", "#8d8880"), burnt=True),
    )[variant]
    shell(p, "apartments", w, h, d, look)
    floors(p, w, d, look, 5.45, h, every=3.2, balconies=True)
    flat_roof(p, w, h, d, "#a39a8c" if variant == 0 else "#5f5954")
    lamps(p, look, CEILING, [(0, 3), (0, -3), (4.4, 2.5), (4.4, -2.5), (-4.4, 2.5), (-4.4, -2.5)])
    # The top of the stairs, that nobody can reach any more, and laundry lines.
    p.box(look.tile, look.color, (3, 2.2, 2.6), (-4, h + 1.3, -2), skip=("bottom",), density=16).box("concrete", shade(look.color, 0.7), (3.3, 0.18, 2.9), (-4, h + 2.45, -2))
    with p.moved(-4, h + 0.22, -0.7):
        door(p, 0, 0.9, 1.9, tile="door-steel", step=False)
    if variant == 0:
        tank(p, 4, h + 0.2, -2.5)
        tank(p, 5.4, h + 0.2, -2.5, "#5a8a6c")
        for x in (0, 5):
            p.box("metal", "#7d868b", (0.07, 1.6, 0.07), (x, h + 1, 2.4), skip=("bottom",))
        p.box("rough", "#2a2825", (5, 0.02, 0.02), (2.5, h + 1.75, 2.4))
        for i in range(5):
            p.box("cloth", ("#d8ceb0", "#7fa0b0", "#c98a5a", "#a8b48a", "#d8d2c8")[i], (0.6, 0.7, 0.03), (0.6 + i * 0.95, h + 1.38, 2.4))
    else:
        p.box("rust", "#8d7a70", (1.2, 0.9, 1.2), (4, h + 0.65, -2.5), skip=("bottom",))


# Everything larger.


def clinic_look(variant):
    return (
        Look("plaster", "#dfe6dc", "#5fa088", "#e2e8e0", ("floor-tiles", "#c9d6cf"), "#f0f0e6", ("lit", "jalousie", "lit")),
        Look("plaster-worn", "#c4c0b4", "#5d6a62", "#a8a49a", ("concrete", "#8d8880"), burnt=True),
    )[variant]


def clinic_roof(p, w, h, d, variant):
    look = clinic_look(variant)
    ceiling(p, look, w, d, h)
    gable(p, w, d, h, 1.4, "corrugated" if variant == 0 else "corrugated-rust", "#4f8a7c" if variant == 0 else "#6d6a64", end=(look.tile, look.color), over=0.2)
    lamps(p, look, h, [(-2, 0), (1.6, 1.6), (1.6, -1.6)])


def clinic(p, w, h, d, variant):
    shell(p, "clinic", w, h, d, clinic_look(variant))
    with side(p, "front", w, d):
        sign(p, "sign-health", 4.0, 0.72, 0, 2.86, 0.1)
        p.box("cross", "#ffffff", (0.62, 0.62, 0.06), (3.4, 2.86, 0.03), fit=("front",))


def workshop_look(variant):
    return (
        Look("blocks-wall", "#a9adab", "#6d6f6c", "#b3b5b0", ("concrete", "#8d8a80"), "#5d6468", ("dark", "broken", "lit")),
        Look("blocks-wall", "#a49e98", "#5a5552", "#8d8882", ("concrete", "#77726a"), burnt=True),
    )[variant]


def workshop_roof(p, w, h, d, variant):
    look = workshop_look(variant)
    ceiling(p, look, w, d, h)
    flat_roof(p, w, h, d, "#7d8280" if variant == 0 else "#5a5552", curb=0.14)
    lamps(p, look, h, [(-2.5, 0), (2.5, 0)], 1.2)
    hatch(p, -2.6, h + 0.22, -1)
    for x in (0.2, 0.95):
        p.round("tyre", "#4a4a4a", 0.65, 0.18, (x, h + 0.31, 1.2))


def workshop(p, w, h, d, variant):
    shell(p, "workshop", w, h, d, workshop_look(variant))
    with side(p, "front", w, d):
        sign(p, "sign-garage", 4.6, 0.85, 0, h - 0.55, 0.12)
        # The rolling door is up, in its box.
        p.box("metal", "#5d6468", (4.3, 0.36, 0.2), (0, 3.42, 0.06), skip=("back",)).box("slats", "#93a0a6", (4.0, 0.3, 0.1), (0, 3.12, -0.1))


def warehouse(p, w, h, d, variant):
    look = (
        Look("corrugated", "#8aa0a6", "#8d8a80", "#9aa8aa", ("concrete", "#8d8a80"), "#5d6468"),
        Look("corrugated-rust", "#b0a69c", "#5a5552", "#8d8680", ("concrete", "#77726a"), burnt=True),
    )[variant]
    shell(p, "warehouse", w, h, d, look, windows=False)
    gable(p, w, d, h, 1.7, "corrugated" if variant == 0 else "corrugated-rust", "#6d7f86" if variant == 0 else "#77706a", end=(look.tile, look.color), over=0.4)
    lamps(p, look, CEILING, [(x, z) for x in (-6, 0, 6) for z in (-3, 3)], 1.4)
    for name in ("front", "back"):
        with side(p, name, w, d):
            for x in spread(w, 3.4, 1.0):
                p.box("window" if variant == 0 else "window-broken", "#c9d2d2", (2.0, 0.6, 0.03), (x, 5.1, 0.005), skip=("back", "caps", "sides"))
            for x in (-w / 2 + 0.2, -w / 6, w / 6, w / 2 - 0.2):
                p.box("metal-worn", shade(look.color, 0.7), (0.22, h, 0.1), (x if name == "front" else x * 0.98, h / 2, 0.03), skip=("back", "caps"))
            if name == "front":
                for x in (-5, 5):
                    p.box("hazard", "#ffffff", (4.0, 0.2, 0.05), (x, 3.32, 0.02), skip=("back",)).box("metal", "#5d6468", (4.6, 0.3, 0.16), (x, 3.6, 0.06), skip=("back",))
                    p.box("lamp", "#ffffff" if variant == 0 else "#5a5650", (0.4, 0.16, 0.2), (x, 4.0, 0.1), material="power-light" if variant == 0 else "blocks")
                p.box("notice", "#ffffff", (0.8, 1.0, 0.03), (0, 1.8, 0.01), fit=("front",))


def barn(p, w, h, d, variant):
    look = (
        Look("planks", "#a8604a", "#7a5a44", "#b89a74", ("earth", "#b09468"), "#e6dcc4", ("dark", "boarded", "dark")),
        Look("planks-old", "#c4a884", "#8a7050", "#b89a74", ("earth", "#a88c62"), "#8a7050", ("boarded", "dark", "broken")),
        Look("planks-old", "#8d7a68", "#5a4a40", "#7d6c5c", ("earth", "#7d6f5c"), burnt=True),
    )[variant]
    shell(p, "barn", w, h, d, look, every=3.2)
    gable(p, w, d, h, 2.4, "corrugated-rust" if variant else "corrugated", ("#7d868a", "#e0d4c4", "#6d625c")[variant], end=(look.tile, look.color), over=0.5, steps=6, along="z")
    lamps(p, look, CEILING, [(-2.5, 0), (2.5, 0)], 0.4)
    with side(p, "front", w, d):
        for s in (-1, 1):
            # Big doors, slid open along the wall.
            p.box("planks", shade(look.color, 0.85), (1.7, 3.0, 0.07), (s * 2.95, 1.55, 0.02), skip=("back",))
            for turn in (-55, 55):
                p.box("wood", look.frame, (0.14, 2.7, 0.04), (s * 2.95, 1.55, 0.065), turn=(0, 0, turn * 0.5), skip=("back",))
        p.box("metal", "#5d6468", (7.8, 0.1, 0.1), (0, 3.3, 0.05))
        # The hayloft.
        p.box("plain", "#1c1712", (1.6, 1.4, 0.03), (0, 4.9, 0.0), skip=("back",)).box("wood", look.frame, (1.9, 0.14, 0.08), (0, 5.65, 0.03)).box("wood", look.frame, (1.9, 0.14, 0.08), (0, 4.15, 0.03))
        p.box("thatch", "#d8bc74" if variant != 2 else "#4a4038", (1.3, 0.6, 0.1), (0.05, 4.5, 0.03))


def tall(p, name, w, h, d):
    """Offices that the first fires went through. Nobody was there to put them out."""
    look = Look("concrete", "#b8b0a4", "#6d655c", "#a09890", ("floor-tiles", "#a8a49a"), "#a89e92", burnt=True)
    shell(p, name, w, h, d, look, windows=False)
    floors(p, w, d, look, 5.3, h, every=2.7)
    flat_roof(p, w, h, d, "#6d6862")
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("concrete", "#6b635b", (0.5, h, 0.5), (x * (w / 2 - 0.2), h / 2, z * (d / 2 - 0.2)), skip=("caps",), density=16)
    lamps(p, look, CEILING, [(0, 0), (5, 4), (-5, -4)], 1.2)
    for where in ("front", "back"):
        with side(p, where, w, d):
            p.box("concrete", "#6b635b", (6, 0.25, 1.2), (0, 3.55, 0.6))
            for x in (-6.4, -4.2, 4.2, 6.4):
                p.box("window-broken", "#8d8a86", (1.7, 1.7, 0.03), (x, 1.75, 0.005), fit=("front",), skip=("back", "caps", "sides"))
                p.box("metal", "#4a4644", (1.9, 0.1, 0.1), (x, 0.88, 0.03), skip=("back",))
    p.box("vents", "#8d8a84", (2, 1.2, 1.6), (4, h + 0.8, 3), skip=("bottom",)).box("vents", "#7d7a74", (1.6, 1, 1.6), (-4.5, h + 0.7, -3), skip=("bottom",))
    return look


def office(p, w, h, d, _):
    look = tall(p, "office", w, h, d)
    with side(p, "front", w, d):
        # A sheet that somebody hung out for the helicopters.
        p.box("cloth", "#cfc6b2", (2.6, 1.5, 0.04), (-3.6, 6.9, 0.06), turn=(0, 0, 4), skip=("back",)).box("cross", "#ffffff", (1.0, 1.0, 0.03), (-3.6, 6.9, 0.09), turn=(0, 0, 4), fit=("front",), skip=("back",))
    p.box(look.tile, look.color, (4, 2.4, 3), (-1, h + 1.4, 0), skip=("bottom",), density=16)


def tower(p, w, h, d, _):
    look = tall(p, "tower", w, h, d)
    # The top is broken off, and its iron sticks out.
    for i, (x, z, high) in enumerate(((-6, -5, 1.8), (-2, -6, 1.2), (6, 5, 2.2), (6.5, 0, 1.4), (-6.5, 2, 1.0))):
        p.box("concrete", shade(look.color, 0.9), (1.8, high, 1.4), (x, h + 0.2 + high / 2, z), turn=(0, i * 7, 0), skip=("bottom",), density=16)
        for s in (-0.5, 0.1, 0.6):
            p.box("rust", "#ffffff", (0.06, 1.0, 0.06), (x + s, h + 0.5 + high, z), turn=(s * 20, 0, s * 25), skip=("bottom",))
    p.rod("metal", "#8d4a3c", (2, h, -2), (2.4, h + 5, -2.2), 0.14)


def chapel(p, w, h, d, _):
    look = Look("plaster", "#e6dcc4", "#a89a80", "#eae2ce", ("floor-tiles", "#c9b89a"), "#cbbd9f", ("lit", "dark"))
    shell(p, "chapel", w, h, d, look, every=3.4)
    gable(p, w, d, h, 3.0, "corrugated", "#96503c", end=(look.tile, look.color), over=0.45, along="z")
    lamps(p, look, CEILING, [(0, 4), (0, 0), (0, -4)], 0.5)
    for name in ("left", "right"):
        with side(p, name, w, d):
            for x in spread(d, 4.2, 1.2):
                p.box("window-lit", "#ffd9a0", (0.8, 1.7, 0.03), (x, 5.1, 0.01), material="power-light", skip=("back", "caps", "sides"), density=16)
                p.box("stone", "#cbbd9f", (1.2, 0.18, 0.1), (x, 6.05, 0.03), skip=("back",)).box("stone", "#cbbd9f", (1.2, 0.16, 0.12), (x, 4.15, 0.04), skip=("back",))
    with side(p, "front", w, d):
        for s in (-1, 1):
            p.box("stone", "#cbbd9f", (0.4, h, 0.12), (s * (w / 2 - 0.3), h / 2, 0.03), skip=("back", "caps"))
            p.box("stone", "#cbbd9f", (0.3, 2.6, 0.1), (s * 1.62, 1.3, 0.03), skip=("back", "bottom"))
        for wide, y in ((3.5, 2.75), (2.6, 3.0), (1.6, 3.25)):
            p.box("stone", "#cbbd9f", (wide, 0.25, 0.12), (0, y, 0.03), skip=("back",))
        p.box("window-lit", "#ffcf8a", (1.1, 1.1, 0.05), (0, 5.3, 0.02), turn=(0, 0, 45), fit=("front",), material="power-light")
    with p.moved(0, h + 1.6, d / 2 - 1.2):
        p.box(look.tile, look.color, (1.9, 3.2, 1.9), (0, 1.2, 0), skip=("caps",), density=16)
        for name in SIDES:
            with side(p, name, 1.9, 1.9):
                p.box("plain", "#17140f", (0.9, 1.2, 0.03), (0, 1.9, 0.0), skip=("back",)).box("metal", "#b98b3e", (0.45, 0.4, 0.06), (0, 1.9, 0.03))
        tiers(p, 1.9, 1.9, 2.8, 1.3, "corrugated", "#96503c", over=0.25, steps=4, top=0.2)
        p.box("metal", "#e6dcc0", (0.12, 1.3, 0.12), (0, 4.6, 0)).box("metal", "#e6dcc0", (0.7, 0.12, 0.12), (0, 4.85, 0))


KITS = {
    "buildings/homes": {"kuboPlan": kubo, "smallHousePlan": small_house, "largeHousePlan": large_house, "apartmentsPlan": apartments, "kuboRoof": kubo_roof, "smallHouseRoof": small_house_roof, "largeHouseRoof": large_house_roof},
    "buildings/shops": {"shopPlan": shop, "clinicPlan": clinic, "workshopPlan": workshop, "chapelPlan": chapel, "shopRoof": shop_roof, "clinicRoof": clinic_roof, "workshopRoof": workshop_roof},
    "buildings/works": {"warehousePlan": warehouse, "barnPlan": barn, "officePlan": office, "towerPlan": tower},
}
