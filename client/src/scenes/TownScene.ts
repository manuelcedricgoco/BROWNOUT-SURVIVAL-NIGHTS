import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  isGeneratorRunning,
  PLAYER_EYE_HEIGHT,
  ZOMBIES,
  type SurvivalState,
  type ZombieKind,
} from '@brownout/shared';
import { WeaponView } from '../combat/WeaponView';
import { ItemIcons, paintIcon } from '../environment/ItemIcons';
import { ItemRenderer } from '../environment/ItemRenderer';
import { Lighting } from '../environment/Lighting';
import { Particles } from '../environment/Particles';
import { Safehouse } from '../environment/Safehouse';
import { SoftShadows } from '../environment/SoftShadows';
import { buildTown } from '../environment/Town';
import type { Quality } from '../game/settings';
import { RemotePlayers } from '../player/RemotePlayers';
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

/** Owns the Babylon.js engine and everything visible in the town. */
export class TownScene {
  readonly weapon: WeaponView;
  readonly teammates: RemotePlayers;
  /** Pictures of the items for the inventory. */
  readonly icons: ItemIcons;
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: FreeCamera;
  private readonly lighting: Lighting;
  private readonly safehouse: Safehouse;
  private readonly items: ItemRenderer;
  private readonly zombies: ZombieRenderer;
  private readonly undergrowth: readonly Mesh[];
  private readonly shadows: SoftShadows;
  private readonly particles: Particles;
  private readonly spores: Particles;
  private readonly frames = new FrameMonitor();
  private readonly quality: AdaptiveQuality;
  private preset: GraphicsPreset;
  private instrumentation: SceneInstrumentation | null = null;
  private report: PerformanceReport | null = null;
  private time = 0;
  private untilIcon = FRAMES_PER_ICON;
  private iconsReady = false;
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

    const town = buildTown(this.scene);
    this.lighting = new Lighting(this.scene, town.glow);
    this.undergrowth = town.undergrowth;
    this.lighting.limitLamps([...town.districts, ...town.undergrowth]);
    this.shadows = new SoftShadows(this.scene);
    this.particles = new Particles(this.scene, 'blood', { color: '#6e1a12', emissive: '#1c0503' });
    this.spores = new Particles(this.scene, 'spores', { color: '#d8cdb8', emissive: '#4a463c' });
    this.safehouse = new Safehouse(this.scene);
    this.items = new ItemRenderer(this.scene);
    const { templates } = this.items;
    this.icons = new ItemIcons((kind) => paintIcon(templates[kind], kind));
    this.zombies = new ZombieRenderer(this.scene);
    this.teammates = new RemotePlayers(this.scene, localSessionId);
    this.weapon = new WeaponView(this.scene, this.camera);
    this.lighting.excludeFromFlashlight(this.weapon.parts);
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
    this.particles.burst(
      x + forward.x * target,
      Math.max(0.2, y + forward.y * target),
      z + forward.z * target,
      6,
    );
  }

  showDeath(zombieId: string, kind: ZombieKind): void {
    const at = this.zombies.positionOf(zombieId);
    if (!at) return;
    const { height, spores } = ZOMBIES[kind];
    this.particles.burst(at.x, height / 2, at.z, 14);
    if (spores) this.spores.burst(at.x, height * 0.7, at.z, 30, spores.radius * 0.8);
  }

  run(frame: (deltaSeconds: number) => void): void {
    this.engine.runRenderLoop(() => {
      const deltaSeconds = Math.min(0.25, this.engine.getDeltaTime() / 1000);
      this.measure(this.engine.getDeltaTime() / 1000);
      frame(deltaSeconds);
    });
  }

  render(
    state: SurvivalState,
    view: CameraView,
    flashlightOn: boolean,
    deltaSeconds: number,
  ): void {
    this.time += deltaSeconds;
    this.camera.position.set(view.x, view.y, view.z);
    this.camera.rotation.set(view.pitch, view.yaw, 0);
    this.camera.computeWorldMatrix();
    this.lighting.update({
      phase: state.phase,
      generatorOn: isGeneratorRunning(state),
      flashlightOn,
      camera: this.camera,
      deltaSeconds,
    });
    this.safehouse.update(state, this.time, deltaSeconds);
    const { itemDistance, undergrowthDistance, animationDistance, viewDistance } = this.preset;
    const visibility = Math.min(viewDistance, this.lighting.visibility);
    for (const mesh of this.undergrowth) {
      const { center, radius } = mesh.getBoundingInfo().boundingSphere;
      const near = Math.hypot(center.x - view.x, center.z - view.z) - radius < undergrowthDistance;
      mesh.setEnabled(undergrowthDistance > 0 && near);
    }
    this.items.update(state, this.time, view, Math.min(itemDistance, visibility));
    this.shadows.begin();
    this.zombies.update({
      state,
      time: this.time,
      deltaSeconds,
      camera: view,
      visibility,
      animationDistance,
      shadows: this.shadows,
    });
    this.teammates.update(state, deltaSeconds, this.shadows);
    this.shadows.end();
    this.particles.update(deltaSeconds);
    this.spores.update(deltaSeconds);
    this.prepareIcons();
    this.scene.render();
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }

  private prepareIcons(): void {
    if (this.iconsReady) return;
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
    this.spores.setLimit(Math.ceil(preset.particles / 2));
  }
}
