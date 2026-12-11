/** Limits and boundaries: saturation, expo, the ground, angle mode's levelling, stick signs. */
import { describe, expect, it } from 'vitest';
import { G0 } from '~/physics/constants';
import { fromEuler, toEuler } from '~/physics/attitude';
import { type FlightParams, type FlightState, altitude, restState, step } from '~/physics/flight';
import { makeQuad, mix } from '~/physics/quad';
import { channels, rateCurve } from '~/physics/sticks';

const P: FlightParams = { mass: 0.03, maxThrust: 0.03 * G0 * 2.5, drag: 0.4, rateTau: 0.04, maxAngle: 0.6, angleGain: 8 };

describe('the mixer at its limits', () => {
  it('reports saturation when a command asks a motor for more than full thrust or less than none', () => {
    const geom = makeQuad('x', 0.03);
    const high = mix({ throttle: 0.95, roll: 1, pitch: 0, yaw: 0 }, geom);
    expect(high.saturated.some(Boolean)).toBe(true);
    expect(Math.max(...high.motors)).toBe(1);
    const fine = mix({ throttle: 0.5, roll: 0.2, pitch: -0.2, yaw: 0.1 }, geom);
    expect(fine.saturated.some(Boolean)).toBe(false);
  });

  it('clips at zero too: a big command at low throttle cannot slow a motor below stopped, so total thrust rises', () => {
    const geom = makeQuad('x', 0.03);
    const low = mix({ throttle: 0.05, roll: 0.4, pitch: 0, yaw: 0 }, geom);
    // the slow side asks for 0.05 − 0.1 = −0.05: clipped to 0 and reported
    expect(Math.min(...low.raw)).toBeCloseTo(-0.05, 12);
    expect(Math.min(...low.motors)).toBe(0);
    expect(low.saturated.filter(Boolean)).toHaveLength(2);
    const sum = low.motors.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(0.3, 12); // 2 × 0.15 + 2 × 0, against 4 × 0.05 = 0.2 asked
  });
});

describe('the rate curve', () => {
  it('is linear at zero expo, reaches the maximum rate at full stick, and is softer at the centre with expo', () => {
    expect(rateCurve(0.5, 10, 0)).toBe(5);
    expect(rateCurve(1, 10, 0.7)).toBeCloseTo(10, 12);
    expect(rateCurve(-1, 10, 0.7)).toBeCloseTo(-10, 12);
    expect(rateCurve(0.3, 10, 0.7)).toBeLessThan(rateCurve(0.3, 10, 0));
  });
});

describe('the sticks', () => {
  it('mode 2: left stick up is full throttle, right stick forward is nose down (negative pitch)', () => {
    const c = channels({ leftX: 0, leftY: 1, rightX: 0.5, rightY: 1 }, 2);
    expect(c.throttle).toBe(1);
    expect(c.pitch).toBe(-1);
    expect(c.roll).toBe(0.5);
  });

  it('mode 1: throttle is on the right stick', () => {
    expect(channels({ leftX: 0, leftY: 1, rightX: 0, rightY: -1 }, 1).throttle).toBe(0);
  });
});

describe('the ground', () => {
  it('a craft with thrust below its weight sits on the ground and does not sink', () => {
    let s = restState();
    for (let i = 0; i < 240; i++) s = step(s, { throttle: 0.2, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    expect(altitude(s)).toBe(0);
    expect(s.vel).toEqual([0, 0, 0]);
  });
});

describe('a tilted touchdown', () => {
  it('stops instead of sliding, even at hover throttle (only the vertical part of the thrust holds it up)', () => {
    // rate mode, 35° of roll, 1 m up, throttle exactly at hover: it sinks and drifts east until it touches down
    let s: FlightState = { ...restState(), pos: [0, 0, -1] as const, q: fromEuler((35 * Math.PI) / 180, 0, 0) };
    const hold = (P.mass * G0) / P.maxThrust;
    for (let i = 0; i < 8 * 240; i++) s = step(s, { throttle: hold, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    expect(altitude(s)).toBe(0);
    expect(s.vel).toEqual([0, 0, 0]);
    expect(Math.abs(toEuler(s.q).roll)).toBeLessThan(1e-12);
  });

  it('a level craft lifts off once the throttle is above hover', () => {
    let s = restState();
    const hold = (P.mass * G0) / P.maxThrust;
    for (let i = 0; i < 240; i++) s = step(s, { throttle: hold * 1.1, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    expect(altitude(s)).toBeGreaterThan(0.1);
  });
});

describe('drag', () => {
  it('with no thrust tilt, horizontal speed decays as e^(−ct): every glide number in lesson 1.4 rests on this', () => {
    let s: FlightState = { ...restState(), pos: [0, 0, -100] as const, vel: [3, 0, 0] as const };
    const hold = (P.mass * G0) / P.maxThrust;
    const t = 2;
    for (let i = 0; i < t * 240; i++) s = step(s, { throttle: hold, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    expect(Math.abs(s.vel[0] / (3 * Math.exp(-P.drag * t)) - 1)).toBeLessThan(1e-9);
  });
});

describe('angle mode', () => {
  it('centred sticks bring a tilted craft back to level; rate mode keeps the tilt', () => {
    const tilted = { ...restState(), pos: [0, 0, -50] as const, omega: [0, 0, 0] as const };
    let a: FlightState = { ...tilted, q: [Math.cos(0.2), Math.sin(0.2), 0, 0] as const };
    let r: FlightState = a;
    const hold = (P.mass * G0) / P.maxThrust;
    for (let i = 0; i < 2 * 240; i++) {
      a = step(a, { throttle: hold, rates: [0, 0, 0], tilt: [0, 0], mode: 'angle' }, P, 1 / 240);
      r = step(r, { throttle: hold, rates: [0, 0, 0], mode: 'rate' }, P, 1 / 240);
    }
    expect(Math.abs(toEuler(a.q).roll)).toBeLessThan(1e-3);
    expect(toEuler(r.q).roll).toBeCloseTo(0.4, 12);
  });

  it('full roll stick holds the maximum angle, not a rate', () => {
    let s: FlightState = { ...restState(), pos: [0, 0, -50] as const };
    for (let i = 0; i < 3 * 240; i++) s = step(s, { throttle: 0.5, rates: [0, 0, 0], tilt: [1, 0], mode: 'angle' }, P, 1 / 240);
    expect(Math.abs(toEuler(s.q).roll - P.maxAngle)).toBeLessThan(1e-3);
  });
});
