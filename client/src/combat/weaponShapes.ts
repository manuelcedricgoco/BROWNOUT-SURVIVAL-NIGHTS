import type { WeaponId } from '@brownout/shared';
import type { MeshSketch } from '../environment/MeshSketch';

const STEEL = '#9aa3a8';
const EDGE = '#c9d0d4';
const GUNMETAL = '#33363a';
const DARK = '#24262a';
const WOOD = '#5a412b';
const HAND = '#a67c5a';
const SLEEVE = '#4c5a66';

/** A tube along the barrel. */
function tube(
  sketch: MeshSketch,
  color: string,
  width: number,
  length: number,
  y: number,
  z: number,
) {
  sketch.cylinder(
    color,
    { height: length, bottom: width, sides: 8 },
    { y, z, rotateX: Math.PI / 2 },
  );
}

/**
 * Every weapon without the hands that hold it, pointing along +z, in metres. Used in the player's own
 * hands, in those of teammates, on the ground and for icons.
 */
const WEAPON_SHAPES: Readonly<Record<WeaponId, (sketch: MeshSketch) => void>> = {
  fists: () => undefined,
  knife: (sketch) => {
    sketch.box(STEEL, 0.01, 0.036, 0.16, { z: 0.08 });
    sketch.box(STEEL, 0.01, 0.022, 0.05, { y: 0.006, z: 0.18 });
    sketch.box(EDGE, 0.005, 0.008, 0.17, { y: -0.02, z: 0.09 });
    sketch.box(DARK, 0.03, 0.05, 0.015, { z: -0.005 });
    sketch.box('#2b2b2e', 0.026, 0.036, 0.12, { z: -0.07 });
  },
  bolo: (sketch) => {
    sketch.box(STEEL, 0.012, 0.06, 0.34, { z: 0.16 });
    sketch.box(STEEL, 0.012, 0.075, 0.12, { y: -0.004, z: 0.37 });
    sketch.box(EDGE, 0.006, 0.012, 0.44, { y: -0.036, z: 0.21 });
    sketch.box('#5a3d22', 0.03, 0.045, 0.14, { z: -0.07 });
  },
  crowbar: (sketch) => {
    sketch.box('#a33a2b', 0.028, 0.028, 0.6, { z: 0.16 });
    sketch.box('#a33a2b', 0.028, 0.09, 0.028, { y: 0.036, z: 0.46 });
    sketch.box(STEEL, 0.032, 0.02, 0.1, { y: 0.082, z: 0.42, rotateX: 0.3 });
    sketch.box(STEEL, 0.036, 0.014, 0.08, { y: 0.008, z: -0.17, rotateX: 0.35 });
  },
  axe: (sketch) => {
    sketch.box('#8a6a40', 0.03, 0.045, 0.62, { z: 0.14 });
    sketch.box('#6f5230', 0.034, 0.05, 0.12, { z: -0.12 });
    sketch.box('#6f777b', 0.036, 0.1, 0.1, { y: -0.01, z: 0.4 });
    sketch.box(STEEL, 0.02, 0.09, 0.13, { y: -0.08, z: 0.4 });
    sketch.box(EDGE, 0.008, 0.03, 0.17, { y: -0.135, z: 0.4 });
  },
  machete: (sketch) => {
    sketch.box('#6f777b', 0.01, 0.05, 0.36, { z: 0.18 });
    sketch.box('#6f777b', 0.01, 0.078, 0.16, { y: -0.008, z: 0.43 });
    sketch.box('#6f777b', 0.01, 0.05, 0.05, { y: 0.004, z: 0.53, rotateX: 0.5 });
    sketch.box(EDGE, 0.005, 0.01, 0.52, { y: -0.034, z: 0.25, rotateX: 0.03 });
    sketch.box('#1f2023', 0.03, 0.044, 0.15, { z: -0.075 });
    for (const z of [-0.03, -0.075, -0.12]) sketch.box('#b9bfc2', 0.034, 0.012, 0.012, { z });
  },
  sword: (sketch) => {
    sketch.box('#b4bdc2', 0.012, 0.044, 0.6, { z: 0.33 });
    sketch.box('#b4bdc2', 0.012, 0.028, 0.07, { z: 0.66 });
    sketch.box('#7f888d', 0.014, 0.01, 0.52, { z: 0.29 });
    sketch.box('#a8843c', 0.03, 0.17, 0.024, { z: 0.02 });
    sketch.box('#3a2a20', 0.028, 0.034, 0.15, { z: -0.065 });
    sketch.blob('#a8843c', 0.05, 0.05, { z: -0.155 });
  },
  // A piece of wood with nails through its thick end.
  spikedBat: (sketch) => {
    tube(sketch, '#8a6a40', 0.055, 0.3, 0, 0.42);
    tube(sketch, '#7c5d37', 0.036, 0.4, 0, 0.12);
    tube(sketch, '#3a3330', 0.042, 0.13, 0, -0.07);
    for (const [z, turn] of [
      [0.34, 0],
      [0.42, Math.PI / 2],
      [0.5, Math.PI / 4],
      [0.54, -Math.PI / 4],
    ] as const) {
      sketch.box(EDGE, 0.13, 0.008, 0.008, { z, rotateZ: turn });
    }
  },
  // A bottle, neck up, with a burning rag in it.
  molotov: (sketch) => {
    sketch.cylinder('#5f8a4f', { height: 0.16, bottom: 0.075, sides: 8 }, { y: 0.02 });
    sketch.cylinder('#c98a2e', { height: 0.09, bottom: 0.078, sides: 8 }, { y: -0.01 });
    sketch.cylinder('#5f8a4f', { height: 0.05, bottom: 0.075, top: 0.03, sides: 8 }, { y: 0.125 });
    sketch.cylinder('#5f8a4f', { height: 0.05, bottom: 0.03, sides: 6 }, { y: 0.17 });
    sketch.box('#e6dfca', 0.026, 0.05, 0.026, { y: 0.21, rotateZ: 0.2 });
    sketch.glow('#ff8a1e', 0.022, 0.03, 0.022, { x: 0.004, y: 0.247, rotateY: 0.6 });
    sketch.glow('#ff6a14', 0.012, 0.026, 0.012, { x: 0.002, y: 0.273, rotateY: 0.2 });
  },
  pistol: (sketch) => {
    sketch.box(GUNMETAL, 0.03, 0.04, 0.19, { y: 0.03, z: 0.03 });
    sketch.box(DARK, 0.028, 0.03, 0.15, { z: 0.04 });
    sketch.box('#3a2f26', 0.03, 0.09, 0.045, { y: -0.045, z: -0.04, rotateX: 0.25 });
    sketch.box('#111111', 0.006, 0.012, 0.01, { y: 0.056, z: 0.11 });
  },
  shotgun: (sketch) => {
    sketch.box(GUNMETAL, 0.026, 0.026, 0.52, { y: 0.025, z: 0.18 });
    sketch.box(WOOD, 0.036, 0.036, 0.2, { y: -0.01, z: 0.2 });
    sketch.box('#2b2d30', 0.036, 0.06, 0.15, { y: 0.01, z: -0.08 });
    sketch.box(WOOD, 0.034, 0.07, 0.18, { y: -0.02, z: -0.23, rotateX: 0.15 });
  },
  semiAuto: (sketch) => {
    tube(sketch, DARK, 0.02, 0.26, 0.03, 0.4);
    sketch.box('#2d3033', 0.04, 0.046, 0.24, { y: 0.025, z: 0.2 });
    sketch.box(GUNMETAL, 0.04, 0.07, 0.2, { y: 0.02, z: -0.01 });
    sketch.box(DARK, 0.026, 0.13, 0.055, { y: -0.07, z: 0.04, rotateX: -0.2 });
    sketch.box(DARK, 0.03, 0.08, 0.04, { y: -0.045, z: -0.09, rotateX: 0.3 });
    sketch.box('#2d3033', 0.034, 0.075, 0.18, { y: 0, z: -0.21 });
    sketch.box('#111111', 0.012, 0.035, 0.1, { y: 0.072, z: 0 });
    sketch.box('#111111', 0.008, 0.03, 0.012, { y: 0.06, z: 0.3 });
  },
  machineGun: (sketch) => {
    tube(sketch, DARK, 0.034, 0.34, 0.03, 0.42);
    tube(sketch, '#45494d', 0.05, 0.05, 0.03, 0.58);
    sketch.box('#3c4042', 0.06, 0.06, 0.2, { y: 0.03, z: 0.2 });
    sketch.box(GUNMETAL, 0.06, 0.09, 0.26, { y: 0.02, z: -0.02 });
    // The belt runs out of a box underneath.
    sketch.box('#5a6140', 0.09, 0.12, 0.13, { x: -0.01, y: -0.09, z: 0.04 });
    sketch.box('#b98b3e', 0.05, 0.02, 0.06, { x: -0.03, y: -0.02, z: 0.04 });
    sketch.box(DARK, 0.034, 0.085, 0.042, { y: -0.06, z: -0.12, rotateX: 0.3 });
    sketch.box('#2d3033', 0.045, 0.09, 0.18, { y: 0, z: -0.24 });
    for (const x of [-0.035, 0.035]) {
      sketch.box(DARK, 0.01, 0.13, 0.012, { x, y: -0.03, z: 0.36, rotateZ: x * 6 });
    }
    sketch.box('#111111', 0.012, 0.03, 0.14, { y: 0.085, z: 0 });
  },
  sniper: (sketch) => {
    tube(sketch, DARK, 0.02, 0.48, 0.03, 0.5);
    tube(sketch, '#45494d', 0.03, 0.06, 0.03, 0.75);
    sketch.box('#4a3a28', 0.04, 0.045, 0.42, { y: 0, z: 0.12 });
    sketch.box(GUNMETAL, 0.034, 0.04, 0.24, { y: 0.03, z: 0.02 });
    sketch.box(DARK, 0.026, 0.05, 0.07, { y: -0.04, z: 0.06 });
    sketch.box('#4a3a28', 0.036, 0.085, 0.22, { y: -0.02, z: -0.2, rotateX: 0.12 });
    sketch.box('#8d9499', 0.05, 0.012, 0.014, { x: 0.03, y: 0.03, z: -0.05 });
    tube(sketch, '#17191b', 0.04, 0.2, 0.09, 0.05);
    tube(sketch, '#17191b', 0.055, 0.05, 0.09, 0.17);
    tube(sketch, '#5b7fa0', 0.044, 0.012, 0.09, 0.2);
  },
};

export function drawWeapon(id: WeaponId, sketch: MeshSketch): void {
  WEAPON_SHAPES[id](sketch);
}

/** The player's own hands, as they hold each weapon. */
export function drawHands(id: WeaponId, sketch: MeshSketch): void {
  switch (id) {
    case 'fists':
      for (const [x, z] of [
        [0, 0],
        [-0.36, 0.06],
      ] as const) {
        sketch.box(HAND, 0.085, 0.08, 0.09, { x, z });
        sketch.box(HAND, 0.03, 0.03, 0.06, { x: x + (x < 0 ? 0.045 : -0.045), y: 0.02, z });
        sketch.box(SLEEVE, 0.08, 0.085, 0.22, { x, y: -0.035, z: z - 0.14, rotateX: 0.2 });
      }
      return;
    case 'knife':
    case 'bolo':
    case 'machete':
    case 'sword':
    case 'spikedBat':
    case 'crowbar':
    case 'axe':
      sketch.box(HAND, 0.055, 0.07, 0.08, { z: -0.07 });
      sketch.box(SLEEVE, 0.07, 0.08, 0.2, { y: -0.03, z: -0.2, rotateX: 0.2 });
      return;
    case 'molotov':
      sketch.box(HAND, 0.1, 0.075, 0.1, { y: -0.015, z: -0.015 });
      sketch.box(SLEEVE, 0.075, 0.08, 0.22, { y: -0.06, z: -0.15, rotateX: 0.4 });
      return;
    case 'pistol':
      sketch.box(HAND, 0.05, 0.065, 0.06, { y: -0.05, z: -0.05 });
      sketch.box(SLEEVE, 0.07, 0.08, 0.2, { y: -0.08, z: -0.18, rotateX: 0.25 });
      return;
    case 'shotgun':
    case 'semiAuto':
    case 'machineGun':
    case 'sniper':
      sketch.box(HAND, 0.058, 0.05, 0.08, { y: -0.03, z: 0.2 });
      sketch.box(HAND, 0.05, 0.06, 0.07, { y: -0.035, z: -0.13 });
      sketch.box(SLEEVE, 0.07, 0.08, 0.2, { x: 0.01, y: -0.08, z: -0.28, rotateX: 0.25 });
      return;
  }
}

/** Where the muzzle is, from the middle of the weapon. */
export const MUZZLE_Z: Readonly<Record<WeaponId, number>> = {
  fists: 0,
  knife: 0,
  bolo: 0,
  machete: 0,
  sword: 0,
  spikedBat: 0,
  crowbar: 0,
  axe: 0,
  molotov: 0,
  pistol: 0.15,
  shotgun: 0.47,
  semiAuto: 0.55,
  machineGun: 0.63,
  sniper: 0.8,
};
