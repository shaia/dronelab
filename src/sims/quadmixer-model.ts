/**
 * The pure model of QuadMixer (lesson 1.3): four motor commands → four thrusts → the wrench (total thrust and three
 * torques), and the tasks that check what the learner did. No DOM. Physics in src/physics/quad.ts.
 *
 * Two modes:
 *   sticks  throttle, roll, pitch and yaw commands go through the mixer (quad.mix) to the four motors.
 *   direct  the learner sets each motor command directly (0..1), with no mixer: the puzzle of lesson 1.3.
 */

import { G0 } from '~/physics/constants';
import { type MixInput, type QuadGeometry, makeQuad, mix, wrench, type Wrench } from '~/physics/quad';
import { CRAFT, armOf, type Craft, type CraftId } from '~/data/craft';

export type Mode = 'sticks' | 'direct';
export const MODES: Mode[] = ['sticks', 'direct'];

export interface MixerState {
  mode: Mode;
  craft: CraftId;
  /** sticks mode */
  cmd: MixInput;
  /** direct mode: motor commands 0..1 in the order of geometry().rotors (FL, FR, RR, RL) */
  motors: [number, number, number, number];
}

export const TASK_IDS = ['hover', 'roll-right', 'pure-yaw', 'saturate'] as const;
export type TaskId = (typeof TASK_IDS)[number];

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const craftOf = (s: MixerState): Craft => CRAFT[s.craft];
export const geometryOf = (s: MixerState): QuadGeometry => makeQuad(craftOf(s).layout, armOf(craftOf(s)));

/** The motor commands actually applied (after the mixer in sticks mode), and which ones the mixer clipped. */
export function motorCommands(s: MixerState): { motors: number[]; raw: number[]; saturated: boolean[] } {
  if (s.mode === 'direct') return { motors: [...s.motors], raw: [...s.motors], saturated: [false, false, false, false] };
  return mix(s.cmd, geometryOf(s));
}

export interface Readouts extends Wrench {
  /** thrust of each motor, N, in the order FL, FR, RR, RL */
  thrusts: number[];
  weight: number;
  /** total thrust / weight */
  ratio: number;
  saturated: number;
}

export function readouts(s: MixerState): Readouts {
  const c = craftOf(s);
  const m = motorCommands(s);
  const thrusts = m.motors.map((u) => u * c.maxThrustPerMotor);
  const w = wrench(thrusts, geometryOf(s), c.kappa);
  const weight = c.mass * G0;
  return { ...w, thrusts, weight, ratio: w.T / weight, saturated: m.saturated.filter(Boolean).length };
}

/**
 * A torque counts as zero below ZERO times the largest torque of its kind one motor at full thrust can make
 * (T_max·arm for roll and pitch, T_max·κ for yaw), and as clearly present above PRESENT times it.
 */
export const ZERO = 0.02;
export const PRESENT = 0.1;
/** hovering: total thrust within 3% of the weight */
export const HOVER_TOL = 0.03;

export function torqueScales(s: MixerState) {
  const c = craftOf(s);
  return { tilt: c.maxThrustPerMotor * armOf(c), yaw: c.maxThrustPerMotor * c.kappa };
}

/** Is the task done in this state? The thresholds are stated in each task's wording in QuadMixer.tsx. */
export function taskDone(id: string, s: MixerState): boolean {
  const r = readouts(s);
  const k = torqueScales(s);
  const none = (tau: number, scale: number) => Math.abs(tau) < ZERO * scale;
  const level = none(r.tauRoll, k.tilt) && none(r.tauPitch, k.tilt);
  const hovering = Math.abs(r.ratio - 1) <= HOVER_TOL;
  switch (id) {
    case 'hover':
      return hovering && level && none(r.tauYaw, k.yaw);
    case 'roll-right':
      return s.mode === 'direct' && hovering && r.tauRoll > PRESENT * k.tilt && none(r.tauPitch, k.tilt) && none(r.tauYaw, k.yaw);
    case 'pure-yaw':
      return s.mode === 'direct' && hovering && level && Math.abs(r.tauYaw) > PRESENT * k.yaw;
    case 'saturate':
      return s.mode === 'sticks' && r.saturated > 0;
    default:
      return false;
  }
}

const f6 = (x: number) => x.toFixed(6);
export const keyOf = (s: MixerState) => [s.mode, s.craft, f6(s.cmd.throttle), f6(s.cmd.roll), f6(s.cmd.pitch), f6(s.cmd.yaw), ...s.motors.map(f6)].join('|');

export function normalise(s: MixerState): MixerState {
  return {
    ...s,
    cmd: { throttle: clamp(s.cmd.throttle, 0, 1), roll: clamp(s.cmd.roll, -1, 1), pitch: clamp(s.cmd.pitch, -1, 1), yaw: clamp(s.cmd.yaw, -1, 1) },
    motors: s.motors.map((u) => clamp(u, 0, 1)) as MixerState['motors'],
  };
}

/** Number formatting for read-outs: up to 3 significant figures, a real minus sign. */
export function fmt(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 5e-13) return '0';
  const s = Number(x.toPrecision(digits)).toString();
  return s.replace('-', '−');
}
