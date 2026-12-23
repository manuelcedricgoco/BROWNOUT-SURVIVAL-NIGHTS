export const PLAYER_RADIUS = 0.4;
export const PLAYER_EYE_HEIGHT = 1.65;
export const PLAYER_MAX_HEALTH = 100;

export const WALK_SPEED = 3.4;
export const SPRINT_SPEED = 5.8;
/** After an energy drink a player walks and sprints this much faster. */
export const BOOST_FACTOR = 1.25;
/** Speed that is left while roots hold on to a player. */
export const SLOW_FACTOR = 0.55;

/** Reaches just over a metre: enough for a crate, not for a car. */
export const JUMP_SPEED = 6;
export const GRAVITY = 17;
export const JUMP_STAMINA = 12;

export const MAX_STAMINA = 100;
export const STAMINA_DRAIN_PER_SECOND = 20;
export const STAMINA_REGEN_PER_SECOND = 14;
/** After hitting zero stamina a player cannot sprint again until reaching this value. */
export const STAMINA_RECOVERED = 25;

/** A weakened player (starving or parched) recovers stamina this much more slowly. */
export const WEAKENED_REGEN_FACTOR = 0.4;

export const MAX_HUNGER = 100;
export const MAX_THIRST = 100;
/** A full stomach lasts about 12 minutes, water about 9. */
export const HUNGER_DRAIN_PER_SECOND = 0.14;
export const THIRST_DRAIN_PER_SECOND = 0.19;
/** Health lost per second for each of hunger and thirst at zero. It stops short of killing. */
export const STARVING_DAMAGE_PER_SECOND = 0.6;
export const STARVING_HEALTH_FLOOR = 15;
/** Returning players never come back starving. */
export const RESPAWN_NEEDS = 50;

/** Health lost to an infection. Unlike hunger, it can bring a player down. */
export const INFECTION_DAMAGE_PER_SECOND = 10 / 60;
/** A bandage slows an infection to this fraction. */
export const BANDAGED_FACTOR = 0.5;

export const MAX_BATTERY = 100;
export const BATTERY_DRAIN_PER_SECOND = 0.9;

export const INTERACT_RANGE = 2.5;
export const REVIVE_HEALTH = 40;
export const BLEEDOUT_SECONDS = 30;

/** Prevents looking exactly straight up or down. */
export const MAX_PITCH = Math.PI / 2 - 0.05;
