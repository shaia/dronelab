/**
 * Lesson 1.4 numbers: what the figure (FlightSim, src/sims/flightsim-model.ts) does in the situations the lesson, its
 * bank and its workbook describe. These are the figure's own teaching values, never a real quad's.
 * Run: npx tsx scripts/lessons/1-4.ts
 * "Shown" values are rounded as the figure shows them: speed and altitude to 0.1, angles to whole degrees, throttle to
 * whole percent.
 */
import { CRAFT } from '../../src/data/craft.ts';
import { G0 } from '../../src/physics/constants.ts';
import { STICK_MODES, rateCurve, type StickPos } from '../../src/physics/sticks.ts';
import {
  BOX,
  BOX_HOLD,
  EXPO,
  KEY_DEFLECT,
  KEY_DEFLECT_FULL,
  MAX_ANGLE,
  MAX_RATE,
  RELEASE_TILT_DEG,
  advance,
  flightParams,
  hoverThrottle,
  initialSticks,
  readouts,
  restart,
  taskDone,
  type Config,
  type Core,
} from '../../src/sims/flightsim-model.ts';

const f = (x: number, d = 3) => Number(x.toPrecision(d));
const s1 = (x: number) => x.toFixed(1);
const s0 = (x: number) => x.toFixed(0);
const deg = (r: number) => (r * 180) / Math.PI;
const params = flightParams(CRAFT.micro);
const H = hoverThrottle(CRAFT.micro);

console.log(`hover throttle (fraction of max thrust): ${f(H, 4)} → read-out ${s0(100 * H)}%; stick y at hover ${f(2 * H - 1, 3)} (−1 bottom, 0 centre)`);
// a 10 g camera on the micro craft (Q-1.4-hover-throttle): hover throttle = (m + 0.01) g / total max thrust, g = 9.81 as in the lessons
const maxT = 4 * CRAFT.micro.maxThrustPerMotor;
for (const g of [9.81, G0]) console.log(`micro + 10 g camera, g ${g}: weight ${f((CRAFT.micro.mass + 0.01) * g, 4)} N, hover ${f(((CRAFT.micro.mass + 0.01) * g) / maxT, 4)} of ${maxT} N`);
console.log(`angle-mode limit ${f(deg(MAX_ANGLE), 3)} deg; angle-release needs > ${RELEASE_TILT_DEG} deg; box ±${BOX.half} m, ${BOX.altMin}–${BOX.altMax} m, ${BOX_HOLD} s`);
console.log(`stick modes: 1 = ${JSON.stringify(STICK_MODES[1])}; 2 = ${JSON.stringify(STICK_MODES[2])}`);
for (const s of [0.1, 0.2, KEY_DEFLECT, 0.5, KEY_DEFLECT_FULL, 1]) {
  console.log(`stick ${s}: angle-mode tilt ${f(deg(s * MAX_ANGLE), 3)} deg; rate-mode rate ${f(deg(rateCurve(s, MAX_RATE, EXPO)), 3)} deg/s`);
}

const DT = 1 / 120;
const air = (alt: number, roll = 0): Config['start'] => ({ alt, roll, pitch: 0, yaw: 0 });
type Phase = { secs: number; roll: number; throttleUp?: number };

interface Sim {
  core: Core;
  cfg: Config;
  sticks: StickPos;
  dist: number;
  minAlt: number;
}
const start = (cfg: Config): Sim => {
  const core = restart(cfg);
  core.prog = { ...core.prog, flown: true }; // as if the learner had touched a stick
  return { core, cfg, sticks: initialSticks(cfg.start, cfg.stickMode, CRAFT.micro), dist: 0, minAlt: cfg.start.alt };
};
const rollAxis = (sim: Sim) => STICK_MODES[sim.cfg.stickMode].roll;
const thrAxis = (sim: Sim) => STICK_MODES[sim.cfg.stickMode].throttle;
function step(sim: Sim, roll: number, dt = DT) {
  const sticks = { ...sim.sticks, [rollAxis(sim)]: roll };
  const p0 = [sim.core.flight.pos[0], sim.core.flight.pos[1]];
  sim.core = advance(sim.core, sim.cfg, sticks, dt, params);
  sim.dist += Math.hypot(sim.core.flight.pos[0] - p0[0]!, sim.core.flight.pos[1] - p0[1]!);
  sim.minAlt = Math.min(sim.minAlt, readouts(sim.core).altitude);
}
const line = (sim: Sim, tag = '') => {
  const r = readouts(sim.core);
  return `t ${s1(r.time)} s: roll ${s0(r.roll)}° (${f(r.roll, 3)}), speed ${s1(r.speed)} m/s (${f(r.speed, 3)}), alt ${s1(r.altitude)} m (${f(r.altitude, 3)})${tag}`;
};

function runPhases(label: string, cfg: Config, phases: Phase[], printEvery = 0.5) {
  const sim = start(cfg);
  console.log(`\n== ${label} ==`);
  for (const ph of phases) {
    if (ph.throttleUp) sim.sticks = { ...sim.sticks, [thrAxis(sim)]: sim.sticks[thrAxis(sim)] + ph.throttleUp };
    const n = Math.round(ph.secs / DT);
    const t0 = sim.core.flight.t;
    const d0 = sim.dist;
    let levelAt: number | null = null;
    for (let i = 0; i < n; i++) {
      step(sim, ph.roll);
      const r = readouts(sim.core);
      if (levelAt === null && ph.roll === 0 && Math.abs(r.roll) < 5) levelAt = r.time - t0;
      if ((i + 1) % Math.round(printEvery / DT) === 0) console.log(`  ${line(sim)}`);
    }
    console.log(`  phase: roll stick ${ph.roll} for ${ph.secs} s → ${line(sim)}; ground distance in the phase ${f(sim.dist - d0, 3)} m${levelAt !== null ? `; |roll| < 5° after ${f(levelAt, 3)} s` : ''}`);
  }
  console.log(`  min altitude ${f(sim.minAlt, 3)} m`);
  return sim;
}

// 1. angle release with a held arrow key (0.35) for 1.5 s from hover at 2 m, then release (Explore task 2, Explain, W-05)
{
  const sim = runPhases(`angle: arrow key (${KEY_DEFLECT}) held 1.5 s from hover at 2 m, then released 4 s`, { mode: 'angle', stickMode: 2, scenario: 'free', start: air(2) }, [
    { secs: 1.5, roll: KEY_DEFLECT },
    { secs: 4, roll: 0 },
  ]);
  console.log(`  angle-release task done: ${taskDone('angle-release', sim.core.prog, sim.cfg)}`);
}
// at release: the roll at 0.2 s after release (the "below 5° within 0.2 s" claim)
{
  const sim = start({ mode: 'angle', stickMode: 2, scenario: 'free', start: air(2) });
  for (let i = 0; i < Math.round(1.5 / DT); i++) step(sim, KEY_DEFLECT);
  for (let i = 0; i < Math.round(0.2 / DT); i++) step(sim, 0);
  console.log(`  roll 0.2 s after the release: ${f(readouts(sim.core).roll, 3)}°`);
}
// 1b. the same with Shift (0.7), for comparison
runPhases(`angle: Shift+arrow (${KEY_DEFLECT_FULL}) held 1.5 s from hover at 2 m, then released 4 s`, { mode: 'angle', stickMode: 2, scenario: 'free', start: air(2) }, [
  { secs: 1.5, roll: KEY_DEFLECT_FULL },
  { secs: 4, roll: 0 },
], 1);

// 2. the rate and angle starts of the steps: 35° right at 5 m, sticks centred
runPhases('rate: start 35° right at 5 m, sticks centred', { mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) }, [{ secs: 3, roll: 0 }]);
{
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) });
  while (readouts(sim.core).altitude > 0.001 && sim.core.flight.t < 10) step(sim, 0);
  console.log(`  rate from 5 m, untouched: on the ground at t ${f(sim.core.flight.t, 3)} s, ${f(sim.core.flight.pos[1], 3)} m east`);
}
runPhases('angle: start 35° right at 5 m, sticks centred', { mode: 'angle', stickMode: 2, scenario: 'free', start: air(5, 35) }, [{ secs: 2, roll: 0 }], 1);

// 3. rate-recover from 5 m in running mode: the learner reacts after 0.5 s, then taps the left arrow (0.35) for 0.2 s with
//    0.2 s pauses, until |roll| < 5° (a tap the other way if it overshoots), then leaves the sticks; task check after 4 s more
for (const [react, tap, gap] of [
  [0.5, 0.2, 0.2],
  [0.8, 0.15, 0.25],
  [1.0, 0.3, 0.3],
  [0.5, 0.5, 0.3],
] as const) {
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) });
  const run = (secs: number, roll: number) => {
    for (let i = 0; i < Math.round(secs / DT); i++) step(sim, roll);
  };
  run(react, 0);
  let taps = 0;
  while (Math.abs(readouts(sim.core).roll) >= 5 && taps < 12) {
    run(tap, readouts(sim.core).roll > 0 ? -KEY_DEFLECT : KEY_DEFLECT);
    run(gap, 0);
    taps++;
  }
  const atLevel = readouts(sim.core);
  run(4, 0);
  console.log(
    `rate-recover from 5 m: react ${react} s, taps of ${tap} s / gaps ${gap} s: ${taps} taps, level at t ${s1(atLevel.time)} s (roll ${f(atLevel.roll, 3)}°, alt ${f(atLevel.altitude, 3)} m); after 4 s more: alt ${f(readouts(sim.core).altitude, 3)} m, min alt ${f(sim.minAlt, 3)} m, task ${taskDone('rate-recover', sim.core.prog, sim.cfg)}`,
  );
}

// 3b. hold the left arrow until the horizon is nearly level (roll < 10°), let go 0.1 s late, then short 0.1 s taps
for (const react of [0.5, 1.0, 1.5]) {
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) });
  const run = (secs: number, roll: number) => {
    for (let i = 0; i < Math.round(secs / DT); i++) step(sim, roll);
  };
  run(react, 0);
  while (readouts(sim.core).roll >= 10) step(sim, -KEY_DEFLECT);
  run(0.1, -KEY_DEFLECT);
  run(0.3, 0);
  let taps = 0;
  while (Math.abs(readouts(sim.core).roll) >= 5 && taps < 12) {
    run(0.1, readouts(sim.core).roll > 0 ? -KEY_DEFLECT : KEY_DEFLECT);
    run(0.3, 0);
    taps++;
  }
  const atLevel = readouts(sim.core);
  run(4, 0);
  console.log(
    `rate-recover from 5 m, hold-then-tap: react ${react} s, ${taps} short taps, level at t ${s1(atLevel.time)} s (roll ${f(atLevel.roll, 3)}°, alt ${f(atLevel.altitude, 3)} m); min alt ${f(sim.minAlt, 3)} m, task ${taskDone('rate-recover', sim.core.prog, sim.cfg)}`,
  );
}

// 3c. a slow learner (1.5 s before the first press) who also adds throttle: W held 0.25 s once level (stick +0.2)
{
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) });
  const run = (secs: number, roll: number) => {
    for (let i = 0; i < Math.round(secs / DT); i++) step(sim, roll);
  };
  run(1.5, 0);
  while (readouts(sim.core).roll >= 10) step(sim, -KEY_DEFLECT);
  run(0.1, -KEY_DEFLECT);
  sim.sticks = { ...sim.sticks, [thrAxis(sim)]: sim.sticks[thrAxis(sim)] + 0.25 * 0.8 };
  run(4, 0);
  console.log(`rate-recover from 5 m, react 1.5 s, then W 0.25 s: throttle ${s0(50 * (sim.sticks[thrAxis(sim)] + 1))}%, min alt ${f(sim.minAlt, 3)} m, task ${taskDone('rate-recover', sim.core.prog, sim.cfg)}`);
}

// 4. still mode ("step 1 s"): right pad moved left by two presses (−0.2), one step; pad centred, two steps
{
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) });
  for (let i = 0; i < 10; i++) step(sim, -0.2, 0.1);
  const a = readouts(sim.core);
  for (let i = 0; i < 20; i++) step(sim, 0, 0.1);
  console.log(`still mode: after the first step roll ${f(a.roll, 3)}° alt ${f(a.altitude, 3)} m; after two more: roll ${f(readouts(sim.core).roll, 3)}°, alt ${f(readouts(sim.core).altitude, 3)} m, task ${taskDone('rate-recover', sim.core.prog, sim.cfg)}`);
}

// 5. ex-1-4-4 (b) / W-06: from 35° (5 m, rate), one left-arrow tap of 0.25 s (0.35), then released
runPhases(`rate: from 35° at 5 m, left arrow (${KEY_DEFLECT}) for 0.25 s, then released`, { mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) }, [
  { secs: 0.25, roll: -KEY_DEFLECT },
  { secs: 1, roll: 0 },
], 1);
// and held a full second instead
runPhases(`rate: from 35° at 5 m, left arrow (${KEY_DEFLECT}) held 1 s, then released`, { mode: 'rate', stickMode: 2, scenario: 'free', start: air(5, 35) }, [
  { secs: 1, roll: -KEY_DEFLECT },
  { secs: 0.5, roll: 0 },
], 10);

// 6. rate mode, stick held at 0.7: from level, and from 20.9° (switching from angle mode while holding 0.7); times to 90° and 180°
for (const r0 of [0, deg(KEY_DEFLECT_FULL * MAX_ANGLE)]) {
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(20, r0) });
  let t90: number | null = null;
  let t180: number | null = null;
  let total = r0;
  let prev = r0;
  while (sim.core.flight.t < 2 && t180 === null) {
    step(sim, KEY_DEFLECT_FULL);
    const r = readouts(sim.core).roll;
    let d = r - prev;
    if (d < -180) d += 360;
    total += d;
    prev = r;
    if (t90 === null && total >= 90) t90 = sim.core.flight.t;
    if (total >= 180) t180 = sim.core.flight.t;
  }
  console.log(`rate, stick 0.7 held from roll ${f(r0, 3)}°: 90° at ${f(t90 ?? NaN, 3)} s, 180° at ${f(t180 ?? NaN, 3)} s`);
}
// the same with half stick (ex-1-4-2): 90° and the angle after 2 s
{
  const sim = start({ mode: 'rate', stickMode: 2, scenario: 'free', start: air(50, 0) });
  // pitch is the same law as roll in the model; roll is used so the read-out stays unwrapped up to 180°
  let t90: number | null = null;
  let total = 0;
  let prev = 0;
  while (sim.core.flight.t < 2) {
    step(sim, 0.5);
    const r = readouts(sim.core).roll;
    let d = r - prev;
    if (d < -180) d += 360;
    total += d;
    prev = r;
    if (t90 === null && total >= 90) t90 = sim.core.flight.t;
  }
  console.log(`rate, half stick: 90° at ${f(t90 ?? NaN, 3)} s, ${f(total, 3)}° after 2 s; a 0.1 s tap of half stick: ${f(deg(rateCurve(0.5, MAX_RATE, EXPO)) * 0.1, 3)}°`);
}
