import { el } from '../ui/dom';
import { setIcon, type IconName } from '../ui/icons';
import type { ControlAction, Controls } from './Controls';
import { readStick } from './stick';
import { LONGEST, TapWatch } from './TapWatch';

export type Riding = 'none' | 'driver' | 'passenger';

const LOOK_SENSITIVITY = 0.005;

/**
 * A movement stick under the left thumb, looking around on the rest of the screen, and buttons
 * within reach of the right thumb. A short tap on the picture uses what is there. Sizes and positions are in ui/styles.css.
 */
export class TouchControls {
  private readonly root: HTMLElement;
  private readonly sprintButton: HTMLElement;
  private readonly useButton: HTMLElement;
  private readonly reloadButton: HTMLElement;
  private readonly jumpButton: HTMLElement;
  private climbable = false;
  private readonly attackButton: HTMLElement;
  private readonly throwButton: HTMLElement;
  private readonly listeners = new AbortController();
  /** Lets go of everything a finger is still holding. */
  private readonly releases: (() => void)[] = [];
  /** The Sprint button stays on until the stick is let go, because one thumb cannot hold both. */
  private sprintOn = false;
  private pushed = false;
  private throwing = false;
  private building = false;
  private attack: 'aim' | 'blade' | 'swap' = 'blade';

  constructor(
    container: HTMLElement,
    private readonly controls: Controls,
  ) {
    const look = el('div', { class: 'look-area' });
    this.bindLook(look);

    this.sprintButton = el('button', {
      class: 'touch-sprint',
      attributes: { type: 'button', 'aria-pressed': 'false' },
    });
    setIcon(this.sprintButton, 'sprint', 'Sprint');
    this.sprintButton.addEventListener('pointerdown', () => this.setSprint(!this.sprintOn));
    this.useButton = this.holdButton('hand', 'Use', 'touch-use', (held) => {
      this.controls.interact = held;
      if (held) this.controls.act({ type: 'interact' });
    });

    this.reloadButton = this.tapButton('reload', 'Reload', 'touch-reload', { type: 'reload' });
    this.jumpButton = this.holdButton('jump', 'Jump', 'touch-jump', (held) =>
      this.controls.setJump(held),
    );

    this.attackButton = this.createAttackButton();
    this.throwButton = this.tapButton('throw', 'Throw', 'touch-throw', { type: 'throw' }, () =>
      this.building ? { type: 'stopBuilding' } : null,
    );

    this.root = el('div', { class: 'touch' }, [
      look,
      this.createStick(),
      this.sprintButton,
      el('div', { class: 'touch-actions' }, [
        this.attackButton,
        this.jumpButton,
        this.useButton,
        this.reloadButton,
        this.tapButton('swap', 'Next weapon', 'touch-swap', { type: 'nextWeapon' }),
        this.throwButton,
        this.tapButton('shout', 'Shout', 'touch-shout', { type: 'shout' }),
      ]),
      el('div', { class: 'touch-utility' }, [
        this.tapButton('light', 'Flashlight', 'touch-light', { type: 'flashlight' }),
        this.tapButton('map', 'Map', 'touch-map', { type: 'map' }),
        this.tapButton('bag', 'Bag', 'touch-bag', { type: 'inventory' }),
        this.tapButton('settings', 'Menu, with voice chat', 'touch-menu', { type: 'menu' }),
      ]),
    ]);
    // A long press must not open the browser's menu in the middle of a fight.
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
    // Buttons act when the finger comes down. The click that follows would hit whatever opened below it,
    // such as the Close button of the bag.
    this.root.addEventListener('touchend', (event) => event.preventDefault());
    const { signal } = this.listeners;
    window.addEventListener('blur', () => this.release(), { signal });
    document.addEventListener('visibilitychange', () => this.release(), { signal });
    container.append(this.root);
  }

  /** Lights up the Use button when there is something to use. */
  setUsable(usable: boolean): void {
    this.useButton.classList.toggle('ready', usable);
  }

  /** Lights up the jump button when it would climb. */
  setClimbable(climbable: boolean): void {
    this.jumpButton.classList.toggle('ready', climbable);
    this.climbable = climbable;
  }

  /** Whether something is in hand to be thrown. Then the big button throws it. */
  setThrowing(throwing: boolean): void {
    this.throwButton.classList.toggle('ready', throwing);
    this.throwing = throwing;
  }

  /** Whether a gun is in hand, or a blade. Whoever is dead goes on to the next teammate instead. */
  setAttack(kind: 'aim' | 'blade' | 'swap'): void {
    this.attack = kind;
  }

  /** While building, three buttons do something else: they build, turn and stop. */
  setBuilding(building: boolean): void {
    this.building = building;
  }

  /**
   * What the buttons do depends on the seat. A passenger has no use for Jump, unless nobody drives: then it
   * takes the wheel. Which buttons a driver has is in ui/styles.css.
   */
  setRiding(role: Riding, { canTakeWheel = false, canRefuel = false } = {}): void {
    const { building, throwing } = this;
    if (role === 'driver') setIcon(this.attackButton, 'horn', 'Horn');
    else if (throwing) setIcon(this.attackButton, 'throw', 'Throw');
    else setIcon(this.attackButton, this.attack, this.attack === 'swap' ? 'Next' : 'Attack');

    if (role !== 'none') setIcon(this.useButton, 'exit', 'Get out');
    else if (building) setIcon(this.useButton, 'build', 'Build');
    else setIcon(this.useButton, 'hand', 'Use');

    if (role === 'driver') setIcon(this.reloadButton, 'fuel', 'Refuel');
    else if (building) setIcon(this.reloadButton, 'turn', 'Turn');
    else setIcon(this.reloadButton, 'reload', 'Reload');
    this.reloadButton.classList.toggle('ready', canRefuel);

    if (building) setIcon(this.throwButton, 'close', 'Stop building');
    else setIcon(this.throwButton, 'throw', 'Take something to throw');

    if (role !== 'none') setIcon(this.jumpButton, 'wheel', 'Drive');
    else if (this.climbable) setIcon(this.jumpButton, 'climb', 'Climb');
    else setIcon(this.jumpButton, 'jump', 'Jump');
    this.jumpButton.hidden = role === 'passenger' && !canTakeWheel;
  }

  dispose(): void {
    this.listeners.abort();
    this.release();
    this.root.remove();
  }

  /**
   * Forgets every finger on the screen. Needed when a panel covers the controls, because a finger
   * that is already down would keep moving the player.
   */
  release(): void {
    for (const release of this.releases) release();
    this.setSprint(false);
    this.controls.release();
  }

  private setSprint(on: boolean): void {
    this.sprintOn = on;
    this.sprintButton.setAttribute('aria-pressed', String(on));
    this.updateSprint();
  }

  private updateSprint(): void {
    this.controls.sprint = this.sprintOn || this.pushed;
  }

  /** The stick moves to wherever the thumb lands, so nobody has to look down to find it. */
  private createStick(): HTMLElement {
    const knob = el('div', { class: 'stick-knob' });
    const stick = el('div', { class: 'stick' }, [knob]);
    const zone = el('div', { class: 'stick-zone' }, [stick]);
    this.watchTaps(zone);
    let centerX = 0;
    let centerY = 0;
    let radius = 1;
    const move = (event: PointerEvent): void => {
      const reading = readStick(event.clientX - centerX, event.clientY - centerY, radius);
      this.controls.moveX = reading.moveX;
      this.controls.moveZ = reading.moveZ;
      this.pushed = reading.pushed;
      this.updateSprint();
      knob.style.transform = `translate(${reading.knobX}px, ${reading.knobY}px)`;
    };
    this.track(
      zone,
      (event) => {
        stick.style.transform = '';
        const bounds = stick.getBoundingClientRect();
        radius = bounds.width / 2;
        // Never so close to the edge of the screen that part of the stick is out of reach.
        centerX = Math.max(radius, event.clientX);
        centerY = Math.min(window.innerHeight - radius, event.clientY);
        const x = centerX - (bounds.left + radius);
        const y = centerY - (bounds.top + radius);
        stick.style.transform = `translate(${x}px, ${y}px)`;
        stick.classList.add('held');
        move(event);
      },
      move,
      () => {
        this.controls.moveX = 0;
        this.controls.moveZ = 0;
        this.pushed = false;
        this.setSprint(false);
        stick.classList.remove('held');
        stick.style.transform = '';
        knob.style.transform = '';
      },
    );
    return zone;
  }

  private bindLook(area: HTMLElement): void {
    const look = this.createLook();
    this.track(area, look.start, look.move);
    // Not on the side of the stick, where a thumb rests all the time.
    this.watchTaps(area, true);
  }

  /** With `resting`, a finger that stays on something uses it, too. */
  private watchTaps(area: HTMLElement, resting = false): void {
    const watch = new TapWatch();
    this.releases.push(() => watch.cancel());
    const tap = (at: { readonly x: number; readonly y: number } | null): void => {
      if (!at) return;
      const { left, top, width, height } = this.root.getBoundingClientRect();
      const [x, y] = [((at.x - left) / width) * 2 - 1, 1 - ((at.y - top) / height) * 2];
      this.controls.act({ type: 'tap', x, y });
    };
    area.addEventListener('pointerdown', (event) => {
      watch.down(event);
      if (resting) setTimeout(() => tap(watch.rest(performance.now())), LONGEST + 20);
    });
    area.addEventListener('pointermove', (event) => watch.move(event));
    area.addEventListener('pointercancel', () => watch.cancel());
    area.addEventListener('pointerup', (event) => tap(watch.up(event)));
  }

  /** Attack also turns the view, so the thumb that shoots can keep aiming. */
  private createAttackButton(): HTMLElement {
    const element = el('button', { class: 'touch-attack', attributes: { type: 'button' } });
    const look = this.createLook();
    this.track(
      element,
      (event) => {
        look.start(event);
        element.classList.add('held');
        this.controls.setAttack(true);
      },
      look.move,
      () => {
        element.classList.remove('held');
        this.controls.setAttack(false);
      },
    );
    return element;
  }

  private track(...parameters: Parameters<typeof trackPointer>): void {
    this.releases.push(trackPointer(...parameters));
  }

  private createLook(): Record<'start' | 'move', (event: PointerEvent) => void> {
    let lastX = 0;
    let lastY = 0;
    const start = (event: PointerEvent): void => {
      lastX = event.clientX;
      lastY = event.clientY;
    };
    return {
      start,
      move: (event) => {
        this.controls.look(
          (event.clientX - lastX) * LOOK_SENSITIVITY,
          (event.clientY - lastY) * LOOK_SENSITIVITY,
        );
        start(event);
      },
    };
  }

  /** `instead` may name another action for now. */
  private tapButton(
    picture: IconName,
    label: string,
    className: string,
    action: ControlAction,
    instead: () => ControlAction | null = () => null,
  ): HTMLElement {
    const element = el('button', { class: className, attributes: { type: 'button' } });
    setIcon(element, picture, label);
    element.addEventListener('pointerdown', () => this.controls.act(instead() ?? action));
    return element;
  }

  private holdButton(
    picture: IconName,
    label: string,
    className: string,
    set: (held: boolean) => void,
  ): HTMLElement {
    const element = el('button', { class: className, attributes: { type: 'button' } });
    setIcon(element, picture, label);
    const change = (held: boolean) => (): void => {
      element.classList.toggle('held', held);
      set(held);
    };
    this.track(element, change(true), () => undefined, change(false));
    return element;
  }
}

/**
 * Follows one finger from touch to release, even when it slides off the element. Returns a function
 * that lets go early.
 */
function trackPointer(
  element: HTMLElement,
  start: (event: PointerEvent) => void,
  move: (event: PointerEvent) => void,
  end: () => void = () => undefined,
): () => void {
  let active: number | null = null;
  element.addEventListener('pointerdown', (event) => {
    if (active !== null) return;
    active = event.pointerId;
    element.setPointerCapture(event.pointerId);
    start(event);
  });
  element.addEventListener('pointermove', (event) => {
    if (event.pointerId === active) move(event);
  });
  const release = (): void => {
    if (active === null) return;
    active = null;
    end();
  };
  const finish = (event: PointerEvent): void => {
    if (event.pointerId === active) release();
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    element.addEventListener(type, finish);
  }
  return release;
}
