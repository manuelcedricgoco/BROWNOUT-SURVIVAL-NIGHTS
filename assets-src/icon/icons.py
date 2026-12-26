"""Makes every icon out of one picture, icon.webp next to this file. Run it with: npm run icons

Phones cut icons into circles and other shapes. Where that can happen, the whole picture is made
smaller, so that the title stays readable, and fades into a dark, soft copy of itself behind it.
"""

import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SITE = ROOT / "client" / "public"
ANDROID = ROOT / "android" / "app" / "src" / "main" / "res"

# Tabs show the icon as large as a letter. There only the face before the moon can be recognised.
FACE = (0.345, 0.085, 0.745, 0.485)  # left, top, right, bottom


def load(path):
    image = bpy.data.images.load(str(path))
    width, height = image.size
    pixels = np.empty(width * height * image.channels, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    # Blender counts rows from the bottom.
    return pixels.reshape(height, width, image.channels)[::-1, :, :3].astype(np.float64)


def weights(size, target):
    """How much each old pixel gives to each new one (Lanczos)."""
    scale = max(size / target, 1)
    centres = (np.arange(target) + 0.5) * size / target - 0.5
    distance = (np.arange(size)[None, :] - centres[:, None]) / scale
    table = np.where(np.abs(distance) < 3, np.sinc(distance) * np.sinc(distance / 3), 0)
    return table / table.sum(axis=1, keepdims=True)


def resize(picture, size):
    height, width = picture.shape[:2]
    rows = np.tensordot(weights(height, size), picture, axes=(1, 0))
    return np.clip(np.einsum("cw,rwk->rck", weights(width, size), rows), 0, 1)


def blur(picture, radius):
    reach = np.arange(-radius * 3, radius * 3 + 1)
    kernel = np.exp(-(reach**2) / (2 * radius**2))
    kernel /= kernel.sum()
    for axis in (0, 1):
        padded = np.pad(picture, [(radius * 3,) * 2 if a == axis else (0, 0) for a in range(3)], "edge")
        picture = np.apply_along_axis(lambda line: np.convolve(line, kernel, "valid"), axis, padded)
    return picture


def crop(picture, box):
    height, width = picture.shape[:2]
    left, top, right, bottom = box
    return picture[round(top * height) : round(bottom * height), round(left * width) : round(right * width)]


def feathered(picture, size, share, edge):
    """The picture in the middle of a square, `share` of its width wide, with edges that fade out."""
    inner = round(size * share / 2) * 2
    start = (size - inner) // 2
    ramp = np.clip((np.minimum(np.arange(inner), np.arange(inner)[::-1]) + 0.5) / (edge * inner), 0, 1)
    ramp = ramp * ramp * (3 - 2 * ramp)
    result = np.zeros((size, size, 4))
    result[start : start + inner, start : start + inner, :3] = resize(picture, inner)
    result[start : start + inner, start : start + inner, 3] = ramp[:, None] * ramp[None, :]
    return result


def backdrop(picture, size):
    return resize(blur(resize(picture, 128), 5), size) * 0.5


def over(top, bottom):
    alpha = top[:, :, 3:]
    return top[:, :, :3] * alpha + bottom * (1 - alpha)


def save(picture, path, quality=None):
    height, width, channels = picture.shape
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, :channels] = picture
    image = bpy.data.images.new(path.stem, width, height, alpha=channels == 4)
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(rgba[::-1].ravel())
    image.file_format = "WEBP" if path.suffix == ".webp" else "PNG"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(filepath=str(path), **({"quality": quality} if quality else {}))
    print(f"{path.relative_to(ROOT)}: {width} x {height}, {path.stat().st_size / 1024:.0f} KB")


def main():
    whole = load(HERE / "icon.webp")
    save(resize(crop(whole, FACE), 96), SITE / "favicon.png")
    for size in (192, 512):
        save(resize(whole, size), SITE / "icons" / f"icon-{size}.png")
    # Android may cut everything outside a circle of 80 percent of the width.
    save(over(feathered(whole, 512, 0.78, 0.06), backdrop(whole, 512)), SITE / "icons" / "icon-maskable-512.png")

    # An app's icon is 108 wide, of which a phone shows at most the middle 72, often as a circle.
    icon = ANDROID / "mipmap-xxxhdpi"
    save(feathered(whole, 432, 66 / 108, 0.06), icon / "ic_launcher_foreground.webp", 90)
    save(backdrop(whole, 432), icon / "ic_launcher_background.webp", 80)
    # On the screen while the site loads. 240 by 240 on a screen that is 360 high.
    save(feathered(whole, 720, 1, 0.1), ANDROID / "drawable-xxhdpi" / "splash.webp", 85)


try:
    main()
except Exception as error:  # Blender would go on as if nothing had happened.
    print(error, file=sys.stderr)
    raise
