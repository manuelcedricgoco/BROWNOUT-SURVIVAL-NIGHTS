import type { Camera } from '@babylonjs/core/Cameras/camera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  BUNKER,
  HEARTS,
  RAMP,
  raycastStructures,
  type GamePhase,
  type Heart,
  type Surroundings,
} from '@brownout/shared';
import type { Headlights } from '../vehicles/headlights';
import { smoothing } from './interpolation';
import { Sky } from './Sky';
import { SunShadows } from './SunShadows';
import { BUNKER_NAME } from './Town';

interface Mood {
  /** Of the fog and the horizon. */
  readonly sky: Color3;
  /** Straight above. */
  readonly zenith: Color3;
  /** 0 to 1. */
  readonly stars: number;
  readonly ambient: number;
  readonly sun: number;
  readonly sunColor: Color3;
  readonly fog: number;
}

function mood(
  [sky, zenith]: readonly [string, string],
  ambient: number,
  sun: number,
  sunColor: string,
  fog: number,
  stars = 0,
): Mood {
  const color = (hex: string): Color3 => Color3.FromHexString(hex);
  return {
    sky: color(sky),
    zenith: color(zenith),
    stars,
    ambient,
    sun,
    sunColor: color(sunColor),
    fog,
  };
}

const DAY = mood(['#93a09c', '#5d7a86'], 0.72, 0.75, '#ffe9c4', 0.011);
const DUSK = mood(['#6b3f2c', '#2b2a3a'], 0.42, 0.45, '#ff9a5a', 0.017);
const NIGHT = mood(['#05070b', '#0a0f1a'], 0.075, 0.1, '#8ba6d6', 0.036, 1);
const DAWN = mood(['#8d7468', '#4d5d70'], 0.55, 0.5, '#ffc9a0', 0.022);

const MOODS: Readonly<Record<GamePhase, Mood>> = {
  lobby: DUSK,
  day: DAY,
  dusk: DUSK,
  night: NIGHT,
  dawn: DAWN,
  ended: NIGHT,
};

/** With this much fog over the view distance, things fade out completely before they are hidden. */
const FOG_AT_VIEW_DISTANCE = 2.1;

/** Light from the sky is dimmed where the sun casts shadows, or it would fill them in. */
const AMBIENT_WITH_SHADOWS = 0.62;

/** How long the eyes take to lose the daylight when going underground, and to find it again. */
const FADE_SECONDS = 0.5;

const LAMP_POWER = 1.7;
const LAMP_RANGE = 26;
const INTERIOR_POWER = 1.1;
const EMERGENCY_POWER = 0.7;
interface Beam {
  readonly power: number;
  /** Wider than the visible beam, so the exponent fades it out before the cone's hard edge. */
  readonly angle: number;
  readonly exponent: number;
  /** In metres. */
  readonly range: number;
}

const FLASHLIGHT: Beam = { power: 4.4, angle: Math.PI / 1.9, exponent: 24, range: 48 };
const HEADLIGHTS: Beam = { power: 12, angle: Math.PI / 1.5, exponent: 12, range: 75 };
/** Headlights point at the road a little, in radians. */
const HEADLIGHT_PITCH = 0.05;
/** Closer than this, the beam dims like an eye adjusting, or nearby walls would turn white. */
const FLASHLIGHT_FULL_DISTANCE = 11;

/** Sky, fog, the lamps that fail at nightfall, and the player's flashlight. */
export class Lighting {
  private readonly ambient: HemisphericLight;
  private readonly sun: DirectionalLight;
  private readonly flashlight: SpotLight;
  private readonly lamps: PointLight[];
  private readonly interior: PointLight;
  private readonly emergency: PointLight;
  /** The light outside, also while the player cannot see it. */
  private readonly outside = {
    sky: DUSK.sky.clone(),
    zenith: DUSK.zenith.clone(),
    stars: DUSK.stars,
    ambient: DUSK.ambient,
    sun: DUSK.sun,
    sunColor: DUSK.sunColor.clone(),
    fog: DUSK.fog,
  };
  private readonly sky = DUSK.sky.clone();
  private readonly dome: Sky;
  /** 0 outside, 1 underground. */
  private depth = 0;
  private readonly shadows: SunShadows;
  private leastFog = 0;
  private power = 1;
  private exposure = 1;
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly glow: StandardMaterial,
  ) {
    this.ambient = new HemisphericLight('ambient', Vector3.Up(), scene);
    this.ambient.groundColor = Color3.FromHexString('#20242c');
    this.sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.3), scene);
    this.shadows = new SunShadows(this.sun);
    this.dome = new Sky(scene);

    this.flashlight = new SpotLight(
      'flashlight',
      Vector3.Zero(),
      Vector3.Forward(),
      FLASHLIGHT.angle,
      FLASHLIGHT.exponent,
      scene,
    );
    this.flashlight.diffuse = Color3.FromHexString('#fff1d0');
    this.flashlight.range = FLASHLIGHT.range;

    this.lamps = HEARTS.dalisay.lamps.map((_, index) =>
      this.createLamp(`plaza-${index}`, Vector3.Zero(), LAMP_RANGE),
    );
    this.interior = this.createLamp('safehouse', Vector3.Zero(), 13);
    this.follow(HEARTS.dalisay, []);

    // Red, in the hall of the bunker, near the way out. It never fails, but only just shows the way.
    const exit = new Vector3(BUNKER.x + BUNKER.width / 2 - 2, BUNKER.ceiling - 0.6, RAMP.z);
    this.emergency = this.createLamp('emergency', exit, 13);
    this.emergency.diffuse = Color3.FromHexString('#ff4030');
    this.emergency.intensity = EMERGENCY_POWER;
    // Without any mesh in its list, a light would reach everything.
    this.emergency.includedOnlyMeshes = [new Mesh('underground', scene)];

    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = DUSK.fog;
  }

  /** Keeps things right in front of the lens, such as the held weapon, from burning out. */
  excludeFromFlashlight(meshes: readonly AbstractMesh[]): void {
    this.flashlight.excludedMeshes.push(...meshes);
  }

  /** Puts the lamps into the town where the match takes place. `meshes` is everything drawn of the island so far. */
  follow({ lamps, safehouse }: Heart, meshes: Iterable<AbstractMesh>): void {
    lamps.forEach(({ x, z }, index) => {
      this.lamps[index]?.position.set(x > safehouse.x ? x - 1 : x + 1, 5, z);
    });
    this.interior.position.set(safehouse.x, safehouse.height - 0.5, safehouse.z);
    for (const lamp of [...this.lamps, this.interior]) lamp.excludedMeshes = [];
    for (const mesh of meshes) this.lightUp(mesh);
  }

  /** Every light costs time on every pixel, so lamps skip the parts of the island they cannot reach. */
  lightUp(mesh: AbstractMesh): void {
    if (mesh.name.endsWith(BUNKER_NAME)) this.emergency.includedOnlyMeshes.push(mesh);
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    for (const lamp of [...this.lamps, this.interior]) {
      const nearest = Vector3.Clamp(lamp.position, minimumWorld, maximumWorld);
      if (Vector3.Distance(nearest, lamp.position) > lamp.range) lamp.excludedMeshes.push(mesh);
    }
  }

  configure(options: {
    lamps: boolean;
    viewDistance: number;
    shadowMap: number;
    phone: boolean;
  }): void {
    // Low-end devices keep the glowing bulbs but not the light they cast.
    for (const lamp of [...this.lamps, this.interior, this.emergency]) {
      lamp.setEnabled(options.lamps);
    }
    this.leastFog = FOG_AT_VIEW_DISTANCE / options.viewDistance;
    this.shadows.configure(options.shadowMap, options.phone ? 2 : 1);
  }

  /** How far anything can be seen through the fog right now, in metres. */
  get visibility(): number {
    return FOG_AT_VIEW_DISTANCE / this.scene.fogDensity;
  }

  update(options: {
    /** What the flashlight shines on, with the doors that are closed now. */
    around: Surroundings;
    phase: GamePhase;
    generatorOn: boolean;
    flashlightOn: boolean;
    /** The front of the vehicle whose lights show the way instead of the flashlight. */
    headlights?: Headlights | null;
    /** Whether there is earth over the camera. It is always dark there. */
    underground: boolean;
    camera: Camera;
    deltaSeconds: number;
  }): void {
    const { phase, camera, deltaSeconds } = options;
    this.time += deltaSeconds;
    const target = MOODS[phase];
    // Evening falls slowly; the final darkness comes with the power cut.
    const blend = smoothing(phase === 'night' ? 0.6 : 0.16, deltaSeconds);

    const { outside } = this;
    Color3.LerpToRef(outside.sky, target.sky, blend, outside.sky);
    Color3.LerpToRef(outside.zenith, target.zenith, blend, outside.zenith);
    outside.stars += (target.stars - outside.stars) * blend;
    outside.fog += (target.fog - outside.fog) * blend;
    const shaded = this.shadows.isDrawnAt(outside.sun) ? AMBIENT_WITH_SHADOWS : 1;
    outside.ambient += (target.ambient * shaded - outside.ambient) * blend;
    outside.sun += (target.sun - outside.sun) * blend;
    Color3.LerpToRef(outside.sunColor, target.sunColor, blend, outside.sunColor);

    const step = deltaSeconds / FADE_SECONDS;
    this.depth = Math.min(1, Math.max(0, this.depth + (options.underground ? step : -step)));
    const fade = (above: number, below: number): number => above + (below - above) * this.depth;
    Color3.LerpToRef(outside.sky, NIGHT.sky, this.depth, this.sky);
    this.scene.clearColor = Color4.FromColor3(this.sky);
    this.scene.fogColor = this.sky;
    this.scene.fogDensity = Math.max(fade(outside.fog, NIGHT.fog), this.leastFog);
    this.ambient.intensity = fade(outside.ambient, NIGHT.ambient);
    this.sun.intensity = fade(outside.sun, NIGHT.sun);
    Color3.LerpToRef(outside.sunColor, NIGHT.sunColor, this.depth, this.sun.diffuse);

    this.shadows.update(camera.globalPosition);
    this.dome.update({
      horizon: this.sky,
      zenith: outside.zenith,
      glow: outside.sunColor,
      direction: this.sun.direction,
      stars: outside.stars,
    });

    const powered = phase === 'night' ? options.generatorOn : phase !== 'ended';
    this.power += ((powered ? 1 : 0) - this.power) * smoothing(powered ? 3 : 1.6, deltaSeconds);
    // The lamps stutter while losing power.
    const dying = !powered && this.power > 0.05;
    const flicker = dying && Math.sin(this.time * 41) * Math.sin(this.time * 17) > 0.1 ? 0.15 : 1;
    const level = this.power * flicker;
    // By day the lamps are on but barely matter.
    const outdoors = phase === 'day' ? 0.25 : 1;
    for (const lamp of this.lamps) lamp.intensity = level * LAMP_POWER * outdoors;
    this.interior.intensity = level * INTERIOR_POWER;
    this.glow.emissiveColor.set(level, level * 0.75, level * 0.45);

    this.shine(options, options.headlights ?? null);
  }

  /** There is one beam: a second light would cost time on every pixel. */
  private shine(
    {
      around,
      flashlightOn,
      camera,
      deltaSeconds,
    }: { around: Surroundings; flashlightOn: boolean; camera: Camera; deltaSeconds: number },
    headlights: Headlights | null,
  ): void {
    const { power, angle, exponent, range } = headlights ? HEADLIGHTS : FLASHLIGHT;
    const { position, direction } = this.flashlight;
    if (this.flashlight.angle !== angle) {
      this.flashlight.angle = angle;
      this.flashlight.exponent = exponent;
      this.flashlight.range = range;
    }
    if (headlights) {
      const { x, y, z, yaw } = headlights;
      position.set(x, y, z);
      direction.set(Math.sin(yaw), -Math.tan(HEADLIGHT_PITCH), Math.cos(yaw)).normalize();
    } else {
      position.copyFrom(camera.globalPosition);
      camera.getDirectionToRef(Vector3.Forward(), direction);
    }
    const distance = raycastStructures(position, direction, FLASHLIGHT_FULL_DISTANCE, around);
    this.exposure +=
      (0.16 + 0.84 * (distance / FLASHLIGHT_FULL_DISTANCE) - this.exposure) *
      smoothing(9, deltaSeconds);
    this.flashlight.intensity = headlights || flashlightOn ? power * this.exposure : 0;
  }

  private createLamp(name: string, position: Vector3, range: number): PointLight {
    const lamp = new PointLight(name, position, this.scene);
    lamp.diffuse = Color3.FromHexString('#ffa94d');
    lamp.range = range;
    return lamp;
  }
}
