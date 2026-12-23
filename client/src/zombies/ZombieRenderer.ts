import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  floorHeight,
  isUnderground,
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
import { BODIES, type Body } from './zombieShapes';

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
  aim: 0.2,
  charge: 1,
  recover: 0.05,
  dead: 0.3,
};

/** How far a four-legged body lowers its head in each state. */
const HEAD: Readonly<Record<ZombieMode, number>> = {
  idle: 0.2,
  patrol: 0.3,
  investigate: 0.1,
  detect: -0.25,
  chase: 0,
  attack: 0.1,
  search: 0.55,
  return: 0.3,
  aim: 0.6,
  charge: 0.45,
  recover: 0.5,
  dead: 0.2,
};

/** How far an upright body leans forward. The rest stand straight. */
const LEAN: Partial<Record<ZombieMode, number>> = {
  chase: 0.12,
  aim: 0.42,
  charge: 0.25,
  recover: 0.15,
};

/** Longest and shortest time to spread one movement update over, in seconds. */
const GLIDE = { min: 0.05, max: 0.25 } as const;

interface Templates {
  readonly torso: Mesh;
  readonly leg: Mesh;
  readonly reach: Mesh;
}

interface ZombieView {
  readonly root: TransformNode;
  readonly torso: InstancedMesh;
  readonly reach: InstancedMesh;
  readonly legs: readonly InstancedMesh[];
  /** Offsets the animation so a horde does not walk in step. */
  readonly offset: number;
  /** The last position from the server and how long to take to get there. */
  goalX: number;
  goalZ: number;
  glide: number;
  sinceGoal: number;
  stride: number;
  lean: number;
  /** 0 standing, 1 on the ground. */
  fallen: number;
  /** Height of the body's origin above the floor. */
  lift: number;
}

/**
 * Draws zombies as instanced parts: a torso, arms or a head, and two or four legs. A full horde costs a few
 * draw calls per kind. What they do comes from the replicated mode; nothing is decided here.
 */
export class ZombieRenderer {
  private readonly templates: Readonly<Record<ZombieKind, Templates>>;
  private readonly views = new Map<string, ZombieView>();

  constructor(private readonly scene: Scene) {
    const material = createPaintedMaterial(scene, 'zombies', '#080a07');
    this.templates = buildTemplates(scene, material);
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
    const underground = isUnderground(eye);
    for (const { root } of this.views.values()) {
      if (isUnderground(root.position) !== underground) continue;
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
      const { root, torso, reach, legs, offset } = view;
      const { mode, kind } = zombie;
      const { stance, legsAt } = BODIES[kind];
      const { radius, hitRadius = radius } = ZOMBIES[kind];
      const { dx, dz } = glide(view, zombie, deltaSeconds);
      root.rotation.y = turnTowards(root.rotation.y, zombie.yaw, blend);
      const floor = floorHeight(root.position);
      root.position.y = floor + view.lift;

      const visible = isWithin(zombie, camera, options.visibility);
      root.setEnabled(visible);
      if (!visible) return;
      options.shadows.place(
        root.position.x,
        floor,
        root.position.z,
        hitRadius * (stance === 'lying' ? 2 : 1.5),
      );
      if (mode !== 'dead' && !isWithin(zombie, camera, options.animationDistance)) return;

      // Legs move with the distance really covered, so feet do not slide.
      const speed = Math.min(6, Math.hypot(dx, dz) / Math.max(deltaSeconds, 1e-3));
      view.stride += (Math.hypot(dx, dz) * 2.1) / (legsAt[0]?.y ?? 1);
      const swing = Math.min(1, speed / 1.2) * 0.6;
      legs.forEach((leg, index) => {
        // Diagonal pairs: the left front leg goes with the right hind leg.
        leg.rotation.x = Math.sin(view.stride) * (index % 3 === 0 ? swing : -swing);
      });

      const fourLegged = stance === 'fourLegged';
      const [scraping] = legs;
      if (fourLegged && mode === 'aim' && scraping) {
        scraping.rotation.x = Math.max(0, Math.sin(time * 9)) * 0.6;
      }
      const strike = mode === 'attack' ? Math.sin(time * 11 + offset) * 0.5 : 0;
      const pose = fourLegged ? HEAD[mode] : -ARMS[mode];
      const turn = pose + strike + Math.sin(time * 1.7 + offset) * 0.06;
      reach.rotation.x += (turn - reach.rotation.x) * smoothing(8, deltaSeconds);
      torso.rotation.z = Math.sin(view.stride * 0.5 + offset) * 0.07;
      // On four legs only the head turns: the body would come off its legs and neck.
      const looking = mode === 'search' || mode === 'idle' ? Math.sin(time + offset) * 0.35 : 0;
      if (fourLegged) reach.rotation.y = looking;
      else torso.rotation.y = looking;

      const dead = mode === 'dead';
      view.fallen = dead ? Math.min(1, view.fallen + deltaSeconds * 2.6) : 0;
      if (stance === 'lying') {
        view.lift = dead ? 0.12 : 0.3 + Math.abs(Math.sin(view.stride)) * 0.05;
      } else if (fourLegged) {
        // Onto its side.
        root.rotation.z = (Math.PI / 2) * view.fallen ** 2;
        view.lift = radius * 0.45 * view.fallen;
      } else {
        view.lean += ((LEAN[mode] ?? 0) - view.lean) * smoothing(8, deltaSeconds);
        root.rotation.x = -(Math.PI / 2) * view.fallen ** 2 + view.lean;
        view.lift = 0.2 * view.fallen;
      }
      root.position.y = floor + view.lift;
    });

    for (const [id, view] of this.views) {
      if (state.zombies.has(id)) continue;
      view.root.dispose();
      this.views.delete(id);
    }
  }

  private createView(id: string, kind: ZombieKind, offset: number): ZombieView {
    const template = this.templates[kind];
    const { stance, limbScale, torsoAt, reachAt, legsAt } = BODIES[kind];
    const lying = stance === 'lying';
    const root = new TransformNode(`zombie-${id}`, this.scene);
    if (lying) root.rotation.x = Math.PI / 2 - 0.12;
    // Lying bodies are laid flat, so their middle has to sit over the position on the ground.
    const middle = lying ? torsoAt : 0;
    const attach = (mesh: Mesh, x: number, y: number, z: number): InstancedMesh => {
      const part = mesh.createInstance(`${mesh.name}-${id}`);
      part.parent = root;
      part.position.set(x, y - middle, z);
      return part;
    };
    const limb = (mesh: Mesh, x: number, y: number, z: number): InstancedMesh => {
      const part = attach(mesh, x, y, z);
      part.scaling.set(limbScale.x, limbScale.y, limbScale.z);
      return part;
    };
    return {
      root,
      torso: attach(template.torso, 0, torsoAt, 0),
      reach: limb(template.reach, 0, reachAt.y, reachAt.z),
      legs: legsAt.map(({ x, y, z }) => limb(template.leg, x, y, z)),
      offset,
      goalX: 0,
      goalZ: 0,
      glide: GLIDE.min,
      sinceGoal: 0,
      stride: offset,
      lean: 0,
      fallen: 0,
      lift: lying ? 0.3 : 0,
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

/** One hidden mesh for every different shape, to make instances of. */
function buildTemplates(scene: Scene, material: Material): Readonly<Record<ZombieKind, Templates>> {
  const meshes = new Map<Body['torso'], Mesh>();
  const meshOf = (name: string, draw: Body['torso']): Mesh => {
    let mesh = meshes.get(draw);
    if (!mesh) {
      const sketch = new MeshSketch();
      draw(sketch);
      mesh = sketch.build(`zombie-${name}`, scene, material);
      mesh.isVisible = false;
      meshes.set(draw, mesh);
    }
    return mesh;
  };
  return Object.fromEntries(
    ZOMBIE_KINDS.map((kind) => {
      const { torso, reach, leg } = BODIES[kind];
      return [
        kind,
        {
          torso: meshOf(`${kind}-torso`, torso),
          reach: meshOf(`${kind}-reach`, reach),
          leg: meshOf(`${kind}-leg`, leg),
        },
      ];
    }),
  ) as Record<ZombieKind, Templates>;
}
