/**
 * Prints the computed numbers of the course's model craft (src/data/craft.ts), so a lesson, a question or a workbook
 * solution quotes a number a command produced, never one typed from memory (CLAUDE.md, "Recompute, don't proof-read").
 *
 *   npx tsx scripts/drone-facts.ts            # every craft
 *   npx tsx scripts/drone-facts.ts micro      # one craft
 *
 * Values are SI; g = 9.80665 m/s² in code (lessons that round to 9.81 say so and recompute with it).
 * Battery energy uses the nominal cell voltage passed as VCELL below, which must match the facts file.
 */

import { CRAFT, armOf, type CraftId } from '../src/data/craft.ts';
import { G0, nToGramsForce, radSToRpm } from '../src/physics/constants.ts';
import { batteryEnergy, equivalentDropHeight, kineticEnergy } from '../src/physics/energy.ts';
import { hoverThrottle, makeQuad, mix, thrustToWeight, wrench } from '../src/physics/quad.ts';
import { bladeKineticEnergy, tipSpeed } from '../src/physics/rotor.ts';

/** nominal LiPo cell voltage, V (facts file, F7) */
const VCELL = 3.7;

const want = process.argv[2] as CraftId | undefined;
const ids = (want ? [want] : (Object.keys(CRAFT) as CraftId[])).filter((id) => id in CRAFT);
const f = (x: number, d = 4) => Number(x.toPrecision(d));

for (const id of ids) {
  const c = CRAFT[id];
  const geom = makeQuad(c.layout, armOf(c));
  const weight = c.mass * G0;
  const hover = hoverThrottle(c.mass, c.maxThrustPerMotor, G0);
  const tw = thrustToWeight(c.mass, c.maxThrustPerMotor, G0);
  const hoverPerMotor = weight / 4;
  const E = batteryEnergy(c.cells, c.mAh, VCELL);
  // the mixer at hover with a small roll command, to quote which motors change
  const rollCmd = mix({ throttle: hover, roll: 0.2, pitch: 0, yaw: 0 }, geom);
  const rollW = wrench(rollCmd.motors.map((u) => u * c.maxThrustPerMotor), geom, c.kappa);
  const yawCmd = mix({ throttle: hover, roll: 0, pitch: 0, yaw: 0.2 }, geom);
  const yawW = wrench(yawCmd.motors.map((u) => u * c.maxThrustPerMotor), geom, c.kappa);
  console.log(`\n== ${c.name} (${id}) ==`);
  console.table({
    'mass, kg': c.mass,
    'weight, N': f(weight),
    'frame diagonal, mm': c.diagonal * 1000,
    'arm (centre to motor), mm': f(armOf(c) * 1000),
    'prop diameter, mm': f(c.propDiameter * 1000),
    'max thrust per motor, N': c.maxThrustPerMotor,
    'max thrust per motor, gf': f(nToGramsForce(c.maxThrustPerMotor)),
    'total max thrust, N': f(4 * c.maxThrustPerMotor),
    'thrust-to-weight': f(tw),
    'hover throttle (fraction of max thrust)': f(hover),
    'hover thrust per motor, N': f(hoverPerMotor),
    'hover thrust per motor, gf': f(nToGramsForce(hoverPerMotor)),
    'roll 0.2 at hover: motors FL FR RR RL': rollCmd.motors.map((u) => f(u, 3)).join(' '),
    'roll 0.2 at hover: roll torque, mN·m': f(rollW.tauRoll * 1000),
    'yaw 0.2 at hover: motors FL FR RR RL': yawCmd.motors.map((u) => f(u, 3)).join(' '),
    'yaw 0.2 at hover: yaw torque, mN·m': f(yawW.tauYaw * 1000),
    'battery': `${c.cells}S ${c.mAh} mAh`,
    'battery energy at nominal voltage, Wh': f(E / 3600),
    'battery energy, J': f(E),
    'craft at 10 m/s: kinetic energy, J': f(kineticEnergy(c.mass, 10)),
    'craft at 20 m/s: kinetic energy, J': f(kineticEnergy(c.mass, 20)),
    'battery energy as a drop height for the craft, m': f(equivalentDropHeight(E, c.mass)),
    'one propeller: mass, g / full-throttle rpm': `${c.propMass * 1000} g / ${c.maxRpm}`,
    'one propeller at full rpm: rod-model energy (upper bound), J': f(bladeKineticEnergy(c.propMass, c.propDiameter, (c.maxRpm * 2 * Math.PI) / 60)),
    'tip speed at full rpm, m/s': f(tipSpeed(c.propDiameter, (c.maxRpm * 2 * Math.PI) / 60)),
  });
  for (const rpm of [10_000, 20_000, 30_000]) {
    const w = (rpm * 2 * Math.PI) / 60;
    console.log(`  tip speed at ${rpm} rpm: ${f(tipSpeed(c.propDiameter, w))} m/s (ω = ${f(w)} rad/s = ${f(radSToRpm(w))} rpm)`);
  }
}
