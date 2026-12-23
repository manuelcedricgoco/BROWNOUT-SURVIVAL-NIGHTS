import type { VehicleKind } from '@brownout/shared';
import type { MeshSketch } from '../environment/MeshSketch';

export interface Wheel {
  /** The middle of the wheel, seen from the middle of the vehicle. */
  readonly x: number;
  readonly z: number;
  readonly diameter: number;
  readonly width: number;
}

export interface VehicleLook {
  /**
   * Everything but the wheels, standing on y = 0 with its front towards z. Placeholder art inside the length
   * and width that the server collides with. Riders look out of it, so there is no glass, and nothing may be
   * in front of the eyes of a seat.
   */
  readonly draw: (sketch: MeshSketch) => void;
  readonly wheels: readonly Wheel[];
  readonly lamps: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** Where a wreck smokes. */
  readonly engine: { readonly y: number; readonly z: number };
}

const RUBBER = '#1c1c1d';
const METAL = '#8c9094';
const LENS = '#d8d6c8';
const SEAT = '#2b2622';

function fourWheels(x: number, z: number, diameter: number): Wheel[] {
  return [-1, 1].flatMap((side) =>
    [-1, 1].map((end) => ({ x: side * x, z: end * z, diameter, width: 0.22 })),
  );
}

/** The part of a motorcycle that a tricycle has too. */
function drawBike(sketch: MeshSketch, color: string, x: number): void {
  sketch
    .box('#33363a', 0.24, 0.32, 0.6, { x, y: 0.48 })
    .box(color, 0.28, 0.2, 0.5, { x, y: 0.75, z: 0.32 })
    .box(SEAT, 0.28, 0.1, 0.95, { x, y: 0.67, z: -0.4 })
    .box(METAL, 0.08, 0.08, 0.8, { x: x + 0.18, y: 0.34, z: -0.4 })
    .box(RUBBER, 0.68, 0.04, 0.05, { x, y: 1.02, z: 0.5 })
    .box(color, 0.2, 0.18, 0.12, { x, y: 0.9, z: 0.72 })
    .box(LENS, 0.15, 0.13, 0.03, { x, y: 0.9, z: 0.795 });
  for (const side of [-0.09, 0.09]) {
    sketch.box(METAL, 0.04, 0.7, 0.04, { x: x + side, y: 0.68, z: 0.66, rotateX: -0.25 });
  }
}

export const VEHICLE_LOOKS: Readonly<Record<VehicleKind, VehicleLook>> = {
  tricycle: {
    draw: (sketch) => {
      drawBike(sketch, '#b0702c', -0.42);
      sketch
        .box(METAL, 0.45, 0.05, 0.45, { x: -0.42, y: 0.76, z: -1.05 })
        .box('#b0702c', 0.16, 0.05, 0.42, { x: -0.42, y: 0.62, z: 0.95 })
        // The sidecar.
        .box('#26292b', 0.84, 0.08, 1.7, { x: 0.4, y: 0.34, z: 0.08 })
        .box('#3d7a56', 0.84, 0.55, 0.06, { x: 0.4, y: 0.62, z: 0.92 })
        .box('#d9b33c', 0.85, 0.12, 0.07, { x: 0.4, y: 0.62, z: 0.93 })
        .box('#3d7a56', 0.05, 0.5, 1.68, { x: 0.81, y: 0.6, z: 0.08 })
        .box('#d9b33c', 0.06, 0.12, 1.68, { x: 0.81, y: 0.62, z: 0.08 })
        .box('#3d7a56', 0.84, 0.75, 0.06, { x: 0.4, y: 0.7, z: -0.75 })
        .box(SEAT, 0.72, 0.12, 0.45, { x: 0.4, y: 0.42, z: -0.45 })
        // One roof for everyone.
        .box('#d8d4c4', 1.66, 0.06, 2.1, { y: 1.9 })
        .box('#3d7a56', 1.68, 0.12, 0.05, { y: 1.94, z: 1.05 });
      for (const [x, z] of [
        [0.8, 0.9],
        [0.8, -0.75],
        [0, 0.92],
        [0, -0.75],
      ] as const) {
        sketch.box(METAL, 0.05, 1.53, 0.05, { x, y: 1.1, z });
      }
    },
    wheels: [
      { x: -0.42, z: 0.85, diameter: 0.56, width: 0.12 },
      { x: -0.42, z: -0.85, diameter: 0.56, width: 0.12 },
      { x: 0.72, z: -0.25, diameter: 0.5, width: 0.12 },
    ],
    lamps: [{ x: -0.42, y: 0.9, z: 0.8 }],
    engine: { y: 0.7, z: 0.1 },
  },

  motorcycle: {
    draw: (sketch) => {
      drawBike(sketch, '#7e1f1f', 0);
      sketch
        .box(RUBBER, 0.8, 0.045, 0.06, { y: 1.02, z: 0.5 })
        .box('#7e1f1f', 0.18, 0.05, 0.4, { y: 0.66, z: 0.8 })
        .box('#7e1f1f', 0.2, 0.08, 0.35, { y: 0.7, z: -0.85 })
        .glow('#c02a20', 0.12, 0.06, 0.03, { y: 0.7, z: -1.03 });
    },
    wheels: [
      { x: 0, z: 0.74, diameter: 0.6, width: 0.14 },
      { x: 0, z: -0.74, diameter: 0.6, width: 0.14 },
    ],
    lamps: [{ x: 0, y: 0.9, z: 0.8 }],
    engine: { y: 0.7, z: 0.1 },
  },

  policeCar: {
    draw: (sketch) => {
      sketch
        .box('#e4e6e6', 1.86, 0.42, 4.4, { y: 0.5 })
        .box('#1f3f7d', 1.9, 0.12, 3.1, { y: 0.58 })
        .box('#1f3f7d', 1.78, 0.08, 1.2, { y: 0.72, z: 1.58 })
        .box('#e4e6e6', 1.8, 0.2, 0.95, { y: 0.8, z: -1.7 })
        .box('#26292b', 1.7, 0.15, 0.15, { y: 0.81, z: 0.9 })
        .box(RUBBER, 0.36, 0.05, 0.05, { x: -0.42, y: 0.9, z: 0.72 })
        .box('#e4e6e6', 1.62, 0.07, 2, { y: 1.51, z: -0.22 })
        .box(SEAT, 1.5, 0.45, 0.12, { y: 0.8, z: -1.12 })
        .glow('#c02a20', 0.5, 0.1, 0.2, { x: -0.32, y: 1.6, z: -0.3 })
        .glow('#2a4ac0', 0.5, 0.1, 0.2, { x: 0.32, y: 1.6, z: -0.3 });
      for (const side of [-1, 1]) {
        sketch
          .box('#e4e6e6', 0.07, 0.24, 2.3, { x: side * 0.89, y: 0.83, z: -0.2 })
          .box(SEAT, 0.5, 0.35, 0.12, { x: side * 0.42, y: 0.85, z: -0.15 })
          .box(LENS, 0.32, 0.14, 0.04, { x: side * 0.68, y: 0.6, z: 2.21 })
          .glow('#8a1c16', 0.3, 0.1, 0.04, { x: side * 0.7, y: 0.62, z: -2.21 });
        for (const z of [0.75, -0.4, -1.15]) {
          sketch.box('#e4e6e6', 0.05, 0.55, 0.05, { x: side * 0.79, y: 1.21, z });
        }
      }
      for (const end of [-1, 1]) sketch.box('#3b3f42', 1.88, 0.16, 0.1, { y: 0.38, z: end * 2.2 });
    },
    wheels: fourWheels(0.85, 1.4, 0.64),
    lamps: [-0.68, 0.68].map((x) => ({ x, y: 0.6, z: 2.22 })),
    engine: { y: 0.8, z: 1.6 },
  },

  sportsCar: {
    draw: (sketch) => {
      sketch
        .box('#c2321f', 1.86, 0.32, 4.2, { y: 0.38 })
        .box('#c2321f', 1.7, 0.05, 1.35, { y: 0.56, z: 1.35 })
        .box('#e9e2cf', 0.3, 0.02, 1.3, { y: 0.592, z: 1.3 })
        .box('#26292b', 1.6, 0.16, 0.2, { y: 0.73, z: 0.55 })
        .box(RUBBER, 0.34, 0.04, 0.04, { x: -0.42, y: 0.82, z: 0.36 })
        .box('#1a1b1c', 1.46, 0.06, 1.24, { y: 1.27, z: -0.23 })
        .box('#c2321f', 1.7, 0.2, 1.2, { y: 0.64, z: -1.45 })
        .box('#1a1b1c', 1.76, 0.05, 0.28, { y: 0.98, z: -1.95 });
      for (const side of [-1, 1]) {
        sketch
          .box('#c2321f', 0.08, 0.24, 1.6, { x: side * 0.88, y: 0.66, z: -0.1 })
          .box(SEAT, 0.5, 0.45, 0.12, { x: side * 0.42, y: 0.68, z: -0.5 })
          .box('#1a1b1c', 0.04, 0.5, 0.04, { x: side * 0.71, y: 1, z: 0.36 })
          .box('#1a1b1c', 0.05, 0.5, 0.06, { x: side * 0.7, y: 1, z: -0.82 })
          .box('#1a1b1c', 0.05, 0.26, 0.12, { x: side * 0.7, y: 0.85, z: -1.95 })
          .box(LENS, 0.36, 0.1, 0.04, { x: side * 0.68, y: 0.46, z: 2.11 })
          .glow('#8a1c16', 0.5, 0.08, 0.04, { x: side * 0.6, y: 0.48, z: -2.11 });
      }
    },
    wheels: fourWheels(0.85, 1.35, 0.66),
    lamps: [-0.68, 0.68].map((x) => ({ x, y: 0.46, z: 2.12 })),
    engine: { y: 0.65, z: 1.4 },
  },
};
