"""The Runner: thin, freshly turned and fast."""

from brownout import infected, person

LOOK = person.Look(name="runner", seed=11, skin="#a39c95", shirt="#7a3b33", trousers="#4a5264", bulk=-0.005, hems=(0.42, 0.47), sleeves=(0.3, 0.42), blood=1.3)


def build():
    infected.build(LOOK, running=True)
