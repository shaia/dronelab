/**
 * MODEL SPECIFICATION — fixed-step integrators for state vectors
 *
 * System: y' = f(t, y) for a flat state vector y ∈ ℝⁿ.
 * Dynamics: classical fourth-order Runge–Kutta (rk4Step) and forward Euler (eulerStep, for comparison in lessons).
 * Boundary: none; the caller applies constraints (ground contact, quaternion normalisation) after each step.
 * Ignored: adaptive step control; error estimates.
 * Valid when: dt is small against the fastest time constant of f (a figure uses dt ≤ 1/240 s against a rate-loop
 *   lag of tens of milliseconds).
 * Failure modes: a stiff f with too large a dt diverges; a constraint applied inside f instead of after the step
 *   breaks the fourth-order accuracy.
 */

export type Deriv = (t: number, y: readonly number[]) => number[];

const axpy = (y: readonly number[], k: readonly number[], h: number) => y.map((v, i) => v + h * k[i]!);

export function rk4Step(f: Deriv, t: number, y: readonly number[], dt: number): number[] {
  const k1 = f(t, y);
  const k2 = f(t + dt / 2, axpy(y, k1, dt / 2));
  const k3 = f(t + dt / 2, axpy(y, k2, dt / 2));
  const k4 = f(t + dt, axpy(y, k3, dt));
  return y.map((v, i) => v + (dt / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!));
}

export function eulerStep(f: Deriv, t: number, y: readonly number[], dt: number): number[] {
  return axpy(y, f(t, y), dt);
}
