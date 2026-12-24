import { beforeEach, describe, expect, it } from 'vitest';
import {
  distanceSquared,
  seatPosition,
  VEHICLES,
  type Point,
  type VehicleKind,
  type ZombieKind,
} from '@brownout/shared';
import {
  ana,
  ben,
  board,
  newMatch,
  park,
  play,
  simulation,
  standAt,
  vehicle,
} from '../../server/test/garage.js';
import { lookAhead, roadBy, roadsTo, steerTo } from '../../shared/test/driver';
import { SlowPhone } from './slowPhone';

beforeEach(newMatch);

const EVERY_DELAY = [100, 200];

function between(a: Point, b: Point): number {
  return Math.sqrt(distanceSquared(a, b));
}

/** The largest step of something from one frame to the next. */
function largestStep(phone: SlowPhone, seconds: number, where: () => Point & { y?: number }) {
  let largest = 0;
  let last = { ...where() };
  for (let time = 0; time < seconds; time += 1 / 60) {
    phone.frame();
    const at = { ...where() };
    largest = Math.max(largest, Math.hypot(between(at, last), (at.y ?? 0) - (last.y ?? 0)));
    last = at;
  }
  return largest;
}

/** In the driver's seat on a straight road, with a full tank. */
function atTheWheel(kind: VehicleKind, delay: number, at?: { x: number; z: number; yaw: number }) {
  board(kind, ana);
  vehicle(kind).fuel = 90;
  if (at) park(kind, { ...at, speed: 0 });
  return new SlowPhone(ana, delay);
}

const nearAngle = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('driving on a slow connection', () => {
  for (const delay of EVERY_DELAY) {
    it(`needs no corrections on roads, ${delay} ms each way`, () => {
      const phone = atTheWheel('motorcycle', delay);
      const stops = [
        { x: -63, z: 60 },
        { x: 60, z: 60 },
        { x: 0, z: -80 },
      ].map((stop) => roadBy(stop));
      let ways = stops.map((stop) => roadsTo(stop));
      let far = 0;
      let last: Point = vehicle('motorcycle');
      let decideAt = 0;
      phone.run(20, (time) => {
        simulation.zombies.clear();
        const { motion } = phone.player.driver!;
        far += between(motion, last);
        last = motion;
        if (between(motion, stops[0]!) < 8) {
          stops.push(stops.shift()!);
          ways = [...ways.slice(1), ways[0]!];
        }
        if (time < decideAt) return;
        decideAt = time + 0.2;
        // Now and then it brakes hard and goes backwards.
        const { throttle, steer } =
          time % 7 > 5.5
            ? { throttle: -1, steer: 0.5 }
            : steerTo('motorcycle', motion, lookAhead(ways[0]!, motion));
        Object.assign(phone.controls, { moveZ: throttle, moveX: steer });
      });
      expect(far).toBeGreaterThan(100);
      expect(Math.max(...phone.corrections)).toBeLessThan(0.05);
    });

    it(`is corrected little against walls and parked vehicles, ${delay} ms each way`, () => {
      // Into the safehouse, along its wall, and into the police car.
      for (const at of [
        { x: 0, z: 4, yaw: Math.PI },
        { x: 0, z: 4, yaw: 2.6 },
        { x: -10, z: 7, yaw: -Math.PI / 2 },
      ]) {
        newMatch();
        const phone = atTheWheel('tricycle', delay, at);
        phone.controls.moveZ = 1;
        phone.run(4, () => simulation.zombies.clear());
        expect(between(vehicle('tricycle'), at)).toBeGreaterThan(2);
        expect(Math.max(...phone.corrections)).toBeLessThan(0.3);
      }
    });
  }

  it.each<ZombieKind>(['walker', 'brute'])('is not thrown about by a %s in its way', (kind) => {
    const phone = atTheWheel('policeCar', 100, { x: -63, z: -85, yaw: 0 });
    for (let z = -60; z < 0; z += 12) simulation.zombies.spawn(kind, { x: -63, z }, 1);
    phone.controls.moveZ = 1;
    let [furthest, back] = [-Infinity, 0];
    const largest = largestStep(phone, 7, () => {
      const pose = phone.pose('policeCar');
      furthest = Math.max(furthest, pose.z);
      back = Math.max(back, furthest - pose.z);
      return pose;
    });
    expect(largest).toBeLessThan(0.5);
    expect(back).toBeLessThan(0.05);
    // It did hit some, and lost speed that the driver's device knew nothing about.
    expect(vehicle('policeCar').health).toBeLessThan(VEHICLES.policeCar.health - 15);
    expect(Math.max(...phone.corrections)).toBeGreaterThan(0.01);
    expect(Math.max(...phone.corrections)).toBeLessThan(1);
  });

  it('follows the vehicle when the driver lets go or the fuel runs out', () => {
    const phone = atTheWheel('tricycle', 100, { x: -63, z: -85, yaw: 0 });
    vehicle('tricycle').fuel = 2;
    phone.controls.moveZ = 1;
    phone.run(8, () => simulation.zombies.clear());
    expect(vehicle('tricycle').speed).toBe(0);
    expect(between(phone.pose('tricycle'), vehicle('tricycle'))).toBeLessThan(0.01);
    expect(Math.max(...phone.corrections)).toBeLessThan(0.5);
  });
});

describe('getting in and out', () => {
  it('moves the view smoothly to the seat and back to the ground', () => {
    vehicle('policeCar').locked = false;
    standAt(ana, 'policeCar');
    const phone = new SlowPhone(ana, 100);
    phone.run(0.5);
    phone.controls.interact = true;
    expect(largestStep(phone, 1.5, () => phone.eyes)).toBeLessThan(0.3);
    phone.controls.interact = false;
    expect(ana.state).toMatchObject({ vehicle: 'policeCar', seat: 0 });
    const seat = seatPosition('policeCar', vehicle('policeCar'), 0);
    expect(between(phone.eyes, seat)).toBeLessThan(0.01);
    expect(phone.eyes.y).toBeCloseTo(seat.y, 2);
    phone.run(0.5);
    phone.controls.interact = true;
    expect(largestStep(phone, 1.5, () => phone.eyes)).toBeLessThan(0.3);
    expect(ana.state.vehicle).toBe('');
    expect(between(phone.eyes, ana.state)).toBeLessThan(0.01);
    expect(phone.eyes.y).toBeCloseTo(0, 2);
  });

  it('while walking on does not throw the player about', () => {
    vehicle('tricycle').locked = false;
    standAt(ana, 'tricycle');
    const phone = new SlowPhone(ana, 100);
    phone.controls.face(vehicle('tricycle').yaw, 0);
    phone.controls.moveZ = 1;
    phone.controls.interact = true;
    // 9 m/s is 0.15 m in a frame.
    expect(largestStep(phone, 3, () => phone.eyes)).toBeLessThan(0.5);
    expect(ana.state.vehicle).toBe('tricycle');
    expect(vehicle('tricycle').speed).toBeGreaterThan(3);
  });
});

describe('the view in a vehicle', () => {
  it('turns with it for the driver, and stays inside the range the server accepts', () => {
    const phone = atTheWheel('motorcycle', 100, { x: 0, z: 0, yaw: 1 });
    phone.controls.face(1.5, 0);
    phone.run(0.5);
    // Whoever is already riding keeps looking where they looked.
    expect(nearAngle(phone.controls.yaw, 1.5)).toBeLessThan(0.01);
    Object.assign(phone.controls, { moveZ: 0.4, moveX: 1 });
    let turned = 0;
    let last = phone.pose('motorcycle').yaw;
    phone.run(12, () => {
      simulation.zombies.clear();
      const { yaw } = phone.pose('motorcycle');
      turned += nearAngle(yaw, last);
      last = yaw;
      expect(nearAngle(phone.controls.yaw, yaw + 0.5)).toBeLessThan(0.02);
      // SlowPhone checks every input against the schema of the server.
      expect(phone.controls.yaw).toBeGreaterThanOrEqual(0);
    });
    expect(turned).toBeGreaterThan(Math.PI * 2);
  });

  it('turns to the front when someone gets in', () => {
    vehicle('tricycle').locked = false;
    standAt(ana, 'tricycle');
    const phone = new SlowPhone(ana, 100);
    phone.controls.face(vehicle('tricycle').yaw + 1.6, 0.4);
    phone.controls.interact = true;
    phone.run(2);
    expect(nearAngle(phone.controls.yaw, vehicle('tricycle').yaw)).toBeLessThan(0.02);
    // Afterwards they look wherever they want.
    phone.controls.look(1, 0);
    phone.run(1);
    expect(nearAngle(phone.controls.yaw, vehicle('tricycle').yaw + 1)).toBeLessThan(0.02);
  });

  it('moves evenly for a passenger', () => {
    board('sportsCar', ben, ana);
    park('sportsCar', { x: -63, z: -85, yaw: 0, speed: 0 });
    vehicle('sportsCar').fuel = 90;
    const phone = new SlowPhone(ana, 100);
    phone.run(0.5);
    const steps: number[] = [];
    let last = phone.eyes;
    // The driver's own inputs do not arrive evenly either.
    let sent = 0;
    phone.run(7, (time) => {
      simulation.zombies.clear();
      while (sent < time * 20 - (Math.floor(time * 6) % 2)) {
        sent += 1;
        simulation.players.queueInput(ben, {
          ...{ seq: ben.receivedSeq + 1, moveX: 0, moveZ: 1, yaw: 0, pitch: 0 },
          ...{ sprint: false, jump: false, interact: false },
        });
      }
      if (time > 3) steps.push(between(phone.eyes, last));
      last = phone.eyes;
    });
    expect(ana.state).toMatchObject({ vehicle: 'sportsCar', seat: 1 });
    const speed = VEHICLES.sportsCar.topSpeed / 60;
    expect(Math.max(...steps)).toBeLessThan(speed * 1.6);
    expect(Math.min(...steps)).toBeGreaterThan(speed * 0.4);
    const seat = seatPosition('sportsCar', phone.pose('sportsCar'), 1);
    expect(between(phone.eyes, seat)).toBeLessThan(0.01);
  });

  it('stays with the vehicle when a passenger takes the wheel of a rolling one', () => {
    board('policeCar', ben, ana);
    park('policeCar', { x: -63, z: -85, yaw: 0, speed: 0 });
    play(0.1);
    const phone = new SlowPhone(ana, 100);
    vehicle('policeCar').speed = 10;
    phone.run(0.3);
    simulation.removePlayer(ben.sessionId);
    phone.controls.setJump(true);
    phone.controls.moveZ = 1;
    expect(largestStep(phone, 2, () => phone.eyes)).toBeLessThan(0.6);
    expect(ana.state.seat).toBe(0);
    expect(phone.player.driver).not.toBeNull();
  });
});

describe('walking beside vehicles', () => {
  it('into a parked one needs no corrections', () => {
    const phone = new SlowPhone(ana, 100);
    standAt(ana, 'policeCar');
    phone.run(0.5);
    phone.corrections = [];
    phone.controls.face(vehicle('policeCar').yaw + Math.PI / 2 + 0.4, 0);
    Object.assign(phone.controls, { moveZ: 1, sprint: true });
    phone.run(3);
    expect(phone.player.movement.stamina).toBeLessThan(100);
    expect(Math.max(...phone.corrections)).toBeLessThan(0.001);
  });
});
