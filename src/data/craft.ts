/**
 * The course's model craft: round-number, HYPOTHETICAL quadcopters that the figures, lessons and question banks share,
 * so a number quoted in a lesson is the number a figure shows. They are not real products and a lesson never presents
 * them as such ("רחפן לדוגמה"). Typical real values for a class come from the facts file (.claude/sources), never
 * from here.
 *
 * `scripts/drone-facts.ts` prints every derived number (hover throttle, thrust-to-weight, …) from these values.
 */

import type { Layout } from '~/physics/quad';

export interface Craft {
  id: CraftId;
  /** Hebrew name, as lessons write it */
  name: string;
  layout: Layout;
  /** all-up mass, kg */
  mass: number;
  /** motor-to-motor diagonal, m (the "frame size") */
  diagonal: number;
  /** maximum thrust of one motor with its propeller, N */
  maxThrustPerMotor: number;
  /** a rotor's torque-to-thrust ratio Q/T, m */
  kappa: number;
  /** propeller diameter, m */
  propDiameter: number;
  /** mass of one propeller, kg, and its speed at full throttle, rpm (hypothetical, for the energy comparison) */
  propMass: number;
  maxRpm: number;
  /** battery: cells in series and capacity */
  cells: number;
  mAh: number;
}

export type CraftId = 'micro' | 'sport';

export const CRAFT: Record<CraftId, Craft> = {
  micro: {
    id: 'micro',
    name: 'הרחפן הזעיר לדוגמה',
    layout: 'x',
    mass: 0.03,
    diagonal: 0.065,
    maxThrustPerMotor: 0.15,
    kappa: 0.01,
    propDiameter: 0.031,
    propMass: 0.0003,
    maxRpm: 30_000,
    cells: 1,
    mAh: 300,
  },
  sport: {
    id: 'sport',
    name: 'רחפן הספורט לדוגמה',
    layout: 'x',
    mass: 0.25,
    diagonal: 0.15,
    maxThrustPerMotor: 3,
    kappa: 0.015,
    propDiameter: 0.0889,
    propMass: 0.003,
    maxRpm: 30_000,
    cells: 4,
    mAh: 650,
  },
};

/** centre-to-motor distance of a craft, m */
export const armOf = (c: Craft) => c.diagonal / 2;
