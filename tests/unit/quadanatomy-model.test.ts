import { describe, expect, it } from 'vitest';
import { EDGES, NODES, NODE_BY_ID, fullName } from '~/data/components';
import {
  boxAspect,
  checkSequence,
  findPath,
  hitTest,
  neighbour,
  nodePositions,
  overlayEdges,
  pathLength,
  reachable,
  readouts,
  stepFocus,
  toScreen,
  toWorld,
  traceProgress,
  traceStep,
  viewTransform,
  visibleSet,
  worldBox,
  type Pt,
} from '~/sims/quadanatomy-model';

const wide = (explode = 0, escLayout: 'arms' | '4in1' = 'arms') => nodePositions({ escLayout, narrow: false, explode });
const all = visibleSet('all');

describe('components data', () => {
  it('every edge joins two known parts, ids are unique, and the transmitter is the only part off the craft', () => {
    expect(new Set(NODES.map((n) => n.id)).size).toBe(NODES.length);
    expect(EDGES.every((e) => e.from in NODE_BY_ID && e.to in NODE_BY_ID)).toBe(true);
    expect(NODES.filter((n) => !n.onCraft).map((n) => n.id)).toEqual(['tx']);
  });

  it('the ESC name carries its English hobby name once, and a corner part carries its corner', () => {
    expect(fullName(NODE_BY_ID.escFL!)).toBe('בקר מהירות אלקטרוני (ESC), קדמי שמאלי');
    expect(fullName(NODE_BY_ID.fc!)).toBe('בקר טיסה (flight controller)');
    expect(fullName(NODE_BY_ID.frame!)).toBe('מסגרת');
  });
});

describe('graph: BFS paths of each kind', () => {
  it('power path from the battery to a motor goes through that corner’s ESC', () => {
    expect(findPath('battery', 'motorFL', ['power'])).toEqual(['battery', 'escFL', 'motorFL']);
    expect(findPath('battery', 'propRR', ['power', 'mechanical'])).toEqual(['battery', 'escRR', 'motorRR', 'propRR']);
    expect(findPath('battery', 'rx', ['power'])).toEqual(['battery', 'fc', 'rx']);
  });

  it('power flows one way only', () => {
    expect(findPath('motorFL', 'battery', ['power'])).toBeNull();
    expect(findPath('fc', 'rx', ['power'])).toEqual(['fc', 'rx']);
    expect(findPath('rx', 'fc', ['power'])).toBeNull();
    expect(findPath('rx', 'fc', ['signal'])).toEqual(['rx', 'fc']);
  });

  it('signal path from the transmitter reaches the ESCs but not the motors without the power hop', () => {
    expect(findPath('tx', 'rx', ['radio'])).toEqual(['tx', 'rx']);
    expect(findPath('tx', 'escFR', ['radio', 'signal'])).toEqual(['tx', 'rx', 'fc', 'escFR']);
    expect(findPath('tx', 'motorFR', ['radio', 'signal'])).toBeNull();
    expect(findPath('tx', 'motorFR', ['radio', 'signal', 'power'])).toEqual(['tx', 'rx', 'fc', 'escFR', 'motorFR']);
    const r = reachable('tx', ['radio', 'signal']);
    expect([...r].filter((id) => id.startsWith('motor'))).toEqual([]);
    expect(r.has('escRL')).toBe(true);
  });

  it('a part is its own path, and unknown ids have none', () => {
    expect(findPath('fc', 'fc', ['power'])).toEqual(['fc']);
    expect(findPath('nope', 'fc', ['power'])).toBeNull();
    expect(findPath('fc', 'nope', ['power'])).toBeNull();
  });

  it('overlay edges and path lengths', () => {
    expect(pathLength('none')).toBe(0);
    expect(pathLength('power')).toBe(3);
    expect(pathLength('signal')).toBe(4);
    expect(overlayEdges('none')).toEqual([]);
    const sig = overlayEdges('signal');
    expect(sig.some((e) => e.kind === 'radio' && e.from === 'tx')).toBe(true);
    expect(sig.some((e) => e.from === 'battery')).toBe(false);
    const pow = overlayEdges('power');
    expect(pow.every((e) => e.kind === 'power' || e.kind === 'mechanical')).toBe(true);
    expect(pow.some((e) => e.from === 'tx')).toBe(false);
  });
});

describe('tracing', () => {
  it('valid power traces: ESC and motor of one corner, with or without the propeller', () => {
    expect(checkSequence('power', ['battery', 'escFL', 'motorFL'])).toEqual({ valid: true, complete: true, badIndex: -1 });
    expect(checkSequence('power', ['battery', 'escRR', 'motorRR', 'propRR'])).toEqual({ valid: true, complete: true, badIndex: -1 });
    expect(checkSequence('power', ['battery', 'escFL'])).toEqual({ valid: true, complete: false, badIndex: -1 });
  });

  it('invalid power traces: wrong start, skipped part, wrong corner, dead end', () => {
    expect(checkSequence('power', ['escFL', 'motorFL']).badIndex).toBe(0);
    const skip = traceStep('power', ['battery'], 'motorFL');
    expect(skip.status).toBe('wrong');
    expect(skip.hint).toContain('בקר מהירות אלקטרוני');
    expect(checkSequence('power', ['battery', 'escFL', 'motorFR']).badIndex).toBe(2);
    expect(traceStep('power', ['battery', 'escFL'], 'motorFR').hint).toContain('מנוע אחד');
    const dead = traceStep('power', ['battery'], 'fc');
    expect(dead.status).toBe('wrong');
    expect(dead.hint).toContain('לא מוביל למנוע');
  });

  it('valid signal traces go transmitter, receiver, flight controller, ESC, motor', () => {
    expect(checkSequence('signal', ['tx', 'rx', 'fc', 'escFR', 'motorFR'])).toEqual({ valid: true, complete: true, badIndex: -1 });
    expect(checkSequence('signal', ['tx', 'rx', 'fc'])).toEqual({ valid: true, complete: false, badIndex: -1 });
  });

  it('invalid signal traces: skipping the receiver, going the wrong way, the antenna branch', () => {
    const skip = traceStep('signal', ['tx'], 'fc');
    expect(skip.status).toBe('wrong');
    expect(skip.hint).toContain('מקלט');
    expect(checkSequence('signal', ['tx', 'rx', 'fc', 'escFL', 'fc']).badIndex).toBe(4);
    expect(traceStep('signal', ['tx', 'rx', 'fc', 'escFL'], 'fc').hint).toContain('הכיוון הפוך');
    expect(traceStep('signal', ['tx', 'rx'], 'antenna').status).toBe('wrong');
    expect(traceStep('signal', [], 'rx').hint).toContain('משדר');
    expect(traceStep('signal', ['tx', 'rx', 'fc', 'escFL', 'motorFL'], 'escFR').hint).toContain('הושלם');
  });

  it('a wrong click changes nothing, the same part twice is ignored, the start part restarts', () => {
    const w = traceStep('power', ['battery', 'escFL'], 'tx');
    expect(w.status).toBe('wrong');
    expect(w.seq).toEqual(['battery', 'escFL']);
    expect(w.hint.length).toBeGreaterThan(0);
    const same = traceStep('power', ['battery', 'escFL'], 'escFL');
    expect(same.status).toBe('same');
    expect(same.seq).toEqual(['battery', 'escFL']);
    const again = traceStep('power', ['battery', 'escFL', 'motorFL'], 'battery');
    expect(again.seq).toEqual(['battery']);
    expect(again.complete).toBe(false);
  });

  it('completion is reached at the motor, and the propeller afterwards keeps it complete', () => {
    const a = traceStep('power', ['battery', 'escFL'], 'motorFL');
    expect(a.status).toBe('ok');
    expect(a.complete).toBe(true);
    const b = traceStep('power', a.seq, 'propFL');
    expect(b.status).toBe('ok');
    expect(b.complete).toBe(true);
    expect(traceProgress('power', ['battery', 'escFL'])).toEqual({ done: 2, need: 3, complete: false });
    expect(traceProgress('power', b.seq)).toEqual({ done: 3, need: 3, complete: true });
    expect(traceProgress('signal', ['tx'])).toEqual({ done: 1, need: 5, complete: false });
    expect(traceProgress('none', ['battery'])).toEqual({ done: 0, need: 0, complete: false });
  });
});

describe('hit-testing', () => {
  const o = { minR: 0, visible: all };
  it('the smallest part under the point wins', () => {
    const p = wide();
    expect(hitTest(p, [0, 0], o)).toBe('fc');
    expect(hitTest(p, [0, -0.2], o)).toBe('frame');
    expect(hitTest(p, [0.62, -0.62], o)).toBe('motorFR');
    expect(hitTest(p, [0.62 + 0.2, -0.62], o)).toBe('propFR');
    expect(hitTest(p, [0.33, 0.33], o)).toBe('escRR');
    expect(hitTest(p, [0, 0.34], o)).toBe('battery');
    expect(hitTest(p, [0, 0.6], o)).toBe('rx');
    expect(hitTest(p, [1.75, 0.2], o)).toBe('tx');
  });

  it('a point on an arm away from other parts hits the arms; empty space hits nothing', () => {
    const p = wide();
    expect(hitTest(p, [-0.38, -0.42], o)).toBe('arms');
    expect(hitTest(p, [-1.2, 0], o)).toBeNull();
  });

  it('minR widens a small part for a finger, nearest part first; hidden parts are not hit', () => {
    const p = wide();
    const edge: Pt = [0.62 + 0.26 + 0.03, -0.62];
    expect(hitTest(p, edge, { minR: 0.01, visible: all })).toBeNull();
    expect(hitTest(p, edge, { minR: 0.05, visible: all })).toBe('propFR');
    expect(hitTest(p, [0, 0], { minR: 0, visible: visibleSet('signal') })).toBe('fc');
    expect(hitTest(p, [1.75, 0.2], { minR: 0, visible: visibleSet('frame') })).toBeNull();
  });

  it('hits follow the exploded positions', () => {
    const p = wide(1);
    const m = p.motorFR!;
    expect(hitTest(p, m, o)).toBe('motorFR');
    expect(hitTest(p, [0.62, -0.62], o)).not.toBe('motorFR');
  });

  it('the screen transform round-trips and keeps the box inside the canvas', () => {
    const b = worldBox(false);
    const t = viewTransform(b, 640, 640 / boxAspect(b));
    const q = toWorld(t, ...toScreen(t, [0.3, -0.7]));
    expect(q[0]).toBeCloseTo(0.3, 12);
    expect(q[1]).toBeCloseTo(-0.7, 12);
    const [x0, y0] = toScreen(t, [b.x0, b.y0]);
    const [x1, y1] = toScreen(t, [b.x1, b.y1]);
    expect(Math.min(x0, y0)).toBeGreaterThanOrEqual(-1e-9);
    expect(x1).toBeLessThanOrEqual(640 + 1e-9);
    expect(y1).toBeLessThanOrEqual(640 / boxAspect(b) + 1e-9);
    expect(boxAspect(worldBox(true))).toBeLessThan(1);
    expect(boxAspect(worldBox(false))).toBeGreaterThan(1);
  });
});

describe('explode geometry', () => {
  it('0 is the assembled home position; 1 moves each part along its own direction', () => {
    const p0 = wide(0);
    const p1 = wide(1);
    for (const n of NODES) expect(p0[n.id]).toEqual(n.pos);
    const n = NODE_BY_ID.motorFL!;
    const d: Pt = [p1.motorFL![0] - p0.motorFL![0], p1.motorFL![1] - p0.motorFL![1]];
    expect(d[0] * n.dir[1] - d[1] * n.dir[0]).toBeCloseTo(0, 12);
    expect(Math.hypot(...d)).toBeCloseTo(n.push, 12);
  });

  it('motors and propellers move away from the centre, propellers further than motors; the transmitter stays', () => {
    const p0 = wide(0);
    const p1 = wide(1);
    const r = (p: Record<string, Pt>, id: string) => Math.hypot(...p[id]!);
    for (const c of ['FL', 'FR', 'RR', 'RL']) {
      expect(r(p1, `motor${c}`)).toBeGreaterThan(r(p0, `motor${c}`));
      expect(r(p1, `prop${c}`)).toBeGreaterThan(r(p1, `motor${c}`));
    }
    expect(p1.tx).toEqual(p0.tx);
    expect(p1.fc![1]).toBeLessThan(0);
    expect(p1.rx![1]).toBeGreaterThan(p0.rx![1]);
  });

  it('is monotone in the factor and clamps to 0..1', () => {
    const half = wide(0.5).motorFR!;
    expect(half[0]).toBeGreaterThan(wide(0).motorFR![0]);
    expect(half[0]).toBeLessThan(wide(1).motorFR![0]);
    expect(wide(7)).toEqual(wide(1));
    expect(wide(-3)).toEqual(wide(0));
    expect(wide(Number.NaN)).toEqual(wide(0));
  });

  it('the four-in-one layout puts the ESCs next to the flight controller; narrow puts the transmitter below', () => {
    const arms = wide(0, 'arms');
    const one = wide(0, '4in1');
    for (const c of ['FL', 'FR', 'RR', 'RL']) expect(Math.hypot(...one[`esc${c}`]!)).toBeLessThan(Math.hypot(...arms[`esc${c}`]!));
    const nar = nodePositions({ escLayout: 'arms', narrow: true, explode: 0 });
    expect(nar.tx![1]).toBeGreaterThan(1.2);
    expect(wide(0).tx![0]).toBeGreaterThan(1.2);
  });
});

describe('keyboard navigation', () => {
  const ids = NODES.map((n) => n.id);
  it('Tab order walks the list and ends past either end', () => {
    expect(stepFocus(ids, null, 1)).toBe(ids[0]);
    expect(stepFocus(ids, null, -1)).toBe(ids[ids.length - 1]);
    expect(stepFocus(ids, ids[0]!, 1)).toBe(ids[1]);
    expect(stepFocus(ids, ids[0]!, -1)).toBeNull();
    expect(stepFocus(ids, ids[ids.length - 1]!, 1)).toBeNull();
    expect(stepFocus([], null, 1)).toBeNull();
  });

  it('arrows reach the nearest part in that direction', () => {
    const p = wide();
    expect(neighbour(p, 'rx', 'up', ids)).toBe('battery');
    expect(neighbour(p, 'rx', 'down', ids)).not.toBeNull();
    expect(neighbour(p, 'escFL', 'right', ids)).toBeTruthy();
    expect(neighbour(p, 'tx', 'right', ids)).toBeNull();
    expect(neighbour(p, 'motorFR', 'left', ids)).not.toBe('motorFR');
  });
});

describe('visible parts and read-outs', () => {
  it('presets and lists; unknown values show everything', () => {
    expect(visibleSet('craft').has('tx')).toBe(false);
    expect(visibleSet('craft').has('fc')).toBe(true);
    expect(visibleSet('frame').has('battery')).toBe(false);
    expect([...visibleSet(['fc', 'rx', 'zzz'])].sort()).toEqual(['fc', 'rx']);
    expect(visibleSet('nonsense').size).toBe(NODES.length);
    expect(visibleSet([]).size).toBe(NODES.length);
  });

  it('read-outs: selected part, path length, trace progress', () => {
    const r = readouts({ selected: 'fc', path: 'signal', trace: 'power', seq: ['battery', 'escFL'] });
    expect(r.selectedIndex).toBe(NODES.findIndex((n) => n.id === 'fc') + 1);
    expect(r.selectedName).toBe('בקר טיסה (flight controller)');
    expect(r.selectedJob.length).toBeGreaterThan(0);
    expect(r.pathLength).toBe(4);
    expect([r.traceDone, r.traceNeed, r.traceComplete]).toEqual([2, 3, false]);
    const none = readouts({ selected: null, path: 'none', trace: 'none', seq: [] });
    expect(none.selectedIndex).toBe(0);
    expect(none.selectedName).toBe('');
    expect(none.pathLength).toBe(0);
  });
});
