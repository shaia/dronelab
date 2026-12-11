/**
 * MODEL SPECIFICATION — a quadrotor in free flight with an idealised rate loop (chapter 1's simulator)
 *
 * System: a rigid quad of mass m in still air over flat ground, state = position (NED, m), velocity (m/s),
 *   attitude (quaternion, attitude.ts) and body rates ω = [p, q, r] (rad/s).
 * Dynamics:
 *   ṗ = v
 *   v̇ = g·ẑ + R(q)·(0, 0, −T)/m − c·v            (gravity, thrust along −z_body, linear drag with rate c, 1/s)
 *   q̇ = ½ q ⊗ [0, ω]
 *   ω̇ = (ω_cmd − ω)/τ                            (the IDEALISED RATE LOOP: body rates follow the commanded rates
 *                                                  through a first-order lag τ; chapter 2.5 replaces this with
 *                                                  I·ω̇ = τ − ω×Iω driven by quad.wrench, and chapter 6 builds
 *                                                  the loop that makes the lag true)
 *   T = throttle · T_max                          (throttle 0..1 is the fraction of total maximum thrust)
 *   Command modes (sticks.ts gives the stick values):
 *     rate (acro): ω_cmd = rate curve of the sticks; the attitude holds when the sticks are centred.
 *     angle (self-levelling): roll and pitch sticks set target angles φ_t = s_roll·maxAngle, θ_t = s_pitch·maxAngle;
 *       ω_cmd(roll, pitch) = k_angle·(target − current), using the ZYX angles (a small-angle law); yaw stays a rate.
 *   Integrated with RK4 (ode.ts) at a fixed step.
 * Boundary: the ground is z = 0 (altitude 0). On contact the craft stops: z is clamped to 0, vertical speed to ≥ 0
 *   upward. Unless the vertical part of the thrust, T·cos(tilt), beats the weight with the craft tilted less than 60°,
 *   it rests there: speed and rates zeroed, set level with its heading kept (it sits on its landing gear, or has
 *   crashed: a tilted touchdown stops instead of sliding).
 *   The quaternion is renormalised after each step.
 * Ignored: rotor dynamics, the real moment of inertia, aerodynamic drag's dependence on speed squared and on
 *   attitude, ground effect, wind (a constant wind can be added as a drift of the air), battery sag, crash damage.
 * Valid when: gentle flying for practising the sticks; it reproduces the feel of angle and rate modes, not the
 *   numbers of a particular quad.
 * Failure modes: angle mode's small-angle law misbehaves near ±90° of pitch (the targets are limited to maxAngle
 *   well below that); a dt above about τ/4 makes the lag stiff for RK4.
 */

import type { Vec3 } from '~/math/vec';
import { G0 } from './constants';
import { rk4Step } from './ode';
import { type Quat, IDENTITY, fromEuler, qdot, qnormalize, rotate, toEuler } from './attitude';

export interface FlightParams {
  /** mass, kg */
  mass: number;
  /** total maximum thrust of all motors, N */
  maxThrust: number;
  /** linear drag rate c, 1/s (velocity decays as e^(−ct) with no thrust tilt) */
  drag: number;
  /** rate-loop lag τ, s */
  rateTau: number;
  /** angle mode: maximum target angle, rad, and the gain k from angle error to commanded rate, 1/s */
  maxAngle: number;
  angleGain: number;
  g?: number;
}

export interface FlightState {
  t: number;
  /** NED position, m (altitude = −pos[2]) */
  pos: Vec3;
  vel: Vec3;
  q: Quat;
  /** body rates p, q, r, rad/s */
  omega: Vec3;
}

export type CommandMode = 'angle' | 'rate';

export interface FlightCommand {
  /** 0..1, the fraction of total maximum thrust */
  throttle: number;
  /** rate mode: commanded body rates (rad/s). angle mode: x and y are ignored and computed from `tilt`. */
  rates: Vec3;
  /** angle mode: stick roll and pitch in −1..1 (positive = right side down, nose up) */
  tilt?: readonly [number, number];
  mode: CommandMode;
  /** wind, m/s in NED: drag acts on the airspeed v − wind */
  wind?: Vec3;
}

/** cos of the largest tilt (60°) at which the craft can still lift off the ground */
export const MAX_TAKEOFF_COS_TILT = 0.5;

export const restState = (): FlightState => ({ t: 0, pos: [0, 0, 0], vel: [0, 0, 0], q: IDENTITY, omega: [0, 0, 0] });

/** The rate command the controller asks for: in angle mode, roll and pitch rates from the angle error. */
export function commandedRates(state: FlightState, cmd: FlightCommand, p: FlightParams): Vec3 {
  if (cmd.mode === 'rate') return cmd.rates;
  const { roll, pitch } = toEuler(state.q);
  const [sr, sp] = cmd.tilt ?? [0, 0];
  return [p.angleGain * (sr * p.maxAngle - roll), p.angleGain * (sp * p.maxAngle - pitch), cmd.rates[2]];
}

const pack = (s: FlightState): number[] => [...s.pos, ...s.vel, ...s.q, ...s.omega];
const unpack = (t: number, y: readonly number[]): FlightState => ({
  t,
  pos: [y[0]!, y[1]!, y[2]!],
  vel: [y[3]!, y[4]!, y[5]!],
  q: [y[6]!, y[7]!, y[8]!, y[9]!],
  omega: [y[10]!, y[11]!, y[12]!],
});

/** Advances the state by dt with RK4, then applies the ground constraint. */
export function step(state: FlightState, cmd: FlightCommand, p: FlightParams, dt: number): FlightState {
  const g = p.g ?? G0;
  const T = Math.min(1, Math.max(0, cmd.throttle)) * p.maxThrust;
  const wind = cmd.wind ?? [0, 0, 0];
  const omegaCmd = commandedRates(state, cmd, p);
  const f = (_t: number, y: readonly number[]): number[] => {
    const v: Vec3 = [y[3]!, y[4]!, y[5]!];
    const q: Quat = [y[6]!, y[7]!, y[8]!, y[9]!];
    const w: Vec3 = [y[10]!, y[11]!, y[12]!];
    const thrustWorld = rotate(q, [0, 0, -T / p.mass]);
    const a: Vec3 = [
      thrustWorld[0] - p.drag * (v[0] - wind[0]),
      thrustWorld[1] - p.drag * (v[1] - wind[1]),
      g + thrustWorld[2] - p.drag * (v[2] - wind[2]),
    ];
    const dq = qdot(q, w);
    return [v[0], v[1], v[2], a[0], a[1], a[2], dq[0], dq[1], dq[2], dq[3], (omegaCmd[0] - w[0]) / p.rateTau, (omegaCmd[1] - w[1]) / p.rateTau, (omegaCmd[2] - w[2]) / p.rateTau];
  };
  let next = unpack(state.t + dt, rk4Step(f, state.t, pack(state), dt));
  next = { ...next, q: qnormalize(next.q) };
  if (next.pos[2] >= 0) {
    // it leaves the ground only if the VERTICAL part of the thrust beats the weight and it is not tipped over;
    // anything else that touches the ground (a landing, a tilted crash) stops there
    const cosTilt = rotate(next.q, [0, 0, 1])[2];
    const lifting = cosTilt > MAX_TAKEOFF_COS_TILT && T * cosTilt > p.mass * g * (1 + 1e-9);
    const onGround = !lifting;
    // resting on its landing gear, the craft sits level and keeps only its heading
    const yaw = toEuler(next.q).yaw;
    next = {
      ...next,
      pos: [next.pos[0], next.pos[1], 0],
      vel: onGround ? [0, 0, 0] : [next.vel[0], next.vel[1], Math.min(0, next.vel[2])],
      omega: onGround ? [0, 0, 0] : next.omega,
      q: onGround ? fromEuler(0, 0, yaw) : next.q,
    };
  }
  return next;
}

/** Altitude, m (0 − z rather than −z, so the ground reads 0 and not −0). */
export const altitude = (s: FlightState) => 0 - s.pos[2];
export const groundSpeed = (s: FlightState) => Math.hypot(s.vel[0], s.vel[1]);
