import { MAX_PITCH, type Target } from '@brownout/shared';

export type ControlAction =
  | { type: 'reload' }
  | { type: 'flashlight' }
  | { type: 'useSlot'; slot: number }
  /** Uses the best medicine in the bag. */
  | { type: 'heal' }
  | { type: 'loadBatteries' }
  | { type: 'nextWeapon' }
  /** Takes something in hand to throw it, or puts it away. */
  | { type: 'throw' }
  | { type: 'shout' }
  /** Pressing the interact button, as opposed to holding it. */
  | { type: 'interact' }
  /** A short touch on the picture, from -1 to 1 to the right and up. */
  | { type: 'tap'; x: number; y: number }
  | { type: 'inventory' }
  | { type: 'map' }
  /** Opens the list of what can be built, or stops building. */
  | { type: 'build' }
  | { type: 'stopBuilding' }
  | { type: 'menu' };

/** What the player is asking for right now, whichever device they use. */
export class Controls {
  moveX = 0;
  moveZ = 0;
  yaw = 0;
  pitch = 0;
  sprint = false;
  interact = false;
  /** What the interact button is held for after a tap, without a finger on it; see Errand. */
  target: Target | null = null;
  /** Multiplies how far the view turns; a player setting. */
  sensitivity = 1;
  private jumpHeld = false;
  private jumpPressed = false;
  private attackHeld = false;
  private attackPressed = false;

  constructor(private readonly onAction: (action: ControlAction) => void) {}

  setJump(held: boolean): void {
    this.jumpHeld = held;
    if (held) this.jumpPressed = true;
  }

  /** Whether to jump on this tick. A tap shorter than a tick still counts once. */
  takeJump(): boolean {
    const jump = this.jumpHeld || this.jumpPressed;
    this.jumpPressed = false;
    return jump;
  }

  setAttack(held: boolean): void {
    if (held && !this.attackHeld) this.attackPressed = true;
    this.attackHeld = held;
  }

  /** The attack button this frame. A click shorter than a frame still counts once. */
  takeAttack(): { active: boolean; pressed: boolean } {
    const pressed = this.attackPressed;
    this.attackPressed = false;
    return { active: this.attackHeld || pressed, pressed };
  }

  /** Faces a direction, for example the one the server remembers after a page reload. */
  face(yaw: number, pitch: number): void {
    this.yaw = 0;
    this.pitch = 0;
    this.turn(yaw, pitch);
  }

  look(deltaYaw: number, deltaPitch: number): void {
    this.turn(deltaYaw * this.sensitivity, deltaPitch * this.sensitivity);
  }

  /** Turns along with the vehicle someone sits in, whatever the sensitivity. */
  turnWith(deltaYaw: number): void {
    this.turn(deltaYaw, 0);
  }

  private turn(deltaYaw: number, deltaPitch: number): void {
    // Wrapped to stay inside the range the server accepts.
    const full = Math.PI * 2;
    this.yaw = (((this.yaw + deltaYaw) % full) + full) % full;
    this.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.pitch + deltaPitch));
  }

  act(action: ControlAction): void {
    this.onAction(action);
  }

  /** Lets go of everything, for example when the window loses focus. */
  release(): void {
    this.moveX = 0;
    this.moveZ = 0;
    this.sprint = false;
    this.interact = false;
    this.target = null;
    this.attackHeld = false;
    this.attackPressed = false;
    this.jumpHeld = false;
    this.jumpPressed = false;
  }
}

/**
 * Whether a finger is the main way to point. Laptops with a touchscreen say no, but still get the
 * touch controls as soon as someone touches the screen; see GameSession.
 */
export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}
