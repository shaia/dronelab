import { describe, expect, it } from 'vitest';
import { CRAFT } from '~/data/craft';
import { toEuler } from '~/physics/attitude';
import { altitude } from '~/physics/flight';
import { channels } from '~/physics/sticks';
import {
  BOX_HOLD,
  DT,
  GATES,
  KEY_DEFLECT,
  KEY_THROTTLE_RATE,
  MAX_STEPS_PER_FRAME,
  advance,
  applyStep,
  defaultConfig,
  effectiveSticks,
  flightParams,
  freshProgress,
  hoverThrottle,
  initialSticks,
  integrateKeys,
  restart,
  startState,
  stepsFor,
  taskDone,
  toDeg,
  updateProgress,
  type Config,
  type Inputs,
  type Progress,
  type Start,
} from '~/sims/flightsim-model';

const params = flightParams(CRAFT.micro);
const at = (n: number, e: number, alt: number, roll = 0) => ({ ...startState({ alt, roll, pitch: 0, yaw: 0 }), pos: [n, e, -alt] as [number, number, number] });
const inp = (over: Partial<Inputs> = {}): Inputs => ({ mode: 'angle', scenario: 'free', roll: 0, pitch: 0, ...over });
const flown = (p: Progress): Progress => ({ ...p, flown: true });
const cfgOf = (over: Partial<Config> = {}): Config => ({ ...defaultConfig(), ...over });
const none = new Set<string>();

describe('flightsim-model: fixed-step accumulator', () => {
  it('turns real frame time into whole steps and keeps the remainder', () => {
    const a = stepsFor(0, 1 / 60);
    expect(a.n).toBe(4);
    expect(a.acc).toBeLessThan(1e-9);
    const b = stepsFor(0, 0.006);
    expect(b.n).toBe(1);
    expect(b.acc).toBeCloseTo(0.006 - DT, 12);
    const c = stepsFor(b.acc, 0.0085);
    expect(c.n).toBe(2);
  });

  it('caps the steps per frame and drops the backlog', () => {
    const a = stepsFor(0, 1);
    expect(a.n).toBe(MAX_STEPS_PER_FRAME);
    expect(a.acc).toBe(0);
    expect(stepsFor(0, -1).n).toBe(0);
  });

  it('advance moves the simulated clock by whole steps', () => {
    const cfg = cfgOf();
    const core = advance(restart(cfg), cfg, initialSticks(cfg.start, 2), 0.05, params);
    expect(core.flight.t).toBeCloseTo(12 * DT, 12);
  });
});

describe('flightsim-model: hover box', () => {
  const cfg = inp({ scenario: 'hover-box' });
  it('accumulates time while inside and resets on leaving, by position or altitude', () => {
    let p = freshProgress({ alt: 0, roll: 0, pitch: 0, yaw: 0 });
    for (let i = 0; i < 240; i++) p = updateProgress(p, at(0.5, -0.5, 2), cfg, DT);
    expect(p.boxTime).toBeCloseTo(1, 9);
    p = updateProgress(p, at(1.2, 0, 2), cfg, DT);
    expect(p.boxTime).toBe(0);
    for (let i = 0; i < 10; i++) p = updateProgress(p, at(0, 0, 2), cfg, DT);
    p = updateProgress(p, at(0, 0, 3.5), cfg, DT);
    expect(p.boxTime).toBe(0);
    p = updateProgress(p, at(0, 0, 0.5), cfg, DT);
    expect(p.boxTime).toBe(0);
  });

  it('does not run outside the hover-box scenario', () => {
    const p = updateProgress(freshProgress({ alt: 0, roll: 0, pitch: 0, yaw: 0 }), at(0, 0, 2), inp({ scenario: 'free' }), DT);
    expect(p.boxTime).toBe(0);
  });

  it('the task needs BOX_HOLD seconds and a learner who has flown', () => {
    const c = cfgOf({ scenario: 'hover-box' });
    let p = freshProgress(c.start);
    p = { ...p, boxTime: BOX_HOLD - 0.01 };
    expect(taskDone('hover-box', flown(p), c)).toBe(false);
    p = { ...p, boxTime: BOX_HOLD };
    expect(taskDone('hover-box', flown(p), c)).toBe(true);
    expect(taskDone('hover-box', p, c)).toBe(false);
    expect(taskDone('hover-box', flown(p), cfgOf({ scenario: 'free' }))).toBe(false);
  });
});

describe('flightsim-model: figure-8 gates', () => {
  const cfg = inp({ scenario: 'figure8' });
  it('the gates are passed in order and the eighth completes the figure', () => {
    let p = freshProgress({ alt: 0, roll: 0, pitch: 0, yaw: 0 });
    GATES.forEach(([n, e], k) => {
      p = updateProgress(p, at(n, e, 1.5), cfg, DT);
      expect(p.gates).toBe(k + 1);
    });
    expect(taskDone('figure8', flown(p), cfgOf({ scenario: 'figure8' }))).toBe(true);
  });

  it('a gate out of order, or passed on the ground, does not count; the centre gate counts once per visit', () => {
    let p = freshProgress({ alt: 0, roll: 0, pitch: 0, yaw: 0 });
    p = updateProgress(p, at(0, 6, 1.5), cfg, DT);
    expect(p.gates).toBe(0);
    p = updateProgress(p, at(3, 3, 0.1), cfg, DT);
    expect(p.gates).toBe(0);
    for (const [n, e] of GATES.slice(0, 3)) p = updateProgress(p, at(n, e, 1.5), cfg, DT);
    expect(p.gates).toBe(3);
    p = updateProgress(p, at(0, 0, 1.5), cfg, DT);
    expect(p.gates).toBe(4);
    p = updateProgress(p, at(0, 0, 1.5), cfg, DT);
    expect(p.gates).toBe(4);
  });

  it('the two posts are 6 m apart', () => {
    expect(GATES[1]![1] - GATES[5]![1]).toBe(12);
    expect(Math.abs(GATES[2]![1] - GATES[4]![1])).toBe(6);
  });
});

describe('flightsim-model: rate recovery and angle release', () => {
  const rate = inp({ mode: 'rate' });
  const start: Start = { alt: 2.5, roll: 35, pitch: 0, yaw: 0 };

  it('a tilted start arms the recovery; 2 s level in the air ticks it; leaving level resets the hold', () => {
    const c = cfgOf({ mode: 'rate', start });
    let p = freshProgress(start);
    expect(p.tiltedStart).toBe(true);
    for (let i = 0; i < 240; i++) p = updateProgress(p, at(0, 0, 2, 1), rate, DT);
    expect(p.levelTime).toBeCloseTo(1, 9);
    p = updateProgress(p, at(0, 0, 2, 10), rate, DT);
    expect(p.levelTime).toBe(0);
    for (let i = 0; i < 481; i++) p = updateProgress(p, at(0, 0, 2, 1), rate, DT);
    expect(taskDone('rate-recover', flown(p), c)).toBe(true);
    expect(taskDone('rate-recover', p, c)).toBe(false);
  });

  it('a level start never ticks the recovery, and level on the ground does not count', () => {
    const level: Start = { alt: 2, roll: 0, pitch: 0, yaw: 0 };
    let p = freshProgress(level);
    for (let i = 0; i < 600; i++) p = updateProgress(p, at(0, 0, 2), rate, DT);
    expect(taskDone('rate-recover', flown(p), cfgOf({ mode: 'rate', start: level }))).toBe(false);
    let g = freshProgress(start);
    for (let i = 0; i < 600; i++) g = updateProgress(g, at(0, 0, 0), rate, DT);
    expect(g.levelTime).toBe(0);
  });

  it('angle mode: tilting with the stick and releasing it levels the craft and ticks angle-release; rate mode holds the tilt', () => {
    const start2: Start = { alt: 2.5, roll: 0, pitch: 0, yaw: 0 };
    const c = cfgOf({ mode: 'angle', start: start2 });
    let core = restart(c);
    const held = { ...initialSticks(start2, 2), rightX: 1 };
    for (let i = 0; i < 60; i++) core = advance(core, c, held, 1 / 60, params);
    core = { ...core, prog: { ...core.prog, flown: true } };
    expect(toDeg(toEuler(core.flight.q).roll)).toBeGreaterThan(25);
    expect(core.prog.tiltSeen).toBe(true);
    expect(core.prog.angleDone).toBe(false);
    const released = initialSticks(start2, 2);
    for (let i = 0; i < 120; i++) core = advance(core, c, released, 1 / 60, params);
    expect(Math.abs(toDeg(toEuler(core.flight.q).roll))).toBeLessThan(5);
    expect(taskDone('angle-release', core.prog, c)).toBe(true);

    const tilted: Start = { alt: 2.5, roll: 25, pitch: 0, yaw: 0 };
    const cr = cfgOf({ mode: 'rate', start: tilted });
    let kept = restart(cr);
    for (let i = 0; i < 120; i++) kept = advance(kept, cr, initialSticks(tilted, 2), 1 / 60, params);
    expect(toDeg(toEuler(kept.flight.q).roll)).toBeCloseTo(25, 3);
    expect(kept.prog.angleDone).toBe(false);
  });

  it('the hover throttle holds the altitude', () => {
    const s: Start = { alt: 2, roll: 0, pitch: 0, yaw: 0 };
    const c = cfgOf({ start: s });
    let core = restart(c);
    for (let i = 0; i < 120; i++) core = advance(core, c, initialSticks(s, 2), 1 / 60, params);
    expect(altitude(core.flight)).toBeCloseTo(2, 6);
    expect(hoverThrottle()).toBeCloseTo((CRAFT.micro.mass * 9.80665) / (4 * CRAFT.micro.maxThrustPerMotor), 12);
  });
});

describe('flightsim-model: keyboard to sticks', () => {
  it('stick mode 2: W/S move the left stick (throttle), A/D yaw, arrows the right stick (pitch, roll)', () => {
    const base = initialSticks({ alt: 0, roll: 0, pitch: 0, yaw: 0 }, 2);
    expect(base.leftY).toBe(-1);
    const up = integrateKeys(base, new Set(['KeyW']), 2, 0.5);
    expect(up.leftY).toBeCloseTo(-1 + KEY_THROTTLE_RATE * 0.5, 12);
    expect(integrateKeys(up, none, 2, 1)).toEqual(up);
    const e = effectiveSticks(up, new Set(['KeyD', 'ArrowUp', 'ArrowRight']), 2);
    expect(e.leftX).toBe(KEY_DEFLECT);
    expect(e.rightY).toBe(KEY_DEFLECT);
    expect(e.rightX).toBe(KEY_DEFLECT);
    expect(e.leftY).toBe(up.leftY);
    const ch = channels(e, 2);
    expect(ch.yaw).toBe(KEY_DEFLECT);
    expect(ch.roll).toBe(KEY_DEFLECT);
    // right stick up is stick forward: nose down
    expect(ch.pitch).toBe(-KEY_DEFLECT);
    expect(ch.throttle).toBeCloseTo((up.leftY + 1) / 2, 12);
  });

  it('stick mode 1: the right stick is the throttle and W/S are pitch', () => {
    const base = initialSticks({ alt: 0, roll: 0, pitch: 0, yaw: 0 }, 1);
    expect(base.rightY).toBe(-1);
    expect(base.leftY).toBe(0);
    const up = integrateKeys(base, new Set(['ArrowUp']), 1, 0.5);
    expect(up.rightY).toBeCloseTo(-0.6, 12);
    // W does not touch the throttle in mode 1
    expect(integrateKeys(base, new Set(['KeyW']), 1, 0.5)).toEqual(base);
    const e = effectiveSticks(up, new Set(['KeyW', 'ArrowLeft']), 1);
    expect(e.leftY).toBe(KEY_DEFLECT);
    expect(e.rightX).toBe(-KEY_DEFLECT);
    expect(e.rightY).toBe(up.rightY);
    const ch = channels(e, 1);
    expect(ch.pitch).toBe(-KEY_DEFLECT);
    expect(ch.roll).toBe(-KEY_DEFLECT);
  });

  it('opposite keys cancel and the throttle stick stays within its range', () => {
    const base = initialSticks({ alt: 0, roll: 0, pitch: 0, yaw: 0 }, 2);
    expect(effectiveSticks(base, new Set(['KeyA', 'KeyD']), 2).leftX).toBe(0);
    expect(integrateKeys(base, new Set(['KeyW', 'KeyS']), 2, 1)).toEqual(base);
    expect(integrateKeys(base, new Set(['KeyS']), 2, 5).leftY).toBe(-1);
    expect(integrateKeys(base, new Set(['KeyW']), 2, 5).leftY).toBe(1);
  });

  it('a start in the air begins with the throttle stick at hover', () => {
    const s = initialSticks({ alt: 2, roll: 0, pitch: 0, yaw: 0 }, 2);
    expect(channels(s, 2).throttle).toBeCloseTo(hoverThrottle(), 12);
  });
});

describe('flightsim-model: steps from the text', () => {
  it('a scenario or start change restarts and pauses; paused: false does not start anything', () => {
    const c = cfgOf();
    const a = applyStep(c, { scenario: 'figure8' });
    expect(a.cfg.scenario).toBe('figure8');
    expect(a.restart).toBe(true);
    expect(a.pause).toBe(true);
    const b = applyStep(c, { mode: 'rate' });
    expect(b.cfg.mode).toBe('rate');
    expect(b.restart).toBe(false);
    expect(b.pause).toBe(false);
    const d = applyStep(c, { paused: false });
    expect(d.pause).toBe(false);
    expect(applyStep(c, { paused: true }).pause).toBe(true);
    const s = applyStep(c, { start: { alt: 2.5, roll: 35 } });
    expect(s.cfg.start).toEqual({ alt: 2.5, roll: 35, pitch: 0, yaw: 0 });
    expect(s.restart).toBe(true);
  });

  it('a state a step produced ticks nothing: no task is done before the learner flies', () => {
    const c = cfgOf({ mode: 'rate', scenario: 'hover-box', start: { alt: 2, roll: 40, pitch: 0, yaw: 0 } });
    const p: Progress = { ...freshProgress(c.start), boxTime: 99, gates: 99, levelTime: 99, angleDone: true };
    for (const id of ['hover-box', 'figure8', 'rate-recover', 'angle-release']) expect(taskDone(id, p, c)).toBe(false);
  });
});
