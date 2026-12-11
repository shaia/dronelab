/**
 * The pure model of FlightSim (lesson 1.4): the scenarios (free flight, hover box, figure-8 gates), the task checks,
 * the fixed-step wrapper around src/physics/flight.ts, the keyboard-to-stick mapping and the read-outs. No DOM.
 *
 * Flight itself is src/physics/flight.ts (an idealised rate loop: the craft follows commanded rates through a
 * first-order lag). Everything here is the figure's own teaching setup: the values below are NOT any firmware's defaults.
 *
 * Ground geometry is in the NED world frame of src/physics/frames.ts: (n, e) = (north, east) metres from the start
 * point. Seen from above, north is up on screen and east is right.
 */

import { CRAFT, type Craft, type CraftId } from '~/data/craft';
import { G0 } from '~/physics/constants';
import { fromEuler, toEuler } from '~/physics/attitude';
import { altitude, groundSpeed, restState, step, type CommandMode, type FlightCommand, type FlightParams, type FlightState } from '~/physics/flight';
import { STICK_MODES, channels, rateCurve, type Axis, type StickPos } from '~/physics/sticks';

export type { CommandMode } from '~/physics/flight';
export type StickMode = 1 | 2;
export type Scenario = 'free' | 'hover-box' | 'figure8';

export const SCENARIOS: Scenario[] = ['free', 'hover-box', 'figure8'];
export const COMMAND_MODES: CommandMode[] = ['angle', 'rate'];
export const STICK_MODE_IDS: StickMode[] = [1, 2];
export const TASK_IDS = ['hover-box', 'figure8', 'rate-recover', 'angle-release'] as const;
export type TaskId = (typeof TASK_IDS)[number];

// ----- teaching values (the figure's own, stated in FlightSim.tsx's header)

/** the fixed physics step, s */
export const DT = 1 / 240;
/** at most this many physics steps per frame (0.1 s of simulated time); a longer frame loses time instead of freezing the page */
export const MAX_STEPS_PER_FRAME = 24;
export const DRAG = 0.6;
export const RATE_TAU = 0.05;
export const MAX_ANGLE = 0.52;
export const ANGLE_GAIN = 8;
/** maximum commanded rate at full stick, rad/s (360 deg/s), and the expo of the rate curve */
export const MAX_RATE = 2 * Math.PI;
export const EXPO = 0.5;

const DEG = Math.PI / 180;
export const toDeg = (r: number) => r / DEG;

export function flightParams(craft: Craft = CRAFT.micro): FlightParams {
  return { mass: craft.mass, maxThrust: 4 * craft.maxThrustPerMotor, drag: DRAG, rateTau: RATE_TAU, maxAngle: MAX_ANGLE, angleGain: ANGLE_GAIN };
}

/** throttle (0..1 of total maximum thrust) at which thrust equals weight */
export const hoverThrottle = (craft: Craft = CRAFT.micro) => (craft.mass * G0) / (4 * craft.maxThrustPerMotor);

// ----- scenarios

/** the hover box: 2 m x 2 m square centred on the start point, between two altitudes, held for BOX_HOLD seconds */
export const BOX = { half: 1, altMin: 1, altMax: 3 } as const;
export const BOX_HOLD = 10;

/** the two posts of the figure-8, 6 m apart, and the eight gates (n, e) in order: a loop of radius 3 m round each post, crossing at the start point */
export const POSTS: ReadonlyArray<readonly [number, number]> = [
  [0, -3],
  [0, 3],
];
export const GATES: ReadonlyArray<readonly [number, number]> = [
  [3, 3],
  [0, 6],
  [-3, 3],
  [0, 0],
  [3, -3],
  [0, -6],
  [-3, -3],
  [0, 0],
];
/** a gate is passed within this horizontal distance (m) and at least GATE_ALT_MIN above the ground */
export const GATE_R = 1.2;
export const GATE_ALT_MIN = 0.5;

/** |roll| and |pitch| below this (deg) count as level; a hold of LEVEL_HOLD seconds completes the recovery */
export const LEVEL_DEG = 5;
export const LEVEL_HOLD = 2;
/** a start tilted at least this much (deg) arms the recovery task */
export const TILTED_START_DEG = 20;
/** angle-release: tilt beyond this (deg) with a stick deflected, then both sticks released */
export const RELEASE_TILT_DEG = 8;
export const DEFLECTED = 0.25;
export const CENTRED = 0.05;

export interface Start {
  /** m */
  alt: number;
  /** deg */
  roll: number;
  pitch: number;
  yaw: number;
}

export interface Config {
  mode: CommandMode;
  stickMode: StickMode;
  scenario: Scenario;
  start: Start;
}

export const NO_START: Start = { alt: 0, roll: 0, pitch: 0, yaw: 0 };

export interface Progress {
  /** the learner has moved a stick or pressed a flying key since the last restart: a task never ticks on a craft nobody flew */
  flown: boolean;
  /** seconds continuously inside the hover box */
  boxTime: number;
  /** figure-8 gates passed in order */
  gates: number;
  /** seconds continuously level in rate mode */
  levelTime: number;
  /** the craft started tilted (arms rate-recover) */
  tiltedStart: boolean;
  /** angle mode: tilted past RELEASE_TILT_DEG by the learner's own sticks */
  tiltSeen: boolean;
  /** angle mode: the sticks were released and the craft levelled by itself (latched) */
  angleDone: boolean;
}

export interface Core {
  flight: FlightState;
  prog: Progress;
  /** real time not yet turned into physics steps, s */
  acc: number;
}

export const startState = (s: Start): FlightState => ({ ...restState(), pos: [0, 0, -Math.max(0, s.alt)], q: fromEuler(s.roll * DEG, s.pitch * DEG, s.yaw * DEG) });

export const freshProgress = (s: Start): Progress => ({
  flown: false,
  boxTime: 0,
  gates: 0,
  levelTime: 0,
  tiltedStart: Math.max(Math.abs(s.roll), Math.abs(s.pitch)) >= TILTED_START_DEG,
  tiltSeen: false,
  angleDone: false,
});

export const restart = (cfg: Config): Core => ({ flight: startState(cfg.start), prog: freshProgress(cfg.start), acc: 0 });

export const inBox = (s: FlightState): boolean => {
  const a = altitude(s);
  return Math.abs(s.pos[0]) <= BOX.half && Math.abs(s.pos[1]) <= BOX.half && a >= BOX.altMin && a <= BOX.altMax;
};

export const gatePassed = (s: FlightState, k: number): boolean => {
  const g = GATES[k];
  return !!g && altitude(s) >= GATE_ALT_MIN && Math.hypot(s.pos[0] - g[0], s.pos[1] - g[1]) <= GATE_R;
};

export interface Inputs {
  mode: CommandMode;
  scenario: Scenario;
  /** roll and pitch stick channels, −1..1 */
  roll: number;
  pitch: number;
}

/** One physics step's worth of bookkeeping: the scenario clocks and the task latches. */
export function updateProgress(p: Progress, s: FlightState, inp: Inputs, dt: number): Progress {
  const { roll, pitch } = toEuler(s.q);
  const tilt = Math.max(Math.abs(toDeg(roll)), Math.abs(toDeg(pitch)));
  const next = { ...p };
  next.boxTime = inp.scenario === 'hover-box' && inBox(s) ? p.boxTime + dt : 0;
  if (inp.scenario === 'figure8' && p.gates < GATES.length && gatePassed(s, p.gates)) next.gates = p.gates + 1;
  next.levelTime = inp.mode === 'rate' && altitude(s) >= 0.3 && tilt < LEVEL_DEG ? p.levelTime + dt : 0;
  if (inp.mode !== 'angle') next.tiltSeen = false;
  else if (tilt > RELEASE_TILT_DEG && (Math.abs(inp.roll) > DEFLECTED || Math.abs(inp.pitch) > DEFLECTED)) next.tiltSeen = true;
  if (inp.mode === 'angle' && next.tiltSeen && Math.abs(inp.roll) < CENTRED && Math.abs(inp.pitch) < CENTRED && tilt < LEVEL_DEG) next.angleDone = true;
  return next;
}

/** Is the task done? Only the learner's own flying gets here: `flown` is set by sticks and keys, never by a step. */
export function taskDone(id: string, p: Progress, cfg: Config): boolean {
  if (!p.flown) return false;
  switch (id) {
    case 'hover-box':
      return cfg.scenario === 'hover-box' && p.boxTime >= BOX_HOLD;
    case 'figure8':
      return cfg.scenario === 'figure8' && p.gates >= GATES.length;
    case 'rate-recover':
      return cfg.mode === 'rate' && p.tiltedStart && p.levelTime >= LEVEL_HOLD;
    case 'angle-release':
      return cfg.mode === 'angle' && p.angleDone;
    default:
      return false;
  }
}

// ----- sticks

const zeroSticks = (): StickPos => ({ leftX: 0, leftY: 0, rightX: 0, rightY: 0 });

/** Centred sticks; the throttle stick (which does not spring) at zero throttle on the ground, near hover when starting in the air. */
export function initialSticks(start: Start, stickMode: StickMode, craft: Craft = CRAFT.micro): StickPos {
  const s = zeroSticks();
  s[STICK_MODES[stickMode].throttle] = start.alt > 0 ? 2 * hoverThrottle(craft) - 1 : -1;
  return s;
}

export const throttleAxis = (stickMode: StickMode): Axis => STICK_MODES[stickMode].throttle;
export const springsOnAxis = (stickMode: StickMode, axis: Axis) => axis !== throttleAxis(stickMode);

export const stickOf = (p: StickPos, side: 'left' | 'right') => (side === 'left' ? { x: p.leftX, y: p.leftY } : { x: p.rightX, y: p.rightY });
export const withStick = (p: StickPos, side: 'left' | 'right', v: { x: number; y: number }): StickPos =>
  side === 'left' ? { ...p, leftX: v.x, leftY: v.y } : { ...p, rightX: v.x, rightY: v.y };

/** Keys move the PHYSICAL sticks, whatever the stick mode: W/S and A/D the left stick, the arrow keys the right stick. */
const KEY_AXIS: Record<string, { axis: Axis; dir: 1 | -1 }> = {
  KeyW: { axis: 'leftY', dir: 1 },
  KeyS: { axis: 'leftY', dir: -1 },
  KeyA: { axis: 'leftX', dir: -1 },
  KeyD: { axis: 'leftX', dir: 1 },
  ArrowUp: { axis: 'rightY', dir: 1 },
  ArrowDown: { axis: 'rightY', dir: -1 },
  ArrowLeft: { axis: 'rightX', dir: -1 },
  ArrowRight: { axis: 'rightX', dir: 1 },
};
export const FLIGHT_KEYS: readonly string[] = Object.keys(KEY_AXIS);
/**
 * A held key deflects a spring axis to KEY_DEFLECT, a gentle deflection a beginner can recover with by key presses
 * (about 70°/s in rate mode, about 10° of tilt in angle mode); with Shift held, to KEY_DEFLECT_FULL.
 * SHIFT is the pseudo-key FlightSim.tsx adds to the held set while a Shift key is down.
 */
export const KEY_DEFLECT = 0.35;
export const KEY_DEFLECT_FULL = 0.7;
export const SHIFT = 'Shift';
/** a held key moves the throttle stick at this speed, stick units per second */
export const KEY_THROTTLE_RATE = 0.8;

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** Net direction (−1, 0, 1) the held keys push each axis. */
function keyDirs(keys: ReadonlySet<string>): Record<Axis, number> {
  const d: Record<Axis, number> = { leftX: 0, leftY: 0, rightX: 0, rightY: 0 };
  for (const k of keys) {
    const m = KEY_AXIS[k];
    if (m) d[m.axis] += m.dir;
  }
  return d;
}

/** The throttle stick moves while its keys are held and stays where it is on release; the other axes are not stored. */
export function integrateKeys(base: StickPos, keys: ReadonlySet<string>, stickMode: StickMode, dt: number): StickPos {
  const axis = throttleAxis(stickMode);
  const d = Math.sign(keyDirs(keys)[axis]);
  return d === 0 ? base : { ...base, [axis]: clamp1(base[axis] + d * KEY_THROTTLE_RATE * dt) };
}

/** The sticks the craft feels: a held key overrides a spring axis; the throttle axis is the stored value. */
export function effectiveSticks(base: StickPos, keys: ReadonlySet<string>, stickMode: StickMode): StickPos {
  const d = keyDirs(keys);
  const out = { ...base };
  const deflect = keys.has(SHIFT) ? KEY_DEFLECT_FULL : KEY_DEFLECT;
  for (const axis of ['leftX', 'leftY', 'rightX', 'rightY'] as Axis[]) {
    if (springsOnAxis(stickMode, axis) && d[axis] !== 0) out[axis] = Math.sign(d[axis]) * deflect;
  }
  return out;
}

export function commandOf(sticks: StickPos, mode: CommandMode, stickMode: StickMode): FlightCommand {
  const ch = channels(sticks, stickMode);
  const yaw = rateCurve(ch.yaw, MAX_RATE, EXPO);
  if (mode === 'rate') return { mode, throttle: ch.throttle, rates: [rateCurve(ch.roll, MAX_RATE, EXPO), rateCurve(ch.pitch, MAX_RATE, EXPO), yaw] };
  return { mode, throttle: ch.throttle, rates: [0, 0, yaw], tilt: [ch.roll, ch.pitch] };
}

// ----- the fixed-step wrapper

/** Real frame time → a whole number of fixed steps and the remainder. A backlog beyond the cap is dropped. */
export function stepsFor(acc: number, frameDt: number): { n: number; acc: number } {
  const total = acc + Math.max(0, frameDt);
  const whole = Math.floor(total / DT + 1e-9);
  const n = Math.min(whole, MAX_STEPS_PER_FRAME);
  return { n, acc: whole > MAX_STEPS_PER_FRAME ? 0 : Math.max(0, total - n * DT) };
}

/** Advances the simulation by frameDt of real time at the fixed step DT, with the sticks held constant over the frame. */
export function advance(core: Core, cfg: Config, sticks: StickPos, frameDt: number, params: FlightParams): Core {
  const { n, acc } = stepsFor(core.acc, frameDt);
  if (n === 0) return { ...core, acc };
  const cmd = commandOf(sticks, cfg.mode, cfg.stickMode);
  const ch = channels(sticks, cfg.stickMode);
  const inp: Inputs = { mode: cfg.mode, scenario: cfg.scenario, roll: ch.roll, pitch: ch.pitch };
  let flight = core.flight;
  let prog = core.prog;
  for (let i = 0; i < n; i++) {
    flight = step(flight, cmd, params, DT);
    prog = updateProgress(prog, flight, inp, DT);
  }
  return { flight, prog, acc };
}

// ----- steps from the text

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isMode = (v: unknown): v is CommandMode => v === 'angle' || v === 'rate';
export const isStickMode = (v: unknown): v is StickMode => v === 1 || v === 2;
export const isScenario = (v: unknown): v is Scenario => typeof v === 'string' && (SCENARIOS as string[]).includes(v);

export function parseStart(v: unknown): Start | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const pick = (k: string) => (num(o[k]) ? (o[k] as number) : 0);
  return { alt: Math.max(0, pick('alt')), roll: pick('roll'), pitch: pick('pitch'), yaw: pick('yaw') };
}

/**
 * What a text step does to the figure. A scenario, start or stick-mode change (or reset: true) restarts the flight;
 * paused: true pauses; paused: false is ignored, because only the learner's play button starts the clock.
 */
export function applyStep(cfg: Config, st: Record<string, unknown>): { cfg: Config; restart: boolean; pause: boolean } {
  const next: Config = { ...cfg };
  let restartFlight = st.reset === true;
  if (isMode(st.mode)) next.mode = st.mode;
  if (isStickMode(st.stickMode) && st.stickMode !== cfg.stickMode) {
    next.stickMode = st.stickMode;
    restartFlight = true;
  }
  if (isScenario(st.scenario) && st.scenario !== cfg.scenario) {
    next.scenario = st.scenario;
    restartFlight = true;
  }
  const start = parseStart(st.start);
  if (start) {
    next.start = start;
    restartFlight = true;
  }
  return { cfg: next, restart: restartFlight, pause: restartFlight || st.paused === true };
}

// ----- read-outs

export interface Readouts {
  /** m */
  altitude: number;
  /** m/s */
  speed: number;
  /** deg, signs as frames.ts: roll right side down, pitch nose up, yaw clockwise from above */
  roll: number;
  pitch: number;
  yaw: number;
  /** simulated time since the restart, s */
  time: number;
  /** s continuously inside the hover box */
  boxTime: number;
  /** gates passed */
  gates: number;
}

export function readouts(core: Core): Readouts {
  const e = toEuler(core.flight.q);
  return {
    altitude: altitude(core.flight),
    speed: groundSpeed(core.flight),
    roll: toDeg(e.roll),
    pitch: toDeg(e.pitch),
    yaw: toDeg(e.yaw),
    time: core.flight.t,
    boxTime: core.prog.boxTime,
    gates: core.prog.gates,
  };
}

/** Fixed decimals with a real minus sign and no negative zero. */
export function fmtNum(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return '—';
  const s = x.toFixed(digits);
  if (Number(s) === 0) return (0).toFixed(digits);
  return s.replace('-', '−');
}

export const defaultConfig = (): Config => ({ mode: 'angle', stickMode: 2, scenario: 'free', start: { ...NO_START } });

export const isCraft = (v: unknown): v is CraftId => typeof v === 'string' && v in CRAFT;
