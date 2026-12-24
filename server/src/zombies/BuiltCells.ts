import {
  constructions,
  frameOfBuilt,
  openingOfBuilt,
  type Built,
  type PartId,
  type Structure,
} from '@brownout/shared';

/** What players built, as the paths of the dead see it: what each cell takes to get through. */
export interface BuiltCell {
  /** Parts to break, or doors to open. */
  readonly ids: string[];
  /** Parts whose frame is there, which nobody gets through. */
  readonly frames: string[];
}

/** The part of the grid that is needed here, so this does not have to know the rest. */
export interface Grid {
  readonly cells: number;
  readonly clearance: number;
  /** Calls back for every cell whose middle is so close to a box. */
  readonly eachNear: (box: Structure, clearance: number, found: (cell: number) => void) => void;
}

/** One for each match. Worked out again whenever something is built or gone. */
export class BuiltCells {
  private version = -1;
  private known = new Map<number, BuiltCell>();
  /** Whether a cell is known at all. Asked tens of thousands of times for each search. */
  private covered: Uint8Array | null = null;

  constructor(
    private readonly state: Built,
    private readonly grid: Grid,
  ) {}

  /** Null while nothing is built. */
  now(): { readonly covered: Uint8Array; readonly at: ReadonlyMap<number, BuiltCell> } | null {
    const { built, builtVersion } = this.state;
    if (built.size === 0 && this.known.size === 0) return null;
    if (this.version !== builtVersion || !this.covered) this.renew();
    return this.covered ? { covered: this.covered, at: this.known } : null;
  }

  /** The cells that a part covers. */
  cellsOf(id: string): number[] {
    this.now();
    const cells: number[] = [];
    for (const [cell, { ids, frames }] of this.known) {
      if (ids.includes(id) || frames.includes(id)) cells.push(cell);
    }
    return cells;
  }

  private renew(): void {
    const covered = this.covered ?? new Uint8Array(this.grid.cells);
    for (const cell of this.known.keys()) covered[cell] = 0;
    this.covered = covered;
    this.known = new Map();
    this.version = this.state.builtVersion;
    const cellAt = (cell: number): BuiltCell => {
      const known = this.known.get(cell) ?? { ids: [], frames: [] };
      this.known.set(cell, known);
      covered[cell] = 1;
      return known;
    };
    const { clearance } = this.grid;
    // So that the index of the surroundings is there before anyone walks.
    constructions(this.state);
    this.state.built.forEach((value, id) => {
      const part = value as PartId;
      const passage = openingOfBuilt(id, part)?.passage;
      if (passage) this.grid.eachNear(passage, clearance, (cell) => cellAt(cell).ids.push(id));
      for (const box of frameOfBuilt(id, part)) {
        // What is over a door and below a window stops none of them.
        if (box.kind === 'sill' || (box.base ?? 0) > 0) continue;
        this.grid.eachNear(box, clearance, (cell) => {
          const { frames } = cellAt(cell);
          if (!frames.includes(id)) frames.push(id);
        });
      }
    });
  }
}
