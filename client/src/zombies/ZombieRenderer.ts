import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  floorHeight,
  isUnderground,
  ZOMBIES,
  type Point,
  type SurvivalState,
  type ZombieKind,
} from '@brownout/shared';
import { isWithin, smoothing, turnTowards } from '../environment/interpolation';
import { createPaintedMaterial } from '../environment/materials';
import type { SoftShadows } from '../environment/SoftShadows';
import type { ModelLibrary } from '../models/ModelLibrary';
import type { InfectedBody } from './body';
import { InfectedCrowd, MODELLED } from './InfectedCrowd';
import { buildTemplates, SimpleBody, type Templates } from './SimpleBody';
import { BODIES } from './zombieShapes';

/** Longest and shortest time to spread one movement update over, in seconds. */
const GLIDE = { min: 0.05, max: 0.25 } as const;

interface ZombieView {
  readonly root: TransformNode;
  readonly kind: ZombieKind;
  body: InfectedBody;
  /** Offsets the animation so a horde does not walk in step. */
  readonly offset: number;
  /** The last position from the server and how long to take to get there. */
  goalX: number;
  goalZ: number;
  glide: number;
  sinceGoal: number;
  /** Height of the body's origin above the floor. */
  lift: number;
}

/**
 * Draws zombies where the server says they are, as models or as simple shapes. A full horde costs a few
 * draw calls per kind. What they do comes from the replicated mode; nothing is decided here.
 */
export class ZombieRenderer {
  private readonly templates: Readonly<Record<ZombieKind, Templates>>;
  private readonly views = new Map<string, ZombieView>();

  private readonly crowds = new Map<ZombieKind, InfectedCrowd>();

  constructor(
    private readonly scene: Scene,
    models?: ModelLibrary,
  ) {
    const material = createPaintedMaterial(scene, 'zombies', '#080a07');
    this.templates = buildTemplates(scene, material);
    for (const kind of models ? MODELLED : []) {
      void models?.load(kind).then((model) => {
        if (!model) return;
        this.crowds.set(kind, new InfectedCrowd(scene, kind, model));
        // Those already here change their looks where they stand.
        for (const view of this.views.values()) {
          if (view.kind !== kind) continue;
          view.body.dispose();
          view.body = this.createBody(kind, view.root, view.offset);
        }
      });
    }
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
    /** Models closer than this have all their detail. */
    detailDistance?: number;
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
      const { root, body } = view;
      const { mode, kind } = zombie;
      const { stance } = BODIES[kind];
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

      const moved = Math.hypot(dx, dz);
      view.lift = body.animate({
        mode,
        moved,
        speed: Math.min(6, moved / Math.max(deltaSeconds, 1e-3)),
        time,
        deltaSeconds,
        distance: Math.hypot(root.position.x - camera.x, root.position.z - camera.z),
      });
      root.position.y = floor + view.lift;
    });

    for (const [id, view] of this.views) {
      if (state.zombies.has(id)) continue;
      view.body.dispose();
      view.root.dispose();
      this.views.delete(id);
    }
    for (const crowd of this.crowds.values()) crowd.update(options.detailDistance);
  }

  private createView(id: string, kind: ZombieKind, offset: number): ZombieView {
    const root = new TransformNode(`zombie-${id}`, this.scene);
    return {
      root,
      kind,
      body: this.createBody(kind, root, offset),
      offset,
      goalX: 0,
      goalZ: 0,
      glide: GLIDE.min,
      sinceGoal: 0,
      lift: BODIES[kind].stance === 'lying' ? 0.3 : 0,
    };
  }

  private createBody(kind: ZombieKind, root: TransformNode, offset: number): InfectedBody {
    return (
      this.crowds.get(kind)?.join(root, offset) ??
      new SimpleBody(this.templates[kind], kind, root, offset)
    );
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
