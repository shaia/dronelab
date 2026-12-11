/**
 * The pure model of DroneTypes (lesson 1.1): the figure's state, the first-principles split of the lifting force
 * between a wing and rotors as a function of airspeed, the read-outs, and the checks behind the two tasks. No DOM.
 *
 * The force model is a SCHEMATIC, not a measurement, and says so in every caption:
 *  - A hypothetical craft of EXAMPLE_MASS (a round number, "לדוגמה"), so the arrows have newtons.
 *  - A rotor's thrust comes from its own spin: it does not depend on airspeed (a multirotor and a helicopter always
 *    hold up the full weight W in this schematic).
 *  - A wing at a fixed angle makes lift proportional to airspeed squared (L = ½ρv²·S·C_L with S·C_L fixed). V_BALANCE
 *    is the speed at which the example wing's lift equals the weight. Stall is ignored.
 *  - A VTOL splits the weight: the wing takes min(1, (v/V_BALANCE)²) of it, the rotors the rest.
 */

import { G0 } from '~/physics/constants';
import { DRONE_CLASSES, DRONE_CLASS_IDS, MISSIONS, type DroneClassId, type Mission } from '~/data/drone-classes';

export const VIEWS = ['shape', 'forces', 'table'] as const;
export type View = (typeof VIEWS)[number];

export const TASK_IDS = ['can-hover', 'pick-for-mission'] as const;

/** the example craft's mass, kg (hypothetical) */
export const EXAMPLE_MASS = 1;
/** airspeed at which the example wing's lift equals the weight, m/s (hypothetical) */
export const V_BALANCE = 12;
/** the airspeed slider's top, m/s */
export const AIRSPEED_MAX = 18;

export interface DtState {
  view: View;
  type: DroneClassId;
  airspeed: number;
  mission: string;
  /** the learner's "can hover" marks */
  marks: Record<DroneClassId, boolean>;
  /** the learner's pick for the shown mission */
  pick: DroneClassId | null;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const isType = (v: unknown): v is DroneClassId => typeof v === 'string' && (DRONE_CLASS_IDS as string[]).includes(v);
export const isView = (v: unknown): v is View => typeof v === 'string' && (VIEWS as readonly string[]).includes(v);
export const isMission = (v: unknown): v is string => typeof v === 'string' && MISSIONS.some((m) => m.id === v);

export const missionOf = (s: Pick<DtState, 'mission'>): Mission => MISSIONS.find((m) => m.id === s.mission) ?? MISSIONS[0]!;

export const noMarks = (): Record<DroneClassId, boolean> => ({ multirotor: false, 'fixed-wing': false, helicopter: false, vtol: false });

/** The fractions of the weight carried by the wing and by the rotors at this airspeed. */
export function liftSplit(type: DroneClassId, airspeed: number): { wing: number; rotor: number } {
  const wingRaw = (airspeed / V_BALANCE) ** 2;
  switch (type) {
    case 'multirotor':
    case 'helicopter':
      return { wing: 0, rotor: 1 };
    case 'fixed-wing':
      return { wing: wingRaw, rotor: 0 };
    case 'vtol': {
      const wing = Math.min(1, wingRaw);
      return { wing, rotor: 1 - wing };
    }
  }
}

export interface Readouts {
  airspeed: number;
  /** N */
  weight: number;
  wing: number;
  rotor: number;
  total: number;
  /** total lifting force / weight */
  ratio: number;
  /** 1 when the lifting forces at least balance the weight, else 0 */
  holds: 0 | 1;
  /** how many types the learner has marked as able to hover */
  marked: number;
}

export function readouts(s: DtState): Readouts {
  const weight = EXAMPLE_MASS * G0;
  const f = liftSplit(s.type, s.airspeed);
  const wing = f.wing * weight;
  const rotor = f.rotor * weight;
  const total = wing + rotor;
  const ratio = total / weight;
  return { airspeed: s.airspeed, weight, wing, rotor, total, ratio, holds: ratio >= 1 - 1e-9 ? 1 : 0, marked: DRONE_CLASS_IDS.filter((id) => s.marks[id]).length };
}

/** The types that can hover, from the data. */
export const hoverTruth = (): DroneClassId[] => DRONE_CLASS_IDS.filter((id) => DRONE_CLASSES[id].canHover);

/** Is the task done in this state? */
export function taskDone(id: string, s: DtState): boolean {
  switch (id) {
    case 'can-hover':
      return DRONE_CLASS_IDS.every((t) => s.marks[t] === DRONE_CLASSES[t].canHover);
    case 'pick-for-mission':
      return s.pick !== null && missionOf(s).verdict[s.pick] === 'best';
    default:
      return false;
  }
}

const f6 = (x: number) => x.toFixed(6);
export const keyOf = (s: DtState) =>
  [s.view, s.type, f6(s.airspeed), s.mission, DRONE_CLASS_IDS.map((t) => (s.marks[t] ? 1 : 0)).join(''), s.pick ?? '-'].join('|');

export function normalise(s: DtState): DtState {
  return { ...s, airspeed: clamp(Number.isFinite(s.airspeed) ? s.airspeed : 0, 0, AIRSPEED_MAX), marks: { ...s.marks } };
}

/** Number formatting for read-outs: up to 3 significant figures, a real minus sign. */
export function fmt(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 5e-13) return '0';
  return Number(x.toPrecision(digits)).toString().replace('-', '−');
}
