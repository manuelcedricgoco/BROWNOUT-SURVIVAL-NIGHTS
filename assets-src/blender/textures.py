"""The pictures: every block in `blocks`, the grain of the ground, and the sky."""

import os

import bpy
import numpy as np

from blocky import atlas
from blocky.kit import MODELS


def build():
    folder = os.path.join(MODELS, "textures")
    atlas._image[0] = None
    atlas.save(os.path.join(folder, "blocks.webp"))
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


def grain(size=64):
    """What pixels of the ground are made of up close. Multiplies the picture that the game paints, so it is nearly white."""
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
