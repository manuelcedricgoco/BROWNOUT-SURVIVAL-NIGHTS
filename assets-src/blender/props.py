"""What stands inside the buildings, and the base: `props:furniture` and `props:base`."""

import math

from blocky.kit import Piece, mix, shade
from blocky.town import build_kits

TINS = ("#c23a2a", "#4f9f52", "#e9c63f", "#3f78b8", "#e6dfcc", "#a8793f")


def build(only=None):
    build_kits(KITS, only, extra={"gameplay/base": base_parts})


def goods(p, x, y, z, room, seed):
    """Something that was left on a shelf. `room` is the height above it."""
    kind = seed % 6
    color = TINS[seed * 5 % 6]
    if kind == 0:
        for i in (-1, 0, 1):
            p.box("plain", TINS[(seed + i) % 6], (0.11, 0.17, 0.11), (x + i * 0.13, y + 0.085, z + 0.05 * (i % 2)), skip=("bottom",)).box("metal", "#d5d8d8", (0.12, 0.015, 0.12), (x + i * 0.13, y + 0.175, z + 0.05 * (i % 2)), skip=("bottom",))
    elif kind == 1:
        p.box("cardboard", "#d8b888", (0.38, 0.28, 0.36), (x, y + 0.14, z), turn=(0, seed * 9 % 15, 0), skip=("bottom",)).box("webbing", "#c9b48a", (0.06, 0.285, 0.365), (x, y + 0.142, z), turn=(0, seed * 9 % 15, 0), skip=("bottom",))
    elif kind == 2:
        for i in (-1, 1):
            p.box("plain", ("#5aa3cc", "#6f9a58")[seed // 6 % 2], (0.1, 0.24, 0.1), (x + i * 0.09, y + 0.12, z - 0.04 * i), skip=("bottom",)).box("plain", color, (0.05, 0.06, 0.05), (x + i * 0.09, y + 0.27, z - 0.04 * i), skip=("bottom",))
    elif kind == 3:
        p.box("goods", "#ffffff", (0.42, 0.26, 0.24), (x, y + 0.13, z), fit=("ends",), skip=("bottom",))
    elif kind == 4:
        p.box("cloth-filthy", "#d0c4a0", (0.36, 0.2, 0.32), (x, y + 0.1, z), turn=(0, seed % 20, 0), skip=("bottom",)).box("cloth-filthy", "#c4b690", (0.33, 0.12, 0.3), (x + 0.02, y + 0.25, z), turn=(0, -seed % 14, 0), skip=("bottom",))
    else:
        p.box("plain", color, (0.13, 0.3, 0.24), (x - 0.09, y + 0.15, z), skip=("bottom",)).box("label", "#ffffff", (0.12, 0.16, 0.245), (x - 0.09, y + 0.17, z), fit=("ends",), skip=("caps", "sides")).box("plain", TINS[(seed + 2) % 6], (0.13, 0.13, 0.26), (x + 0.1, y + 0.065, z), skip=("bottom",))


def shelf(p, w, h, d, variant):
    """Mostly plundered. Open at both sides, as it often stands in the middle of a room."""
    metal = "#8d9aa0" if variant else "#a08a68"
    tile = "metal-worn" if variant else "wood"
    posts = max(2, round(w / 1.6) + 1)
    for i in range(posts):
        x = (i / (posts - 1) - 0.5) * (w - 0.06)
        for z in (-1, 1):
            p.box(tile, metal, (0.06, h, 0.06), (x, h / 2, z * (d / 2 - 0.03)), skip=("bottom",))
        p.box(tile, shade(metal, 0.85), (0.03, 0.05, d - 0.1), (x, h - 0.12, 0), skip=("ends",)).box(tile, shade(metal, 0.85), (0.03, 0.05, d - 0.1), (x, h * 0.42, 0), skip=("ends",))
    levels = [0.12 + i * (h - 0.3) / 3 for i in range(4)]
    for level, y in enumerate(levels):
        p.box(tile if variant else "planks", shade(metal, 1.05), (w - 0.02, 0.05, d - 0.02), (0, y, 0), density=20).box("plain", "#e6dfc4", (w - 0.1, 0.045, 0.01), (0, y, d / 2), skip=("back",)).box("plain", "#e6dfc4", (w - 0.1, 0.045, 0.01), (0, y, -d / 2), skip=("front",))
        if level == 3 and variant:
            continue
        spots = int((w - 0.2) / 0.5)
        for spot in range(spots):
            seed = level * 5 + spot * 3 + variant * 7 + int(w * 3)
            if seed % 5 in (0, 3) or (level == 3 and seed % 5 != 1):
                continue
            goods(p, (spot - (spots - 1) / 2) * 0.5, y + 0.025, 0.06 * (seed % 3 - 1), 0.6, seed)


def counter(p, w, h, d, variant):
    paint = ("#7f9f94", "#b08a5e", "#7a93a8")[variant]
    p.box("planks", paint, (w - 0.08, h - 0.08, d - 0.08), (0, (h - 0.08) / 2, 0), skip=("caps",), density=20).box("wood", shade(paint, 0.6), (w - 0.04, 0.12, d - 0.04), (0, 0.06, 0), skip=("bottom",)).box("floor-tiles", "#d8d2c0", (w, 0.08, d), (0, h - 0.04, 0), density=26)
    for i in range(int(w / 0.9) + 1):
        x = -w / 2 + 0.06 + i * (w - 0.12) / int(w / 0.9)
        p.box("wood", shade(paint, 0.75), (0.08, h - 0.1, d - 0.03), (x, (h - 0.08) / 2, 0), skip=("caps",))
    # An old till, a pair of scales, or an empty crate for fish.
    if variant == 0:
        p.box("metal", "#9aa5a0", (0.42, 0.18, 0.36), (w / 2 - 0.55, h + 0.09, 0), skip=("bottom",)).box("rough", "#3a3f42", (0.34, 0.16, 0.12), (w / 2 - 0.55, h + 0.24, -0.1), turn=(-15, 0, 0)).box("goods", "#ffffff", (0.28, 0.03, 0.18), (w / 2 - 0.55, h + 0.19, 0.07), fit=("top",))
        goods(p, -w / 2 + 0.6, h, 0, 1, 1)
    elif variant == 1:
        p.box("metal", "#4f7f68", (0.3, 0.22, 0.24), (-0.4, h + 0.11, 0), skip=("bottom",)).box("gauge", "#ffffff", (0.2, 0.2, 0.01), (-0.4, h + 0.12, 0.125), fit=("front",)).box("metal", "#c9ced0", (0.44, 0.03, 0.34), (-0.4, h + 0.26, 0)).box("metal", "#4f7f68", (0.06, 0.06, 0.06), (-0.4, h + 0.23, 0))
        goods(p, 0.7, h, 0, 1, 7)
    else:
        for s in (-1, 1):
            p.box("planks-old", "#b39a74", (0.7, 0.16, 0.03), (0.3, h + 0.08, s * 0.22), skip=("bottom",)).box("planks-old", "#b39a74", (0.03, 0.16, 0.41), (0.3 + s * 0.335, h + 0.08, 0), skip=("bottom",))
        p.box("rough", "#8d9a94", (0.64, 0.05, 0.41), (0.3, h + 0.03, 0), skip=("bottom", "sides", "ends"))
        for x, z in ((0.14, -0.06), (0.4, 0.08)):
            p.box("metal", "#7f97a3", (0.26, 0.05, 0.08), (x, h + 0.08, z), turn=(0, x * 60, 0)).box("metal", "#7f97a3", (0.05, 0.05, 0.13), (x + 0.15, h + 0.08, z + 0.02), turn=(0, x * 60, 0))
        goods(p, -0.9, h, 0, 1, 14)


def desk(p, w, h, d, _):
    p.box("planks", "#c49a62", (w, 0.06, d), (0, h - 0.03, 0), density=28).box("wood", "#8a6a44", (w + 0.02, 0.03, d + 0.02), (0, h - 0.075, 0))
    if w < 1.3:
        # For two pupils, with a shelf for their books.
        for x in (-1, 1):
            for z in (-1, 1):
                p.box("metal-worn", "#7d8f94", (0.06, h - 0.06, 0.06), (x * (w / 2 - 0.07), (h - 0.06) / 2, z * (d / 2 - 0.08)), skip=("caps",))
            p.box("metal-worn", "#7d8f94", (0.05, 0.05, d - 0.2), (x * (w / 2 - 0.07), 0.12, 0))
        p.box("planks", "#a88050", (w - 0.2, 0.03, d - 0.25), (0, h - 0.22, 0)).box("planks", "#a88050", (w - 0.2, 0.2, 0.03), (0, h - 0.16, -d / 2 + 0.12))
        p.box("cloth", "#3f78b8", (0.26, 0.05, 0.2), (-0.25, h + 0.025, 0.06), turn=(0, 14, 0)).box("cloth", "#c23a2a", (0.24, 0.04, 0.19), (-0.24, h + 0.07, 0.05), turn=(0, -9, 0)).box("plain", "#f2ecd8", (0.21, 0.006, 0.29), (0.25, h + 0.003, -0.05), turn=(0, -12, 0)).box("plain", "#e9c63f", (0.015, 0.012, 0.16), (0.3, h + 0.012, 0.02), turn=(0, 40, 0))
        return
    for x in (-1, 1):
        p.box("planks", "#a88050", (0.42, h - 0.09, d - 0.12), (x * (w / 2 - 0.26), (h - 0.09) / 2, 0), skip=("caps",))
        for i in range(3):
            y = 0.14 + i * (h - 0.16) / 3
            for z in (-1, 1):
                p.box("wood", "#c49a62", (0.36, (h - 0.2) / 3 - 0.03, 0.02), (x * (w / 2 - 0.26), y, z * (d / 2 - 0.055))).box("metal", "#d9b86a", (0.09, 0.02, 0.03), (x * (w / 2 - 0.26), y, z * (d / 2 - 0.045)))
    p.box("planks", "#a88050", (w - 0.8, 0.35, 0.03), (0, h - 0.26, 0))
    # A radio, papers, and a lamp without a bulb.
    p.box("metal", "#5f6741", (0.42, 0.24, 0.24), (-w / 2 + 0.42, h + 0.12, 0), skip=("bottom",)).box("vents", "#a9b39a", (0.18, 0.18, 0.01), (-w / 2 + 0.33, h + 0.12, 0.125), fit=("front",)).box("gauge", "#ffffff", (0.12, 0.12, 0.01), (-w / 2 + 0.52, h + 0.15, 0.125), fit=("front",)).rod("metal", "#c9ced0", (-w / 2 + 0.6, h + 0.2, -0.08), (-w / 2 + 0.72, h + 0.62, -0.08), 0.012)
    p.box("notice", "#ffffff", (0.3, 0.008, 0.4), (0.1, h + 0.004, 0.05), turn=(0, 12, 0), fit=("top",)).box("label", "#ffffff", (0.24, 0.008, 0.32), (0.42, h + 0.008, -0.04), turn=(0, -20, 0), fit=("top",)).box("rough", "#c23a2a", (0.09, 0.11, 0.09), (w / 2 - 0.25, h + 0.055, 0.15), skip=("bottom",))


def bed(p, w, h, d, variant):
    """The pillow is at +x. White for the hospital, green for the camp, and one that nobody should sleep in."""
    frame, sheet, blanket = (("#c9d2d0", "#f0ece0", "#7fb0a4"), ("#6d7650", "#d8d0b4", "#7d875c"), ("#8d979c", "#d8ccb4", "#8d9ab0"))[variant]
    y = h * 0.72
    for x in (-1, 1):
        tall = h + (0.35 if x > 0 else 0.12)
        for z in (-1, 1):
            p.box("metal", frame, (0.05, tall, 0.05), (x * (w / 2 - 0.03), tall / 2, z * (d / 2 - 0.03)), skip=("bottom",))
        p.box("metal", frame, (0.05, 0.05, d), (x * (w / 2 - 0.03), tall - 0.02, 0)).box("metal", frame, (0.03, 0.04, d - 0.1), (x * (w / 2 - 0.03), tall - 0.18, 0))
        for i in range(3):
            p.box("metal", frame, (0.025, tall - h * 0.5, 0.025), (x * (w / 2 - 0.03), h * 0.5 + (tall - h * 0.5) / 2, (i - 1) * d / 4), skip=("caps",))
    p.box("metal", shade(frame, 0.8), (w - 0.06, 0.07, d - 0.04), (0, h * 0.48, 0)).box("cloth", sheet, (w - 0.1, 0.17, d - 0.05), (0, y - 0.03, 0))
    p.box("cloth", shade(sheet, 1.05), (0.36, 0.12, d * 0.7), (w / 2 - 0.29, y + 0.11, 0), turn=(0, 0, 6)).box("cloth", blanket, (w * 0.5, 0.07, d + 0.01), (-w * 0.2, y + 0.06, 0), turn=(0, 0, 0)).box("cloth", shade(blanket, 0.85), (w * 0.5, 0.2, 0.03), (-w * 0.2, y - 0.03, d / 2), skip=("back",)).box("cloth", shade(blanket, 0.85), (w * 0.5, 0.2, 0.03), (-w * 0.2, y - 0.03, -d / 2), skip=("front",)).box("cloth", shade(blanket, 1.15), (0.16, 0.085, d + 0.015), (w * 0.03, y + 0.06, 0))
    if variant == 2:
        p.box("flesh", "#ffffff", (0.5, 0.012, 0.4), (0.25, y + 0.06, 0.05), turn=(0, 20, 0), skip=("bottom",))


def faucet(p, w, h, d, _):
    """A sink on tiles. The tap is at the wall, which is at +z."""
    p.box("floor-tiles", "#dfe6e0", (w - 0.04, h - 0.08, d - 0.04), (0, (h - 0.08) / 2, 0), skip=("caps",), density=40)
    rim, t = "#eef2ee", 0.08
    for s in (-1, 1):
        p.box("concrete", rim, (w + 0.03, 0.12, t), (0, h - 0.06, s * (d / 2 - t / 2 + 0.01))).box("concrete", rim, (t, 0.12, d - 2 * t + 0.02), (s * (w / 2 - t / 2 + 0.01), h - 0.06, 0))
    p.box("metal", "#a9b5b5", (w - 0.1, 0.04, d - 0.1), (0, h - 0.1, 0), skip=("bottom",)).box("plain", "#3a3f42", (0.09, 0.012, 0.09), (0, h - 0.075, 0)).box("rust", "#ffffff", (0.16, 0.01, 0.12), (0.1, h - 0.078, 0.04))
    for x in ((-0.45, 0.45) if w > 1.4 else (0,)):
        p.box("chrome", "#dfe6e8", (0.05, 0.24, 0.05), (x, h + 0.12, d / 2 - 0.06)).box("chrome", "#dfe6e8", (0.05, 0.05, d * 0.4), (x, h + 0.22, d / 2 - 0.05 - d * 0.18)).box("chrome", "#dfe6e8", (0.04, 0.07, 0.04), (x, h + 0.18, d / 2 - 0.06 - d * 0.34))
        for s, color in ((-1, "#c23a2a"), (1, "#3f78b8")):
            p.box("chrome", "#dfe6e8", (0.1, 0.03, 0.03), (x + s * 0.07, h + 0.09, d / 2 - 0.06)).box("plain", color, (0.03, 0.05, 0.05), (x + s * 0.13, h + 0.09, d / 2 - 0.06))
    p.box("metal", "#8d979c", (0.05, h * 0.5, 0.05), (w / 2 - 0.12, h * 0.25, -d / 2 + 0.0))


def fountain(p, w, h, d, _):
    """Eight sides out of two crossed squares, with water and coins in it."""
    stone = "#c4bca8"
    p.round("stone", stone, w, 0.55, (0, 0.275, 0), steps=2, density=26).round("concrete", shade(stone, 1.1), w + 0.06, 0.1, (0, 0.52, 0), steps=2)
    p.round("ripples", "#7fb0bc", w - 0.45, 0.02, (0, 0.575, 0), steps=2, density=20)
    p.box("stone", stone, (0.4, h, 0.4), (0, h / 2, 0), skip=("bottom",)).box("concrete", shade(stone, 1.1), (0.52, 0.1, 0.52), (0, 0.66, 0)).round("stone", stone, 1.1, 0.16, (0, h - 0.06, 0)).round("ripples", "#8fc0cc", 0.9, 0.02, (0, h + 0.03, 0), density=20)
    p.box("stone", shade(stone, 0.9), (0.2, 0.3, 0.2), (0, h + 0.15, 0), skip=("bottom",)).box("leaves", "#6f8a50", (0.3, 0.05, 0.25), (0.7, 0.6, 0.35), turn=(0, 30, 0))
    for turn in (45, 135, 225, 315):
        with p.moved(turn=(0, turn, 0)):
            p.box("plain", "#bfe0ea", (0.05, 0.34, 0.03), (0, 0.74, 0.5), skip=("caps",))
    for x, z in ((0.6, -0.3), (-0.5, 0.5), (-0.7, -0.2)):
        p.box("metal", "#d9b86a", (0.05, 0.01, 0.05), (x, 0.59, z))


def pump(p, w, h, d, _):
    """The hand pump that every barangay has."""
    p.box("concrete", "#b3ada0", (w, 0.14, d), (0, 0.07, 0), skip=("bottom",))
    p.round("metal-worn", "#4f8a74", 0.2, h - 0.35, (0, (h - 0.35) / 2 + 0.1, 0)).round("metal", "#3f7060", 0.3, 0.1, (0, 0.2, 0)).round("metal-worn", "#4f8a74", 0.28, 0.34, (0, h - 0.3, 0)).round("metal", "#3f7060", 0.33, 0.07, (0, h - 0.12, 0))
    p.box("metal", "#3f7060", (0.26, 0.09, 0.1), (0.2, h * 0.62, 0)).box("metal", "#3f7060", (0.1, 0.16, 0.1), (0.29, h * 0.57, 0)).box("rust", "#ffffff", (0.105, 0.03, 0.105), (0.29, h * 0.51, 0))
    p.box("metal", "#8d979c", (0.04, 0.22, 0.04), (0, h, 0)).rod("metal", "#8d979c", (0.05, h + 0.08, 0), (-0.34, h - 0.05, 0), 0.05).rod("metal", "#8d979c", (-0.33, h - 0.03, 0), (-0.4, h - 0.45, 0), 0.05).box("rough", "#c23a2a", (0.06, 0.14, 0.06), (-0.4, h - 0.45, 0), turn=(0, 0, -10))
    p.box("plain", "#3f78b8", (0.22, 0.2, 0.22), (0.27, 0.24, 0), skip=("bottom",)).box("plain", "#5f98d0", (0.25, 0.03, 0.25), (0.27, 0.33, 0)).box("plain", "#7fb0c8", (0.19, 0.01, 0.19), (0.27, 0.35, 0))


def crate(p, w, h, d, _):
    p.box("crate", "#e0c090", (w - 0.06, h - 0.04, d - 0.06), (0, h / 2, 0), fit=("sides", "ends", "top"), skip=("bottom",))
    for y in (0.06, h - 0.06):
        p.box("wood", "#b08a58", (w, 0.12, d), (0, y, 0), skip=("caps",) if y < 0.1 else ())
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("wood", "#a07a4a", (0.12, h - 0.2, 0.12), (x * (w / 2 - 0.05), h / 2, z * (d / 2 - 0.05)), skip=("caps",))
    p.box("planks", "#c9a068", (w - 0.2, 0.02, d - 0.2), (0, h + 0.005, 0), skip=("bottom",))


# The base.


def generator(p, w, h, d, _):
    """What the night is about. Its front with the dials faces the square."""
    body, frame = "#d8782e", "#3a3d40"
    p.box("rough", frame, (w, 0.16, d), (0, 0.1, 0)).box("metal-plate", body, (w * 0.56, h * 0.62, d - 0.16), (w * 0.2, h * 0.31 + 0.2, 0), density=26)
    for x in (-1, 1):
        for z in (-1, 1):
            p.round("tyre", "#4a4a4a", 0.34, 0.14, (x * (w / 2 - 0.32), 0.17, z * (d / 2 - 0.06)), axis="z")
            p.box("metal", frame, (0.07, h - 0.1, 0.07), (x * (w / 2 - 0.04), h / 2 + 0.05, z * (d / 2 - 0.05)))
        p.box("metal", frame, (0.07, 0.07, d), (x * (w / 2 - 0.04), h - 0.02, 0))
    for z in (-1, 1):
        p.box("metal", frame, (w, 0.07, 0.07), (0, h - 0.02, z * (d / 2 - 0.05))).box("hazard", "#ffffff", (w - 0.1, 0.11, 0.03), (0, 0.1, z * d / 2))
    # Engine, with its fan and cooling fins.
    p.box("metal", "#5d6468", (w * 0.34, h * 0.42, d * 0.62), (-w * 0.27, 0.52, 0))
    for i in range(6):
        p.box("metal", "#8d979c", (w * 0.36, 0.025, d * 0.68), (-w * 0.27, 0.42 + i * 0.07, 0))
    p.round("metal", "#3a3f42", 0.56, 0.06, (-w * 0.45, 0.55, 0), axis="x", steps=3).box("vents", "#c9ced0", (0.02, 0.42, 0.42), (-w * 0.467, 0.55, 0), fit=("left",))
    # The tank on top, with its cap, and the exhaust.
    p.box("metal", shade(body, 1.05), (w * 0.62, 0.26, d * 0.72), (w * 0.12, h - 0.18, 0)).box("metal", shade(body, 0.8), (w * 0.63, 0.04, d * 0.73), (w * 0.12, h - 0.18, 0)).round("rough", "#2a2825", 0.2, 0.1, (w * 0.3, h - 0.02, 0)).box("gauge", "#ffffff", (0.16, 0.02, 0.16), (w * 0.05, h - 0.045, 0.2), fit=("top",))
    p.round("metal-worn", "#6d6660", 0.17, 0.8, (-w * 0.32, h - 0.1, -d * 0.22)).box("rust", "#ffffff", (0.22, 0.05, 0.22), (-w * 0.32, h + 0.31, -d * 0.22), turn=(0, 0, 18))
    for s, turn in ((1, 0), (-1, 180)):
        with p.moved(w * 0.2, 0, 0, (0, turn, 0)):
            z = d / 2 - 0.07
            p.box("rough", "#2f3336", (0.84, 0.5, 0.03), (0.12, 0.88, z)).box("gauge", "#ffffff", (0.19, 0.19, 0.02), (-0.14, 0.97, z + 0.02), fit=("front",)).box("gauge", "#ffffff", (0.19, 0.19, 0.02), (0.1, 0.97, z + 0.02), fit=("front",))
            for i, color in enumerate(("#4fae5a", "#e0a83a", "#c23a2a")):
                p.box("plain", color, (0.05, 0.05, 0.03), (0.29 + i * 0.09, 0.97, z + 0.02))
            for i in range(3):
                p.box("plain", "#101112", (0.12, 0.12, 0.02), (-0.14 + i * 0.2, 0.75, z + 0.015)).box("plain", "#e6e0d0", (0.07, 0.02, 0.025), (-0.14 + i * 0.2, 0.75, z + 0.015))
            p.box("vents", "#4a3a2e", (0.9, 0.3, 0.02), (0.05, 0.4, z), fit=("front",)).box("label", "#f2dca0", (0.2, 0.13, 0.02), (-0.42, 0.95, z), fit=("front",))
    p.rod("rough", "#1f1f1f", (w * 0.2, 0.5, d * 0.4), (w * 0.44, 0.16, d * 0.42), 0.05)


def stash(p, w, h, d, _):
    """An army chest for everybody's things."""
    p.box("metal-plate", "#8a9a68", (w, h * 0.72, d), (0, h * 0.36, 0), density=26, skip=("bottom",)).box("metal", "#97a874", (w + 0.05, h * 0.24, d + 0.05), (0, h * 0.86, 0)).box("rough", "#3f4a2c", (w + 0.02, 0.03, d + 0.02), (0, h * 0.73, 0))
    for x in (-0.55, 0.55):
        p.box("metal", "#4a5236", (0.1, h + 0.01, d + 0.08), (x, h / 2, 0), skip=("bottom",))
        for z in (-1, 1):
            p.box("metal", "#c9b98a", (0.13, 0.15, 0.03), (x, h * 0.72, z * (d / 2 + 0.05)))
    for z, turn in ((1, 0), (-1, 180)):
        with p.moved(turn=(0, turn, 0)):
            p.box("metal", "#c9b98a", (0.16, 0.2, 0.04), (0, h * 0.7, d / 2 + 0.03)).box("cross", "#ffffff", (0.24, 0.24, 0.01), (0.28, h * 0.4, d / 2 + 0.005), fit=("front",)).box("label", "#e6dfb8", (0.34, 0.2, 0.01), (-0.25, h * 0.4, d / 2 + 0.005), fit=("front",))
    for x in (-1, 1):
        p.box("rough", "#2f3622", (0.03, 0.04, 0.36), (x * (w / 2 + 0.04), h * 0.55, 0)).box("rough", "#2f3622", (0.05, 0.09, 0.04), (x * (w / 2 + 0.02), h * 0.55, 0.17)).box("rough", "#2f3622", (0.05, 0.09, 0.04), (x * (w / 2 + 0.02), h * 0.55, -0.17))


def crafting_table(p, w, h, d, _):
    """The tools lie on it so that they can be read from the side where one stands."""
    p.box("planks", "#c49a62", (w, 0.09, d), (0, h - 0.045, 0), density=26).box("planks-old", "#a88a62", (w - 0.12, 0.05, d - 0.14), (0, 0.24, 0), density=26)
    for x in (-1, 1):
        for z in (-1, 1):
            p.box("wood", "#8a6a44", (0.12, h - 0.09, 0.12), (x * (w / 2 - 0.07), (h - 0.09) / 2, z * (d / 2 - 0.07)), skip=("caps",))
        p.rod("wood", "#8a6a44", (x * (w / 2 - 0.07), 0.3, -d / 2 + 0.1), (x * (w / 2 - 0.07), h - 0.12, d / 2 - 0.1), 0.05)
    # Vice, saw, hammer, a plan, tin of nails, and boxes below.
    p.box("metal", "#5f7f94", (0.2, 0.1, 0.24), (-0.78, h + 0.05, -0.2)).box("metal", "#5f7f94", (0.22, 0.14, 0.07), (-0.78, h + 0.13, -0.28)).box("metal", "#5f7f94", (0.22, 0.14, 0.07), (-0.78, h + 0.13, -0.08)).rod("metal", "#c9ced0", (-0.78, h + 0.1, -0.05), (-0.78, h + 0.1, 0.12), 0.03).rod("metal", "#c9ced0", (-0.86, h + 0.1, 0.1), (-0.7, h + 0.1, 0.1), 0.02)
    p.box("metal-worn", "#c9d0d2", (0.5, 0.012, 0.13), (-0.2, h + 0.008, -0.2), turn=(0, 8, 0)).box("wood", "#b0502f", (0.16, 0.03, 0.14), (0.12, h + 0.017, -0.24), turn=(0, 8, 0))
    p.box("wood", "#c9a878", (0.3, 0.032, 0.035), (0.35, h + 0.017, 0.2), turn=(0, 25, 0)).box("metal", "#6d767b", (0.06, 0.055, 0.15), (0.5, h + 0.028, 0.13), turn=(0, 25, 0))
    p.box("notice", "#dfeaf2", (0.42, 0.006, 0.32), (-0.2, h + 0.004, 0.16), turn=(0, -8, 0), fit=("top",)).round("metal", "#a9b3b3", 0.13, 0.14, (0.78, h + 0.07, -0.16))
    for i in range(3):
        p.box("metal", "#d5d8d8", (0.012, 0.1, 0.012), (0.75 + i * 0.03, h + 0.17, -0.16), turn=(i * 8 - 8, 0, i * 9 - 9))
    p.box("cardboard", "#d8b888", (0.44, 0.3, 0.42), (-0.5, 0.41, 0), turn=(0, 7, 0)).box("metal", "#c23a2a", (0.42, 0.2, 0.24), (0.35, 0.36, 0.05)).box("metal", "#3a3f42", (0.18, 0.03, 0.04), (0.35, 0.5, 0.05)).box("wood", "#b98a56", (0.8, 0.05, 0.1), (0.1, 0.29, -0.28))


def base_parts(kit):
    """Planks and a plate for the openings of the safehouse, and the lamp of the generator."""
    long = 2.8
    for index in range(3):
        plank = Piece(f"plank-{index}", density=30)
        color = ("#c49a66", "#b08a58", "#d0a874")[index]
        plank.box("planks-old", color, (long, 0.34, 0.085), density=24).box("rings", "#d8b888", (0.012, 0.32, 0.08), (long / 2, 0, 0)).box("rings", "#d8b888", (0.012, 0.32, 0.08), (-long / 2, 0, 0))
        for x in (-1, 1):
            for y in (-0.08, 0.08):
                plank.box("metal", "#b9c1c5", (0.035, 0.035, 0.11), (x * (long / 2 - 0.13), y, 0))
        kit.add(plank)
    plate = Piece("plate", density=26)
    plate.box("metal-plate", "#a9b5ba", (long - 0.2, 1.3, 0.04)).box("hazard", "#ffffff", (long - 0.5, 0.16, 0.05), (0, -0.42, 0)).box("rust", "#ffffff", (0.5, 0.2, 0.046), (0.6, 0.3, 0))
    for x in (-1, -0.33, 0.33, 1):
        for y in (-0.55, 0.55):
            plate.box("metal", "#dfe5e8", (0.08, 0.08, 0.075), (x * (long / 2 - 0.2), y, 0))
    kit.add(plate)
    lamp = Piece("statusLamp", density=40)
    lamp.box("lamp", "#ffffff", (0.18, 0.18, 0.18), material="glow-status")
    kit.add(lamp, ao=0)


KITS = {
    "props/furniture": {"shelf": shelf, "counter": counter, "desk": desk, "bed": bed, "faucet": faucet, "fountain": fountain, "pump": pump, "crate": crate},
    "gameplay/base": {"generator": generator, "stash": stash, "craftingTable": crafting_table},
}
