"""The Crawler: lost its legs and pulls itself along."""

from brownout import infected, person

LOOK = person.Look(name="crawler", seed=31, skin="#868078", shirt="#59614f", trousers="#40382f", sleeves=(0.5, 0.75), blood=1.4, crippled=True)


def build():
    infected.build(LOOK, views=(("crawl", 0.25), ("crawl", 0.75), ("attack", 0.4), ("death", 1.0)))
