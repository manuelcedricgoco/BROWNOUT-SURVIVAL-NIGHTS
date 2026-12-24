"""The list of what the town needs, as `npm run assets` wrote it down, and what several of its models share."""

import json
import math
import os

from .kit import Kit, Piece, shade

FILE = os.path.join(os.path.dirname(__file__), "..", "town.json")
DARK = "#23211e"
FRAME = "#d8cfb8"


def town():
    with open(FILE, encoding="utf-8") as file:
        return json.load(file)


def build_kits(kits, only, extra=None, **options):
    """`kits`: per file the painters of its kinds, each called with the piece, its size and its look."""
    pieces = town()["pieces"]
    for path, painters in kits.items():
        if only and not path.endswith("/" + only):
            continue
        kit = Kit(path)
        for kind, painter in painters.items():
            for piece in (p for p in pieces if p["kind"] == kind):
                shape = Piece(piece["name"], density=16)
                painter(shape, *piece["size"], piece["variant"])
                kit.add(shape, **{"ao": 0.45, "reach": 0.7, "ground": True, **options.get(kind, {})})
        if extra and path in extra:
            extra[path](kit)
        kit.export()


def side(p, name, width, depth):
    """Draws on one side of a building: x along it, z outwards, with 0 at the wall."""
    turn, x, z = {"front": (0, 0, depth / 2), "back": (180, 0, -depth / 2), "right": (90, width / 2, 0), "left": (-90, -width / 2, 0)}[name]
    return p.moved(x, 0, z, (0, turn, 0))


def length_of(name, width, depth):
    return width if name in ("front", "back") else depth


def spread(length, every, margin=0.7):
    count = max(1, int((length - 2 * margin) / every + 0.35))
    return [(i - (count - 1) / 2) * every for i in range(count)]


def window(p, x, y, wide, high, look="dark", frame=FRAME, sill=True, bars=False):
    """On a side. `look`: lit, dark, jalousie, broken or boarded."""
    tile = {"lit": "window-lit", "dark": "window", "jalousie": "jalousie", "broken": "window-broken", "boarded": "window-broken"}[look]
    p.box(tile, "#ffffff", (wide, high, 0.04), (x, y, 0.012), fit=("front",), skip=("back",), material="power-light" if look == "lit" else "blocks")
    for dy in (-1, 1):
        p.box("wood", frame, (wide + 0.16, 0.08, 0.09), (x, y + dy * (high / 2 + 0.03), 0.03), skip=("back",))
    for dx in (-1, 1):
        p.box("wood", shade(frame, 0.92), (0.08, high, 0.09), (x + dx * (wide / 2 + 0.03), y, 0.03), skip=("back", "caps"))
    if sill:
        p.box("concrete", "#b8b2a2", (wide + 0.26, 0.07, 0.15), (x, y - high / 2 - 0.1, 0.05), skip=("back",))
    if bars:
        for i in range(4):
            p.box("metal", "#2f3234", (0.025, high, 0.02), (x + (i - 1.5) * wide / 4, y, 0.085), skip=("back", "caps"))
        p.box("metal", "#2f3234", (wide, 0.025, 0.02), (x, y, 0.09), skip=("back",))
    if look == "boarded":
        for dy, turn in ((0.2, 9), (-0.16, -7)):
            p.box("planks-old", "#b39a74", (wide + 0.3, 0.17, 0.04), (x, y + dy * high, 0.09), turn=(0, 0, turn), skip=("back",))


def door(p, x, wide=1.0, high=2.1, color="#ffffff", tile="door", frame=FRAME, step=True):
    p.box(tile, color, (wide, high, 0.05), (x, high / 2 + 0.03, 0.02), fit=("front",), skip=("back",))
    p.box("wood", frame, (wide + 0.22, 0.12, 0.1), (x, high + 0.08, 0.03), skip=("back",))
    for dx in (-1, 1):
        p.box("wood", shade(frame, 0.92), (0.11, high, 0.1), (x + dx * (wide / 2 + 0.055), high / 2 + 0.02, 0.03), skip=("back", "caps"))
    if step:
        p.box("concrete", "#a39d8e", (wide + 0.4, 0.08, 0.14), (x, 0.04, 0.07), skip=("back", "bottom"))


def slope(p, tile, color, width, low, high, thick=0.1, **options):
    """A slab of roof as wide as x, from (y, z) of the eaves to (y, z) of the ridge."""
    return p.limb(tile, color, (0, *low), (0, *high), width, thick, **options)


def gable(p, width, depth, y, rise, tile="corrugated-rust", color="#ffffff", end=("plaster", "#d8cfb8"), over=0.45, steps=5, along="x"):
    """A roof with its ridge along x or z, closed at both ends by steps."""
    if along == "z":
        width, depth = depth, width
    with p.moved(turn=(0, 90 if along == "z" else 0, 0)):
        half = depth / 2
        drop = rise * over / half
        for face in (-1, 1):
            slope(p, tile, color if face > 0 else shade(color, 0.92), width + 2 * over, (y - drop, face * (half + over)), (y + rise, 0), 0.09, beyond=(0, 0.02))
            # The board along the eaves.
            p.box("wood", "#5a4a38", (width + 2 * over, 0.14, 0.05), (0, y - drop - 0.05, face * (half + over - 0.05)))
        p.box("metal", shade(color, 0.7), (width + 2 * over + 0.02, 0.1, 0.34), (0, y + rise + 0.05, 0))
        for i in range(steps):
            share = (i + 0.35) / steps
            p.box(end[0], end[1], (width - 0.02, rise / steps, depth * (1 - share) - 0.05), (0, y + rise * (i + 0.5) / steps, 0), skip=("caps", "ends"))


def tiers(p, width, depth, y, rise, tile, color, over=0.6, steps=5, top=0.18, high=1.12):
    """A hipped roof in steps, each a block."""
    for i in range(steps):
        share = 1 - i / steps * (1 - top)
        w, d = (width + 2 * over) * share, (depth + 2 * over) * share
        if width > depth:
            w = width + 2 * over - (depth + 2 * over - d)
        elif depth > width:
            d = depth + 2 * over - (width + 2 * over - w)
        h = rise / steps
        p.box(tile, shade(color, 0.9 + 0.05 * (i % 3)), (w, h * high, d), (0, y + h * (i + 0.5), 0), skip=() if i == 0 else ("bottom",))


def hipped(p, width, depth, y, rise, until, tile, color, over=0.2, steps=8):
    """A hipped roof in steps around the slope that people walk on: `rise` and `until` are those of its shape in roofs.ts."""
    half = min(width, depth) / 2
    inner = until * half + over
    high = rise / (until * half) * inner
    tiers(p, width, depth, y - high * over / inner - high / steps / 2, high, tile, color, over=over, steps=steps, top=1 - inner / (half + over))


def ruin(p, w, h, d, look):
    """What is left where a roof came down: beams over the walls, and rubble on the floor that nobody stumbles over."""
    beam, tile, color = (("bamboo", "thatch", "#b89a5c"), ("wood", "corrugated-rust", "#c9beb4"), ("rust", "concrete", "#a39a8c"))[look]
    wood = ("#8f7440", "#7a5f42", "#8d6a58")[look]
    thick = 0.12 if look != 1 else 0.16
    for share in (-0.38, 0.12, 0.34):
        p.box(beam, wood, (thick, thick, d), (share * w, h - thick / 2, 0), grain="all")
    # Two that broke and lean in the corners, where nobody walks through them.
    p.rod(beam, shade(wood, 0.9), (-w / 2 + 0.3, h * 0.72, -d / 2 + 0.25), (-w / 2 + 0.7, 0.1, -d / 2 + 1.5), thick)
    p.rod(beam, shade(wood, 0.8), (w / 2 - 0.3, h * 0.64, d / 2 - 0.25), (w / 2 - 1.3, 0.1, d / 2 - 0.6), thick)
    for i, (x, z) in enumerate(((-0.3, 0.28), (0.18, -0.3), (0.0, 0.05), (0.32, 0.22), (-0.24, -0.2), (0.06, 0.34), (-0.05, -0.34))):
        turn = i * 53
        size = (1.5 - 0.12 * i, 0.07 if look == 1 else 0.14, 0.9 - 0.05 * i)
        p.box(tile, shade(color, 0.85 + 0.07 * (i % 3)), size, (x * w, 0.13 + 0.02 * (i % 3), z * d), turn=(3 * (i % 2), turn, 2))
        p.box(beam, shade(wood, 0.85), (1.3, 0.09, 0.09), (x * w + 0.2, 0.24, z * d), turn=(0, turn + 60, 0))
        if look == 2:
            p.box("stone", "#a8a294", (0.35, 0.24, 0.3), (x * w - 0.6, 0.12, z * d + 0.4), turn=(0, turn, 0), skip=("bottom",))


def sign(p, tile, wide, high, x, y, z=0.06, board="#4a3f33", posts=False):
    p.box("wood", board, (wide + 0.16, high + 0.14, 0.08), (x, y, z - 0.03))
    p.box(tile, "#ffffff", (wide, high, 0.02), (x, y, z + 0.02), fit=("front",), skip=("back", "sides", "caps"))


__all__ = ["build_kits", "town", "side", "length_of", "spread", "window", "door", "slope", "gable", "tiers", "hipped", "ruin", "sign", "math"]
