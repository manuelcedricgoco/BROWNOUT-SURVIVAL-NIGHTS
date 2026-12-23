import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { floorHeight } from '@brownout/shared';
import { createPaintedMaterial } from './materials';
import { MeshSketch } from './MeshSketch';

const LIFETIME = 0.65;
const GRAVITY = 9;

interface Particle {
  readonly mesh: InstancedMesh;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  age: number;
  /** Height at which it comes to rest. */
  floor: number;
}

/** Bits that fly off a zombie when it is hit, or spores. There are never more than the graphics level allows. */
export class Particles {
  private readonly template: Mesh;
  private readonly particles: Particle[] = [];
  private limit = 0;
  private next = 0;

  constructor(scene: Scene, name: string, look: { color: string; emissive: string }) {
    const material = createPaintedMaterial(scene, name, look.emissive);
    this.template = new MeshSketch().box(look.color, 0.06, 0.06, 0.06).build(name, scene, material);
    this.template.isVisible = false;
  }

  setLimit(limit: number): void {
    this.limit = limit;
    for (const { mesh } of this.particles.splice(limit)) mesh.dispose();
    this.next = 0;
  }

  burst(x: number, y: number, z: number, count: number, force = 1): void {
    for (let index = 0; index < Math.min(count, this.limit); index += 1) {
      // The oldest particle is reused once the limit is reached.
      const particle = this.particles[this.next] ?? this.create();
      this.next = (this.next + 1) % this.limit;
      const angle = Math.random() * Math.PI * 2;
      const speed = (0.6 + Math.random() * 1.8) * force;
      particle.velocityX = Math.cos(angle) * speed;
      particle.velocityY = 0.8 + Math.random() * 2.2;
      particle.velocityZ = Math.sin(angle) * speed;
      particle.age = 0;
      particle.floor = floorHeight({ x, z }) + 0.05;
      particle.mesh.position.set(x, y, z);
      particle.mesh.setEnabled(true);
    }
  }

  update(deltaSeconds: number): void {
    for (const particle of this.particles) {
      if (particle.age >= LIFETIME) continue;
      particle.age += deltaSeconds;
      const { mesh } = particle;
      if (particle.age >= LIFETIME) {
        mesh.setEnabled(false);
        continue;
      }
      particle.velocityY -= GRAVITY * deltaSeconds;
      mesh.position.x += particle.velocityX * deltaSeconds;
      mesh.position.y = Math.max(
        particle.floor,
        mesh.position.y + particle.velocityY * deltaSeconds,
      );
      mesh.position.z += particle.velocityZ * deltaSeconds;
      mesh.scaling.setAll(1 - particle.age / LIFETIME);
    }
  }

  private create(): Particle {
    const mesh = this.template.createInstance(`${this.template.name}-${this.particles.length}`);
    const particle = { mesh, velocityX: 0, velocityY: 0, velocityZ: 0, age: LIFETIME, floor: 0 };
    this.particles.push(particle);
    return particle;
  }
}
