import { describe, expect, it } from 'vitest';
import { G0 } from '~/physics/constants';
import { CRAFT } from '~/data/craft';
import { normalise, readouts, taskDone, type MixerState } from '~/sims/quadmixer-model';

const base = (over: Partial<MixerState> = {}): MixerState =>
  normalise({ mode: 'sticks', craft: 'micro', cmd: { throttle: 0, roll: 0, pitch: 0, yaw: 0 }, motors: [0, 0, 0, 0], ...over });

const hoverU = (CRAFT.micro.mass * G0) / (4 * CRAFT.micro.maxThrustPerMotor);

describe('quadmixer-model', () => {
  it('the hover throttle balances the weight and ticks hover', () => {
    const s = base({ cmd: { throttle: hoverU, roll: 0, pitch: 0, yaw: 0 } });
    expect(readouts(s).ratio).toBeCloseTo(1, 12);
    expect(taskDone('hover', s)).toBe(true);
    expect(taskDone('hover', base({ cmd: { throttle: hoverU * 1.1, roll: 0, pitch: 0, yaw: 0 } }))).toBe(false);
  });

  it('direct mode: both left motors up, both right motors down rolls right with no pitch or yaw', () => {
    const d = 0.06;
    // order FL, FR, RR, RL
    const s = base({ mode: 'direct', motors: [hoverU + d, hoverU - d, hoverU - d, hoverU + d] });
    const r = readouts(s);
    expect(r.tauRoll).toBeGreaterThan(0);
    expect(Math.abs(r.tauPitch)).toBeLessThan(1e-15);
    expect(taskDone('roll-right', s)).toBe(true);
    // the same in sticks mode does not count: the task is about the motors
    expect(taskDone('roll-right', { ...s, mode: 'sticks', cmd: { throttle: hoverU, roll: 0.3, pitch: 0, yaw: 0 } })).toBe(false);
  });

  it('direct mode: one diagonal up and the other down gives pure yaw', () => {
    const d = 0.1;
    const s = base({ mode: 'direct', motors: [hoverU - d, hoverU + d, hoverU - d, hoverU + d] });
    const r = readouts(s);
    expect(Math.abs(r.tauRoll) + Math.abs(r.tauPitch)).toBeLessThan(1e-15);
    // FR and RL spin counter-clockwise: speeding them up turns the nose right (positive yaw)
    expect(r.tauYaw).toBeGreaterThan(0);
    expect(taskDone('pure-yaw', s)).toBe(true);
  });

  it('a full roll command near full throttle saturates', () => {
    const s = base({ cmd: { throttle: 0.95, roll: 1, pitch: 0, yaw: 0 } });
    expect(readouts(s).saturated).toBeGreaterThan(0);
    expect(taskDone('saturate', s)).toBe(true);
  });

  it('normalise clamps commands and motors', () => {
    const s = normalise({ ...base(), cmd: { throttle: 2, roll: -3, pitch: 0.5, yaw: 9 }, motors: [-1, 0.5, 2, 0.2] });
    expect(s.cmd).toEqual({ throttle: 1, roll: -1, pitch: 0.5, yaw: 1 });
    expect(s.motors).toEqual([0, 0.5, 1, 0.2]);
  });
});
