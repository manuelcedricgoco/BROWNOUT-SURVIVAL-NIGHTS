import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';

/** How long a tree takes to come down, lies there, and sinks away, in seconds. */
const FALL = 1.5;
const LIES = 5;
const SINKS = 1.5;
const DEPTH = 2.5;

interface Falling {
  readonly mesh: Mesh;
  readonly axis: Vector3;
  readonly ground: number;
  age: number;
}

/** Trees on their way down. The wood that players take lies there already. */
export class FallingTrees {
  private readonly falling = new Set<Falling>();

  /** `turn` is the direction it falls to, in 256ths of a full turn, as in the room state. */
  add(mesh: Mesh, turn: number): void {
    const angle = (turn / 256) * Math.PI * 2;
    mesh.unfreezeWorldMatrix();
    this.falling.add({
      ...{ mesh, axis: new Vector3(Math.cos(angle), 0, -Math.sin(angle)) },
      ...{ ground: mesh.position.y, age: 0 },
    });
  }

  update(deltaSeconds: number): void {
    for (const tree of this.falling) {
      tree.age += deltaSeconds;
      const { mesh, axis, ground, age } = tree;
      if (age > FALL + LIES + SINKS) {
        mesh.dispose();
        this.falling.delete(tree);
        continue;
      }
      // It begins slowly, as if it hung on by a few fibres.
      const down = Math.min(1, age / FALL) ** 2.6;
      mesh.rotationQuaternion = Quaternion.RotationAxis(axis, (down * Math.PI * 0.96) / 2);
      mesh.position.y = ground + 0.3 - (Math.max(0, age - FALL - LIES) / SINKS) * DEPTH;
    }
  }
}
