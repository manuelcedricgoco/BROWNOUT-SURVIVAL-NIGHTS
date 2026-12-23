"""A worn .45 pistol."""

from brownout import held, studio


def draw():
    g = held.Layers((-0.025, -0.115, -0.09), (0.025, 0.07, 0.145), 0.0008)
    # Slide, with grooves to pull it by, and the port the cases fly out of.
    g.box("gunmetal", (0.026, 0.027, 0.196), (0, 0.037, 0.032), rounded=0.003)
    g.box("gunmetal", (0.02, 0.012, 0.196), (0, 0.049, 0.032), rounded=0.0045, soft=0.003)
    for index in range(7):
        for side in (-1, 1):
            g.box("gunmetal", (0.003, 0.022, 0.0016), (side * 0.0135, 0.038, -0.058 + index * 0.0038), rounded=0.0003, carve=True)
    g.box("gunmetal", (0.012, 0.012, 0.034), (0.011, 0.05, 0.03), rounded=0.001, carve=True)
    g.box("dark", (0.015, 0.012, 0.032), (0.0, 0.043, 0.03), rounded=0.001)
    # Barrel and spring guide.
    g.tube("steel", (0, 0.04, 0.12), (0, 0.04, 0.1335), 0.0078)
    g.tube("steel", (0, 0.04, 0.11), (0, 0.04, 0.14), 0.0056, carve=True)
    g.tube("dark", (0, 0.04, 0.10), (0, 0.04, 0.122), 0.006)
    g.tube("steel", (0, 0.0255, 0.12), (0, 0.0255, 0.131), 0.0052)
    # Frame, trigger guard and trigger.
    g.box("gunmetal", (0.023, 0.02, 0.15), (0, 0.016, 0.03), rounded=0.002)
    g.box("gunmetal", (0.018, 0.012, 0.06), (0, 0.008, 0.075), rounded=0.002, soft=0.002)
    ring = [(0.006, 0.047), (-0.014, 0.043), (-0.02, 0.03), (-0.02, 0.012), (-0.017, -0.004), (-0.012, -0.02)]
    for (y1, z1), (y2, z2) in zip(ring, ring[1:]):
        g.rod("gunmetal", (0, y1, z1), (0, y2, z2), 0.0036, flat=1)
    g.rod("steel", (0, 0.006, 0.016), (0, -0.008, 0.02), 0.0032)
    # Grip with wooden plates and a magazine in it.
    g.box("gunmetal", (0.024, 0.1, 0.044), (0, -0.04, -0.038), turn=-15, rounded=0.004, soft=0.004)
    for side in (-1, 1):
        g.box("wood", (0.007, 0.078, 0.036), (side * 0.0125, -0.04, -0.038), turn=-15, rounded=0.003)
        g.rod("steel", (side * 0.0155, -0.013, -0.031), (side * 0.0162, -0.013, -0.031), 0.0032)
        g.rod("steel", (side * 0.0155, -0.067, -0.0455), (side * 0.0162, -0.067, -0.0455), 0.0032)
    g.box("dark", (0.021, 0.007, 0.043), (0, -0.0915, -0.0515), turn=-15, rounded=0.002)
    # Hammer, beaver tail, safety and sights.
    g.rod("gunmetal", (0, 0.03, -0.064), (0, 0.052, -0.077), 0.0042)
    g.rod("gunmetal", (0, 0.017, -0.05), (0, 0.016, -0.08), 0.006, 0.0035, soft=0.004)
    g.box("gunmetal", (0.004, 0.006, 0.02), (-0.0135, 0.02, -0.045), rounded=0.001)
    g.box("dark", (0.016, 0.007, 0.007), (0, 0.0565, -0.058), rounded=0.001)
    g.box("dark", (0.0035, 0.01, 0.01), (0, 0.06, -0.058), rounded=0.0003, carve=True)
    g.box("dark", (0.0032, 0.007, 0.011), (0, 0.0565, 0.12), rounded=0.001)
    return g


def build():
    studio.start()
    detailed = draw().build("pistol", held.substance)
    pistol = held.finish(detailed, "pistol", 1700, 512, 0.42, 0.8)
    studio.export("weapons/pistol.glb", (pistol,))
    studio.picture("pistol", held.at(0, -0.01, 0.03), 0.42, angle=-60, height=0.25, size=(520, 420))
