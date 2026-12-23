export const GRAPHICS_LEVELS = ['low', 'medium', 'high'] as const;
export type GraphicsLevel = (typeof GRAPHICS_LEVELS)[number];

export interface GraphicsPreset {
  /** Rendered pixels per CSS pixel. */
  readonly pixelRatio: number;
  /** Everything further away is hidden, and fog thickens to cover the edge. In metres. */
  readonly viewDistance: number;
  readonly itemDistance: number;
  /** Shrubs and grass. Zero leaves them out. */
  readonly undergrowthDistance: number;
  /** Zombies further away than this glide without moving their limbs. */
  readonly animationDistance: number;
  /** Models further away than this use fewer triangles. */
  readonly detailDistance: number;
  /** Fine relief on models: folds, scratches and pores. */
  readonly relief: boolean;
  /** Lamps that light their surroundings, instead of only glowing. */
  readonly lamps: boolean;
  /** Width of the sun's shadow map in pixels. Zero leaves only the soft spots under characters. */
  readonly shadowMap: number;
  /** Most particles alive at once. */
  readonly particles: number;
}

const PRESETS: Readonly<Record<GraphicsLevel, GraphicsPreset>> = {
  low: {
    pixelRatio: 0.8,
    viewDistance: 75,
    itemDistance: 40,
    undergrowthDistance: 0,
    animationDistance: 22,
    detailDistance: 5,
    relief: false,
    lamps: false,
    shadowMap: 0,
    particles: 12,
  },
  medium: {
    pixelRatio: 1.25,
    viewDistance: 115,
    itemDistance: 70,
    undergrowthDistance: 55,
    animationDistance: 40,
    detailDistance: 10,
    relief: true,
    lamps: true,
    shadowMap: 0,
    particles: 40,
  },
  high: {
    pixelRatio: 2,
    viewDistance: 180,
    itemDistance: 120,
    undergrowthDistance: 180,
    animationDistance: 70,
    detailDistance: 16,
    relief: true,
    lamps: true,
    shadowMap: 1024,
    particles: 90,
  },
};

/** Phones have small screens and hot processors, so they get less even on the same level. */
export function graphicsPreset(level: GraphicsLevel, phone: boolean): GraphicsPreset {
  const preset = PRESETS[level];
  if (!phone) return preset;
  return {
    ...preset,
    pixelRatio: Math.min(preset.pixelRatio, 1.5),
    shadowMap: preset.shadowMap / 2,
    particles: Math.round(preset.particles * 0.6),
  };
}

/** A first guess for Automatic. AdaptiveQuality corrects it once real frame times are known. */
export function guessLevel(device: {
  phone: boolean;
  /** Logical processors. */
  cores: number;
  /** Gigabytes, where the browser tells. */
  memory: number | undefined;
}): GraphicsLevel {
  const weak = device.cores <= 4 || (device.memory ?? 8) <= 3;
  if (device.phone) return weak ? 'low' : 'medium';
  return weak ? 'medium' : 'high';
}
