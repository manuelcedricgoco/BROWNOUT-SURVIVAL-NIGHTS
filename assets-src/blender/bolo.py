"""The bolo: a farmer's knife, wider towards the tip."""

from brownout import held, studio


def draw():
    g = held.Layers((-0.024, -0.075, -0.17), (0.024, 0.05, 0.46), 0.0011)
    # The back is nearly straight, the belly swells and curves up to the tip.
    outline = [(0.0, 0.0, 0.019), (0.1, 0.001, 0.021), (0.2, 0.0, 0.026), (0.28, -0.004, 0.033), (0.345, -0.005, 0.037), (0.395, 0.0, 0.031), (0.43, 0.01, 0.015), (0.442, 0.016, 0.004)]
    for (z1, y1, h1), (z2, y2, h2) in zip(outline, outline[1:]):
        g.rod("steel", (0, y1, z1), (0, y2, z2), h1, h2, flat=0.085, across=(1, 0, 0))
        g.rod("edge", (0, y1 - h1 * 0.93, z1), (0, y2 - h2 * 0.93, z2), 0.0018, 0.0018)
    for z, y, chip in ((0.17, -0.027, 0.004), (0.255, -0.037, 0.0055), (0.36, -0.04, 0.0035)):
        for layer in ("steel", "edge"):
            g.rod(layer, (-0.01, y, z), (0.01, y, z), chip, carve=True)
    # A wooden handle with a swollen end, bound with brass and worn string.
    g.rod("wood", (0, 0, -0.012), (0, -0.002, -0.1), 0.0165, 0.0175, flat=0.85, across=(1, 0, 0))
    g.rod("wood", (0, -0.002, -0.1), (0, -0.011, -0.142), 0.0175, 0.021, soft=0.008, flat=0.85, across=(1, 0, 0))
    g.tube("brass", (0, 0, -0.014), (0, 0, 0.008), 0.0192)
    for z in (-0.045, -0.085, -0.122):
        g.rod("brass", (-0.0148, -0.002, z), (0.0148, -0.002, z), 0.0035)
    return g


def build():
    studio.start()
    detailed = draw().build("bolo", held.substance)
    bolo = held.finish(detailed, "bolo", 1100, 512, 0.45, 0.7)
    studio.export("weapons/bolo.glb", (bolo,))
    studio.picture("bolo", held.at(0, 0, 0.14), 0.95, angle=-62, height=0.35, size=(520, 420))
