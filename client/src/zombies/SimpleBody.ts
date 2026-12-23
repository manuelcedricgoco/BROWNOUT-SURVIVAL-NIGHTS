import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { ZOMBIE_KINDS, ZOMBIES, type ZombieKind, type ZombieMode } from '@brownout/shared';
import { smoothing } from '../environment/interpolation';
import { MeshSketch } from '../environment/MeshSketch';
import type { InfectedBody, Motion } from './body';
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

export interface Templates {
  readonly torso: Mesh;
  readonly leg: Mesh;
  readonly reach: Mesh;
}

/** A torso, arms or a head, and two or four legs, all of them instances. For every kind without a model. */
export class SimpleBody implements InfectedBody {
  private readonly torso: InstancedMesh;
  private readonly reach: InstancedMesh;
  private readonly legs: readonly InstancedMesh[];
  private stride: number;
  private lean = 0;
  /** 0 standing, 1 on the ground. */
  private fallen = 0;

  constructor(
    template: Templates,
    private readonly kind: ZombieKind,
    private readonly root: TransformNode,
    /** Shifts the movement so a horde does not walk in step. */
    private readonly offset: number,
  ) {
    const { stance, limbScale, torsoAt, reachAt, legsAt } = BODIES[kind];
    const lying = stance === 'lying';
    if (lying) root.rotation.x = Math.PI / 2 - 0.12;
    // Lying bodies are laid flat, so their middle has to sit over the position on the ground.
    const middle = lying ? torsoAt : 0;
    const attach = (mesh: Mesh, x: number, y: number, z: number): InstancedMesh => {
      const part = mesh.createInstance(mesh.name);
      part.parent = root;
      part.position.set(x, y - middle, z);
      return part;
    };
    const limb = (mesh: Mesh, x: number, y: number, z: number): InstancedMesh => {
      const part = attach(mesh, x, y, z);
      part.scaling.set(limbScale.x, limbScale.y, limbScale.z);
      return part;
    };
    this.torso = attach(template.torso, 0, torsoAt, 0);
    this.reach = limb(template.reach, 0, reachAt.y, reachAt.z);
    this.legs = legsAt.map(({ x, y, z }) => limb(template.leg, x, y, z));
    this.stride = offset;
  }

  animate({ mode, moved, speed, time, deltaSeconds }: Motion): number {
    const { root, torso, reach, legs, offset } = this;
    const { stance, legsAt } = BODIES[this.kind];
    // Legs move with the distance really covered, so feet do not slide.
    this.stride += (moved * 2.1) / (legsAt[0]?.y ?? 1);
    const swing = Math.min(1, speed / 1.2) * 0.6;
    legs.forEach((leg, index) => {
      // Diagonal pairs: the left front leg goes with the right hind leg.
      leg.rotation.x = Math.sin(this.stride) * (index % 3 === 0 ? swing : -swing);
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
    torso.rotation.z = Math.sin(this.stride * 0.5 + offset) * 0.07;
    // On four legs only the head turns: the body would come off its legs and neck.
    const looking = mode === 'search' || mode === 'idle' ? Math.sin(time + offset) * 0.35 : 0;
    if (fourLegged) reach.rotation.y = looking;
    else torso.rotation.y = looking;

    const dead = mode === 'dead';
    this.fallen = dead ? Math.min(1, this.fallen + deltaSeconds * 2.6) : 0;
    if (stance === 'lying') return dead ? 0.12 : 0.3 + Math.abs(Math.sin(this.stride)) * 0.05;
    if (fourLegged) {
      // Onto its side.
      root.rotation.z = (Math.PI / 2) * this.fallen ** 2;
      return ZOMBIES[this.kind].radius * 0.45 * this.fallen;
    }
    this.lean += ((LEAN[mode] ?? 0) - this.lean) * smoothing(8, deltaSeconds);
    root.rotation.x = -(Math.PI / 2) * this.fallen ** 2 + this.lean;
    return 0.2 * this.fallen;
  }

  dispose(): void {
    for (const part of [this.torso, this.reach, ...this.legs]) part.dispose();
    this.root.rotation.x = 0;
    this.root.rotation.z = 0;
  }
}

/** One hidden mesh for every different shape, to make instances of. */
export function buildTemplates(
  scene: Scene,
  material: Material,
): Readonly<Record<ZombieKind, Templates>> {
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
