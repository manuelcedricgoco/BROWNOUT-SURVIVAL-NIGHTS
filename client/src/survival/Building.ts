import {
  BITE_HEIGHT,
  BUILD_NEEDS,
  buildName,
  countOf,
  heightAbove,
  isHouse,
  ITEMS,
  missingForBuild,
  partAhead,
  PARTS,
  spotAhead,
  usesStash,
  whyNot,
  type BuildId,
  type BuildProblem,
  type ItemKind,
  type PlacedPart,
  type PlayerState,
  type Point,
  type SurvivalState,
  type Turn,
} from '@brownout/shared';

/** What can be chosen from the list. */
export type Task = BuildId | 'takeDown';

/** How often it looks again whether something is in the way while nobody moves, in milliseconds. */
const LOOK_AGAIN_MS = 200;

const PROBLEMS: Readonly<Record<BuildProblem, string>> = {
  tooMany: 'The team cannot build any more. Take something down first.',
  taken: 'Something is built here already.',
  uneven: 'The ground is not level here.',
  water: 'Nothing can be built in water.',
  building: 'Too close to a building.',
  door: 'This would block a doorway.',
  base: 'Too close to the generator or the stash.',
  blocked: 'Something is in the way.',
  parking: 'A vehicle belongs here.',
  someone: 'Someone or something is in the way.',
  noWalls: 'A roof needs walls on two sides.',
};

export interface BuildView {
  readonly parts: readonly PlacedPart[];
  readonly isPossible: boolean;
  readonly canTurn: boolean;
  /** What is missing, for its picture. */
  readonly item?: ItemKind;
  /** What happens with the button held, or why nothing would. */
  readonly text: string;
}

/** What the player is building, as the server knows it, and where it would go. */
export class Building {
  task: Task | null = null;
  turn: Turn = 0;
  private worked = false;
  private seen: { key: string; at: number; problem: BuildProblem | null } | null = null;

  choose(task: Task | null): void {
    this.task = task;
    this.turn = 0;
    this.seen = null;
  }

  /** A quarter further, clockwise. */
  turnOn(): void {
    this.turn = ((this.turn + 1) % 4) as Turn;
  }

  /** Whether a whole house has just been finished. Nobody wants the same again in that place, but walls go on. */
  isFinished(state: SurvivalState, view: BuildView, working: boolean): boolean {
    const { task, worked } = this;
    this.worked = working;
    if (!worked || task === null || task === 'takeDown' || !isHouse(task)) return false;
    return view.parts.every(({ id, part }) => state.built.get(id) === part);
  }

  /** What to tell the server. */
  get message(): { what: Task | null; turn: Turn } {
    return { what: this.task, turn: this.turn };
  }

  view(
    state: SurvivalState,
    player: PlayerState,
    at: Point & { readonly y: number; readonly yaw: number },
    now: number,
  ): BuildView | null {
    const { task } = this;
    if (task === null) return null;
    const isUp = heightAbove(at) > BITE_HEIGHT;
    if (task === 'takeDown') {
      const found = partAhead(state, at);
      const canTurn = false;
      if (!found)
        return { parts: [], isPossible: false, canTurn, text: 'Look at something you built.' };
      const text = isUp
        ? 'Get down first.'
        : `Take down the ${PARTS[found.part].name.toLowerCase()}`;
      return { parts: [found], isPossible: !isUp, canTurn, text };
    }
    const parts = spotAhead(at, task, this.turn);
    const problem = this.problemWith(state, parts, now);
    const missing = missingForBuild(task, state, player);
    const refusal = isUp
      ? 'Get down first.'
      : problem !== null
        ? PROBLEMS[problem]
        : missing.length > 0
          ? `Needs ${listOf(missing)}`
          : null;
    const text = refusal ?? `Build the ${buildName(task).toLowerCase()}`;
    const lacks = !isUp && problem === null ? missing[0] : undefined;
    return {
      parts,
      isPossible: refusal === null,
      canTurn: true,
      text,
      ...(lacks && { item: lacks.kind }),
    };
  }

  /** Looking at everything around takes a while, so it does so only when something may have changed. */
  private problemWith(
    state: SurvivalState,
    parts: readonly PlacedPart[],
    now: number,
  ): BuildProblem | null {
    const key = `${parts[0]?.id ?? ''} ${this.turn} ${state.builtVersion}`;
    if (this.seen?.key !== key || now - this.seen.at > LOOK_AGAIN_MS) {
      this.seen = { key, at: now, problem: whyNot(state, parts) };
    }
    return this.seen.problem;
  }
}

function listOf(needs: readonly { readonly kind: ItemKind; readonly quantity: number }[]): string {
  return needs
    .map(({ kind, quantity }) => `${quantity} ${ITEMS[kind].name.toLowerCase()}`)
    .join(' and ');
}

export interface BuildRow {
  readonly title: string;
  readonly needs: readonly {
    readonly kind: ItemKind;
    /** How many there are, and how many it takes. */
    readonly count: string;
    readonly text: string;
    readonly enough: boolean;
  }[];
  readonly hasAll: boolean;
}

export function describeBuild(id: BuildId, state: SurvivalState, player: PlayerState): BuildRow {
  const shared = usesStash(state.town, player);
  const needs = BUILD_NEEDS[id].map(({ kind, quantity }) => {
    const carried = countOf(player, kind) + (shared ? (state.stash.get(kind) ?? 0) : 0);
    const count = `${carried}/${quantity}`;
    return { kind, count, text: `${ITEMS[kind].name} ${count}`, enough: carried >= quantity };
  });
  return { title: buildName(id), needs, hasAll: needs.every(({ enough }) => enough) };
}
