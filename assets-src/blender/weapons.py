"""Every weapon, as large as it is, pointing to +z with the grip at the origin. Also the muzzle flash."""

import math

from blocky.kit import Kit, Piece, shade

STEEL = "#aeb6ba"
EDGE = "#e2e8ea"
GUN = "#474c52"
DARK = "#2c2f33"
WOOD = "#9a6a3f"
BRASS = "#d9b86a"


def build():
    kit = Kit("weapons/weapons")
    for name, draw in WEAPONS.items():
        piece = Piece(name, density=190)
        draw(piece)
        kit.add(piece, ao=0.5, reach=0.03)
    flash = Piece("muzzleFlash", density=190)
    for turn in (0, 45):
        flash.box("plain", "#ffb84a", (0.13, 0.03, 0.05), (0, 0, 0.02), turn=(0, 0, turn), material="glow").box("plain", "#ffb84a", (0.03, 0.13, 0.05), (0, 0, 0.02), turn=(0, 0, turn), material="glow")
    flash.box("plain", "#fff0c0", (0.055, 0.055, 0.1), (0, 0, 0.03), material="glow").box("plain", "#ffd98a", (0.03, 0.03, 0.18), (0, 0, 0.06), material="glow")
    kit.add(flash, ao=0)
    fire = Piece("flames", density=20)
    flames(fire)
    kit.add(fire, ao=0)
    torch = Piece("flashlight", density=190)
    flashlight(torch)
    kit.add(torch, ao=0.4, reach=0.03)
    kit.export()


def flames(p):
    """As wide as a bottle burns. Red at the tips and hottest at the bottom, tallest in the middle."""
    for ring, (count, reach, high, wide) in enumerate(((1, 0, 1.5, 0.62), (5, 0.75, 1.05, 0.52), (9, 1.6, 0.6, 0.42))):
        for i in range(count):
            angle = i / count * math.tau + ring * 0.4
            tall = high * (0.8 + (i * 7 % 5) * 0.1)
            with p.moved(math.sin(angle) * reach, 0, math.cos(angle) * reach, (0, math.degrees(angle), 0)):
                red = "#ff8a1f" if i % 3 == 1 else "#f2611c"
                p.box("plain", red, (wide * 0.8, tall * 0.55, wide * 0.8), (0, tall * 0.275, 0), skip=("bottom",), material="glow")
                p.box("plain", red, (wide * 0.5, tall * 0.35, wide * 0.5), (wide * 0.1, tall * 0.68, 0), turn=(0, 25, 0), skip=("bottom",), material="glow")
                p.box("plain", red, (wide * 0.24, tall * 0.2, wide * 0.24), (wide * 0.02, tall * 0.92, wide * 0.05), skip=("bottom",), material="glow")
                p.box("plain", "#ffa92b", (wide, tall * 0.34, wide), (0, tall * 0.17, 0), turn=(0, 20, 0), skip=("bottom",), material="glow")
                p.box("plain", "#ffe07a", (wide * 1.12, tall * 0.15, wide * 1.12), (0, tall * 0.075, 0), turn=(0, 45, 0), skip=("bottom",), material="glow")


def flashlight(p):
    """In the left hand of others, so that everybody sees which way they look."""
    p.box("rough", "#3a3d41", (0.034, 0.034, 0.13), (0, 0, 0)).box("metal", "#c23a2a", (0.037, 0.037, 0.02), (0, 0, -0.03)).box("metal", "#4a4e53", (0.056, 0.056, 0.045), (0, 0, 0.082)).box("plain", "#e0b83a", (0.012, 0.01, 0.02), (0, 0.021, 0.02))
    p.box("lamp", "#ffffff", (0.046, 0.046, 0.012), (0, 0, 0.106), material="glow")


def blade(p, color, points, thick, edge=0.009):
    """Steps from the guard to the tip: (from z, to z, top, bottom)."""
    for start, end, top, bottom in points:
        z, long = (start + end) / 2, end - start
        p.box("metal-worn", color, (thick, top - bottom, long), (0, (top + bottom) / 2, z))
        p.box("metal", EDGE, (thick * 0.45, edge, long), (0, bottom - edge / 2 + 0.001, z))


def knife(p):
    blade(p, STEEL, ((0, 0.13, 0.018, -0.015), (0.13, 0.16, 0.018, -0.008), (0.16, 0.185, 0.018, 0.002), (0.185, 0.2, 0.018, 0.01)), 0.008, 0.006)
    p.box("metal", shade(STEEL, 0.7), (0.0085, 0.006, 0.1), (0, 0.012, 0.06))
    p.box("metal", DARK, (0.03, 0.054, 0.012), (0, 0, -0.006))
    p.box("handle-wrap", "#b9b0a6", (0.024, 0.034, 0.105), (0, 0, -0.064))
    p.box("metal", STEEL, (0.027, 0.038, 0.012), (0, 0, -0.122))


def bolo(p):
    blade(p, "#b3b7b6", ((0, 0.1, 0.022, -0.02), (0.1, 0.2, 0.024, -0.028), (0.2, 0.3, 0.026, -0.036), (0.3, 0.38, 0.028, -0.042), (0.38, 0.41, 0.026, -0.03), (0.41, 0.435, 0.02, -0.012)), 0.01)
    p.box("metal", BRASS, (0.028, 0.045, 0.014), (0, 0, -0.005))
    p.box("wood", WOOD, (0.028, 0.038, 0.1), (0, 0, -0.06)).box("wood", shade(WOOD, 0.8), (0.03, 0.05, 0.035), (0, -0.005, -0.122))
    for z in (-0.035, -0.085):
        p.box("metal", BRASS, (0.031, 0.009, 0.009), (0, 0, z))
    p.box("webbing", "#a8382c", (0.012, 0.055, 0.012), (0, -0.045, -0.128))


def machete(p):
    blade(p, "#868e91", ((0, 0.18, 0.024, -0.024), (0.18, 0.34, 0.026, -0.03), (0.34, 0.46, 0.028, -0.04), (0.46, 0.5, 0.028, -0.034), (0.5, 0.53, 0.026, -0.018), (0.53, 0.55, 0.02, 0.0)), 0.009)
    p.box("rust", "#ffffff", (0.0095, 0.02, 0.09), (0, 0.012, 0.27)).box("rust", "#ffffff", (0.0095, 0.03, 0.04), (0, -0.01, 0.42))
    p.box("rough", "#33363a", (0.028, 0.042, 0.14), (0, 0, -0.072)).box("rough", "#26282b", (0.031, 0.058, 0.03), (0, -0.007, -0.142))
    for z in (-0.03, -0.075, -0.12):
        p.box("metal", "#d8dcdd", (0.032, 0.012, 0.012), (0, 0, z))


def sword(p):
    blade(p, "#c6ced2", ((0.03, 0.24, 0.021, -0.021), (0.24, 0.44, 0.019, -0.019), (0.44, 0.6, 0.017, -0.017), (0.6, 0.66, 0.013, -0.013), (0.66, 0.7, 0.007, -0.007)), 0.01, 0.005)
    p.box("metal", "#7f888d", (0.0115, 0.009, 0.5), (0, 0, 0.29))
    p.box("metal", BRASS, (0.026, 0.13, 0.02), (0, 0, 0.018))
    for side in (-1, 1):
        p.box("metal", shade(BRASS, 1.1), (0.03, 0.026, 0.03), (0, side * 0.075, 0.024))
    p.box("handle-wrap", "#c98a6a", (0.025, 0.031, 0.13), (0, 0, -0.058)).box("metal", BRASS, (0.036, 0.042, 0.03), (0, 0, -0.138)).box("plain", "#a8281e", (0.038, 0.016, 0.014), (0, 0, -0.138))


def spiked_bat(p):
    for start, end, wide in ((-0.13, 0.1, 0.032), (0.1, 0.24, 0.04), (0.24, 0.36, 0.05), (0.36, 0.56, 0.058)):
        p.round("wood", "#c49a66", wide, end - start, (0, 0, (start + end) / 2), axis="z")
    p.round("handle-wrap", "#c9bfb4", 0.037, 0.12, (0, 0, -0.06), axis="z").round("wood", "#8a6a44", 0.045, 0.018, (0, 0, -0.135), axis="z")
    p.round("webbing", "#c9c4b4", 0.063, 0.035, (0, 0, 0.3), axis="z")
    for z, turn in ((0.36, 0), (0.41, 60), (0.45, 120), (0.49, 30), (0.53, 90)):
        with p.moved(0, 0, z, (0, 0, turn)):
            p.box("metal-worn", STEEL, (0.13, 0.006, 0.006))
            for side in (-1, 1):
                p.box("metal", EDGE, (0.004, 0.014, 0.014), (side * 0.036, 0, 0))
    p.box("flesh", "#ffffff", (0.034, 0.012, 0.06), (0.008, 0.028, 0.45))


def molotov(p):
    p.round("plain", "#6f9a58", 0.075, 0.13, (0, 0.005, 0)).round("plain", "#c98a2e", 0.077, 0.075, (0, -0.02, 0))
    p.round("plain", "#7fae66", 0.055, 0.03, (0, 0.083, 0)).round("plain", "#6f9a58", 0.03, 0.06, (0, 0.125, 0)).round("plain", "#5c8248", 0.036, 0.014, (0, 0.156, 0))
    p.box("label", "#f2e3b8", (0.045, 0.05, 0.004), (0, 0.02, 0.038), fit=("front",))
    p.box("plain", "#a8cf90", (0.006, 0.09, 0.006), (0.022, 0.01, 0.03))
    p.box("cloth-filthy", "#e6dfca", (0.024, 0.045, 0.024), (0.002, 0.18, 0), turn=(0, 0, 10)).box("cloth-filthy", "#cfc6ac", (0.012, 0.05, 0.02), (0.018, 0.15, 0), turn=(0, 0, 18))
    for x, y, size, color in ((0, 0.213, 0.026, "#ff7a1a"), (0.003, 0.236, 0.018, "#ffa83a"), (-0.003, 0.256, 0.01, "#ffd97a")):
        p.box("plain", color, (size, size, size), (x, y, 0), turn=(0, 30, 0), material="glow")


def pistol(p):
    p.box("metal", GUN, (0.03, 0.034, 0.19), (0, 0.032, 0.03)).box("metal", shade(GUN, 1.25), (0.022, 0.008, 0.186), (0, 0.052, 0.03))
    p.box("rough", DARK, (0.027, 0.026, 0.15), (0, 0.004, 0.036))
    for z in (-0.052, -0.043, -0.034, -0.025):
        p.box("metal", shade(GUN, 0.55), (0.0315, 0.026, 0.004), (0, 0.032, z))
    p.box("metal", "#8d9499", (0.0315, 0.014, 0.035), (0, 0.036, 0.045))
    p.box("handle-wrap", "#c98f62", (0.03, 0.092, 0.044), (0, -0.045, -0.042), turn=(14, 0, 0)).box("rough", DARK, (0.026, 0.1, 0.048), (0, -0.043, -0.041), turn=(14, 0, 0))
    p.box("metal", DARK, (0.027, 0.012, 0.052), (0, -0.093, -0.053), turn=(14, 0, 0))
    p.box("metal", GUN, (0.008, 0.006, 0.055), (0, -0.036, 0.012)).box("metal", GUN, (0.008, 0.032, 0.006), (0, -0.022, 0.038)).box("metal", "#8d9499", (0.006, 0.022, 0.007), (0, -0.018, 0.004), turn=(-15, 0, 0))
    p.box("metal", GUN, (0.012, 0.02, 0.012), (0, 0.044, -0.07), turn=(-25, 0, 0))
    p.box("plain", "#e8e2d0", (0.005, 0.007, 0.005), (0, 0.059, 0.115)).box("rough", "#17191b", (0.02, 0.009, 0.01), (0, 0.059, -0.055))
    p.box("plain", "#0c0d0e", (0.013, 0.013, 0.003), (0, 0.034, 0.1255))


def shotgun(p):
    p.round("metal", GUN, 0.024, 0.52, (0, 0.034, 0.2), axis="z").round("metal", shade(GUN, 0.85), 0.021, 0.42, (0, 0.007, 0.17), axis="z")
    p.box("metal", GUN, (0.008, 0.024, 0.02), (0, 0.02, 0.37)).box("plain", BRASS, (0.006, 0.009, 0.006), (0, 0.05, 0.45)).box("plain", "#0c0d0e", (0.015, 0.015, 0.004), (0, 0.034, 0.461))
    p.box("wood", WOOD, (0.04, 0.036, 0.16), (0, 0.003, 0.21))
    for z in range(6):
        p.box("wood", shade(WOOD, 0.6), (0.042, 0.032, 0.007), (0, 0.003, 0.15 + z * 0.024))
    p.box("metal", "#5a6067", (0.036, 0.058, 0.17), (0, 0.012, -0.065)).box("plain", "#15171a", (0.0375, 0.018, 0.06), (0, 0.024, -0.05)).box("metal", "#b9bec1", (0.038, 0.01, 0.03), (0.0008, 0.024, -0.06))
    p.box("metal", DARK, (0.01, 0.006, 0.07), (0, -0.046, -0.1)).box("metal", DARK, (0.01, 0.03, 0.006), (0, -0.032, -0.067)).box("metal", "#8d9499", (0.007, 0.022, 0.007), (0, -0.028, -0.1), turn=(-12, 0, 0))
    p.box("wood", WOOD, (0.034, 0.045, 0.09), (0, -0.012, -0.175), turn=(18, 0, 0)).box("wood", shade(WOOD, 1.08), (0.036, 0.075, 0.15), (0, -0.036, -0.265), turn=(8, 0, 0)).box("rough", "#2a201a", (0.038, 0.082, 0.018), (0, -0.046, -0.343), turn=(8, 0, 0))
    for z in range(4):
        p.box("plain", "#c23a2a", (0.014, 0.034, 0.013), (0.023, -0.03, -0.225 - z * 0.02)).box("metal", BRASS, (0.0145, 0.01, 0.0135), (0.023, -0.051, -0.225 - z * 0.02))


def semi_auto(p):
    p.round("metal", DARK, 0.018, 0.26, (0, 0.032, 0.4), axis="z").round("metal", GUN, 0.026, 0.045, (0, 0.032, 0.525), axis="z").box("plain", "#0c0d0e", (0.01, 0.01, 0.004), (0, 0.032, 0.549))
    p.box("rough", "#3a3e42", (0.042, 0.046, 0.22), (0, 0.028, 0.2))
    for z in range(6):
        p.box("rough", "#1c1e20", (0.044, 0.012, 0.018), (0, 0.032, 0.115 + z * 0.034))
    p.box("metal", GUN, (0.012, 0.045, 0.012), (0, 0.068, 0.305)).box("metal", GUN, (0.022, 0.012, 0.018), (0, 0.055, 0.305))
    p.box("metal", GUN, (0.038, 0.044, 0.22), (0, 0.032, -0.015)).box("metal", shade(GUN, 0.85), (0.036, 0.034, 0.17), (0, -0.004, -0.02))
    p.box("plain", "#15171a", (0.0395, 0.016, 0.06), (0, 0.036, 0.0)).box("metal", "#b98b3e", (0.0398, 0.008, 0.045), (0.0004, 0.036, 0.0))
    p.box("metal", DARK, (0.024, 0.075, 0.056), (0, -0.05, 0.04), turn=(-6, 0, 0)).box("metal", shade(DARK, 1.2), (0.024, 0.065, 0.056), (0, -0.112, 0.052), turn=(-18, 0, 0))
    p.box("rough", DARK, (0.028, 0.08, 0.036), (0, -0.054, -0.088), turn=(20, 0, 0)).box("metal", DARK, (0.008, 0.006, 0.05), (0, -0.036, -0.042)).box("metal", "#8d9499", (0.006, 0.02, 0.006), (0, -0.025, -0.045))
    p.round("metal", GUN, 0.026, 0.1, (0, 0.028, -0.165), axis="z").box("rough", "#3a3e42", (0.034, 0.05, 0.12), (0, 0.016, -0.235)).box("rough", "#3a3e42", (0.034, 0.045, 0.05), (0, -0.026, -0.272)).box("rough", "#1c1e20", (0.036, 0.1, 0.014), (0, -0.003, -0.302))
    p.box("metal", GUN, (0.016, 0.014, 0.11), (0, 0.062, -0.01)).box("metal", GUN, (0.014, 0.026, 0.014), (0, 0.078, 0.03)).box("metal", GUN, (0.014, 0.026, 0.014), (0, 0.078, -0.055)).box("metal", shade(GUN, 1.15), (0.018, 0.012, 0.115), (0, 0.092, -0.012))


def machine_gun(p):
    p.round("metal", DARK, 0.03, 0.34, (0, 0.032, 0.42), axis="z").round("metal", GUN, 0.042, 0.05, (0, 0.032, 0.59), axis="z").box("plain", "#0c0d0e", (0.014, 0.014, 0.004), (0, 0.032, 0.617))
    for z in range(7):
        p.box("metal", "#5d6368", (0.036, 0.036, 0.01), (0, 0.032, 0.29 + z * 0.035))
    p.box("metal-plate", "#545a5e", (0.062, 0.058, 0.2), (0, 0.028, 0.18), density=300).box("metal", GUN, (0.06, 0.09, 0.27), (0, 0.02, -0.03)).box("metal", shade(GUN, 1.2), (0.056, 0.018, 0.2), (0, 0.072, -0.02))
    p.box("metal", DARK, (0.014, 0.034, 0.014), (0, 0.095, -0.1)).box("metal", DARK, (0.014, 0.034, 0.014), (0, 0.095, 0.05)).box("rough", DARK, (0.02, 0.016, 0.17), (0, 0.112, -0.025))
    p.box({"all": "metal-worn", "sides": "radiation"}, {"all": "#6f7750", "sides": "#dfe0c8"}, (0.088, 0.12, 0.13), (-0.012, -0.088, 0.04), fit=("sides",)).box("metal", "#545b3a", (0.092, 0.014, 0.134), (-0.012, -0.034, 0.04))
    for i in range(6):
        p.box("metal", BRASS, (0.011, 0.045, 0.011), (-0.046 + i * 0.002, -0.012 + i * 0.007, 0.012 + i * 0.012), turn=(90, 0, 0)).box("metal", "#a5663a", (0.008, 0.014, 0.008), (-0.046 + i * 0.002, -0.012 + i * 0.007, 0.042 + i * 0.012), turn=(90, 0, 0))
    p.box("rough", DARK, (0.034, 0.085, 0.04), (0, -0.064, -0.12), turn=(18, 0, 0)).box("metal", DARK, (0.01, 0.006, 0.055), (0, -0.05, -0.068))
    p.box("wood", "#7a5232", (0.042, 0.07, 0.15), (0, 0.004, -0.235)).box("wood", "#7a5232", (0.042, 0.035, 0.07), (0, -0.038, -0.273)).box("metal", DARK, (0.045, 0.115, 0.014), (0, -0.01, -0.314))
    for side in (-1, 1):
        p.rod("metal", GUN, (side * 0.012, 0.01, 0.42), (side * 0.03, -0.01, 0.2), 0.011)


def sniper(p):
    p.round("metal", DARK, 0.02, 0.46, (0, 0.036, 0.51), axis="z").round("metal", GUN, 0.032, 0.06, (0, 0.036, 0.765), axis="z").box("plain", "#0c0d0e", (0.011, 0.011, 0.004), (0, 0.036, 0.797))
    p.box("wood", "#7d5a36", (0.042, 0.046, 0.4), (0, 0.004, 0.13)).box("wood", shade("#7d5a36", 0.8), (0.034, 0.03, 0.06), (0, 0.006, 0.36))
    p.box("metal", GUN, (0.034, 0.032, 0.25), (0, 0.037, 0.02)).box("plain", "#15171a", (0.0355, 0.012, 0.06), (0, 0.044, 0.02))
    p.box("metal", DARK, (0.026, 0.045, 0.07), (0, -0.038, 0.06))
    p.box("wood", "#7d5a36", (0.034, 0.06, 0.09), (0, -0.03, -0.1), turn=(24, 0, 0)).box("wood", shade("#7d5a36", 1.08), (0.036, 0.078, 0.19), (0, -0.022, -0.22), turn=(5, 0, 0)).box("leather", "#5a4636", (0.04, 0.03, 0.11), (0, 0.022, -0.21), turn=(5, 0, 0)).box("rough", "#1c1a18", (0.038, 0.095, 0.018), (0, -0.032, -0.32), turn=(5, 0, 0))
    p.rod("metal", "#b9c0c4", (0.015, 0.04, -0.06), (0.05, 0.026, -0.066), 0.01).box("metal", DARK, (0.018, 0.018, 0.018), (0.056, 0.022, -0.066))
    p.round("rough", "#2a2d30", 0.034, 0.2, (0, 0.095, 0.05), axis="z").round("rough", "#1f2224", 0.05, 0.055, (0, 0.095, 0.165), axis="z").round("rough", "#1f2224", 0.044, 0.045, (0, 0.095, -0.062), axis="z")
    p.box("plain", "#6fa3cc", (0.034, 0.034, 0.003), (0, 0.095, 0.194)).box("plain", "#35506b", (0.028, 0.028, 0.003), (0, 0.095, -0.0855)).box("metal", GUN, (0.018, 0.018, 0.018), (0, 0.12, 0.05)).box("metal", GUN, (0.018, 0.018, 0.018), (0.022, 0.095, 0.05))
    for z in (-0.005, 0.105):
        p.box("metal", GUN, (0.016, 0.036, 0.018), (0, 0.066, z))
    for side in (-1, 1):
        p.rod("metal", GUN, (side * 0.01, 0.0, 0.36), (side * 0.034, -0.02, 0.16), 0.01)
    for z in (-0.18, -0.24):
        p.box("cloth-filthy", "#8a8f6a", (0.041, 0.083, 0.022), (0, -0.02, z), turn=(5, 0, 0))


def crowbar(p):
    red = "#b83a2a"
    p.box("metal", red, (0.022, 0.022, 0.56), (0, 0, 0.14)).box("metal-worn", shade(red, 0.9), (0.0225, 0.0225, 0.1), (0, 0, 0.3))
    # The claw at the end, and the flat one below the hand.
    p.box("metal", red, (0.022, 0.05, 0.022), (0, 0.016, 0.43)).box("metal", red, (0.022, 0.022, 0.05), (0, 0.044, 0.418), turn=(25, 0, 0))
    for side in (-1, 1):
        p.box("metal", EDGE, (0.009, 0.012, 0.06), (side * 0.009, 0.05, 0.375), turn=(14, 0, 0))
    p.box("metal", red, (0.024, 0.016, 0.04), (0, 0.004, -0.155), turn=(16, 0, 0)).box("metal", EDGE, (0.032, 0.007, 0.05), (0, 0.013, -0.19), turn=(16, 0, 0))
    p.box("handle-wrap", "#3a3a3c", (0.027, 0.027, 0.13), (0, 0, -0.06))


def axe(p):
    """The blade looks down, as it does in the hand."""
    p.box("wood", WOOD, (0.028, 0.042, 0.4), (0, 0, 0.15), grain="all").box("wood", shade(WOOD, 0.95), (0.028, 0.04, 0.16), (0, 0.002, 0.42), grain="all")
    p.box("wood", shade(WOOD, 0.85), (0.03, 0.045, 0.12), (0, -0.004, -0.1), grain="all").box("wood", shade(WOOD, 0.7), (0.034, 0.06, 0.03), (0, -0.008, -0.165))
    p.box("handle-wrap", "#8e3a2c", (0.031, 0.046, 0.1), (0, 0, -0.02))
    # The head, thin towards its edge, and red where the paint is left.
    p.box("metal-worn", "#a8322a", (0.042, 0.075, 0.085), (0, 0.004, 0.45)).box("metal", "#6d767b", (0.036, 0.05, 0.075), (0, 0.056, 0.45))
    for y, wide, thick in ((-0.048, 0.1, 0.03), (-0.078, 0.128, 0.021), (-0.104, 0.156, 0.013)):
        p.box("metal", "#939ca1", (thick, 0.034, wide), (0, y, 0.45))
    p.box("metal", EDGE, (0.006, 0.02, 0.166), (0, -0.127, 0.45))
    p.box("metal", STEEL, (0.012, 0.03, 0.02), (0, 0.004, 0.505))


WEAPONS = {
    "knife": knife,
    "bolo": bolo,
    "machete": machete,
    "sword": sword,
    "spikedBat": spiked_bat,
    "crowbar": crowbar,
    "axe": axe,
    "molotov": molotov,
    "pistol": pistol,
    "shotgun": shotgun,
    "semiAuto": semi_auto,
    "machineGun": machine_gun,
    "sniper": sniper,
}
