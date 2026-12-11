/**
 * QuadAnatomy: the parts of a multirotor and what each one does (lesson 1.2). A schematic top view of a 5-inch-style
 * X quad (forward = up on screen, an LTR canvas): frame and arms, four motors with propeller discs, four ESCs, the
 * flight controller in the middle, the receiver and its antenna at the back, the battery on top (drawn offset), and
 * the transmitter off the craft, beside it (below it on a narrow screen), joined to the receiver by a wavy radio link.
 * Two paths can be drawn over the parts: the POWER path (thick solid, --power) and the SIGNAL path (thin dashed, wavy
 * over the air, --signal), each with arrowheads in the direction of flow. The figure is schematic: positions and sizes
 * carry no scale, and an edge is a straight line between two part centres.
 *
 * MODES  select (default) | trace
 *   select  a click, or the keyboard, selects a part: a ring marks it and a read-out line gives its Hebrew name and job.
 *   trace   (`trace: 'power' | 'signal'`) the learner builds a path by clicking parts in order: each correct click
 *           extends the drawn path (numbered), a wrong click changes nothing and gives a short Hebrew hint (which
 *           connection does not exist, and why). Clicking the first part again starts over.
 *
 * Use:   <Spread figure={QuadAnatomy} figureProps={{ path: 'power', tasks: ['find-fc', 'trace-power'] }}>
 *        <Step fig="fig-1-2a" set={{ highlight: 'fc', path: 'signal', exploded: 0.6 }}>
 *
 * PROPS (all optional; `id` is added by the Spread)
 *   escLayout  'arms' (an ESC on each arm, default) | '4in1' (the four ESCs on one board under the flight controller).
 *   path       'none' (default) | 'power' | 'signal': the overlay.
 *   exploded   0..1: 0 assembled (default), 1 exploded (parts move apart along their direction from the centre).
 *   show       which parts are visible: 'all' (default) | 'craft' (without the transmitter) | 'frame' (frame, arms,
 *              motors, propellers) | 'power' | 'signal', or a list of part ids (src/data/components.ts).
 *   trace      'none' (default) | 'power' | 'signal': the starting mode.
 *   highlight  a part id drawn with a dashed halo (the text points at it); not a selection.
 *   tasks      task ids below.
 * STEP KEYS  highlight, path, exploded, show, trace (clears the path built so far), escLayout.
 * CONTROLS   path chips (none, power, signal); trace chips (shown when a trace task is offered) and a restart chip;
 *            ESC-layout chips; one slider "explode" (dir="ltr"); reset ↺.
 *            Canvas: click or tap a part; keyboard (focus the canvas): Tab / Shift+Tab moves the focus ring through the
 *            visible parts in list order, the arrows move it to the nearest part in that direction, Enter or Space
 *            selects (in trace mode: the same as a click).
 * READ-OUTS  data-readout = key, the number in [data-num]:
 *   selected (data-id = the part id, '' for none; data-num = 1-based position of the part in NODES, 0 for none; the text
 *             is its Hebrew name, with the English hobby name once in parentheses), job (the part's one-line job),
 *   pathLength (hops of the path drawn by the overlay: power battery→propeller 3, signal transmitter→motor 4, none 0),
 *   traceProgress (parts of the shortest valid trace clicked so far, "n מתוך N"; data-num = n),
 *   hint (the hint of the last wrong click; empty otherwise).
 *   For tests, a hidden list `ul[data-parts]` has data-focus (the focused part id), data-w / data-h (the canvas size in
 *   CSS px) and one `li[data-part=<id>][data-cx][data-cy]` per visible part, in keyboard order, with the part's centre in
 *   CSS px from the canvas's top-left corner.
 * TASKS (ticked only by the learner's own click or key, never by a step)
 *   trace-power   in trace mode 'power', click battery → an ESC → that ESC's motor (→ its propeller) in order.
 *   trace-signal  in trace mode 'signal', click transmitter → receiver → flight controller → an ESC → its motor in order.
 *   find-fc       select the flight controller.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { markTask } from '~/progress/store';
import { subscribeSteps, type StepState } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import SimShell, { Toggle, WideSlider, type TaskDef } from './core/SimShell';
import { CORNERS, EDGES, NODES, NODE_BY_ID, fullName, plainName, type EdgeKind, type PartNode } from '~/data/components';
import {
  ESC_LAYOUTS,
  PATHS,
  TASK_IDS,
  TRACE_MODES,
  boxAspect,
  clamp01,
  hitTest,
  isShow,
  neighbour,
  nodePositions,
  nodeRadius,
  overlayEdges,
  readouts,
  stepFocus,
  toScreen,
  toWorld,
  traceProgress,
  traceStep,
  viewTransform,
  visibleSet,
  worldBox,
  type Arrow,
  type EscLayout,
  type PathMode,
  type Pt,
  type Show,
  type TraceMode,
} from './quadanatomy-model';

export interface QuadAnatomyProps {
  id: string;
  escLayout?: EscLayout;
  path?: PathMode;
  exploded?: number;
  show?: Show;
  trace?: TraceMode;
  highlight?: string;
  tasks?: string[];
}

interface State {
  escLayout: EscLayout;
  path: PathMode;
  exploded: number;
  show: Show;
  trace: TraceMode;
  highlight: string | null;
  selected: string | null;
  focus: string | null;
  seq: string[];
  hint: string;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPath = (v: unknown): v is PathMode => typeof v === 'string' && (PATHS as readonly string[]).includes(v);
const isTrace = (v: unknown): v is TraceMode => typeof v === 'string' && (TRACE_MODES as readonly string[]).includes(v);
const isLayout = (v: unknown): v is EscLayout => typeof v === 'string' && (ESC_LAYOUTS as readonly string[]).includes(v);
const isPart = (v: unknown): v is string => typeof v === 'string' && v in NODE_BY_ID;

const fresh = (p: QuadAnatomyProps): State => ({
  escLayout: isLayout(p.escLayout) ? p.escLayout : 'arms',
  path: isPath(p.path) ? p.path : 'none',
  exploded: num(p.exploded) ? clamp01(p.exploded) : 0,
  show: isShow(p.show) ? p.show : 'all',
  trace: isTrace(p.trace) ? p.trace : 'none',
  highlight: isPart(p.highlight) ? p.highlight : null,
  selected: null,
  focus: null,
  seq: [],
  hint: '',
});

function applyStep(prev: State, st: StepState): State {
  const next: State = { ...prev };
  if (isLayout(st.escLayout)) next.escLayout = st.escLayout;
  if (isPath(st.path)) next.path = st.path;
  if (num(st.exploded)) next.exploded = clamp01(st.exploded);
  if (isShow(st.show)) next.show = st.show;
  if (isTrace(st.trace)) {
    next.trace = st.trace;
    next.seq = [];
    next.hint = '';
  }
  if ('highlight' in st) next.highlight = isPart(st.highlight) ? st.highlight : null;
  return next;
}

const PATH_LABEL: Record<PathMode, string> = { none: 'בלי נתיב', power: 'נתיב החשמל', signal: 'נתיב האות' };
const TRACE_LABEL: Record<TraceMode, string> = { none: 'מצב בחירה', power: 'מעקב אחרי החשמל', signal: 'מעקב אחרי האות' };
const LAYOUT_LABEL: Record<EscLayout, string> = { arms: 'בקר מהירות על כל זרוע', '4in1': 'ארבעה בקרים בלוח אחד' };

const TASK_LABEL: Record<string, string> = {
  'trace-power': 'עקבו אחרי נתיב החשמל: במצב "מעקב אחרי החשמל" לחצו לפי הסדר על הסוללה, על בקר מהירות ועל המנוע שלו.',
  'trace-signal': 'עקבו אחרי נתיב האות: במצב "מעקב אחרי האות" לחצו לפי הסדר על המשדר, המקלט, בקר הטיסה, בקר מהירות ועל המנוע שלו.',
  'find-fc': 'מצאו את בקר הטיסה ובחרו בו, בלחיצה או במקלדת.',
};

// ----- layout (CSS px)

const NARROW_W = 540;
const TOUCH_PX = 16;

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

/** The canvas's own size in CSS px (0, 0 until measured). */
function useSize(ref: { current: HTMLCanvasElement | null }): [number, number] {
  const [sz, setSz] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width * 10) / 10;
      const h = Math.round(r.height * 10) / 10;
      setSz((p) => (p[0] === w && p[1] === h ? p : [w, h]));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  return sz;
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

/** Text on a small paper pill, so it stays legible over arms and lines. */
function pill(ctx: CanvasRenderingContext2D, c: Palette, s: string, x: number, y: number, o: { size?: number; weight?: number; color?: string } = {}) {
  const size = o.size ?? 11;
  ctx.save();
  ctx.font = `${o.weight ?? 600} ${size}px ${c.fontUi}`;
  const w = ctx.measureText(s).width + 10;
  ctx.fillStyle = withAlpha(c.paper, 0.92);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.75, w, size * 1.5, size * 0.75);
  ctx.fill();
  ctx.restore();
  text(ctx, c, s, x, y, o);
}

/** Text that shrinks (down to 8 px) until it fits `maxW`, for labels inside a part. */
function fitText(ctx: CanvasRenderingContext2D, c: Palette, s: string, x: number, y: number, maxW: number) {
  let size = 11;
  ctx.save();
  while (size > 8) {
    ctx.font = `600 ${size}px ${c.fontUi}`;
    if (ctx.measureText(s).width <= maxW) break;
    size -= 1;
  }
  ctx.restore();
  text(ctx, c, s, x, y, { size, weight: 600 });
}

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, ux: number, uy: number, size: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - ux * size - uy * size * 0.5, y - uy * size + ux * size * 0.5);
  ctx.lineTo(x - ux * size + uy * size * 0.5, y - uy * size - ux * size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** One directed edge between two screen points: power thick solid, signal thin dashed, radio wavy, mechanical plain grey. */
function drawEdge(ctx: CanvasRenderingContext2D, c: Palette, kind: EdgeKind, a: Pt, b: Pt, ra: number, rb: number, emph: boolean) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy);
  const ux = dx / (L || 1);
  const uy = dy / (L || 1);
  const x0 = a[0] + ux * (ra + 2);
  const y0 = a[1] + uy * (ra + 2);
  const x1 = b[0] - ux * (rb + 3);
  const y1 = b[1] - uy * (rb + 3);
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 10) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const bump = emph ? 1 : 0;
  let color = c.ink3;
  let width = 2.2;
  let head = 7;
  let dash: number[] = [];
  if (kind === 'power') {
    color = c.power;
    width = 4 + bump;
    head = 12;
  } else if (kind === 'signal') {
    color = c.signal;
    width = 1.8 + bump;
    head = 9;
    dash = [7, 5];
  } else if (kind === 'radio') {
    color = c.signal;
    width = 1.8 + bump;
    head = 9;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  if (kind === 'radio') {
    const px = -uy;
    const py = ux;
    const stop = len - head * 0.6;
    for (let t = 0; t <= stop; t += 2) {
      const w = Math.sin((t / 16) * Math.PI * 2) * 5 * Math.min(1, t / 12, (stop - t) / 12 + 0.01);
      const x = x0 + ux * t + px * w;
      const y = y0 + uy * t + py * w;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 - ux * head * 0.6, y1 - uy * head * 0.6);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  arrowHead(ctx, x1, y1, ux, uy, head, color);
  ctx.restore();
}

export default function QuadAnatomy(props: QuadAnatomyProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const [hasFocus, setHasFocus] = useState(false);
  const [cursor, setCursor] = useState('default');
  const [wrap, boxW] = useWidth();
  const sRef = useRef(s);
  sRef.current = s;
  const pointerFlag = useRef(false);
  const orderRef = useRef<string[]>([]);

  const narrow = boxW < NARROW_W;
  const box = worldBox(narrow);
  const aspect = boxAspect(box);
  const visible = visibleSet(s.show);
  const order = NODES.filter((n) => visible.has(n.id)).map((n) => n.id);
  orderRef.current = order;
  const pos = nodePositions({ escLayout: s.escLayout, narrow, explode: s.exploded });
  const r = readouts(s);
  const offered = (props.tasks ?? []).filter((t) => (TASK_IDS as readonly string[]).includes(t));
  const tasks: TaskDef[] = offered.map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const canTrace = offered.some((t) => t.startsWith('trace-'));

  const commit = (fn: (p: State) => State) => {
    const next = fn(sRef.current);
    sRef.current = next;
    setS(next);
  };

  /** A click or Enter on a part: select it, and in trace mode extend the path. Only here do tasks tick. */
  const activate = (id: string) => {
    const prev = sRef.current;
    const node = NODE_BY_ID[id];
    if (!node) return;
    let seq = prev.seq;
    let hint = '';
    let completedNow = false;
    if (prev.trace !== 'none') {
      const wasDone = traceProgress(prev.trace, prev.seq).complete;
      const res = traceStep(prev.trace, prev.seq, id);
      seq = res.seq;
      hint = res.status === 'wrong' ? res.hint : '';
      completedNow = res.status === 'ok' && res.complete && !wasDone;
    }
    commit((p) => ({ ...p, selected: id, focus: id, seq, hint }));
    setLive(hint ? hint : `${fullName(node)}. ${node.job}`);
    if (id === 'fc' && offered.includes('find-fc')) markTask(`${props.id}:find-fc`);
    if (completedNow && prev.trace !== 'none' && offered.includes(`trace-${prev.trace}`)) markTask(`${props.id}:trace-${prev.trace}`);
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = applyStep(prev, st);
          sRef.current = next;
          return next;
        });
      }),
    [props.id],
  );

  // ----- drawing

  const draw = ({ ctx, view, palette: c }: FrameInfo) => {
    const T = viewTransform(box, view.w, view.h);
    const sc = T.s;
    const P = (id: string): Pt => toScreen(T, pos[id]!);
    const vis = (id: string) => visible.has(id);
    const O = toScreen(T, [0, 0]);
    const rr = (n: PartNode, pad = 0): [number, number] => {
      const sh = n.shape;
      return sh.t === 'rect' ? [sh.hw * sc + pad, sh.hh * sc + pad] : sh.t === 'circle' ? [sh.r * sc + pad, sh.r * sc + pad] : [0, 0];
    };
    const small = view.w < 420;

    // arms: from the centre to the motors' home positions, so an exploded motor leaves a gap
    const armW = Math.max(6, 0.055 * sc);
    if (vis('arms')) {
      ctx.save();
      ctx.strokeStyle = c.ink2;
      ctx.lineWidth = armW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const k of CORNERS) {
        const m = toScreen(T, NODE_BY_ID[`motor${k}`]!.pos);
        ctx.moveTo(O[0], O[1]);
        ctx.lineTo(m[0], m[1]);
      }
      ctx.stroke();
      ctx.restore();
    }

    // frame plate with the nose marker (forward = up)
    if (vis('frame')) {
      const n = NODE_BY_ID.frame!;
      const [x, y] = P('frame');
      const [w, h] = rr(n);
      ctx.fillStyle = c.paper;
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.moveTo(x, y - h + 4);
      ctx.lineTo(x - 7, y - h + 17);
      ctx.lineTo(x + 7, y - h + 17);
      ctx.closePath();
      ctx.fill();
      pill(ctx, c, 'קדימה', x, y - h - 12, { size: 11, color: c.ink2 });
    }

    // the four-in-one board behind the ESCs
    if (s.escLayout === '4in1') {
      const es = CORNERS.filter((k) => vis(`esc${k}`)).map((k) => P(`esc${k}`));
      if (es.length === 4) {
        const xs = es.map((p) => p[0]);
        const ys = es.map((p) => p[1]);
        const pad = 0.1 * sc;
        ctx.save();
        ctx.fillStyle = withAlpha(c.paper2, 0.8);
        ctx.strokeStyle = c.ink3;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // propeller discs (translucent, under the lines): two blades across the disc
    for (const k of CORNERS) {
      const id = `prop${k}`;
      if (!vis(id)) continue;
      const n = NODE_BY_ID[id]!;
      const [x, y] = P(id);
      const [rad] = rr(n);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = withAlpha(c.ink, 0.05);
      ctx.fill();
      ctx.strokeStyle = c.ink3;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const a = (n.dir[0] * n.dir[1] > 0 ? 1 : -1) * 0.5;
      ctx.strokeStyle = withAlpha(c.ink2, 0.55);
      ctx.lineWidth = Math.max(4, 0.045 * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * rad * 0.9, y - Math.sin(a) * rad * 0.9);
      ctx.lineTo(x + Math.cos(a) * rad * 0.9, y + Math.sin(a) * rad * 0.9);
      ctx.stroke();
      ctx.restore();
    }

    // path overlay and traced edges
    const drawn = new Map<string, { kind: EdgeKind; from: string; to: string; emph: boolean }>();
    for (const e of overlayEdges(s.path)) drawn.set(`${e.from}>${e.to}`, { kind: e.kind, from: e.from, to: e.to, emph: false });
    for (let i = 1; i < s.seq.length; i++) {
      const e = EDGES.find((x) => x.from === s.seq[i - 1] && x.to === s.seq[i]);
      if (e) drawn.set(`${e.from}>${e.to}`, { kind: e.kind, from: e.from, to: e.to, emph: true });
    }
    for (const d of drawn.values()) {
      if (!vis(d.from) || !vis(d.to)) continue;
      drawEdge(ctx, c, d.kind, P(d.from), P(d.to), nodeRadius(NODE_BY_ID[d.from]!) * sc, nodeRadius(NODE_BY_ID[d.to]!) * sc, d.emph);
    }

    // ESCs
    for (const k of CORNERS) {
      const id = `esc${k}`;
      if (!vis(id)) continue;
      const [x, y] = P(id);
      const [w, h] = rr(NODE_BY_ID[id]!);
      ctx.fillStyle = c.paper2;
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = c.ink3;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.6, y - h * 0.25);
      ctx.lineTo(x + w * 0.6, y - h * 0.25);
      ctx.moveTo(x - w * 0.6, y + h * 0.3);
      ctx.lineTo(x + w * 0.6, y + h * 0.3);
      ctx.stroke();
    }

    // battery (with its connector stub toward the flight controller)
    if (vis('battery')) {
      const [x, y] = P('battery');
      const [w, h] = rr(NODE_BY_ID.battery!);
      ctx.fillStyle = withAlpha(c.power, 0.2);
      ctx.strokeStyle = c.power;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.power;
      ctx.fillRect(x - 5, y - h - 5, 10, 6);
      fitText(ctx, c, 'סוללה', x, y, 2 * w - 8);
    }

    // receiver and antenna
    if (vis('rx')) {
      const [x, y] = P('rx');
      const [w, h] = rr(NODE_BY_ID.rx!);
      ctx.fillStyle = c.paper;
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 3);
      ctx.fill();
      ctx.stroke();
    }
    if (vis('antenna')) {
      const [x, y] = P('antenna');
      if (vis('rx')) {
        const [rx0, ry0] = P('rx');
        ctx.strokeStyle = c.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx0, ry0);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, 0.05 * sc), 0, Math.PI * 2);
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // flight controller
    if (vis('fc')) {
      const [x, y] = P('fc');
      const [w, h] = rr(NODE_BY_ID.fc!);
      ctx.fillStyle = c.paper;
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.ink3;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        ctx.beginPath();
        ctx.arc(x + sx * (w - 5), y + sy * (h - 5), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      fitText(ctx, c, 'בקר טיסה', x, y, 2 * w - 14);
    }

    // motors
    for (const k of CORNERS) {
      const id = `motor${k}`;
      if (!vis(id)) continue;
      const [x, y] = P(id);
      const [rad] = rr(NODE_BY_ID[id]!);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(7, rad), 0, Math.PI * 2);
      ctx.fillStyle = c.ink2;
      ctx.fill();
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, rad * 0.3), 0, Math.PI * 2);
      ctx.fillStyle = c.paper;
      ctx.fill();
    }

    // transmitter, off the craft
    if (vis('tx')) {
      const [x, y] = P('tx');
      const [w, h] = rr(NODE_BY_ID.tx!);
      ctx.fillStyle = c.paper;
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 9);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, y - h);
      ctx.lineTo(x + w * 0.5, y - h - 0.12 * sc);
      ctx.stroke();
      for (const sx of [-0.45, 0.45]) {
        ctx.beginPath();
        ctx.arc(x + sx * w, y - h * 0.1, Math.max(4, w * 0.25), 0, Math.PI * 2);
        ctx.fillStyle = c.paper2;
        ctx.fill();
        ctx.strokeStyle = c.ink2;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    // rings: highlight (dashed halo), selected (solid, double), keyboard focus (dotted)
    const ring = (id: string, pad: number, color: string, width: number, dash: number[]) => {
      if (!vis(id)) return;
      const n = NODE_BY_ID[id]!;
      const [x, y] = P(id);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      if (n.shape.t === 'circle') {
        ctx.arc(x, y, Math.max(7, n.shape.r * sc) + pad, 0, Math.PI * 2);
      } else if (n.shape.t === 'rect') {
        const [w, h] = rr(n, pad);
        ctx.roundRect(x - w, y - h, 2 * w, 2 * h, 8);
      } else {
        for (const k of CORNERS) {
          const m = toScreen(T, NODE_BY_ID[`motor${k}`]!.pos);
          const len = Math.hypot(m[0] - O[0], m[1] - O[1]);
          ctx.save();
          ctx.translate(O[0], O[1]);
          ctx.rotate(Math.atan2(m[1] - O[1], m[0] - O[0]));
          const half = armW / 2 + pad;
          ctx.roundRect(-half, -half, len + 2 * half, 2 * half, half);
          ctx.restore();
        }
      }
      ctx.stroke();
      ctx.restore();
    };
    if (s.highlight) ring(s.highlight, 8, c.accent, 3, [6, 4]);
    if (s.selected) {
      ring(s.selected, 5, c.accent, 3.5, []);
      ring(s.selected, 9, c.ink, 1.5, []);
    }
    if (hasFocus && s.focus) ring(s.focus, 13, c.ink, 2, [2, 3]);

    // numbered badges on the parts of the path being traced
    s.seq.forEach((id, i) => {
      if (!vis(id)) return;
      const n = NODE_BY_ID[id]!;
      const [x, y] = P(id);
      const [w, h] = rr(n);
      const bx = x + Math.max(w, 7) * 0.9;
      const by = y - Math.max(h, 7) * 0.9;
      ctx.beginPath();
      ctx.arc(bx, by, 9, 0, Math.PI * 2);
      ctx.fillStyle = c.accent;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(ctx, c, String(i + 1), bx, by, { size: 11, weight: 700, color: c.paper, dir: 'ltr' });
    });

    // labels
    const size = small ? 10 : 11;
    const lab = (id: string, s2: string, dx: number, dy: number) => {
      if (!vis(id)) return;
      const [x, y] = P(id);
      pill(ctx, c, s2, x + dx * sc, y + dy * sc, { size, color: c.ink2 });
    };
    lab('frame', 'מסגרת', -0.4, 0.02);
    lab('arms', 'זרועות', 0.4, -0.1);
    lab('rx', 'מקלט', 0.22, 0);
    lab('antenna', 'אנטנה', -0.23, 0.02);
    lab('tx', 'משדר (ביד הטייס)', 0, NODE_BY_ID.tx!.shape.t === 'rect' ? NODE_BY_ID.tx!.shape.hh + 0.14 : 0.3);
    lab('motorFL', 'מנוע', 0, -0.16);
    lab('propFL', 'מדחף', -0.42, 0.08);
    if (s.escLayout === '4in1') lab('escFL', 'ארבעה בקרי מהירות', -0.32, -0.15);
    else lab('escFL', 'בקר מהירות', -0.28, 0.12);
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1 / aspect, animate: false });
  useEffect(invalidate, [s, boxW, hasFocus]);
  const [cw, ch] = useSize(canvasRef);

  // canvas focus: entering by keyboard puts the ring on the first part; a pointer press picks its own part
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onFocus = () => {
      setHasFocus(true);
      if (!pointerFlag.current && sRef.current.focus === null) {
        const first = orderRef.current[0] ?? null;
        if (first) commit((p) => ({ ...p, focus: first }));
      }
      pointerFlag.current = false;
    };
    const onBlur = () => setHasFocus(false);
    el.addEventListener('focus', onFocus);
    el.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('focus', onFocus);
      el.removeEventListener('blur', onBlur);
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    const ids = orderRef.current;
    const cur = sRef.current.focus && ids.includes(sRef.current.focus) ? sRef.current.focus : null;
    const go = (id: string | null) => {
      if (id === null) return false;
      commit((p) => ({ ...p, focus: id }));
      const n = NODE_BY_ID[id]!;
      setLive(`${plainName(n)}. ${n.job}`);
      return true;
    };
    if (e.key === 'Tab') {
      const moved = go(stepFocus(ids, cur, e.shiftKey ? -1 : 1));
      if (moved) e.preventDefault();
      return;
    }
    const arrows: Record<string, Arrow> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    const a = arrows[e.key];
    if (a) {
      e.preventDefault();
      if (cur === null) go(ids.includes('fc') ? 'fc' : (ids[0] ?? null));
      else go(neighbour(pos, cur, a, ids));
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && cur) {
      e.preventDefault();
      activate(cur);
    }
  };

  const hitAt = (e: PointerEvent): string | null => {
    const cv = e.currentTarget as HTMLCanvasElement;
    const rect = cv.getBoundingClientRect();
    const T = viewTransform(box, rect.width, rect.height);
    const w = toWorld(T, e.clientX - rect.left, e.clientY - rect.top);
    return hitTest(pos, w, { minR: TOUCH_PX / T.s, visible });
  };
  const onPointerDown = (e: PointerEvent) => {
    pointerFlag.current = true;
    const id = hitAt(e);
    if (id) activate(id);
  };
  const onPointerMove = (e: PointerEvent) => {
    const next = hitAt(e) ? 'pointer' : 'default';
    if (next !== cursor) setCursor(next);
  };

  // ----- read-outs, controls

  const trk = traceProgress(s.trace, s.seq);
  const readout = (
    <>
      <span data-readout="selected" data-id={s.selected ?? ''}>
        חלק נבחר{' '}
        <b>
          <span data-value data-num={String(r.selectedIndex)}>
            {r.selectedName || 'עוד לא נבחר'}
          </span>
        </b>
      </span>
      <span data-readout="job">{r.selectedJob || 'לחצו על חלק, או התקדמו בין החלקים עם המקשים Tab וחצים ואשרו עם Enter.'}</span>
      <span data-readout="pathLength">
        אורך הנתיב המצויר{' '}
        <b dir="ltr">
          <span data-value data-num={String(r.pathLength)}>
            {r.pathLength}
          </span>
        </b>{' '}
        חיבורים
      </span>
      <span data-readout="traceProgress">
        מעקב{' '}
        <b>
          <span data-value data-num={String(trk.done)}>
            {s.trace === 'none' ? 'כבוי' : `${trk.done} מתוך ${trk.need}`}
          </span>
        </b>
      </span>
      <span data-readout="hint" role="status">
        {s.hint}
      </span>
    </>
  );

  const controls = (
    <>
      <div class="group">
        {PATHS.map((p) => (
          <Toggle key={p} label={PATH_LABEL[p]} on={s.path === p} swatch={p === 'power' ? 'var(--power)' : p === 'signal' ? 'var(--signal)' : undefined} onChange={() => commit((x) => ({ ...x, path: p }))} />
        ))}
      </div>
      {canTrace && (
        <div class="group">
          {TRACE_MODES.map((t) => (
            <Toggle key={t} label={TRACE_LABEL[t]} on={s.trace === t} onChange={() => commit((x) => ({ ...x, trace: t, seq: [], hint: '' }))} />
          ))}
          {s.trace !== 'none' && <Toggle label="התחילו את הנתיב מחדש" on={false} onChange={() => commit((x) => ({ ...x, seq: [], hint: '' }))} />}
        </div>
      )}
      <div class="group">
        {ESC_LAYOUTS.map((l) => (
          <Toggle key={l} label={LAYOUT_LABEL[l]} on={s.escLayout === l} onChange={() => commit((x) => ({ ...x, escLayout: l }))} />
        ))}
      </div>
      <div class="group" style={{ display: 'grid', gap: '6px', width: '100%' }}>
        <WideSlider label="פירוק החלקים (מורכב משמאל, מפורק מימין)" value={s.exploded} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => commit((x) => ({ ...x, exploded: clamp01(v) }))} />
      </div>
    </>
  );

  // centres of the visible parts in the canvas's CSS px, for tests
  const dw = cw > 0 ? cw : boxW;
  const dh = ch > 0 ? ch : boxW / aspect;
  const Tt = viewTransform(box, dw, dh);
  const named = s.selected ? ` נבחר: ${plainName(NODE_BY_ID[s.selected]!)}.` : '';

  return (
    <div ref={wrap}>
      <SimShell
        fig={props.id}
        label={`איור חי: רחפן במבנה X במבט מלמעלה, החזית למעלה, עם החלקים שלו: מסגרת וזרועות, ארבעה מנועים ומדחפים, בקרי מהירות, בקר טיסה, מקלט עם אנטנה וסוללה, והמשדר מחוץ לרחפן.${named} אפשר לבחור חלק בלחיצה או במקשים Tab וחצים ו-Enter.`}
        canvasRef={canvasRef}
        aspect={aspect}
        live={live}
        tasks={tasks}
        readout={readout}
        controls={controls}
        cursor={cursor}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onReset={() => {
          const f = fresh(props);
          sRef.current = f;
          setS(f);
          setLive('האיור אופס.');
        }}
      />
      <ul hidden data-parts data-focus={s.focus ?? ''} data-w={String(dw)} data-h={String(dh)}>
        {order.map((id) => {
          const p = toScreen(Tt, pos[id]!);
          return (
            <li key={id} data-part={id} data-cx={p[0].toFixed(1)} data-cy={p[1].toFixed(1)}>
              {plainName(NODE_BY_ID[id]!)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
