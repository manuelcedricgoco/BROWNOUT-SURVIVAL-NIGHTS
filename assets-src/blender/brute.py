"""The Brute: a mountain of a body."""

from brownout import infected, person

LOOK = person.Look(name="brute", seed=23, skin="#747670", shirt="#8a8266", trousers="#2f3230", bulk=0.034, belly=0.075, hems=(0.2, 0.14), sleeves=(0.05, 0.12), blood=1.1)


def build():
    infected.build(LOOK)
