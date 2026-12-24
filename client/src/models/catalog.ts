import armsKit from '../assets/characters/arms.glb?url';
import survivor from '../assets/characters/survivor.glb?url';
import homes from '../assets/buildings/homes.glb?url';
import landmarks from '../assets/buildings/landmarks.glb?url';
import shops from '../assets/buildings/shops.glb?url';
import works from '../assets/buildings/works.glb?url';
import places from '../assets/buildings/places.glb?url';
import safehouse from '../assets/buildings/safehouse.glb?url';
import island from '../assets/environment/island.glb?url';
import sights from '../assets/environment/sights.glb?url';
import nature from '../assets/environment/nature.glb?url';
import street from '../assets/environment/street.glb?url';
import base from '../assets/gameplay/base.glb?url';
import parts from '../assets/gameplay/parts.glb?url';
import supplies from '../assets/gameplay/supplies.glb?url';
import fittings from '../assets/props/fittings.glb?url';
import furniture from '../assets/props/furniture.glb?url';
import tools from '../assets/tools/tools.glb?url';
import drivable from '../assets/vehicles/drivable.glb?url';
import wrecks from '../assets/vehicles/wrecks.glb?url';
import weapons from '../assets/weapons/weapons.glb?url';
import brute from '../assets/zombies/brute.glb?url';
import carabao from '../assets/zombies/carabao.glb?url';
import crawler from '../assets/zombies/crawler.glb?url';
import dog from '../assets/zombies/dog.glb?url';
import mushroom from '../assets/zombies/mushroom.glb?url';
import mutation from '../assets/zombies/mutation.glb?url';
import root from '../assets/zombies/root.glb?url';
import runner from '../assets/zombies/runner.glb?url';
import walker from '../assets/zombies/walker.glb?url';

/** Bodies with a skeleton. Until one is downloaded, or when that fails, simple shapes take its place. */
export const MODEL_URLS = {
  walker,
  runner,
  brute,
  crawler,
  dog,
  mushroom,
  root,
  carabao,
  mutation,
  survivor,
} as const;

/** Files with many things that do not move by themselves. */
export const KIT_URLS = {
  homes,
  landmarks,
  shops,
  works,
  island,
  sights,
  places,
  safehouse,
  nature,
  street,
  furniture,
  fittings,
  wrecks,
  base,
  parts,
  supplies,
  tools,
  drivable,
  weapons,
  arms: armsKit,
} as const;

export type ModelId = keyof typeof MODEL_URLS;
export type KitId = keyof typeof KIT_URLS;
