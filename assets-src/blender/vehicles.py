"""`vehicles:drivable`, which players sit in, and `vehicles:wrecks`, which block the streets. The front looks to +z."""

import math

from blocky.kit import Kit, Piece, shade
from blocky.town import build_kits, slope

STEEL = "#b9c1c5"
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


def wheel(p, wide, high, spokes=False, x=0, y=0, z=0, turn=0, flat=False):
    """Around the x axis. Three crossed boxes are round enough, and turn like a wheel should."""
    with p.moved(x, y, z, (turn, 0, 0)):
        p.round("tyre", "#5a5a5c", high, wide, axis="x", steps=3, skip=("bottom",) if flat else ())
        for s in SIDES:
            p.box("wheel-spokes" if spokes else "wheel", "#ffffff", (0.02, high * 0.66, high * 0.66), (s * (wide / 2 + 0.002), 0, 0), fit=("sides",), skip=("ends", "caps", "left" if s > 0 else "right"))
        p.box("metal", "#d5dadc", (wide + 0.05, high * 0.14, high * 0.14))


def bike(p, color, x):
    dark = shade(color, 0.72)
    # Engine and frame.
    p.box("metal", "#7d868b", (0.24, 0.28, 0.34), (x, 0.44, 0.08)).box("metal", "#a3adb1", (0.3, 0.16, 0.2), (x, 0.4, 0.1))
    for i in range(4):
        p.box("metal", "#8d979c", (0.28, 0.02, 0.26), (x, 0.54 + i * 0.035, 0.12))
    p.rod("metal", DARK, (x, 0.66, 0.5), (x, 0.32, 0.25), 0.06).rod("metal", DARK, (x, 0.72, -0.05), (x, 0.34, -0.55), 0.06).rod("metal", DARK, (x, 0.34, -0.15), (x, 0.32, -0.72), 0.06)
    # Tank, seat and side covers.
    p.box("metal", color, (0.28, 0.19, 0.46), (x, 0.755, 0.3)).box("metal", shade(color, 1.15), (0.2, 0.03, 0.4), (x, 0.86, 0.3)).box("plain", "#efe6d0", (0.288, 0.045, 0.3), (x, 0.75, 0.3)).box("metal", STEEL, (0.08, 0.02, 0.08), (x, 0.88, 0.34))
    p.box("leather", SEAT, (0.27, 0.1, 0.94), (x, 0.69, -0.4)).box("leather", shade(SEAT, 0.8), (0.275, 0.03, 0.95), (x, 0.65, -0.4)).box("metal", dark, (0.23, 0.17, 0.3), (x, 0.57, -0.3))
    # Exhaust, fork, handlebar with levers and mirrors, dials and lamp.
    p.round("chrome", "#dfe6e8", 0.09, 0.72, (x + 0.17, 0.34, -0.45), axis="z").rod("chrome", "#dfe6e8", (x + 0.15, 0.36, -0.1), (x + 0.1, 0.42, 0.24), 0.05)
    for s in SIDES:
        p.rod("chrome", "#dfe6e8", (x + s * 0.09, 0.98, 0.56), (x + s * 0.09, 0.32, 0.8), 0.045)
        p.box("rough", "#26282a", (0.13, 0.05, 0.05), (x + s * 0.3, 1.02, 0.47)).rod("metal", STEEL, (x + s * 0.17, 1.02, 0.53), (x + s * 0.34, 1.02, 0.55), 0.016)
        p.rod("metal", DARK, (x + s * 0.24, 1.03, 0.5), (x + s * 0.3, 1.13, 0.52), 0.015).box("rough", DARK, (0.11, 0.06, 0.025), (x + s * 0.31, 1.13, 0.52)).box("plain", "#9fc0d0", (0.09, 0.045, 0.01), (x + s * 0.31, 1.13, 0.505))
        p.rod("rust", "#ffffff", (x + s * 0.12, 0.62, -0.55), (x + s * 0.11, 0.34, -0.72), 0.05)
        p.box("rough", DARK, (0.12, 0.035, 0.08), (x + s * 0.18, 0.31, 0.02))
    p.box("metal", STEEL, (0.4, 0.04, 0.04), (x, 1.01, 0.51)).box("gauge", "#ffffff", (0.12, 0.02, 0.12), (x, 0.99, 0.6), turn=(30, 0, 0), fit=("top",))
    p.box("metal", color, (0.2, 0.18, 0.13), (x, 0.9, 0.71)).box("chrome", "#e6ecee", (0.17, 0.15, 0.03), (x, 0.9, 0.775)).box("lamp", "#ffffff", (0.13, 0.11, 0.02), (x, 0.9, 0.79), fit=("front",), material="glow")


def mudguard(p, color, x, z, high, wide):
    for angle in (-35, 0, 35):
        with p.moved(x, high / 2 + 0.02, z, (angle, 0, 0)):
            p.box("metal", color, (wide, 0.03, high * 0.38), (0, high / 2 + 0.03, 0))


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
    p.box("lamp", "#ff4a34", (0.12, 0.07, 0.03), (x, 0.68, -1.27), material="glow")
    # Sidecar.
    p.box("metal-plate", "#5d6468", (0.84, 0.07, 1.72), (0.4, 0.34, 0.08)).box("grate", "#a3adb1", (0.7, 0.012, 0.9), (0.4, 0.382, 0.35))
    p.box("metal", green, (0.84, 0.5, 0.05), (0.4, 0.62, 0.93)).box("metal", yellow, (0.85, 0.1, 0.06), (0.4, 0.66, 0.93)).box("metal", red, (0.85, 0.05, 0.062), (0.4, 0.56, 0.93)).box("plate", "#ffffff", (0.36, 0.12, 0.01), (0.4, 0.47, 0.96), fit=("front",))
    p.box("metal", green, (0.05, 0.42, 0.95), (0.81, 0.58, 0.42)).box("metal", yellow, (0.06, 0.1, 0.95), (0.81, 0.66, 0.42)).box("metal", red, (0.062, 0.05, 0.95), (0.81, 0.56, 0.42)).box("chrome", "#dfe6e8", (0.07, 0.04, 0.97), (0.81, 0.81, 0.42)).box("chrome", "#dfe6e8", (0.86, 0.04, 0.07), (0.4, 0.89, 0.93))
    p.box("metal", green, (0.84, 0.72, 0.05), (0.4, 0.7, -0.76)).box("stripes-jeep", "#ffffff", (0.8, 0.2, 0.01), (0.4, 0.82, -0.79), fit=("back",)).box("plate", "#ffffff", (0.3, 0.1, 0.01), (0.4, 0.5, -0.79), fit=("back",))
    p.box("leather", "#a8382c", (0.74, 0.11, 0.45), (0.4, 0.44, -0.45)).box("leather", "#a8382c", (0.74, 0.42, 0.1), (0.4, 0.78, -0.69)).box("leather", "#8a2a20", (0.75, 0.03, 0.46), (0.4, 0.39, -0.45))
    for i in range(2):
        p.box("lamp", "#ffb84a", (0.07, 0.07, 0.02), (0.08 + i * 0.64, 0.78, 0.965), material="glow")
    # Roof on posts, with its fringe and name.
    p.box("corrugated", "#e6e0cc", (1.66, 0.05, 2.1), (0, 1.92, 0), grain=("top",)).box("metal", green, (1.7, 0.1, 0.05), (0, 1.93, 1.04)).box("metal", green, (1.7, 0.1, 0.05), (0, 1.93, -1.04))
    for s in SIDES:
        p.box("metal", green, (0.05, 0.1, 2.12), (s * 0.83, 1.93, 0))
        for i in range(8):
            p.box("cloth", (yellow, red, "#efe6d0")[i % 3], (0.01, 0.08, 0.24), (s * 0.835, 1.85, -0.91 + i * 0.26))
    p.box("sign-jeep-1", "#ffffff", (0.9, 0.2, 0.03), (0, 2.03, 1.05), fit=("ends",))
    for px, pz in ((0.8, 0.9), (0.8, -0.76), (0, 0.92), (0, -0.76), (-0.78, -0.95)):
        p.box("chrome", "#dfe6e8", (0.045, 1.5 if px > -0.5 else 1.1, 0.045), (px, 1.15 if px > -0.5 else 1.36, pz), skip=("caps",))
    p.rod("chrome", "#dfe6e8", (-0.78, 0.83, -0.95), (-0.6, 0.7, -0.95), 0.045)


def motorcycle(p):
    red = "#a82a26"
    bike(p, red, 0)
    mudguard(p, red, 0, 0.74, 0.6, 0.18)
    mudguard(p, red, 0, -0.74, 0.6, 0.18)
    p.box("metal", red, (0.22, 0.1, 0.36), (0, 0.7, -0.85)).box("lamp", "#ff4a34", (0.13, 0.06, 0.03), (0, 0.71, -1.03), material="glow").box("plate", "#ffffff", (0.2, 0.1, 0.01), (0, 0.6, -1.0), fit=("back",))
    for s in SIDES:
        p.box("lamp", "#ffb84a", (0.05, 0.05, 0.05), (s * 0.17, 0.83, 0.7), material="glow").box("metal", red, (0.03, 0.2, 0.34), (s * 0.13, 0.55, -0.3)).box("leather", "#5a4636", (0.12, 0.24, 0.34), (s * 0.19, 0.56, -0.72)).box("metal", "#d9b86a", (0.125, 0.03, 0.05), (s * 0.19, 0.6, -0.72))


def seats(p, places, color, y, high=0.44):
    for x, z in places:
        p.box("leather", color, (0.5, 0.12, 0.46), (x, y, z + 0.1)).box("leather", shade(color, 1.12), (0.48, high, 0.11), (x, y + high / 2, z - 0.15), turn=(-6, 0, 0))


def steering(p, x, y, z, tilt=-25):
    with p.moved(x, y, z, (tilt, 0, 0)):
        for s in SIDES:
            p.box("rough", "#1f2022", (0.32, 0.03, 0.03), (0, s * 0.14, 0)).box("rough", "#1f2022", (0.03, 0.27, 0.03), (s * 0.15, 0, 0))
        p.box("rough", "#2f3133", (0.28, 0.04, 0.02)).box("metal", STEEL, (0.07, 0.07, 0.03))


def arches(p, x, zs, high, color):
    """Dark wheel arches, which stand out a little so the wheels look as if they were inside."""
    for z in zs:
        for s in SIDES:
            p.box("plain", "#141516", (0.02, high * 0.72, high * 1.22), (s * x, high * 0.56, z), skip=("left" if s > 0 else "right",))
            p.box("metal", shade(color, 0.85), (0.03, 0.05, high * 1.32), (s * x, high * 0.94, z))


def police_car(p):
    white, blue = "#e9ecec", "#2f55a4"
    p.box("metal", white, (1.86, 0.4, 4.36), (0, 0.5, 0)).box("rough", DARK, (1.8, 0.14, 4.2), (0, 0.27, 0))
    p.box("metal", blue, (1.88, 0.13, 3.4), (0, 0.58, -0.1)).box("plain", "#e0b83a", (1.885, 0.03, 3.4), (0, 0.5, -0.1))
    # Bonnet and boot are a little higher than the sides of the seats.
    p.box("metal", white, (1.74, 0.09, 1.25), (0, 0.725, 1.5)).box("metal", blue, (0.7, 0.012, 1.2), (0, 0.775, 1.5)).box("vents", "#c9ced0", (0.6, 0.014, 0.18), (0, 0.775, 1.0), fit=("top",))
    p.box("metal", white, (1.76, 0.2, 0.95), (0, 0.8, -1.7)).box("sign-police", "#ffffff", (0.9, 0.16, 0.01), (0, 0.8, -2.185), fit=("back",)).box("plate", "#ffffff", (0.5, 0.13, 0.02), (0, 0.6, -2.19), fit=("back",))
    p.box("rough", "#2f3234", (1.68, 0.14, 0.22), (0, 0.8, 0.86)).box("gauge", "#ffffff", (0.22, 0.1, 0.01), (-0.42, 0.82, 0.745), fit=("back",)).box("rough", "#15181a", (0.24, 0.12, 0.05), (0, 0.84, 0.75)).box("lamp", "#5ad07a", (0.05, 0.02, 0.01), (0.06, 0.87, 0.72), material="glow")
    steering(p, -0.42, 0.78, 0.68)
    seats(p, ((-0.42, -0.02), (0.42, -0.02)), "#3a3d42", 0.72, 0.34)
    p.box("leather", "#3a3d42", (1.5, 0.12, 0.5), (0, 0.74, -0.86)).box("leather", "#464a50", (1.5, 0.42, 0.11), (0, 0.94, -1.12), turn=(-6, 0, 0))
    p.box("metal", white, (1.6, 0.07, 1.95), (0, 1.52, -0.22)).box("metal", blue, (1.61, 0.03, 0.5), (0, 1.52, -0.22))
    # The light bar.
    p.box("rough", DARK, (1.25, 0.05, 0.26), (0, 1.58, -0.3)).box("lamp", "#ff4030", (0.48, 0.12, 0.22), (-0.32, 1.66, -0.3), material="glow").box("lamp", "#4a78ff", (0.48, 0.12, 0.22), (0.32, 1.66, -0.3), material="glow").box("metal", STEEL, (0.14, 0.12, 0.2), (0, 1.66, -0.3))
    arches(p, 0.935, (1.4, -1.4), 0.64, white)
    for s in SIDES:
        p.box("metal", white, (0.08, 0.26, 2.3), (s * 0.89, 0.83, -0.2)).box("metal", STEEL, (0.085, 0.02, 2.3), (s * 0.89, 0.97, -0.2))
        for z in (0.36, -0.72):
            p.box("chrome", "#e6ecee", (0.03, 0.03, 0.15), (s * 0.94, 0.86, z)).box("plain", "#5d6468", (0.012, 0.4, 0.015), (s * 0.935, 0.74, z + 0.42))
        with p.moved(s * 0.935, 0, 0, (0, 90 * s, 0)):
            p.box("sign-police", "#ffffff", (0.9, 0.17, 0.015), (0.2 * s, 0.79, 0.004), fit=("front",), skip=("back",))
        p.box("metal", white, (0.07, 0.1, 0.14), (s * 0.9, 1.0, 0.8))
        p.box("lamp", "#ffffff", (0.34, 0.15, 0.03), (s * 0.68, 0.6, 2.18), fit=("front",), material="glow").box("lamp", "#ffb84a", (0.1, 0.13, 0.03), (s * 0.87, 0.6, 2.17), material="glow").box("lamp", "#ff3a28", (0.34, 0.11, 0.03), (s * 0.7, 0.62, -2.18), material="glow")
        for z, tilt in ((0.75, 22), (-0.36, 0), (-1.16, -16)):
            p.box("metal", white, (0.045, 0.56, 0.05), (s * 0.78, 1.24, z), turn=(-tilt, 0, 0))
    p.box("vents", "#ffffff", (0.8, 0.18, 0.02), (0, 0.6, 2.185), fit=("front",)).box("plate", "#ffffff", (0.44, 0.12, 0.03), (0, 0.39, 2.24), fit=("front",))
    for end in SIDES:
        p.box("rough", "#3a3f42", (1.88, 0.17, 0.12), (0, 0.38, end * 2.18)).box("chrome", "#e6ecee", (1.7, 0.03, 0.125), (0, 0.43, end * 2.18))
    for s in SIDES:
        p.box("metal", "#3a3f42", (0.06, 0.4, 0.05), (s * 0.36, 0.52, 2.235))
    p.rod("metal", DARK, (0.6, 0.85, -1.9), (0.64, 1.7, -2.0), 0.015)


def sports_car(p):
    red, cream = "#d8382a", "#f0e8d4"
    p.box("metal", red, (1.84, 0.3, 4.16), (0, 0.38, 0)).box("rough", "#1f2022", (1.8, 0.1, 4.1), (0, 0.2, 0))
    slope(p, "metal", red, 1.66, (0.52, 2.0), (0.6, 0.62), 0.08)
    p.box("metal", red, (1.68, 0.22, 1.24), (0, 0.63, -1.45)).box("vents", "#4a4d50", (1.1, 0.02, 0.6), (0, 0.745, -1.3), fit=("top",))
    for s in SIDES:
        with p.moved(s * 0.12, 0, 0):
            slope(p, "plain", cream, 0.13, (0.568, 1.99), (0.647, 0.63), 0.02)
            p.box("plain", cream, (0.13, 0.012, 0.5), (0, 1.306, -0.4)).box("plain", cream, (0.13, 0.012, 0.3), (0, 0.746, -1.9))
        p.box("vents", "#3a3d40", (0.26, 0.012, 0.3), (s * 0.55, 0.605, 1.0), turn=(3, 0, 0), fit=("top",))
    p.box("rough", "#2a2c2e", (1.58, 0.14, 0.24), (0, 0.72, 0.5)).box("gauge", "#ffffff", (0.24, 0.09, 0.01), (-0.42, 0.74, 0.375), fit=("back",))
    steering(p, -0.42, 0.73, 0.33, -20)
    seats(p, ((-0.42, -0.38), (0.42, -0.38)), "#8a2a22", 0.55, 0.42)
    p.box("metal", "#26282a", (1.44, 0.05, 1.2), (0, 1.275, -0.23))
    # Wing, sills, lamps and the double exhaust.
    p.box("metal", "#26282a", (1.74, 0.05, 0.3), (0, 0.98, -1.94), turn=(6, 0, 0)).box("metal", red, (1.72, 0.03, 0.06), (0, 1.01, -2.06))
    arches(p, 0.925, (1.35, -1.35), 0.66, red)
    for s in SIDES:
        p.box("metal", red, (0.09, 0.24, 1.6), (s * 0.87, 0.66, -0.1)).box("plain", cream, (0.095, 0.05, 1.6), (s * 0.87, 0.58, -0.1)).box("chrome", "#e6ecee", (0.03, 0.03, 0.14), (s * 0.92, 0.7, -0.45)).box("vents", "#3a3d40", (0.02, 0.16, 0.3), (s * 0.925, 0.46, -0.72), fit=("sides",))
        p.rod("metal", "#26282a", (s * 0.75, 0.74, 0.62), (s * 0.69, 1.27, 0.34), 0.045).rod("metal", "#26282a", (s * 0.72, 0.74, -1.15), (s * 0.69, 1.27, -0.8), 0.07)
        p.box("metal", "#26282a", (0.05, 0.25, 0.14), (s * 0.66, 0.85, -1.93)).box("metal", red, (0.05, 0.17, 0.34), (s * 0.87, 0.97, -1.94))
        p.box("rough", "#1f2022", (0.4, 0.14, 0.03), (s * 0.66, 0.46, 2.075)).box("lamp", "#ffffff", (0.34, 0.09, 0.03), (s * 0.68, 0.46, 2.09), fit=("front",), material="glow").box("lamp", "#ff3a28", (0.56, 0.08, 0.03), (s * 0.58, 0.48, -2.085), material="glow")
        p.round("chrome", "#dfe6e8", 0.12, 0.12, (s * 0.24, 0.24, -2.05), axis="z").box("metal", red, (0.07, 0.09, 0.13), (s * 0.88, 0.84, 0.5))
    p.box("vents", "#ffffff", (0.8, 0.14, 0.02), (0, 0.4, 2.085), fit=("front",)).box("rough", "#26282a", (1.84, 0.05, 0.16), (0, 0.24, 2.06)).box("plate", "#ffffff", (0.44, 0.12, 0.02), (0, 0.4, -2.09), fit=("back",))
    p.box("plain", cream, (0.4, 0.012, 0.4), (0, 0.63, 1.3), turn=(3.3, 0, 0), skip=("bottom",))


# Wrecks. They are solid, so their windows show a painted inside.


def wrecked_wheels(p, w, high, places, wide=0.24):
    """One is flat and one is gone."""
    for i, (s, z) in enumerate((s, z) for z in places for s in SIDES):
        x = s * (w / 2 - wide / 2 - 0.01)
        if i == 1:
            p.box("concrete", "#a39d8e", (0.36, 0.2, 0.42), (x - s * 0.08, 0.1, z)).box("metal", "#7d6a5a", (0.1, 0.2, 0.2), (x, high / 2, z))
        else:
            wheel(p, wide, high, x=x, y=high / 2 - (0.05 if i == 2 else 0), z=z, turn=i * 17)
        if i == 1:
            p.box("plain", "#121314", (0.02, high * 0.8, high * 1.24), (s * (w / 2 - 0.05), high * 0.62, z), skip=("left" if s > 0 else "right",))


def pane(p, x, wide, y, z, high, tile="window-broken"):
    """A window in the side at x."""
    s = 1 if x > 0 else -1
    p.box(tile, "#a9bcc4", (0.02, high, wide), (x, y, z), fit=("sides",), skip=("left" if s > 0 else "right", "ends", "caps"))


def car(p, w, h, d, variant):
    color = ("#8fa3b3", "#8a3a30", "#c2b78a")[variant]
    half = d / 2
    p.box({"all": "metal-worn"}, color, (w - 0.04, 0.5, d - 0.1), (0, 0.6, 0), density=26).box("rough", DARK, (w - 0.2, 0.16, d - 0.3), (0, 0.3, 0))
    p.box("rust", "#ffffff", (w - 0.02, 0.12, d - 0.5), (0, 0.41, 0)).box("metal-worn", shade(color, 1.05), (w - 0.2, 0.06, 1.05), (0, 0.88, half - 0.68), turn=(4, 0, 0)).box("metal-worn", color, (w - 0.2, 0.06, 0.7), (0, 0.87, -half + 0.45))
    # Cabin: dark behind the windows.
    p.box("plain", "#16181a", (w * 0.8, 0.5, d * 0.46), (0, 1.08, -0.2), skip=("bottom",)).box("metal-worn", color, (w * 0.84, 0.08, d * 0.43), (0, 1.39, -0.2)).box("rust", "#ffffff", (0.6, 0.01, 0.5), (0.3, 1.435, -0.4), turn=(0, 20, 0))
    for s in SIDES:
        for z in (d * 0.23 - 0.2, -0.22, -d * 0.23 - 0.2):
            p.rod("metal-worn", color, (s * w * 0.44, 0.84, z * 1.08), (s * w * 0.4, 1.38, z), 0.08)
        pane(p, s * w * 0.405, 0.8, 1.1, 0.26, 0.42, "window-broken" if s > 0 else "window")
        pane(p, s * w * 0.405, 0.78, 1.1, -0.68, 0.42)
        p.box("chrome", "#c9d0d2", (0.03, 0.03, 0.14), (s * (w / 2 - 0.01), 0.74, 0.0)).box("plain", "#2a2c2e", (0.015, 0.42, 0.015), (s * (w / 2 - 0.018), 0.62, 0.62)).box("plain", "#2a2c2e", (0.015, 0.42, 0.015), (s * (w / 2 - 0.018), 0.62, -0.28))
        p.box("lamp" if s > 0 else "rust", "#a9a9a0" if s > 0 else "#ffffff", (0.32, 0.17, 0.03), (s * 0.68, 0.66, half - 0.04), fit=("front",)).box("plain", "#6d2018", (0.32, 0.13, 0.03), (s * 0.68, 0.66, -half + 0.04))
        for z in (half - 0.8, -half + 0.8):
            p.box("plain", "#121314", (0.02, 0.44, 0.76), (s * (w / 2 - 0.022), 0.4, z), skip=("left" if s > 0 else "right",))
    p.box("window-broken", "#a9bcc4", (w * 0.7, 0.45, 0.02), (0, 1.12, d * 0.235 - 0.2), turn=(-8, 0, 0), fit=("front",)).box("window-broken", "#a9bcc4", (w * 0.7, 0.42, 0.02), (0, 1.12, -d * 0.235 - 0.2), turn=(8, 0, 0), fit=("back",))
    p.box("vents", "#a9a9a0", (0.75, 0.17, 0.03), (0, 0.66, half - 0.04), fit=("front",)).box("plate", "#d0d0c4", (0.44, 0.13, 0.03), (0, 0.42, -half + 0.03), fit=("back",))
    p.box("rough", "#4a4d50", (w - 0.02, 0.16, 0.12), (0, 0.44, half - 0.05), turn=(0, 0, 3)).box("rough", "#4a4d50", (w - 0.02, 0.16, 0.12), (0, 0.44, -half + 0.06))
    wrecked_wheels(p, w, 0.6, (half - 0.8, -half + 0.8), 0.2)
    if variant == 1:
        p.box("flesh", "#ffffff", (0.02, 0.24, 0.3), (w / 2 - 0.012, 0.68, 0.3), fit=("right",))


def jeepney(p, w, h, d, variant):
    """King of the road, with everything its owner could afford on it."""
    color, second = (("#c2382c", "#e6b83a"), ("#2f7f94", "#e8dcc0"))[variant]
    half, body = d / 2, w - 0.04
    back = d - 1.5
    z = -half + back / 2
    p.box("metal", color, (body, 0.8, back), (0, 0.98, z), density=26).box("chrome", "#c9d2d5", (body + 0.02, 0.2, back), (0, 0.52, z), density=26).box("rough", DARK, (w - 0.4, 0.2, d - 0.5), (0, 0.4, 0))
    p.box("plain", "#17191b", (body - 0.12, 0.62, back - 0.2), (0, 1.68, z), skip=("caps",)).box("metal", color, (body, 0.2, back + 0.25), (0, 2.08, z + 0.1), density=26).box("chrome", "#dfe6e8", (body + 0.03, 0.05, back + 0.3), (0, 1.99, z + 0.1))
    # The nose.
    p.box("chrome", "#d0d8da", (w * 0.62, 0.62, 1.3), (0, 0.98, half - 0.75), density=26).box("metal", second, (w * 0.5, 0.05, 1.2), (0, 1.31, half - 0.75))
    p.box("vents", "#ffffff", (w * 0.52, 0.46, 0.03), (0, 0.95, half - 0.09), fit=("front",)).box("window-broken", "#a9bcc4", (body - 0.2, 0.58, 0.03), (0, 1.68, z + back / 2 - 0.02), fit=("front",)).box("chrome", "#dfe6e8", (0.05, 0.6, 0.05), (0, 1.68, z + back / 2 + 0.0))
    # A silver horse, half of it still there.
    p.box("chrome", "#e6ecee", (0.05, 0.14, 0.26), (0, 1.42, half - 0.5)).box("chrome", "#e6ecee", (0.05, 0.14, 0.07), (0, 1.52, half - 0.38), turn=(20, 0, 0)).box("chrome", "#e6ecee", (0.04, 0.1, 0.04), (0, 1.33, half - 0.42))
    for s in SIDES:
        x = s * (body / 2 + 0.005)
        with p.moved(x, 0, z, (0, 90 * s, 0)):
            p.box("stripes-jeep", "#ffffff", (back - 0.3, 0.46, 0.02), (0, 1.02, 0.005), fit=("front",), skip=("back",))
            p.box("metal", second, (back, 0.07, 0.03), (0, 1.36, 0.005), skip=("back",))
            for i in range(5):
                p.box("chrome", "#dfe6e8", (0.05, 0.62, 0.04), (-back / 2 + 0.1 + i * (back - 0.2) / 4, 1.68, -0.02), skip=("caps",))
            for i in range(9):
                p.box("cloth", (color, second)[i % 2], (back / 9 - 0.02, 0.1 + 0.03 * (i % 2), 0.02), (-back / 2 + (i + 0.5) * back / 9, 1.92, 0.0))
        p.box("metal", second, (w * 0.19, 0.08, 1.35), (s * w * 0.4, 0.86, half - 0.78)).box("metal", color, (w * 0.17, 0.24, 0.4), (s * w * 0.4, 0.72, half - 0.3))
        p.box("lamp", "#c9c4b0", (0.26, 0.26, 0.05), (s * w * 0.36, 1.03, half - 0.08), fit=("front",)).box("chrome", "#dfe6e8", (0.32, 0.32, 0.1), (s * w * 0.36, 1.03, half - 0.14))
        p.box("lamp", "#a8322a", (0.16, 0.12, 0.03), (s * 0.85, 0.75, -half + 0.0)).rod("chrome", "#dfe6e8", (s * w * 0.4, 0.9, half - 0.2), (s * w * 0.44, 1.5, half - 0.2), 0.03).box("plain", "#9fc0d0", (0.14, 0.2, 0.02), (s * w * 0.44, 1.5, half - 0.18))
    p.box("sign-jeep-1", "#ffffff", (1.5, 0.3, 0.04), (0, 2.29, z + back / 2 + 0.1), fit=("front",)).box("plain", "#17191b", (0.8, 1.2, 0.02), (0, 1.3, -half + 0.0)).box("chrome", "#dfe6e8", (0.9, 0.06, 0.12), (0, 0.45, -half + 0.05)).box("chrome", "#dfe6e8", (w * 0.86, 0.13, 0.1), (0, 0.55, half - 0.05)).box("plate", "#ffffff", (0.44, 0.13, 0.02), (0, 0.55, half + 0.005), fit=("front",))
    # Rack with luggage that nobody came back for.
    for s in SIDES:
        p.box("chrome", "#c9d2d5", (0.04, 0.04, back - 0.6), (s * 0.85, 2.36, z))
        for i in range(4):
            p.box("chrome", "#c9d2d5", (0.03, 0.2, 0.03), (s * 0.85, 2.27, z - back / 2 + 0.5 + i * (back - 1) / 3))
    p.box("cloth-filthy", "#b09a70", (0.7, 0.18, 0.9), (-0.3, 2.27, z + 0.5), turn=(0, 9, 0)).box("cardboard", "#d0b080", (0.5, 0.2, 0.5), (0.4, 2.28, z - 0.8), turn=(0, -14, 0))
    wrecked_wheels(p, w, 0.74, (half - 0.85, -half + 1.0))


def truck(p, w, h, d, _):
    """An army truck with a canvas over its load."""
    green, half = "#7d8a5c", d / 2
    p.box("metal-worn", green, (w - 0.04, 1.5, 1.9), (0, 1.35, half - 1.0), density=24).box("metal-worn", shade(green, 1.05), (w * 0.9, 0.12, 1.5), (0, 2.16, half - 1.05)).box("rough", DARK, (w - 0.5, 0.3, d - 0.4), (0, 0.6, 0))
    p.box("window-broken", "#a9bcc4", (w * 0.84, 0.62, 0.03), (0, 1.75, half - 0.035), fit=("front",)).box("metal", green, (0.08, 0.64, 0.05), (0, 1.75, half - 0.03)).box("vents", "#b0b89a", (1.1, 0.5, 0.03), (0, 1.05, half - 0.035), fit=("front",)).box("radiation", "#ffffff", (0.3, 0.3, 0.02), (0.85, 1.36, half - 0.03), fit=("front",))
    p.box("metal", shade(green, 0.65), (w, 0.26, 0.16), (0, 0.65, half - 0.08)).box("plate", "#e0e0d0", (0.5, 0.14, 0.02), (0, 0.65, half + 0.005), fit=("front",))
    bed = d - 2.1
    z = -half + bed / 2
    p.box("planks", "#8a845e", (w, 0.2, bed), (0, 0.98, z), density=24)
    for s in SIDES:
        x = s * (w / 2 - 0.04)
        pane(p, s * (w / 2 - 0.01), 0.8, 1.72, half - 0.85, 0.52, "window" if s > 0 else "window-broken")
        p.box("metal", shade(green, 0.6), (0.02, 1.2, 0.02), (s * (w / 2 - 0.012), 1.3, half - 1.45)).box("lamp", "#c9c4b0", (0.28, 0.28, 0.04), (s * 0.95, 0.98, half - 0.03), fit=("front",)).box("metal", shade(green, 0.75), (0.5, 0.07, 1.2), (s * (w / 2 - 0.27), 1.08, half - 1.0))
        for i in range(3):
            p.box("planks", ("#96906a", "#8a845e", "#a09a72")[i], (0.07, 0.24, bed), (x, 1.22 + i * 0.27, z), density=24)
        for i in range(4):
            p.box("metal", shade(green, 0.65), (0.1, 0.9, 0.1), (x, 1.45, z - bed / 2 + 0.12 + i * (bed - 0.24) / 3))
    p.box("planks", "#96906a", (w, 0.8, 0.08), (0, 1.48, -half + 0.05), density=24).box("lamp", "#a8322a", (0.2, 0.14, 0.03), (0.95, 0.9, -half - 0.0)).box("lamp", "#a8322a", (0.2, 0.14, 0.03), (-0.95, 0.9, -half - 0.0))
    # Canvas over hoops.
    for wide, y, high in ((w - 0.02, 2.2, 0.55), (w - 0.35, 2.55, 0.35), (w - 0.95, 2.76, 0.2)):
        p.box("camo", "#a8ac80", (wide, high, bed - 0.12), (0, y, z), density=18)
    for i in range(4):
        p.box("webbing", "#5d6444", (w + 0.0, 0.5, 0.06), (0, 2.18, z - bed / 2 + 0.3 + i * (bed - 0.6) / 3))
    p.box("plain", "#16181a", (w * 0.62, 0.62, 0.02), (0, 2.2, -half + 0.05))
    wrecked_wheels(p, w, 0.95, (half - 1.0, -half + 2.1, -half + 0.95), 0.3)


def dead_tricycle(p, w, h, d, variant):
    color, second = (("#3f8f68", "#e6b83a"), ("#c98a2e", "#2f6f94"))[variant]
    half = d / 2
    # Sidecar, turned to rust in places, and what is left of the motorcycle.
    p.box("metal-worn", color, (1.15, 0.56, d * 0.76), (0.36, 0.62, -0.05), density=26).box("metal", second, (1.17, 0.1, d * 0.765), (0.36, 0.7, -0.05)).box("rust", "#ffffff", (1.17, 0.14, d * 0.765), (0.36, 0.42, -0.05)).box("plain", "#17191b", (0.95, 0.02, d * 0.6), (0.36, 0.905, -0.05)).box("leather", "#7a3a30", (0.9, 0.4, 0.12), (0.36, 1.06, -half + 0.4), turn=(-8, 0, 0))
    p.box("stripes-jeep", "#d0d0c4", (1.0, 0.2, 0.02), (0.36, 0.78, half - 0.26), fit=("front",)).box("plate", "#d0d0c4", (0.36, 0.12, 0.02), (0.36, 0.5, half - 0.26), fit=("front",))
    x = -0.62
    p.box("metal", "#7d868b", (0.22, 0.3, 0.34), (x, 0.45, 0.05)).box("metal-worn", color, (0.26, 0.2, 0.44), (x, 0.76, 0.28)).box("leather", SEAT, (0.26, 0.1, 0.85), (x, 0.69, -0.38), turn=(3, 0, 0)).rod("rust", "#ffffff", (x, 0.62, -0.1), (x, 0.32, -0.7), 0.07).rod("rust", "#ffffff", (x, 0.95, 0.5), (x, 0.32, 0.78), 0.07)
    p.box("rough", DARK, (0.56, 0.04, 0.04), (x, 1.02, 0.48), turn=(0, 18, 8)).box("lamp", "#a9a490", (0.16, 0.15, 0.1), (x, 0.88, 0.62), fit=("front",))
    p.box("corrugated-rust", "#e0dccc", (w - 0.05, 0.06, d * 0.9), (0, h - 0.06, 0), turn=(2, 0, -2)).box("cloth", second, (w - 0.1, 0.14, 0.03), (0, h - 0.16, d * 0.44))
    for px, pz in ((0.88, 0.8), (0.88, -0.85), (-0.12, 0.8), (-0.12, -0.85), (-0.88, -0.85)):
        p.box("metal", "#a3adb1", (0.05, h - 0.45 if px > -0.5 else 0.9, 0.05), (px, (h + 0.35) / 2 if px > -0.5 else 1.15, pz), skip=("caps",))
    p.rod("metal", "#a3adb1", (-0.88, 0.72, -0.85), (-0.66, 0.6, -0.85), 0.05)
    wheel(p, 0.12, 0.55, True, x=x, y=0.25, z=0.84)
    wheel(p, 0.12, 0.55, True, x=x, y=0.27, z=-0.84, turn=25)
    wheel(p, 0.12, 0.5, True, x=0.92, y=0.23, z=-0.2, turn=40)


WRECKS = {"car": car, "jeepney": jeepney, "truck": truck, "tricycle": dead_tricycle}
