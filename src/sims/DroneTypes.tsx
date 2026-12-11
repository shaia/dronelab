/**
 * DroneTypes: the four kinds of drone (lesson 1.1). Three views of the same four types: schematic silhouettes
 * (multirotor, fixed wing, helicopter, VTOL), the forces that hold the selected type up (rotor thrust against wing
 * lift and the airflow the wing needs), and a comparison grid in the DOM. The figure is a schematic of a hypothetical
 * 1 kg craft ("לדוגמה"): the wing's lift is proportional to airspeed squared at a fixed angle, a rotor's thrust does
 * not depend on airspeed, a VTOL's wing takes over from its rotors as speed rises (src/sims/dronetypes-model.ts).
 * Efficiency and simplicity are qualitative ("בדרך כלל"), each with its physical reason; no number is empirical.
 *
 * VIEWS  'shape' (default) | 'forces' | 'table'
 *   shape   the four silhouettes side by side (2×2 below 540 px); a click or the chips select a type.
 *   forces  for the selected type: weight, rotor thrust, wing lift and the airflow, and the airspeed slider. At speed
 *           0 the wing's lift vanishes while a rotor's thrust remains.
 *   table   the silhouettes in a strip on the canvas and the grid in the DOM below it: hover, efficiency in cruise,
 *           mechanical simplicity, typical use; a symbol AND a word in every cell.
 *
 * Use:   <Spread figure={DroneTypes} figureProps={{ view: 'shape', tasks: ['can-hover', 'pick-for-mission'] }}>
 *        <Step fig="fig-1-1a" set={{ view: 'forces', type: 'fixed-wing', airspeed: 0 }}>
 *
 * PROPS (all optional; `id` is added by the Spread)
 *   view      'shape' | 'forces' | 'table'. Default 'shape'.
 *   type      'multirotor' | 'fixed-wing' | 'helicopter' | 'vtol'. Default 'multirotor'.
 *   airspeed  0..18 m/s. Default 0.
 *   mission   'survey-hover' | 'indoor' | 'big-field' | 'balcony' (src/data/drone-classes.ts). Default 'survey-hover'.
 *   tasks     task ids below.
 * STEP KEYS  view, type, airspeed, mission (a new mission clears the learner's pick).
 * CONTROLS   view chips; type chips; airspeed slider (dir="ltr", forces view); "who can hover" marks; the mission card
 *            (mission chips, one button per type, the Hebrew reason after a pick); reset ↺.
 * READ-OUTS  data-readout = key, the number in [data-num] (raw, SI) and shown formatted:
 *   airspeed (m/s), weight (N), wing (N), rotor (N), total (N), ratio (total/weight), holds (1 when the lifting forces
 *   at least balance the weight, else 0), marked (how many types the learner has marked as able to hover).
 * TASKS (ticked only by the learner's own change, never by a step, nor by the exact state the last step produced)
 *   can-hover         the learner's marks are exactly the types that can hover (multirotor, helicopter, VTOL).
 *   pick-for-mission  the learner picks a type whose verdict for the shown mission is 'best'.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { markTask } from '~/progress/store';
import { subscribeSteps, type StepState } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { arrow, withAlpha } from './core/ink';
import { iso } from './core/iso';
import SimShell, { Toggle, WideSlider, type TaskDef } from './core/SimShell';
import { DRONE_CLASSES, DRONE_CLASS_IDS, LEVEL_HE, MISSIONS, type DroneClassId, type Verdict } from '~/data/drone-classes';
import {
  AIRSPEED_MAX,
  TASK_IDS,
  VIEWS,
  fmt,
  isMission,
  isType,
  isView,
  keyOf,
  liftSplit,
  missionOf,
  noMarks,
  normalise,
  readouts,
  taskDone,
  type DtState,
  type View,
} from './dronetypes-model';

export interface DroneTypesProps {
  id: string;
  view?: View;
  type?: DroneClassId;
  airspeed?: number;
  mission?: string;
  tasks?: string[];
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const fresh = (p: DroneTypesProps): DtState =>
  normalise({
    view: isView(p.view) ? p.view : 'shape',
    type: isType(p.type) ? p.type : 'multirotor',
    airspeed: num(p.airspeed) ? p.airspeed : 0,
    mission: isMission(p.mission) ? p.mission : MISSIONS[0]!.id,
    marks: noMarks(),
    pick: null,
  });

function applyStep(prev: DtState, st: StepState): DtState {
  const next: DtState = { ...prev, marks: { ...prev.marks } };
  if (isView(st.view)) next.view = st.view;
  if (isType(st.type)) next.type = st.type;
  if (num(st.airspeed)) next.airspeed = st.airspeed;
  if (isMission(st.mission) && st.mission !== prev.mission) {
    next.mission = st.mission;
    next.pick = null;
  }
  return normalise(next);
}

const VIEW_LABEL: Record<View, string> = { shape: 'צורות', forces: 'כוחות', table: 'טבלת השוואה' };

const TASK_LABEL: Record<string, string> = {
  'can-hover': 'סמנו בכפתורי "מי מרחף?" את כל הסוגים שיכולים לרחף במקום, ורק אותם.',
  'pick-for-mission': 'בחרו בכרטיס המשימה את הסוג המתאים ביותר, וקראו את ההסבר שמופיע אחרי הבחירה.',
};

const VERDICT_HE: Record<Verdict, string> = {
  best: '✓ בחירה מתאימה',
  ok: '◆ אפשר להצדיק, אבל יש מתאימה יותר',
  poor: '✗ פחות מתאימה',
};

// ----- layout (CSS px)

const NARROW_W = 540;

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
  ctx.direction = o.dir ?? 'rtl';
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = o.color ?? c.ink;
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** Text on a small paper pill, so it stays legible over the drawing. */
function pill(ctx: CanvasRenderingContext2D, c: Palette, s: string, x: number, y: number, o: { size?: number; weight?: number; color?: string } = {}) {
  const size = o.size ?? 12;
  ctx.save();
  ctx.font = `${o.weight ?? 500} ${size}px ${c.fontUi}`;
  const w = ctx.measureText(s).width + 12;
  ctx.fillStyle = withAlpha(c.paper, 0.92);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.8);
  ctx.fill();
  ctx.restore();
  text(ctx, c, s, x, y, o);
}

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The four type cells: 2×2, or one row. */
function cellsOf(W: number, H: number, grid: boolean): Cell[] {
  return [0, 1, 2, 3].map((i) => (grid ? { x: (i % 2) * (W / 2), y: Math.floor(i / 2) * (H / 2), w: W / 2, h: H / 2 } : { x: i * (W / 4), y: 0, w: W / 4, h: H }));
}


/** A label broken at spaces into lines no wider than maxW. */
function nameLines(ctx: CanvasRenderingContext2D, c: Palette, s: string, maxW: number, size: number): string[] {
  ctx.save();
  ctx.font = `700 ${size}px ${c.fontUi}`;
  const lines: string[] = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const t = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(t).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  ctx.restore();
  return lines;
}

function rotorDisc(ctx: CanvasRenderingContext2D, c: Palette, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(c.thrust, 0.2);
  ctx.fill();
  ctx.strokeStyle = c.thrust;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function wingRect(ctx: CanvasRenderingContext2D, c: Palette, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 2);
  ctx.fillStyle = withAlpha(c.track, 0.28);
  ctx.fill();
  ctx.strokeStyle = c.track;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function bodyEllipse(ctx: CanvasRenderingContext2D, c: Palette, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function line(ctx: CanvasRenderingContext2D, color: string, width: number, x1: number, y1: number, x2: number, y2: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** A schematic top view (nose up). Rotors are discs, wings are rectangles: the shape tells them apart. */
function topGlyph(ctx: CanvasRenderingContext2D, c: Palette, type: DroneClassId, cx: number, cy: number, u: number) {
  ctx.save();
  ctx.translate(cx, cy);
  switch (type) {
    case 'multirotor':
      line(ctx, c.ink, 4, -0.62 * u, -0.62 * u, 0.62 * u, 0.62 * u);
      line(ctx, c.ink, 4, 0.62 * u, -0.62 * u, -0.62 * u, 0.62 * u);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) rotorDisc(ctx, c, sx * 0.62 * u, sy * 0.62 * u, 0.36 * u);
      ctx.beginPath();
      ctx.roundRect(-0.18 * u, -0.18 * u, 0.36 * u, 0.36 * u, 4);
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    case 'fixed-wing':
      wingRect(ctx, c, -0.95 * u, -0.22 * u, 1.9 * u, 0.3 * u);
      wingRect(ctx, c, -0.32 * u, 0.6 * u, 0.64 * u, 0.15 * u);
      bodyEllipse(ctx, c, 0, 0, 0.09 * u, 0.85 * u);
      line(ctx, c.ink, 3, -0.16 * u, -0.88 * u, 0.16 * u, -0.88 * u);
      break;
    case 'helicopter':
      line(ctx, c.ink, 3, 0, 0.2 * u, 0, 0.9 * u);
      ctx.beginPath();
      ctx.arc(0, -0.1 * u, 0.8 * u, 0, Math.PI * 2);
      ctx.fillStyle = withAlpha(c.thrust, 0.1);
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = c.thrust;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      bodyEllipse(ctx, c, 0, -0.1 * u, 0.2 * u, 0.36 * u);
      rotorDisc(ctx, c, 0.13 * u, 0.88 * u, 0.12 * u);
      break;
    case 'vtol':
      wingRect(ctx, c, -0.95 * u, -0.22 * u, 1.9 * u, 0.3 * u);
      wingRect(ctx, c, -0.32 * u, 0.6 * u, 0.64 * u, 0.15 * u);
      for (const sx of [-1, 1]) {
        line(ctx, c.ink, 3, sx * 0.62 * u, -0.42 * u, sx * 0.62 * u, 0.34 * u);
        rotorDisc(ctx, c, sx * 0.62 * u, -0.42 * u, 0.2 * u);
        rotorDisc(ctx, c, sx * 0.62 * u, 0.34 * u, 0.2 * u);
      }
      bodyEllipse(ctx, c, 0, 0, 0.09 * u, 0.85 * u);
      line(ctx, c.ink, 3, -0.16 * u, -0.88 * u, 0.16 * u, -0.88 * u);
      break;
  }
  ctx.restore();
}

interface Anchors {
  /** where the wing's lift arrow starts, relative to the craft centre */
  wing?: { x: number; y: number };
  /** where the rotors' combined thrust arrow starts */
  rotor?: { x: number; y: number };
  /** the bottom of the body, where the weight arrow starts */
  belly: number;
}

/** A schematic side view, nose to the right. Returns where the force arrows start. */
function sideGlyph(ctx: CanvasRenderingContext2D, c: Palette, type: DroneClassId, cx: number, cy: number, u: number): Anchors {
  ctx.save();
  ctx.translate(cx, cy);
  let a: Anchors = { belly: 0 };
  switch (type) {
    case 'multirotor':
      for (const sx of [-1, 1]) {
        line(ctx, c.ink, 3, sx * 0.65 * u, -0.12 * u, sx * 0.65 * u, -0.3 * u);
        line(ctx, c.thrust, 5, sx * 0.4 * u, -0.3 * u, sx * 0.95 * u, -0.3 * u);
      }
      ctx.beginPath();
      ctx.roundRect(-0.4 * u, -0.12 * u, 0.8 * u, 0.24 * u, 5);
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      a = { rotor: { x: 0, y: -0.3 * u }, belly: 0.12 * u };
      break;
    case 'helicopter':
      line(ctx, c.ink, 3, -0.5 * u, -0.05 * u, -1.25 * u, -0.15 * u);
      line(ctx, c.thrust, 4, -1.25 * u, -0.38 * u, -1.25 * u, 0.06 * u);
      line(ctx, c.ink, 3, 0, -0.24 * u, 0, -0.45 * u);
      line(ctx, c.thrust, 5, -1.0 * u, -0.45 * u, 1.0 * u, -0.45 * u);
      bodyEllipse(ctx, c, 0, 0, 0.5 * u, 0.24 * u);
      a = { rotor: { x: 0, y: -0.45 * u }, belly: 0.24 * u };
      break;
    case 'fixed-wing':
      bodyEllipse(ctx, c, 0, 0, 0.95 * u, 0.13 * u);
      line(ctx, c.track, 7, -0.2 * u, 0, 0.35 * u, 0);
      ctx.beginPath();
      ctx.moveTo(-0.95 * u, -0.05 * u);
      ctx.lineTo(-0.7 * u, -0.05 * u);
      ctx.lineTo(-0.95 * u, -0.34 * u);
      ctx.closePath();
      ctx.fillStyle = withAlpha(c.track, 0.28);
      ctx.fill();
      ctx.strokeStyle = c.track;
      ctx.lineWidth = 2;
      ctx.stroke();
      line(ctx, c.ink, 3, 0.97 * u, -0.22 * u, 0.97 * u, 0.22 * u);
      a = { wing: { x: 0.07 * u, y: -0.13 * u }, belly: 0.13 * u };
      break;
    case 'vtol':
      for (const x of [-0.7 * u, 0.62 * u]) {
        line(ctx, c.ink, 3, x, 0, x, -0.34 * u);
        line(ctx, c.thrust, 5, x - 0.24 * u, -0.34 * u, x + 0.24 * u, -0.34 * u);
      }
      bodyEllipse(ctx, c, 0, 0, 0.95 * u, 0.13 * u);
      line(ctx, c.track, 7, -0.2 * u, 0, 0.35 * u, 0);
      line(ctx, c.ink, 3, 0.97 * u, -0.22 * u, 0.97 * u, 0.22 * u);
      a = { wing: { x: -0.05 * u, y: -0.13 * u }, rotor: { x: 0.62 * u, y: -0.34 * u }, belly: 0.13 * u };
      break;
  }
  ctx.restore();
  return a;
}

export default function DroneTypes(props: DroneTypesProps) {
  const [s, setS] = useState<DtState>(() => fresh(props));
  const [live, setLive] = useState('');
  const [wrap, boxW] = useWidth();
  const sRef = useRef(s);
  sRef.current = s;
  const stepKey = useRef<string | null>(null);

  const r = readouts(s);
  const cls = DRONE_CLASSES[s.type];
  const mission = missionOf(s);
  const wide = boxW >= NARROW_W;
  const tasks: TaskDef[] = (props.tasks ?? []).filter((t) => (TASK_IDS as readonly string[]).includes(t)).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));

  const userSet = (raw: DtState) => {
    const next = normalise(raw);
    const changed = keyOf(next) !== keyOf(sRef.current);
    sRef.current = next;
    setS(next);
    if (!changed || keyOf(next) === stepKey.current) return;
    for (const id of props.tasks ?? []) if (taskDone(id, next)) markTask(`${props.id}:${id}`);
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = applyStep(prev, st);
          stepKey.current = keyOf(next);
          return next;
        });
      }),
    [props.id],
  );

  useEffect(() => {
    const id = setTimeout(() => {
      const base = `${VIEW_LABEL[s.view]}. סוג נבחר: ${cls.name}.`;
      setLive(
        s.view === 'forces'
          ? `${base} מהירות אוויר ${fmt(r.airspeed)} מטר לשנייה. עילוי הכנף ${fmt(r.wing)} ניוטון, דחף הרוטורים ${fmt(r.rotor)} ניוטון, משקל ${fmt(r.weight)} ניוטון. ${r.holds ? 'הכוחות מחזיקים את המשקל.' : 'הכוחות קטנים מהמשקל.'}`
          : base,
      );
    }, 400);
    return () => clearTimeout(id);
  }, [keyOf(s)]);

  // the canvas strip of silhouettes (shape and table views) is a grid on a narrow screen in the shape view only
  const grid = s.view === 'shape' && !wide;

  const draw = ({ ctx, view, palette: c }: FrameInfo) => {
    const W = view.w;
    const H = view.h;
    if (s.view !== 'forces') {
      const strip = s.view === 'table';
      cellsOf(W, H, grid).forEach((cell, i) => {
        const id = DRONE_CLASS_IDS[i]!;
        const selected = id === s.type;
        if (selected) {
          ctx.beginPath();
          ctx.roundRect(cell.x + 4, cell.y + 4, cell.w - 8, cell.h - 8, 10);
          ctx.fillStyle = withAlpha(c.accent, 0.08);
          ctx.fill();
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        const u = Math.min(cell.w * 0.4, cell.h * (strip ? 0.3 : 0.32));
        topGlyph(ctx, c, id, cell.x + cell.w / 2, cell.y + cell.h * (strip ? 0.4 : 0.42), u);
        const size = wide || grid ? 13 : 11;
        nameLines(ctx, c, `${selected ? '● ' : ''}${DRONE_CLASSES[id].name}`, cell.w - 10, size).forEach((ln, k) =>
          text(ctx, c, ln, cell.x + cell.w / 2, cell.y + cell.h * (strip ? 0.74 : 0.8) + k * (size + 3), { size, weight: 700 }),
        );
        if (!strip) text(ctx, c, `מרים: ${DRONE_CLASSES[id].liftHe}`, cell.x + cell.w / 2, cell.y + cell.h * 0.91, { size: 11, color: c.ink2 });
      });
      return;
    }
    // ----- forces view: side view, nose to the right
    const u = Math.min(W * 0.26, H * 0.26);
    const cx = W * 0.46;
    const cy = H * 0.6;
    const Lw = H * 0.2;
    const split = liftSplit(s.type, s.airspeed);
    const anchors = sideGlyph(ctx, c, s.type, cx, cy, u);
    // airflow across the craft, moving from nose to tail (leftwards), as long as the airspeed
    const flow = (s.airspeed / AIRSPEED_MAX) * 1.2 * u;
    if (flow > 4) {
      for (let k = 0; k < 5; k++) {
        const y = cy + (k - 2) * 0.2 * u;
        arrow(ctx, cx + 1.75 * u, y, cx + 1.75 * u - flow, y, { color: c.ink3, width: 1.5, head: 7 });
      }
      pill(ctx, c, 'זרימת אוויר', cx + 1.75 * u - flow / 2, cy - 0.75 * u, { size: 11, color: c.ink2 });
    }
    // weight, always the same
    const wx = cx + 0.05 * u;
    arrow(ctx, wx, cy + anchors.belly, wx, cy + anchors.belly + Lw, { color: c.ink, width: 3, head: 11 });
    pill(ctx, c, 'משקל', wx + 34, cy + anchors.belly + Lw * 0.6, { size: 12, weight: 700 });
    const Lcap = 2.25;
    if (anchors.rotor) {
      const len = Lw * Math.min(Lcap, split.rotor);
      const ax = cx + anchors.rotor.x;
      const ay = cy + anchors.rotor.y;
      if (len > 1) arrow(ctx, ax, ay, ax, ay - len, { color: c.thrust, width: 3.5, head: 11 });
      pill(ctx, c, split.rotor > 1e-9 ? 'דחף הרוטורים' : 'דחף הרוטורים: אפס', ax, Math.min(ay - len, ay - 4) - 14, { size: 12, weight: 700, color: c.thrust });
    }
    if (anchors.wing) {
      const len = Lw * Math.min(Lcap, split.wing);
      const ax = cx + anchors.wing.x;
      const ay = cy + anchors.wing.y;
      if (len > 1) {
        ctx.save();
        ctx.setLineDash([9, 5]);
        arrow(ctx, ax, ay, ax, ay - len, { color: c.track, width: 3.5, head: 11 });
        ctx.restore();
      }
      pill(ctx, c, split.wing > 1e-9 ? 'עילוי הכנף' : 'עילוי הכנף: אפס', ax, Math.min(ay - len, ay - 4) - 14, { size: 12, weight: 700, color: c.track });
    }
    const holds = split.wing + split.rotor >= 1 - 1e-9;
    pill(ctx, c, holds ? '✓ הכוחות מחזיקים את המשקל' : '✗ הכוחות קטנים מהמשקל: הרחפן יורד', W / 2, H - 14, { size: 12, weight: 700 });
  };

  const aspect = s.view === 'forces' ? (wide ? 1.7 : 1.15) : s.view === 'table' ? (wide ? 4 : 3.2) : wide ? 2.1 : 1;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1 / aspect, animate: false });
  useEffect(invalidate, [s, boxW]);

  const onPointerDown = (e: PointerEvent) => {
    if (s.view === 'forces') return;
    const el = e.currentTarget as HTMLCanvasElement;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const i = cellsOf(rect.width, rect.height, grid).findIndex((c) => px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h);
    if (i >= 0) userSet({ ...sRef.current, type: DRONE_CLASS_IDS[i]! });
  };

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
  const readout = (
    <>
      {out('airspeed', 'מהירות אוויר', r.airspeed, fmt(r.airspeed), 'm/s')}
      {out('weight', 'משקל (דוגמה)', r.weight, fmt(r.weight), 'N')}
      {out('wing', 'עילוי הכנף', r.wing, fmt(r.wing), 'N')}
      {out('rotor', 'דחף הרוטורים', r.rotor, fmt(r.rotor), 'N')}
      {out('total', 'סך הכוחות כלפי מעלה', r.total, fmt(r.total), 'N')}
      {out('ratio', 'סך הכוחות/משקל', r.ratio, fmt(r.ratio), '')}
      {out('holds', 'מחזיק את המשקל', r.holds, r.holds ? 'כן' : 'לא', '')}
      {out('marked', 'סימנתם כמרחפים', r.marked, String(r.marked), '')}
    </>
  );

  const head = { margin: '0', width: '100%', color: 'var(--ink-2)', fontSize: '0.85rem', fontWeight: 600 } as const;
  const cellStyle = { border: '1px solid var(--rule)', padding: '4px 5px', verticalAlign: 'top', textAlign: 'start', overflowWrap: 'anywhere' } as const;

  const table = (
    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
      <caption style={{ captionSide: 'top', textAlign: 'start', color: 'var(--ink-2)', paddingBottom: '4px' }}>השוואה איכותית. ״בדרך כלל״ פירושו שיש חריגים; הסיבה הפיזיקלית כתובה בכל תא.</caption>
      <thead>
        <tr>
          <th style={{ ...cellStyle, width: '20%' }}>סוג</th>
          <th style={{ ...cellStyle, width: '15%' }}>ריחוף</th>
          <th style={{ ...cellStyle, width: '24%' }}>יעילות בשיוט</th>
          <th style={{ ...cellStyle, width: '21%' }}>פשטות מכנית</th>
          <th style={{ ...cellStyle, width: '20%' }}>שימוש אופייני</th>
        </tr>
      </thead>
      <tbody>
        {DRONE_CLASS_IDS.map((id) => {
          const k = DRONE_CLASSES[id];
          return (
            <tr key={id} style={{ background: id === s.type ? 'var(--paper-2)' : 'transparent' }}>
              <th scope="row" style={{ ...cellStyle, fontWeight: id === s.type ? 700 : 500 }}>
                {k.name}
              </th>
              <td style={cellStyle} data-cell="hover">
                <b>{k.canHover ? '✓ כן' : '✗ לא'}</b>
                <br />
                <span style={{ color: 'var(--ink-2)' }}>{k.canHover ? 'מרחף במקום' : 'חייב תנועה'}</span>
              </td>
              <td style={cellStyle} data-cell="cruise">
                <b>
                  {LEVEL_HE[k.table.cruise].symbol} {LEVEL_HE[k.table.cruise].word}
                </b>
                <br />
                <span style={{ color: 'var(--ink-2)' }}>{k.table.cruiseWhy}</span>
              </td>
              <td style={cellStyle} data-cell="simplicity">
                <b>
                  {LEVEL_HE[k.table.simplicity].symbol} {LEVEL_HE[k.table.simplicity].word}
                </b>
                <br />
                <span style={{ color: 'var(--ink-2)' }}>{k.table.simplicityWhy}</span>
              </td>
              <td style={cellStyle} data-cell="use">
                {k.table.use}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  const picked = s.pick ? { verdict: mission.verdict[s.pick], reason: mission.reason[s.pick] } : null;

  const controls = (
    <>
      <div class="group">
        {VIEWS.map((v) => (
          <Toggle key={v} label={VIEW_LABEL[v]} on={s.view === v} onChange={() => userSet({ ...sRef.current, view: v })} />
        ))}
      </div>
      <div class="group">
        {DRONE_CLASS_IDS.map((id) => (
          <Toggle key={id} label={DRONE_CLASSES[id].name} on={s.type === id} onChange={() => userSet({ ...sRef.current, type: id })} />
        ))}
      </div>
      {s.view === 'forces' && (
        <div class="group" style={{ display: 'grid', gap: '6px', width: '100%' }}>
          <WideSlider label="מהירות אוויר (מהירות התנועה קדימה)" value={s.airspeed} min={0} max={AIRSPEED_MAX} step={0.5} format={(v) => iso(`${fmt(v)} m/s`)} onChange={(v) => userSet({ ...sRef.current, airspeed: v })} />
        </div>
      )}
      <div style={{ width: '100%', color: 'var(--ink)', fontSize: '0.88rem', lineHeight: 1.5 }}>
        <b>{cls.name}</b>: {cls.holdsUp} {cls.hoverWhy} <span style={{ color: 'var(--ink-2)' }}>היגוי: {cls.steering}</span>
      </div>
      {s.view === 'table' && <div style={{ width: '100%' }}>{table}</div>}
      <div class="group" role="group" aria-label="מי מרחף?">
        <p style={head}>מי מרחף? סמנו את כל הסוגים שיכולים לרחף במקום:</p>
        {DRONE_CLASS_IDS.map((id) => (
          <Toggle
            key={id}
            label={`${s.marks[id] ? '✓ ' : ''}${DRONE_CLASSES[id].name}`}
            on={s.marks[id]}
            onChange={(v) => userSet({ ...sRef.current, marks: { ...sRef.current.marks, [id]: v } })}
          />
        ))}
      </div>
      <div class="group" role="group" aria-label="כרטיס משימה" style={{ width: '100%' }}>
        <p style={head}>כרטיס משימה: בחרו את הסוג המתאים ביותר.</p>
        {MISSIONS.map((m) => (
          <Toggle key={m.id} label={m.title} on={s.mission === m.id} onChange={() => userSet({ ...sRef.current, mission: m.id, pick: null })} />
        ))}
        <p style={{ margin: '0', width: '100%', lineHeight: 1.5 }}>{mission.text}</p>
        {DRONE_CLASS_IDS.map((id) => (
          <Toggle key={id} label={DRONE_CLASSES[id].name} on={s.pick === id} onChange={() => userSet({ ...sRef.current, pick: id })} />
        ))}
        {picked && (
          <p data-pick-result={picked.verdict} style={{ margin: '0', width: '100%', lineHeight: 1.5 }}>
            <b>{VERDICT_HE[picked.verdict]}.</b> {picked.reason}
          </p>
        )}
      </div>
    </>
  );

  return (
    <div ref={wrap}>
      <SimShell
        fig={props.id}
        label={`איור חי: ארבעה סוגי רחפנים (רב-רוטור, כנף קבועה, מסוק, המראה ונחיתה אנכית). תצוגה: ${VIEW_LABEL[s.view]}. סוג נבחר: ${cls.name}, מרים באמצעות ${cls.liftHe}. ${cls.canHover ? 'יכול לרחף.' : 'לא יכול לרחף.'}`}
        canvasRef={canvasRef}
        aspect={aspect}
        live={live}
        tasks={tasks}
        readout={readout}
        controls={controls}
        onPointerDown={onPointerDown}
        cursor={s.view === 'forces' ? 'default' : 'pointer'}
        onReset={() => {
          const f = fresh(props);
          sRef.current = f;
          setS(f);
          stepKey.current = null;
          setLive('האיור אופס.');
        }}
      />
    </div>
  );
}
