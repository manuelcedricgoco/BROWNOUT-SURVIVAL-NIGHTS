"""The one picture that everything in the game is made of: tiles of 32 by 32 pixels, painted by hand with numbers.

Most tiles are nearly white, because the colour of each block tints them. So a wall can have any paint, and tiles that
run into each other far away do no harm.
"""

import os

import bpy
import numpy as np

TILE = 32
ACROSS = 16
SIZE = TILE * ACROSS

PAINT = {}
#: name: (column, row, columns, rows)
PLACES = {}
_next = [0, 0]


def tile(name, wide=1, tall=1):
    """Registers a function that paints this tile. Wide ones start in a new row when the current one is full."""

    def register(paint):
        column, row = _next
        if column + wide > ACROSS:
            column, row = 0, row + 1
        PLACES[name] = (column, row, wide, tall)
        _next[:] = [column + wide, row]
        PAINT[name] = paint
        return paint

    return register


def new_row():
    if _next[0]:
        _next[:] = [0, _next[1] + 1]


def region(name):
    """Left, top, right and bottom, from 0 to 1 and counted from the upper left."""
    column, row, wide, tall = PLACES[name]
    return column / ACROSS, row / ACROSS, (column + wide) / ACROSS, (row + tall) / ACROSS


def hexed(color):
    return np.array([int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)


class Canvas:
    """Rows count from the top. Everything lands on whole pixels."""

    def __init__(self, seed, wide=1, tall=1, color="#ffffff"):
        self.w, self.h = wide * TILE, tall * TILE
        self.random = np.random.default_rng(seed)
        self.p = np.ones((self.h, self.w, 3), dtype=np.float32) * hexed(color)

    def rect(self, x, y, w, h, color):
        x0, y0 = max(0, x), max(0, y)
        self.p[y0 : max(y0, y + h), x0 : max(x0, x + w)] = hexed(color)
        return self

    def dim(self, x, y, w, h, factor):
        x0, y0 = max(0, x), max(0, y)
        self.p[y0 : max(y0, y + h), x0 : max(x0, x + w)] *= factor
        return self

    def grain(self, amount, size=1):
        """Every pixel, or patch of pixels, a little lighter or darker."""
        rows, columns = -(-self.h // size), -(-self.w // size)
        noise = self.random.uniform(-amount, amount, (rows, columns)).astype(np.float32)
        self.p *= 1 + np.kron(noise, np.ones((size, size), dtype=np.float32))[: self.h, : self.w, None]
        return self

    def specks(self, count, color, w=1, h=1, share=1.0):
        for _ in range(count):
            x, y = self.random.integers(self.w), self.random.integers(self.h)
            spot = self.p[y : y + self.random.integers(1, h + 1), x : x + self.random.integers(1, w + 1)]
            spot += (hexed(color) - spot) * share
        return self

    def blotch(self, count, color, size=4, share=0.6, ragged=0.75):
        """Stains with ragged edges that run on over the edge of the tile."""
        for _ in range(count):
            cx, cy, r = self.random.integers(self.w), self.random.integers(self.h), self.random.uniform(size * 0.6, size * 1.3)
            for dy in range(-int(r) - 1, int(r) + 2):
                for dx in range(-int(r) - 1, int(r) + 2):
                    if dx * dx + dy * dy <= r * r * self.random.uniform(ragged, 1.15):
                        x, y = (cx + dx) % self.w, (cy + dy) % self.h
                        self.p[y, x] += (hexed(color) - self.p[y, x]) * share * self.random.uniform(0.75, 1)
        return self

    def runs(self, count, color, length=14, share=0.4):
        """Drops that ran down."""
        for _ in range(count):
            x, y, n = self.random.integers(self.w), self.random.integers(self.h), self.random.integers(length // 3, length)
            for step in range(n):
                spot = self.p[(y + step) % self.h, x]
                spot += (hexed(color) - spot) * share * (1 - 0.6 * step / n)
        return self

    def text(self, words, x, y, color, scale=1):
        for letter in words:
            for row, line in enumerate(FONT.get(letter, FONT[" "])):
                for column, dot in enumerate(line):
                    if dot == "#":
                        self.rect(x + column * scale, y + row * scale, scale, scale, color)
            x += (len(FONT.get(letter, FONT[" "])[0]) + 1) * scale
        return self


def _font():
    rows = {
        "Q": " ## |#  #|#  #|# ##| ###",
        "A": " ## |#  #|####|#  #|#  #", "B": "### |#  #|### |#  #|### ", "C": " ###|#   |#   |#   | ###",
        "D": "### |#  #|#  #|#  #|### ", "E": "####|#   |### |#   |####", "F": "####|#   |### |#   |#   ",
        "G": " ###|#   |# ##|#  #| ###", "H": "#  #|#  #|####|#  #|#  #", "I": "#|#|#|#|#", "J": "  ##|   #|   #|#  #| ## ",
        "K": "#  #|# # |##  |# # |#  #", "L": "#   |#   |#   |#   |####", "M": "#   #|## ##|# # #|#   #|#   #",
        "N": "#  #|## #|# ##|#  #|#  #", "O": " ## |#  #|#  #|#  #| ## ", "P": "### |#  #|### |#   |#   ",
        "R": "### |#  #|### |# # |#  #", "S": " ###|#   | ## |   #|### ", "T": "###| # | # | # | # ",
        "U": "#  #|#  #|#  #|#  #| ## ", "V": "# #|# #|# #|# #| # ", "W": "#   #|#   #|# # #|## ##|#   #", "X": "# #|# #| # |# #|# #",
        "Y": "# #|# #| # | # | # ", "Z": "####|  # | #  |#   |####", "-": "   |   |###|   |   ", " ": "  |  |  |  |  ", ".": " | | | |#", "!": "#|#|#| |#",
        "0": " ## |#  #|#  #|#  #| ## ", "1": " # |## | # | # |###", "2": "### |   #| ## |#   |####", "3": "### |   #| ## |   #|### ", "4": "#  #|#  #|####|   #|   #",
        "5": "####|#   |### |   #|### ", "7": "####|   #|  # | #  | #  ", "8": " ## |#  #| ## |#  #| ## ", "9": " ## |#  #| ###|   #|### ", "6": " ## |#   |### |#  #| ## ",
    }
    return {letter: lines.split("|") for letter, lines in rows.items()}


FONT = _font()


# --- Nearly white tiles, tinted by the colour of their block ---------------------------------------------------------


@tile("plain")
def _(c):
    pass


@tile("rough")
def _(c):
    c.grain(0.05).grain(0.05, 2)


@tile("plaster")
def _(c):
    c.rect(0, 0, 32, 32, "#f1efe9").grain(0.035).grain(0.03, 4).runs(5, "#b9b2a2", 18, 0.3).specks(8, "#c9c3b4", 2, 1, 0.6)


@tile("plaster-worn")
def _(c):
    c.rect(0, 0, 32, 32, "#ebe8e0").grain(0.05).grain(0.03, 4).runs(8, "#9c9484", 22, 0.4)
    # Where it fell off, the hollow blocks show.
    for x, y, w, h in ((4, 17, 11, 7), (6, 15, 6, 10), (21, 3, 7, 5)):
        c.rect(x, y, w, h, "#a8a196")
    for x, y, w in ((4, 20, 11), (21, 5, 7)):
        c.rect(x, y, w, 1, "#7d766b")
    c.rect(9, 17, 1, 3, "#7d766b").rect(12, 21, 1, 3, "#7d766b").specks(12, "#8f887b", 1, 1)


@tile("plaster-foot")
def _(c):
    c.rect(0, 0, 32, 32, "#e6e2d8").grain(0.05).grain(0.04, 4)
    for x in range(32):
        high = 7 + int(c.random.integers(0, 7))
        c.dim(x, 32 - high, 1, high, 0.8).dim(x, 32 - high // 2, 1, high // 2, 0.82)


@tile("concrete")
def _(c):
    c.rect(0, 0, 32, 32, "#e2e0da").grain(0.05).grain(0.05, 2).specks(14, "#b3b0a7", 2, 1).specks(10, "#ffffff", 1, 1)
    for x, y in ((3, 12), (4, 13), (5, 13), (6, 14), (7, 15), (8, 15), (9, 16), (22, 25), (23, 26), (24, 26), (25, 27)):
        c.rect(x, y, 1, 1, "#8c887e")


@tile("blocks-wall")
def _(c):
    c.rect(0, 0, 32, 32, "#dedad0").grain(0.05).grain(0.04, 3)
    for row in range(4):
        c.dim(0, row * 8 + 7, 32, 1, 0.68)
        c.dim(0, row * 8, 32, 1, 1.06)
        for x in (15, 31) if row % 2 else (7, 23):
            c.dim(x, row * 8, 1, 7, 0.72)


@tile("bricks")
def _(c):
    c.rect(0, 0, 32, 32, "#e4d9d0").grain(0.07)
    for row in range(8):
        c.dim(0, row * 4 + 3, 32, 1, 0.66)
        for x in range((row % 2) * 4 + 3, 32, 8):
            c.dim(x, row * 4, 1, 3, 0.7)
            c.dim(x - 6, row * 4, 6, 3, 1 + 0.06 * float(c.random.uniform(-1, 1)))


@tile("floor-tiles")
def _(c):
    c.rect(0, 0, 32, 32, "#eeece6").grain(0.03)
    for y in range(4):
        for x in range(4):
            if (x + y) % 2:
                c.dim(x * 8, y * 8, 8, 8, 0.8)
            c.dim(x * 8, y * 8 + 7, 8, 1, 0.78).dim(x * 8 + 7, y * 8, 1, 8, 0.78)
    c.blotch(2, "#9a9488", 4, 0.35)


@tile("planks")
def _(c):
    c.rect(0, 0, 32, 32, "#e9dfcd")
    for row in range(4):
        c.dim(0, row * 8, 32, 8, 1 + 0.07 * float(c.random.uniform(-1, 1)))
        for _ in range(7):
            x, w = int(c.random.integers(0, 28)), int(c.random.integers(4, 14))
            c.dim(x, row * 8 + int(c.random.integers(1, 7)), w, 1, 0.87)
        c.dim(0, row * 8 + 7, 32, 1, 0.55).dim(0, row * 8, 32, 1, 1.07)
        seam = (5, 21, 12, 28)[row]
        c.dim(seam, row * 8, 1, 7, 0.6)
        c.rect(seam - 2, row * 8 + 2, 1, 1, "#6f675a").rect(seam + 2, row * 8 + 5, 1, 1, "#6f675a")
    c.grain(0.03)


@tile("planks-old")
def _(c):
    PAINT["planks"](c)
    c.blotch(5, "#8d8373", 4, 0.4).runs(5, "#6e6557", 12, 0.35)
    c.rect(24, 9, 5, 2, "#4d463b").rect(3, 26, 3, 3, "#4d463b")


@tile("wood")
def _(c):
    c.rect(0, 0, 32, 32, "#e8dcc8")
    for y in range(32):
        c.dim(0, y, 32, 1, 1 + 0.06 * float(c.random.uniform(-1, 1)))
    for _ in range(18):
        c.dim(int(c.random.integers(0, 28)), int(c.random.integers(0, 32)), int(c.random.integers(4, 16)), 1, 0.86)
    c.dim(12, 13, 5, 1, 0.7).dim(11, 14, 7, 2, 0.75).dim(12, 16, 5, 1, 0.7).rect(13, 14, 3, 2, "#8a7a63")


@tile("bark")
def _(c):
    c.rect(0, 0, 32, 32, "#ddd2c1").grain(0.06)
    for x in range(32):
        c.dim(x, 0, 1, 32, 1 + 0.14 * float(c.random.uniform(-1, 1)))
    for _ in range(26):
        c.dim(int(c.random.integers(0, 32)), int(c.random.integers(0, 28)), 1, int(c.random.integers(4, 12)), 0.68)
    c.blotch(2, "#aab08e", 3, 0.4)


@tile("palm-bark")
def _(c):
    c.rect(0, 0, 32, 32, "#dcd2c0").grain(0.06)
    for row in range(8):
        c.dim(0, row * 4 + 3, 32, 1, 0.62).dim(0, row * 4, 32, 1, 1.08)
    c.specks(24, "#a69a84", 1, 2)


@tile("rings")
def _(c):
    c.rect(0, 0, 32, 32, "#eadfc9")
    for step in range(8):
        c.rect(step * 2, step * 2, 32 - step * 4, 32 - step * 4, "#cdbd9f" if step % 2 else "#eee3cd")
    c.grain(0.05)


@tile("corrugated")
def _(c):
    c.rect(0, 0, 32, 32, "#eceeed")
    for x in range(0, 32, 4):
        c.dim(x, 0, 1, 32, 1.06).dim(x + 2, 0, 1, 32, 0.8).dim(x + 3, 0, 1, 32, 0.7)
    c.grain(0.03).dim(0, 31, 32, 1, 0.6).dim(0, 0, 32, 1, 1.08)
    for x in range(1, 32, 8):
        c.rect(x, 3, 1, 1, "#7a7a78")


@tile("corrugated-rust")
def _(c):
    PAINT["corrugated"](c)
    c.blotch(5, "#a8673c", 4, 0.62).blotch(3, "#7a4628", 3, 0.6).runs(12, "#93552f", 20, 0.55)


@tile("metal")
def _(c):
    c.rect(0, 0, 32, 32, "#e9ebec")
    for y in range(32):
        c.dim(0, y, 32, 1, 1 + 0.035 * float(c.random.uniform(-1, 1)))
    c.specks(10, "#ffffff", 5, 1, 0.5).specks(8, "#b7babb", 4, 1, 0.6)


@tile("metal-plate")
def _(c):
    PAINT["metal"](c)
    c.dim(0, 0, 32, 1, 1.08).dim(0, 31, 32, 1, 0.66).dim(0, 0, 1, 32, 1.05).dim(31, 0, 1, 32, 0.7)
    for x in (3, 27):
        for y in (3, 27):
            c.rect(x, y, 2, 2, "#8d9092").rect(x, y, 1, 1, "#ffffff")


@tile("metal-worn")
def _(c):
    PAINT["metal"](c)
    c.blotch(4, "#a58468", 3, 0.5).specks(16, "#84644c", 2, 1, 0.7).runs(5, "#96694a", 12, 0.4)


@tile("rust")
def _(c):
    c.rect(0, 0, 32, 32, "#c98a5e").grain(0.09).grain(0.08, 3).blotch(6, "#8a5233", 4, 0.55).blotch(3, "#dba77c", 3, 0.5)


@tile("thatch")
def _(c):
    c.rect(0, 0, 32, 32, "#eadfbf")
    for row in range(4):
        for x in range(32):
            c.dim(x, row * 8, 1, 8, 1 + 0.16 * float(c.random.uniform(-1, 1)))
            low = int(c.random.integers(0, 3))
            c.dim(x, row * 8 + 7 - low, 1, low + 1, 0.68)
        c.dim(0, row * 8, 32, 1, 0.8)


@tile("bamboo")
def _(c):
    c.rect(0, 0, 32, 32, "#ede2b8")
    for x in range(0, 32, 4):
        c.dim(x, 0, 1, 32, 1.05).dim(x + 2, 0, 1, 32, 0.9).dim(x + 3, 0, 1, 32, 0.6)
        knot = int(c.random.integers(2, 28))
        c.dim(x, knot, 3, 1, 0.68).dim(x, knot + 1, 3, 1, 1.12)
    c.grain(0.04)


@tile("sawali")
def _(c):
    c.rect(0, 0, 32, 32, "#eadcb2").grain(0.05)
    for y in range(8):
        for x in range(8):
            if (x + y) % 2:
                c.dim(x * 4, y * 4, 4, 4, 0.84).dim(x * 4, y * 4 + 3, 4, 1, 0.8)
            else:
                c.dim(x * 4 + 3, y * 4, 1, 4, 0.8)


@tile("leaves")
def _(c):
    c.rect(0, 0, 32, 32, "#c4cfae").grain(0.12).grain(0.1, 2)
    for _ in range(46):
        x, y = int(c.random.integers(0, 30)), int(c.random.integers(0, 30))
        c.dim(x, y, 3, 2, 1.18).dim(x + 1, y + 2, 2, 1, 0.62)
    c.specks(26, "#5d6a47", 2, 2, 0.7)


@tile("frond")
def _(c):
    c.rect(0, 0, 32, 32, "#c9d2ac").grain(0.06)
    for x in range(0, 32, 4):
        c.dim(x, 0, 1, 32, 0.62).dim(x + 1, 0, 1, 32, 1.1)
    c.dim(0, 15, 32, 2, 1.25).specks(10, "#a59a63", 1, 3, 0.7)


@tile("blades")
def _(c):
    c.rect(0, 0, 32, 32, "#cbd3ab")
    for x in range(32):
        c.dim(x, 0, 1, 32, 1 + 0.15 * float(c.random.uniform(-1, 1)))
    for y in range(32):
        c.dim(0, y, 32, 1, 1.12 - 0.42 * y / 32)


@tile("cloth")
def _(c):
    c.rect(0, 0, 32, 32, "#ececea").grain(0.035)
    for y in range(0, 32, 2):
        c.dim(0, y, 32, 1, 0.965)
    c.dim(6, 4, 1, 14, 0.88).dim(19, 12, 1, 16, 0.88).dim(26, 2, 1, 9, 0.9).dim(12, 20, 1, 9, 0.9)


@tile("cloth-filthy")
def _(c):
    PAINT["cloth"](c)
    c.blotch(4, "#8a7f6b", 4, 0.45).blotch(2, "#7a2f27", 3, 0.75).runs(6, "#6d2a22", 10, 0.6).rect(22, 24, 4, 2, "#5a5349").rect(7, 9, 2, 3, "#5a5349")


@tile("denim")
def _(c):
    c.rect(0, 0, 32, 32, "#e6e8ee").grain(0.06)
    for y in range(32):
        for x in range(y % 3, 32, 3):
            c.dim(x, y, 1, 1, 0.9)
    c.dim(0, 30, 32, 1, 0.75).dim(2, 0, 1, 32, 0.82).dim(3, 0, 1, 32, 1.1)


@tile("camo")
def _(c):
    c.rect(0, 0, 32, 32, "#e6e6d6").blotch(6, "#a3a487", 4, 0.9, 0.95).blotch(5, "#75755d", 3, 0.9, 0.95).grain(0.04)


@tile("leather")
def _(c):
    c.rect(0, 0, 32, 32, "#e5e0da").grain(0.06).grain(0.05, 2).specks(14, "#ffffff", 3, 1, 0.35).specks(12, "#aaa39a", 2, 1, 0.5)


@tile("webbing")
def _(c):
    c.rect(0, 0, 32, 32, "#e2e2da").grain(0.04)
    for y in range(0, 32, 4):
        c.dim(0, y + 3, 32, 1, 0.65)
        for x in range((y // 4 % 2) * 3, 32, 6):
            c.dim(x, y, 1, 3, 0.75)


@tile("tyre")
def _(c):
    c.rect(0, 0, 32, 32, "#e0e0e0").grain(0.05)
    for y in range(0, 32, 4):
        c.dim(0, y, 32, 1, 0.55).dim(0, y + 1, 32, 1, 1.15)
    c.dim(15, 0, 2, 32, 0.6)


@tile("skin")
def _(c):
    c.rect(0, 0, 32, 32, "#f3eeea").grain(0.025).grain(0.02, 3)


@tile("skin-dead")
def _(c):
    c.rect(0, 0, 32, 32, "#e6e6e0").grain(0.05).grain(0.05, 3).blotch(4, "#a39f96", 3, 0.45).blotch(1, "#8a4a42", 2, 0.6)
    for x, y in ((5, 3), (6, 4), (6, 5), (7, 6), (7, 7), (8, 8), (7, 9), (9, 9), (22, 17), (21, 18), (21, 19), (20, 20), (22, 20), (20, 21), (19, 22)):
        c.rect(x, y, 1, 1, "#8b8894")


@tile("hair")
def _(c):
    c.rect(0, 0, 32, 32, "#e3dfdb")
    for x in range(32):
        c.dim(x, 0, 1, 32, 1 + 0.2 * float(c.random.uniform(-1, 1)))
    c.grain(0.05).specks(20, "#ffffff", 1, 5, 0.25)


@tile("fur")
def _(c):
    c.rect(0, 0, 32, 32, "#dedad4").grain(0.09).specks(60, "#a7a199", 1, 3, 0.5).specks(40, "#ffffff", 1, 2, 0.35).blotch(2, "#8d7a72", 3, 0.45)


@tile("roots")
def _(c):
    c.rect(0, 0, 32, 32, "#d6cbb9").grain(0.07)
    for start in range(0, 32, 5):
        x = start
        for y in range(32):
            c.dim(x % 32, y, 1, 1, 0.55).dim((x + 1) % 32, y, 2, 1, 1.12)
            if c.random.random() < 0.3:
                x += int(c.random.integers(-1, 2))


@tile("gills")
def _(c):
    c.rect(0, 0, 32, 32, "#efe8d8").grain(0.03)
    for x in range(0, 32, 2):
        c.dim(x, 0, 1, 32, 0.76)


@tile("cap-spots")
def _(c):
    c.rect(0, 0, 32, 32, "#dcc9c2").grain(0.05)
    for x, y, s in ((3, 4, 5), (14, 2, 3), (23, 7, 6), (9, 14, 4), (18, 18, 5), (2, 24, 4), (27, 24, 4), (12, 27, 3)):
        c.rect(x, y, s, s, "#ffffff").dim(x, y + s - 1, s, 1, 0.85)


@tile("earth")
def _(c):
    c.rect(0, 0, 32, 32, "#d9cdb9").grain(0.09).grain(0.08, 2).specks(16, "#fff4e0", 2, 2, 0.5).specks(20, "#8f8370", 2, 1, 0.6)


@tile("turf")
def _(c):
    c.rect(0, 0, 32, 32, "#c8d0ae").grain(0.13).grain(0.07, 2).specks(40, "#8f9a6e", 1, 2, 0.7).specks(24, "#eef2c9", 1, 1, 0.6)


@tile("stone")
def _(c):
    c.rect(0, 0, 32, 32, "#dcdad4").grain(0.06).grain(0.07, 3).specks(14, "#a19e95", 4, 1, 0.6).blotch(2, "#a8b08d", 3, 0.5)


@tile("cardboard")
def _(c):
    c.rect(0, 0, 32, 32, "#eadcc6").grain(0.03).dim(0, 15, 32, 2, 0.84).rect(13, 0, 6, 32, "#d9c39a").dim(13, 0, 1, 32, 0.85).dim(18, 0, 1, 32, 0.85)


@tile("slats")
def _(c):
    c.rect(0, 0, 32, 32, "#e8e8e6").grain(0.03)
    for y in range(0, 32, 4):
        c.dim(0, y + 2, 32, 1, 0.82).dim(0, y + 3, 32, 1, 0.55).dim(0, y, 32, 1, 1.08)


@tile("vents")
def _(c):
    c.rect(0, 0, 32, 32, "#dfe0e0").grain(0.03)
    for y in range(3, 29, 5):
        c.rect(4, y, 24, 2, "#3c3d3d").dim(4, y + 2, 24, 1, 1.15)


@tile("mesh")
def _(c):
    c.rect(0, 0, 32, 32, "#4a4c4c")
    for i in range(32):
        for k in range(0, 32, 8):
            c.rect((i + k) % 32, i, 1, 1, "#e8eaea").rect((k - i) % 32, i, 1, 1, "#cfd2d2")


@tile("ripples")
def _(c):
    c.rect(0, 0, 32, 32, "#d3dfe0").grain(0.05, 2)
    for x, y, w in ((2, 3, 9), (17, 7, 11), (6, 13, 7), (21, 17, 8), (1, 21, 12), (15, 26, 10)):
        c.rect(x, y, w, 1, "#ffffff").dim(x + 1, y + 1, w, 1, 0.8)


@tile("crate")
def _(c):
    PAINT["planks"](c)
    for x, y, w, h in ((0, 0, 32, 5), (0, 27, 32, 5), (0, 0, 5, 32), (27, 0, 5, 32)):
        c.rect(x, y, w, h, "#fff1d8")
    c.dim(0, 4, 32, 1, 0.6).dim(5, 27, 22, 1, 0.75).dim(4, 5, 1, 22, 0.6).dim(27, 5, 1, 22, 0.75).dim(0, 31, 32, 1, 0.7).dim(31, 0, 1, 32, 0.75)
    for i in range(22):
        c.rect(5 + i, 5 + i, 3 if i < 20 else 1, 1, "#f5e6cb").dim(5 + i, 5 + i, 1, 1, 0.6)
    for x in (2, 29):
        for y in (2, 29):
            c.rect(x, y, 1, 1, "#6f675a")
    c.grain(0.03)


# --- Pictures with colours of their own ------------------------------------------------------------------------------

new_row()


@tile("window")
def _(c):
    c.rect(0, 0, 32, 32, "#cfc7b4").rect(3, 3, 26, 26, "#1f2a2e")
    c.rect(15, 3, 2, 26, "#b7ae9a").rect(3, 15, 26, 2, "#b7ae9a")
    for x, y in ((5, 5), (18, 5), (5, 18), (18, 18)):
        c.rect(x, y, 3, 1, "#4b6068").rect(x, y + 1, 1, 3, "#4b6068").rect(x + 6, y + 6, 3, 1, "#2c3a3f")
    c.dim(0, 0, 32, 1, 1.1).dim(0, 31, 32, 1, 0.65).grain(0.03)


@tile("window-broken")
def _(c):
    PAINT["window"](c)
    c.rect(19, 5, 8, 7, "#07090a").rect(17, 8, 4, 3, "#07090a").rect(6, 20, 5, 7, "#07090a").rect(20, 12, 4, 2, "#5d757e")


@tile("window-lit")
def _(c):
    c.rect(0, 0, 32, 32, "#8a7450").rect(3, 3, 26, 26, "#ffcf7e")
    c.rect(3, 3, 5, 26, "#e8a55a").rect(24, 3, 5, 26, "#e8a55a").rect(15, 3, 2, 26, "#8a7450").rect(3, 15, 26, 2, "#8a7450").grain(0.03)


@tile("jalousie")
def _(c):
    c.rect(0, 0, 32, 32, "#cfc7b4").rect(3, 3, 26, 26, "#27353a")
    for y in range(4, 28, 4):
        c.rect(3, y, 26, 2, "#7d949b").rect(3, y, 26, 1, "#a5b9bf").rect(3, y + 3, 26, 1, "#12191c")
    c.rect(15, 3, 2, 26, "#b7ae9a").grain(0.03).dim(0, 31, 32, 1, 0.65)


@tile("door", 1, 1)
def _(c):
    c.rect(0, 0, 32, 32, "#6b4a30")
    for y in range(32):
        c.dim(0, y, 32, 1, 1 + 0.07 * float(c.random.uniform(-1, 1)))
    c.rect(0, 0, 32, 1, "#3e2a1b").rect(0, 0, 2, 32, "#4a3222").rect(30, 0, 2, 32, "#4a3222")
    for y, h in ((3, 11), (17, 12)):
        for x in (5, 18):
            c.rect(x, y, 9, h, "#5a3d27").rect(x, y, 9, 1, "#38261a").rect(x, y, 1, h, "#38261a").rect(x, y + h - 1, 9, 1, "#82603f")
    c.rect(26, 15, 2, 2, "#c9a24a")


@tile("door-steel")
def _(c):
    c.rect(0, 0, 32, 32, "#7e8889").grain(0.03).rect(0, 0, 32, 1, "#4a5153").rect(0, 0, 1, 32, "#4a5153").rect(31, 0, 1, 32, "#4a5153")
    c.rect(9, 4, 14, 8, "#20292c").rect(10, 5, 4, 1, "#526a72").rect(26, 16, 2, 4, "#c4c9c9").rect(3, 24, 26, 5, "#69716f").blotch(3, "#8a5a3c", 2, 0.6)


@tile("grille")
def _(c):
    c.rect(0, 0, 32, 32, "#1a1713").rect(0, 22, 32, 10, "#3a2f22")
    goods = ("#c23a2a", "#e2c33b", "#4a90b8", "#5aa04a", "#e8dfcc", "#d9772e")
    for x in range(1, 31, 4):
        c.rect(x, 3, 3, 5, goods[int(c.random.integers(6))]).rect(x, 9, 3, 5, goods[int(c.random.integers(6))])
        c.rect(x, 24, 3, 6, goods[int(c.random.integers(6))])
    for x in range(0, 32, 5):
        c.rect(x, 0, 1, 32, "#8a8f90")
    for y in (0, 15, 31):
        c.rect(0, y, 32, 1, "#8a8f90")


@tile("goods")
def _(c):
    c.rect(0, 0, 32, 32, "#d8cfb8")
    for x, color in ((0, "#c23a2a"), (8, "#3f7f3f"), (16, "#e2b53b"), (24, "#3b78a6")):
        c.rect(x, 0, 8, 32, color).rect(x + 1, 8, 6, 9, "#f2ead6").rect(x + 2, 10, 4, 2, color).rect(x + 2, 13, 4, 1, "#6a6258").rect(x, 0, 8, 2, "#c9cccc").rect(x, 30, 8, 2, "#a9adad").dim(x + 7, 0, 1, 32, 0.75)


@tile("cross")
def _(c):
    c.rect(0, 0, 32, 32, "#eef2ee").rect(12, 5, 8, 22, "#2f8a5b").rect(5, 12, 22, 8, "#2f8a5b").rect(0, 0, 32, 1, "#b9c2bb").rect(0, 31, 32, 1, "#97a29a").grain(0.03).runs(3, "#8a9a90", 10, 0.4)


@tile("flesh")
def _(c):
    c.rect(0, 0, 32, 32, "#6b1f1a").grain(0.14).grain(0.12, 2).blotch(4, "#3a0d0b", 4, 0.8).blotch(3, "#a3453a", 2, 0.7)


@tile("ribs")
def _(c):
    PAINT["flesh"](c)
    for y in range(3, 31, 7):
        c.rect(2, y, 28, 3, "#d8cfb4").rect(2, y + 2, 28, 1, "#93876c").rect(14, y - 2, 4, 7, "#c4b999")


@tile("bone")
def _(c):
    c.rect(0, 0, 32, 32, "#dcd4bd").grain(0.05).specks(18, "#a69b7f", 3, 1, 0.6)


@tile("hazard")
def _(c):
    c.rect(0, 0, 32, 32, "#e0b22e")
    for y in range(32):
        for x in range(32):
            if (x + y) % 16 < 8:
                c.rect(x, y, 1, 1, "#26241f")
    c.grain(0.05)


@tile("chrome")
def _(c):
    for y in range(32):
        value = (0.95, 0.9, 0.82, 0.7, 0.5, 0.42, 0.62, 0.8)[y // 4]
        c.p[y] = np.array([value, value * 1.01, value * 1.03])
    c.grain(0.03)


@tile("grate")
def _(c):
    c.rect(0, 0, 32, 32, "#1c1d1e")
    for x in range(1, 32, 4):
        c.rect(x, 0, 2, 32, "#b9bdbf").rect(x, 0, 1, 32, "#e6e9ea")
    c.rect(0, 0, 32, 2, "#d5d9da").rect(0, 30, 32, 2, "#84898b")


@tile("lamp")
def _(c):
    c.rect(0, 0, 32, 32, "#9a9d9e").rect(3, 3, 26, 26, "#efe9d2")
    for x in range(4, 29, 5):
        c.rect(x, 3, 1, 26, "#cfc8ae")
    c.rect(6, 5, 7, 5, "#ffffff")


@tile("gauge")
def _(c):
    c.rect(0, 0, 32, 32, "#24272a")
    for x in (2, 17):
        c.rect(x, 5, 13, 13, "#dfe3e0").rect(x + 6, 7, 1, 6, "#b5342a").rect(x + 2, 15, 9, 1, "#33373a")
    c.rect(3, 23, 4, 4, "#3faa55").rect(10, 23, 4, 4, "#c23a2a").rect(17, 23, 12, 4, "#4a4f53")


@tile("label")
def _(c):
    c.rect(0, 0, 32, 32, "#efe9d8").rect(2, 3, 28, 6, "#3a3630")
    for y, w in ((12, 24), (15, 20), (18, 25), (21, 14), (25, 22)):
        c.rect(3, y, w, 1, "#6b655a")


@tile("notice")
def _(c):
    c.rect(0, 0, 32, 32, "#e6dfc8").grain(0.04).rect(1, 1, 30, 8, "#a03a30")
    c.text("BROWN", 3, 2, "#f6efd8").rect(8, 11, 16, 11, "#57524a").rect(12, 13, 8, 6, "#a58a72").rect(11, 12, 10, 2, "#2a231e")
    for y in (24, 26, 28):
        c.rect(4, y, 24 - (y % 3) * 4, 1, "#6b655a")
    c.rect(28, 28, 4, 4, "#8d8570")


@tile("plate")
def _(c):
    c.rect(0, 0, 32, 32, "#e9ebe6").rect(0, 0, 32, 2, "#3b7a4a").rect(0, 30, 32, 2, "#3b7a4a").text("SND", 8, 4, "#3b7a4a").text("417", 2, 14, "#2a3a2e", 2)


@tile("radiation")
def _(c):
    c.rect(0, 0, 32, 32, "#5a6140").rect(4, 4, 24, 24, "#e2c33b").rect(13, 8, 6, 11, "#23251a").rect(13, 21, 6, 4, "#23251a")


@tile("handle-wrap")
def _(c):
    c.rect(0, 0, 32, 32, "#4a3626").grain(0.06)
    for y in range(32):
        for x in range(32):
            if (x + y) % 8 < 2 or (x - y) % 8 < 1:
                c.dim(x, y, 1, 1, 0.6)


@tile("wheel")
def _(c):
    c.rect(0, 0, 32, 32, "#1b1b1c").grain(0.05).rect(6, 6, 20, 20, "#a9adaf").rect(8, 8, 16, 16, "#6d7173")
    c.rect(14, 7, 4, 18, "#c3c7c9").rect(7, 14, 18, 4, "#c3c7c9").rect(13, 13, 6, 6, "#3a3d3f").rect(15, 15, 2, 2, "#d6d9da")
    for x, y in ((3, 3), (28, 3), (3, 28), (28, 28)):
        c.rect(x, y, 1, 1, "#3a3a3c")


@tile("wheel-spokes")
def _(c):
    c.rect(0, 0, 32, 32, "#1b1b1c").rect(5, 5, 22, 22, "#c3c7c9").rect(7, 7, 18, 18, "#141415")
    for i in range(7, 25):
        c.rect(i, i, 1, 1, "#aeb2b4").rect(31 - i, i, 1, 1, "#aeb2b4").rect(15, i, 1, 1, "#aeb2b4").rect(i, 16, 1, 1, "#aeb2b4")
    c.rect(13, 13, 6, 6, "#8c9094")


# --- Faces ---------------------------------------------------------------------------------------------------------

new_row()


def face(c, skin, brow, eye, lips, stubble=None, lashes=False, hair=None, low=0.0):
    c.rect(0, 0, 32, 32, skin).grain(0.02).grain(0.015, 4)
    c.dim(0, 24, 32, 8, 0.95).dim(0, 0, 2, 32, 0.93).dim(30, 0, 2, 32, 0.93)
    if stubble:
        c.blotch(0, stubble)
        for y in range(21, 32):
            for x in range(3, 29):
                if (y > 26 or x < 7 or x > 24) and c.random.random() < 0.75:
                    c.p[y, x] += (hexed(stubble) - c.p[y, x]) * 0.45
    for x in (6, 19):
        c.rect(x, 14, 7, 4, "#f1ede4").rect(x + 2, 14, 3, 4, eye).rect(x + 3, 15, 1, 2, "#14110f").rect(x + 2, 14, 1, 1, "#ffffff")
        c.dim(x, 18, 7, 1, 0.86).rect(x, 11, 7, 2, brow)
        if lashes:
            c.rect(x, 13, 7, 1, "#221a16").rect(x - 1 if x < 16 else x + 7, 13, 1, 2, "#221a16")
    c.dim(14, 16, 4, 6, 1.05).dim(13, 21, 6, 1, 0.78).rect(13, 22, 1, 1, "#7d5340").rect(18, 22, 1, 1, "#7d5340")
    c.rect(11, 25, 10, 1, "#6b3a32").rect(11, 26, 10, 1, lips)
    if hair:
        c.rect(0, 0, 32, 5, hair).rect(0, 0, 3, 13, hair).rect(29, 0, 3, 13, hair)
        for x in range(3, 29):
            c.rect(x, 5, 1, int(c.random.integers(0, 3 + int(low * 4))), hair)


@tile("face-man-1")
def _(c):
    face(c, "#b98560", "#2a1d15", "#4a2f1e", "#a0644e", "#4a3527", hair="#241a14")


@tile("face-man-2")
def _(c):
    face(c, "#9a6a48", "#1d1510", "#3a2618", "#85503d", hair="#1a1411", low=1)
    # A cut that healed badly.
    c.rect(22, 9, 1, 5, "#c99a80").rect(22, 19, 1, 3, "#c99a80")


@tile("face-woman-1")
def _(c):
    face(c, "#c8936c", "#2c1d15", "#4d3320", "#b5574e", lashes=True, hair="#2a1c15", low=2)


@tile("face-woman-2")
def _(c):
    face(c, "#a87450", "#1c1411", "#33231a", "#9a4a44", lashes=True, hair="#15100e", low=1)
    c.rect(5, 20, 6, 1, "#7d4a3a").rect(6, 21, 3, 1, "#7d4a3a")


def dead(c, skin, vein="#77747f", mouth=0, torn=(), hair=None, bald=False):
    c.rect(0, 0, 32, 32, skin).grain(0.06).grain(0.05, 3).blotch(4, vein, 3, 0.3).blotch(2, "#5a4a42", 3, 0.35)
    if hair:
        for x in range(32):
            c.rect(x, 0, 1, int(c.random.integers(2, 8 if not bald else 3)), hair)
    # Sunken sockets. The light in them is a block of its own.
    for x in (4, 18):
        c.rect(x, 11, 10, 8, "#2a2220").rect(x + 1, 12, 8, 6, "#120c0b").dim(x + 1, 19, 8, 2, 0.7)
    c.rect(14, 18, 4, 4, "#2a1c1a").dim(12, 20, 2, 3, 0.75).dim(18, 20, 2, 3, 0.75)
    c.rect(8, 24 - mouth, 16, 5 + mouth, "#2a0c0a")
    for x in range(8, 24, 3):
        c.rect(x, 24 - mouth, 2, 2, "#cfc4a0").rect(x + 1, 27, 2, 2, "#b9ad88")
    c.rect(11, 29, 3, 3, "#5a1511").rect(19, 29, 1, 2, "#5a1511")
    for x, y, w, h in torn:
        c.rect(x, y, w, h, "#6b1f1a").rect(x + 1, y + 1, max(1, w - 2), max(1, h - 2), "#8f362c")


@tile("face-walker")
def _(c):
    dead(c, "#9b9c90", torn=((23, 20, 6, 8),), hair="#2b2723")


@tile("face-runner")
def _(c):
    dead(c, "#b3aaa0", "#7d5a5c", mouth=3, torn=((2, 21, 5, 6), (13, 3, 6, 4)), hair="#4a3a2c", bald=True)


@tile("face-brute")
def _(c):
    dead(c, "#7f867d", "#5d5870", mouth=1, torn=((3, 2, 9, 6),))
    for y in range(3, 11, 2):
        c.rect(20, y, 5, 1, "#3a3532")
    c.rect(22, 2, 1, 10, "#4d2a26")


@tile("face-crawler")
def _(c):
    dead(c, "#948b80", mouth=4, torn=((1, 13, 4, 12), (24, 24, 8, 8)), hair="#3a3129")


@tile("face-mushroom")
def _(c):
    dead(c, "#aaa99c", "#8b9a6a", hair=None)
    c.blotch(5, "#d8cdb8", 2, 0.9).blotch(3, "#8c4a3c", 1.5, 0.9)


@tile("face-root")
def _(c):
    PAINT["roots"](c)
    c.p *= hexed("#8a7a64")
    for x in (5, 19):
        c.rect(x, 11, 8, 7, "#1a120d")
    c.rect(9, 23, 14, 5, "#1a120d").rect(12, 22, 2, 7, "#6a5a47").rect(18, 22, 2, 7, "#6a5a47")


@tile("face-mutation")
def _(c):
    dead(c, "#827a76", "#5d4a62", mouth=4, torn=((0, 0, 7, 9), (22, 2, 9, 7)))
    c.blotch(3, "#4a3d30", 3, 0.8)


@tile("face-dog")
def _(c):
    PAINT["fur"](c)
    c.p *= hexed("#8a837c")
    for x in (3, 20):
        c.rect(x, 12, 9, 6, "#17110f")
    c.rect(12, 2, 8, 8, "#6b1f1a").rect(14, 4, 4, 4, "#93382e")


@tile("face-carabao")
def _(c):
    PAINT["fur"](c)
    c.p *= hexed("#646567")
    for x in (2, 23):
        c.rect(x, 13, 7, 6, "#120e0d")
    c.rect(11, 3, 10, 12, "#cfc6ae").rect(13, 6, 2, 3, "#5a5344").rect(18, 9, 2, 4, "#5a5344").rect(10, 15, 12, 2, "#6b1f1a")


@tile("snout")
def _(c):
    c.rect(0, 0, 32, 32, "#3c3a3a").grain(0.08).rect(5, 8, 7, 7, "#0f0c0c").rect(20, 8, 7, 7, "#0f0c0c").rect(3, 21, 26, 6, "#2a0c0a")
    for x in range(4, 28, 4):
        c.rect(x, 21, 3, 3, "#cfc4a0")


# --- Signs -----------------------------------------------------------------------------------------------------------


def sign(name, words, ground, ink, wide=4, scale=2, frame=None, sub=None):
    @tile(name, wide)
    def _(c):
        c.rect(0, 0, c.w, c.h, ground)
        if frame:
            c.rect(0, 0, c.w, 2, frame).rect(0, 30, c.w, 2, frame).rect(0, 0, 2, 32, frame).rect(c.w - 2, 0, 2, 32, frame)
        long = lambda s, k: sum(len(FONT.get(letter, FONT[" "])[0]) + 1 for letter in s) * k - k
        c.text(words, (c.w - long(words, scale)) // 2, (32 - 5 * scale) // 2 - (4 if sub else 0), ink, scale)
        if sub:
            c.text(sub, (c.w - long(sub, 1)) // 2, 22, ink)
        c.grain(0.05).grain(0.03, 3).runs(wide * 4, "#4b443a", 12, 0.3).specks(wide * 5, "#5a5248", 2, 1, 0.5)


new_row()
sign("sign-health", "HEALTH CENTER", "#e9efe9", "#2f7a52", 4, 2, "#2f8a5b", "OPEN DAY AND NIGHT")
sign("sign-school", "SAN DALISAY", "#3f5f3f", "#f0e8cc", 4, 2, "#d9c37a", "ELEMENTARY SCHOOL")
sign("sign-market", "PUBLIC MARKET", "#a03a30", "#f4d95a", 4, 2, "#e2c33b")
sign("sign-hospital", "HOSPITAL", "#e9efe9", "#2f7a52", 4, 3, "#2f8a5b")
sign("sign-sari", "SARI-SARI STORE", "#c23a2a", "#fff3d0", 4, 1, "#f2c33b", "ICE - LOAD - SOFTDRINKS")
sign("sign-botika", "BOTIKA", "#a03a30", "#f6ecd0", 4, 3, "#e8dfb0")
sign("sign-hardware", "HARDWARE", "#2f6f7c", "#f6ecd0", 4, 3, "#e8dfb0")
sign("sign-grocery", "GROCERY", "#c49a34", "#3a2a14", 4, 3, "#3a2a14")
sign("sign-safe", "SAFEHOUSE", "#d8d2bd", "#8a2f26", 4, 2, "#5a5346", "KNOCK TWICE. NO LIGHTS.")
sign("sign-hall", "MUNICIPAL HALL", "#c2bda9", "#3a3f3a", 4, 2, "#7d7a6b")
sign("sign-garage", "TALYER", "#c49a34", "#2a231a", 4, 3, "#2a231a")
sign("sign-gas", "GASOLINA", "#a03a30", "#ffffff", 4, 3, "#ffffff")
sign("sign-jeep-1", "SAN DALISAY - BAYAN", "#e8dfb0", "#a83a32", 4, 1, "#a83a32", "GOD BLESS OUR TRIP")
sign("sign-police", "PULIS", "#1f3f7d", "#ffffff", 2, 2)
sign("sign-camp", "CAMP DALISAY", "#474d32", "#e6e0bd", 4, 2, "#e2c33b", "RESTRICTED AREA")


@tile("stripes-jeep", 4)
def _(c):
    c.rect(0, 0, c.w, 32, "#c9ccd0").rect(0, 3, c.w, 7, "#a83a32").rect(0, 11, c.w, 4, "#f2c33b").rect(0, 16, c.w, 6, "#2f6f9c").rect(0, 23, c.w, 3, "#3f8a4f")
    for x in range(8, c.w, 24):
        for i in range(7):
            c.rect(x + i, 13 - min(i, 6 - i) * 2, 1, 1 + min(i, 6 - i) * 4, "#fff6da")
    c.grain(0.04).runs(10, "#6d5a45", 12, 0.4)


@tile("blackboard", 2)
def _(c):
    c.rect(0, 0, 64, 32, "#8a6a44").rect(2, 2, 60, 28, "#2c4436").grain(0.05)
    c.text("STAY", 6, 5, "#dfe6da").text("QUIET", 30, 5, "#dfe6da")
    for x in range(8, 52, 4):
        c.rect(x, 15 + x % 3, 1, 6, "#c9d2c4")


# New ones go to the end, or every model would have to be made again.
for _town, _words in (("dalisay", "SAN DALISAY"), ("habagat", "PUERTO HABAGAT"), ("ulap", "BARYO ULAP"), ("hiraya", "SANTA HIRAYA"), ("tanglaw", "TANGLAW"), ("abuhan", "ABUHAN"), ("kalawang", "KALAWANG CITY")):
    _red = _town == "kalawang"
    sign("way-" + _town, _words, "#8a3328" if _red else "#3f6247", "#f4ecd2", 4, 2, "#e6d9b0", "DO NOT ENTER" if _red else None)


_image = [None]


def image():
    """The whole atlas, painted once in a session."""
    try:
        if _image[0] and _image[0].name:
            return _image[0]
    except ReferenceError:
        pass
    whole = np.ones((SIZE, SIZE, 4), dtype=np.float32) * 0.75
    whole[..., 3] = 1
    for index, (name, paint) in enumerate(PAINT.items()):
        column, row, wide, tall = PLACES[name]
        if row >= ACROSS:
            raise ValueError(f"No room for {name}")
        canvas = Canvas(1000 + index * 7, wide, tall)
        paint(canvas)
        y, x = row * TILE, column * TILE
        whole[y : y + canvas.h, x : x + canvas.w, :3] = np.clip(canvas.p, 0, 1)
    # Materials of an earlier build in the same session go on using it.
    picture = bpy.data.images.get("blocks") or bpy.data.images.new("blocks", SIZE, SIZE)
    # Rows count from the bottom in Blender.
    picture.pixels.foreach_set(whole[::-1].ravel())
    picture.update()
    picture.pack()
    _image[0] = picture
    return picture


def save(target):
    """Without loss, because every pixel is seen as a square."""
    picture = image()
    picture.filepath_raw = target
    picture.file_format = "WEBP"
    picture.save(quality=100)
    print(f"wrote {os.path.basename(target)}: {os.path.getsize(target) // 1024} KB, {len(PLACES)} tiles")
