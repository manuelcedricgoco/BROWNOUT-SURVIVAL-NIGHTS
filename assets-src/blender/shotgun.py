"""A pump-action shotgun that has seen better days."""

from brownout import held, studio


def draw():
    g = held.Layers((-0.03, -0.125, -0.36), (0.03, 0.06, 0.47), 0.0014)
    g.tube("gunmetal", (0, 0.03, 0.0), (0, 0.03, 0.455), 0.0112)
    g.tube("gunmetal", (0, 0.03, 0.4), (0, 0.03, 0.47), 0.0088, carve=True)
    g.tube("gunmetal", (0, 0.004, 0.0), (0, 0.004, 0.405), 0.0118)
    g.tube("dark", (0, 0.004, 0.395), (0, 0.004, 0.42), 0.0128)
    g.box("gunmetal", (0.008, 0.03, 0.016), (0, 0.017, 0.39), rounded=0.002)
    g.rod("brass", (0, 0.043, 0.446), (0, 0.044, 0.446), 0.0026)
    # The pump, grooved for a firm hold.
    g.tube("wood", (0, 0.002, 0.12), (0, 0.002, 0.285), 0.0218)
    for index in range(13):
        z = 0.137 + index * 0.011
        g.tube("wood", (0, 0.002, z - 0.0022), (0, 0.002, z + 0.0022), 0.026, carve=True)
        g.tube("wood", (0, 0.002, z - 0.004), (0, 0.002, z + 0.004), 0.0196)
    # Receiver, port, trigger.
    g.box("gunmetal", (0.034, 0.062, 0.19), (0, 0.014, -0.07), rounded=0.007)
    g.box("gunmetal", (0.02, 0.022, 0.07), (0.014, 0.026, -0.055), rounded=0.002, carve=True)
    g.box("steel", (0.016, 0.018, 0.066), (0.004, 0.026, -0.055), rounded=0.002)
    ring = [(-0.014, -0.045), (-0.042, -0.05), (-0.047, -0.07), (-0.046, -0.095), (-0.03, -0.115), (-0.014, -0.118)]
    for (y1, z1), (y2, z2) in zip(ring, ring[1:]):
        g.rod("gunmetal", (0, y1, z1), (0, y2, z2), 0.0042)
    g.rod("steel", (0, -0.016, -0.078), (0, -0.034, -0.073), 0.0034)
    # Stock: a wrist to hold, then widening to the shoulder.
    g.rod("wood", (0, 0.012, -0.15), (0, -0.018, -0.215), 0.0225, 0.021, flat=0.85, across=(1, 0, 0))
    g.rod("wood", (0, -0.018, -0.215), (0, -0.04, -0.33), 0.022, 0.038, soft=0.01, flat=0.5, across=(1, 0, 0))
    g.rod("wood", (0, -0.03, -0.24), (0, -0.075, -0.33), 0.018, 0.026, soft=0.02, flat=0.62, across=(1, 0, 0))
    g.box("dark", (0.036, 0.12, 0.014), (0, -0.05, -0.349), turn=4, rounded=0.005)
    return g


def build():
    studio.start()
    detailed = draw().build("shotgun", held.substance)
    shotgun = held.finish(detailed, "shotgun", 1900, 512, 0.5, 0.6)
    studio.export("weapons/shotgun.glb", (shotgun,))
    studio.picture("shotgun", held.at(0, 0, 0.06), 1.45, angle=-62, height=0.3, size=(640, 420))
