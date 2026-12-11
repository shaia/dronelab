/**
 * The pure model of EnergyRisk (lesson 1.5): four energies of a model craft on one log axis, the state a learner moves
 * with sliders, and the checks behind the two tasks. No DOM. Physics in src/physics/energy.ts and src/physics/rotor.ts.
 *
 * The four energies (all in joules; the bars compare MAGNITUDES, never harm):
 *   kinetic    ½·m·v²                                    at the chosen speed
 *   potential  m·g·h                                     at the chosen height
 *   prop       ½·(m_p·D²/12)·ω², ONE propeller           a thin uniform rod: an UPPER-BOUND estimate (rotor.ts)
 *   battery    cells · V_cell · Ah · 3600                V_cell = 3.7 V nominal (facts F7.1)
 *
 * Facts: F7.1 (nominal 3.7 V per standard LiPo cell). The optional reference lines are F11.1 (EU: registration is
 * required among other triggers for a drone that can transfer more than 80 J on impact), F11.3 and F11.4 (US
 * Part 107 categories 2 and 3: 11 and 25 foot-pounds, converted with F11.5 as F11.6 computes), each drawn as "a
 * threshold one regulator uses for its own purpose", never as a line between safe and unsafe.
 *
 * The preset craft, including their propeller mass and full-throttle rpm, come from src/data/craft.ts (hypothetical
 * model craft; scripts/drone-facts.ts prints their numbers). PRESET_EXTRA holds only the starting speed and height.
 */

import { INCH, G0, rpmToRadS } from '~/physics/constants';
import { batteryEnergy, kineticEnergy, potentialEnergy } from '~/physics/energy';
import { bladeKineticEnergy, tipSpeed } from '~/physics/rotor';
import { CRAFT, type CraftId } from '~/data/craft';

/** nominal cell voltage, V (facts F7.1) */
export const V_CELL = 3.7;
export const FACT_V_CELL = 'F7.1';

export type PresetId = CraftId | 'free';
export const PRESETS: PresetId[] = ['micro', 'sport', 'free'];
export const TASK_IDS = ['battery-vs-kinetic', 'halve-tip-speed'] as const;

export interface ErState {
  preset: PresetId;
  /** the last named preset: the baseline of the halve-tip-speed task */
  ref: CraftId;
  /** kg */
  mass: number;
  /** m/s */
  speed: number;
  /** m */
  height: number;
  /** propeller diameter, m */
  propD: number;
  /** one propeller's mass, kg */
  propMass: number;
  rpm: number;
  /** cells in series (S) */
  cells: number;
  mAh: number;
}

/** hypothetical values the craft file does not hold */
/** The scene each preset starts in; the propeller's mass and rpm come from the craft (src/data/craft.ts). */
export const PRESET_EXTRA: Record<CraftId, { speed: number; height: number }> = {
  micro: { speed: 10, height: 10 },
  sport: { speed: 10, height: 10 },
};

export const LIMITS = {
  mass: [0.01, 2],
  speed: [0, 40],
  height: [0, 120],
  propD: [0.02, 0.25],
  propMass: [0.0001, 0.02],
  rpm: [1000, 60000],
  cells: [1, 6],
  mAh: [100, 5000],
} as const;

/** the log axis of the plot, J */
export const AXIS = { min: 1e-2, max: 1e6 } as const;

export const BARS = ['kinetic', 'potential', 'prop', 'battery'] as const;
export type BarId = (typeof BARS)[number];

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function presetState(id: CraftId): ErState {
  const c = CRAFT[id];
  const x = PRESET_EXTRA[id];
  return { preset: id, ref: id, mass: c.mass, speed: x.speed, height: x.height, propD: c.propDiameter, propMass: c.propMass, rpm: c.maxRpm, cells: c.cells, mAh: c.mAh };
}

export interface Energies {
  kinetic: number;
  potential: number;
  prop: number;
  battery: number;
  /** battery energy in watt-hours */
  batteryWh: number;
  /** kinetic / battery, potential / battery, prop / battery */
  ratioKB: number;
  ratioPB: number;
  ratioRB: number;
  /** propeller tip speed, m/s */
  tip: number;
}

export function energies(s: ErState): Energies {
  const kinetic = kineticEnergy(s.mass, s.speed);
  const potential = potentialEnergy(s.mass, s.height, G0);
  const omega = rpmToRadS(s.rpm);
  const prop = bladeKineticEnergy(s.propMass, s.propD, omega);
  const battery = batteryEnergy(s.cells, s.mAh, V_CELL);
  return {
    kinetic,
    potential,
    prop,
    battery,
    batteryWh: battery / 3600,
    ratioKB: kinetic / battery,
    ratioPB: potential / battery,
    ratioRB: prop / battery,
    tip: tipSpeed(s.propD, omega),
  };
}

/** conversion of foot-pounds-force to joules (facts F11.5) */
export const FT_LBF_J = 1.355818;

export interface Threshold {
  id: string;
  /** the facts items it rests on */
  fact: string;
  joules: number;
  /** short Hebrew label drawn on the plot */
  label: string;
  /** what the regulator uses it for */
  use: string;
}

export const THRESHOLDS: Threshold[] = [
  { id: 'faa-cat2', fact: 'F11.3, F11.5 (=F11.6)', joules: 11 * FT_LBF_J, label: 'ארה״ב, קטגוריה 2: 14.9 J', use: 'תנאי להפעלה מעל אנשים בארה״ב (11 פאונד-רגל)' },
  { id: 'faa-cat3', fact: 'F11.4, F11.5 (=F11.6)', joules: 25 * FT_LBF_J, label: 'ארה״ב, קטגוריה 3: 33.9 J', use: 'תנאי להפעלה מעל אנשים בארה״ב (25 פאונד-רגל)' },
  { id: 'easa-80', fact: 'F11.1', joules: 80, label: 'האיחוד האירופי, רישום: 80 J', use: 'אחד מהתנאים שמחייבים רישום מפעיל באיחוד האירופי' },
];

/** the bar's value clipped to what the axis can show (zero and below-axis values show no bar) */
export const onAxis = (v: number) => (v > AXIS.min ? Math.min(v, AXIS.max) : 0);

const REL = 0.02;
/** the propeller energy of the task's baseline: the last named preset's own propeller at its own rpm */
export function baseline(ref: CraftId) {
  const c = CRAFT[ref];
  return { rpm: c.maxRpm, propD: c.propDiameter, propMass: c.propMass, energy: bladeKineticEnergy(c.propMass, c.propDiameter, rpmToRadS(c.maxRpm)) };
}

/** Is the task done in this state? The thresholds are stated in each task's wording in EnergyRisk.tsx. */
export function taskDone(id: string, s: ErState): boolean {
  const e = energies(s);
  switch (id) {
    case 'battery-vs-kinetic':
      return s.speed > 0 && e.ratioKB >= 1e-3;
    case 'halve-tip-speed': {
      const b = baseline(s.ref);
      const sameProp = Math.abs(s.propD / b.propD - 1) <= REL && Math.abs(s.propMass / b.propMass - 1) <= REL;
      const q = e.prop / b.energy;
      return sameProp && q >= 0.25 * 0.94 && q <= 0.25 * 1.06;
    }
    default:
      return false;
  }
}

const f6 = (x: number) => x.toFixed(6);
export const keyOf = (s: ErState) => [s.preset, s.ref, s.mass, s.speed, s.height, s.propD, s.propMass, s.rpm, s.cells, s.mAh].map((v) => (typeof v === 'number' ? f6(v) : v)).join('|');

export function normalise(s: ErState): ErState {
  return {
    ...s,
    mass: clamp(s.mass, ...LIMITS.mass),
    speed: clamp(s.speed, ...LIMITS.speed),
    height: clamp(s.height, ...LIMITS.height),
    propD: clamp(s.propD, ...LIMITS.propD),
    propMass: clamp(s.propMass, ...LIMITS.propMass),
    rpm: clamp(s.rpm, ...LIMITS.rpm),
    cells: Math.round(clamp(s.cells, ...LIMITS.cells)),
    mAh: clamp(s.mAh, ...LIMITS.mAh),
  };
}

/** Number formatting for read-outs: up to `digits` significant figures, a real minus sign. */
export function fmt(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 5e-13) return '0';
  return Number(x.toPrecision(digits)).toString().replace('-', '−');
}

export const inchOf = (m: number) => m / INCH;
