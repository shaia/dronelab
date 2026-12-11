/**
 * MODEL SPECIFICATION — transmitter sticks to flight commands
 *
 * System: a transmitter with two sticks, each with a horizontal and a vertical axis. Stick positions are normalised:
 *   x ∈ [−1, 1] (right positive), y ∈ [−1, 1] (up/forward positive). The throttle axis does not spring back.
 * Dynamics: none. A stick mode assigns the four channels (throttle, yaw, pitch, roll) to the four axes:
 *   STICK_MODES holds the assignment. Signs follow frames.ts: stick right = roll right (positive roll) and yaw right
 *   (positive yaw); stick forward = nose down, which is NEGATIVE pitch; throttle up = more thrust (y = −1 is zero
 *   throttle, y = 1 full).
 *   The rate curve is rate = maxRate·((1 − expo)·s + expo·s³): linear at expo = 0, softer around the centre as expo
 *   grows, reaching maxRate at full stick either way. It is a teaching curve, not any firmware's exact formula.
 * Boundary: inputs are clamped to [−1, 1].
 * Ignored: deadband, trims, the transmitter's own curves.
 * Valid when: always.
 * Failure modes: none. A mode is added to STICK_MODES only from the facts file (.claude/sources), never from memory.
 */

export type Axis = 'leftX' | 'leftY' | 'rightX' | 'rightY';
export type Channel = 'throttle' | 'yaw' | 'pitch' | 'roll';

export interface StickPos {
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
}

/** Which axis carries which channel. Modes 1 and 2 only until more are verified. */
export const STICK_MODES: Record<1 | 2, Record<Channel, Axis>> = {
  1: { throttle: 'rightY', yaw: 'leftX', pitch: 'leftY', roll: 'rightX' },
  2: { throttle: 'leftY', yaw: 'leftX', pitch: 'rightY', roll: 'rightX' },
};

export interface Channels {
  /** 0..1 */
  throttle: number;
  /** −1..1, signed as frames.ts: positive roll right side down, positive pitch nose up, positive yaw nose right */
  roll: number;
  pitch: number;
  yaw: number;
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

export function channels(sticks: StickPos, mode: 1 | 2): Channels {
  const m = STICK_MODES[mode];
  const read = (c: Channel) => clamp1(sticks[m[c]]);
  return {
    throttle: (read('throttle') + 1) / 2,
    roll: read('roll'),
    pitch: -read('pitch'),
    yaw: read('yaw'),
  };
}

/** The rate a stick deflection s ∈ [−1, 1] commands, rad/s. */
export const rateCurve = (s: number, maxRate: number, expo = 0) => {
  const x = clamp1(s);
  return maxRate * ((1 - expo) * x + expo * x * x * x);
};
