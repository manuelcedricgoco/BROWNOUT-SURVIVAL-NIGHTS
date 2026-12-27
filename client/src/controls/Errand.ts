import type { Target } from '@brownout/shared';
import type { Controls } from './Controls';

/** How long a tap holds the interact button, in seconds. Longer would board a door up. */
const MOMENT = 0.15;
/** The button is let go for so long before the next tap, so the server sees two. */
const PAUSE = 0.1;
/** The server has this long to begin with what it was asked. */
const PATIENCE = 1.5;

export interface Progress {
  /** What can be done with the target now, as one word that changes along with it. */
  readonly doing: string | null;
  /** Of the work, 0 to 1. */
  readonly done: number;
}

interface Task {
  readonly target: Target;
  /** A moment is not enough. */
  readonly takesTime: boolean;
}

/**
 * Holds the interact button for whoever only tapped: a moment for a door, and until it is done for
 * what takes a while. Then it lets go, so one tap never does the same thing twice.
 */
export class Errand {
  private task: Task | null = null;
  private next: Task | null = null;
  private elapsed = PAUSE;
  private doing: string | null = null;
  private most = 0;

  constructor(private readonly controls: Controls) {}

  /** What the player tapped on and is not finished yet. */
  get target(): Target | undefined {
    return this.task?.target;
  }

  /** `takesTime` is for work that needs the button held down. Tapping again does not begin it anew. */
  start(target: Target, takesTime: boolean): void {
    const { task } = this;
    if (task?.takesTime && isSame(task.target, target)) return;
    this.next = { target, takesTime };
    if (task) this.letGo();
  }

  stop(): void {
    this.next = null;
    if (this.task) this.letGo();
  }

  /** Every frame, after what the player held was sent. */
  update(seconds: number, { doing, done }: Progress): void {
    this.elapsed += seconds;
    const { task } = this;
    if (!task) {
      if (this.next && this.elapsed >= PAUSE) this.begin(this.next);
      return;
    }
    // Something else let go of every button, such as a panel that opened.
    if (!this.controls.target) this.letGo();
    if (this.elapsed < MOMENT) return;
    this.doing ??= doing;
    const isDone = doing !== this.doing || done < this.most;
    const isRefused = this.most === 0 && this.elapsed > PATIENCE;
    this.most = Math.max(this.most, done);
    if (!task.takesTime || isDone || isRefused) this.letGo();
  }

  private begin(task: Task): void {
    this.task = task;
    this.next = null;
    this.controls.target = task.target;
    this.elapsed = 0;
    this.doing = null;
    this.most = 0;
  }

  private letGo(): void {
    this.task = null;
    this.controls.target = null;
    this.elapsed = 0;
  }
}

const isSame = (a: Target, b: Target): boolean => a.kind === b.kind && a.id === b.id;
