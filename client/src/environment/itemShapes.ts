import { WEAPON_ITEMS, type ItemKind, type WeaponItem } from '@brownout/shared';
import { drawWeapon } from '../combat/weaponShapes';
import type { MeshSketch } from './MeshSketch';

type Draw = (sketch: MeshSketch) => void;

const BRASS = '#d9b86a';
const LID = '#d9d4c2';

/** A box of ammunition with a few rounds on top. Colours tell the kinds apart. */
function ammoBox(color: string, label: string, round: { length: number; width: number }): Draw {
  return (sketch) => {
    sketch.box(color, 0.36, 0.18, 0.24).box(label, 0.37, 0.07, 0.25);
    for (const x of [-0.1, 0, 0.1]) {
      sketch.cylinder(
        BRASS,
        { height: round.length, bottom: round.width, top: round.width * 0.55, sides: 6 },
        { x, y: 0.09 + round.length / 2 },
      );
    }
  };
}

function clothing(color: string, trim: string, extra?: Draw): Draw {
  return (sketch) => {
    sketch.box(color, 0.4, 0.5, 0.18);
    for (const side of [-1, 1]) {
      sketch.box(color, 0.13, 0.46, 0.15, { x: side * 0.27, y: -0.01, rotateZ: side * 0.22 });
    }
    sketch.box(trim, 0.03, 0.5, 0.19, { z: -0.004 });
    extra?.(sketch);
  };
}

function vest(color: string, detail: Draw): Draw {
  return (sketch) => {
    sketch.box(color, 0.44, 0.38, 0.2, { y: -0.06 });
    for (const side of [-1, 1]) sketch.box(color, 0.1, 0.18, 0.18, { x: side * 0.14, y: 0.2 });
    detail(sketch);
  };
}

function backpack(color: string, dark: string, size: number, extra?: Draw): Draw {
  return (sketch) => {
    sketch.box(color, 0.4 * size, 0.5 * size, 0.22 * size);
    sketch.box(dark, 0.41 * size, 0.12 * size, 0.24 * size, { y: 0.21 * size });
    sketch.box(dark, 0.28 * size, 0.2 * size, 0.08 * size, { y: -0.1 * size, z: -0.14 * size });
    for (const side of [-1, 1]) {
      sketch.box(dark, 0.05 * size, 0.42 * size, 0.04, { x: side * 0.12 * size, z: 0.12 * size });
    }
    extra?.(sketch);
  };
}

/** Larger than life, or nobody would ever find one. The tag tells which vehicle it is for. */
function key(color: string, detail: Draw): Draw {
  return (sketch) => {
    const steel = '#c3c7c9';
    sketch.box('#24262a', 0.15, 0.13, 0.05, { x: -0.14, y: 0.12 });
    sketch.box(steel, 0.2, 0.05, 0.025, { x: 0.03, y: 0.12 });
    for (const x of [0.05, 0.11]) sketch.box(steel, 0.03, 0.04, 0.025, { x, y: 0.085 });
    sketch.cylinder(
      steel,
      { height: 0.02, bottom: 0.1, sides: 10 },
      { x: -0.19, y: 0.03, rotateX: Math.PI / 2 },
    );
    sketch.box(color, 0.24, 0.2, 0.04, { x: -0.06, y: -0.09 });
    detail(sketch);
  };
}

/** Flat and round, in a cover with a strap. */
function canteen(cover: string): Draw {
  return (sketch) => {
    const lying = { rotateX: Math.PI / 2 };
    sketch.cylinder(cover, { height: 0.14, bottom: 0.36, sides: 10 }, { ...lying, y: -0.02 });
    sketch.cylinder('#3a4229', { height: 0.15, bottom: 0.2, sides: 10 }, { ...lying, y: -0.02 });
    sketch.cylinder('#b9bfc2', { height: 0.07, bottom: 0.09, sides: 8 }, { y: 0.19 });
    sketch.cylinder('#2b2b2e', { height: 0.05, bottom: 0.11, sides: 8 }, { y: 0.245 });
    sketch.box('#3a4229', 0.05, 0.36, 0.16, { x: 0.17, y: 0 });
  };
}

function door(color: string, dark: string): Draw {
  return (sketch) => {
    sketch.box(color, 0.3, 0.56, 0.05);
    for (const y of [-0.2, 0.02, 0.22]) sketch.box(dark, 0.28, 0.04, 0.07, { y });
    sketch.box('#c9b36a', 0.03, 0.05, 0.09, { x: 0.11, y: -0.04 });
  };
}

const weapons = Object.fromEntries(
  WEAPON_ITEMS.map((id) => [id, (sketch: MeshSketch) => drawWeapon(id, sketch)]),
) as Record<WeaponItem, Draw>;

/** Centred on the middle, with the front towards -z. */
export const ITEM_SHAPES: Readonly<Record<ItemKind, Draw>> = {
  ...weapons,

  pistolAmmo: ammoBox('#b98b3e', '#5b4420', { length: 0.08, width: 0.05 }),
  shotgunAmmo: (sketch) => {
    sketch.box('#a5482f', 0.36, 0.2, 0.24).box(BRASS, 0.37, 0.05, 0.25, { y: -0.05 });
    for (const x of [-0.1, 0, 0.1]) {
      sketch.cylinder('#c23a2a', { height: 0.12, bottom: 0.07 }, { x, y: 0.16 });
      sketch.cylinder(BRASS, { height: 0.03, bottom: 0.075 }, { x, y: 0.115 });
    }
  },
  semiAutoAmmo: ammoBox('#4f6b3a', '#d8d2b8', { length: 0.13, width: 0.04 }),
  machineGunAmmo: (sketch) => {
    sketch.box('#5a6140', 0.42, 0.28, 0.2).box('#474d32', 0.43, 0.05, 0.21, { y: 0.13 });
    sketch.box('#2f3322', 0.18, 0.03, 0.04, { y: 0.19 });
    sketch.box('#e2c33b', 0.2, 0.05, 0.205, { y: -0.02 });
  },
  sniperAmmo: ammoBox('#33506b', '#c9d0d4', { length: 0.17, width: 0.05 }),

  // The tall red can of the corner store, the tapered one, and the wide one with fruit on it.
  sardines: (sketch) => {
    sketch.cylinder('#b9432f', { height: 0.34, bottom: 0.2, sides: 10 });
    sketch.cylinder('#e2c33b', { height: 0.1, bottom: 0.205, sides: 10 }, { y: 0.02 });
    sketch.cylinder(LID, { height: 0.03, bottom: 0.21, sides: 10 }, { y: 0.18 });
  },
  cornedBeef: (sketch) => {
    const turned = { rotateY: Math.PI / 4 };
    sketch.cylinder('#6b2f2a', { height: 0.24, bottom: 0.42, top: 0.34, sides: 4 }, turned);
    sketch.cylinder('#e6d9b0', { height: 0.08, bottom: 0.4, top: 0.375, sides: 4 }, turned);
    sketch.cylinder(LID, { height: 0.03, bottom: 0.35, sides: 4 }, { ...turned, y: 0.13 });
  },
  fruitCocktail: (sketch) => {
    sketch.cylinder('#4f8a3f', { height: 0.2, bottom: 0.32, sides: 10 });
    sketch.cylinder(LID, { height: 0.03, bottom: 0.33, sides: 10 }, { y: 0.11 });
    for (const [color, x] of [
      ['#e0902e', -0.07],
      ['#d8452e', 0.03],
      ['#e9d35a', 0.1],
    ] as const) {
      sketch.blob(color, 0.09, 0.09, { x, y: -0.01, z: -0.13 });
    }
  },
  mre: (sketch) => {
    sketch.box('#8a7850', 0.36, 0.46, 0.09).box('#6f6040', 0.38, 0.04, 0.05, { y: 0.24 });
    sketch.box('#6f6040', 0.38, 0.04, 0.05, { y: -0.24 });
    for (const [y, width] of [
      [0.08, 0.22],
      [0.02, 0.16],
      [-0.04, 0.2],
    ] as const) {
      sketch.box('#2f2a1e', width, 0.025, 0.1, { y });
    }
  },
  ladder: (sketch) => {
    for (const side of [-1, 1]) sketch.box('#a07a48', 1.1, 0.06, 0.05, { z: side * 0.16 });
    for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) {
      sketch.box('#c49a62', 0.05, 0.04, 0.3, { x, y: 0.02 });
    }
  },
  water: (sketch) => {
    sketch.cylinder('#4a90b8', { height: 0.42, bottom: 0.22, sides: 8 });
    sketch.cylinder('#e4eef0', { height: 0.12, bottom: 0.225, sides: 8 }, { y: 0.02 });
    sketch.cylinder('#4a90b8', { height: 0.08, bottom: 0.2, top: 0.09, sides: 8 }, { y: 0.25 });
    sketch.cylinder('#d7e6ea', { height: 0.06, bottom: 0.1, sides: 6 }, { y: 0.31 });
  },
  canteen: canteen('#4f5a3a'),
  emptyCanteen: canteen('#8a8f7a'),
  woodenDoor: door('#7b5637', '#59402a'),
  metalDoor: door('#76838a', '#4f5a60'),
  energyDrink: (sketch) => {
    sketch.cylinder('#1c2350', { height: 0.38, bottom: 0.15, sides: 10 });
    sketch.cylinder('#aeb6ba', { height: 0.03, bottom: 0.15, top: 0.12, sides: 10 }, { y: 0.2 });
    sketch.box('#d8e04a', 0.05, 0.14, 0.02, { x: 0.015, y: 0.05, z: -0.075, rotateZ: -0.4 });
    sketch.box('#d8e04a', 0.05, 0.14, 0.02, { x: -0.015, y: -0.05, z: -0.075, rotateZ: -0.4 });
  },

  cure: (sketch) => {
    const along = { rotateZ: Math.PI / 2 };
    sketch.cylinder('#5fd06a', { height: 0.2, bottom: 0.1, sides: 8 }, { ...along, x: 0.04 });
    sketch.cylinder('#dcecee', { height: 0.1, bottom: 0.1, sides: 8 }, { ...along, x: -0.11 });
    sketch.cylinder('#aeb6ba', { height: 0.18, bottom: 0.015 }, { ...along, x: 0.23 });
    sketch.cylinder('#f2f5f5', { height: 0.14, bottom: 0.03 }, { ...along, x: -0.22 });
    sketch.cylinder('#f2f5f5', { height: 0.02, bottom: 0.13, sides: 8 }, { ...along, x: -0.29 });
    sketch.cylinder('#f2f5f5', { height: 0.02, bottom: 0.17, sides: 8 }, { ...along, x: -0.16 });
  },
  bandage: (sketch) => {
    const lying = { rotateX: Math.PI / 2 };
    sketch.cylinder('#e9e4d4', { height: 0.2, bottom: 0.26, sides: 12 }, lying);
    sketch.cylinder('#c9c2ac', { height: 0.21, bottom: 0.15, sides: 12 }, lying);
    sketch.cylinder('#8f8872', { height: 0.22, bottom: 0.06, sides: 8 }, lying);
    sketch.box('#e9e4d4', 0.24, 0.02, 0.2, { x: 0.12, y: -0.12 });
  },
  firstAidKit: (sketch) => {
    sketch.box('#e8efe9', 0.45, 0.3, 0.3);
    sketch.box('#2f8a5b', 0.22, 0.07, 0.32).box('#2f8a5b', 0.07, 0.22, 0.32);
    sketch.box('#3a4a42', 0.16, 0.04, 0.05, { y: 0.17 });
  },
  pills: (sketch) => {
    sketch.cylinder('#d9772e', { height: 0.24, bottom: 0.2, sides: 10 });
    sketch.cylinder('#f0eee6', { height: 0.1, bottom: 0.205, sides: 10 }, { y: -0.01 });
    sketch.cylinder('#f7f7f4', { height: 0.08, bottom: 0.22, sides: 10 }, { y: 0.16 });
  },
  battery: (sketch) => {
    for (const x of [-0.09, 0.09]) {
      sketch.cylinder('#e2c33b', { height: 0.26, bottom: 0.14, sides: 8 }, { x });
      sketch.cylinder('#2a2a2a', { height: 0.1, bottom: 0.145, sides: 8 }, { x, y: -0.09 });
      sketch.cylinder('#aeb6ba', { height: 0.03, bottom: 0.05 }, { x, y: 0.14 });
    }
  },

  hoodie: clothing('#7a7f86', '#5d6167', (sketch) => {
    sketch.blob('#6a6f76', 0.28, 0.24, { y: 0.27, z: 0.05 });
    sketch.box('#6a6f76', 0.24, 0.14, 0.2, { y: -0.12 });
  }),
  denimJacket: clothing('#3f5f86', '#c9b27a', (sketch) => {
    sketch.box('#2f4a6b', 0.34, 0.06, 0.2, { y: 0.24 });
    for (const x of [-0.11, 0.11]) sketch.box('#2f4a6b', 0.11, 0.1, 0.2, { x, y: 0.07 });
  }),
  ridingJacket: clothing('#26211f', '#b9b3a8', (sketch) => {
    sketch.box('#c2602e', 0.41, 0.06, 0.19, { y: 0.08 });
    sketch.box('#3a3330', 0.26, 0.06, 0.2, { y: 0.25 });
  }),

  lightVest: vest('#8a8f94', (sketch) => {
    sketch.box('#6b7075', 0.45, 0.05, 0.21, { y: -0.12 });
  }),
  policeVest: vest('#1f2a44', (sketch) => {
    sketch.box('#dfe5ea', 0.26, 0.07, 0.215, { y: 0.02 });
    sketch.box('#141b2d', 0.45, 0.05, 0.21, { y: -0.19 });
  }),
  militaryVest: vest('#56603f', (sketch) => {
    for (const x of [-0.14, 0, 0.14])
      sketch.box('#454d32', 0.11, 0.15, 0.07, { x, y: -0.12, z: -0.12 });
    sketch.box('#6b7650', 0.4, 0.05, 0.22, { y: 0.06 });
  }),

  smallBackpack: backpack('#9a6a42', '#6b4a2e', 0.85),
  hikingBackpack: backpack('#c2602e', '#3a3f45', 1.05, (sketch) => {
    sketch.cylinder(
      '#4f7f8a',
      { height: 0.46, bottom: 0.15, sides: 8 },
      { y: 0.36, rotateZ: Math.PI / 2 },
    );
  }),
  militaryBackpack: backpack('#5a6645', '#434d33', 1.25, (sketch) => {
    for (const side of [-1, 1]) sketch.box('#434d33', 0.1, 0.3, 0.2, { x: side * 0.29, y: -0.12 });
    sketch.cylinder(
      '#6b7650',
      { height: 0.5, bottom: 0.16, sides: 8 },
      { y: 0.42, rotateZ: Math.PI / 2 },
    );
  }),

  // Clear, lying on its side, without a label or a cap.
  tricycleKey: key('#d9a02b', (sketch) => {
    for (const x of [-0.13, -0.06, 0.01]) sketch.box('#3a2a10', 0.045, 0.06, 0.05, { x, y: -0.11 });
  }),
  motorcycleKey: key('#b5342a', (sketch) => {
    for (const x of [-0.12, 0]) sketch.box('#efe6d8', 0.07, 0.07, 0.05, { x, y: -0.1 });
  }),
  policeKey: key('#2b4f9e', (sketch) => {
    sketch.box('#f1f3f5', 0.24, 0.05, 0.05, { x: -0.06, y: -0.09 });
  }),
  sportsKey: key('#2f8f5b', (sketch) => {
    for (const x of [-0.09, -0.03]) sketch.box('#f4f0dc', 0.03, 0.2, 0.05, { x, y: -0.09 });
  }),

  emptyBottle: (sketch) => {
    const lying = { rotateZ: Math.PI / 2 - 0.35 };
    sketch.cylinder('#b9d3da', { height: 0.38, bottom: 0.2, sides: 8 }, lying);
    sketch.cylinder(
      '#8fb0ba',
      { height: 0.1, bottom: 0.18, top: 0.08, sides: 8 },
      { ...lying, x: -0.225, y: 0.082 },
    );
  },
  wood: (sketch) => {
    for (const [y, turn] of [
      [-0.08, 0.1],
      [0, -0.15],
      [0.08, 0.05],
    ] as const) {
      sketch.box('#8a6a40', 0.95, 0.06, 0.2, { y, rotateY: turn });
    }
  },
  scrap: (sketch) => {
    sketch.box('#7d858a', 0.4, 0.05, 0.3, { rotateZ: 0.3 });
    sketch.cylinder('#5a6266', { height: 0.5, bottom: 0.08 }, { rotateZ: 1.2, z: 0.1 });
    sketch.cylinder('#8d7a5a', { height: 0.07, bottom: 0.3, sides: 8 }, { y: 0.1, rotateX: 0.6 });
  },
  fuel: (sketch) => {
    sketch.box('#d8452e', 0.38, 0.5, 0.22);
    sketch.box('#8e2a1b', 0.22, 0.06, 0.08, { y: 0.32 });
    sketch.cylinder('#2a2a2a', { height: 0.12, bottom: 0.09 }, { x: 0.14, y: 0.3 });
  },

  // Folded, with the end of the last fold showing.
  cloth: (sketch) => {
    sketch.box('#7f9db5', 0.44, 0.07, 0.34, { y: -0.07 });
    sketch.box('#93afc4', 0.43, 0.06, 0.33, { x: 0.01 });
    sketch.box('#7f9db5', 0.42, 0.06, 0.32, { y: 0.065 });
    for (const x of [-0.12, 0.1]) sketch.box('#c9553f', 0.04, 0.005, 0.325, { x, y: 0.097 });
  },
  tape: (sketch) => {
    const lying = { rotateX: Math.PI / 2 - 0.5 };
    sketch.cylinder('#a9b0b4', { height: 0.12, bottom: 0.36, sides: 14 }, lying);
    sketch.cylinder('#c9a878', { height: 0.13, bottom: 0.2, sides: 12 }, lying);
    sketch.cylinder('#2a2622', { height: 0.135, bottom: 0.16, sides: 12 }, lying);
  },
  nails: (sketch) => {
    sketch.box('#a07a4a', 0.34, 0.14, 0.24, { y: -0.08 });
    for (const [x, z, lean] of [
      [-0.11, -0.05, 0.25],
      [-0.04, 0.05, -0.2],
      [0.03, -0.04, 0.1],
      [0.11, 0.03, -0.3],
    ] as const) {
      sketch.cylinder('#aab2b7', { height: 0.24, bottom: 0.022 }, { x, y: 0.07, z, rotateZ: lean });
      sketch.cylinder(
        '#d0d6d9',
        { height: 0.02, bottom: 0.06, sides: 8 },
        { x: x - Math.sin(lean) * 0.12, y: 0.07 + Math.cos(lean) * 0.12, z, rotateZ: lean },
      );
    }
  },
  gunpowder: (sketch) => {
    sketch.cylinder('#3b3f44', { height: 0.3, bottom: 0.26, sides: 10 });
    sketch.cylinder('#d8a23a', { height: 0.11, bottom: 0.265, sides: 10 }, { y: -0.01 });
    sketch.cylinder('#22252a', { height: 0.06, bottom: 0.2, sides: 10 }, { y: 0.17 });
  },
  steelPlate: (sketch) => {
    const leaning = { rotateX: 0.25 };
    sketch.box('#8b959b', 0.6, 0.44, 0.03, leaning);
    for (const x of [-0.25, 0.25]) {
      for (const y of [-0.17, 0.17]) {
        sketch.box('#d0d6d9', 0.05, 0.05, 0.05, { ...leaning, x, y, z: y * 0.25 });
      }
    }
  },
};
