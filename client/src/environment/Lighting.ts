import type { Camera } from '@babylonjs/core/Cameras/camera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { PLAZA_LAMPS, raycastStructures, SAFEHOUSE, type GamePhase } from '@brownout/shared';
import { smoothing } from './interpolation';
import { SunShadows } from './SunShadows';

interface Mood {
  readonly sky: Color3;
  readonly ambient: number;
  readonly sun: number;
  readonly sunColor: Color3;
  readonly fog: number;
}

function mood(sky: string, ambient: number, sun: number, sunColor: string, fog: number): Mood {
  const color = (hex: string): Color3 => Color3.FromHexString(hex);
  return { sky: color(sky), ambient, sun, sunColor: color(sunColor), fog };
}

const DAY = mood('#93a09c', 0.72, 0.75, '#ffe9c4', 0.011);
const DUSK = mood('#6b3f2c', 0.42, 0.45, '#ff9a5a', 0.017);
const NIGHT = mood('#05070b', 0.075, 0.1, '#8ba6d6', 0.036);
const DAWN = mood('#8d7468', 0.55, 0.5, '#ffc9a0', 0.022);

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

const LAMP_POWER = 1.7;
const LAMP_RANGE = 26;
const INTERIOR_POWER = 1.1;
const FLASHLIGHT_POWER = 4.4;
/** Closer than this, the beam dims like an eye adjusting, or nearby walls would turn white. */
const FLASHLIGHT_FULL_DISTANCE = 11;

/** Sky, fog, the lamps that fail at nightfall, and the player's flashlight. */
export class Lighting {
  private readonly ambient: HemisphericLight;
  private readonly sun: DirectionalLight;
  private readonly flashlight: SpotLight;
  private readonly lamps: PointLight[];
  private readonly interior: PointLight;
  private readonly sky = DUSK.sky.clone();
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

    this.flashlight = new SpotLight(
      'flashlight',
      Vector3.Zero(),
      Vector3.Forward(),
      // Wider than the visible beam, so the exponent fades it out before the cone's hard edge.
      Math.PI / 1.9,
      24,
      scene,
    );
    this.flashlight.diffuse = Color3.FromHexString('#fff1d0');
    this.flashlight.range = 48;

    this.lamps = PLAZA_LAMPS.map(({ x, z }, index) =>
      this.createLamp(`plaza-${index}`, new Vector3(x > 0 ? x - 1 : x + 1, 5, z), LAMP_RANGE),
    );
    const { x, z, height } = SAFEHOUSE;
    this.interior = this.createLamp('safehouse', new Vector3(x, height - 0.5, z), 13);

    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = DUSK.fog;
  }

  /** Keeps things right in front of the lens, such as the held weapon, from burning out. */
  excludeFromFlashlight(meshes: readonly AbstractMesh[]): void {
    this.flashlight.excludedMeshes.push(...meshes);
  }

  /** Every light costs time on every pixel, so lamps skip the districts they cannot reach. */
  limitLamps(districts: readonly AbstractMesh[]): void {
    for (const lamp of [...this.lamps, this.interior]) {
      for (const mesh of districts) {
        const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
        const nearest = Vector3.Clamp(lamp.position, minimumWorld, maximumWorld);
        if (Vector3.Distance(nearest, lamp.position) > lamp.range) lamp.excludedMeshes.push(mesh);
      }
    }
  }

  configure(options: {
    lamps: boolean;
    viewDistance: number;
    shadowMap: number;
    phone: boolean;
  }): void {
    // Low-end devices keep the glowing bulbs but not the light they cast.
    for (const lamp of [...this.lamps, this.interior]) lamp.setEnabled(options.lamps);
    this.leastFog = FOG_AT_VIEW_DISTANCE / options.viewDistance;
    this.shadows.configure(options.shadowMap, options.phone ? 2 : 1);
  }

  /** How far anything can be seen through the fog right now, in metres. */
  get visibility(): number {
    return FOG_AT_VIEW_DISTANCE / this.scene.fogDensity;
  }

  update(options: {
    phase: GamePhase;
    generatorOn: boolean;
    flashlightOn: boolean;
    camera: Camera;
    deltaSeconds: number;
  }): void {
    const { phase, camera, deltaSeconds } = options;
    this.time += deltaSeconds;
    const target = MOODS[phase];
    // Evening falls slowly; the final darkness comes with the power cut.
    const blend = smoothing(phase === 'night' ? 0.6 : 0.16, deltaSeconds);

    Color3.LerpToRef(this.sky, target.sky, blend, this.sky);
    this.scene.clearColor = Color4.FromColor3(this.sky);
    this.scene.fogColor = this.sky;
    const fog = Math.max(target.fog, this.leastFog);
    this.scene.fogDensity += (fog - this.scene.fogDensity) * blend;
    const ambient = target.ambient * (this.shadows.isActive ? AMBIENT_WITH_SHADOWS : 1);
    this.ambient.intensity += (ambient - this.ambient.intensity) * blend;
    this.sun.intensity += (target.sun - this.sun.intensity) * blend;
    Color3.LerpToRef(this.sun.diffuse, target.sunColor, blend, this.sun.diffuse);

    this.shadows.update(camera.globalPosition);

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

    const { position, direction } = this.flashlight;
    position.copyFrom(camera.globalPosition);
    camera.getDirectionToRef(Vector3.Forward(), direction);
    const distance = raycastStructures(position, direction, FLASHLIGHT_FULL_DISTANCE);
    this.exposure +=
      (0.16 + 0.84 * (distance / FLASHLIGHT_FULL_DISTANCE) - this.exposure) *
      smoothing(9, deltaSeconds);
    this.flashlight.intensity = options.flashlightOn ? FLASHLIGHT_POWER * this.exposure : 0;
  }

  private createLamp(name: string, position: Vector3, range: number): PointLight {
    const lamp = new PointLight(name, position, this.scene);
    lamp.diffuse = Color3.FromHexString('#ffa94d');
    lamp.range = range;
    return lamp;
  }
}
