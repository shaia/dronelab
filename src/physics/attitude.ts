/**
 * MODEL SPECIFICATION — attitude as a unit quaternion
 *
 * System: the orientation of the body frame (FRD) relative to the world frame (NED), as a unit quaternion
 *   q = [w, x, y, z] that rotates body vectors into world vectors: v_world = q ⊗ v_body ⊗ q*.
 * Dynamics: q̇ = ½ q ⊗ [0, ω] for body angular rates ω = [p, q, r] (roll, pitch, yaw rates, rad/s, about body
 *   x, y, z). `integrate` takes one exact step for constant ω over dt (the exponential map).
 * Boundary: the quaternion is renormalised after every step.
 * Ignored: nothing physical; this is kinematics.
 * Valid when: always (no singularity, unlike Euler angles).
 * Failure modes: toEuler is singular at pitch ±90° (it clamps the asin argument); q and −q are the same attitude.
 */

import type { Vec3 } from '~/math/vec';

export type Quat = readonly [number, number, number, number];

export const IDENTITY: Quat = [1, 0, 0, 0];

export const qmul = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];

export const qconj = (q: Quat): Quat => [q[0], -q[1], -q[2], -q[3]];

export const qnorm = (q: Quat) => Math.hypot(q[0], q[1], q[2], q[3]);

export function qnormalize(q: Quat): Quat {
  const n = qnorm(q);
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** Rotates a body vector into the world frame. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  const r = qmul(qmul(q, [0, v[0], v[1], v[2]]), qconj(q));
  return [r[1], r[2], r[3]];
}

/** ZYX Euler angles (roll φ, pitch θ, yaw ψ) to a quaternion: q = q_z(ψ) ⊗ q_y(θ) ⊗ q_x(φ). */
export function fromEuler(roll: number, pitch: number, yaw: number): Quat {
  const [cf, sf] = [Math.cos(roll / 2), Math.sin(roll / 2)];
  const [ct, st] = [Math.cos(pitch / 2), Math.sin(pitch / 2)];
  const [cp, sp] = [Math.cos(yaw / 2), Math.sin(yaw / 2)];
  return [
    cp * ct * cf + sp * st * sf,
    cp * ct * sf - sp * st * cf,
    cp * st * cf + sp * ct * sf,
    sp * ct * cf - cp * st * sf,
  ];
}

/** A quaternion to ZYX Euler angles { roll, pitch, yaw } in radians. */
export function toEuler(q: Quat): { roll: number; pitch: number; yaw: number } {
  const [w, x, y, z] = q;
  const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
  const s = Math.max(-1, Math.min(1, 2 * (w * y - z * x)));
  const pitch = Math.asin(s);
  const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  return { roll, pitch, yaw };
}

/** One step of q̇ = ½ q ⊗ [0, ω] for body rates ω held constant over dt (exact for constant ω). */
export function integrate(q: Quat, omega: Vec3, dt: number): Quat {
  const rate = Math.hypot(omega[0], omega[1], omega[2]);
  if (rate * dt < 1e-12) return q;
  const half = (rate * dt) / 2;
  const s = Math.sin(half) / rate;
  const dq: Quat = [Math.cos(half), omega[0] * s, omega[1] * s, omega[2] * s];
  return qnormalize(qmul(q, dq));
}

/** q̇ = ½ q ⊗ [0, ω] (for use inside an ODE right-hand side). */
export const qdot = (q: Quat, omega: Vec3): Quat => {
  const d = qmul(q, [0, omega[0], omega[1], omega[2]]);
  return [d[0] / 2, d[1] / 2, d[2] / 2, d[3] / 2];
};
