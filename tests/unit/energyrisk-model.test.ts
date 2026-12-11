import { describe, expect, it } from 'vitest';
import { CRAFT } from '~/data/craft';
import { AXIS, THRESHOLDS, V_CELL, energies, keyOf, normalise, onAxis, presetState, taskDone } from '~/sims/energyrisk-model';

describe('energyrisk-model', () => {
  it('the sport craft: 4S 650 mAh at 3.7 V per cell holds 34 632 J = 9.62 Wh; at 20 m/s it has 50 J of kinetic energy', () => {
    const s = { ...presetState('sport'), speed: 20 };
    const e = energies(s);
    expect(V_CELL).toBe(3.7);
    expect(e.battery).toBeCloseTo(4 * 3.7 * 0.65 * 3600, 6);
    expect(e.battery).toBeCloseTo(34632, 6);
    expect(e.batteryWh).toBeCloseTo(9.62, 2);
    expect(e.kinetic).toBeCloseTo(50, 9);
    expect(e.ratioKB).toBeCloseTo(50 / 34632, 12);
  });

  it('the micro craft: 1S 300 mAh holds 3 996 J; the battery dwarfs the kinetic energy at 10 m/s', () => {
    const e = energies(presetState('micro'));
    expect(e.battery).toBeCloseTo(3.7 * 0.3 * 3600, 6);
    expect(e.kinetic).toBeCloseTo(0.5 * CRAFT.micro.mass * 100, 12);
    expect(e.battery / e.kinetic).toBeGreaterThan(1000);
  });

  it('potential energy is m·g·h and the rod model gives one propeller ½·(m·D²/12)·ω²', () => {
    const s = { ...presetState('sport'), height: 20 };
    expect(energies(s).potential).toBeCloseTo(0.25 * 9.80665 * 20, 9);
    const w = (30000 * 2 * Math.PI) / 60;
    expect(energies(s).prop).toBeCloseTo(0.5 * ((0.003 * 0.0889 ** 2) / 12) * w * w, 9);
  });

  it('prop energy goes as rpm squared: half the rpm, a quarter of the energy and half the tip speed', () => {
    const s = presetState('sport');
    const half = { ...s, rpm: s.rpm / 2 };
    expect(energies(half).prop / energies(s).prop).toBeCloseTo(0.25, 12);
    expect(energies(half).tip / energies(s).tip).toBeCloseTo(0.5, 12);
  });

  it('battery-vs-kinetic: done from about 16.6 m/s for the sport craft, never at rest', () => {
    const s = presetState('sport');
    expect(taskDone('battery-vs-kinetic', s)).toBe(false);
    expect(taskDone('battery-vs-kinetic', { ...s, speed: 16 })).toBe(false);
    expect(taskDone('battery-vs-kinetic', { ...s, speed: 17 })).toBe(true);
    expect(taskDone('battery-vs-kinetic', { ...s, speed: 0 })).toBe(false);
  });

  it('halve-tip-speed: half the rpm of the same propeller ticks; another rpm or another propeller does not', () => {
    const s = presetState('sport');
    expect(taskDone('halve-tip-speed', s)).toBe(false);
    expect(taskDone('halve-tip-speed', { ...s, preset: 'free', rpm: 15000 })).toBe(true);
    expect(taskDone('halve-tip-speed', { ...s, rpm: 15200 })).toBe(true);
    expect(taskDone('halve-tip-speed', { ...s, rpm: 20000 })).toBe(false);
    expect(taskDone('halve-tip-speed', { ...s, rpm: 15000, propMass: 0.0015 })).toBe(false);
    // the baseline is the last named craft, not the free values
    expect(taskDone('halve-tip-speed', { ...presetState('micro'), rpm: 15000 })).toBe(true);
    expect(taskDone('halve-tip-speed', { ...presetState('micro'), ref: 'sport', rpm: 15000 })).toBe(false);
  });

  it('the regulator reference lines: 80 J, 11 and 25 ft·lbf as 14.9 and 33.9 J, each with its facts item', () => {
    const j = Object.fromEntries(THRESHOLDS.map((t) => [t.id, t.joules]));
    expect(j['easa-80']).toBe(80);
    expect(j['faa-cat2']).toBeCloseTo(14.914, 3);
    expect(j['faa-cat3']).toBeCloseTo(33.895, 3);
    expect(THRESHOLDS.map((t) => t.fact.slice(0, 5)).sort()).toEqual(['F11.1', 'F11.3', 'F11.4']);
    for (const t of THRESHOLDS) expect(t.joules).toBeGreaterThan(AXIS.min);
  });

  it('the axis clips: zero and tiny values show no bar, huge ones stop at the top', () => {
    expect(onAxis(0)).toBe(0);
    expect(onAxis(1e-9)).toBe(0);
    expect(onAxis(50)).toBe(50);
    expect(onAxis(1e9)).toBe(AXIS.max);
  });

  it('normalise clamps and rounds cells; the key tells states apart', () => {
    const s = normalise({ ...presetState('sport'), cells: 3.6, speed: 999, rpm: 5, mass: -1 });
    expect(s.cells).toBe(4);
    expect(s.speed).toBe(40);
    expect(s.rpm).toBe(1000);
    expect(s.mass).toBe(0.01);
    expect(keyOf(presetState('sport'))).not.toBe(keyOf(presetState('micro')));
  });
});
