/**
 * MODEL SPECIFICATION — frames and sign conventions (fixed once for the whole course)
 *
 * System: the coordinate frames every module, figure and lesson uses.
 *   World frame NED: x north, y east, z down. Altitude is −z.
 *   Body frame FRD: x forward (the nose), y right, z down (through the belly).
 *   Euler angles ZYX (yaw ψ about z, then pitch θ about the new y, then roll φ about the new x).
 *   Positive roll φ: right side down. Positive pitch θ: nose up. Positive yaw ψ: nose to the right, which is
 *   clockwise seen from above. A rotor spinning clockwise seen from above spins about +z_body.
 *   Thrust acts along −z_body (up when level).
 * Dynamics: none; rotation helpers only.
 * Boundary: none.
 * Ignored: Earth's rotation and curvature (a flat, non-rotating Earth).
 * Valid when: flights of kilometres and minutes, which is every flight in the course.
 * Failure modes: Euler angles are singular at θ = ±90° (gimbal lock, lesson 2.4); code that must pass through
 *   it uses quaternions (attitude.ts).
 *
 * On screen, a top view draws north (or the nose) up and east (or the right side) to the right: canvases stay LTR,
 * so screen x = y_world (east) and screen y = −x_world (north up).
 */

import type { Vec3 } from '~/math/vec';

export type Mat3 = readonly [Vec3, Vec3, Vec3];

/** Rotation matrix body → world for ZYX Euler angles: v_world = R · v_body. */
export function rotZYX(roll: number, pitch: number, yaw: number): Mat3 {
  const [cf, sf] = [Math.cos(roll), Math.sin(roll)];
  const [ct, st] = [Math.cos(pitch), Math.sin(pitch)];
  const [cp, sp] = [Math.cos(yaw), Math.sin(yaw)];
  return [
    [cp * ct, cp * st * sf - sp * cf, cp * st * cf + sp * sf],
    [sp * ct, sp * st * sf + cp * cf, sp * st * cf - cp * sf],
    [-st, ct * sf, ct * cf],
  ];
}

export const mulMatVec = (m: Mat3, v: Vec3): Vec3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

export const transpose = (m: Mat3): Mat3 => [
  [m[0][0], m[1][0], m[2][0]],
  [m[0][1], m[1][1], m[2][1]],
  [m[0][2], m[1][2], m[2][2]],
];

/** World NED (north, east) to screen offsets for a top view: right = east, up = north (screen y grows down). */
export const nedToScreen = (north: number, east: number): readonly [number, number] => [east, -north];
