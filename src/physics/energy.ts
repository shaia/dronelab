/**
 * MODEL SPECIFICATION — energies a pilot should be able to compare
 *
 * System: a battery pack, a moving or falling drone, a spinning propeller.
 * Dynamics: none. Battery energy E = n_cells · V_cell · capacity (Ah) · 3600 J/Wh; kinetic ½mv²; potential mgh;
 *   speed after a drop from h in vacuum √(2gh); the drop height with the same energy E/(mg).
 * Boundary: none.
 * Ignored: the voltage curve of a discharging cell (V_cell is a nominal average), the usable fraction of capacity,
 *   air drag on a falling drone (it makes the vacuum speed an upper bound), how energy turns into injury.
 * Valid when: order-of-magnitude comparisons; never a claim about harm on its own.
 * Failure modes: a stored-energy number is not a hazard number: a battery's chemical energy is released by fire,
 *   not by impact, and a lesson says so.
 */

import { G0, SECONDS_PER_HOUR } from './constants';

/** Stored energy of a pack, J. vCell is the nominal cell voltage, taken from the facts file by the caller. */
export const batteryEnergy = (cells: number, mAh: number, vCell: number) => cells * vCell * (mAh / 1000) * SECONDS_PER_HOUR;

export const kineticEnergy = (mass: number, speed: number) => 0.5 * mass * speed * speed;

export const potentialEnergy = (mass: number, height: number, g = G0) => mass * g * height;

/** Speed after falling h metres from rest, ignoring drag (an upper bound), m/s. */
export const dropSpeed = (height: number, g = G0) => Math.sqrt(2 * g * height);

/** The drop height that gives a mass the energy E, m. */
export const equivalentDropHeight = (energy: number, mass: number, g = G0) => energy / (mass * g);
