import type { ControlAction, Controls } from './Controls';

const MOUSE_SENSITIVITY = 0.0022;

const ACTIONS: Readonly<Record<string, ControlAction>> = {
  KeyR: { type: 'reload' },
  KeyF: { type: 'flashlight' },
  KeyH: { type: 'heal' },
  KeyL: { type: 'loadBatteries' },
  KeyB: { type: 'build' },
  KeyQ: { type: 'nextWeapon' },
  KeyT: { type: 'throw' },
  KeyC: { type: 'shout' },
  KeyE: { type: 'interact' },
  Tab: { type: 'inventory' },
  KeyI: { type: 'inventory' },
  KeyG: { type: 'map' },
  Digit1: { type: 'useSlot', slot: 0 },
  Digit2: { type: 'useSlot', slot: 1 },
  Digit3: { type: 'useSlot', slot: 2 },
  Digit4: { type: 'useSlot', slot: 3 },
  Digit5: { type: 'useSlot', slot: 4 },
  Digit6: { type: 'useSlot', slot: 5 },
};

/** Keys that close the bag, the crafting table, the list to build from, the keypad and the map, which work with a free mouse. */
const CLOSE_PANEL = ['Tab', 'KeyI', 'KeyG', 'KeyB', 'KeyE', 'Escape'];

/** Keyboard and mouse. The mouse is captured while playing; Esc releases it. */
export class DesktopControls {
  private readonly held = new Set<string>();
  /** Set while a panel is open, so a free mouse does not mean the player paused. */
  private panelOpen = false;
  private readonly listeners = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly controls: Controls,
  ) {
    const { signal } = this.listeners;
    canvas.addEventListener('click', () => this.capture(), { signal });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    document.addEventListener('pointerlockchange', () => this.onCaptureChange(), { signal });
    document.addEventListener('mousemove', (event) => this.onMouseMove(event), { signal });
    document.addEventListener('mousedown', (event) => this.onMouseButton(event, true), { signal });
    document.addEventListener('mouseup', (event) => this.onMouseButton(event, false), { signal });
    document.addEventListener('keydown', (event) => this.onKey(event, true), { signal });
    document.addEventListener('keyup', (event) => this.onKey(event, false), { signal });
    window.addEventListener('blur', () => this.release(), { signal });
  }

  /** Frees the mouse for a panel without opening the pause menu. */
  openPanel(): void {
    this.panelOpen = true;
    this.release();
    if (this.captured) document.exitPointerLock();
  }

  capture(): void {
    this.panelOpen = false;
    // Browsers refuse a capture right after Esc; the player can simply click again.
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => undefined);
  }

  dispose(): void {
    this.listeners.abort();
    if (this.captured) document.exitPointerLock();
  }

  get captured(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  private onCaptureChange(): void {
    if (this.captured) return;
    this.release();
    if (!this.panelOpen) this.controls.act({ type: 'menu' });
  }

  private onMouseMove(event: MouseEvent): void {
    if (!this.captured) return;
    this.controls.look(event.movementX * MOUSE_SENSITIVITY, event.movementY * MOUSE_SENSITIVITY);
  }

  private onMouseButton(event: MouseEvent, pressed: boolean): void {
    if (event.button === 0) this.controls.setAttack(pressed && this.captured);
  }

  private onKey(event: KeyboardEvent, pressed: boolean): void {
    if (this.panelOpen && pressed && !event.repeat && CLOSE_PANEL.includes(event.code)) {
      event.preventDefault();
      this.controls.act({ type: 'inventory' });
      return;
    }
    if (!this.captured) return;
    if (pressed) this.held.add(event.code);
    else this.held.delete(event.code);
    this.update();

    if (event.code === 'Space' && !event.repeat) this.controls.setJump(pressed);
    const action = ACTIONS[event.code];
    if (action && pressed && !event.repeat) this.controls.act(action);
    // Stops the page from scrolling or moving focus while playing.
    if (action || event.code === 'Space') event.preventDefault();
  }

  private update(): void {
    const axis = (positive: string[], negative: string[]): number =>
      Number(positive.some((key) => this.held.has(key))) -
      Number(negative.some((key) => this.held.has(key)));
    this.controls.moveZ = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    this.controls.moveX = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
    this.controls.sprint = this.held.has('ShiftLeft') || this.held.has('ShiftRight');
    this.controls.interact = this.held.has('KeyE');
  }

  private release(): void {
    this.held.clear();
    this.controls.release();
  }
}
