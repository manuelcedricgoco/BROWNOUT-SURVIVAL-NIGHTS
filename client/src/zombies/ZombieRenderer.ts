import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  ZOMBIE_KINDS,
  ZOMBIES,
  type Point,
  type SurvivalState,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';
import { isWithin, smoothing, turnTowards } from '../environment/interpolation';
import { MeshSketch } from '../environment/MeshSketch';
import { createPaintedMaterial } from '../environment/materials';
import type { SoftShadows } from '../environment/SoftShadows';

interface Look {
  readonly skin: string;
  readonly shirt: string;
  readonly trousers: string;
}

const LOOKS: Readonly<Record<ZombieKind, Look>> = {
  walker: { skin: '#7d8a66', shirt: '#5a4a44', trousers: '#2f3540' },
  runner: { skin: '#9a7a66', shirt: '#6a2f28', trousers: '#3a352c' },
  brute: { skin: '#66705a', shirt: '#3d4a3a', trousers: '#2a2a2a' },
  crawler: { skin: '#86806a', shirt: '#4a4438', trousers: '#33302c' },
};

/** Height of a standing body in metres. Crawlers are the size of a walker, lying down. */
const BODY_HEIGHT: Readonly<Record<ZombieKind, number>> = {
  walker: ZOMBIES.walker.height,
  runner: ZOMBIES.runner.height,
  brute: ZOMBIES.brute.height,
  crawler: ZOMBIES.walker.height,
};

/** How far the arms are raised in each state: hanging, reaching or striking. */
const ARMS: Readonly<Record<ZombieMode, number>> = {
  idle: 0.1,
  patrol: 0.15,
  investigate: 0.35,
  detect: 0.8,
  chase: 1.35,
  attack: 1.7,
  search: 0.4,
  return: 0.15,
  dead: 0.3,
};

/** Longest and shortest time to spread one movement update over, in seconds. */
const GLIDE = { min: 0.05, max: 0.25 } as const;

interface Templates {
  readonly torso: Mesh;
  readonly leg: Mesh;
  readonly arms: Mesh;
}

interface ZombieView {
  readonly root: TransformNode;
  readonly torso: InstancedMesh;
  readonly arms: InstancedMesh;
  readonly legs: readonly InstancedMesh[];
  /** Offsets the animation so a horde does not walk in step. */
  readonly offset: number;
  /** The last position from the server and how long to take to get there. */
  goalX: number;
  goalZ: number;
  glide: number;
  sinceGoal: number;
  stride: number;
  /** 0 standing, 1 on the ground. */
  fallen: number;
}

/**
 * Draws zombies as four instanced parts each: torso, arms and two legs. A full horde costs a few
 * draw calls per kind. What they do comes from the replicated mode; nothing is decided here.
 */
export class ZombieRenderer {
  private readonly templates: Readonly<Record<ZombieKind, Templates>>;
  private readonly views = new Map<string, ZombieView>();

  constructor(private readonly scene: Scene) {
    const material = createPaintedMaterial(scene, 'zombies', '#080a07');
    this.templates = Object.fromEntries(
      ZOMBIE_KINDS.map((kind) => [kind, buildTemplates(scene, kind, material)]),
    ) as Record<ZombieKind, Templates>;
  }

  /** Where a zombie is drawn right now. */
  positionOf(id: string): Point | null {
    return this.views.get(id)?.root.position ?? null;
  }

  /** Distance to the zombie closest to the middle of the view, or null when none is near it. */
  inFrontOf(
    eye: { readonly x: number; readonly z: number },
    forward: { readonly x: number; readonly z: number },
  ): number | null {
    let best: number | null = null;
    for (const { root } of this.views.values()) {
      const dx = root.position.x - eye.x;
      const dz = root.position.z - eye.z;
      const along = dx * forward.x + dz * forward.z;
      const aside = Math.abs(dx * forward.z - dz * forward.x);
      if (along > 0 && aside < 0.9 && (best === null || along < best)) best = along;
    }
    return best;
  }

  update(options: {
    state: SurvivalState;
    time: number;
    deltaSeconds: number;
    camera: Point;
    /** Further away than this nothing is visible. */
    visibility: number;
    /** Further away than this limbs do not move. */
    animationDistance: number;
    shadows: SoftShadows;
  }): void {
    const { state, time, deltaSeconds, camera } = options;
    const blend = smoothing(12, deltaSeconds);
    state.zombies.forEach((zombie, id) => {
      let view = this.views.get(id);
      if (!view) {
        view = this.createView(id, zombie.kind, zombie.x * 7 + zombie.z * 3);
        view.root.position.x = zombie.x;
        view.root.position.z = zombie.z;
        view.root.rotation.y = zombie.yaw;
        view.goalX = zombie.x;
        view.goalZ = zombie.z;
        this.views.set(id, view);
      }
      const { root, torso, arms, legs, offset } = view;
      const { dx, dz } = glide(view, zombie, deltaSeconds);
      root.rotation.y = turnTowards(root.rotation.y, zombie.yaw, blend);

      const visible = isWithin(zombie, camera, options.visibility);
      root.setEnabled(visible);
      if (!visible) return;
      options.shadows.place(
        root.position.x,
        0,
        root.position.z,
        ZOMBIES[zombie.kind].radius * (zombie.kind === 'crawler' ? 2 : 1.5),
      );
      if (zombie.mode !== 'dead' && !isWithin(zombie, camera, options.animationDistance)) return;

      // Legs move with the distance really covered, so feet do not slide.
      const speed = Math.min(6, Math.hypot(dx, dz) / Math.max(deltaSeconds, 1e-3));
      view.stride += Math.hypot(dx, dz) * 2.6;
      const swing = Math.min(1, speed / 1.2) * 0.6;
      const [left, right] = legs;
      if (left) left.rotation.x = Math.sin(view.stride) * swing;
      if (right) right.rotation.x = -Math.sin(view.stride) * swing;

      const { mode, kind } = zombie;
      const strike = mode === 'attack' ? Math.sin(time * 11 + offset) * 0.5 : 0;
      const reach = -ARMS[mode] + strike + Math.sin(time * 1.7 + offset) * 0.06;
      arms.rotation.x += (reach - arms.rotation.x) * smoothing(8, deltaSeconds);
      torso.rotation.z = Math.sin(view.stride * 0.5 + offset) * 0.07;
      torso.rotation.y = mode === 'search' || mode === 'idle' ? Math.sin(time + offset) * 0.35 : 0;

      const dead = mode === 'dead';
      view.fallen = dead ? Math.min(1, view.fallen + deltaSeconds * 2.6) : 0;
      if (kind === 'crawler') {
        root.position.y = dead ? 0.12 : 0.3 + Math.abs(Math.sin(view.stride)) * 0.05;
      } else {
        root.rotation.x = -(Math.PI / 2) * view.fallen ** 2 + (mode === 'chase' ? 0.12 : 0);
        root.position.y = 0.2 * view.fallen;
      }
    });

    for (const [id, view] of this.views) {
      if (state.zombies.has(id)) continue;
      view.root.dispose();
      this.views.delete(id);
    }
  }

  private createView(id: string, kind: ZombieKind, offset: number): ZombieView {
    const template = this.templates[kind];
    const height = BODY_HEIGHT[kind];
    const root = new TransformNode(`zombie-${id}`, this.scene);
    if (kind === 'crawler') {
      root.rotation.x = Math.PI / 2 - 0.12;
      root.position.y = 0.3;
    }
    const attach = (mesh: Mesh, x: number, y: number): InstancedMesh => {
      const part = mesh.createInstance(`${mesh.name}-${id}`);
      part.parent = root;
      // Crawlers are laid flat, so their middle has to sit over the position on the ground.
      part.position.set(x, y - (kind === 'crawler' ? height / 2 : 0), 0);
      return part;
    };
    const hip = height * 0.47;
    return {
      root,
      torso: attach(template.torso, 0, hip),
      arms: attach(template.arms, 0, height * 0.79),
      legs: [attach(template.leg, -height * 0.075, hip), attach(template.leg, height * 0.075, hip)],
      offset,
      goalX: 0,
      goalZ: 0,
      glide: GLIDE.min,
      sinceGoal: 0,
      stride: offset,
      fallen: 0,
    };
  }
}

/**
 * Moves at an even pace towards the latest position. Updates come less often for distant zombies, so
 * each one is spread over the time the previous one took.
 */
function glide(view: ZombieView, to: Point, deltaSeconds: number): { dx: number; dz: number } {
  const { position } = view.root;
  view.sinceGoal += deltaSeconds;
  if (to.x !== view.goalX || to.z !== view.goalZ) {
    // A little longer than the measured gap, so an update that comes late does not cause a stop.
    view.glide = Math.min(GLIDE.max, Math.max(GLIDE.min, view.sinceGoal * 1.15));
    view.goalX = to.x;
    view.goalZ = to.z;
    view.sinceGoal = 0;
  }
  const left = Math.max(view.glide - view.sinceGoal, 0) + deltaSeconds;
  const share = Math.min(1, deltaSeconds / left);
  const dx = (to.x - position.x) * share;
  const dz = (to.z - position.z) * share;
  position.x += dx;
  position.z += dz;
  return { dx, dz };
}

/** Every part is drawn around the joint it turns on. */
function buildTemplates(scene: Scene, kind: ZombieKind, material: Material): Templates {
  const { skin, shirt, trousers } = LOOKS[kind];
  const height = BODY_HEIGHT[kind];
  const wide = kind === 'brute' ? 1.5 : 1;
  const unit = height / 1.75;
  const hide = (sketch: MeshSketch, name: string): Mesh => {
    const mesh = sketch.build(`zombie-${kind}-${name}`, scene, material);
    mesh.isVisible = false;
    return mesh;
  };

  const headY = height * 0.43;
  const torso = new MeshSketch()
    .box(shirt, 0.42 * unit * wide, 0.58 * unit, 0.24 * unit * wide, { y: 0.29 * unit })
    .box('#5a1512', 0.2 * unit, 0.24 * unit, 0.25 * unit * wide, { x: 0.08, y: 0.32 * unit })
    .box(skin, 0.13 * unit, 0.12 * unit, 0.13 * unit, { y: 0.62 * unit })
    .blob(skin, 0.27 * unit, 0.32 * unit, { y: headY, z: 0.03 })
    .box('#1a120e', 0.13 * unit, 0.05 * unit, 0.05, { y: headY - 0.07 * unit, z: 0.14 * unit });
  for (const side of [-1, 1]) {
    torso.box('#e8dfa0', 0.035 * unit, 0.03 * unit, 0.04, {
      x: side * 0.055 * unit,
      y: headY + 0.03 * unit,
      z: 0.135 * unit,
    });
  }

  const arms = new MeshSketch();
  for (const side of [-1, 1]) {
    const x = side * 0.27 * unit * wide;
    // One arm is torn and shorter, which makes the silhouette less regular.
    const length = (side > 0 ? 0.62 : 0.52) * unit;
    arms.box(shirt, 0.13 * unit * wide, 0.24 * unit, 0.13 * unit * wide, { x, y: -0.1 * unit });
    arms.box(skin, 0.09 * unit * wide, length, 0.09 * unit * wide, { x, y: -length / 2 });
  }

  const legLength = height * 0.47;
  const leg = new MeshSketch()
    .box(trousers, 0.15 * unit * wide, legLength, 0.17 * unit * wide, { y: -legLength / 2 })
    .box('#1c1a18', 0.15 * unit * wide, 0.08 * unit, 0.26 * unit, {
      y: -legLength + 0.04 * unit,
      z: 0.05 * unit,
    });

  return { torso: hide(torso, 'torso'), leg: hide(leg, 'leg'), arms: hide(arms, 'arms') };
}
