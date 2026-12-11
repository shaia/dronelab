/** Symmetries and sign conventions: what each command does, and only that. */
import { describe, expect, it } from 'vitest';
import { G0 } from '~/physics/constants';
import { fromEuler, rotate } from '~/physics/attitude';
import { mulMatVec, rotZYX } from '~/physics/frames';
import { makeQuad, mix, wrench } from '~/physics/quad';

const KAPPA = 0.016;
const tMax = (0.25 * G0 * 2) / 4; // thrust-to-weight 2

const wrenchOf = (cmd: { throttle: number; roll: number; pitch: number; yaw: number }, layout: 'x' | 'plus' = 'x', spin: 1 | -1 = 1) => {
  const geom = makeQuad(layout, 0.1, spin);
  return wrench(mix(cmd, geom).motors.map((u) => u * tMax), geom, KAPPA);
};

describe('the mixer', () => {
  const base = wrenchOf({ throttle: 0.5, roll: 0, pitch: 0, yaw: 0 });

  it('a pure roll command changes only the roll torque, and positive roll is right side down', () => {
    for (const layout of ['x', 'plus'] as const) {
      const w = wrenchOf({ throttle: 0.5, roll: 0.4, pitch: 0, yaw: 0 }, layout);
      expect(w.tauRoll).toBeGreaterThan(0);
      expect(Math.max(Math.abs(w.T - base.T), Math.abs(w.tauPitch), Math.abs(w.tauYaw))).toBeLessThan(1e-12);
    }
  });

  it('a pure pitch command changes only the pitch torque, and positive pitch is nose up', () => {
    const w = wrenchOf({ throttle: 0.5, roll: 0, pitch: 0.4, yaw: 0 });
    expect(w.tauPitch).toBeGreaterThan(0);
    expect(Math.max(Math.abs(w.T - base.T), Math.abs(w.tauRoll), Math.abs(w.tauYaw))).toBeLessThan(1e-12);
  });

  it('a pure yaw command changes only the yaw torque, by speeding up the rotors that spin against the turn', () => {
    const geom = makeQuad('x', 0.1);
    const m = mix({ throttle: 0.5, roll: 0, pitch: 0, yaw: 0.4 }, geom);
    const w = wrenchOf({ throttle: 0.5, roll: 0, pitch: 0, yaw: 0.4 });
    expect(w.tauYaw).toBeGreaterThan(0);
    expect(Math.max(Math.abs(w.T - base.T), Math.abs(w.tauRoll), Math.abs(w.tauPitch))).toBeLessThan(1e-12);
    // nose right = clockwise from above: the counter-clockwise rotors (reaction clockwise) speed up
    geom.rotors.forEach((r, i) => expect(Math.sign(m.motors[i]! - 0.5)).toBe(-r.spin));
  });

  it('reversing every rotor reverses only the sign of the yaw torque from a given set of thrusts', () => {
    const thrusts = [1.1, 0.9, 1.3, 0.7];
    const a = wrench(thrusts, makeQuad('x', 0.1, 1), KAPPA);
    const b = wrench(thrusts, makeQuad('x', 0.1, -1), KAPPA);
    expect(b.tauYaw).toBeCloseTo(-a.tauYaw, 14);
    expect([b.T, b.tauRoll, b.tauPitch]).toEqual([a.T, a.tauRoll, a.tauPitch]);
  });

  it('one rotor spinning the wrong way leaves an uncancelled yaw torque of 2κT at equal thrusts', () => {
    const geom = makeQuad('x', 0.1);
    const t = 0.6;
    const healthy = wrench([t, t, t, t], geom, KAPPA);
    expect(Math.abs(healthy.tauYaw)).toBeLessThan(1e-15);
    // reverse the front-left rotor (clockwise → counter-clockwise), as a wrongly wired motor with a matching prop does
    const broken = { ...geom, rotors: geom.rotors.map((r) => (r.name === 'FL' ? { ...r, spin: -r.spin as 1 | -1 } : r)) };
    const w = wrench([t, t, t, t], broken, KAPPA);
    expect(w.tauYaw).toBeCloseTo(2 * KAPPA * t, 14);
    expect([w.T, w.tauRoll, w.tauPitch]).toEqual([healthy.T, healthy.tauRoll, healthy.tauPitch]);
  });

  it('diagonal rotors of an X spin the same way, neighbours the other way', () => {
    const r = makeQuad('x', 0.1).rotors;
    const spin = Object.fromEntries(r.map((x) => [x.name, x.spin]));
    expect(spin.FL).toBe(spin.RR);
    expect(spin.FR).toBe(spin.RL);
    expect(spin.FL).toBe(-spin.FR!);
  });
});

describe('frames', () => {
  it('the quaternion and the rotation matrix agree for ZYX angles', () => {
    let worst = 0;
    for (const [r, p, y] of [
      [0.3, -0.2, 1.1],
      [-1.2, 0.7, -2.5],
      [0.01, 1.4, 0.2],
    ] as const) {
      for (const v of [
        [1, 0, 0],
        [0, 1, 0],
        [0.3, -0.5, 0.8],
      ] as const) {
        const a = rotate(fromEuler(r, p, y), v);
        const b = mulMatVec(rotZYX(r, p, y), v);
        worst = Math.max(worst, ...a.map((x, i) => Math.abs(x - b[i]!)));
      }
    }
    expect(worst).toBeLessThan(1e-14);
  });

  it('positive roll lowers the right side, positive pitch raises the nose, positive yaw turns the nose east', () => {
    // z is down: "lower" means a larger z
    expect(rotate(fromEuler(0.2, 0, 0), [0, 1, 0])[2]).toBeGreaterThan(0);
    expect(rotate(fromEuler(0, 0.2, 0), [1, 0, 0])[2]).toBeLessThan(0);
    expect(rotate(fromEuler(0, 0, 0.2), [1, 0, 0])[1]).toBeGreaterThan(0);
  });
});
