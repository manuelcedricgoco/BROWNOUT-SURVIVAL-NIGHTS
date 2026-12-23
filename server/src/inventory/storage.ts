import type { ItemKind } from '@brownout/shared';

/** The replicated contents of the stash or of a trunk. */
export interface Stored {
  get(kind: string): number | undefined;
  set(kind: string, quantity: number): unknown;
  delete(kind: string): unknown;
}

export function put(stored: Stored, kind: ItemKind, quantity: number): void {
  if (quantity > 0) stored.set(kind, (stored.get(kind) ?? 0) + quantity);
}

/** Returns how much was really there. */
export function takeOut(stored: Stored, kind: ItemKind, quantity: number): number {
  const before = stored.get(kind) ?? 0;
  const taken = Math.min(before, quantity);
  if (taken === before) stored.delete(kind);
  else stored.set(kind, before - taken);
  return taken;
}
