const KEY = 'brownout.climbHints';
/** Nobody has to be told more often. */
const TIMES = 3;

/** Says how to climb, the first few times that someone walks against something they could climb. */
export class ClimbHint {
  private left: number;
  private wasThere = false;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = stored()) {
    let told = 0;
    try {
      told = Number(storage?.getItem(KEY) ?? 0) || 0;
    } catch {
      // Without storage everyone is told again in every match.
    }
    this.left = TIMES - told;
  }

  /** Whether to tell now. `against` is whether they walk against it. */
  update(against: boolean): boolean {
    const now = against && !this.wasThere;
    this.wasThere = against;
    if (!now || this.left <= 0) return false;
    this.left -= 1;
    try {
      this.storage?.setItem(KEY, String(TIMES - this.left));
    } catch {
      // Private browsing can refuse storage.
    }
    return true;
  }
}

function stored(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
