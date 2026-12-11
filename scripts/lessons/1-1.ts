/**
 * Numbers of lesson 1.1 (kinds of drone) that scripts/drone-facts.ts does not print.
 *
 *   npx tsx scripts/lessons/1-1.ts
 *
 * The DroneTypes figure's craft (src/sims/dronetypes-model.ts) is an example, not a product: mass 1 kg, wing lift ∝ v²
 * at a fixed angle, equal to the weight at 12 m/s, stall ignored; a VTOL's wing takes min(1, (v/12)²) of the weight.
 * Prose rounds g to 9.81 m/s²; the figure computes with G0 = 9.80665, so both are printed: a value the learner reads
 * off the figure is quoted as the figure shows it. The two course craft (0.03 kg and 0.25 kg) are from
 * scripts/drone-facts.ts. Kinetic energy is ½mv².
 */
import { G0 } from '../../src/physics/constants';
import { liftSplit, readouts, V_BALANCE, EXAMPLE_MASS, AIRSPEED_MAX, noMarks } from '../../src/sims/dronetypes-model';
import type { DroneClassId } from '../../src/data/drone-classes';

const g = 9.81;
const W = EXAMPLE_MASS * g;
const r3 = (x: number) => Number(x.toPrecision(3));
/** the figure's own read-outs for a type at an airspeed */
const fig = (type: DroneClassId, airspeed: number) => readouts({ view: 'forces', type, airspeed, mission: 'survey-hover', marks: noMarks(), pick: null });

console.log('== the figure craft');
console.log('mass kg', EXAMPLE_MASS, '| weight N: g=9.81 →', r3(W), ', figure (G0) →', r3(fig('multirotor', 0).weight), '| V_BALANCE', V_BALANCE, 'm/s =', r3(V_BALANCE * 3.6), 'km/h | slider max', AIRSPEED_MAX);
for (const v of [0, 3, 6, 9, 12, 15, 18]) {
  const f = liftSplit('fixed-wing', v);
  const t = liftSplit('vtol', v);
  const fw = fig('fixed-wing', v);
  const fv = fig('vtol', v);
  console.log(
    `v ${v}: wing share ${r3(f.wing)} | fixed wing lift: g=9.81 ${r3(f.wing * W)} N, figure ${r3(fw.wing)} N, ratio ${r3(fw.ratio)}, holds ${fw.holds}` +
      ` | vtol: g=9.81 wing ${r3(t.wing * W)} rotor ${r3(t.rotor * W)} N, figure wing ${r3(fv.wing)} rotor ${r3(fv.rotor)} N`,
  );
}
console.log('multirotor at 0 m/s, figure: rotor', r3(fig('multirotor', 0).rotor), 'N, holds', fig('multirotor', 0).holds);
console.log('half the weight at', r3(V_BALANCE / Math.SQRT2), 'm/s (linear guess', V_BALANCE / 2, ')');
console.log('vtol at 9 m/s: rotor share', r3(1 - (9 / 12) ** 2), ', wing share', r3((9 / 12) ** 2));
console.log('1.5 × the weight needs', r3(12 * Math.sqrt(1.5)), 'm/s');

console.log('== Q-1.1-half-speed-lift: a 2 kg craft whose wing holds its weight at 14 m/s; lift at 7 m/s');
const W2 = 2 * g;
console.log('weight', r3(W2), 'N; lift at 7 m/s', r3((7 / 14) ** 2 * W2), 'N; linear guess', r3(0.5 * W2), 'N; unchanged', r3(W2));

console.log('== Q-1.1-rotor-share-speed: figure VTOL, rotors carry 36 % → wing 64 %');
console.log('answer', r3(12 * Math.sqrt(0.64)), 'm/s; linear in the wing share', r3(12 * 0.64), '; linear in the rotor share', r3(12 * 0.36),
  '; root of the rotor share', r3(12 * Math.sqrt(0.36)), '; squared instead of root', r3(12 * 0.64 ** 2));
console.log('check: wing share at 9.6 m/s', r3((9.6 / 12) ** 2), ', figure rotor', r3(fig('vtol', 9.6).rotor), 'N of', r3(fig('vtol', 9.6).weight));

console.log('== kinetic energy ½mv²');
for (const [name, m] of [['micro', 0.03], ['sport', 0.25], ['figure', 1]] as const) {
  console.log(`${name} m ${m} kg: 10 m/s ${r3(0.5 * m * 100)} J, 15 m/s ${r3(0.5 * m * 225)} J; weight ${r3(m * g)} N`);
}
console.log('mass ratios sport/micro', r3(0.25 / 0.03), ', figure/micro', r3(1 / 0.03));
console.log('Q-1.1-toy-energy (sport at 15 m/s):', 0.5 * 0.25 * 225, 'J; without ½', 0.25 * 225, '; mass in grams', 0.5 * 250 * 225, '; v not squared', 0.5 * 0.25 * 15);
console.log('G0 used by the figure', G0);
