/**
 * Lesson 1.3 (how four rotors steer): every number the lesson, its question bank, its misconceptions and its workbook
 * quote that `scripts/drone-facts.ts` does not print. Each block is labelled with the place that quotes it.
 *
 *   npx tsx scripts/lessons/1-3.ts
 *
 * Model: src/physics/quad.ts (wrench, mixer with authority 0.25) and the hypothetical craft of src/data/craft.ts.
 * g = 9.81 m/s² (the lesson's rounding; drone-facts uses G0 = 9.80665, the same to 3 figures).
 * Rotor order everywhere: FL, FR, RR, RL. Spin +1 = clockwise seen from above (FL and RR in the lesson's layout).
 */
import { CRAFT, armOf, type Craft } from '../../src/data/craft.ts';
import { makeQuad, mix, type MixInput } from '../../src/physics/quad.ts';

const g = 9.81;
const f = (x: number, d = 4) => Number(x.toPrecision(d));
const mN = (x: number) => f(x * 1000, 4);
const list = (xs: number[], d = 4) => xs.map((x) => f(x, d)).join(' ');

/** thrust, roll, pitch and yaw (mN·m) of four thrusts, with explicit spins (to model a reversed rotor) */
function wrenchOf(c: Craft, T: number[], spins?: number[]) {
  const geom = makeQuad(c.layout, armOf(c));
  const s = spins ?? geom.rotors.map((r) => r.spin);
  let tt = 0, tr = 0, tp = 0, ty = 0;
  geom.rotors.forEach((r, i) => {
    tt += T[i]!;
    tr += -r.y * T[i]!;
    tp += r.x * T[i]!;
    ty += -s[i]! * c.kappa * T[i]!;
  });
  return `T ${f(tt)} N, roll ${mN(tr)}, pitch ${mN(tp)}, yaw ${mN(ty)} mN·m`;
}
const thrusts = (c: Craft, u: number[]) => u.map((x) => x * c.maxThrustPerMotor);
function mixed(c: Craft, cmd: MixInput, spins?: number[]) {
  const m = mix(cmd, makeQuad(c.layout, armOf(c)));
  const T = thrusts(c, m.motors);
  return `raw ${list(m.raw)} → motors ${list(m.motors)} (clipped ${m.saturated.map(Number).join('')}), thrusts ${list(T)} N; ${wrenchOf(c, T, spins)}; requested: ${wrenchOf(c, thrusts(c, m.raw), spins)}`;
}
const say = (label: string, v: unknown) => console.log(`${label}: ${v}`);

const micro = CRAFT.micro;
const sport = CRAFT.sport;
const NORMAL = [1, -1, 1, -1];

for (const c of [micro, sport]) {
  const d = armOf(c) / Math.SQRT2;
  const W = c.mass * g;
  const Th = W / 4;
  console.log(`\n== ${c.id} (g = 9.81) ==`);
  say('arm, mm', armOf(c) * 1000);
  say('lever arm d = arm·cos45°, mm', f(d * 1000));
  say('reaction-torque length κ, mm', c.kappa * 1000);
  say('κ/d (yaw torque / roll torque for the same command)', f(c.kappa / d, 3));
  say('weight, N', f(W));
  say('hover throttle', f(W / (4 * c.maxThrustPerMotor)));
  say('thrust-to-weight', f((4 * c.maxThrustPerMotor) / W));
  say('hover thrust per rotor, N', f(Th));
  say('reaction torque of one rotor at hover, mN·m', mN(c.kappa * Th));
  say('four rotors the same way at hover, mN·m', mN(4 * c.kappa * Th));
  say('one rotor reversed (matched prop) at hover: 2κT, mN·m', mN(2 * c.kappa * Th));
  say('mistakes for hover throttle: T/W, W / one motor, mass / total max', `${f((4 * c.maxThrustPerMotor) / W, 3)}, ${f(W / c.maxThrustPerMotor, 3)}, ${f(c.mass / (4 * c.maxThrustPerMotor), 3)}`);
}

console.log('\n== lesson: steps (micro, direct mode) ==');
for (const u of [[0.49, 0.49, 0.49, 0.49], [0.54, 0.44, 0.44, 0.54], [0.54, 0.54, 0.44, 0.44], [0.44, 0.54, 0.44, 0.54], [0.44, 0.44, 0.54, 0.54]]) {
  const T = thrusts(micro, u);
  say(`motors ${u.join(' ')}`, `thrusts ${list(T)} N; ${wrenchOf(micro, T)}; T/W ${f(T.reduce((a, b) => a + b) / (micro.mass * g))}`);
}
say('yaw step: fast pair 2·0.081·κ, slow pair 2·0.066·κ, mN·m', `${mN(2 * 0.081 * micro.kappa)}, ${mN(2 * 0.066 * micro.kappa)}`);
console.log('\n== lesson: steps (micro, sticks mode) ==');
say('throttle 0.49 roll 0.2', mixed(micro, { throttle: 0.49, roll: 0.2, pitch: 0, yaw: 0 }));
say('throttle 0.49 yaw 0.2', mixed(micro, { throttle: 0.49, roll: 0, pitch: 0, yaw: 0.2 }));
say('throttle 0.85 roll 0.8 (saturation step; MC-c1-mixer-unlimited)', mixed(micro, { throttle: 0.85, roll: 0.8, pitch: 0, yaw: 0 }));
say('sport: roll 0.2 vs yaw 0.2 at hover, mN·m', `${mixed(sport, { throttle: sport.mass * g / 12, roll: 0.2, pitch: 0, yaw: 0 })}\n   ${mixed(sport, { throttle: sport.mass * g / 12, roll: 0, pitch: 0, yaw: 0.2 })}`);

console.log('\n== ex-1-3-3 (pure roll right 0.69 mN·m, micro) and W-1.3-07 (pure roll left 0.50 mN·m) ==');
{
  const d = armOf(micro) / Math.SQRT2, Th = (micro.mass * g) / 4;
  for (const [tau, side] of [[0.69e-3, 'left up'], [0.5e-3, 'right up']] as const) {
    const delta = tau / (4 * d);
    const up = Th + delta, down = Th - delta;
    const T = side === 'left up' ? [up, down, down, up] : [down, up, up, down];
    say(`τ ${tau * 1000} mN·m`, `δ ${f(delta, 3)} N; faster ${f(up, 3)} N (${f(up / micro.maxThrustPerMotor, 3)}), slower ${f(down, 3)} N (${f(down / micro.maxThrustPerMotor, 3)}); sum ${f(2 * up + 2 * down)}; check ${wrenchOf(micro, T)}`);
  }
}

console.log('\n== ex-1-3-4 (all four reversed, mixer unchanged, micro hover yaw 0.2) ==');
say('reversed spins', mixed(micro, { throttle: (micro.mass * g) / 0.6, roll: 0, pitch: 0, yaw: 0.2 }, [-1, 1, -1, 1]));

console.log('\n== ex-1-3-5 (micro, FR spins clockwise with a matched prop) ==');
{
  const h = (micro.mass * g) / 0.6;
  const bad = [1, 1, 1, -1];
  say('hover, no command', wrenchOf(micro, thrusts(micro, [h, h, h, h]), bad));
  say('full right yaw (1), faulty craft', mixed(micro, { throttle: h, roll: 0, pitch: 0, yaw: 1 }, bad));
  say('full right yaw (1), healthy craft', mixed(micro, { throttle: h, roll: 0, pitch: 0, yaw: 1 }, NORMAL));
  say('parts with rounded thrusts 0.036/0.111 N: CW group κ·(0.036+0.036+0.111), CCW κ·0.111, mN·m', `${mN(micro.kappa * 0.183)}, ${mN(micro.kappa * 0.111)}`);
}

console.log('\n== ex-1-3-6 (sport, roll at high throttle) ==');
{
  const h = (sport.mass * g) / 12;
  say('hover, roll 0.2', mixed(sport, { throttle: h, roll: 0.2, pitch: 0, yaw: 0 }));
  say('throttle 0.95, roll 0.2', mixed(sport, { throttle: 0.95, roll: 0.2, pitch: 0, yaw: 0 }));
  say('throttle 0.95, roll 0.4', mixed(sport, { throttle: 0.95, roll: 0.4, pitch: 0, yaw: 0 }));
  say('hover, roll 0.4', mixed(sport, { throttle: h, roll: 0.4, pitch: 0, yaw: 0 }));
  say('11.4 N / weight', f(11.4 / (sport.mass * g), 3));
}

console.log('\n== bank ==');
{
  const h = (micro.mass * g) / 0.6;
  const ds = armOf(sport) / Math.SQRT2;
  say('Q-1.3-hover-throttle (sport)', `hover ${f((sport.mass * g) / 12, 3)}; T/W ${f(12 / (sport.mass * g), 3)}; W/one motor ${f((sport.mass * g) / 3, 3)}; mass/total ${f(sport.mass / 12, 3)}; per motor ${f((sport.mass * g) / 4, 3)} N`);
  const dT = 2 * (0.25 - 0.2) * 3; // front minus rear, N
  say('Q-1.3-pitch-torque (sport, front 0.25, rear 0.20)', `${wrenchOf(sport, thrusts(sport, [0.25, 0.25, 0.2, 0.2]))}; with the arm 75 mm ${mN(dT * armOf(sport))}; with the diagonal 150 mm ${mN(dT * sport.diagonal)}; one rotor per side ${mN((dT / 2) * ds)}`);
  say('Q-1.3-sides-not-diagonals (micro, FL and FR spins swapped, roll 0.2 at hover)', mixed(micro, { throttle: h, roll: 0.2, pitch: 0, yaw: 0 }, [-1, 1, 1, -1]));
  say('   same craft, yaw 0.2 at hover', mixed(micro, { throttle: h, roll: 0, pitch: 0, yaw: 0.2 }, [-1, 1, 1, -1]));
  say('   same craft, hover, no command', wrenchOf(micro, thrusts(micro, [h, h, h, h]), [-1, 1, 1, -1]));
  const T6 = 0.6 * micro.maxThrustPerMotor;
  say('Q-1.3-yaw-imbalance (micro, throttle 0.6, RR spins counter-clockwise)', `thrust per rotor ${f(T6)} N; ${wrenchOf(micro, [T6, T6, T6, T6], [1, -1, -1, -1])}; one rotor κT ${mN(micro.kappa * T6)}; four ${mN(4 * micro.kappa * T6)}`);
  say('Q-1.3-combined-command (micro hover, roll −0.2, pitch −0.2)', mixed(micro, { throttle: 0.49, roll: -0.2, pitch: -0.2, yaw: 0 }));
  say('Q-1.3-mixer-signs (micro hover, pitch 0.2, yaw 0.2)', mixed(micro, { throttle: 0.49, roll: 0, pitch: 0.2, yaw: 0.2 }));
  say('Q-1.3-saturation (sport, throttle 0.9, yaw 0.6)', mixed(sport, { throttle: 0.9, roll: 0, pitch: 0, yaw: 0.6 }));
  say('   mistake: no 0.25 authority (1.5 → 1, 0.3)', mN(sport.kappa * (2 * 3 - 2 * 0.3 * 3)));
  say('   mistake: one rotor per diagonal (3 N vs 2.25 N)', mN(sport.kappa * (3 - 2.25)));
}

console.log('\n== workbook ==');
{
  const hs = (sport.mass * g) / 12;
  say('W-1.3-04 (sport, motors 0.30 0.20 0.20 0.20)', wrenchOf(sport, thrusts(sport, [0.3, 0.2, 0.2, 0.2])));
  say('W-1.3-05 (micro, throttle 0.49, roll 0.2, yaw 0.2)', mixed(micro, { throttle: 0.49, roll: 0.2, pitch: 0, yaw: 0.2 }));
  say('W-1.3-08 (sport, throttle 0.05, roll 0.4)', mixed(sport, { throttle: 0.05, roll: 0.4, pitch: 0, yaw: 0 }));
  const bad = [1, -1, 1, 1]; // RL spins clockwise
  say('W-1.3-09 (sport, RL spins clockwise) hover', wrenchOf(sport, thrusts(sport, [hs, hs, hs, hs]), bad));
  say('   yaw 0.5, faulty', mixed(sport, { throttle: hs, roll: 0, pitch: 0, yaw: 0.5 }, bad));
  say('   yaw 0.5, healthy', mixed(sport, { throttle: hs, roll: 0, pitch: 0, yaw: 0.5 }, NORMAL));
}
