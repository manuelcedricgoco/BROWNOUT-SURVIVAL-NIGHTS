import '@babylonjs/core/Meshes/instancedMesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  bodyOf,
  fromVehicle,
  toVehicle,
  VEHICLE_KINDS,
  VEHICLES,
  type Point,
  type Pose,
  type SurvivalState,
  type VehicleKind,
} from '@brownout/shared';
import { isWithin } from '../environment/interpolation';
import { createMaterial, createPaintedMaterial } from '../environment/materials';
import { MeshSketch } from '../environment/MeshSketch';
import { Particles } from '../environment/Particles';
import type { SoftShadows } from '../environment/SoftShadows';
import { reshape, wholeOf, type Kit } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { areHeadlightsOn } from './headlights';
import type { VehiclePoses } from './VehiclePoses';
import { VEHICLE_LOOKS } from './vehicleShapes';

/** Seconds between two puffs of a wreck. */
const PUFF = 0.3;

interface VehicleView {
  readonly root: TransformNode;
  readonly body: Mesh;
  wheels: readonly { readonly mesh: InstancedMesh; readonly radius: number }[];
  readonly lamps: readonly InstancedMesh[];
  last: Pose | null;
  untilPuff: number;
}

/** Draws the four vehicles: a mesh each, and wheels and lamps that all of them share. */
export class VehicleRenderer {
  private readonly paint: StandardMaterial;
  private readonly burnt: StandardMaterial;
  private readonly wheel: Mesh;
  private readonly lamp: Mesh;
  private readonly smoke: Particles;
  private readonly views: Readonly<Record<VehicleKind, VehicleView>>;

  constructor(
    private readonly scene: Scene,
    models?: ModelLibrary,
  ) {
    this.paint = createPaintedMaterial(scene, 'vehicles', '#0a0b0c');
    this.burnt = createMaterial(scene, 'wrecks', '#1f1b19');
    // One metre wide and high, to be scaled.
    this.wheel = new MeshSketch()
      .cylinder('#1a1a1b', { height: 1, bottom: 1, sides: 12 }, { rotateZ: Math.PI / 2 })
      .box('#9a9da0', 1.04, 0.5, 0.16)
      .box('#9a9da0', 1.04, 0.16, 0.5)
      .build('vehicle-wheel', scene, this.paint);
    this.wheel.isVisible = false;
    this.lamp = new MeshSketch()
      .box('#ffffff', 0.24, 0.13, 0.04)
      .build('vehicle-lamp', scene, createMaterial(scene, 'vehicle-lamp', '#fff1d0', '#ffe6b0'));
    this.lamp.isVisible = false;
    this.smoke = new Particles(scene, 'smoke', {
      color: '#3a3836',
      emissive: '#050505',
      size: 0.32,
      gravity: 0.5,
      lifetime: 1.7,
    });
    const views = VEHICLE_KINDS.map((kind) => [kind, this.createView(kind)] as const);
    this.views = Object.fromEntries(views) as Record<VehicleKind, VehicleView>;
    models?.cover(this.paint);
    void models?.kit('drivable').then((kit) => {
      if (kit && !scene.isDisposed) for (const kind of VEHICLE_KINDS) this.dress(kind, kit);
    });
  }

  setParticleLimit(limit: number): void {
    this.smoke.setLimit(limit);
  }

  update(options: {
    state: SurvivalState;
    poses: Pick<VehiclePoses, 'get'>;
    camera: Point;
    /** Further away than this nothing is visible. */
    visibility: number;
    deltaSeconds: number;
    shadows: SoftShadows;
  }): void {
    const { state, poses, camera, visibility, deltaSeconds, shadows } = options;
    for (const kind of VEHICLE_KINDS) {
      const view = this.views[kind];
      const pose = poses.get(kind);
      const near = pose !== null && isWithin(pose, camera, visibility + VEHICLES[kind].length);
      view.root.setEnabled(near);
      if (!near) {
        view.last = null;
        continue;
      }
      view.root.position.set(pose.x, 0, pose.z);
      view.root.rotation.y = pose.yaw;
      roll(view, pose);
      const lit = areHeadlightsOn(state, kind);
      for (const lamp of view.lamps) lamp.isVisible = lit;
      for (const { x, z, radius } of bodyOf(kind, pose)) shadows.place(x, 0, z, radius * 1.4);

      const wreck = state.vehicles.get(kind)?.health === 0;
      view.body.material = wreck ? this.burnt : this.paint;
      // Its colours would glow through the soot.
      view.body.useVertexColors = !wreck;
      view.untilPuff -= deltaSeconds;
      if (wreck && view.untilPuff <= 0) {
        view.untilPuff = PUFF;
        const { y, z } = VEHICLE_LOOKS[kind].engine;
        const at = fromVehicle(pose, { x: 0, z });
        this.smoke.burst(at.x, y, at.z, 1, 0.15);
      }
    }
    this.smoke.update(deltaSeconds);
  }

  private dress(kind: VehicleKind, kit: Kit): void {
    const view = this.views[kind];
    const body = wholeOf(kit.get(kind) ?? []);
    const wheel = wholeOf(kit.get(`${kind}Wheel`) ?? []);
    if (!body || !wheel) return;
    reshape(view.body, body);
    const source = new Mesh(`vehicle-wheel-${kind}`, this.scene);
    source.material = this.paint;
    source.isVisible = false;
    reshape(source, wheel);
    view.wheels = view.wheels.map(({ mesh: simple, radius }) => {
      const mesh = source.createInstance(simple.name);
      mesh.parent = view.root;
      mesh.position.copyFrom(simple.position);
      simple.dispose();
      return { mesh, radius };
    });
  }

  private createView(kind: VehicleKind): VehicleView {
    const { draw, wheels, lamps } = VEHICLE_LOOKS[kind];
    const root = new TransformNode(`vehicle-${kind}`, this.scene);
    root.setEnabled(false);
    const sketch = new MeshSketch();
    draw(sketch);
    const body = sketch.build(`vehicle-body-${kind}`, this.scene, this.paint);
    body.parent = root;
    return {
      root,
      body,
      wheels: wheels.map(({ x, z, diameter, width }, index) => {
        const mesh = this.wheel.createInstance(`vehicle-wheel-${kind}-${index}`);
        mesh.parent = root;
        mesh.position.set(x, diameter / 2, z);
        mesh.scaling.set(width, diameter, diameter);
        return { mesh, radius: diameter / 2 };
      }),
      lamps: lamps.map(({ x, y, z }, index) => {
        const mesh = this.lamp.createInstance(`vehicle-lamp-${kind}-${index}`);
        mesh.parent = root;
        mesh.position.set(x, y, z);
        return mesh;
      }),
      last: null,
      untilPuff: 0,
    };
  }
}

/** Turns the wheels by the way the vehicle went since the last frame. */
function roll(view: VehicleView, pose: Pose): void {
  const ahead = view.last ? toVehicle(view.last, pose).z : 0;
  view.last = pose;
  if (ahead === 0) return;
  for (const { mesh, radius } of view.wheels) {
    mesh.rotation.x = (mesh.rotation.x + ahead / radius) % (Math.PI * 2);
  }
}
