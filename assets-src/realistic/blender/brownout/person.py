"""The infected who were people: one body, sculpted, dressed and decayed by the numbers of its kind."""

from dataclasses import dataclass

import numpy as np

from . import sculpt
from .sculpt import Field, mix, noise, rgb

SIDES = (1, -1)

# Joints of a body of 1.75 m that stands with its arms held away, left side. x is mirrored for the right.
JOINTS = {
    "hips": (0.0, 0.0, 0.93),
    "spine": (0.0, 0.005, 1.08),
    "chest": (0.0, 0.01, 1.25),
    "neck": (0.0, 0.015, 1.465),
    "head": (0.0, -0.005, 1.565),
    "crown": (0.0, -0.01, 1.75),
    "shoulder": (0.175, 0.012, 1.395),
    "elbow": (0.345, 0.02, 1.185),
    "wrist": (0.485, -0.02, 0.985),
    "fingers": (0.545, -0.05, 0.86),
    "hip": (0.092, 0.0, 0.905),
    "knee": (0.112, -0.012, 0.495),
    "ankle": (0.12, 0.03, 0.085),
    "toe": (0.135, -0.14, 0.02),
}


@dataclass(frozen=True)
class Look:
    name: str
    skin: str = "#8d8e88"
    shirt: str = "#5d6a72"
    trousers: str = "#3a3c44"
    #: Muscle and fat on top of the bones, in metres.
    bulk: float = 0.0
    belly: float = 0.0
    #: Bare legs below this height, left and right.
    hems: tuple = (0.16, 0.33)
    sleeves: tuple = (0.62, 0.30)
    blood: float = 1.0
    seed: int = 1
    #: Without legs from the knees on.
    crippled: bool = False


def joint(name, side=1):
    x, y, z = JOINTS[name]
    return (x * side, y, z)


def between(a, b, share):
    return tuple(p + (q - p) * share for p, q in zip(a, b))


def shifted(a, x=0.0, y=0.0, z=0.0):
    return (a[0] + x, a[1] + y, a[2] + z)


def body(voxel, look):
    """Skin and bones."""
    f = Field((-0.68, -0.32, -0.02), (0.68, 0.26, 1.80), voxel)
    fat, belly = look.bulk, look.belly
    # Trunk: a ribcage, a hollow waist and a pelvis.
    f.ball((0, 0.012, 1.30), (0.135 + fat, 0.098 + fat * 0.8, 0.165), soft=0.02)
    f.ball((0, 0.012, 1.385), (0.15 + fat, 0.075 + fat * 0.7, 0.075), soft=0.05)
    f.limb((0, 0.012, 1.24), (0, 0.008, 0.97), 0.092 + fat, 0.09 + fat, soft=0.05, flat=0.8, across=(0, 1, 0))
    f.ball((0, 0.012, 0.945), (0.137 + fat * 0.9, 0.096 + fat * 0.7, 0.09), soft=0.05)
    if belly:
        f.ball((0, -0.045 - belly * 0.4, 1.085), (0.13 + belly, 0.10 + belly, 0.15), soft=0.07)
    # Ribs that show, the spine, and collarbones.
    for index in range(6):
        z = 1.365 - index * 0.034
        wide = 0.128 - abs(index - 2.2) * 0.006 + fat
        for side in SIDES:
            f.limb((side * wide, 0.02, z), (side * 0.035, -0.082 - fat * 0.8, z - 0.028), 0.0075, 0.006, soft=0.014)
    for index in range(12):
        f.ball((0, 0.105 + fat * 0.75 - abs(index - 6) * 0.0022, 1.42 - index * 0.036), 0.011, soft=0.014)
    for side in SIDES:
        f.limb((side * 0.02, -0.052, 1.438), (side * 0.155, -0.012, 1.437), 0.011, 0.012, soft=0.018)
        f.ball((side * 0.085, 0.085 + fat * 0.6, 1.33), (0.058, 0.022, 0.085), (0, side * 14, 0), soft=0.03)
    # Neck, with its two cords and the throat.
    f.limb(joint("neck"), (0, 0.004, 1.575), 0.054 + fat * 0.6, 0.049 + fat * 0.5, soft=0.035)
    for side in SIDES:
        f.limb((side * 0.018, -0.045, 1.445), (side * 0.052, 0.012, 1.585), 0.0095, 0.011, soft=0.013)
        f.limb((side * 0.03, 0.04, 1.54), (side * 0.13, 0.03, 1.43), 0.03 + fat, 0.028 + fat, soft=0.045)
    f.ball((0, -0.047, 1.515), 0.012, soft=0.015)
    head(f)
    for side in SIDES:
        arm(f, side, fat)
        leg(f, side, fat, look.crippled)
    return f


def head(f):
    f.ball((0, 0.012, 1.668), (0.0745, 0.094, 0.083), soft=0.01)
    f.ball((0, -0.03, 1.625), (0.058, 0.058, 0.075), soft=0.03)
    # Jaw: hangs open.
    f.limb((0.052, 0.0, 1.592), (0.016, -0.074, 1.532), 0.017, 0.016, soft=0.02)
    f.limb((-0.052, 0.0, 1.592), (-0.016, -0.074, 1.532), 0.017, 0.016, soft=0.02)
    f.ball((0, -0.074, 1.531), (0.023, 0.015, 0.016), soft=0.014)
    f.limb((0, -0.078, 1.607), (0, -0.068, 1.60), 0.026, 0.028, soft=0.02)
    # Brow, cheekbones and nose.
    for side in SIDES:
        f.limb((side * 0.012, -0.082, 1.672), (side * 0.052, -0.058, 1.676), 0.0115, 0.0105, soft=0.012)
        f.limb((side * 0.03, -0.074, 1.625), (side * 0.064, -0.028, 1.634), 0.0125, 0.011, soft=0.013)
        f.ball((side * 0.049, -0.045, 1.588), (0.017, 0.026, 0.024), soft=0.02, carve=True)
        f.ball((side * 0.069, 0.01, 1.70), (0.012, 0.03, 0.03), soft=0.03, carve=True)
        f.ball((side * 0.031, -0.083, 1.65), (0.0185, 0.022, 0.0165), soft=0.009, carve=True)
        f.ball((side * 0.031, -0.0625, 1.65), 0.0142)
        # Ears.
        f.ball((side * 0.077, 0.014, 1.643), (0.0085, 0.02, 0.031), (12, 0, side * 24), soft=0.007)
        f.ball((side * 0.083, 0.008, 1.647), (0.005, 0.011, 0.018), (12, 0, side * 24), soft=0.004, carve=True)
    f.limb((0, -0.084, 1.662), (0, -0.103, 1.622), 0.008, 0.0115, soft=0.012)
    for side in SIDES:
        f.ball((side * 0.0085, -0.1, 1.617), 0.0085, soft=0.007)
        f.ball((side * 0.006, -0.108, 1.611), (0.0042, 0.006, 0.005), soft=0.003, carve=True)
    # The mouth, with teeth in it.
    f.ball((0, -0.092, 1.568), (0.0225, 0.034, 0.0185), soft=0.007, carve=True)
    for index in range(-3, 4):
        x = index * 0.0058
        back = abs(index) ** 2 * 0.0011
        f.block((x, -0.0855 + back, 1.5815), (0.0052, 0.005, 0.0115), rounded=0.001)
        if index not in (-1, 2):
            f.block((x * 0.92, -0.081 + back, 1.5525), (0.005, 0.005, 0.0105), rounded=0.001)


def arm(f, side, fat):
    shoulder, elbow, wrist = (joint(n, side) for n in ("shoulder", "elbow", "wrist"))
    f.ball(shoulder, 0.046 + fat, soft=0.035)
    f.limb(shoulder, elbow, 0.039 + fat, 0.029 + fat * 0.7, soft=0.02)
    f.ball(between(shoulder, elbow, 0.5), 0.037 + fat * 1.2, soft=0.03)
    f.ball(elbow, 0.0315 + fat * 0.6, soft=0.012)
    f.limb(elbow, wrist, 0.0305 + fat * 0.8, 0.0205 + fat * 0.4, soft=0.012, flat=0.85, across=(0, 1, 0))
    f.ball(between(elbow, wrist, 0.25), 0.034 + fat, soft=0.025)
    hand(f, side, 1 + fat * 6)


def hand(f, side, large):
    """Bony, half closed, with long nails."""
    wrist, end = np.array(joint("wrist", side)), np.array(joint("fingers", side))
    down = (end - wrist) / np.linalg.norm(end - wrist)
    # Across the knuckles, and out of the back of the hand.
    across = np.array([0.18 * side, -0.94, 0.28])
    across -= down * np.dot(across, down)
    across /= np.linalg.norm(across)
    back = np.cross(down, across) * side
    middle = wrist + down * 0.052 * large
    f.limb(wrist, middle + down * 0.02, 0.0205 * large, 0.026 * large, soft=0.012, flat=0.62, across=tuple(back))
    for index in range(4):
        root = wrist + down * (0.084 - 0.006 * abs(index - 1.3)) * large + across * (0.029 - index * 0.0185) * large
        f.limb(wrist + down * 0.02, root, 0.009, 0.0105 * large, soft=0.012)
        long = (0.036, 0.041, 0.038, 0.030)[index] * large
        bend = down * 0.93 - back * 0.36
        first = root + bend * long
        second = first + (down * 0.66 - back * 0.75) * long * 0.78
        third = second + (down * 0.35 - back * 0.93) * long * 0.62
        f.limb(root, first, 0.0102 * large, 0.0088 * large, soft=0.006)
        f.limb(first, second, 0.0092 * large, 0.0078 * large, soft=0.003)
        f.limb(second, third, 0.0082 * large, 0.0045 * large, soft=0.003)
    thumb = wrist + down * 0.022 * large + across * 0.026 * large
    knuckle = thumb + (down * 0.62 + across * 0.72 - back * 0.3) * 0.04 * large
    f.limb(thumb, knuckle, 0.013 * large, 0.0105 * large, soft=0.012)
    f.limb(knuckle, knuckle + (down * 0.85 + across * 0.25 - back * 0.46) * 0.038 * large, 0.0102 * large, 0.0055 * large, soft=0.004)


def leg(f, side, fat, crippled):
    hip, knee, ankle = (joint(n, side) for n in ("hip", "knee", "ankle"))
    f.limb(shifted(hip, z=0.01), knee, 0.075 + fat, 0.045 + fat * 0.7, soft=0.045)
    f.ball(between(hip, knee, 0.35), (0.066 + fat, 0.072 + fat, 0.15), soft=0.05)
    f.ball(shifted(knee, y=-0.012), (0.042 + fat * 0.6, 0.043 + fat * 0.6, 0.05), soft=0.02)
    if crippled:
        # Torn off below the knee.
        f.limb(knee, between(knee, ankle, 0.42), 0.043 + fat, 0.028, soft=0.02)
        f.limb(knee, between(knee, ankle, 0.56), 0.013, 0.011, soft=0.004)
        return
    f.limb(knee, ankle, 0.041 + fat * 0.8, 0.026 + fat * 0.4, soft=0.02)
    f.ball(shifted(between(knee, ankle, 0.28), y=0.022), (0.041 + fat, 0.043 + fat, 0.095), soft=0.04)
    toe = joint("toe", side)
    f.ball(shifted(ankle, y=0.02, z=-0.045), (0.029, 0.037, 0.034), soft=0.02)
    f.limb(shifted(ankle, z=-0.02), shifted(toe, x=-0.002 * side, y=0.045, z=0.014), 0.034, 0.026, soft=0.025)
    f.limb(shifted(ankle, y=0.02, z=-0.055), shifted(toe, y=0.04, z=0.003), 0.024, 0.03, soft=0.02, flat=0.8, across=(0, 0, 1))
    for index in range(5):
        across = (index - 1.6) * 0.0165 * side
        root = shifted(toe, x=across, y=0.034 + abs(index - 0.5) * 0.006, z=0.0)
        f.limb(root, shifted(root, y=-0.026 + index * 0.002, z=-0.004), 0.0145 - index * 0.001, 0.0115 - index * 0.001, soft=0.008)


def torn(x, y, z, seed, size=0.06):
    """A ragged edge: how far it moves up or down around the body."""
    angle = np.arctan2(y, x)
    return size * (0.55 * np.sin(angle * 3 + seed) + 0.45 * np.sin(angle * 7 + seed * 2.7) + 0.35 * np.sin(angle * 13 + seed * 1.3))


def clothes(skin, look):
    """A shirt and trousers: the body a little larger, cut off with torn edges."""
    x, y, z = skin.points()
    whole_x = np.broadcast_to(x, skin.shape)
    shirt, trousers = skin.like(), skin.like()
    # Cloth does not follow every hollow of the body.
    loose = skin.like()
    fat = look.bulk
    loose.ball((0, 0.01, 1.29), (0.158 + fat, 0.118 + fat, 0.2), soft=0.03)
    loose.limb((0, 0.01, 1.2), (0, 0.008, 0.97), 0.135 + fat, 0.147 + fat, soft=0.05, flat=0.78, across=(0, 1, 0))
    if look.belly:
        loose.ball((0, -0.05 - look.belly * 0.4, 1.085), (0.14 + look.belly, 0.112 + look.belly, 0.165), soft=0.06)
    for side in SIDES:
        a, b = joint("shoulder", side), joint("elbow", side)
        loose.limb((side * 0.12, 0.012, 1.405), a, 0.062 + fat, 0.063 + fat, soft=0.03)
        loose.limb(a, b, 0.062 + fat, 0.056 + fat, soft=0.03)
    cloth = np.minimum(skin.values - 0.009, loose.values)
    low = 0.90 + torn(x, y, z, look.seed)
    collar = 1.452 + 0.05 * np.clip(y * 8, -1, 1)
    cut = np.maximum(low - z, z - collar - 0.35 * np.clip(np.abs(x) - 0.05, 0, 0.1))
    for side, length in zip(SIDES, look.sleeves):
        a, b = np.array(joint("shoulder", side)), np.array(joint("elbow", side))
        way = b - a
        along = ((x - a[0]) * way[0] + (y - a[1]) * way[1] + (z - a[2]) * way[2]) / np.dot(way, way)
        ragged = 0.10 * np.sin(np.arctan2(y - 0.015, z - 1.3) * 5 + look.seed + side)
        beyond = (along - length - ragged) * 0.27
        cut = np.where(whole_x * side > 0.13, np.maximum(cut, beyond), cut)
    # A tear over the ribs, and one on the back.
    tear = _tear(x, y, z, (-0.075, -0.11, 1.245), (0.05, 0.09, 0.075), look.seed)
    tear = np.minimum(tear, _tear(x, y, z, (0.06, 0.14, 1.3), (0.045, 0.07, 0.1), look.seed + 3))
    shirt.values = np.maximum(np.maximum(cloth, cut), -tear)

    loose = skin.like()
    loose.ball((0, 0.012, 0.94), (0.15 + fat, 0.115 + fat, 0.1), soft=0.04)
    for side in SIDES:
        hip, knee, ankle = (joint(n, side) for n in ("hip", "knee", "ankle"))
        loose.limb(hip, knee, 0.092 + fat, 0.069 + fat, soft=0.03)
        loose.limb(knee, ankle, 0.069 + fat, 0.063 + fat * 0.5, soft=0.02)
    cloth = np.minimum(skin.values - 0.007, loose.values)
    hem = np.where(whole_x > 0, look.hems[0] + torn(x - 0.11, y, z, look.seed + 5, 0.05), look.hems[1] + torn(x + 0.11, y, z, look.seed + 9, 0.05))
    if look.crippled:
        hem = hem * 0 + 0.40 + torn(np.abs(x) - 0.11, y, z, look.seed, 0.05)
    cut = np.maximum(hem - z, z - 0.985)
    tear = _tear(x, y, z, (-0.115, -0.08, 0.53), (0.04, 0.05, 0.055), look.seed + 6)
    trousers.values = np.maximum(np.maximum(cloth, cut), -tear)
    return shirt, trousers


def _tear(x, y, z, at, size, seed):
    away = np.sqrt(((x - at[0]) / size[0]) ** 2 + ((y - at[1]) / size[1]) ** 2 + ((z - at[2]) / size[2]) ** 2)
    ragged = 0.22 * np.sin(z * 160 + seed) + 0.18 * np.sin(x * 140 + seed * 2)
    return (away - 1 + ragged) * min(size)


def sculpted(look, voxel):
    """The detailed body with its colours."""
    skin = body(voxel, look)
    shirt, trousers = clothes(skin, look)
    whole = skin.like()
    whole.values = np.minimum(np.minimum(skin.values, shirt.values), trousers.values)
    thing = whole.mesh(look.name + "-detailed")
    at = sculpt.places_of(thing)
    layers = np.stack([skin.sample(at), shirt.sample(at), trousers.sample(at)])
    kind = np.argmin(layers, axis=0)
    colors, relief = _surface(at, sculpt.normals_of(thing), kind, layers, look)
    sculpt.push(thing, relief)
    sculpt.paint(thing, colors)
    return thing


def _near(at, place, radius):
    return np.clip(1 - np.linalg.norm(at - np.array(place), axis=1) / radius, 0, 1)


def _surface(at, normal, kind, layers, look):
    seed = look.seed
    x, y, z = at.T
    broad, fine, grain = noise(at, 0.11, seed), noise(at, 0.028, seed + 1), noise(at, 0.007, seed + 2, 2)
    # Skin: grey, blotched with bruises, veins and the pools of blood that no longer moves.
    skin = mix(rgb(look.skin), rgb("#5d5a57"), np.clip(broad * 0.9, 0, 1))
    skin = mix(skin, rgb("#a39d8c"), np.clip(-broad * 0.7, 0, 1))
    skin = mix(skin, rgb("#4f3c44"), np.clip(noise(at, 0.06, seed + 3) - 0.35, 0, 1) * 1.1)
    veins = np.clip(1 - np.abs(noise(at, 0.045, seed + 4, 2)) * 16, 0, 1) * np.clip(broad + 0.6, 0, 1)
    skin = mix(skin, rgb("#3d3f49"), veins * 0.5)
    skin = skin * (1 + 0.22 * fine + 0.12 * grain)[:, None]
    relief = 0.0011 * fine + 0.0007 * grain + 0.0009 * veins
    # Dirt on hands and feet.
    dirty = np.clip((0.2 - z) / 0.2, 0, 1) + np.clip((np.abs(x) - 0.45) / 0.09, 0, 1)
    skin = mix(skin, rgb("#2e261d"), dirty * np.clip(0.2 + 0.55 * fine, 0, 1))

    # Clothes: faded, stained by sweat, mud and rain, with folds.
    folds = noise(at * np.array([1, 1, 0.45]), 0.05, seed + 5, 2)
    pulled = noise(at @ np.array([[0.8, 0, 0.6], [0, 1, 0], [-0.6, 0, 0.8]]) * np.array([1, 1, 0.3]), 0.035, seed + 6, 2)
    weave = np.sin(x * 1500) * np.sin(z * 1500)
    for index, shade in ((1, look.shirt), (2, look.trousers)):
        cloth = rgb(shade) * (1 + 0.5 * folds + 0.2 * fine + 0.14 * grain)[:, None]
        cloth = mix(cloth, rgb("#4d4436"), np.clip(noise(at, 0.16, seed + 7 + index) + 0.15, 0, 1) * 0.65)
        cloth = mix(cloth, rgb("#2b241b"), np.clip((0.75 - z) / 0.65, 0, 1) * np.clip(0.55 + 0.6 * fine, 0, 1))
        # Pale, frayed edges.
        frayed = np.clip(1 - (layers[0] - layers[index]) / 0.004, 0, 1)
        cloth = mix(cloth, rgb("#8f8a7c"), frayed * 0.25)
        skin = np.where((kind == index)[:, None], cloth, skin)
        relief = np.where(kind == index, 0.0042 * folds + 0.0028 * pulled + 0.0008 * fine + 0.00025 * weave, relief)
    # A placket, and a belt.
    front = (kind == 1) & (y < 0) & (np.abs(x) < 0.014)
    relief = np.where(front, relief + 0.0025, relief)
    belt = (kind == 2) & (z > 0.945)
    skin = np.where(belt[:, None], rgb("#241a12") * (1 + 0.4 * fine)[:, None], skin)
    relief = np.where(belt, 0.003, relief)

    # Blood: around the mouth, down the chest, on the hands and at the wounds.
    chin = np.clip(1 - np.hypot(x / 0.055, (z - 1.53) / 0.075), 0, 1) * (y < -0.03)
    bib = np.clip(1 - np.hypot((x + 0.01) / 0.13, (z - 1.34) / 0.19), 0, 1) * (y < 0)
    runs = np.clip(noise(at * np.array([1, 1, 0.16]), 0.022, seed + 11, 2) + 0.35, 0, 1)
    hands = np.clip((np.abs(x) - 0.44) / 0.07, 0, 1) * np.clip(noise(at, 0.05, seed + 12) - 0.05, 0, 1)
    wound = _near(at, (-0.075, -0.1, 1.245), 0.085) + _near(at, (0.12, -0.05, 0.62), 0.09) + _near(at, (0.05, 0.02, 1.49), 0.06)
    red = look.blood * np.clip(chin * 2.2 * (0.55 + runs) + bib * 1.9 * runs + hands * 0.8 + wound * 1.5 * (0.6 + 0.6 * fine), 0, 1)
    if look.crippled:
        red = np.maximum(red, np.clip((0.42 - z) / 0.09, 0, 1))
    skin = mix(skin, mix(rgb("#4a0f0b"), rgb("#1d0706"), np.clip(0.5 + broad, 0, 1)), red * 0.93)
    relief = relief + 0.0012 * red * fine

    # Face: hollow eyes, cracked lips, teeth. Hair that is falling out.
    front = y < -0.02
    for side in SIDES:
        socket = _near(at, (side * 0.031, -0.078, 1.65), 0.036)
        skin = mix(skin, rgb("#1f1315"), np.clip(socket * 1.7, 0, 0.9) * front)
        eye = np.linalg.norm(at - np.array((side * 0.031, -0.0625, 1.65)), axis=1)
        ball = np.clip((0.0158 - eye) / 0.0007, 0, 1) * (y < -0.066)
        iris = np.hypot(x - side * 0.031, z - 1.65)
        look_at = mix(rgb("#cfc5a8"), rgb("#8b2018"), np.clip(0.35 + noise(at, 0.004, seed + 13), 0, 1))
        look_at = mix(look_at, rgb("#d8d2c0"), np.clip((0.0068 - iris) / 0.001, 0, 1))
        look_at = mix(look_at, rgb("#0c0606"), np.clip((0.0026 - iris) / 0.0008, 0, 1))
        skin = mix(skin, look_at, ball)
        relief = relief * (1 - ball)
    inside = np.clip(1 - np.linalg.norm((at - np.array((0, -0.066, 1.567))) / np.array((0.027, 0.032, 0.026)), axis=1), 0, 1)
    skin = mix(skin, rgb("#120404"), np.clip(inside * 4, 0, 1))
    upper = (np.abs(x) < 0.0205) & (y < -0.072) & (y > -0.0885) & (np.abs(z - 1.5795) < 0.0066)
    lower = (np.abs(x) < 0.019) & (y < -0.069) & (y > -0.0835) & (np.abs(z - 1.5535) < 0.0055)
    teeth = rgb("#b3a27c") * (1 + 0.4 * fine)[:, None]
    skin = np.where((upper | lower)[:, None], teeth, skin)
    # The edge of the hair climbs from the neck over the ears to the forehead.
    edge = 1.698 - np.clip((y + 0.045) * 1.1, -0.02, 0.115)
    scalp = np.clip((z - edge) / 0.012, 0, 1) * np.clip(0.95 + 1.5 * noise(at, 0.045, seed + 14), 0, 1)
    strands = noise(at * np.array([1, 0.3, 0.3]), 0.0055, seed + 15, 2)
    hair = rgb("#15110e") * (1 + 0.8 * strands)[:, None]
    skin = mix(skin, hair, scalp * 0.94)
    relief = relief + scalp * (0.007 + 0.005 * strands)
    return skin, relief


def detail(at):
    """Where triangles are worth most: the face and the hands."""
    face = np.clip((at[:, 2] - 1.49) / 0.04, 0, 1) * np.where(at[:, 1] < 0.03, 1, 0.45)
    hands = np.clip((np.abs(at[:, 0]) - 0.46) / 0.02, 0, 1)
    return np.maximum(face, hands) * 0.9


def enlarge(at):
    """Gives the face and the hands more of the texture."""
    moved = at.copy()
    face = np.clip((at[:, 2] - 1.5) / 0.03, 0, 1)[:, None]
    moved = moved + (at - np.array((0, 0, 1.5))) * face * 1.1
    hands = np.clip((np.abs(at[:, 0]) - 0.47) / 0.02, 0, 1)[:, None]
    middle = np.array(joint("wrist")) * np.stack([np.sign(at[:, 0]), np.ones(len(at)), np.ones(len(at))], axis=1)
    return moved + (at - middle) * hands * 0.7
