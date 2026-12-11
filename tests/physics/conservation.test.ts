/** Conserved quantities: energy with no thrust and no drag; the unit norm of the attitude quaternion. */
import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/vec';
import { G0 } from '~/physics/constants';
import { IDENTITY, integrate, qnorm } from '~/physics/attitude';
import { type FlightParams, type FlightState, restState, step } from '~/physics/flight';

const P: FlightParams = { mass: 0.03, maxThrust: 0.6, drag: 0, rateTau: 0.04, maxAngle: 0.5, angleGain: 8 };

describe('energy', () => {
  it('free fall from 30 m with no thrust and no drag keeps kinetic + potential energy (0.5 s)', () => {
    let s: FlightState = { ...restState(), pos: [0, 0, -30] as const, vel: [2, -1, 0] as const };
    const E = (x: FlightState) => 0.5 * P.mass * (x.vel[0] ** 2 + x.vel[1] ** 2 + x.vel[2] ** 2) + P.mass * G0 * -x.pos[2];
    const E0 = E(s);
    for (let i = 0; i < 120; i++) s = step(s, { throttle: 0, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    expect(relativeError(E(s), E0)).toBeLessThan(1e-12);
  });
});

describe('the attitude quaternion', () => {
  it('stays a unit quaternion after 100 000 integration steps of a tumbling rate', () => {
    let q = IDENTITY;
    for (let i = 0; i < 100_000; i++) q = integrate(q, [3.1, -2.2, 5.7], 1 / 1000);
    expect(Math.abs(qnorm(q) - 1)).toBeLessThan(1e-12);
  });

  it('the flight step keeps |q| = 1 within 1e-12 through 20 s of hard rate commands', () => {
    let s: FlightState = { ...restState(), pos: [0, 0, -1000] as const };
    let worst = 0;
    for (let i = 0; i < 20 * 240; i++) {
      s = step(s, { throttle: 0.4, rates: [Math.sin(i / 50) * 8, Math.cos(i / 70) * 6, 3], mode: 'rate' }, P, 1 / 240);
      worst = Math.max(worst, Math.abs(qnorm(s.q) - 1));
    }
    expect(worst).toBeLessThan(1e-12);
  });
});
