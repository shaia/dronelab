/**
 * MODEL SPECIFICATION — a single rotor, static model
 *
 * System: one fixed-pitch propeller spinning at angular speed ω (rad/s) in still air.
 * Dynamics: none (steady state). Thrust T = k_T ω², reaction torque Q = k_Q ω²; tip speed v_tip = ω·D/2;
 *   the blade treated as a thin uniform rod of mass m and length D spinning about its centre, so its moment of
 *   inertia is m D²/12 and its kinetic energy ½ I ω².
 * Boundary: ω ≥ 0.
 * Ignored: inflow from forward flight or climb, blade flex, compressibility, the actual blade planform (a real
 *   propeller's mass sits closer to the hub than a uniform rod's, so the rod overestimates I by a modest factor).
 * Valid when: hover in still air at tip speeds well below the speed of sound.
 * Failure modes: k_T and k_Q are not constants in climb, descent or fast forward flight (chapter 2.6).
 */

export const thrust = (kT: number, omega: number) => kT * omega * omega;
export const torque = (kQ: number, omega: number) => kQ * omega * omega;

/** Tip speed, m/s, of a propeller of diameter D (m) at angular speed ω (rad/s). */
export const tipSpeed = (diameter: number, omega: number) => (omega * diameter) / 2;

/** Moment of inertia of a thin uniform rod of mass m (kg) and length D (m) about its centre. */
export const rodInertia = (mass: number, length: number) => (mass * length * length) / 12;

/** Kinetic energy, J, of a propeller modelled as a thin uniform rod. */
export const bladeKineticEnergy = (mass: number, diameter: number, omega: number) => 0.5 * rodInertia(mass, diameter) * omega * omega;
