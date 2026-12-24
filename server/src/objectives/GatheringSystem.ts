import {
  CHOP,
  distanceToStructure,
  rayBox,
  SALVAGE,
  SALVAGED,
  ServerMessage,
  TREE,
  type Structure,
  type Vec3,
  type WeaponId,
} from '@brownout/shared';
import { addItem } from '../inventory/bag.js';
import type { InventorySystem } from '../inventory/InventorySystem.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';

/** How far from the trunk the wood lies, in metres. */
const BESIDE = 0.8;

/** Wood from trees and metal from heaps and wrecks. What is gone stays gone, except for the heaps. */
export class GatheringSystem {
  /** What is left of the trees that were struck, by ID. */
  private readonly struck = new Map<string, number>();

  constructor(
    private readonly world: World,
    private readonly inventory: InventorySystem,
  ) {}

  /** There is something new in every heap. */
  beginDay(): void {
    const { stripped } = this.world.state;
    for (const id of [...stripped.keys()]) {
      if (SALVAGE.get(id)?.kind === 'heap') stripped.delete(id);
    }
  }

  /** A stroke that met nobody. Returns whether it met a tree no further away than `reach`. */
  chop(
    session: PlayerSession,
    { origin, direction, reach }: { origin: Vec3; direction: Vec3; reach: number },
    weapon: WeaponId,
  ): boolean {
    const damage = CHOP[weapon];
    const tree = damage === undefined ? null : this.treeAhead(origin, direction, reach);
    if (!tree?.tree || damage === undefined) return false;
    this.world.makeNoise(tree, TREE.stroke, session);
    const left = (this.struck.get(tree.tree) ?? TREE.health) - damage;
    this.struck.set(tree.tree, left);
    if (left <= 0) this.fell(session, tree, tree.tree);
    return true;
  }

  private treeAhead(origin: Vec3, direction: Vec3, reach: number): Structure | null {
    let best: Structure | null = null;
    let nearest = reach;
    for (const box of this.world.surroundings.at(origin.x, origin.z)) {
      if (box.tree === undefined || distanceToStructure(origin, box) > reach) continue;
      const padded = {
        ...box,
        width: box.width + 2 * TREE.padding,
        depth: box.depth + 2 * TREE.padding,
      };
      const hit = rayBox(origin, direction, padded);
      if (hit === null || hit > nearest) continue;
      nearest = hit;
      best = box;
    }
    return best;
  }

  /** It tips over, away from whoever struck last. */
  private fell(session: PlayerSession, tree: Structure, id: string): void {
    const { state } = session;
    const [dx, dz] = [tree.x - state.x, tree.z - state.z];
    const turns = Math.atan2(dx, dz) / (2 * Math.PI);
    this.struck.delete(id);
    this.world.state.felled.set(id, Math.round(turns * 256) & 255);
    this.world.makeNoise(tree, TREE.fall, session);
    const distance = Math.hypot(dx, dz) || 1;
    const at = { x: tree.x - (dx / distance) * BESIDE, z: tree.z - (dz / distance) * BESIDE };
    this.inventory.putDown(at, 'wood', TREE.wood);
  }

  /** What does not fit into the bag lies on the ground. */
  salvage(session: PlayerSession, id: string): void {
    const { stripped } = this.world.state;
    if (!SALVAGE.has(id) || stripped.has(id)) return;
    stripped.set(id, true);
    const { least, most } = SALVAGED;
    const found = least + Math.floor(this.world.random() * (most - least + 1));
    const taken = addItem(session.state, 'scrap', found);
    if (taken < found) this.inventory.putDown(session.state, 'scrap', found - taken);
    if (taken === 0) return;
    this.world.emit({
      type: ServerMessage.ItemPickedUp,
      payload: { kind: 'scrap', quantity: taken },
      to: session.sessionId,
    });
  }
}
