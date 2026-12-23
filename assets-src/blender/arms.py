"""The player's own arms, one set for each way of holding something."""

import numpy as np

from brownout import held, sculpt, studio
from brownout.sculpt import mix, noise, rgb

SKIN, SLEEVE = "#9c6b48", "#4a5560"


def way(a, b):
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    return (b - a) / np.linalg.norm(b - a)


class Arm:
    """Draws one arm. `place` moves points of the hand to where the hand is."""

    def __init__(self, layers, place=lambda p: p, mirrored=False):
        self.g = layers
        self.place = (lambda p: place((-p[0], p[1], p[2]))) if mirrored else place
        self.nails = []

    def rod(self, a, b, thick, end=None, soft=0.0, **more):
        self.g.rod("skin", self.place(a), self.place(b), thick, end, soft, **more)

    def finger(self, points, thick):
        """From the knuckle over the joints to the tip."""
        for index, (a, b) in enumerate(zip(points, points[1:])):
            start, end = thick * (1 - index * 0.07), thick * (0.93 - index * 0.07)
            self.rod(a, b, start, end, soft=0.0022 if index else 0.006)
            # Joints are a little thicker than what is between them.
            self.rod(b, b, end * 1.04, soft=0.003)
        last, before = np.array(points[-1], dtype=float), np.array(points[-2], dtype=float)
        self.nails.append((np.array(held.at(*self.place(tuple(last)))), thick))

    def forearm(self, wrist, elbow, cuff=0.4, thick=0.027):
        """`wrist` moves with the hand, `elbow` is where it really is. The sleeve is rolled up to `cuff`."""
        g, wrist, elbow = self.g, np.array(self.place(wrist), dtype=float), np.array(elbow, dtype=float)
        along = elbow - wrist
        g.rod("skin", wrist, wrist + along * 0.35, thick, thick * 1.35, soft=0.014, flat=0.8, across=(1, 0, 0))
        g.rod("skin", wrist + along * 0.35, elbow, thick * 1.35, thick * 1.6, soft=0.01)
        start = wrist + along * cuff
        g.rod("sleeve", start, elbow, thick * 1.75, thick * 2.15)
        # The roll of cloth at its end, in two folds.
        unit = along / np.linalg.norm(along)
        for shift, size in ((0.0, 1.95), (0.02, 2.0)):
            g.tube("sleeve", start + unit * (shift - 0.011), start + unit * (shift + 0.011), thick * size, soft=0.008)
        g.tube("sleeve", start - unit * 0.03, start - unit * 0.002, thick * 1.62, carve=True)


def around_handle(arm, thick, elbow, palm=(0.030, -0.062, -0.098)):
    """A fist around something that runs along z, with the thumb towards the front."""
    r = thick + 0.0095
    spots = [-0.034, -0.0545, -0.0745, -0.093]
    for index, z in enumerate(spots):
        t = (0.0104, 0.0108, 0.0102, 0.0088)[index]
        knuckle = (r * 1.05 + 0.007, r * 0.55, z - 0.003)
        arm.finger([knuckle, (r * 0.12, r * 1.12, z), (-r * 0.98, r * 0.18, z + 0.001), (-r * 0.5, -r * 0.88, z + 0.002)], t)
        arm.rod(palm, knuckle, 0.0165, 0.0118, soft=0.012)
        arm.rod((r * 1.05, -r * 0.5, z), knuckle, 0.012, 0.011, soft=0.01)
    # The ball of the thumb, and the thumb over the fingers.
    arm.rod((0.022, -0.045, -0.075), (0.012, -r * 1.25, -0.038), 0.0175, 0.0135, soft=0.014)
    arm.finger([(0.010, -r * 1.25, -0.036), (-r * 0.72, -r * 1.12, -0.014), (-r * 1.32, -r * 0.05, -0.012)], 0.0118)
    arm.rod(palm, (0.036, -0.082, -0.128), 0.024, 0.0245, soft=0.014)
    arm.forearm((0.036, -0.082, -0.128), elbow)


def around_grip(arm, elbow, trigger=(0.011, -0.006, 0.024), wide=0.0135):
    """The right hand on a pistol grip whose top is at the origin, one finger on the trigger."""
    lean = 0.27
    for index, y in enumerate((-0.026, -0.046, -0.0645)):
        z = lean * y
        t = (0.0106, 0.0102, 0.009)[index]
        side = wide + 0.0085
        knuckle = (side + 0.007, y + 0.004, z - 0.045)
        arm.finger([knuckle, (side + 0.001, y, z - 0.004), (0.003, y - 0.001, z + 0.0125), (-side + 0.001, y - 0.001, z - 0.0035), (-side, y - 0.002, z - 0.019)], t)
        arm.rod((0.012, -0.072, -0.107), knuckle, 0.0165, 0.012, soft=0.012)
    first = (wide + 0.0145, -0.004, -0.046)
    arm.finger([first, (wide + 0.0105, -0.005, -0.008), (wide + 0.003, -0.007, 0.012), trigger], 0.0104)
    arm.rod((0.012, -0.066, -0.104), first, 0.0165, 0.012, soft=0.012)
    # The web between thumb and finger sits right under the hammer.
    arm.rod((0.012, -0.004, -0.060), (-0.012, -0.004, -0.062), 0.013, 0.0125, soft=0.012)
    arm.rod((-0.004, -0.055, -0.092), (-0.014, -0.006, -0.062), 0.0185, 0.0135, soft=0.014)
    arm.finger([(-0.0165, -0.004, -0.058), (-wide - 0.0125, 0.005, -0.028), (-wide - 0.0105, 0.008, 0.0)], 0.0112)
    arm.rod((0.012, -0.066, -0.100), (0.013, -0.088, -0.13), 0.0235, 0.0245, soft=0.016)
    arm.forearm((0.013, -0.088, -0.13), elbow)


def under_barrel(arm, elbow, z=0.2, y=-0.004, thick=0.0225):
    """The left hand under the front of a long gun."""
    r = thick + 0.009
    for index in range(4):
        here = z + 0.033 - index * 0.0205
        t = (0.0104, 0.0108, 0.0102, 0.0088)[index]
        knuckle = (r * 0.42, y - r * 1.18, here - 0.004)
        arm.finger([knuckle, (r * 1.08, y - r * 0.5, here), (r * 0.98, y + r * 0.38, here + 0.001), (r * 0.62, y + r * 0.86, here + 0.002)], t)
        arm.rod((-0.03, y - r * 1.35, z - 0.045), knuckle, 0.0165, 0.012, soft=0.012)
    arm.rod((-0.022, y - r * 1.25, z - 0.03), (-r * 0.75, y - r * 0.85, z + 0.004), 0.017, 0.0125, soft=0.014)
    arm.finger([(-r * 0.8, y - r * 0.8, z + 0.004), (-r * 1.1, y - r * 0.02, z + 0.02), (-r * 0.85, y + r * 0.62, z + 0.034)], 0.0115)
    wrist = (-0.045, y - r * 1.6, z - 0.075)
    arm.rod((-0.03, y - r * 1.35, z - 0.045), wrist, 0.0225, 0.0245, soft=0.014)
    arm.forearm(wrist, elbow)


def surface(nails):
    def paint(kind, places, normal, edge):
        broad, fine, grain = noise(places, 0.04, 3), noise(places, 0.011, 4), noise(places, 0.0022, 5, 2)
        if kind == "sleeve":
            folds = noise(places * np.array([1, 0.55, 1]), 0.022, 6, 2)
            weave = np.sin(places[:, 0] * 2600) * np.sin(places[:, 1] * 2600)
            color = rgb(SLEEVE) * (1 + 0.35 * folds + 0.15 * fine + 0.05 * weave)[:, None]
            color = mix(color, rgb("#3a3024"), np.clip(noise(places, 0.05, 7) - 0.05, 0, 1) * 0.9)
            color = mix(color, rgb("#8c949b"), np.clip(edge - 0.35, 0, 1) * 0.4)
            return color, 0.0026 * folds + 0.0008 * fine
        color = mix(rgb(SKIN), rgb("#7c4c33"), np.clip(0.4 * broad + 0.3 * fine, 0, 1))
        # Reddish knuckles and paler tips, veins, dirt and a few scratches.
        color = mix(color, rgb("#a4583f"), np.clip(edge - 0.2, 0, 1) * 0.5)
        color = color * (1 + 0.1 * grain)[:, None]
        color = mix(color, rgb("#2d2118"), np.clip(noise(places, 0.035, 8) + 0.3 * grain - 0.1, 0, 1) * 0.5)
        scratch = np.clip(1 - np.abs(noise(places, 0.03, 9, 1) - 0.42) * 45, 0, 1)
        color = mix(color, rgb("#5b1a12"), scratch * 0.7)
        veins = np.clip(1 - np.abs(noise(places, 0.032, 10, 1)) * 11, 0, 1)
        creases = np.clip(1 - np.abs(noise(places, 0.008, 11, 1)) * 5, 0, 1)
        return color, 0.0007 * veins - 0.0004 * creases + 0.0001 * grain
    return paint


def finish(name, layers, nails, count):
    detailed = layers.build(name, surface(nails))
    arms = held.finish(detailed, name, count, 512, 0.78, 0.0, reach=0.008)
    studio.export(f"characters/{name}.glb", (arms,))


def turned(degrees, move=(0, 0, 0)):
    """Points the front of a hand upwards, then moves it."""
    c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
    return lambda p: (p[0] + move[0], p[1] * c + p[2] * s + move[1], -p[1] * s + p[2] * c + move[2])


def handle():
    layers = held.Layers((-0.06, -0.33, -0.46), (0.17, 0.05, 0.03), 0.0016)
    arm = Arm(layers)
    around_handle(arm, 0.016, (0.115, -0.27, -0.42))
    finish("arms-handle", layers, arm.nails, 2200)


def pistol():
    layers = held.Layers((-0.06, -0.40, -0.52), (0.17, 0.04, 0.05), 0.0016)
    arm = Arm(layers, lambda p: (p[0], p[1] - 0.004, p[2] - 0.026))
    around_grip(arm, (0.10, -0.33, -0.47))
    finish("arms-pistol", layers, arm.nails, 2200)


def long_gun():
    layers = held.Layers((-0.29, -0.42, -0.62), (0.17, 0.05, 0.26), 0.002)
    right = Arm(layers, lambda p: (p[0], p[1] - 0.008, p[2] - 0.128))
    around_grip(right, (0.10, -0.33, -0.57), trigger=(0.010, -0.018, 0.05), wide=0.0165)
    left = Arm(layers)
    under_barrel(left, (-0.23, -0.35, -0.12))
    finish("arms-long", layers, right.nails + left.nails, 3400)


def bottle():
    layers = held.Layers((-0.09, -0.36, -0.42), (0.17, 0.13, 0.13), 0.0018)
    arm = Arm(layers, turned(90, (0.0, 0.072, 0.0)))
    around_handle(arm, 0.0365, (0.115, -0.29, -0.36), palm=(0.05, -0.078, -0.098))
    finish("arms-bottle", layers, arm.nails, 2200)


def fists():
    layers = held.Layers((-0.52, -0.36, -0.42), (0.17, 0.09, 0.13), 0.002)
    right = Arm(layers, turned(62, (0.0, 0.02, 0.0)))
    around_handle(right, 0.006, (0.10, -0.29, -0.34))
    left = Arm(layers, turned(62, (-0.36, 0.02, 0.06)), mirrored=True)
    around_handle(left, 0.006, (-0.46, -0.29, -0.28))
    finish("arms-fists", layers, right.nails + left.nails, 3600)


VIEWS = {
    "bottle": (bottle, (0.02, -0.03, -0.05), 0.75),
    "handle": (handle, (0.02, -0.04, -0.1), 0.75),
    "pistol": (pistol, (0.02, -0.05, -0.1), 0.75),
    "long": (long_gun, (0, -0.05, -0.05), 1.3),
    "fists": (fists, (-0.18, -0.03, -0.05), 1.3),
}


def build(only=None):
    for name, (make, look, distance) in VIEWS.items():
        if only and name != only:
            continue
        studio.start()
        make()
        studio.picture(f"arms-{name}-a", held.at(*look), distance, angle=205, height=0.45, size=(420, 420))
        studio.picture(f"arms-{name}-b", held.at(*look), distance, angle=60, height=0.3, size=(420, 420))
