/**
 * FlightSim: a flight simulator for practising the sticks (lesson 1.4). One LTR canvas holds a top view (north up,
 * east right: the craft as a small X quad rotated by its yaw, its shadow offset by its altitude, a short trail, the
 * ground grid with a scale, the hover box or the figure-8 gates), an altitude tape at the right edge and an
 * artificial-horizon inset (roll and pitch) at the top left. Below it: two virtual sticks, mode chips and play/pause.
 *
 * The model is deliberately simple: src/physics/flight.ts has the craft follow the COMMANDED RATES through an
 * idealised first-order lag. It practises the sticks; it is not a model of a real quad. The craft is drawn far larger
 * than its true size (65 mm) so it can be seen.
 *
 * TEACHING VALUES (the figure's own, not any firmware's defaults): craft CRAFT.micro (hypothetical model craft);
 *   maxThrust = 4 x maxThrustPerMotor; drag 0.6 1/s; rate-loop lag 0.05 s; angle mode: maxAngle 0.52 rad (about 30 deg),
 *   angleGain 8 1/s; rate curve: maximum rate 360 deg/s with expo 0.5 (rates in angle mode: yaw only), physics step 1/240 s.
 *   Hover box 2 m x 2 m at the start point, altitude 1 to 3 m, held 10 s. Figure-8: two posts 6 m apart, eight gates
 *   (radius 1.2 m) in order: north-east, east, south-east of the east post, the start point, north-west, west,
 *   south-west of the west post, the start point again.
 *
 * MODES  'angle' (default, "מצב ייצוב": roll and pitch sticks set the tilt, centred sticks level the craft)
 *        | 'rate' ("מצב קצב": sticks set rotation rates, centred sticks hold whatever attitude the craft has).
 *
 * Use:   <Spread figure={FlightSim} figureProps={{ mode: 'rate', start: { alt: 2.5, roll: 35 }, tasks: ['rate-recover'] }}>
 *        <Step fig="fig-1-4a" set={{ mode: 'angle', scenario: 'hover-box' }}>
 *
 * PROPS (all optional; `id` is added by the Spread)
 *   mode       'angle' | 'rate'. Default 'angle'.
 *   stickMode  1 | 2: which stick carries which channel (src/physics/sticks.ts). Default 2.
 *   scenario   'free' | 'hover-box' | 'figure8'. Default 'free'.
 *   start      { alt (m), roll, pitch, yaw (deg) }: where the craft starts. Default on the ground, level, facing north.
 *              A start in the air begins with the throttle stick near hover.
 *   craft      'micro' | 'sport' (src/data/craft.ts). Default 'micro'.
 *   scenarios  the scenarios offered as chips (default all three; one: no chips).
 *   tasks      task ids below.
 * STEP KEYS  mode, stickMode, scenario, start, paused, reset. A change of scenario, stickMode or start (or reset: true)
 *   restarts the flight, paused and with the sticks centred. paused: true pauses; paused: false is ignored: only the
 *   learner's play button starts the clock. A step never touches a task.
 * CONTROLS   two sticks (left, right) laid out LTR; chips for the flight mode (מצב ייצוב / מצב קצב), the stick mode
 *   (מצב 1 / מצב 2) and the scenario; play / pause; reset ↺ restarts the current setup from its start. It starts PAUSED
 *   and runs only after the learner presses play. When still mode is on (motionAllowed() false) there is no play button,
 *   a Hebrew note says so, and a single "step 1 s" button advances the simulation by one second.
 *   Keyboard (focus the canvas): the keys move the PHYSICAL sticks, whatever the stick mode. W / S = left stick up / down,
 *   A / D = left stick left / right, arrow keys = right stick. In stick mode 2 (default) that is W/S throttle, A/D yaw,
 *   arrow up/down pitch (up = nose down), arrow left/right roll. In stick mode 1 the left stick is pitch (W/S) and yaw
 *   (A/D), and the right stick is throttle (arrow up/down) and roll (arrow left/right). A held key on a spring axis
 *   deflects it to 0.35 (0.7 with Shift held) and it returns to 0 on release; the throttle stick moves 0.8 per second while its key is held and
 *   stays where it is on release. Each virtual stick can also be dragged, or focused and moved with the arrow keys.
 * READ-OUTS  data-readout = key, the number in [data-num] (raw): altitude (m), speed (ground speed, m/s),
 *   roll, pitch, yaw (deg; signs as src/physics/frames.ts), throttle (the throttle stick, % of full thrust), time (s of simulated time), boxTime (s continuously inside
 *   the hover box), gates (gates passed in order); mode (text, no data-num).
 * TASKS (ticked only from the learner's own flying: a stick or key must have been moved since the last restart, and
 *   a step never ticks one)
 *   hover-box     scenario hover-box: stay inside the hover box for 10 s continuously (either flight mode).
 *   figure8       scenario figure8: pass all eight gates in order.
 *   rate-recover  rate mode, started tilted by at least 20 deg: bring |roll| and |pitch| below 5 deg, in the air, and
 *                 hold 2 s.
 *   angle-release angle mode: tilt past 15 deg with a stick, then release both roll and pitch sticks; the craft levels
 *                 (below 5 deg) by itself. (In rate mode the same release holds the attitude: that is the contrast.)
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { markTask } from '~/progress/store';
import { motionAllowed } from '~/progress/settings';
import { subscribeSteps } from '~/ui/steps';
import { CRAFT, type CraftId } from '~/data/craft';
import { toEuler } from '~/physics/attitude';
import { STICK_MODES, channels, type Channel, type StickPos } from '~/physics/sticks';
import { altitude } from '~/physics/flight';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import SimShell, { Toggle, type TaskDef } from './core/SimShell';
import Stick from './core/Stick';
import {
  BOX,
  BOX_HOLD,
  COMMAND_MODES,
  FLIGHT_KEYS,
  GATES,
  GATE_R,
  POSTS,
  SCENARIOS,
  STICK_MODE_IDS,
  TASK_IDS,
  advance,
  applyStep,
  effectiveSticks,
  flightParams,
  fmtNum,
  inBox,
  initialSticks,
  integrateKeys,
  isCraft,
  isMode,
  isScenario,
  isStickMode,
  parseStart,
  readouts,
  restart,
  springsOnAxis,
  stickOf,
  taskDone,
  withStick,
  type Config,
  type CommandMode,
  type Core,
  type Readouts,
  type Scenario,
  type StickMode,
  type Start,
  SHIFT,
} from './flightsim-model';

export interface FlightSimProps {
  id: string;
  mode?: CommandMode;
  stickMode?: StickMode;
  scenario?: Scenario;
  start?: Partial<Start>;
  craft?: CraftId;
  scenarios?: Scenario[];
  tasks?: string[];
}

const MODE_LABEL: Record<CommandMode, string> = { angle: 'מצב ייצוב', rate: 'מצב קצב' };
const SCENARIO_LABEL: Record<Scenario, string> = { free: 'טיסה חופשית', 'hover-box': 'תיבת ריחוף', figure8: 'שמונה' };
const CHANNEL_HE: Record<Channel, string> = { throttle: 'מצערת', yaw: 'סבסוב', pitch: 'עלרוד', roll: 'גלגול' };

const TASK_LABEL: Record<string, string> = {
  'hover-box': 'בתרחיש "תיבת ריחוף": הישארו בתוך התיבה (בגובה 1 עד 3 מ׳) 10 שניות רצופות.',
  figure8: 'בתרחיש "שמונה": עברו בשמונת השערים לפי הסדר, והקיפו כל עמוד בלולאה.',
  'rate-recover': 'במצב קצב, מהתחלה מוטה: ישרו את הרחפן (גלגול ועלרוד קטנים מ-5°) והחזיקו כך 2 שניות.',
  'angle-release': 'במצב ייצוב: הטו את הרחפן (יותר מ-8°) ואז שחררו את שני המוטות, וראו שהוא מתיישר לבד.',
};

const NARROW_W = 540;
const TRAIL_DT = 0.05;
const TRAIL_MAX = 400;
const SNAP_DT = 0.05;

function useWidth(): [{ current: HTMLDivElement | null }, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.getBoundingClientRect().width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function text(ctx: CanvasRenderingContext2D, c: Palette, s: string, x: number, y: number, o: { align?: CanvasTextAlign; color?: string; size?: number; weight?: number; dir?: 'ltr' | 'rtl' } = {}) {
  ctx.save();
  ctx.font = `${o.weight ?? 500} ${o.size ?? 12}px ${c.fontUi}`;
  ctx.direction = o.dir ?? 'ltr';
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = o.color ?? c.ink;
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** Text on a small paper pill, so it stays legible over the grid. */
function pill(ctx: CanvasRenderingContext2D, c: Palette, s: string, x: number, y: number, o: { size?: number; weight?: number; color?: string; dir?: 'ltr' | 'rtl' } = {}) {
  const size = o.size ?? 12;
  ctx.save();
  ctx.font = `${o.weight ?? 500} ${size}px ${c.fontUi}`;
  const w = ctx.measureText(s).width + 10;
  ctx.fillStyle = withAlpha(c.paper, 0.92);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.75, w, size * 1.5, size * 0.75);
  ctx.fill();
  ctx.restore();
  text(ctx, c, s, x, y, o);
}

/** The craft as a small X quad, nose up, at (x, y) rotated by yaw (rad, clockwise). Clockwise rotors filled, counter-clockwise hollow. */
function quadGlyph(ctx: CanvasRenderingContext2D, c: Palette, x: number, y: number, yaw: number, s: number, shadow: boolean) {
  const a = 11 * s;
  const rr = 7 * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(yaw);
  const rotors: [number, number, boolean][] = [
    [-a, -a, true],
    [a, -a, false],
    [a, a, true],
    [-a, a, false],
  ];
  if (shadow) {
    ctx.fillStyle = withAlpha(c.ink, 0.22);
    ctx.strokeStyle = withAlpha(c.ink, 0.22);
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(-a, -a);
    ctx.lineTo(a, a);
    ctx.moveTo(a, -a);
    ctx.lineTo(-a, a);
    ctx.stroke();
    for (const [rx, ry] of rotors) {
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 3 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-a, -a);
  ctx.lineTo(a, a);
  ctx.moveTo(a, -a);
  ctx.lineTo(-a, a);
  ctx.stroke();
  for (const [rx, ry, cw] of rotors) {
    const col = cw ? c.rotorCw : c.rotorCcw;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(c.paper, 0.9);
    ctx.fill();
    ctx.fillStyle = cw ? withAlpha(col, 0.45) : withAlpha(col, 0.06);
    ctx.fill();
    ctx.lineWidth = cw ? 1.5 : 3;
    ctx.strokeStyle = col;
    ctx.stroke();
  }
  ctx.fillStyle = c.paper;
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-4 * s, -6 * s, 8 * s, 12 * s, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.moveTo(0, -a - 3 * s);
  ctx.lineTo(-4 * s, -a + 3 * s);
  ctx.lineTo(4 * s, -a + 3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const TAPE_MAXES = [6, 12, 30, 60, 120, 300, 1200];
const tapeMax = (alt: number) => TAPE_MAXES.find((m) => alt <= m) ?? TAPE_MAXES[TAPE_MAXES.length - 1]!;
const extentOf = (s: Scenario) => (s === 'figure8' ? 8.5 : s === 'hover-box' ? 3 : 5);
const gridStepOf = (s: Scenario) => (s === 'figure8' ? 2 : s === 'hover-box' ? 0.5 : 1);

const freshConfig = (p: FlightSimProps): Config => ({
  mode: isMode(p.mode) ? p.mode : 'angle',
  stickMode: isStickMode(p.stickMode) ? p.stickMode : 2,
  scenario: isScenario(p.scenario) ? p.scenario : 'free',
  start: parseStart(p.start ?? {}) ?? { alt: 0, roll: 0, pitch: 0, yaw: 0 },
});

export default function FlightSim(props: FlightSimProps) {
  const craft = isCraft(props.craft) ? CRAFT[props.craft] : CRAFT.micro;
  const paramsRef = useRef(flightParams(craft));
  paramsRef.current = flightParams(craft);

  const [cfg, setCfg] = useState<Config>(() => freshConfig(props));
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  runningRef.current = running;
  const [motionOk, setMotionOk] = useState(true);
  const [live, setLive] = useState('');
  const [wrap, boxW] = useWidth();

  const coreRef = useRef<Core>(restart(cfg));
  const sticksRef = useRef<StickPos>(initialSticks(cfg.start, cfg.stickMode, craft));
  const keysRef = useRef<Set<string>>(new Set());
  const trailRef = useRef<[number, number][]>([]);
  const trailT = useRef(0);
  const lastT = useRef(0);
  const snapT = useRef(0);
  const ticked = useRef<Set<string>>(new Set());
  const [snap, setSnap] = useState<{ r: Readouts; eff: StickPos }>(() => ({ r: readouts(coreRef.current), eff: sticksRef.current }));

  const wide = boxW >= NARROW_W;
  const tasks: TaskDef[] = (props.tasks ?? []).filter((t) => (TASK_IDS as readonly string[]).includes(t)).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const offered = (props.scenarios ?? SCENARIOS).filter(isScenario);

  const publish = () => setSnap({ r: readouts(coreRef.current), eff: effectiveSticks(sticksRef.current, keysRef.current, cfgRef.current.stickMode) });

  const evaluateTasks = () => {
    for (const id of props.tasks ?? []) {
      if (ticked.current.has(id) || !taskDone(id, coreRef.current.prog, cfgRef.current)) continue;
      ticked.current.add(id);
      markTask(`${props.id}:${id}`);
      setLive(`משימה הושלמה: ${TASK_LABEL[id] ?? id}`);
    }
  };

  const markFlown = () => {
    const core = coreRef.current;
    if (!core.prog.flown) coreRef.current = { ...core, prog: { ...core.prog, flown: true } };
  };

  const doRestart = (next: Config) => {
    coreRef.current = restart(next);
    sticksRef.current = initialSticks(next.start, next.stickMode, craft);
    trailRef.current = [];
    trailT.current = 0;
    setRunning(false);
    runningRef.current = false;
    cfgRef.current = next;
    setCfg(next);
    publish();
  };

  /** physics, trail and tasks for dt seconds of real time */
  const frame = (dt: number, t: number) => {
    const c = cfgRef.current;
    sticksRef.current = integrateKeys(sticksRef.current, keysRef.current, c.stickMode, dt);
    const eff = effectiveSticks(sticksRef.current, keysRef.current, c.stickMode);
    coreRef.current = advance(coreRef.current, c, eff, dt, paramsRef.current);
    const f = coreRef.current.flight;
    if (f.t - trailT.current >= TRAIL_DT) {
      trailT.current = f.t;
      trailRef.current.push([f.pos[0], f.pos[1]]);
      if (trailRef.current.length > TRAIL_MAX) trailRef.current.shift();
    }
    evaluateTasks();
    if (t - snapT.current >= SNAP_DT) {
      snapT.current = t;
      publish();
    }
  };

  const stepOneSecond = () => {
    for (let i = 0; i < 10; i++) frame(0.1, 0);
    publish();
    // hand the keyboard back to the pad the learner was using (or to the map), never leave it on this button:
    // a following Space would step again, and a Tab from the map would land on the reset button
    const pads = wrap.current?.querySelectorAll<HTMLElement>('[role="slider"]');
    const pad = lastPad.current && pads && pads.length >= 2 ? pads[lastPad.current === 'left' ? 0 : 1] : null;
    (pad ?? canvasRef.current)?.focus();
  };

  /** the stick pad the learner used last: in still mode the focus goes back to it after each step */
  const lastPad = useRef<'left' | 'right' | null>(null);
  const onStick = (side: 'left' | 'right', v: { x: number; y: number }) => {
    lastPad.current = side;
    sticksRef.current = withStick(sticksRef.current, side, v);
    markFlown();
    publish();
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        const r = applyStep(cfgRef.current, st);
        if (r.restart) doRestart(r.cfg);
        else {
          cfgRef.current = r.cfg;
          setCfg(r.cfg);
        }
        if (r.pause) {
          setRunning(false);
          runningRef.current = false;
        }
      }),
    [props.id],
  );

  useEffect(() => {
    const sync = () => {
      const ok = motionAllowed();
      setMotionOk(ok);
      if (!ok) {
        setRunning(false);
        runningRef.current = false;
      }
    };
    sync();
    window.addEventListener('dronelab:settings', sync);
    return () => window.removeEventListener('dronelab:settings', sync);
  }, []);

  const { canvasRef, invalidate } = useFigureCanvas(
    (info) => drawFrame(info),
    { worldWidth: 1, worldHeight: 1, animate: running && motionOk },
  );

  // keyboard flying on the canvas
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        keysRef.current.add(SHIFT);
        publish();
        return;
      }
      if (!FLIGHT_KEYS.includes(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      keysRef.current.add(e.code);
      markFlown();
      publish();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') keysRef.current.delete(SHIFT);
      if (keysRef.current.delete(e.code) || e.key === 'Shift') publish();
    };
    const clear = () => {
      if (keysRef.current.size > 0) {
        keysRef.current.clear();
        publish();
      }
    };
    el.addEventListener('keydown', down);
    el.addEventListener('keyup', up);
    el.addEventListener('blur', clear);
    return () => {
      el.removeEventListener('keydown', down);
      el.removeEventListener('keyup', up);
      el.removeEventListener('blur', clear);
    };
  }, []);

  useEffect(invalidate, [snap, cfg, running, boxW]);

  const aspect = wide ? 1.7 : 1.1;

  function drawFrame({ ctx, view, palette: c, t }: FrameInfo) {
    const dtReal = Math.min(0.1, Math.max(0, t - lastT.current));
    lastT.current = t;
    if (runningRef.current && dtReal > 0) frame(dtReal, t);

    const W = view.w;
    const H = view.h;
    const cf = cfgRef.current;
    const core = coreRef.current;
    const f = core.flight;
    const alt = altitude(f);
    const eul = toEuler(f.q);
    const ext = extentOf(cf.scenario);
    const ppm = W / (2 * ext);
    const camN = cf.scenario === 'free' ? f.pos[0] : 0;
    const camE = cf.scenario === 'free' ? f.pos[1] : 0;
    const sx = (e: number) => W / 2 + (e - camE) * ppm;
    const sy = (n: number) => H / 2 - (n - camN) * ppm;

    // ground grid
    const step = gridStepOf(cf.scenario);
    ctx.lineWidth = 1;
    ctx.strokeStyle = c.rule;
    ctx.beginPath();
    for (let k = Math.ceil((camE - W / 2 / ppm) / step); k * step <= camE + W / 2 / ppm; k++) {
      const x = Math.round(sx(k * step)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let k = Math.ceil((camN - H / 2 / ppm) / step); k * step <= camN + H / 2 / ppm; k++) {
      const y = Math.round(sy(k * step)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
    // the start point
    ctx.strokeStyle = c.ink3;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx(0) - 7, sy(0));
    ctx.lineTo(sx(0) + 7, sy(0));
    ctx.moveTo(sx(0), sy(0) - 7);
    ctx.lineTo(sx(0), sy(0) + 7);
    ctx.stroke();

    // scenario geometry
    if (cf.scenario === 'hover-box') {
      const inside = inBox(f);
      ctx.fillStyle = withAlpha(c.target, inside ? 0.2 : 0.07);
      ctx.strokeStyle = c.target;
      ctx.lineWidth = inside ? 3 : 2;
      ctx.setLineDash(inside ? [] : [6, 4]);
      ctx.beginPath();
      ctx.rect(sx(-BOX.half), sy(BOX.half), 2 * BOX.half * ppm, 2 * BOX.half * ppm);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      pill(ctx, c, `${fmtNum(core.prog.boxTime)} / ${BOX_HOLD} s`, sx(0), sy(-BOX.half) + 16, { size: 12, weight: 700 });
    } else if (cf.scenario === 'figure8') {
      ctx.strokeStyle = withAlpha(c.target, 0.35);
      ctx.lineWidth = 2;
      ctx.beginPath();
      GATES.forEach((g, k) => (k === 0 ? ctx.moveTo(sx(g[1]), sy(g[0])) : ctx.lineTo(sx(g[1]), sy(g[0]))));
      ctx.stroke();
      GATES.forEach((g, k) => {
        const passed = k < core.prog.gates;
        const next = k === core.prog.gates;
        ctx.beginPath();
        ctx.arc(sx(g[1]), sy(g[0]), GATE_R * ppm, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(c.target, passed ? 0.32 : 0.06);
        ctx.fill();
        ctx.strokeStyle = c.target;
        ctx.lineWidth = next ? 3.5 : 1.5;
        ctx.setLineDash(passed || next ? [] : [5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        const dy = g[0] === 0 && g[1] === 0 ? (k === 3 ? -8 : 8) : 0;
        text(ctx, c, String(k + 1), sx(g[1]), sy(g[0]) + dy, { size: 12, weight: 700, color: c.ink });
      });
      for (const p of POSTS) {
        ctx.beginPath();
        ctx.arc(sx(p[1]), sy(p[0]), 6, 0, Math.PI * 2);
        ctx.fillStyle = c.target;
        ctx.fill();
        ctx.strokeStyle = c.ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      pill(ctx, c, `שערים ${core.prog.gates} / ${GATES.length}`, sx(0), sy(0) + 30, { size: 12, weight: 700, dir: 'rtl' });
    }

    // trail
    const trail = trailRef.current;
    if (trail.length > 1) {
      ctx.strokeStyle = withAlpha(c.track, 0.8);
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      trail.forEach((p, i) => (i === 0 ? ctx.moveTo(sx(p[1]), sy(p[0])) : ctx.lineTo(sx(p[1]), sy(p[0]))));
      ctx.lineTo(sx(f.pos[1]), sy(f.pos[0]));
      ctx.stroke();
    }

    // shadow, then the craft (larger the higher it is)
    const x = sx(f.pos[1]);
    const y = sy(f.pos[0]);
    const lift = Math.min(alt, 6);
    quadGlyph(ctx, c, x + lift * 3, y + lift * 3, eul.yaw, 1, true);
    quadGlyph(ctx, c, x, y, eul.yaw, 1 + lift * 0.05, false);

    // north and scale
    pill(ctx, c, 'צפון ↑', W / 2, 14, { size: 11, color: c.ink2, dir: 'rtl' });
    const barPx = step * ppm;
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, H - 16);
    ctx.lineTo(14 + barPx, H - 16);
    ctx.moveTo(14, H - 21);
    ctx.lineTo(14, H - 11);
    ctx.moveTo(14 + barPx, H - 21);
    ctx.lineTo(14 + barPx, H - 11);
    ctx.stroke();
    pill(ctx, c, `${step} m`, 14 + barPx / 2, H - 29, { size: 11, color: c.ink2 });

    // altitude tape
    const tMax = tapeMax(alt);
    const tx = W - 30;
    const ty0 = 66;
    const ty1 = H - 18;
    const yAlt = (a: number) => ty1 - (Math.min(a, tMax) / tMax) * (ty1 - ty0);
    if (cf.scenario === 'hover-box') {
      ctx.fillStyle = withAlpha(c.target, 0.3);
      ctx.fillRect(tx - 5, yAlt(BOX.altMax), 10, yAlt(BOX.altMin) - yAlt(BOX.altMax));
    }
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, ty0);
    ctx.lineTo(tx, ty1);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let k = 0; k <= 6; k++) {
      const a = (tMax / 6) * k;
      ctx.beginPath();
      ctx.moveTo(tx - 4, yAlt(a));
      ctx.lineTo(tx + 4, yAlt(a));
      ctx.stroke();
      text(ctx, c, String(Math.round(a)), tx - 9, yAlt(a), { size: 10, align: 'right', color: c.ink2 });
    }
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.moveTo(tx + 3, yAlt(alt));
    ctx.lineTo(tx + 13, yAlt(alt) - 6);
    ctx.lineTo(tx + 13, yAlt(alt) + 6);
    ctx.closePath();
    ctx.fill();
    pill(ctx, c, `${fmtNum(alt)} m`, tx - 4, ty0 - 14, { size: 11, weight: 700 });

    // artificial horizon: aircraft symbol fixed, the horizon rolls the other way and drops when the nose goes up
    const R = wide ? 40 : 30;
    const hx = 14 + R;
    const hy = 14 + R;
    const ky = R / 0.7;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, R, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(c.paper, 0.9);
    ctx.fill();
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-eul.roll);
    ctx.translate(0, Math.max(-2 * R, Math.min(2 * R, eul.pitch * ky)));
    ctx.fillStyle = withAlpha(c.thrust, 0.3);
    ctx.fillRect(-4 * R, -4 * R, 8 * R, 4 * R);
    ctx.fillStyle = withAlpha(c.ink, 0.25);
    ctx.fillRect(-4 * R, 0, 8 * R, 4 * R);
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4 * R, 0);
    ctx.lineTo(4 * R, 0);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const d of [-20, -10, 10, 20]) {
      const yy = -(d * Math.PI) / 180 * ky;
      ctx.beginPath();
      ctx.moveTo(-R * 0.25, yy);
      ctx.lineTo(R * 0.25, yy);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hx - R * 0.6, hy);
    ctx.lineTo(hx - R * 0.2, hy);
    ctx.moveTo(hx + R * 0.2, hy);
    ctx.lineTo(hx + R * 0.6, hy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = c.accent;
    ctx.fill();
    ctx.strokeStyle = c.ink2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, R, 0, Math.PI * 2);
    ctx.stroke();

    // status over the map
    if (!runningRef.current && core.flight.t === 0) {
      pill(ctx, c, motionOk ? 'מושהה: לחצו על הפעלה' : 'מצב שקט: הסימולטור עומד', W / 2, H / 2 - 40, { size: 13, weight: 700, dir: 'rtl' });
    }
  }

  const out = (name: string, label: string, value: number, shown: string, unit: string) => (
    <span data-readout={name}>
      {label}{' '}
      <b class="q" dir="ltr">
        <span data-value data-num={String(value)}>
          {shown}
        </span>
        {unit && ` ${unit}`}
      </b>
    </span>
  );
  const r = snap.r;
  const throttlePct = channels(snap.eff, cfg.stickMode).throttle * 100;
  const readout = (
    <>
      {out('throttle', 'מצערת', throttlePct, String(Math.round(throttlePct)), '%')}
      {out('altitude', 'גובה', r.altitude, fmtNum(r.altitude), 'm')}
      {out('speed', 'מהירות אופקית', r.speed, fmtNum(r.speed), 'm/s')}
      {out('roll', 'גלגול', r.roll, fmtNum(r.roll, 0), '°')}
      {out('pitch', 'עלרוד', r.pitch, fmtNum(r.pitch, 0), '°')}
      {out('yaw', 'סבסוב', r.yaw, fmtNum(r.yaw, 0), '°')}
      {cfg.scenario === 'hover-box' && out('boxTime', 'זמן בתיבה', r.boxTime, fmtNum(r.boxTime), 's')}
      {cfg.scenario === 'figure8' && out('gates', 'שערים', r.gates, String(r.gates), `/ ${GATES.length}`)}
      <span data-readout="mode">
        מצב <b class="q" data-value>{MODE_LABEL[cfg.mode]}</b>
      </span>
      {out('time', 'זמן', r.time, fmtNum(r.time), 's')}
    </>
  );

  const padSize = boxW < 420 ? 112 : boxW < 540 ? 128 : 148;
  const caption = (side: 'left' | 'right') => {
    const m = STICK_MODES[cfg.stickMode];
    const axisOf = (a: 'X' | 'Y') => (Object.keys(m) as Channel[]).find((ch) => m[ch] === `${side}${a}`)!;
    return `${CHANNEL_HE[axisOf('Y')]} ↕ · ${CHANNEL_HE[axisOf('X')]} ↔`;
  };
  const stickProps = (side: 'left' | 'right') => ({
    label: side === 'left' ? 'מוט שמאל' : 'מוט ימין',
    value: stickOf(snap.eff, side),
    onChange: (v: { x: number; y: number }) => onStick(side, v),
    springX: springsOnAxis(cfg.stickMode, `${side}X`),
    springY: springsOnAxis(cfg.stickMode, `${side}Y`),
    size: padSize,
    caption: caption(side),
  });

  const muted = { color: 'var(--ink-2)' };
  const controls = (
    <>
      <div class="group" style={{ display: 'flex', justifyContent: 'center', gap: '16px', width: '100%', direction: 'ltr', flexWrap: 'nowrap' }}>
        <Stick {...stickProps('left')} />
        <Stick {...stickProps('right')} />
      </div>
      <div class="group">
        <span style={muted}>מצב טיסה</span>
        {COMMAND_MODES.map((md) => (
          <Toggle
            key={md}
            label={MODE_LABEL[md]}
            on={cfg.mode === md}
            onChange={() => {
              const next = { ...cfgRef.current, mode: md };
              cfgRef.current = next;
              setCfg(next);
              setLive(`${MODE_LABEL[md]}.`);
            }}
          />
        ))}
      </div>
      <div class="group">
        <span style={muted}>מוטות</span>
        {STICK_MODE_IDS.map((sm) => (
          <Toggle key={sm} label={`מצב ${sm}`} on={cfg.stickMode === sm} onChange={() => cfg.stickMode !== sm && doRestart({ ...cfgRef.current, stickMode: sm })} />
        ))}
      </div>
      {offered.length > 1 && (
        <div class="group">
          <span style={muted}>תרחיש</span>
          {offered.map((sc) => (
            <Toggle key={sc} label={SCENARIO_LABEL[sc]} on={cfg.scenario === sc} onChange={() => cfg.scenario !== sc && doRestart({ ...cfgRef.current, scenario: sc })} />
          ))}
        </div>
      )}
      <div class="group">
        {motionOk ? (
          <button type="button" class="toggle on" data-play aria-pressed={running} onClick={() => {
              const v = !runningRef.current;
              runningRef.current = v;
              setRunning(v);
              setLive(v ? 'הסימולטור רץ.' : 'הסימולטור מושהה.');
              // the keys fly the craft only while the map has focus: hand it over at once, so no time is lost
              if (v) canvasRef.current?.focus();
            }}>
            {running ? '⏸ השהיה' : '▶ הפעלה'}
          </button>
        ) : (
          <>
            <span style={muted} data-still-note>
              מצב שקט פעיל (בכפתור ״תנועה״ שבראש הדף), ולכן הסימולטור לא רץ מעצמו.
            </span>
            <button type="button" class="toggle on" data-step-second onClick={stepOneSecond}>
              התקדמו שנייה אחת
            </button>
          </>
        )}
      </div>
      <p style={{ ...muted, fontSize: '0.8rem', margin: 0, width: '100%' }}>
        הדמיה מפושטת: הרחפן עוקב אחרי קצבי הסיבוב שהמוטות מבקשים דרך השהיה פשוטה. היא מתרגלת את המוטות ואינה מודל של רחפן אמיתי, והרחפן מצויר גדול בהרבה מגודלו. טיסה מהמקלדת: לחצו על האיור ואז W/S/A/D למוט השמאלי וחצים למוט הימני.
      </p>
    </>
  );

  return (
    <div ref={wrap}>
      <SimShell
        fig={props.id}
        label={`איור חי: סימולטור טיסה במבט מלמעלה, צפון למעלה, עם סרגל גובה ואופק מלאכותי. תרחיש: ${SCENARIO_LABEL[cfg.scenario]}, ${MODE_LABEL[cfg.mode]}. גובה ${fmtNum(r.altitude)} מטר, מהירות אופקית ${fmtNum(r.speed)} מטר בשנייה.`}
        canvasRef={canvasRef}
        aspect={aspect}
        live={live}
        tasks={tasks}
        readout={readout}
        controls={controls}
        onReset={() => {
          doRestart({ ...cfgRef.current });
          setLive('האיור אופס.');
        }}
      />
    </div>
  );
}
