/**
 * Lesson 1.5 (safety and law): every number the lesson, its question bank, its misconceptions, its glossary and its
 * workbook quote that `scripts/drone-facts.ts` does not print. Each block is labelled with the place that quotes it.
 *
 *   npx tsx scripts/lessons/1-5.ts
 *
 * Model: src/physics/energy.ts and src/physics/rotor.ts, the hypothetical craft of src/data/craft.ts (their propMass and
 * maxRpm included). g = 9.81 m/s² (the lesson's rounding; drone-facts uses G0 = 9.80665, the same to 3 figures).
 * V_cell = 3.7 V nominal (facts F7.1). 1 ft·lbf = 1.355818 J (facts F11.5).
 */
import { CRAFT } from '../../src/data/craft.ts';
import { batteryEnergy } from '../../src/physics/energy.ts';
import { bladeKineticEnergy, tipSpeed } from '../../src/physics/rotor.ts';

const g = 9.81;
const V = 3.7;
const f = (x: number, d = 4) => Number(x.toPrecision(d));
const rpm2w = (n: number) => (2 * Math.PI * n) / 60;
const ke = (m: number, v: number) => 0.5 * m * v * v;
const wh = (s: number, mAh: number) => s * V * (mAh / 1000);
const vFor = (E: number, m: number) => Math.sqrt((2 * E) / m);

console.log('== the two model craft (lesson Explain, examples 1, 2; bank; workbook 01, 02, 05, 07) ==');
const table: Record<string, unknown> = {};
for (const id of ['micro', 'sport'] as const) {
  const c = CRAFT[id];
  const w = rpm2w(c.maxRpm);
  const E = batteryEnergy(c.cells, c.mAh, V);
  const prop = bladeKineticEnergy(c.propMass, c.propDiameter, w);
  table[id] = {
    'mass kg': c.mass,
    'KE 10 m/s, J': f(ke(c.mass, 10)),
    'KE 20 m/s, J': f(ke(c.mass, 20)),
    'PE at 10 m, J': f(c.mass * g * 10),
    'battery Wh': f(wh(c.cells, c.mAh)),
    'battery J': f(E, 6),
    'battery / KE at 20 m/s': f(E / ke(c.mass, 20)),
    'battery as a lift height, m': f(E / (c.mass * g)),
    'battery / one propeller': f(E / prop),
    'ω at full rpm, rad/s': f(w),
    'tip at full rpm, m/s': f(tipSpeed(c.propDiameter, w)),
    'tip at full rpm, km/h': f(tipSpeed(c.propDiameter, w) * 3.6),
    'tip at half rpm, m/s': f(tipSpeed(c.propDiameter, w / 2)),
    'prop rod energy full, J': f(prop),
    'prop rod energy half rpm, J': f(bladeKineticEnergy(c.propMass, c.propDiameter, w / 2)),
  };
}
console.table(table);

console.log('\n== mistakes (bank Q-1.5-kinetic-sport, Q-1.5-battery-joules, Q-1.5-tip-speed) ==');
const sp = CRAFT.sport;
const wS = rpm2w(sp.maxRpm);
console.log('KE 20 m/s sport: no ½', 0.25 * 400, '| grams', 0.5 * 250 * 400, '| v not squared', 0.5 * 0.25 * 20);
console.log('4S 650 battery: S forgotten', f(V * 0.65 * 3600, 5), '| mAh not converted', 4 * V * 650 * 3600, '| in Wh', f(wh(4, 650)));
console.log('tip sport: diameter as radius', f(sp.propDiameter * wS), '| rpm as ω', f((sp.maxRpm * sp.propDiameter) / 2), '| rev/s without 2π', f(((sp.maxRpm / 60) * sp.propDiameter) / 2));

console.log('\n== mAh is not energy (example 3; bank Q-1.5-mah-not-energy; workbook 02, 04; misconceptions) ==');
for (const [s, mAh] of [[1, 300], [1, 650], [4, 650], [1, 1500], [2, 1000], [6, 550]] as const) {
  console.log(`${s}S ${mAh} mAh: ${f(wh(s, mAh))} Wh = ${f(wh(s, mAh) * 3600, 5)} J`);
}

console.log("\n== regulators' lines (lesson step-thresholds; bank Q-1.5-threshold-speed; workbook 08, 10) ==");
const FT = 1.355818;
for (const [k, E] of [['US category 2, 11 ft·lbf', 11 * FT], ['US category 3, 25 ft·lbf', 25 * FT], ['EU registration, 80 J', 80]] as const) {
  console.log(`${k}: ${f(E)} J; sport reaches it at ${f(vFor(E, sp.mass))} m/s, micro at ${f(vFor(E, CRAFT.micro.mass))} m/s`);
}
console.log('80 J, sport, mistakes: no ½', f(Math.sqrt(80 / 0.25)), '| no square root', (2 * 80) / 0.25, '| grams', f(Math.sqrt(160 / 250)));
console.log('sport KE at 25 and 30 m/s:', ke(0.25, 25), ke(0.25, 30));
console.log('a 600 g craft (workbook 08): KE at 30 m/s', ke(0.6, 30), 'J; speed for 80 J', f(vFor(80, 0.6)), 'm/s');

console.log('\n== round 2: charging, landing, new situations ==');
// 1C in amps = mAh / 1000 (facts F12.2): lesson, example 4, bank Q-1.5-charge-current, Q-1.5-charge-order
for (const mAh of [300, 650, 1300, 1500]) console.log(`1C for ${mAh} mAh: ${mAh / 1000} A`);
console.log('1300 mAh mistakes: mA as A', 1300, '| times 3S', f(3 * 1.3), '| C-rate confusion 2C', 2.6);
// pack voltages (F7.1 4.20 full, F12.16 3.8 storage, F14.1/F14.3 3.5 landing under load)
for (const s of [1, 3, 4]) console.log(`${s}S: full ${f(4.2 * s)} V, storage ${f(3.8 * s)} V, land at ${f(3.5 * s)} V, nominal ${f(3.7 * s)} V, limit ${f(3.0 * s)} V`);
// bank Q-1.5-landing-voltage: 4S reading 14.4 V in flight → per cell
console.log('4S 14.4 V per cell:', f(14.4 / 4), '| 4S 13.6 V per cell:', f(13.6 / 4));
// bank Q-1.5-tip-speed: a 5-inch (127 mm) prop at 25 000 rpm
{
  const D = 5 * 0.0254;
  const w = rpm2w(25000);
  console.log('5-inch at 25000 rpm: ω', f(w), 'tip', f(tipSpeed(D, w)), 'm/s =', f(tipSpeed(D, w) * 3.6), 'km/h | D as radius', f(D * w), '| rpm as ω', f((25000 * D) / 2), '| no 2π', f(((25000 / 60) * D) / 2));
}
// bank Q-1.5-threshold-speed: a 400 g craft and 80 J
console.log('400 g, 80 J: v', f(vFor(80, 0.4)), '| no ½', f(Math.sqrt(80 / 0.4)), '| no sqrt', (2 * 80) / 0.4, '| grams', f(Math.sqrt(160 / 400)));
// bank Q-1.5-eu-capability: a 230 g craft, planned 5 m/s, maximum 30 m/s
console.log('230 g: KE at 5 m/s', f(ke(0.23, 5)), 'J, at 30 m/s', f(ke(0.23, 30)), 'J');
// EASA example (F17.5): 1 kg at 45 km/h, and the speed at which 1 kg reaches 80 J
console.log('1 kg at 45 km/h:', f(ke(1, 45 / 3.6)), 'J; 1 kg reaches 80 J at', f(vFor(80, 1)), 'm/s =', f(vFor(80, 1) * 3.6), 'km/h');
// F17.3: a privately built A1 craft under 250 g and 19 m/s; at 249 g and 19 m/s
console.log('249 g at 19 m/s:', f(ke(0.249, 19)), 'J');
// example 5: the sport craft at an assumed maximum of 30 m/s; 249 g at 30 m/s
console.log('sport at 30 m/s', ke(0.25, 30), 'J; 249 g at 30 m/s', f(ke(0.249, 30)), 'J');
// US category 1: 0.55 lb in grams (F11.5, F11.6)
console.log('0.55 lb =', f(0.55 * 453.5924), 'g');
// workbook 01: a fall while flying at 10 m/s from 10 m
console.log('micro PE(10 m) + KE(10 m/s):', f(CRAFT.micro.mass * g * 10 + ke(CRAFT.micro.mass, 10)), 'J');
// the log axis: one grid square = ×10; 4S → 1S moves the bar back by log10(4) squares; battery vs kinetic at 20 m/s
console.log('log10(4) =', f(Math.log10(4), 3), '| log10(34632/50) =', f(Math.log10(34632 / 50), 3));
// explore step 2: how much each bar changes from micro to sport (same speed and height)
{
  const m = CRAFT.micro, s = CRAFT.sport;
  const pr = (c: typeof m) => bladeKineticEnergy(c.propMass, c.propDiameter, rpm2w(c.maxRpm));
  console.log('sport / micro: kinetic', f(s.mass / m.mass, 3), '| potential', f(s.mass / m.mass, 3), '| battery', f(batteryEnergy(s.cells, s.mAh, V) / batteryEnergy(m.cells, m.mAh, V), 3), '| propeller', f(pr(s) / pr(m), 3));
}

console.log('\n== the EnergyRisk task battery-vs-kinetic (KE = battery / 1000) ==');
for (const id of ['micro', 'sport'] as const) {
  const c = CRAFT[id];
  console.log(id, f(vFor(batteryEnergy(c.cells, c.mAh, V) / 1000, c.mass)), 'm/s');
}
console.log('KE sport / micro at the same speed:', f(0.25 / 0.03, 3));
