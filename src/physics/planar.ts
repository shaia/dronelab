/**
 * MODEL SPECIFICATION — a quad seen from behind (the roll plane), driven open-loop by two thrusts
 *
 * System: a rigid body of mass m and moment of inertia I about the roll axis, with a left and a right thrust
 *   (each the sum of that side's two rotors) acting at ±l from the centre, in the vertical plane east–down.
 * Dynamics (frames.ts signs: positive roll φ = right side down; y east, z down):
 *   I φ̈ = l (T_L − T_R)
 *   m ÿ = (T_L + T_R) sin φ
 *   m z̈ = m g − (T_L + T_R) cos φ
 * Boundary: none (no ground); a lesson shows the first seconds only.
 * Ignored: the other two axes, drag, rotor dynamics; there is no controller (chapter 6 adds one).
 * Valid when: the craft moves only in this plane.
 * Failure modes: none numerically for short times; physically, an open-loop quad is unstable, which is the point.
 */

import { G0 } from './constants';
import { rk4Step } from './ode';

export interface PlanarParams {
  mass: number;
  /** moment of inertia about the roll axis, kg·m² */
  inertia: number;
  /** half the distance between the left and right thrust lines, m */
  arm: number;
  g?: number;
}

export interface PlanarState {
  t: number;
  y: number;
  z: number;
  vy: number;
  vz: number;
  roll: number;
  rollRate: number;
}

export const planarRest = (): PlanarState => ({ t: 0, y: 0, z: 0, vy: 0, vz: 0, roll: 0, rollRate: 0 });

export function planarAccel(s: Pick<PlanarState, 'roll'>, left: number, right: number, p: PlanarParams) {
  const g = p.g ?? G0;
  const T = left + right;
  return {
    ay: (T * Math.sin(s.roll)) / p.mass,
    az: g - (T * Math.cos(s.roll)) / p.mass,
    rollAcc: (p.arm * (left - right)) / p.inertia,
  };
}

export function planarStep(s: PlanarState, left: number, right: number, p: PlanarParams, dt: number): PlanarState {
  const f = (_t: number, y: readonly number[]) => {
    const a = planarAccel({ roll: y[4]! }, left, right, p);
    return [y[2]!, y[3]!, a.ay, a.az, y[5]!, a.rollAcc];
  };
  const y = rk4Step(f, s.t, [s.y, s.z, s.vy, s.vz, s.roll, s.rollRate], dt);
  return { t: s.t + dt, y: y[0]!, z: y[1]!, vy: y[2]!, vz: y[3]!, roll: y[4]!, rollRate: y[5]! };
}
