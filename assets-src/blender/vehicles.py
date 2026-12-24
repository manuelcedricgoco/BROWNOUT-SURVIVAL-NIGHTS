"""`vehicles:drivable`, which players sit in, and `vehicles:wrecks`, which block the streets. The front looks to +z.

They are the one thing in the game that is not made of blocks: their bodies are rounded, their wheels round, and their windscreens
slant. That is only how they look; what is bumped into are the plain shapes in shared.
"""

import math

from blocky.kit import Kit, Piece, shade
from blocky.town import build_kits, slope

STEEL = "#b9c1c5"
CHROME = "#dfe6e8"
DARK = "#2a2c2e"
SEAT = "#4a3a32"
SIDES = (-1, 1)


def build(only=None):
    if only in (None, "drivable"):
        drivable()
    build_kits({"vehicles/wrecks": WRECKS}, only)


def drivable():
    """Riders look out of them, so there is no glass, and nothing in front of the eyes of a seat."""
    kit = Kit("vehicles/drivable")
    for name, draw in (("tricycle", tricycle), ("motorcycle", motorcycle), ("policeCar", police_car), ("sportsCar", sports_car)):
        body = Piece(name, density=30)
        draw(body)
        kit.add(body, ao=0.5, reach=0.4, ground=True)
    for name, wide, high, spokes in (("tricycleWheel", 0.12, 0.56, True), ("motorcycleWheel", 0.14, 0.6, True), ("policeCarWheel", 0.22, 0.64, False), ("sportsCarWheel", 0.24, 0.66, False)):
        tyre = Piece(name, density=60)
        wheel(tyre, wide, high, spokes)
        kit.add(tyre, ao=0.3, reach=0.1)
    kit.export()


def wheel(p, wide, high, spokes=False, x=0, y=0, z=0, turn=0, seen=SIDES):
    """Around the x axis. `seen` are the sides from which it can be looked at."""
    with p.moved(x, y, z, (turn, 0, 0)):
        p.barrel("tyre", "#5a5a5c", high, wide, axis="x", bevel=wide * 0.2, ends=[-s for s in seen])
        rim = high * 0.36
        angles = [2 * math.pi * (i + 0.5) / 16 for i in range(16)]
        for s in seen:
            edge = [(s * (wide / 2 + 0.004), math.sin(a) * rim, math.cos(a) * rim) for a in angles]
            p.disc("wheel-spokes" if spokes else "wheel", "#ffffff", edge, (s, 0, 0), uv=[(0.5 + math.cos(a) / 2, 0.5 - math.sin(a) / 2) for a in angles])
            p.barrel("metal", "#d5dadc", high * 0.15, 0.04, (s * (wide / 2 + 0.01), 0, 0), axis="x", sides=8, ends=(-s,))


def lamp(p, x, y, z, wide, color="#ffffff", ring=CHROME, deep=0.06, end=1, tile="lamp", material="glow"):
    """A round one with its rim, looking ahead or back."""
    p.barrel("chrome" if ring == CHROME else "rough", ring, wide * 1.22, deep, (x, y, z), axis="z", ends=(-end,))
    angles = [2 * math.pi * (i + 0.5) / 16 for i in range(16)]
    edge = [(x + math.cos(a) * wide / 2, y + math.sin(a) * wide / 2, z + end * (deep / 2 + 0.005)) for a in angles]
    p.disc(tile, color, edge, (0, 0, end), uv=[(0.5 + math.cos(a) / 2, 0.5 - math.sin(a) / 2) for a in angles], material=material)


def mudguard(p, color, x, z, high, wide, start=20, end=165):
    p.arc("metal", color, (x, high / 2 + 0.02, z), high / 2 + 0.03, wide, start, end, steps=7, thick=0.022)


def arch(p, x, z, high, color, low=0.2):
    """A dark wheel arch with a lip, on the side at x. The wheel looks as if it were inside."""
    s, radius, middle = (1 if x > 0 else -1), high * 0.6, high / 2
    down = math.degrees(math.asin(min(0.9, (middle - low) / radius)))
    angles = [math.radians(-down + (180 + 2 * down) * i / 10) for i in range(11)]
    p.disc("plain", "#141516", [(x, middle + math.sin(a) * radius, z + math.cos(a) * radius) for a in angles], (s, 0, 0))
    p.arc("metal", shade(color, 0.85), (x, middle, z), radius, 0.035, -down, 180 + down, steps=10, thick=0.035)


def bike(p, color, x):
    dark = shade(color, 0.72)
    # Engine with its cylinder, and frame.
    p.soft("metal", "#7d868b", (0.24, 0.22, 0.36), (x, 0.4, 0.06), bevel=0.06).barrel("metal", "#a3adb1", 0.2, 0.3, (x, 0.4, 0.1), axis="x", sides=10)
    for i in range(4):
        p.box("metal", "#8d979c", (0.26 - i * 0.02, 0.02, 0.25 - i * 0.02), (x, 0.53 + i * 0.035, 0.12))
    p.rod("metal", DARK, (x, 0.66, 0.5), (x, 0.32, 0.25), 0.05).rod("metal", DARK, (x, 0.72, -0.05), (x, 0.34, -0.55), 0.05).rod("metal", DARK, (x, 0.34, -0.15), (x, 0.32, -0.72), 0.05)
    # The tank like a drop, seat and side covers.
    p.hull("metal", color, 0.3, ((0.04, 0.68), (0.03, 0.76), (0.14, 0.83), (0.32, 0.875), (0.47, 0.85), (0.54, 0.78), (0.52, 0.69), (0.3, 0.66)), (x, 0, 0), bevel=0.075)
    p.soft("plain", "#efe6d0", (0.306, 0.035, 0.24), (x, 0.755, 0.29), bevel=0.012).barrel("chrome", CHROME, 0.08, 0.02, (x, 0.885, 0.34), sides=10)
    p.hull("leather", SEAT, 0.27, ((-0.86, 0.66), (-0.88, 0.75), (-0.8, 0.785), (-0.45, 0.75), (-0.1, 0.735), (0.05, 0.75), (0.06, 0.66)), (x, 0, 0), bevel=0.045)
    p.hull("metal", dark, 0.23, ((-0.46, 0.63), (-0.42, 0.52), (-0.2, 0.46), (-0.13, 0.52), (-0.13, 0.66), (-0.4, 0.67)), (x, 0, 0), bevel=0.03)
    # Exhaust, fork, handlebar with levers and mirrors, dials and lamp.
    p.barrel("chrome", CHROME, 0.085, 0.72, (x + 0.17, 0.34, -0.45), axis="z", sides=10, bevel=0.012).rod("chrome", CHROME, (x + 0.15, 0.36, -0.1), (x + 0.1, 0.42, 0.24), 0.045)
    for s in SIDES:
        p.rod("chrome", CHROME, (x + s * 0.09, 0.98, 0.56), (x + s * 0.09, 0.32, 0.8), 0.04)
        p.barrel("rough", "#26282a", 0.045, 0.13, (x + s * 0.3, 1.02, 0.47), axis="x", sides=8).rod("metal", STEEL, (x + s * 0.17, 1.02, 0.53), (x + s * 0.34, 1.02, 0.55), 0.016)
        p.rod("metal", DARK, (x + s * 0.24, 1.03, 0.5), (x + s * 0.3, 1.13, 0.52), 0.015).barrel("rough", DARK, 0.085, 0.025, (x + s * 0.31, 1.13, 0.52), axis="z", sides=10).barrel("plain", "#9fc0d0", 0.07, 0.01, (x + s * 0.31, 1.13, 0.506), axis="z", sides=10)
        p.rod("rust", "#ffffff", (x + s * 0.12, 0.62, -0.55), (x + s * 0.11, 0.34, -0.72), 0.05)
        p.box("rough", DARK, (0.12, 0.035, 0.08), (x + s * 0.18, 0.31, 0.02))
    p.barrel("metal", STEEL, 0.035, 0.44, (x, 1.01, 0.51), axis="x", sides=8)
    with p.moved(x, 0.98, 0.6, (30, 0, 0)):
        p.barrel("metal", DARK, 0.13, 0.05, sides=12, face="gauge")
    p.barrel("metal", color, 0.13, 0.12, (x, 0.9, 0.7), axis="z", top=0.19)
    lamp(p, x, 0.9, 0.765, 0.145, deep=0.035)


def tricycle(p):
    """A motorcycle with a sidecar and one roof, painted the way its owner liked."""
    yellow, green, red = "#e6b83a", "#3f8f68", "#c2492f"
    x = -0.42
    bike(p, red, x)
    mudguard(p, red, x, 0.85, 0.56, 0.16)
    mudguard(p, red, x, -0.85, 0.56, 0.16)
    p.box("metal", STEEL, (0.42, 0.03, 0.42), (x, 0.77, -1.05))
    for s in SIDES:
        p.box("metal", STEEL, (0.03, 0.03, 0.42), (x + s * 0.2, 0.86, -1.05)).box("metal", STEEL, (0.02, 0.09, 0.02), (x + s * 0.2, 0.82, -1.24)).box("metal", STEEL, (0.02, 0.09, 0.02), (x + s * 0.2, 0.82, -0.86))
    lamp(p, x, 0.68, -1.25, 0.09, "#ff4a34", end=-1, deep=0.04)
    # The sidecar has a nose like a boat.
    p.soft("metal-plate", "#5d6468", (0.84, 0.07, 1.72), (0.4, 0.34, 0.08), bevel=0.02).box("grate", "#a3adb1", (0.7, 0.012, 0.9), (0.4, 0.382, 0.35))
    nose = ((0.36, 0.9), (0.44, 1.0), (0.54, 1.06), (0.65, 1.075), (0.76, 1.04), (0.87, 0.95))
    p.sheet("metal", (green, green, red, yellow, green), 0.84, nose, (0.4, 0, 0), thick=0.04)
    p.barrel("chrome", CHROME, 0.05, 0.86, (0.4, 0.89, 0.93), axis="x", sides=8)
    for s in SIDES:
        # Its cheeks.
        cheek = [(0.4 + s * 0.42, y, z) for y, z in ((0.36, 0.88), *nose, (0.87, 0.85))]
        p.disc("metal", green, cheek, (s, 0, 0)).disc("metal", shade(green, 0.8), cheek, (-s, 0, 0))
        lamp(p, 0.4 + s * 0.31, 0.6, 1.08, 0.1, "#ffb84a", deep=0.05)
    p.box("plate", "#ffffff", (0.32, 0.11, 0.012), (0.4, 0.5, 1.062), turn=(-18, 0, 0), fit=("front",))
    p.soft("metal", green, (0.05, 0.42, 0.95), (0.81, 0.58, 0.42), bevel=0.02).box("metal", yellow, (0.06, 0.1, 0.95), (0.81, 0.66, 0.42)).box("metal", red, (0.062, 0.05, 0.95), (0.81, 0.56, 0.42)).barrel("chrome", CHROME, 0.05, 0.97, (0.81, 0.81, 0.42), axis="z", sides=8)
    p.hull("metal", green, 0.84, ((-0.79, 0.34), (-0.79, 0.98), (-0.775, 1.05), (-0.735, 1.05), (-0.735, 0.34)), (0.4, 0, 0), bevel=0.02).box("stripes-jeep", "#ffffff", (0.76, 0.2, 0.01), (0.4, 0.82, -0.795), fit=("back",)).box("plate", "#ffffff", (0.3, 0.1, 0.01), (0.4, 0.5, -0.795), fit=("back",))
    p.soft("leather", "#a8382c", (0.74, 0.13, 0.46), (0.4, 0.44, -0.45), bevel=0.045).soft("leather", "#a8382c", (0.74, 0.44, 0.11), (0.4, 0.78, -0.68), bevel=0.045).box("leather", "#8a2a20", (0.72, 0.05, 0.44), (0.4, 0.38, -0.45))
    # The roof bends down at both ends, on posts, with its fringe and name.
    p.sheet("corrugated", "#e6e0cc", 1.66, ((1.925, -1.07), (1.95, -0.85), (1.96, -0.4), (1.96, 0.4), (1.95, 0.85), (1.925, 1.07)), thick=0.045, grain=("front", "back"))
    for end in SIDES:
        p.barrel("metal", green, 0.07, 1.68, (0, 1.925, end * 1.06), axis="x", sides=8)
    for s in SIDES:
        p.sheet("metal", green, 0.045, ((1.92, -1.07), (1.94, -0.85), (1.95, -0.4), (1.95, 0.4), (1.94, 0.85), (1.92, 1.07)), (s * 0.825, 0, 0), thick=0.09)
        for i in range(8):
            p.box("cloth", (yellow, red, "#efe6d0")[i % 3], (0.01, 0.08, 0.24), (s * 0.835, 1.85, -0.91 + i * 0.26))
    p.box("sign-jeep-1", "#ffffff", (0.9, 0.2, 0.03), (0, 2.05, 1.04), fit=("ends",))
    for px, pz in ((0.8, 0.9), (0.8, -0.76), (0, 0.92), (0, -0.76), (-0.78, -0.95)):
        p.barrel("chrome", CHROME, 0.045, 1.5 if px > -0.5 else 1.1, (px, 1.15 if px > -0.5 else 1.36, pz), sides=6)
    p.rod("chrome", CHROME, (-0.78, 0.83, -0.95), (-0.6, 0.7, -0.95), 0.04)


def motorcycle(p):
    red = "#a82a26"
    bike(p, red, 0)
    mudguard(p, red, 0, 0.74, 0.6, 0.18, 35, 165)
    mudguard(p, red, 0, -0.74, 0.6, 0.18, 15, 145)
    p.hull("metal", red, 0.22, ((-1.02, 0.72), (-0.98, 0.78), (-0.84, 0.78), (-0.66, 0.72), (-0.66, 0.65), (-0.9, 0.64)), bevel=0.04).box("plate", "#ffffff", (0.2, 0.1, 0.01), (0, 0.6, -1.0), fit=("back",))
    lamp(p, 0, 0.71, -1.01, 0.085, "#ff4a34", end=-1, deep=0.04)
    for s in SIDES:
        lamp(p, s * 0.17, 0.83, 0.7, 0.05, "#ffb84a", deep=0.05)
        p.soft("leather", "#5a4636", (0.13, 0.25, 0.36), (s * 0.19, 0.56, -0.72), bevel=0.045).box("metal", "#d9b86a", (0.134, 0.03, 0.05), (s * 0.19, 0.6, -0.72))


def seats(p, places, color, y, high=0.44):
    for x, z in places:
        p.soft("leather", color, (0.5, 0.13, 0.48), (x, y, z + 0.1), bevel=0.045).soft("leather", shade(color, 1.12), (0.48, high, 0.13), (x, y + high / 2, z - 0.15), bevel=0.05, turn=(-6, 0, 0))


def steering(p, x, y, z, tilt=-25):
    """A ring of twelve short pieces."""
    with p.moved(x, y, z, (tilt, 0, 0)):
        spots = [(math.cos(a) * 0.155, math.sin(a) * 0.155, 0) for a in (math.radians(i * 30) for i in range(13))]
        for a, b in zip(spots, spots[1:]):
            p.rod("rough", "#1f2022", a, b, 0.028, beyond=(0.004, 0.004), skip=("caps",))
        p.box("rough", "#2f3133", (0.28, 0.035, 0.02)).barrel("metal", STEEL, 0.08, 0.03, axis="z", sides=10)


def bumper(p, z, y, wide, end):
    p.soft("rough", "#3a3f42", (wide, 0.17, 0.13), (0, y, z), bevel=0.05).box("chrome", CHROME, (wide - 0.2, 0.03, 0.02), (0, y + 0.02, z + end * 0.062))


def police_car(p):
    white, blue = "#e9ecec", "#2f55a4"
    p.hull("metal", white, 1.86, ((-2.13, 0.28), (-2.19, 0.42), (-2.18, 0.62), (-2.1, 0.7), (2.02, 0.7), (2.15, 0.63), (2.19, 0.45), (2.12, 0.28)), bevel=0.07).box("rough", DARK, (1.7, 0.12, 4.0), (0, 0.25, 0))
    for s in SIDES:
        p.box("metal", blue, (0.012, 0.13, 3.5), (s * 0.926, 0.58, -0.05)).box("plain", "#e0b83a", (0.014, 0.03, 3.5), (s * 0.926, 0.5, -0.05))
    # Bonnet and boot are a little higher than the sides of the seats, and fall away towards their ends.
    p.hull("metal", white, 1.74, ((0.88, 0.66), (0.88, 0.775), (0.98, 0.79), (1.75, 0.752), (2.02, 0.715), (2.08, 0.66)), bevel=0.07)
    slope(p, "metal", blue, 0.7, (0.759, 1.72), (0.795, 1.0), 0.012)
    p.box("vents", "#c9ced0", (0.6, 0.014, 0.16), (0, 0.795, 1.0), turn=(3, 0, 0), fit=("top",))
    p.hull("metal", white, 1.76, ((-2.185, 0.66), (-2.185, 0.84), (-2.1, 0.9), (-1.35, 0.91), (-1.24, 0.86), (-1.22, 0.66)), bevel=0.06).box("sign-police", "#ffffff", (0.9, 0.16, 0.01), (0, 0.8, -2.19), fit=("back",)).box("plate", "#ffffff", (0.5, 0.13, 0.02), (0, 0.58, -2.195), fit=("back",))
    p.soft("rough", "#2f3234", (1.68, 0.16, 0.24), (0, 0.79, 0.86), bevel=0.05, ends=False).box("gauge", "#ffffff", (0.22, 0.1, 0.01), (-0.42, 0.81, 0.735), fit=("back",)).box("rough", "#15181a", (0.24, 0.12, 0.05), (0, 0.84, 0.75)).box("lamp", "#5ad07a", (0.05, 0.02, 0.01), (0.06, 0.87, 0.72), material="glow")
    steering(p, -0.42, 0.78, 0.66)
    seats(p, ((-0.42, -0.02), (0.42, -0.02)), "#3a3d42", 0.72, 0.34)
    p.soft("leather", "#3a3d42", (1.5, 0.13, 0.5), (0, 0.74, -0.86), bevel=0.045).soft("leather", "#464a50", (1.5, 0.42, 0.13), (0, 0.94, -1.12), bevel=0.05, turn=(-6, 0, 0))
    p.hull("metal", white, 1.62, ((-1.22, 1.475), (-1.18, 1.52), (-0.95, 1.55), (0.45, 1.555), (0.68, 1.53), (0.76, 1.475)), bevel=0.05).box("metal", blue, (1.3, 0.012, 0.5), (0, 1.556, -0.22))
    # The light bar.
    p.soft("rough", DARK, (1.25, 0.05, 0.26), (0, 1.585, -0.3), bevel=0.02, ends=False).box("metal", STEEL, (0.14, 0.1, 0.2), (0, 1.65, -0.3))
    for s, color in ((-1, "#ff4030"), (1, "#4a78ff")):
        p.soft("lamp", color, (0.48, 0.12, 0.22), (s * 0.32, 1.665, -0.3), bevel=0.05, material="glow")
    for z in (1.4, -1.4):
        for s in SIDES:
            arch(p, s * 0.935, z, 0.64, white)
    for s in SIDES:
        p.soft("metal", white, (0.09, 0.28, 2.3), (s * 0.885, 0.83, -0.2), bevel=0.035, ends=False).box("metal", STEEL, (0.04, 0.02, 2.2), (s * 0.885, 0.975, -0.2))
        for z in (0.36, -0.72):
            p.soft("chrome", CHROME, (0.03, 0.035, 0.16), (s * 0.935, 0.86, z), bevel=0.012, ends=False).box("plain", "#5d6468", (0.012, 0.4, 0.015), (s * 0.931, 0.74, z + 0.42))
        with p.moved(s * 0.935, 0, 0, (0, 90 * s, 0)):
            p.box("sign-police", "#ffffff", (0.9, 0.17, 0.015), (0.2 * s, 0.79, 0.004), fit=("front",), skip=("back",))
        p.soft("metal", white, (0.07, 0.11, 0.14), (s * 0.895, 1.02, 0.78), bevel=0.03, ends=False)
        for x, wide in ((0.76, 0.17), (0.56, 0.15)):
            lamp(p, s * x, 0.59, 2.175, wide, deep=0.05)
        lamp(p, s * 0.72, 0.6, -2.17, 0.14, "#ff3a28", end=-1, deep=0.05)
        lamp(p, s * 0.54, 0.6, -2.17, 0.1, "#ffb84a", end=-1, deep=0.05)
        for z, tilt in ((0.78, 24), (-0.36, 0), (-1.2, -20)):
            p.box("metal", white, (0.045, 0.56, 0.05), (s * 0.78, 1.24, z), turn=(-tilt, 0, 0))
        p.box("metal", "#3a3f42", (0.06, 0.4, 0.04), (s * 0.36, 0.52, 2.225))
    p.box("vents", "#ffffff", (0.72, 0.17, 0.02), (0, 0.6, 2.18), fit=("front",)).box("plate", "#ffffff", (0.44, 0.12, 0.02), (0, 0.38, 2.24), fit=("front",))
    for end in SIDES:
        bumper(p, end * 2.17, 0.38, 1.86, end)
    p.rod("metal", DARK, (0.6, 0.85, -1.9), (0.64, 1.7, -2.0), 0.015)


def sports_car(p):
    red, cream = "#d8382a", "#f0e8d4"
    p.hull("metal", red, 1.84, ((-2.0, 0.22), (-2.08, 0.36), (-2.07, 0.5), (-1.98, 0.56), (1.7, 0.54), (1.98, 0.5), (2.08, 0.4), (2.06, 0.28), (1.96, 0.22)), bevel=0.08).box("rough", "#1f2022", (1.66, 0.1, 3.9), (0, 0.2, 0))
    # The bonnet falls to a low nose; the back is high.
    nose = ((0.58, 0.67), (1.2, 0.633), (1.7, 0.58), (1.96, 0.53))
    p.hull("metal", red, 1.66, ((0.56, 0.48), *nose, (1.98, 0.48)), bevel=0.05)
    p.hull("metal", red, 1.7, ((-2.07, 0.5), (-2.07, 0.67), (-1.97, 0.735), (-1.5, 0.75), (-0.9, 0.74), (-0.82, 0.69), (-0.82, 0.5)), bevel=0.07).box("vents", "#4a4d50", (1.0, 0.02, 0.5), (0, 0.748, -1.3), fit=("top",))
    for s in SIDES:
        p.sheet("plain", cream, 0.13, [(y + 0.004, z) for z, y in nose[:3]] + [(0.545, 1.9)], (s * 0.12, 0, 0), thick=0.012)
        p.box("plain", cream, (0.13, 0.012, 0.9), (s * 0.12, 1.305, -0.2)).box("plain", cream, (0.13, 0.012, 0.3), (s * 0.12, 0.747, -1.76))
        p.box("vents", "#3a3d40", (0.26, 0.012, 0.3), (s * 0.55, 0.648, 1.0), turn=(3.4, 0, 0), fit=("top",))
    p.soft("rough", "#2a2c2e", (1.58, 0.16, 0.26), (0, 0.71, 0.5), bevel=0.055, ends=False).box("gauge", "#ffffff", (0.24, 0.09, 0.01), (-0.42, 0.73, 0.365), fit=("back",))
    steering(p, -0.42, 0.73, 0.32, -20)
    seats(p, ((-0.42, -0.38), (0.42, -0.38)), "#8a2a22", 0.55, 0.42)
    p.hull("metal", "#26282a", 1.46, ((-0.86, 1.225), (-0.8, 1.275), (-0.6, 1.3), (0.2, 1.3), (0.34, 1.275), (0.4, 1.225)), bevel=0.05)
    # Wing, sills, lamps and the double exhaust.
    p.soft("metal", "#26282a", (1.74, 0.05, 0.32), (0, 0.98, -1.94), bevel=0.02, ends=False, turn=(6, 0, 0)).box("metal", red, (1.7, 0.03, 0.06), (0, 1.01, -2.06))
    for z in (1.35, -1.35):
        for s in SIDES:
            arch(p, s * 0.925, z, 0.66, red)
    for s in SIDES:
        p.soft("metal", red, (0.1, 0.26, 1.6), (s * 0.865, 0.65, -0.1), bevel=0.04).box("plain", cream, (0.012, 0.05, 1.5), (s * 0.915, 0.62, -0.1)).soft("chrome", CHROME, (0.03, 0.035, 0.15), (s * 0.915, 0.7, -0.45), bevel=0.012, ends=False).box("vents", "#3a3d40", (0.02, 0.16, 0.3), (s * 0.925, 0.44, -0.72), fit=("sides",))
        p.rod("metal", "#26282a", (s * 0.75, 0.74, 0.62), (s * 0.69, 1.27, 0.34), 0.045).rod("metal", "#26282a", (s * 0.72, 0.74, -1.15), (s * 0.69, 1.27, -0.8), 0.07)
        p.box("metal", "#26282a", (0.05, 0.25, 0.14), (s * 0.66, 0.85, -1.93)).soft("metal", red, (0.05, 0.18, 0.34), (s * 0.87, 0.97, -1.94), bevel=0.02)
        for x, wide in ((0.76, 0.13), (0.59, 0.11)):
            lamp(p, s * x, 0.43, 2.07, wide, ring="#1f2022", deep=0.05)
        for x in (0.72, 0.53):
            lamp(p, s * x, 0.45, -2.07, 0.14, "#ff3a28", ring="#1f2022", end=-1, deep=0.04)
        p.barrel("chrome", CHROME, 0.12, 0.12, (s * 0.24, 0.25, -2.04), axis="z", sides=12).barrel("plain", "#141516", 0.085, 0.01, (s * 0.24, 0.25, -2.104), axis="z", sides=12)
        p.soft("metal", red, (0.07, 0.1, 0.14), (s * 0.88, 0.85, 0.5), bevel=0.03, ends=False)
    p.box("vents", "#ffffff", (0.8, 0.13, 0.02), (0, 0.39, 2.082), fit=("front",)).soft("rough", "#26282a", (1.8, 0.05, 0.16), (0, 0.235, 2.04), bevel=0.02, ends=False).box("plate", "#ffffff", (0.44, 0.12, 0.02), (0, 0.4, -2.085), fit=("back",))


# Wrecks. They are solid, so their windows show a painted inside.


def wrecked_wheels(p, w, high, places, wide=0.24):
    """One is flat and one is gone."""
    for i, (s, z) in enumerate((s, z) for z in places for s in SIDES):
        x = s * (w / 2 - wide / 2 - 0.01)
        if i == 1:
            p.box("concrete", "#a39d8e", (0.36, 0.2, 0.42), (x - s * 0.08, 0.1, z)).barrel("metal", "#7d6a5a", 0.2, 0.1, (x, high / 2, z), axis="x", sides=8)
        else:
            wheel(p, wide, high, seen=(s,), x=x, y=high / 2 - (0.05 if i == 2 else 0), z=z, turn=i * 17)


def cabin_window(p, s, x, corners, tile="window-broken"):
    """In the side at x, between these places (z, y)."""
    p.panel(tile, "#a9bcc4", [(s * x, y, z) for z, y in corners], (s, 0, 0), uv=((0, 1), (1, 1), (1, 0), (0, 0)))


def car(p, w, h, d, variant):
    color = ("#8fa3b3", "#8a3a30", "#c2b78a")[variant]
    half = d / 2
    p.hull("metal-worn", color, w - 0.04, ((-half + 0.1, 0.36), (-half + 0.03, 0.5), (-half + 0.05, 0.76), (-half + 0.14, 0.86), (half - 0.2, 0.84), (half - 0.06, 0.74), (half - 0.03, 0.5), (half - 0.1, 0.36)), bevel=0.08, density=26)
    p.box("rough", DARK, (w - 0.2, 0.16, d - 0.3), (0, 0.3, 0)).box("rust", "#ffffff", (w - 0.03, 0.1, d - 0.7), (0, 0.42, 0))
    # A bonnet and a boot that no longer close.
    p.soft("metal-worn", shade(color, 1.05), (w - 0.24, 0.06, 1.05), (0, 0.885, half - 0.75), bevel=0.025, ends=False, turn=(4, 0, 0)).soft("metal-worn", color, (w - 0.24, 0.05, 0.62), (0, 0.875, -half + 0.48), bevel=0.02, ends=False)
    # The cabin leans in on all sides.
    front, back = 0.92, -1.32
    outline = ((back, 0.84), (back + 0.36, 1.36), (back + 0.5, 1.43), (front - 0.62, 1.43), (front - 0.48, 1.36), (front, 0.84))
    p.hull("metal-worn", color, w * 0.86, outline, bevel=0.09, density=26, open=(5,)).box("rust", "#ffffff", (0.6, 0.01, 0.5), (0.3, 1.436, -0.4), turn=(0, 20, 0))
    for s in SIDES:
        x = w * 0.43 + 0.006
        cabin_window(p, s, x, ((-0.18, 0.93), (0.68, 0.93), (0.36, 1.31), (-0.18, 1.31)), "window-broken" if s > 0 else "window")
        cabin_window(p, s, x, ((-1.08, 0.93), (-0.26, 0.93), (-0.26, 1.31), (-0.84, 1.31)))
        p.soft("chrome", "#c9d0d2", (0.03, 0.035, 0.15), (s * (w / 2 - 0.012), 0.74, 0.0), bevel=0.012, ends=False).box("plain", "#2a2c2e", (0.015, 0.36, 0.015), (s * (w / 2 - 0.018), 0.62, 0.62)).box("plain", "#2a2c2e", (0.015, 0.36, 0.015), (s * (w / 2 - 0.018), 0.62, -0.28))
        if s > 0:
            lamp(p, s * 0.68, 0.64, half - 0.045, 0.2, "#a9a9a0", deep=0.06, material="blocks")
        else:
            p.barrel("rust", "#ffffff", 0.22, 0.04, (s * 0.68, 0.64, half - 0.04), axis="z")
        lamp(p, s * 0.68, 0.66, -half + 0.045, 0.15, "#6d2018", end=-1, deep=0.05, tile="plain", material="blocks")
        for z in (half - 0.8, -half + 0.8):
            arch(p, s * (w / 2 - 0.018), z, 0.6, shade(color, 0.8), low=0.36)
    glass = lambda z0, y0, z1, y1, out: p.panel("window-broken", "#a9bcc4", ((-w * 0.34, y0, z0), (w * 0.34, y0, z0), (w * 0.31, y1, z1), (-w * 0.31, y1, z1)), (0, 0.6, out), uv=((0, 1), (1, 1), (1, 0), (0, 0)))
    glass(front - 0.06, 0.92, front - 0.42, 1.31, 1)
    glass(back + 0.05, 0.92, back + 0.31, 1.31, -1)
    p.box("vents", "#a9a9a0", (0.75, 0.17, 0.03), (0, 0.64, half - 0.03), fit=("front",)).box("plate", "#d0d0c4", (0.44, 0.13, 0.03), (0, 0.44, -half + 0.02), fit=("back",))
    p.soft("rough", "#4a4d50", (w - 0.04, 0.16, 0.13), (0, 0.44, half - 0.055), bevel=0.05, turn=(0, 0, 3)).soft("rough", "#4a4d50", (w - 0.04, 0.16, 0.1), (0, 0.42, -half + 0.07), bevel=0.04)
    wrecked_wheels(p, w, 0.6, (half - 0.8, -half + 0.8), 0.2)
    if variant == 1:
        p.box("flesh", "#ffffff", (0.02, 0.24, 0.3), (w / 2 - 0.015, 0.68, 0.3), fit=("right",))


def jeepney(p, w, h, d, variant):
    """King of the road, with everything its owner could afford on it."""
    color, second = (("#c2382c", "#e6b83a"), ("#2f7f94", "#e8dcc0"))[variant]
    half, body = d / 2, w - 0.04
    back = d - 1.5
    z = -half + back / 2
    front = z + back / 2
    p.soft("metal", color, (body, 0.8, back), (0, 0.98, z), bevel=0.07, density=26).soft("chrome", "#c9d2d5", (body + 0.02, 0.2, back), (0, 0.52, z), bevel=0.06, ends=False, density=26).box("rough", DARK, (w - 0.4, 0.2, d - 0.5), (0, 0.4, 0))
    p.box("plain", "#17191b", (body - 0.12, 0.62, back - 0.2), (0, 1.68, z), skip=("caps",))
    # The roof is arched from side to side.
    a, b = body / 2, body / 2 - 0.2
    p.hull("metal", color, back + 0.25, ((-a, 1.98), (-a, 2.08), (-b, 2.17), (-b * 0.45, 2.205), (b * 0.45, 2.205), (b, 2.17), (a, 2.08), (a, 1.98)), (0, 0, z + 0.1), bevel=0.07, axis="z", density=26).box("chrome", CHROME, (body + 0.03, 0.05, back + 0.26), (0, 1.99, z + 0.1))
    # The nose.
    p.hull("chrome", "#d0d8da", w * 0.6, ((front - 0.05, 0.66), (front - 0.05, 1.3), (front + 0.5, 1.32), (half - 0.26, 1.24), (half - 0.12, 1.12), (half - 0.1, 0.68)), bevel=0.08, density=26)
    p.sheet("metal", second, w * 0.3, ((1.325, front), (1.335, front + 0.5), (1.255, half - 0.27)), thick=0.03)
    p.box("vents", "#ffffff", (w * 0.42, 0.4, 0.03), (0, 0.92, half - 0.095), fit=("front",)).panel("window-broken", "#a9bcc4", ((-a + 0.1, 1.39, front + 0.13), (a - 0.1, 1.39, front + 0.13), (a - 0.12, 1.97, front - 0.02), (-a + 0.12, 1.97, front - 0.02)), (0, 0.3, 1), uv=((0, 1), (1, 1), (1, 0), (0, 0))).rod("chrome", CHROME, (0, 1.37, front + 0.14), (0, 1.99, front - 0.02), 0.045)
    # A silver horse, half of it still there.
    p.box("chrome", "#e6ecee", (0.05, 0.12, 0.26), (0, 1.42, half - 0.5)).box("chrome", "#e6ecee", (0.05, 0.14, 0.07), (0, 1.5, half - 0.38), turn=(20, 0, 0)).box("chrome", "#e6ecee", (0.04, 0.1, 0.04), (0, 1.33, half - 0.42))
    for s in SIDES:
        x = s * (body / 2 + 0.005)
        with p.moved(x, 0, z, (0, 90 * s, 0)):
            p.box("stripes-jeep", "#ffffff", (back - 0.3, 0.46, 0.02), (0, 1.02, 0.005), fit=("front",), skip=("back",))
            p.box("metal", second, (back, 0.07, 0.03), (0, 1.36, 0.005), skip=("back",))
            for i in range(5):
                p.box("chrome", CHROME, (0.05, 0.62, 0.04), (-back / 2 + 0.1 + i * (back - 0.2) / 4, 1.68, -0.02), skip=("caps", "back"))
            for i in range(9):
                p.box("cloth", (color, second)[i % 2], (back / 9 - 0.02, 0.1 + 0.03 * (i % 2), 0.02), (-back / 2 + (i + 0.5) * back / 9, 1.92, 0.0), skip=("back", "caps", "sides"))
        # Wide mudguards that run into the step.
        p.arc("metal", second, (s * w * 0.4, 0.4, half - 0.85), 0.47, w * 0.19, 20, 165, steps=8, thick=0.035)
        lamp(p, s * w * 0.37, 1.02, half - 0.12, 0.24, "#c9c4b0", deep=0.12, material="blocks")
        lamp(p, s * 0.85, 0.75, -half + 0.02, 0.14, "#a8322a", end=-1, deep=0.04, material="blocks")
        p.rod("chrome", CHROME, (s * w * 0.4, 0.9, half - 0.3), (s * w * 0.44, 1.5, half - 0.3), 0.03).barrel("plain", "#9fc0d0", 0.17, 0.02, (s * w * 0.44, 1.5, half - 0.28), axis="z", sides=8)
    p.box("sign-jeep-1", "#ffffff", (1.5, 0.3, 0.04), (0, 2.31, front + 0.1), fit=("front",)).box("plain", "#17191b", (0.8, 1.2, 0.02), (0, 1.3, -half + 0.0)).box("chrome", CHROME, (0.9, 0.06, 0.12), (0, 0.45, -half + 0.05)).barrel("chrome", CHROME, 0.13, w * 0.86, (0, 0.55, half - 0.06), axis="x", sides=10).box("plate", "#ffffff", (0.44, 0.13, 0.02), (0, 0.55, half + 0.005), fit=("front",))
    # Rack with luggage that nobody came back for.
    for s in SIDES:
        p.box("chrome", "#c9d2d5", (0.04, 0.04, back - 0.6), (s * 0.75, 2.38, z))
        for i in range(4):
            p.box("chrome", "#c9d2d5", (0.03, 0.2, 0.03), (s * 0.75, 2.28, z - back / 2 + 0.5 + i * (back - 1) / 3))
    p.soft("cloth-filthy", "#b09a70", (0.7, 0.2, 0.9), (-0.3, 2.3, z + 0.5), bevel=0.07, ends=False, turn=(0, 9, 0)).box("cardboard", "#d0b080", (0.5, 0.2, 0.5), (0.4, 2.3, z - 0.8), turn=(0, -14, 0))
    wrecked_wheels(p, w, 0.74, (half - 0.85, -half + 1.0))


def truck(p, w, h, d, _):
    """An army truck with a canvas over its load."""
    green, half = "#7d8a5c", d / 2
    cab = ((half - 1.95, 0.6), (half - 1.95, 2.14), (half - 1.8, 2.22), (half - 0.5, 2.22), (half - 0.38, 2.14), (half - 0.1, 1.42), (half - 0.05, 1.3), (half - 0.05, 0.66), (half - 0.12, 0.6))
    p.hull("metal-worn", green, w - 0.04, cab, bevel=0.09, density=24).box("rough", DARK, (w - 0.5, 0.3, d - 0.4), (0, 0.6, 0))
    p.panel("window-broken", "#a9bcc4", ((-w * 0.41, 1.46, half - 0.108), (w * 0.41, 1.46, half - 0.108), (w * 0.39, 2.06, half - 0.341), (-w * 0.39, 2.06, half - 0.341)), (0, 0.4, 1), uv=((0, 1), (1, 1), (1, 0), (0, 0))).rod("metal", green, (0, 1.42, half - 0.1), (0, 2.1, half - 0.36), 0.06)
    p.box("vents", "#b0b89a", (1.1, 0.46, 0.03), (0, 1.02, half - 0.04), fit=("front",)).box("radiation", "#ffffff", (0.24, 0.24, 0.02), (0.82, 1.2, half - 0.045), fit=("front",))
    p.soft("metal", shade(green, 0.65), (w, 0.26, 0.17), (0, 0.65, half - 0.085), bevel=0.06).box("plate", "#e0e0d0", (0.5, 0.14, 0.02), (0, 0.65, half + 0.005), fit=("front",))
    bed = d - 2.1
    z = -half + bed / 2
    p.box("planks", "#8a845e", (w, 0.2, bed), (0, 0.98, z), density=24)
    for s in SIDES:
        x = s * (w / 2 - 0.04)
        cabin_window(p, s, w / 2 - 0.014, ((half - 1.6, 1.46), (half - 0.4, 1.46), (half - 0.62, 2.02), (half - 1.6, 2.02)), "window" if s > 0 else "window-broken")
        p.box("metal", shade(green, 0.6), (0.02, 1.2, 0.02), (s * (w / 2 - 0.012), 1.3, half - 1.7))
        lamp(p, s * 0.95, 0.96, half - 0.06, 0.24, "#c9c4b0", ring="#3a3f2a", deep=0.08, material="blocks")
        p.arc("metal", shade(green, 0.75), (s * (w / 2 - 0.2), 0.475, half - 1.0), 0.56, 0.42, 15, 165, steps=8, thick=0.04)
        for i in range(3):
            p.box("planks", ("#96906a", "#8a845e", "#a09a72")[i], (0.07, 0.24, bed), (x, 1.22 + i * 0.27, z), density=24)
        for i in range(4):
            p.box("metal", shade(green, 0.65), (0.1, 0.9, 0.1), (x, 1.45, z - bed / 2 + 0.12 + i * (bed - 0.24) / 3))
        lamp(p, s * 0.95, 0.9, -half + 0.015, 0.16, "#a8322a", ring="#3a3f2a", end=-1, deep=0.05, material="blocks")
    p.box("planks", "#96906a", (w, 0.8, 0.08), (0, 1.48, -half + 0.05), density=24)
    # Canvas over hoops, round from side to side.
    a = w / 2
    bow = [(math.cos(t) * (a - 0.01), 2.2 + math.sin(t) * 0.66) for t in (math.pi * i / 8 for i in range(9))]
    p.hull("camo", "#a8ac80", bed - 0.12, [(-a + 0.01, 1.92), *reversed(bow), (a - 0.01, 1.92)], (0, 0, z), bevel=0.04, axis="z", density=18, open=(10,))
    hoops = [(math.cos(t) * a, 2.2 + math.sin(t) * 0.675) for t in (math.pi * i / 8 for i in range(9))]
    for i in range(4):
        at_z = z - bed / 2 + 0.3 + i * (bed - 0.6) / 3
        for (x0, y0), (x1, y1) in zip(hoops, hoops[1:]):
            p.rod("webbing", "#5d6444", (x0, y0, at_z), (x1, y1, at_z), 0.05, skip=("caps", "right"))
    p.box("plain", "#16181a", (w * 0.62, 0.62, 0.02), (0, 2.2, -half + 0.05))
    wrecked_wheels(p, w, 0.95, (half - 1.0, -half + 2.1, -half + 0.95), 0.3)


def dead_tricycle(p, w, h, d, variant):
    color, second = (("#3f8f68", "#e6b83a"), ("#c98a2e", "#2f6f94"))[variant]
    half = d / 2
    # Sidecar, turned to rust in places, and what is left of the motorcycle.
    back, front = -half + 0.3, half - 0.28
    p.hull("metal-worn", color, 1.15, ((back, 0.36), (back - 0.03, 0.6), (back, 0.9), (front - 0.14, 0.9), (front + 0.02, 0.78), (front + 0.05, 0.6), (front - 0.06, 0.36)), (0.36, 0, 0), bevel=0.06, density=26)
    for s in SIDES:
        p.box("metal", second, (0.012, 0.09, front - back - 0.14), (0.36 + s * 0.575, 0.7, (front + back) / 2 - 0.02)).box("rust", "#ffffff", (0.012, 0.14, front - back - 0.2), (0.36 + s * 0.572, 0.47, (front + back) / 2 - 0.02))
    p.box("plain", "#17191b", (0.95, 0.02, front - back - 0.4), (0.36, 0.898, -0.08)).soft("leather", "#7a3a30", (0.9, 0.42, 0.13), (0.36, 1.06, -half + 0.42), bevel=0.045, turn=(-8, 0, 0))
    p.box("plate", "#d0d0c4", (0.36, 0.12, 0.02), (0.36, 0.55, front + 0.045), fit=("front",))
    for s in SIDES:
        lamp(p, 0.36 + s * 0.4, 0.68, front + 0.03, 0.1, "#a9a490", deep=0.05, material="blocks")
    x = -0.62
    p.soft("metal", "#7d868b", (0.22, 0.3, 0.34), (x, 0.45, 0.05), bevel=0.06)
    p.hull("metal-worn", color, 0.27, ((0.06, 0.67), (0.05, 0.76), (0.16, 0.83), (0.34, 0.87), (0.46, 0.84), (0.51, 0.76), (0.48, 0.67)), (x, 0, 0), bevel=0.06)
    p.soft("leather", SEAT, (0.26, 0.1, 0.85), (x, 0.69, -0.38), bevel=0.04, turn=(3, 0, 0)).rod("rust", "#ffffff", (x, 0.62, -0.1), (x, 0.32, -0.7), 0.06).rod("rust", "#ffffff", (x, 0.95, 0.5), (x, 0.32, 0.78), 0.06)
    p.box("rough", DARK, (0.56, 0.04, 0.04), (x, 1.02, 0.48), turn=(0, 18, 8))
    lamp(p, x, 0.88, 0.62, 0.15, "#a9a490", deep=0.09, material="blocks")
    p.arc("rust", "#ffffff", (x, 0.27, -0.84), 0.31, 0.15, 20, 165, steps=6, thick=0.02)
    with p.moved(turn=(2, 0, -2)):
        p.sheet("corrugated-rust", "#e0dccc", w - 0.05, ((h - 0.13, -d * 0.45), (h - 0.07, -d * 0.34), (h - 0.05, 0), (h - 0.07, d * 0.34), (h - 0.13, d * 0.45)), thick=0.05, grain=("front", "back"))
    p.box("cloth", second, (w - 0.1, 0.12, 0.03), (0, h - 0.22, d * 0.44))
    for px, pz in ((0.88, 0.8), (0.88, -0.85), (-0.12, 0.8), (-0.12, -0.85), (-0.88, -0.85)):
        tall = h - 0.5 if px > -0.5 else 0.9
        p.barrel("metal", "#a3adb1", 0.05, tall, (px, 0.4 + tall / 2 if px > -0.5 else 1.13, pz), sides=6)
    p.rod("metal", "#a3adb1", (-0.88, 0.72, -0.85), (-0.66, 0.6, -0.85), 0.05)
    wheel(p, 0.12, 0.55, True, x=x, y=0.25, z=0.84)
    wheel(p, 0.12, 0.55, True, x=x, y=0.27, z=-0.84, turn=25)
    wheel(p, 0.12, 0.5, True, x=0.92, y=0.23, z=-0.2, turn=40)


WRECKS = {"car": car, "jeepney": jeepney, "truck": truck, "tricycle": dead_tricycle}
