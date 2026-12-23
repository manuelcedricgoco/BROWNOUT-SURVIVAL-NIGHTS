"""Pictures for everything that is not a model yet: the ground, worn surfaces and the sky."""

from brownout import studio, surfaces


def build():
    studio.start()
    surfaces.save(surfaces.picture("soil", surfaces.soil()), "textures/soil.webp")
    surfaces.save(surfaces.picture("grime", surfaces.grime()), "textures/grime.webp")
    surfaces.save(surfaces.picture("sky", surfaces.heavens(), color=False), "textures/sky.webp", 82)
