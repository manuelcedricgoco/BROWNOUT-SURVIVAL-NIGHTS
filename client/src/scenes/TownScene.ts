import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { Scene } from '@babylonjs/core/scene';
import {
  BUILD,
  floorHeight,
  heartOf,
  ROOFS,
  isGeneratorRunning,
  isUnderground,
  PARTS,
  PLAYER_EYE_HEIGHT,
  surroundings,
  ZOMBIES,
  type ItemKind,
  type StartTownId,
  type SurvivalState,
  type Vec3,
  type ZombieKind,
} from '@brownout/shared';
import { FireRenderer } from '../combat/FireRenderer';
import { ThrowRenderer } from '../combat/ThrowRenderer';
import { WeaponView } from '../combat/WeaponView';
import { Constructions, type Outline } from '../environment/Constructions';
import { Fittings } from '../environment/Fittings';
import { ItemIcons, paintIcon, readCover } from '../environment/ItemIcons';
import { ItemRenderer } from '../environment/ItemRenderer';
import { Lighting } from '../environment/Lighting';
import { Particles } from '../environment/Particles';
import { Safehouse } from '../environment/Safehouse';
import { Shake } from './Shake';
import { SoftShadows } from '../environment/SoftShadows';
import { buildTown, type Town } from '../environment/Town';
import blocksUrl from '../assets/textures/blocks.webp?url';
import type { Quality } from '../game/settings';
import { ModelLibrary } from '../models/ModelLibrary';
import { RemotePlayers } from '../player/RemotePlayers';
import { directionThrough, type Ray } from '../survival/pointing';
import type { Headlights } from '../vehicles/headlights';
import type { VehiclePoses } from '../vehicles/VehiclePoses';
import { VehicleRenderer } from '../vehicles/VehicleRenderer';
import { ZombieRenderer } from '../zombies/ZombieRenderer';
import { AdaptiveQuality } from './AdaptiveQuality';
import { FrameMonitor, type FrameReport } from './FrameMonitor';
import { graphicsPreset, guessLevel, type GraphicsLevel, type GraphicsPreset } from './graphics';

/** Item pictures are painted this many frames apart, right after entering the room. */
const FRAMES_PER_ICON = 5;

/** Where the camera is and which way it looks. */
export interface CameraView {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
}

export interface PerformanceReport extends FrameReport {
  readonly level: GraphicsLevel;
  /** Share of the full resolution, 0 to 1. */
  readonly resolution: number;
  readonly drawCalls: number;
}

/** From how far away the dust of a roof is seen, and its fall is felt. In metres. */
const ROOF_DUST = 60;
const ROOF_SHAKE = 25;

/** Owns the Babylon.js engine and everything visible in the town. */
export class TownScene {
  readonly weapon: WeaponView;
  readonly teammates: RemotePlayers;
  /** Pictures of the items for the inventory. */
  readonly icons: ItemIcons;
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: FreeCamera;
  private readonly models: ModelLibrary;
  private readonly lighting: Lighting;
  private readonly safehouse: Safehouse;
  private readonly fittings: Fittings;
  private readonly items: ItemRenderer;
  private readonly zombies: ZombieRenderer;
  private readonly vehicles: VehicleRenderer;
  private readonly town: Town;
  private readonly shadows: SoftShadows;
  private readonly particles: Particles;
  private readonly spores: Particles;
  private readonly dust: Particles;
  private readonly shaking = new Shake();
  /** Health of the roofs that were struck. Null until the first look. */
  private roofs: Map<string, number> | null = null;
  private readonly constructions: Constructions;
  private readonly splinters: Particles;
  private readonly fires: FireRenderer;
  private readonly thrown: ThrowRenderer;
  private readonly frames = new FrameMonitor();
  private readonly quality: AdaptiveQuality;
  private preset: GraphicsPreset;
  private instrumentation: SceneInstrumentation | null = null;
  private report: PerformanceReport | null = null;
  private time = 0;
  private heart: StartTownId = 'dalisay';
  private untilIcon = FRAMES_PER_ICON;
  private iconsReady = false;
  /** Painting waits for the models, or every picture would have to be painted twice. */
  private looksKnown = false;
  private readonly onResize = (): void => {
    // The pixel ratio changes when a window moves to another screen.
    this.engine.setHardwareScalingLevel(1 / this.quality.pixelRatio);
    this.engine.resize();
  };
  private readonly onVisibility = (): void => this.frames.reset();

  constructor(
    canvas: HTMLCanvasElement,
    localSessionId: string,
    private readonly phone: boolean,
  ) {
    // WebGL only. Babylon.js falls back to WebGL 1 by itself where WebGL 2 is missing.
    this.engine = new Engine(canvas, true, { powerPreference: 'high-performance' });
    const guess = guessLevel({
      phone,
      cores: navigator.hardwareConcurrency,
      memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    });
    this.quality = new AdaptiveQuality(phone, guess, () => window.devicePixelRatio);
    this.preset = graphicsPreset(guess, phone);
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true;
    // Nothing is ever picked with the pointer, so there is no reason to look.
    this.scene.detachControl();

    // Input is handled by our own controls, so the camera gets none.
    this.camera = new FreeCamera('player', new Vector3(0, PLAYER_EYE_HEIGHT, 0), this.scene);
    this.camera.inputs.clear();
    this.camera.minZ = 0.05;
    this.camera.fov = 1.15;

    this.models = new ModelLibrary(this.scene);
    this.town = buildTown(this.scene, this.models, (mesh) => this.lighting.lightUp(mesh));
    this.lighting = new Lighting(this.scene, this.town.glow);
    this.shadows = new SoftShadows(this.scene);
    this.particles = new Particles(this.scene, 'blood', { color: '#6e1a12', emissive: '#1c0503' });
    this.spores = new Particles(this.scene, 'spores', { color: '#d8cdb8', emissive: '#4a463c' });
    this.dust = new Particles(this.scene, 'dust', {
      ...{ color: '#a8997f', emissive: '#14110c' },
      ...{ size: 0.1, gravity: 6, lifetime: 1.1 },
    });
    this.splinters = new Particles(this.scene, 'splinters', {
      ...{ color: '#c49a62', emissive: '#1c150c' },
      ...{ size: 0.06, gravity: 9, lifetime: 0.8 },
    });
    this.safehouse = new Safehouse(this.scene, this.models);
    this.fittings = new Fittings(this.scene, this.models);
    this.constructions = new Constructions(this.scene, this.models, ({ x, z }, part, isThere) => {
      const height = PARTS[part].shape === 'roof' ? BUILD.height : 0.8;
      this.dust.burst(x, floorHeight({ x, z }) + height, z, isThere ? 6 : 16, isThere ? 0.7 : 1.4);
    });
    this.items = new ItemRenderer(this.scene, this.models);
    const { templates } = this.items;
    this.thrown = new ThrowRenderer(this.scene, templates);
    this.fires = new FireRenderer(this.scene, this.models, (fire) => {
      this.thrown.land('molotov', fire);
    });
    this.icons = new ItemIcons((kind) => paintIcon(templates[kind], kind));
    void this.preparePictures();
    this.zombies = new ZombieRenderer(this.scene, this.models);
    this.vehicles = new VehicleRenderer(this.scene, this.models);
    this.teammates = new RemotePlayers(this.scene, localSessionId, this.models);
    this.weapon = new WeaponView(this.scene, this.camera, this.models, templates, (mesh) =>
      this.lighting.excludeFromFlashlight([mesh]),
    );
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.applyQuality();
  }

  setQuality(quality: Quality): void {
    this.quality.setQuality(quality);
    this.applyQuality();
  }

  /** Counting draw calls costs a little, so it only happens while someone is looking. */
  setMeasuring(on: boolean): void {
    if (!on) {
      this.instrumentation?.dispose();
      this.instrumentation = null;
    } else {
      this.instrumentation ??= new SceneInstrumentation(this.scene);
    }
  }

  /** The latest measurement, renewed every two seconds. */
  get performance(): PerformanceReport | null {
    return this.report;
  }

  /** Bits flying off the zombie in the crosshair, after the server confirmed a hit. */
  showHit(): void {
    const { x, y, z } = this.camera.position;
    const forward = this.camera.getDirection(Vector3.Forward());
    const target = this.zombies.inFrontOf(this.camera.position, forward);
    if (target === null) return;
    const at = { x: x + forward.x * target, z: z + forward.z * target };
    const height = Math.max(floorHeight(at) + 0.2, y + forward.y * target);
    this.particles.burst(at.x, height, at.z, 6);
  }

  showDeath(zombieId: string, kind: ZombieKind): void {
    const at = this.zombies.positionOf(zombieId);
    if (!at) return;
    const { height, spores } = ZOMBIES[kind];
    const floor = floorHeight(at);
    this.particles.burst(at.x, floor + height / 2, at.z, 14);
    if (spores) this.spores.burst(at.x, floor + height * 0.7, at.z, 30, spores.radius * 0.8);
  }

  showThrow(kind: ItemKind, from: Vec3, yaw: number, pitch: number): void {
    this.thrown.throw(kind, from, yaw, pitch);
  }

  showLanding(kind: ItemKind, at: Vec3): void {
    this.thrown.land(kind, at);
    this.thrown.shatter(kind, at);
  }

  /** From the eye through a point of the picture, x and y from -1 to 1 to the right and up. */
  rayThrough(point: { readonly x: number; readonly y: number }): Ray {
    const { position, rotation, fov } = this.camera;
    const lens = { fov, aspect: this.engine.getAspectRatio(this.camera) };
    const direction = directionThrough({ yaw: rotation.y, pitch: rotation.x }, point, lens);
    return { from: { x: position.x, y: position.y, z: position.z }, direction };
  }

  /** From 0 to 1. */
  shake(strength: number): void {
    this.shaking.add(strength);
  }

  run(frame: (deltaSeconds: number) => void): void {
    this.engine.runRenderLoop(() => {
      const deltaSeconds = Math.min(0.25, this.engine.getDeltaTime() / 1000);
      this.measure(this.engine.getDeltaTime() / 1000);
      frame(deltaSeconds);
    });
  }

  /** Splinters where the blade went into a tree. */
  showChop(): void {
    const { x, y, z } = this.camera.position;
    const forward = this.camera.getDirection(Vector3.Forward());
    this.splinters.burst(x + forward.x * 1.3, y + forward.y * 1.3, z + forward.z * 1.3, 7, 0.8);
  }

  render(
    state: SurvivalState,
    view: CameraView,
    light: { readonly flashlightOn: boolean; readonly headlights: Headlights | null },
    poses: VehiclePoses,
    outline: Outline | null,
    deltaSeconds: number,
  ): void {
    this.time += deltaSeconds;
    this.camera.position.set(view.x, view.y, view.z);
    const shake = this.shaking.update(deltaSeconds);
    this.camera.rotation.set(view.pitch + shake.pitch, view.yaw + shake.yaw, 0);
    this.camera.computeWorldMatrix();
    const around = surroundings(state);
    this.lighting.update({
      around,
      phase: state.phase,
      generatorOn: isGeneratorRunning(state),
      ...light,
      underground: isUnderground(view),
      camera: this.camera,
      deltaSeconds,
    });
    if (state.town !== this.heart) {
      // The host has chosen another town.
      this.heart = state.town;
      this.safehouse.moveTo(state.town);
      this.lighting.follow(heartOf(state.town), this.town.meshes());
    }
    this.safehouse.update(state, this.time);
    const { itemDistance, undergrowthDistance, animationDistance, detailDistance, viewDistance } =
      this.preset;
    const visibility = Math.min(viewDistance, this.lighting.visibility);
    this.updateRoofs(state, view);
    this.town.follow(state, deltaSeconds);
    this.town.show(view, visibility, undergrowthDistance);
    this.fittings.update(state, view, visibility, deltaSeconds);
    this.constructions.update(state, outline, deltaSeconds);
    this.items.update(state, this.time, view, Math.min(itemDistance, visibility));
    this.shadows.begin();
    this.zombies.update({
      state,
      time: this.time,
      deltaSeconds,
      camera: view,
      visibility,
      animationDistance,
      detailDistance,
      shadows: this.shadows,
    });
    const { shadows } = this;
    this.vehicles.update({ state, poses, camera: view, visibility, deltaSeconds, shadows });
    this.teammates.update(state, poses, deltaSeconds, shadows);
    this.shadows.end();
    this.thrown.update(around, deltaSeconds);
    this.fires.update({ fires: state.fires, camera: view, visibility, deltaSeconds });
    this.particles.update(deltaSeconds);
    this.spores.update(deltaSeconds);
    this.dust.update(deltaSeconds);
    this.splinters.update(deltaSeconds);
    this.prepareIcons();
    this.scene.render();
  }

  /** Dust falls from a roof with every blow, and everything shakes where one comes down. */
  private updateRoofs({ roofs }: SurvivalState, view: CameraView): void {
    const before = this.roofs;
    this.roofs = new Map(roofs.entries());
    roofs.forEach((health, id) => {
      const roof = ROOFS.get(id);
      if (!before || !roof || health >= (before.get(id) ?? roof.strength)) return;
      const { x, z, width, depth } = roof.area;
      const distance = Math.hypot(x - view.x, z - view.z);
      if (distance > ROOF_DUST) return;
      const down = health <= 0;
      for (let index = 0; index < (down ? 10 : 2); index += 1) {
        const [across, along] = [Math.random() - 0.5, Math.random() - 0.5];
        const at = { x: x + across * width * 0.9, z: z + along * depth * 0.9 };
        this.dust.burst(at.x, roof.base - 0.1, at.z, down ? 8 : 5, down ? 1.6 : 0.5);
      }
      if (down) this.shaking.add(1.2 - distance / ROOF_SHAKE);
    });
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }

  private async preparePictures(): Promise<void> {
    const [modelled, cover] = await Promise.all([this.items.modelled, readCover(blocksUrl)]);
    this.looksKnown = true;
    if (modelled && !this.scene.isDisposed) this.weapon.refreshItems();
    if (!modelled || !cover || this.scene.isDisposed) return;
    const { templates } = this.items;
    this.icons.repaint((kind) => paintIcon(templates[kind], kind, cover));
  }

  private prepareIcons(): void {
    if (this.iconsReady || !this.looksKnown) return;
    this.untilIcon -= 1;
    if (this.untilIcon > 0) return;
    this.untilIcon = FRAMES_PER_ICON;
    this.iconsReady = !this.icons.prepareNext();
  }

  private measure(seconds: number): void {
    // Painting pictures slows down the first moments, which says nothing about the device.
    if (!this.iconsReady) return;
    const frames = this.frames.add(seconds);
    if (!frames) return;
    if (this.quality.adjust(frames.fps)) this.applyQuality();
    this.report = {
      ...frames,
      level: this.quality.level,
      resolution: this.quality.scale,
      drawCalls: this.instrumentation?.drawCallsCounter.current ?? 0,
    };
  }

  private applyQuality(): void {
    const preset = graphicsPreset(this.quality.level, this.phone);
    this.engine.setHardwareScalingLevel(1 / this.quality.pixelRatio);
    if (preset.viewDistance === this.camera.maxZ) return;
    // The view distance differs between all levels, so this only runs when the level changes.
    this.preset = preset;
    this.camera.maxZ = preset.viewDistance;
    this.lighting.configure({ ...preset, phone: this.phone });
    this.particles.setLimit(preset.particles);
    this.dust.setLimit(preset.particles);
    this.splinters.setLimit(Math.ceil(preset.particles / 2));
    this.spores.setLimit(Math.ceil(preset.particles / 2));
    this.fires.setLimit(Math.ceil(preset.particles / 2));
    this.thrown.setLimit(Math.ceil(preset.particles / 2));
    this.vehicles.setParticleLimit(Math.ceil(preset.particles / 2));
  }
}
