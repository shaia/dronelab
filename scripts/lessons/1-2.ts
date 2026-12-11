/**
 * Numbers of lesson 1.2 (the anatomy of a drone) that scripts/drone-facts.ts does not print: size conversions,
 * motor spacing and propeller clearance in an X layout, and battery voltages from the cell count.
 *
 *   npx tsx scripts/lessons/1-2.ts
 *
 * Sizes come from src/data/craft.ts, the inch from src/physics/constants.ts (a definition). Per-cell voltages are
 * from the facts file: F7.1 (3.7 V nominal, 4.20 V full). Motor code AABB = stator width and height in mm (F4.7).
 * In an X layout the motors sit at the corners of a square whose diagonal is the frame size, so adjacent motors are
 * diagonal/√2 apart, and two adjacent propellers of diameter D leave a gap of (side − D) between their blade tips.
 */
import { CRAFT } from '../../src/data/craft.ts';
import { INCH } from '../../src/physics/constants.ts';

const VNOM = 3.7;
const VFULL = 4.2;
const r = (x: number, d = 2) => Number(x.toFixed(d));
const inToMm = (inch: number) => inch * INCH * 1000;
const mmToIn = (mm: number) => mm / 1000 / INCH;
const side = (diagMm: number) => diagMm / Math.SQRT2;

console.log('== sizes of the model craft (X layout) ==');
for (const id of ['micro', 'sport'] as const) {
  const c = CRAFT[id];
  const diag = c.diagonal * 1000;
  const s = side(diag);
  const D = c.propDiameter * 1000;
  console.table({
    'frame diagonal, mm': diag,
    'centre to motor, mm': diag / 2,
    'adjacent motors (diagonal/√2), mm': r(s),
    'diagonal × √2 (wrong way), mm': r(diag * Math.SQRT2),
    'prop diameter, mm': r(D),
    'prop diameter, in': r(mmToIn(D)),
    'prop radius, mm': r(D / 2),
    'tip gap (side − D), mm': r(s - D),
    'wrong: diagonal − D, mm': r(diag - D),
    'wrong: side − D/2, mm': r(s - D / 2),
    'wrong: inches read as cm, side − 10·D_in, mm': r(s - mmToIn(D) * 10),
    'largest prop below the spacing, in': r(mmToIn(s), 3),
    'a 5-inch prop: side − 127 mm, mm': r(s - inToMm(5)),
  });
}

console.log('\n== conversions ==');
console.table({
  '3.5 in, mm': r(inToMm(3.5)),
  '3.5 in, cm': r(inToMm(3.5) / 10),
  '3.5 in read as cm, mm': 35,
  '5 in, mm': r(inToMm(5)),
  '31 mm, in': r(mmToIn(31)),
});

console.log('\n== motor codes (AABB: stator width, height in mm) ==');
for (const code of ['2306', '1404']) console.log(`  ${code}: ${Number(code.slice(0, 2))} mm wide, ${Number(code.slice(2))} mm high`);

console.log('\n== cells in series (3.7 V nominal, 4.20 V full per cell) ==');
for (const n of [1, 4, 6]) console.log(`  ${n}S: nominal ${r(n * VNOM)} V, full ${r(n * VFULL)} V`);
console.log(`  full / nominal per cell: ${r(VFULL / VNOM)}`);
console.log(`  wrong: 3.7 V shared among 4 cells: ${r(VNOM / 4, 3)} V`);
console.log(`  6S full 25.2 V: / 4.20 = ${r(25.2 / VFULL)} cells; / 3.7 = ${r(25.2 / VNOM)} (wrong: nominal used); × 4.20 = ${r(25.2 * VFULL)} (wrong: multiplied)`);
console.log(`  a 4S pack at 16.4 V: ${r(16.4 / 4)} V per cell`);
