/**
 * Chapter 1, review and exam banks (src/content/questions/ch1/review.yaml, exam.yaml) and the chapter summary: every
 * number they quote that `scripts/drone-facts.ts` and the lesson scripts (scripts/lessons/1-*.ts) do not print, with
 * the wrong values the banks list as `commonWrong`. Each block is labelled with the question that quotes it.
 *
 *   npx tsx scripts/lessons/ch1-review.ts
 *
 * Model: src/physics/quad.ts (geometry, wrench, mixer with authority 0.25), src/physics/energy.ts, the hypothetical
 * craft of src/data/craft.ts, and three more hypothetical craft that exist only in these questions (stated in each
 * prompt). g = 9.81 m/s² (the lessons' rounding), V_cell = 3.7 V nominal, 4.20 V full (facts F7.1), 3.8 V storage
 * (F12.16), 3.5 V landing in flight (F14.1, F14.2), 3.0 V lower limit (F7.5), 1 in = 25.4 mm (INCH).
 */
import { CRAFT } from '../../src/data/craft.ts';
import { INCH } from '../../src/physics/constants.ts';
import { batteryEnergy, kineticEnergy } from '../../src/physics/energy.ts';
import { makeQuad, mix, wrench } from '../../src/physics/quad.ts';

const g = 9.81;
const V = 3.7;
const f = (x: number, d = 4) => Number(x.toPrecision(d));
const mm = (inch: number) => (inch * INCH) / 0.001;
const wh = (s: number, mAh: number) => s * V * (mAh / 1000);
const mNm = (x: number) => f(x * 1000);

console.log('== review ==');

// Q-1-review-02: a prop labelled 4024-2 (F4.4: diameter 4.0 in, pitch 2.4 in, 2 blades)
console.log('R02 4024-2 diameter, mm:', f(mm(4.0)), '| 4.0 cm (inch as cm):', 40, '| radius:', f(mm(4.0) / 2), '| pitch as diameter:', f(mm(2.4)));

// Q-1-review-12: the sport craft (κ = 0.015 m, 3 N per motor, d = 53.0 mm) at hover, yaw command 0.3 (mode 2: left stick right)
{
  const c = CRAFT.sport;
  const q = makeQuad('x', c.diagonal / 2);
  const hov = (c.mass * g) / (4 * c.maxThrustPerMotor);
  const out = mix({ throttle: hov, roll: 0, pitch: 0, yaw: 0.3 }, q);
  const w = wrench(out.motors.map((u) => u * c.maxThrustPerMotor), q, c.kappa);
  console.log('R12', 'hover throttle', f(hov), '| motors FL FR RR RL', out.motors.map((u) => f(u, 3)).join(' '));
  console.log('R12', 'yaw torque, mN·m:', mNm(w.tauYaw), '| roll', mNm(w.tauRoll), '| pitch', mNm(w.tauPitch), '| T', f(w.T), 'N (W', f(c.mass * g), ')');
  // only the CCW diagonal speeds up, the CW diagonal is left at hover
  const one = q.rotors.map((r) => (hov + (r.spin === -1 ? 0.25 * 0.3 : 0)) * c.maxThrustPerMotor);
  const w1 = wrench(one, q, c.kappa);
  console.log('R12', 'one diagonal only: yaw', mNm(w1.tauYaw), 'mN·m, T', f(w1.T), 'N, extra', f(w1.T - c.mass * g), 'N');
  console.log('R12', 'roll distance 53.0 mm instead of κ:', mNm(4 * 0.25 * 0.3 * c.maxThrustPerMotor * (c.diagonal / 2 / Math.SQRT2)));
  console.log('R12', 'commands as newtons (×3 forgotten):', mNm(4 * 0.25 * 0.3 * c.kappa));
}

// Q-1-review-08: a 6S pack, land at 3.5 V per cell in flight
console.log('R08 6S: land', f(6 * 3.5), 'V | limit 3.0', f(6 * 3.0), '| nominal', f(6 * V), '| full', f(6 * 4.2), '| 4S assumed', f(4 * 3.5));

// Q-1-review-09: a 3S 850 mAh pack
console.log('R09 3S 850 mAh:', f(wh(3, 850)), 'Wh | S forgotten', f(wh(1, 850)), '| mAh as Ah', f(3 * V * 850), '| in J', f(batteryEnergy(3, 850, V), 5), '| at 4.2 V', f(3 * 4.2 * 0.85));

// Q-1-review-13: FL and FR ESC signal wires swapped; the micro craft at hover
{
  const c = CRAFT.micro;
  const q = makeQuad('x', c.diagonal / 2);
  const hov = (c.mass * g) / (4 * c.maxThrustPerMotor);
  const swap = (m: number[]) => [m[1]!, m[0]!, m[2]!, m[3]!]; // order FL FR RR RL: FL's output drives FR's motor and back
  for (const [k, cmd] of [['roll 0.2', { roll: 0.2, pitch: 0, yaw: 0 }], ['pitch 0.2', { roll: 0, pitch: 0.2, yaw: 0 }], ['yaw 0.2', { roll: 0, pitch: 0, yaw: 0.2 }]] as const) {
    const out = mix({ throttle: hov, ...cmd }, q);
    const motors = swap(out.motors);
    const w = wrench(motors.map((u) => u * c.maxThrustPerMotor), q, c.kappa);
    console.log(`R13 ${k}: outputs ${out.motors.map((u) => f(u, 2)).join(' ')} → motors FL FR RR RL ${motors.map((u) => f(u, 2)).join(' ')}; roll ${mNm(w.tauRoll)} pitch ${mNm(w.tauPitch)} yaw ${mNm(w.tauYaw)} mN·m`);
  }
}

// Q-1-review-10: the 1 kg VTOL craft of figure 1.1a at 12 m/s (the slowest speed at which the wing carries it all)
console.log('R10 KE 1 kg 12 m/s:', kineticEnergy(1, 12), 'J | no ½', 1 * 144, '| v not squared', 0.5 * 1 * 12, '| grams', 0.5 * 1000 * 144);

console.log('\n== exam ==');

// Q-1-exam-1: a kit, frame 120 mm (square X), props 3020-3, 3S 450 mAh
{
  const s = 120 / Math.SQRT2;
  const D = mm(3.0);
  console.log('E1 adjacent motors', f(s), 'mm | prop', f(D), 'mm | tip gap', f(s - D), 'mm');
  console.log('E1 wrong: frame as side', f(120 - D), '| inch as cm', f(s - 30), '| radius', f(s - D / 2), '| pitch 2.0 in as diameter', f(s - mm(2.0)));
  console.log('E1 3S at 11.4 V: per cell', f(11.4 / 3), '| as 4S', f(11.4 / 4), '| as 2S', f(11.4 / 2));
  console.log('E1 3S 450 mAh: nominal', f(3 * V), 'V, full', f(3 * 4.2), 'V, storage', f(3 * 3.8), 'V, land', f(3 * 3.5), 'V,', f(wh(3, 450)), 'Wh =', f(batteryEnergy(3, 450, V), 5), 'J, 1C', 450 / 1000, 'A');
}

// Q-1-exam-2: a hypothetical 3-inch quad, 0.18 kg, κ = 0.012 m; one motor reversed with a matching prop, at hover
{
  const m = 0.18;
  const kappa = 0.012;
  const Th = (m * g) / 4;
  console.log('E2 W', f(m * g), 'N | hover thrust per rotor', f(Th), 'N');
  // FL (meant to spin clockwise) spins counter-clockwise: three CCW, one CW
  const q = makeQuad('x', 0.06);
  const bad = { ...q, rotors: q.rotors.map((r) => (r.name === 'FL' ? { ...r, spin: -1 as const } : r)) };
  const w = wrench([Th, Th, Th, Th], bad, kappa);
  console.log('E2 imbalance (FL reversed), mN·m:', mNm(w.tauYaw), '(positive = nose right) | formula 2Tκ', mNm(2 * Th * kappa));
  console.log('E2 wrong: one rotor Tκ', mNm(Th * kappa), '| 4Tκ', mNm(4 * Th * kappa), '| mass as thrust 2(m/4)κ', mNm(2 * (m / 4) * kappa));
}

// Q-1-exam-3: a hypothetical 300 g craft with a 2S 800 mAh pack, flown for leisure in Israel at 40 m
{
  console.log('E3 2S 800 mAh:', f(wh(2, 800)), 'Wh =', f(batteryEnergy(2, 800, V), 5), 'J | S forgotten', f(batteryEnergy(1, 800, V), 5), '| in Wh', f(wh(2, 800)), '| mAh as Ah', f(2 * V * 800 * 3600, 5));
  console.log('E3 1C', 800 / 1000, 'A | mA as A', 800, '| times 2S', 1.6, '| half', 0.4);
  console.log('E3 2S: full', f(2 * 4.2), 'V, storage', f(2 * 3.8), 'V, land', f(2 * 3.5), 'V, limit', f(2 * 3.0), 'V');
  console.log('E3 distance from uninvolved people at 40 m height: max(40, 50) =', Math.max(40, 50), 'm');
  console.log('E3 friends 20 m from the take-off point, craft 40 m above it:', f(Math.hypot(20, 40)), 'm');
  console.log('E3 KE 0.3 kg at 20 m/s', kineticEnergy(0.3, 20), 'J; battery / KE', f(batteryEnergy(2, 800, V) / kineticEnergy(0.3, 20)));
}
