import armsBottle from '../assets/characters/arms-bottle.glb?url';
import armsFists from '../assets/characters/arms-fists.glb?url';
import armsHandle from '../assets/characters/arms-handle.glb?url';
import armsLong from '../assets/characters/arms-long.glb?url';
import armsPistol from '../assets/characters/arms-pistol.glb?url';
import house from '../assets/buildings/house.glb?url';
import bolo from '../assets/weapons/bolo.glb?url';
import pistol from '../assets/weapons/pistol.glb?url';
import shotgun from '../assets/weapons/shotgun.glb?url';
import brute from '../assets/zombies/brute.glb?url';
import crawler from '../assets/zombies/crawler.glb?url';
import runner from '../assets/zombies/runner.glb?url';
import walker from '../assets/zombies/walker.glb?url';

/**
 * Every finished model. Whatever is not listed here is drawn with simple shapes, and so is a listed
 * model until it is downloaded or when that fails. `docs/ASSETS.md` says which are still missing.
 */
export const MODEL_URLS = {
  walker,
  runner,
  brute,
  crawler,
  house,
  pistol,
  bolo,
  shotgun,
  armsHandle,
  armsPistol,
  armsLong,
  armsBottle,
  armsFists,
} as const;

export type ModelId = keyof typeof MODEL_URLS;
