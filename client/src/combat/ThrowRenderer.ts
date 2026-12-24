import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  distanceSquared,
  floorHeight,
  stepFlight,
  throwFrom,
  thrownSound,
  type Flight,
  type ItemKind,
  type Point,
  type Surroundings,
  type Vec3,
} from '@brownout/shared';
import { Particles } from '../environment/Particles';

/** Until then it would only cover the view of whoever threw it. */
const HIDDEN_SECONDS = 0.06;
const TURNS_PER_SECOND = 2;
/** What the server says ended this close to something in the air is that. */
const SAME = 4;
const SHARDS = 12;

interface Thrown {
  readonly kind: ItemKind;
  readonly mesh: InstancedMesh;
  flight: Flight;
  age: number;
}

/** Everything in the air. It looks as it does on the ground. */
export class ThrowRenderer {
  private flying: Thrown[] = [];
  private readonly shards: Particles;
  private created = 0;

  constructor(
    scene: Scene,
    private readonly templates: Readonly<Record<ItemKind, Mesh>>,
  ) {
    this.shards = new Particles(scene, 'shards', { color: '#9fc4b4', emissive: '#22302a' });
  }

  setLimit(particles: number): void {
    this.shards.setLimit(particles);
  }

  /** Follows something from the hand of whoever stands there. */
  throw(kind: ItemKind, feet: Vec3, yaw: number, pitch: number): void {
    const mesh = this.templates[kind].createInstance(`thrown-${this.created++}`);
    mesh.rotation.set(0, yaw, 0);
    mesh.setEnabled(false);
    this.flying.push({ kind, mesh, flight: throwFrom(feet, yaw, pitch), age: 0 });
  }

  /** The server decides where something ends. On its own way here it may not have met the zombie it hit. */
  land(kind: ItemKind, at: Point): void {
    let nearest: Thrown | null = null;
    let nearestDistance = SAME ** 2;
    for (const thrown of this.flying) {
      if (thrown.kind !== kind) continue;
      const distance = distanceSquared(thrown.flight, at);
      if (distance > nearestDistance) continue;
      nearest = thrown;
      nearestDistance = distance;
    }
    if (nearest) this.remove(nearest);
  }

  /** Pieces of something that broke at this height. */
  shatter(kind: ItemKind, { x, y, z }: Vec3): void {
    if (thrownSound(kind) !== 'glass') return;
    this.shards.burst(x, Math.max(y, floorHeight({ x, z }) + 0.1), z, SHARDS);
  }

  update(around: Surroundings, deltaSeconds: number): void {
    this.shards.update(deltaSeconds);
    if (deltaSeconds <= 0) return;
    for (const thrown of [...this.flying]) {
      const { flight, hit } = stepFlight(thrown.flight, deltaSeconds, around);
      if (hit) {
        this.remove(thrown);
        continue;
      }
      thrown.flight = flight;
      thrown.age += deltaSeconds;
      thrown.mesh.setEnabled(thrown.age > HIDDEN_SECONDS);
      thrown.mesh.position.set(flight.x, flight.y, flight.z);
      thrown.mesh.rotation.x = thrown.age * TURNS_PER_SECOND * Math.PI * 2;
    }
  }

  private remove(thrown: Thrown): void {
    thrown.mesh.dispose();
    this.flying = this.flying.filter((other) => other !== thrown);
  }
}
