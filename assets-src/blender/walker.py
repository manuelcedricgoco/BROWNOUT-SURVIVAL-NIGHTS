"""The Walker: someone from the town, dead for a while."""

from brownout import infected, person, studio

LOOK = person.Look(name="walker", seed=4)


def build():
    studio.start()
    near, far = infected.modelled(LOOK)
    eyes = infected.glowing_eyes()
    skeleton = infected.moving(near, far, eyes)
    studio.export("zombies/walker.glb", (skeleton, near, far, eyes), clips=True)
    infected.pictures(LOOK.name, skeleton, near, far)
