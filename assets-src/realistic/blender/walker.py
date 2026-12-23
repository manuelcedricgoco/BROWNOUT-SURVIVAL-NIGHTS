"""The Walker: someone from the town, dead for a while."""

from brownout import infected, person

LOOK = person.Look(name="walker", seed=4)


def build():
    infected.build(LOOK, size=1024)
