/**
 * MODEL SPECIFICATION — quadrotor geometry, wrench and mixer
 *
 * System: four rotors on a rigid frame, in an X or a plus layout, each producing a thrust T_i along −z_body and a
 *   reaction torque on the frame about z_body. Rotors are named by position (FR, RR, RL, FL for X; F, R, B, L for
 *   plus), never by a firmware's motor number: firmware numbering is a convention a lesson takes from the facts file.
 * Dynamics: none; maps between the four thrusts and the wrench (total thrust T, roll torque τx, pitch torque τy,
 *   yaw torque τz) in the body frame (frames.ts):
 *     T  = Σ T_i
 *     τx = Σ −y_i T_i            (more thrust on the left (y < 0) rolls right side down: positive roll)
 *     τy = Σ  x_i T_i            (more thrust at the front lifts the nose: positive pitch)
 *     τz = Σ −s_i κ T_i          (s_i = +1 for a rotor spinning clockwise seen from above; its reaction torque on
 *                                 the frame is the other way, so the frame yaws counter-clockwise: negative)
 *   κ = Q/T is the rotor's torque-to-thrust ratio (m), both ∝ ω² (rotor.ts), so their ratio is a constant.
 *   The mixer turns normalised commands (throttle ∈ [0, 1], roll, pitch, yaw ∈ [−1, 1]) into motor commands
 *   u_i = throttle + roll·a_i + pitch·b_i + yaw·c_i with a_i = −sign(y_i), b_i = sign(x_i), c_i = −s_i (each scaled
 *   by `authority`), clipped to [0, 1]. A motor command is the fraction of that motor's maximum thrust.
 * Boundary: commands are clipped to [0, 1]; `saturated` reports which motors hit a limit.
 * Ignored: rotor inflow interaction, frame flex, gyroscopic torques of the rotors, motor dynamics (the command is
 *   the thrust, instantly), the real ESC throttle-to-thrust curve (chapter 6.6 linearises it).
 * Valid when: hover and moderate manoeuvres, rigid frame, all rotors in one plane through the centre of mass.
 * Failure modes: a centre of mass off the rotor plane's centre makes pure commands couple; saturation removes
 *   authority on some axes (the mixer reports it but does not prioritise; chapter 6.6 does).
 */

export type Layout = 'x' | 'plus';
export type RotorName = 'FR' | 'RR' | 'RL' | 'FL' | 'F' | 'R' | 'B' | 'L';

export interface Rotor {
  name: RotorName;
  /** position in the body frame, m: x forward, y right */
  x: number;
  y: number;
  /** +1 clockwise seen from above, −1 counter-clockwise */
  spin: 1 | -1;
}

export interface QuadGeometry {
  layout: Layout;
  /** distance from the centre to each motor axis, m */
  arm: number;
  rotors: readonly Rotor[];
}

/**
 * Builds a quad. `spinFirst` is the spin of the front-left rotor (X) or the front rotor (plus); the spin alternates
 * around the frame, so diagonal (X) or opposite (plus) rotors spin the same way. Passing −1 reverses every rotor.
 */
export function makeQuad(layout: Layout, arm: number, spinFirst: 1 | -1 = 1): QuadGeometry {
  if (layout === 'x') {
    const d = arm / Math.SQRT2;
    const s = spinFirst;
    const rotors: Rotor[] = [
      { name: 'FL', x: d, y: -d, spin: s },
      { name: 'FR', x: d, y: d, spin: (-s) as 1 | -1 },
      { name: 'RR', x: -d, y: d, spin: s },
      { name: 'RL', x: -d, y: -d, spin: (-s) as 1 | -1 },
    ];
    return { layout, arm, rotors };
  }
  const s = spinFirst;
  const rotors: Rotor[] = [
    { name: 'F', x: arm, y: 0, spin: s },
    { name: 'R', x: 0, y: arm, spin: (-s) as 1 | -1 },
    { name: 'B', x: -arm, y: 0, spin: s },
    { name: 'L', x: 0, y: -arm, spin: (-s) as 1 | -1 },
  ];
  return { layout, arm, rotors };
}

export interface Wrench {
  /** total thrust, N (along −z_body) */
  T: number;
  /** roll torque, N·m (positive: right side down) */
  tauRoll: number;
  /** pitch torque, N·m (positive: nose up) */
  tauPitch: number;
  /** yaw torque, N·m (positive: nose right, clockwise seen from above) */
  tauYaw: number;
}

/** The wrench of four thrusts (N), in the order of geom.rotors. kappa = Q/T in metres. */
export function wrench(thrusts: readonly number[], geom: QuadGeometry, kappa: number): Wrench {
  let T = 0;
  let tauRoll = 0;
  let tauPitch = 0;
  let tauYaw = 0;
  geom.rotors.forEach((r, i) => {
    const t = thrusts[i]!;
    T += t;
    tauRoll += -r.y * t;
    tauPitch += r.x * t;
    tauYaw += -r.spin * kappa * t;
  });
  return { T, tauRoll, tauPitch, tauYaw };
}

/** The 4×4 allocation matrix A with [T, τx, τy, τz]ᵀ = A · [T_1 … T_4]ᵀ. */
export function allocationMatrix(geom: QuadGeometry, kappa: number): number[][] {
  return [
    geom.rotors.map(() => 1),
    geom.rotors.map((r) => -r.y),
    geom.rotors.map((r) => r.x),
    geom.rotors.map((r) => -r.spin * kappa),
  ];
}

/** Solves A·x = b for a small square system by Gaussian elimination with partial pivoting. */
export function solve(A: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    if (Math.abs(M[p]![c]!) < 1e-14) throw new Error('allocation matrix is singular');
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}

/** The four thrusts that produce a wanted wrench (the inverse of `wrench`). */
export function thrustsFor(w: Wrench, geom: QuadGeometry, kappa: number): number[] {
  return solve(allocationMatrix(geom, kappa), [w.T, w.tauRoll, w.tauPitch, w.tauYaw]);
}

export interface MixInput {
  /** collective command, 0..1 */
  throttle: number;
  /** −1..1 each: positive roll = right side down, positive pitch = nose up, positive yaw = nose right */
  roll: number;
  pitch: number;
  yaw: number;
}

export interface MixOutput {
  /** motor commands 0..1 (fraction of each motor's maximum thrust), in the order of geom.rotors */
  motors: number[];
  /** the commands before clipping, to show what the mixer asked for */
  raw: number[];
  /** true for each motor whose raw command left [0, 1] */
  saturated: boolean[];
}

/**
 * The mixer: normalised commands to motor commands. `authority` scales the roll, pitch and yaw terms (a fraction of
 * full thrust per unit command).
 */
export function mix(cmd: MixInput, geom: QuadGeometry, authority = 0.25): MixOutput {
  const raw = geom.rotors.map(
    (r) => cmd.throttle + authority * (cmd.roll * -Math.sign(r.y) + cmd.pitch * Math.sign(r.x) + cmd.yaw * -r.spin),
  );
  const motors = raw.map((u) => Math.min(1, Math.max(0, u)));
  return { motors, raw, saturated: raw.map((u) => u < 0 || u > 1) };
}

/** Throttle fraction needed to hover: weight shared by n motors of maximum thrust tMax (N) each. */
export const hoverThrottle = (massKg: number, tMaxPerMotorN: number, g: number, n = 4) => (massKg * g) / (n * tMaxPerMotorN);

/** Thrust-to-weight ratio of n motors of maximum thrust tMax (N) each. */
export const thrustToWeight = (massKg: number, tMaxPerMotorN: number, g: number, n = 4) => (n * tMaxPerMotorN) / (massKg * g);
