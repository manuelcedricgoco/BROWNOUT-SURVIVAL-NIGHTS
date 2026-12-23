"""The pictures: every block in `blocks`, the ground of the whole town seen from above, its grain, and the sky."""

import json
import os

import bpy
import numpy as np

from blocky import atlas
from blocky.atlas import hexed
from blocky.kit import MODELS

HERE = os.path.dirname(os.path.abspath(__file__))
#: Metres that the picture of the ground covers, and its pixels.
REACH, SIZE = 320, 1024


def build():
    folder = os.path.join(MODELS, "textures")
    atlas._image[0] = None
    atlas.save(os.path.join(folder, "blocks.webp"))
    save("ground", ground(), folder)
    save("ground-grain", grain(), folder)
    save("sky", heavens(), folder)


def save(name, rows, folder):
    """Without loss. Rows count from the top."""
    high, wide = rows.shape[:2]
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    picture = bpy.data.images.new(name, wide, high)
    whole = np.ones((high, wide, 4), dtype=np.float32)
    whole[..., :3] = np.clip(rows, 0, 1)
    picture.pixels.foreach_set(whole[::-1].ravel())
    picture.update()
    target = os.path.join(folder, name + ".webp")
    picture.filepath_raw, picture.file_format = target, "WEBP"
    picture.save(quality=100)
    print(f"wrote textures/{name}: {os.path.getsize(target) // 1024} KB")


def patches(random, size, cell):
    """Soft spots of about `cell` pixels, from -1 to 1, that repeat."""
    many = max(1, size // cell)
    spots = random.uniform(-1, 1, (many, many))
    at = np.arange(size) / size * many
    low = np.floor(at).astype(int)
    part = at - low
    part = part * part * (3 - 2 * part)
    next_one = (low + 1) % many
    rows = spots[low] * (1 - part)[:, None] + spots[next_one] * part[:, None]
    return rows[:, low] * (1 - part)[None, :] + rows[:, next_one] * part[None, :]


def pick(colors, share):
    """One of a few colours for every pixel, so that the picture stays small and its edges sharp."""
    table = np.array([hexed(color) for color in colors])
    return table[np.clip((share * len(colors)).astype(int), 0, len(colors) - 1)]


def ground():
    """Seen from above, with north (+z) at the top."""
    with open(os.path.join(HERE, "town.json"), encoding="utf-8") as file:
        town = json.load(file)["ground"]
    random = np.random.default_rng(5)
    noise = random.uniform(-1, 1, (SIZE, SIZE))
    broad, middle = patches(random, SIZE, 90), patches(random, SIZE, 14)
    step = REACH / SIZE
    x = (np.arange(SIZE) + 0.5) * step - REACH / 2
    x, z = np.meshgrid(x, -x)

    grass = ("#4a5a30", "#526236", "#5a6b3a", "#61723e", "#6b7a44", "#76804a")
    picture = pick(grass, 0.45 + 0.26 * broad + 0.16 * middle + 0.17 * noise)
    dry = broad * 0.6 + middle * 0.6 + 0.35 * noise > 0.62
    picture[dry] = pick(("#7d7448", "#877c4e"), 0.5 + 0.5 * noise)[dry]

    def edge(box, margin=0.0):
        """How far inside a box each pixel is, in metres."""
        return np.minimum(box["width"] / 2 + margin - np.abs(x - box["x"]), box["depth"] / 2 + margin - np.abs(z - box["z"]))

    def lay(where, colors, strength=0.3):
        picture[where] = pick(colors, 0.5 + strength * middle + 0.3 * noise)[where]

    ragged = 0.55 * middle + 0.45 * noise
    for yard in town["yards"]:
        lay(edge(yard, 1.3) + ragged > 0, ("#6f6040", "#7a6a48", "#857350"))
    for lake in town["lakes"]:
        lay(edge(lake, 2.0) + ragged * 1.2 > 0, ("#7d6f4c", "#8a7b56", "#978862"))
        lay(edge(lake, 0.3) + ragged * 0.4 > 0, ("#4f4a34", "#59523a"))
    lay(edge(town["base"]) + ragged * 0.4 > 0, ("#6f6a50", "#787258", "#827b60", "#6a6650"))
    for field in town["paddies"]:
        inside = edge(field)
        lay(inside > 0, ("#4d4630", "#554d36", "#5c543c"))
        # Rice in rows, for those who cannot afford to see the plants themselves.
        row = np.floor((z - field["z"]) / 0.6 + 0.5).astype(int) % 2 == 0
        lay((inside > 0.6) & row, ("#6a7c3a", "#748642", "#7f914a"))
    # Roads: worn asphalt with earth at its sides, and the lines that are left of it.
    for road in town["roads"]:
        lay(edge(road, 0.9) + ragged * 0.8 > 0, ("#75694c", "#7f7252", "#6c6146"))
    for road in town["roads"]:
        lay(edge(road, -0.15) + ragged * 0.35 > 0, ("#5d5c57", "#64635d", "#6b6963", "#58574f"))
    for road in town["roads"]:
        along, across = (x, z - road["z"]) if road["width"] > road["depth"] else (z, x - road["x"])
        inside = edge(road, -0.6) > 0
        crossing = sum((edge(other, 0.5) > 0).astype(int) for other in town["roads"]) + (edge(town["plaza"], 0.5) > 0)
        line = inside & (np.abs(across) < 0.17) & (np.floor(along / 1.6).astype(int) % 2 == 0) & (crossing < 2) & (noise > -0.55)
        lay(line, ("#a89a5a", "#b8a964"))
        holes = inside & (middle > 0.8) & (noise > -0.4)
        lay(holes, ("#4a453a", "#544e40"))
    # The plaza is paved with slabs of two shades and a round of brick in its middle.
    plaza = town["plaza"]
    inside = edge(plaza)
    slabs = (np.floor((x - plaza["x"]) / 1.25).astype(int) + np.floor((z - plaza["z"]) / 1.25).astype(int)) % 2 == 0
    lay(inside > 0, ("#7d786a", "#858072", "#8c8778"), 0.15)
    lay((inside > 0) & slabs, ("#746f62", "#7b7668", "#827d6e"), 0.15)
    far = np.maximum(np.abs(x - plaza["x"]), np.abs(z - plaza["z"]))
    lay((inside > 0) & (inside < 0.95), ("#8a5a44", "#94634c", "#9d6b52"), 0.15)
    lay((inside > 0) & (far > 3.4) & (far < 4.4), ("#8a5a44", "#94634c", "#9d6b52"), 0.15)
    grown = (inside > 0) & (middle + 0.5 * noise > 0.95)
    lay(grown, ("#5f6b3e", "#6a7644"))
    return picture


def grain(size=64):
    """What pixels of the ground are made of up close. Multiplies the picture above, so it is nearly white."""
    random = np.random.default_rng(9)
    noise = random.uniform(-1, 1, (size, size))
    rows = 0.86 + 0.07 * noise + 0.05 * np.kron(random.uniform(-1, 1, (size // 4, size // 4)), np.ones((4, 4)))
    for _ in range(90):
        # Blades, pebbles and the shade below them.
        i, j, long = random.integers(size), random.integers(size), random.integers(2, 5)
        rows[(i + np.arange(long)) % size, j] = 0.99
        rows[(i + long) % size, j] = 0.66
    levels = np.round(rows * 24) / 24
    return np.repeat(levels[..., None], 3, axis=-1)


def heavens(size=512, cells=128):
    """Below, the clouds seen from straight below, in squares; above them in the picture, the stars around the zenith."""
    random = np.random.default_rng(41)
    soft = 0.6 * patches(random, cells, 18) + 0.4 * patches(random, cells, 7) + 0.12 * random.uniform(-1, 1, (cells, cells))
    clouds = np.where(soft > 0.42, 1.0, np.where(soft > 0.27, 0.8, np.where(soft > 0.16, 0.45, 0.0)))
    clouds = np.kron(clouds, np.ones((size // cells, size // cells)))
    stars = np.zeros((size, size))
    for _ in range(1300):
        high, turn = np.arcsin(random.uniform(0.05, 1)), random.uniform(0, 2 * np.pi)
        far = np.cos(high) / (1 + np.sin(high))
        i, j = (int((far * f(turn) * 0.98 + 1) / 2 * (size - 1)) for f in (np.sin, np.cos))
        bright = random.uniform(0.2, 1) ** 2
        stars[i, j] = bright
        if bright > 0.72:
            stars[i, min(j + 1, size - 1)] = stars[min(i + 1, size - 1), j] = stars[min(i + 1, size - 1), min(j + 1, size - 1)] = bright
    return np.repeat(np.concatenate([stars, clouds])[..., None], 3, axis=-1)
