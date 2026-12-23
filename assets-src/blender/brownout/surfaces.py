"""Pictures that repeat without a seam, painted with numbers: rust, plaster, soil and clouds."""

import os

import bpy
import numpy as np

from . import studio
from .sculpt import rgb


def field(size, cells, seed=0, octaves=4):
    """Soft random values from about -1 to 1 that fit together at the edges. `cells` is across, or (down, across)."""
    down, across = (cells, cells) if np.isscalar(cells) else cells
    random = np.random.default_rng(seed)
    total = np.zeros((size, size), dtype=np.float32)
    strength = 1.0
    for _ in range(octaves):
        lattice = random.uniform(-1, 1, (down, across)).astype(np.float32)
        y, x = np.arange(size) * down / size, np.arange(size) * across / size
        i, j = y.astype(int), x.astype(int)
        fy, fx = y - i, x - j
        fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None, :]
        i2, j2 = (i + 1) % down, (j + 1) % across
        top = lattice[np.ix_(i, j)] * (1 - fx) + lattice[np.ix_(i, j2)] * fx
        low = lattice[np.ix_(i2, j)] * (1 - fx) + lattice[np.ix_(i2, j2)] * fx
        total += strength * (top * (1 - fy) + low * fy)
        strength *= 0.55
        down, across = min(down * 2, size), min(across * 2, size)
    return total * 1.15


def rise(values, low, high):
    t = np.clip((values - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def blend(a, b, share):
    return a + (b - a) * share[..., None]


def relief(height, strength):
    """Turns heights into the directions a surface faces. Rows count upwards, as Blender keeps them."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    normal = np.stack([-dx, -dy, np.ones_like(height)], axis=-1)
    return normal / np.linalg.norm(normal, axis=-1, keepdims=True) * 0.5 + 0.5


def to_screen(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def picture(name, values, color=True):
    """An image from an array of rows, linear light for colours."""
    size = values.shape[0]
    image = studio.image(name, size, color) if values.shape[1] == size else bpy.data.images.new(name, values.shape[1], size)
    whole = np.ones((*values.shape[:2], 4), dtype=np.float32)
    whole[..., :3] = to_screen(values) if color else values
    studio.set_pixels(image, whole)
    return image


def save(image, path, quality=80):
    target = os.path.join(studio.MODELS, path)
    os.makedirs(os.path.dirname(target), exist_ok=True)
    settings = bpy.context.scene.render.image_settings
    settings.file_format = "WEBP"
    settings.color_mode = "RGB"
    settings.quality = quality
    bpy.context.scene.view_settings.view_transform = "Raw"
    image.save_render(target, scene=bpy.context.scene)
    print(f"wrote {path}: {os.path.getsize(target) // 1024} KB")


def plaster(size=1024):
    """Old painted plaster over hollow blocks. Pale, so that every house gives it a colour of its own."""
    broad, fine, grain = field(size, 5, 1), field(size, 28, 2), field(size, 192, 3, 2)
    color = np.ones((size, size, 3), dtype=np.float32) * rgb("#d6d1c4")
    color *= (1 + 0.16 * broad + 0.09 * fine + 0.08 * grain)[..., None]
    height = 0.35 * fine + 0.25 * grain
    # Damp that ran down, and mildew.
    streaks = rise(field(size, (4, 80), 4), 0.1, 1.1)
    color = blend(color, rgb("#7e796c"), streaks * 0.55)
    color = blend(color, rgb("#5f6353"), rise(field(size, 6, 5), 0.35, 1.2) * 0.45)
    # Cracks.
    crack = np.clip(1 - np.abs(field(size, 6, 6)) * 40, 0, 1) * rise(field(size, 4, 7), 0.0, 0.6)
    color = blend(color, rgb("#2f2b25"), crack * 0.8)
    height -= crack * 1.6
    # Where the plaster fell off, the blocks show.
    gone = rise(field(size, 5, 8) + 0.2 * fine, 0.86, 0.91)
    y, x = np.mgrid[0:size, 0:size] / size
    row = np.floor(y * 24)
    joint = np.minimum(np.abs((y * 24) % 1 - 0.5), 9) > 0.44
    joint |= np.abs((x * 12 + (row % 2) * 0.5) % 1 - 0.5) > 0.47
    blocks = np.where(joint[..., None], rgb("#6d675c"), rgb("#85817a")) * (1 + 0.2 * grain + 0.15 * fine)[..., None]
    color = color * (1 - gone[..., None]) + blocks * gone[..., None]
    height = height * (1 - gone) + gone * (-2.2 - joint * 1.2 + 0.5 * grain)
    return color, relief(height, 0.9)


def corrugated(size=512, ridges=16):
    """Iron sheets with waves that run down the roof, half eaten by rust."""
    y, x = np.mgrid[0:size, 0:size] / size
    wave = np.cos(x * ridges * np.pi * 2)
    broad, fine, grain = field(size, 4, 11), field(size, 18, 12), field(size, 90, 13, 2)
    color = np.ones((size, size, 3), dtype=np.float32) * rgb("#8f979a")
    color *= (1 + 0.12 * broad + 0.1 * fine + 0.08 * grain)[..., None]
    runs = field(size, (3, 26), 14)
    rust = rise(0.75 * broad + 0.55 * runs + 0.25 * fine, -0.1, 0.75)
    iron = blend(np.ones((size, size, 3), dtype=np.float32) * rgb("#7a4326"), rgb("#3f2417"), rise(field(size, 9, 15), -0.4, 0.8))
    iron *= (1 + 0.3 * grain + 0.15 * fine)[..., None]
    color = blend(color, iron, rust * 0.92)
    color *= (0.82 + 0.18 * wave)[..., None]
    # Two sheets above each other, with nails along the seam.
    seam = np.abs((y * 2) % 1 - 0.02)
    color *= (1 - 0.55 * np.clip(1 - seam / 0.012, 0, 1))[..., None]
    height = wave * 4.2 + 0.25 * grain * rust + np.where((y * 2) % 1 < 0.02, 1.5, 0)
    return color, relief(height, 0.55)


def soil(size=512):
    """Short grass, bare earth and pebbles, only slightly coloured: it multiplies the colour of the ground."""
    fine, grain = field(size, 24, 21), field(size, 110, 22, 2)
    patches = field(size, 5, 23)
    tufts = field(size, 40, 24, 3)
    blades = np.abs(field(size, (70, 128), 25, 2)) - np.abs(field(size, (128, 70), 27, 2))
    grass = 0.76 + 0.17 * tufts + 0.12 * blades + 0.08 * grain
    earth = 0.84 + 0.1 * fine + 0.12 * grain
    share = rise(patches, -0.1, 0.4)
    light = grass * (1 - share) + earth * share
    color = np.stack([light * (0.96 + 0.1 * share), light, light * (0.9 - 0.06 * share)], axis=-1)
    stone = rise(field(size, 42, 26, 1), 0.8, 0.95)
    color = blend(color, np.array([0.95, 0.93, 0.88], dtype=np.float32), stone * 0.35)
    return np.clip(color, 0, 1) ** 1.8


def grime(size=512):
    """Stains and wear for everything that has no model yet. Nearly white, because it multiplies."""
    broad, fine, grain = field(size, 4, 31), field(size, 20, 32), field(size, 120, 33, 2)
    light = 0.86 + 0.1 * broad + 0.08 * fine + 0.07 * grain
    color = np.stack([light, light * 0.99, light * 0.965], axis=-1)
    color = blend(color, rgb("#8a7358"), rise(field(size, 6, 34), 0.25, 1.4) * 0.3)
    streaks = rise(field(size, (4, 60), 35), 0.35, 1.2)
    color = blend(color, np.array([0.34, 0.31, 0.27], dtype=np.float32), streaks * 0.25)
    scratch = np.clip(1 - np.abs(field(size, 7, 36, 2)) * 60, 0, 1) * rise(field(size, 5, 37), 0, 0.6)
    return np.clip(blend(color, np.array([0.4, 0.37, 0.33], dtype=np.float32), scratch * 0.4), 0, 1) ** 1.5


def heavens(width=1024, height=512):
    """The sky from the horizon to straight above, bottom to top: clouds, and above them in the picture the stars.

    They are not two colours of one picture, because compression lets colours run into each other.
    """
    random = np.random.default_rng(41)
    v, u = np.mgrid[0:height, 0:width]
    turn, up = u / width * np.pi * 2, (v + 0.5) / height * np.pi / 2
    # Clouds are flat: look at them where the line of sight reaches their height.
    reach = 1 / np.maximum(np.sin(up), 0.07)
    x, y = np.cos(turn) * np.cos(up) * reach, np.sin(turn) * np.cos(up) * reach
    lattice = random.uniform(-1, 1, (64, 64)).astype(np.float32)

    def soft(px, py):
        i, j = np.floor(px).astype(int), np.floor(py).astype(int)
        fx, fy = px - i, py - j
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        at = lambda a, b: lattice[a % 64, b % 64]
        return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy

    clouds, strength, size = np.zeros((height, width)), 1.0, 0.55
    for octave in range(6):
        clouds += strength * soft(x * size + octave * 9.1 + 0.4 * clouds, y * size * 1.6 + octave * 4.7)
        strength *= 0.55
        size *= 2.1
    clouds = rise(clouds, -0.35, 1.15)
    stars = np.zeros((height, width))
    for _ in range(1500):
        # Evenly over the dome, so fewer rows near the top have as many.
        row = int(np.arcsin(random.uniform(0.05, 1)) / (np.pi / 2) * (height - 1))
        stars[row, random.integers(width)] = random.uniform(0.12, 1) ** 2.2
    return np.repeat(np.concatenate([clouds, stars])[..., None], 3, axis=-1)
