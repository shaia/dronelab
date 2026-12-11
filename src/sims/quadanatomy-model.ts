/**
 * Pure model of the QuadAnatomy figure (lesson 1.2): no DOM, no canvas. It answers
 *   - which parts are shown (`visibleSet`) and where each sits for a given explode factor, ESC layout and canvas shape
 *     (`nodePositions`, `worldBox`, `viewTransform`);
 *   - which part a point hits (`hitTest`) and which part a keyboard arrow reaches (`neighbour`, `stepFocus`);
 *   - the graph of the anatomy (`findPath` by BFS over edges of chosen kinds, `overlayEdges` for the path overlays);
 *   - the tracing task: the learner clicks parts in order and the model says whether each click extends a valid path
 *     for the asked trace (`traceStep`, `checkSequence`, `traceProgress`), with a Hebrew hint for a wrong click;
 *   - the read-outs (`readouts`).
 *
 * Geometry is in the world units of `src/data/components.ts` (x right, y down the screen, forward = up).
 * Simplification: the figure is schematic. Positions and sizes carry no scale, and an edge is a straight line between
 * two part centres.
 */

import {
  CORNERS,
  EDGES,
  NODES,
  NODE_BY_ID,
  plainName,
  fullName,
  type Edge,
  type EdgeKind,
  type PartNode,
} from '~/data/components';

export type PathMode = 'power' | 'signal' | 'none';
export type TraceId = 'power' | 'signal';
export type TraceMode = TraceId | 'none';
export type EscLayout = 'arms' | '4in1';
export type Pt = [number, number];

export const PATHS: readonly PathMode[] = ['none', 'power', 'signal'];
export const TRACE_MODES: readonly TraceMode[] = ['none', 'power', 'signal'];
export const ESC_LAYOUTS: readonly EscLayout[] = ['arms', '4in1'];
export const TASK_IDS = ['trace-power', 'trace-signal', 'find-fc'] as const;

// ----- which parts are shown

export type Show = 'all' | 'craft' | 'frame' | 'power' | 'signal' | string[];

const idsOf = (pred: (n: PartNode) => boolean): string[] => NODES.filter(pred).map((n) => n.id);

const PRESETS: Record<string, string[]> = {
  all: idsOf(() => true),
  craft: idsOf((n) => n.onCraft),
  frame: idsOf((n) => ['frame', 'arms', 'motor', 'prop'].includes(n.kind)),
  power: idsOf((n) => ['battery', 'fc', 'rx', 'esc', 'motor', 'prop'].includes(n.kind)),
  signal: idsOf((n) => ['tx', 'rx', 'antenna', 'fc', 'esc', 'motor'].includes(n.kind)),
};

/** The ids shown for a `show` value: a preset name or a list of ids. Unknown ids are dropped; an unusable value shows everything. */
export function visibleSet(show: unknown): Set<string> {
  if (typeof show === 'string' && show in PRESETS) return new Set(PRESETS[show]);
  if (Array.isArray(show)) {
    const ids = show.filter((v): v is string => typeof v === 'string' && v in NODE_BY_ID);
    if (ids.length > 0) return new Set(ids);
  }
  return new Set(PRESETS.all);
}

export const isShow = (v: unknown): v is Show => (typeof v === 'string' && v in PRESETS) || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string'));

// ----- geometry

export const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Position of every part. `explode` 0 = assembled, 1 = exploded: a part moves along its own direction away from its home. The transmitter never explodes. */
export function nodePositions(o: { escLayout: EscLayout; narrow: boolean; explode: number }): Record<string, Pt> {
  const e = clamp01(o.explode);
  const out: Record<string, Pt> = {};
  for (const n of NODES) {
    let home: Pt = n.pos;
    if (n.kind === 'esc' && o.escLayout === '4in1' && n.pos4in1) home = n.pos4in1;
    if (n.kind === 'tx' && o.narrow && n.txNarrow) home = n.txNarrow;
    out[n.id] = [home[0] + e * n.push * n.dir[0], home[1] + e * n.push * n.dir[1]];
  }
  return out;
}

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** The world rectangle the canvas shows: the transmitter beside the craft when wide, below it when narrow. */
export const worldBox = (narrow: boolean): Box => (narrow ? { x0: -1.3, x1: 1.3, y0: -1.3, y1: 2.3 } : { x0: -1.3, x1: 2.3, y0: -1.3, y1: 1.3 });

export const boxAspect = (b: Box): number => (b.x1 - b.x0) / (b.y1 - b.y0);

export interface Xf {
  /** CSS px per world unit */
  s: number;
  ox: number;
  oy: number;
}

export function viewTransform(b: Box, w: number, h: number): Xf {
  const s = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
  return { s, ox: w / 2 - (s * (b.x0 + b.x1)) / 2, oy: h / 2 - (s * (b.y0 + b.y1)) / 2 };
}

export const toScreen = (t: Xf, p: Pt): Pt => [t.ox + p[0] * t.s, t.oy + p[1] * t.s];
export const toWorld = (t: Xf, x: number, y: number): Pt => [(x - t.ox) / t.s, (y - t.oy) / t.s];

/** Half the larger side of a part, for placing arrowheads and labels. */
export function nodeRadius(n: PartNode): number {
  if (n.shape.t === 'circle') return n.shape.r;
  if (n.shape.t === 'rect') return Math.max(n.shape.hw, n.shape.hh);
  return 0;
}

const ARM_TOLERANCE = 0.06;

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Distance from a point to the part's outline region (0 inside), and the part's nominal area. */
function reach(n: PartNode, c: Pt, p: Pt): { d: number; area: number } {
  const sh = n.shape;
  if (sh.t === 'circle') return { d: Math.max(0, Math.hypot(p[0] - c[0], p[1] - c[1]) - sh.r), area: Math.PI * sh.r * sh.r };
  if (sh.t === 'rect') {
    const dx = Math.max(0, Math.abs(p[0] - c[0]) - sh.hw);
    const dy = Math.max(0, Math.abs(p[1] - c[1]) - sh.hh);
    return { d: Math.hypot(dx, dy), area: 4 * sh.hw * sh.hh };
  }
  // the arms: four segments from the centre to the motors' home positions
  let best = Infinity;
  for (const k of CORNERS) {
    const m = NODE_BY_ID[`motor${k}`]!;
    best = Math.min(best, distToSegment(p, [0, 0], m.pos));
  }
  return { d: Math.max(0, best - ARM_TOLERANCE), area: 1e6 };
}

/**
 * The part under a world point, or null. Inside a part's own shape the smallest part wins (a motor over its propeller
 * disc, a flight controller over the frame); otherwise a part within `minR` of the point counts, the nearest first
 * (a finger is wider than a small part).
 */
export function hitTest(pos: Record<string, Pt>, p: Pt, o: { minR: number; visible: Set<string> }): string | null {
  let inside: { id: string; area: number } | null = null;
  let near: { id: string; d: number } | null = null;
  for (const n of NODES) {
    if (!o.visible.has(n.id)) continue;
    const c = pos[n.id];
    if (!c) continue;
    const { d, area } = reach(n, c, p);
    if (d === 0) {
      if (!inside || area < inside.area) inside = { id: n.id, area };
    } else if (d <= o.minR && (!near || d < near.d)) near = { id: n.id, d };
  }
  return inside?.id ?? near?.id ?? null;
}

export type Arrow = 'left' | 'right' | 'up' | 'down';

/** The part a keyboard arrow reaches from `from`: the nearest one in that direction, favouring the straight line. */
export function neighbour(pos: Record<string, Pt>, from: string, arrow: Arrow, ids: string[]): string | null {
  const a = pos[from];
  if (!a) return null;
  let best: { id: string; score: number } | null = null;
  for (const id of ids) {
    const b = pos[id];
    if (id === from || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const along = arrow === 'right' ? dx : arrow === 'left' ? -dx : arrow === 'down' ? dy : -dy;
    const perp = arrow === 'left' || arrow === 'right' ? dy : dx;
    if (along < 0.02) continue;
    const score = along + 2 * Math.abs(perp);
    if (!best || score < best.score) best = { id, score };
  }
  return best?.id ?? null;
}

/** The next (delta +1) or previous (−1) id in keyboard order; null past either end. */
export function stepFocus(order: string[], from: string | null, delta: 1 | -1): string | null {
  if (order.length === 0) return null;
  if (from === null) return delta > 0 ? order[0]! : order[order.length - 1]!;
  const i = order.indexOf(from);
  if (i < 0) return order[0]!;
  return order[i + delta] ?? null;
}

// ----- the graph

export type EdgeFilter = EdgeKind[] | ((e: Edge) => boolean);

const passes = (f: EdgeFilter, e: Edge): boolean => (typeof f === 'function' ? f(e) : f.includes(e.kind));

export const edgesFrom = (id: string, f: EdgeFilter): Edge[] => EDGES.filter((e) => e.from === id && passes(f, e));

/** The shortest path from `from` to `to` (ids, both ends included) along directed edges that pass the filter, or null. Breadth-first. */
export function findPath(from: string, to: string, f: EdgeFilter): string[] | null {
  if (!(from in NODE_BY_ID) || !(to in NODE_BY_ID)) return null;
  if (from === to) return [from];
  const prev = new Map<string, string>();
  const seen = new Set<string>([from]);
  let frontier = [from];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const u of frontier) {
      for (const e of edgesFrom(u, f)) {
        if (seen.has(e.to)) continue;
        seen.add(e.to);
        prev.set(e.to, u);
        if (e.to === to) {
          const path = [to];
          for (let c = to; c !== from; ) {
            c = prev.get(c)!;
            path.push(c);
          }
          return path.reverse();
        }
        next.push(e.to);
      }
    }
    frontier = next;
  }
  return null;
}

/** Every part reachable from `from` (itself included) along edges that pass the filter. */
export function reachable(from: string, f: EdgeFilter): Set<string> {
  const seen = new Set<string>([from]);
  const stack = [from];
  while (stack.length > 0) {
    const u = stack.pop()!;
    for (const e of edgesFrom(u, f)) {
      if (!seen.has(e.to)) {
        seen.add(e.to);
        stack.push(e.to);
      }
    }
  }
  return seen;
}

const kindOf = (id: string): string | undefined => NODE_BY_ID[id]?.kind;

/** Power path: battery to the ESCs and the flight controller; the motor turns the propeller. */
const powerAllow = (e: Edge): boolean => e.kind === 'power' || (e.kind === 'mechanical' && kindOf(e.from) === 'motor');
/** Signal path: radio to the receiver, then signal to the flight controller and the ESCs; the ESC then switches power into the motor. */
const signalAllow = (e: Edge): boolean => e.kind === 'radio' || e.kind === 'signal' || (e.kind === 'power' && kindOf(e.from) === 'esc');

/** The edges drawn by a path overlay. */
export function overlayEdges(path: PathMode): Edge[] {
  if (path === 'power') return EDGES.filter(powerAllow);
  if (path === 'signal') return EDGES.filter(signalAllow);
  return [];
}

/** Hops along the canonical path of an overlay: power battery→propeller (3), signal transmitter→motor (4); 0 for none. */
export function pathLength(path: PathMode): number {
  if (path === 'none') return 0;
  const p = path === 'power' ? findPath('battery', 'propFL', powerAllow) : findPath('tx', 'motorFL', signalAllow);
  return p ? p.length - 1 : 0;
}

// ----- the tracing task

interface TraceSpec {
  id: TraceId;
  start: string;
  /** parts in the shortest valid trace, ends included (battery, ESC, motor; transmitter, receiver, flight controller, ESC, motor) */
  need: number;
  allow: (e: Edge) => boolean;
  startHint: string;
  deadEnd: string;
}

export const TRACES: Record<TraceId, TraceSpec> = {
  power: {
    id: 'power',
    start: 'battery',
    need: 3,
    allow: powerAllow,
    startHint: 'נתיב החשמל מתחיל בסוללה: לחצו עליה קודם.',
    deadEnd: 'החשמל שמגיע לבקר הטיסה ולמקלט משמש אותם עצמם, ולא ממשיך משם אל המנועים.',
  },
  signal: {
    id: 'signal',
    start: 'tx',
    need: 5,
    allow: signalAllow,
    startHint: 'נתיב האות מתחיל במשדר, בידי הטייס: לחצו עליו קודם.',
    deadEnd: 'מכאן האות לא ממשיך אל בקרי המהירות.',
  },
};

export interface TraceResult {
  seq: string[];
  /** ok: the click extended (or started) the path; same: the same part again; wrong: nothing changed, see `hint` */
  status: 'ok' | 'same' | 'wrong';
  complete: boolean;
  hint: string;
}

const isMotor = (id: string): boolean => kindOf(id) === 'motor';
const hasMotor = (seq: string[]): boolean => seq.some(isMotor);

function canFinish(spec: TraceSpec, id: string): boolean {
  for (const r of reachable(id, spec.allow)) if (isMotor(r)) return true;
  return false;
}

/** One click in tracing mode. Clicking the start part always (re)starts the path. */
export function traceStep(trace: TraceId, seq: string[], id: string): TraceResult {
  const spec = TRACES[trace];
  const last = seq[seq.length - 1];
  const done = hasMotor(seq);
  const wrong = (hint: string): TraceResult => ({ seq, status: 'wrong', complete: done, hint });
  const node = NODE_BY_ID[id];
  if (!node) return wrong('');
  if (id === last) return { seq, status: 'same', complete: done, hint: '' };
  if (id === spec.start) return { seq: [id], status: 'ok', complete: false, hint: '' };
  if (last === undefined) return wrong(spec.startHint);
  // the antenna is drawn apart but belongs to the receiver: the radio link ends at the receiver itself
  if (id === 'antenna') return wrong('באיור האנטנה נספרת כחלק של המקלט: לחצו על המקלט עצמו.');
  const from = NODE_BY_ID[last]!;
  const A = plainName(from);
  const B = plainName(node);
  const direct = edgesFrom(last, spec.allow).find((e) => e.to === id);
  if (direct) {
    if (!done && !canFinish(spec, id)) return wrong(`יש חיבור מ${A} אל ${B}, אבל בנתיב הזה הוא לא מוביל למנוע: ${spec.deadEnd}`);
    const next = [...seq, id];
    return { seq: next, status: 'ok', complete: hasMotor(next), hint: '' };
  }
  if (done) return wrong(`הנתיב כבר הושלם. לחצו שוב על ${plainName(NODE_BY_ID[spec.start]!)} כדי להתחיל מחדש.`);
  if (edgesFrom(id, spec.allow).some((e) => e.to === last)) return wrong(`אין זרימה מ${A} אל ${B}: הכיוון הפוך, מ${B} אל ${A}.`);
  const via = findPath(last, id, spec.allow);
  if (via && via.length > 2) {
    const mids = via.slice(1, -1).map((m) => plainName(NODE_BY_ID[m]!));
    return wrong(`בין ${A} ל${B} יש עוד חלק בדרך: ${mids.join(', ואז ')}.`);
  }
  if (from.kind === 'esc' && node.kind === 'motor') return wrong('כל בקר מהירות מחובר למנוע אחד בלבד: זה שנמצא על אותה זרוע.');
  const options = [...new Set(edgesFrom(last, spec.allow).map((e) => NODE_BY_ID[e.to]!.name))];
  if (options.length === 0) return wrong(`מ${A} אי אפשר להמשיך בנתיב הזה.`);
  return wrong(`אין חיבור ישיר מ${A} אל ${B} בנתיב הזה. מ${A} אפשר להמשיך אל: ${options.join(', ')}.`);
}

/** Is a whole clicked sequence a valid trace? `badIndex` is the first click that does not extend the path, or −1. */
export function checkSequence(trace: TraceId, seq: string[]): { valid: boolean; complete: boolean; badIndex: number } {
  let cur: string[] = [];
  for (let i = 0; i < seq.length; i++) {
    const r = traceStep(trace, cur, seq[i]!);
    if (r.status === 'wrong') return { valid: false, complete: hasMotor(cur), badIndex: i };
    cur = r.seq;
  }
  return { valid: true, complete: hasMotor(cur), badIndex: -1 };
}

/** Progress of the trace: parts clicked so far (capped at the shortest valid trace), that shortest length, and whether a motor was reached. */
export function traceProgress(trace: TraceMode, seq: string[]): { done: number; need: number; complete: boolean } {
  if (trace === 'none') return { done: 0, need: 0, complete: false };
  const need = TRACES[trace].need;
  return { done: Math.min(seq.length, need), need, complete: hasMotor(seq) };
}

// ----- read-outs

export interface AnatomyView {
  selected: string | null;
  path: PathMode;
  trace: TraceMode;
  seq: string[];
}

export interface Readouts {
  /** 1-based index of the selected part in `NODES`, 0 when nothing is selected */
  selectedIndex: number;
  selectedName: string;
  selectedJob: string;
  pathLength: number;
  traceDone: number;
  traceNeed: number;
  traceComplete: boolean;
}

export function readouts(v: AnatomyView): Readouts {
  const n = v.selected ? NODE_BY_ID[v.selected] : undefined;
  const tp = traceProgress(v.trace, v.seq);
  return {
    selectedIndex: n ? NODES.indexOf(n) + 1 : 0,
    selectedName: n ? fullName(n) : '',
    selectedJob: n ? n.job : '',
    pathLength: pathLength(v.path),
    traceDone: tp.done,
    traceNeed: tp.need,
    traceComplete: tp.complete,
  };
}
