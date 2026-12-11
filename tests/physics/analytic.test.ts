/** Analytic results the engine must reproduce: hover, constant tilt, constant rate, a torque step, RK4's order. */
import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/vec';
import { G0 } from '~/physics/constants';
import { fromEuler, toEuler } from '~/physics/attitude';
import { type FlightParams, type FlightState, altitude, restState, step } from '~/physics/flight';
import { planarRest, planarStep } from '~/physics/planar';
import { makeQuad, thrustsFor, wrench } from '~/physics/quad';
import { eulerStep, rk4Step } from '~/physics/ode';

const P: FlightParams = { mass: 0.25, maxThrust: 4 * 0.25 * G0, drag: 0, rateTau: 0.05, maxAngle: 0.5, angleGain: 8 };

describe('hover', () => {
  it('four equal thrusts summing to the weight give zero torque and zero acceleration', () => {
    const geom = makeQuad('x', 0.1);
    const w = wrench([1, 1, 1, 1].map(() => (0.25 * G0) / 4), geom, 0.016);
    expect(relativeError(w.T, 0.25 * G0)).toBeLessThan(1e-12);
    expect(Math.max(Math.abs(w.tauRoll), Math.abs(w.tauPitch), Math.abs(w.tauYaw))).toBeLessThan(1e-15);
  });

  it('throttle = weight / max thrust holds altitude for 5 s', () => {
    let s: FlightState = { ...restState(), pos: [0, 0, -10] as const };
    const throttle = (P.mass * G0) / P.maxThrust;
    for (let i = 0; i < 5 * 240; i++) s = step(s, { throttle, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    expect(Math.abs(altitude(s) - 10)).toBeLessThan(1e-9);
  });
});

describe('constant tilt', () => {
  it('a tilt φ with thrust mg/cos φ accelerates sideways at g·tan φ and holds altitude', () => {
    const phi = 0.3;
    const q = fromEuler(phi, 0, 0);
    let s: FlightState = { ...restState(), pos: [0, 0, -20] as const, q };
    const throttle = (P.mass * G0) / Math.cos(phi) / P.maxThrust;
    const T = 1;
    const dt = 1 / 240;
    for (let i = 0; i < T / dt; i++) s = step(s, { throttle, rates: [0, 0, 0], mode: 'rate' }, P, dt);
    // positive roll (right side down) pushes east (+y)
    expect(relativeError(s.vel[1], G0 * Math.tan(phi) * T)).toBeLessThan(1e-9);
    expect(Math.abs(altitude(s) - 20)).toBeLessThan(1e-9);
  });
});

describe('constant rate', () => {
  it('a roll rate held for t turns the craft by rate·t (after the lag settles, by rate·(t − τ(1 − e^(−t/τ))))', () => {
    const rate = 1;
    const t = 0.4;
    let s: FlightState = { ...restState(), pos: [0, 0, -50] as const };
    const dt = 1 / 960;
    for (let i = 0; i < Math.round(t / dt); i++) s = step(s, { throttle: 0.5, rates: [rate, 0, 0], mode: 'rate' }, P, dt);
    const expected = rate * (t - P.rateTau * (1 - Math.exp(-t / P.rateTau)));
    expect(relativeError(toEuler(s.q).roll, expected)).toBeLessThan(1e-6);
  });
});

describe('torque step (roll plane, open loop)', () => {
  it('a thrust difference ΔT at arm l rolls the craft by φ = lΔT t²/(2I)', () => {
    const p = { mass: 0.25, inertia: 1e-3, arm: 0.07 };
    const dT = 0.01;
    let s = planarRest();
    const t = 0.2;
    const dt = 1 / 1000;
    for (let i = 0; i < Math.round(t / dt); i++) s = planarStep(s, 1.2 + dT, 1.2, p, dt);
    expect(relativeError(s.roll, (p.arm * dT * t * t) / (2 * p.inertia))).toBeLessThan(1e-9);
  });
});

describe('allocation', () => {
  it('thrustsFor inverts wrench for an X and a plus quad', () => {
    let worst = 0;
    for (const layout of ['x', 'plus'] as const) {
      const geom = makeQuad(layout, 0.12);
      const want = { T: 3, tauRoll: 0.02, tauPitch: -0.03, tauYaw: 0.004 };
      const got = wrench(thrustsFor(want, geom, 0.016), geom, 0.016);
      worst = Math.max(worst, Math.abs(got.T - want.T), Math.abs(got.tauRoll - want.tauRoll), Math.abs(got.tauPitch - want.tauPitch), Math.abs(got.tauYaw - want.tauYaw));
    }
    expect(worst).toBeLessThan(1e-12);
  });
});

describe('RK4', () => {
  it('converges at fourth order on y′ = −y (Euler at first order)', () => {
    const f = (_t: number, y: readonly number[]) => [-y[0]!];
    const err = (stepper: typeof rk4Step, n: number) => {
      let y = [1];
      for (let i = 0; i < n; i++) y = stepper(f, i / n, y, 1 / n);
      return Math.abs(y[0]! - Math.exp(-1));
    };
    expect(Math.log2(err(rk4Step, 10) / err(rk4Step, 20))).toBeGreaterThan(3.8);
    expect(Math.log2(err(eulerStep, 100) / err(eulerStep, 200))).toBeGreaterThan(0.95);
  });
});
