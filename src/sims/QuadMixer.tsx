/**
 * QuadMixer: how four rotors steer a quadcopter (lesson 1.3). A top view of an X quad (forward = up on screen) with
 * each rotor's spin direction and thrust, and a response panel: total thrust against weight, and the roll, pitch and
 * yaw torques, each drawn as the way the craft would START to turn (a tilted silhouette in a rear view, a side view
 * and a top view). The figure shows torques, not motion: what happens next is lesson 1.4's simulator.
 *
 * MODES  'sticks' (default) | 'direct'
 *   sticks  four commands (throttle 0..1, roll, pitch, yaw −1..1) go through the mixer (src/physics/quad.ts `mix`);
 *           a motor the mixer would drive past 0 or 1 is clipped and marked.
 *   direct  the learner sets the four motor commands directly: the puzzle of finding which motors make which torque.
 *
 * Use:   <Spread figure={QuadMixer} figureProps={{ mode: 'sticks', tasks: ['hover', 'saturate'] }}>
 *        <Step fig="fig-1-3a" set={{ throttle: 0.49, roll: 0.3 }}>
 *
 * PROPS (all optional; `id` is added by the Spread)
 *   mode      'sticks' | 'direct'. Default 'sticks'.
 *   modes     the modes offered as chips (default both; one mode: no chips).
 *   craft     'micro' | 'sport' (src/data/craft.ts). Default 'micro'.
 *   throttle  0..1, roll, pitch, yaw −1..1. Default throttle 0, the rest 0.
 *   motors    [FL, FR, RR, RL] commands 0..1 for direct mode. Default all 0.
 *   tasks     task ids below.
 * STEP KEYS  mode, craft, throttle, roll, pitch, yaw, motors.
 * CONTROLS   mode chips; four sliders (dir="ltr"): the commands in sticks mode, the motors in direct mode; reset ↺.
 * READ-OUTS  data-readout = key, the number in [data-num] (raw, SI) and shown formatted:
 *   thrust (total, N), weight (N), ratio (thrust/weight), tauRoll, tauPitch, tauYaw (N·m), tFL, tFR, tRR, tRL (N),
 *   saturated (count of clipped motors).
 * TASKS (ticked only by the learner's own change, never by a step, nor by the exact state the last step produced)
 *   hover       total thrust within 3% of the weight with no torque (each below 2% of one motor's full-thrust torque).
 *   roll-right  direct mode: hovering, a clear positive roll torque, no pitch or yaw torque.
 *   pure-yaw    direct mode: hovering, no roll or pitch torque, a clear yaw torque.
 *   saturate    sticks mode: a command the mixer cannot give without clipping a motor.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { markTask } from '~/progress/store';
import { subscribeSteps, type StepState } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { iso } from './core/iso';
import { MathText } from './core/MathText';
import SimShell, { Toggle, WideSlider, type TaskDef } from './core/SimShell';
import { CRAFT, armOf, type CraftId } from '~/data/craft';
import {
  MODES,
  TASK_IDS,
  fmt,
  geometryOf,
  keyOf,
  motorCommands,
  normalise,
  readouts,
  taskDone,
  torqueScales,
  type MixerState,
  type Mode,
} from './quadmixer-model';

export interface QuadMixerProps {
  id: string;
  mode?: Mode;
  modes?: Mode[];
  craft?: CraftId;
  throttle?: number;
  roll?: number;
  pitch?: number;
  yaw?: number;
  motors?: [number, number, number, number];
  tasks?: string[];
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isMode = (v: unknown): v is Mode => typeof v === 'string' && (MODES as string[]).includes(v);
const isCraft = (v: unknown): v is CraftId => typeof v === 'string' && v in CRAFT;
const isMotors = (v: unknown): v is [number, number, number, number] => Array.isArray(v) && v.length === 4 && v.every(num);

const fresh = (p: QuadMixerProps): MixerState =>
  normalise({
    mode: isMode(p.mode) ? p.mode : 'sticks',
    craft: isCraft(p.craft) ? p.craft : 'micro',
    cmd: { throttle: num(p.throttle) ? p.throttle : 0, roll: num(p.roll) ? p.roll : 0, pitch: num(p.pitch) ? p.pitch : 0, yaw: num(p.yaw) ? p.yaw : 0 },
    motors: isMotors(p.motors) ? p.motors : [0, 0, 0, 0],
  });

function applyStep(prev: MixerState, st: StepState): MixerState {
  const next: MixerState = { ...prev, cmd: { ...prev.cmd } };
  if (isMode(st.mode)) next.mode = st.mode;
  if (isCraft(st.craft)) next.craft = st.craft;
  if (num(st.throttle)) next.cmd.throttle = st.throttle;
  if (num(st.roll)) next.cmd.roll = st.roll;
  if (num(st.pitch)) next.cmd.pitch = st.pitch;
  if (num(st.yaw)) next.cmd.yaw = st.yaw;
  if (isMotors(st.motors)) next.motors = st.motors;
  return normalise(next);
}

const MODE_LABEL: Record<Mode, string> = { sticks: 'פקודות דרך המערבל', direct: 'כל מנוע בנפרד' };

const ROTOR_HE: Record<string, string> = { FL: 'קדמי שמאלי', FR: 'קדמי ימני', RR: 'אחורי ימני', RL: 'אחורי שמאלי' };

const TASK_LABEL: Record<string, string> = {
  hover: `ריחוף: כוונו את המצערת כך שהדחף הכולל יהיה שווה למשקל (בתוך ${iso('3%')}), בלי שום מומנט.`,
  'roll-right': 'במצב "כל מנוע בנפרד": רחפו, ובקשו גלגול ימינה (צד ימין יורד) בלי עלרוד ובלי סבסוב.',
  'pure-yaw': 'במצב "כל מנוע בנפרד": רחפו, ובקשו סבסוב בלבד, בלי גלגול ובלי עלרוד.',
  saturate: 'מצאו פקודה שהמערבל לא יכול לתת בלי שמנוע יגיע לקצה שלו (אפס או מלא).',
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
  ctx.direction = o.dir ?? 'ltr';
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = o.color ?? c.ink;
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** Text on a small paper pill, so it stays legible over the arms. */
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

/** An arc arrow of radius r around (x, y) from angle a0 to a1 (screen radians, clockwise positive). */
function arcArrow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, a1: number, color: string, width = 2.4) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1, a1 < a0);
  ctx.stroke();
  const dir = a1 >= a0 ? 1 : -1;
  const tx = -Math.sin(a1) * dir;
  const ty = Math.cos(a1) * dir;
  const ex = x + r * Math.cos(a1);
  const ey = y + r * Math.sin(a1);
  const h = 4 + width * 2;
  ctx.beginPath();
  ctx.moveTo(ex + tx * h, ey + ty * h);
  ctx.lineTo(ex - ty * h * 0.55, ey + tx * h * 0.55);
  ctx.lineTo(ex + ty * h * 0.55, ey - tx * h * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A small craft silhouette (a bar with two rotor stubs) seen from the side, rotated by `ang` (screen, clockwise +). */
function sideGlyph(ctx: CanvasRenderingContext2D, c: Palette, x: number, y: number, len: number, ang: number, nose: 'right' | 'none') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.lineTo(len / 2, 0);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (const sx of [-len / 2, len / 2]) {
    ctx.beginPath();
    ctx.moveTo(sx - 10, -6);
    ctx.lineTo(sx + 10, -6);
    ctx.stroke();
  }
  if (nose === 'right') {
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.moveTo(len / 2 + 9, 0);
    ctx.lineTo(len / 2 + 1, -5);
    ctx.lineTo(len / 2 + 1, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export default function QuadMixer(props: QuadMixerProps) {
  const [s, setS] = useState<MixerState>(() => fresh(props));
  const [live, setLive] = useState('');
  const [wrap, boxW] = useWidth();
  const sRef = useRef(s);
  sRef.current = s;
  const stepKey = useRef<string | null>(null);

  const r = readouts(s);
  const m = motorCommands(s);
  const geom = geometryOf(s);
  const craft = CRAFT[s.craft];
  const wide = boxW >= NARROW_W;
  const offered = (props.modes ?? MODES).filter(isMode);
  const tasks: TaskDef[] = (props.tasks ?? []).filter((t) => (TASK_IDS as readonly string[]).includes(t)).map((id) => ({ id, label: <MathText text={TASK_LABEL[id] ?? id} /> }));

  const userSet = (raw: MixerState) => {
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
      const dirOf = (v: number, pos: string, neg: string) => (Math.abs(v) < 1e-9 ? 'אפס' : v > 0 ? pos : neg);
      setLive(
        `${MODE_LABEL[s.mode]}. דחף כולל ${fmt(r.T)} ניוטון מול משקל ${fmt(r.weight)} ניוטון. גלגול: ${dirOf(r.tauRoll, 'ימינה', 'שמאלה')}. עלרוד: ${dirOf(r.tauPitch, 'אף למעלה', 'אף למטה')}. סבסוב: ${dirOf(r.tauYaw, 'ימינה', 'שמאלה')}.` +
          (r.saturated ? ` ${r.saturated} מנועים בקצה.` : ''),
      );
    }, 400);
    return () => clearTimeout(id);
  }, [keyOf(s)]);

  const draw = ({ ctx, view, palette: c }: FrameInfo) => {
    const W = view.w;
    const H = view.h;
    const topW = wide ? W * 0.58 : W;
    const topH = wide ? H : H * 0.58;
    // ----- top view
    const cx = topW / 2;
    const cy = topH / 2 + 4;
    const reach = Math.min(topW, topH) * 0.3;
    const scale = reach / armOf(craft);
    const rProp = Math.min(reach * 0.62, Math.max(18, (craft.propDiameter / 2) * scale));
    const pos = geom.rotors.map((rt) => ({ rt, x: cx + rt.y * scale, y: cy - rt.x * scale }));
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pos[0]!.x, pos[0]!.y);
    ctx.lineTo(pos[2]!.x, pos[2]!.y);
    ctx.moveTo(pos[1]!.x, pos[1]!.y);
    ctx.lineTo(pos[3]!.x, pos[3]!.y);
    ctx.stroke();
    // body and nose (forward = up)
    ctx.fillStyle = c.paper;
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - reach * 0.22, cy - reach * 0.3, reach * 0.44, reach * 0.6, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.moveTo(cx, cy - reach * 0.27);
    ctx.lineTo(cx - 7, cy - reach * 0.12);
    ctx.lineTo(cx + 7, cy - reach * 0.12);
    ctx.closePath();
    ctx.fill();
    pill(ctx, c, 'קדימה', cx, cy - reach * 0.3 - 14, { size: 11, color: c.ink2, dir: 'rtl' });
    pos.forEach(({ rt, x, y }, i) => {
      const u = m.motors[i]!;
      const col = rt.spin > 0 ? c.rotorCw : c.rotorCcw;
      // disk: filled for clockwise, hollow for counter-clockwise; opacity grows with the command
      ctx.beginPath();
      ctx.arc(x, y, rProp, 0, Math.PI * 2);
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.fillStyle = rt.spin > 0 ? withAlpha(col, 0.18 + 0.5 * u) : withAlpha(col, 0.04 + 0.12 * u);
      ctx.fill();
      ctx.lineWidth = rt.spin > 0 ? 1.5 : 3;
      ctx.strokeStyle = col;
      ctx.setLineDash(m.saturated[i] ? [5, 4] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      // spin arrow (clockwise on screen = clockwise seen from above)
      const a0 = -Math.PI * 0.9;
      const sweep = Math.PI * 1.1;
      arcArrow(ctx, x, y, rProp + 7, rt.spin > 0 ? a0 : a0 + sweep, rt.spin > 0 ? a0 + sweep : a0, col, 2);
      // thrust bar beside the rotor, toward the outside
      const bx = x + (rt.y > 0 ? 1 : -1) * (rProp + 18);
      const bh = rProp * 1.6;
      ctx.fillStyle = withAlpha(c.thrust, 0.15);
      ctx.fillRect(bx - 5, y - bh / 2, 10, bh);
      ctx.fillStyle = c.thrust;
      ctx.fillRect(bx - 5, y + bh / 2 - bh * u, 10, bh * u);
      ctx.strokeStyle = c.ink3;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 5, y - bh / 2, 10, bh);
      pill(ctx, c, `${Math.round(u * 100)}%`, x, y, { size: 12, weight: 700, color: c.ink });
    });
    // ----- response panel
    const px = wide ? topW : 0;
    const py = wide ? 0 : topH;
    const pw = wide ? W - topW : W;
    const ph = wide ? H : H - topH;
    ctx.strokeStyle = c.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (wide) {
      ctx.moveTo(px, 16);
      ctx.lineTo(px, H - 16);
    } else {
      ctx.moveTo(16, py);
      ctx.lineTo(W - 16, py);
    }
    ctx.stroke();
    const k = torqueScales(s);
    const MAX = (25 * Math.PI) / 180;
    const angOf = (tau: number, scale: number) => Math.max(-1, Math.min(1, tau / scale)) * MAX;
    // thrust vs weight
    const cells = wide
      ? [0, 1, 2, 3].map((i) => ({ x: px + pw / 2, y: py + 44 + (ph - 64) * (0.07 + 0.255 * i) }))
      : [0, 1, 2, 3].map((i) => ({ x: px + pw * (0.125 + 0.25 * i), y: py + ph * 0.52 }));
    const cw = wide ? pw * 0.8 : pw * 0.24;
    // 1. thrust / weight bar
    {
      const { x, y } = cells[0]!;
      const bw = cw * 0.8;
      const full = 4 * craft.maxThrustPerMotor;
      const left = x - bw / 2;
      const yb = y + 4;
      ctx.fillStyle = withAlpha(c.thrust, 0.15);
      ctx.fillRect(left, yb, bw, 10);
      ctx.fillStyle = c.thrust;
      ctx.fillRect(left, yb, (bw * r.T) / full, 10);
      const wx = left + (bw * r.weight) / full;
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(wx, yb - 5);
      ctx.lineTo(wx, yb + 15);
      ctx.stroke();
      text(ctx, c, 'דחף מול משקל', x, y - 12, { size: 12, dir: 'rtl', weight: 600 });
    }
    // 2-4. torque glyphs
    const glyphs: { label: string; ang: number; kind: 'roll' | 'pitch' | 'yaw' }[] = [
      { label: 'גלגול (מבט מאחור)', ang: angOf(r.tauRoll, k.tilt), kind: 'roll' },
      { label: 'עלרוד (מבט מהצד)', ang: -angOf(r.tauPitch, k.tilt), kind: 'pitch' },
      { label: 'סבסוב (מבט מלמעלה)', ang: angOf(r.tauYaw, k.yaw), kind: 'yaw' },
    ];
    glyphs.forEach((g, i) => {
      const { x, y } = cells[i + 1]!;
      const len = Math.min(cw * 0.55, 70);
      text(ctx, c, g.label, x, y - (wide ? ph * 0.085 : ph * 0.3), { size: 11, dir: 'rtl', weight: 600 });
      const gy = y + 6;
      if (g.kind === 'yaw') {
        ctx.save();
        ctx.translate(x, gy);
        ctx.rotate(g.ang);
        ctx.strokeStyle = c.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-len * 0.3, -len * 0.3);
        ctx.lineTo(len * 0.3, len * 0.3);
        ctx.moveTo(len * 0.3, -len * 0.3);
        ctx.lineTo(-len * 0.3, len * 0.3);
        ctx.stroke();
        ctx.fillStyle = c.accent;
        ctx.beginPath();
        ctx.moveTo(0, -len * 0.32);
        ctx.lineTo(-5, -len * 0.18);
        ctx.lineTo(5, -len * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.strokeStyle = c.rule;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x - len * 0.7, gy);
        ctx.lineTo(x + len * 0.7, gy);
        ctx.stroke();
        ctx.setLineDash([]);
        sideGlyph(ctx, c, x, gy, len, g.ang, g.kind === 'pitch' ? 'right' : 'none');
      }
      if (Math.abs(g.ang) > 1e-3) {
        const rr = len * 0.62;
        const a1 = -Math.PI / 2;
        arcArrow(ctx, x, gy, rr, a1 - Math.sign(g.ang) * 0.9, a1 + Math.sign(g.ang) * 0.5, c.torque, 2.4);
      }
    });
  };

  const aspect = wide ? 1.55 : 0.78;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1 / aspect, animate: false });
  useEffect(invalidate, [s, boxW]);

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
  const names = ['FL', 'FR', 'RR', 'RL'] as const;
  const readout = (
    <>
      {out('thrust', 'דחף כולל', r.T, fmt(r.T), 'N')}
      {out('weight', 'משקל', r.weight, fmt(r.weight), 'N')}
      {out('ratio', 'דחף/משקל', r.ratio, fmt(r.ratio), '')}
      {out('tauRoll', 'מומנט גלגול', r.tauRoll, fmt(r.tauRoll * 1000), 'mN·m')}
      {out('tauPitch', 'מומנט עלרוד', r.tauPitch, fmt(r.tauPitch * 1000), 'mN·m')}
      {out('tauYaw', 'מומנט סבסוב', r.tauYaw, fmt(r.tauYaw * 1000), 'mN·m')}
      {names.map((n, i) => out(`t${n}`, `מנוע ${ROTOR_HE[n]}`, r.thrusts[i]!, fmt(r.thrusts[i]!), 'N'))}
      {out('saturated', 'מנועים בקצה', r.saturated, String(r.saturated), '')}
    </>
  );

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const signed = (v: number) => fmt(v, 2);
  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group">
          {offered.map((md) => (
            <Toggle key={md} label={MODE_LABEL[md]} on={s.mode === md} onChange={() => userSet({ ...sRef.current, mode: md })} />
          ))}
        </div>
      )}
      {s.mode === 'sticks' ? (
        <div class="group" style={{ display: 'grid', gap: '6px', width: '100%' }}>
          <WideSlider label="מצערת (דחף כולל)" value={s.cmd.throttle} min={0} max={1} step={0.01} format={pct} onChange={(v) => userSet({ ...sRef.current, cmd: { ...sRef.current.cmd, throttle: v } })} />
          <WideSlider label="גלגול (חיובי: צד ימין יורד)" value={s.cmd.roll} min={-1} max={1} step={0.05} format={signed} onChange={(v) => userSet({ ...sRef.current, cmd: { ...sRef.current.cmd, roll: v } })} />
          <WideSlider label="עלרוד (חיובי: האף עולה)" value={s.cmd.pitch} min={-1} max={1} step={0.05} format={signed} onChange={(v) => userSet({ ...sRef.current, cmd: { ...sRef.current.cmd, pitch: v } })} />
          <WideSlider label="סבסוב (חיובי: האף פונה ימינה)" value={s.cmd.yaw} min={-1} max={1} step={0.05} format={signed} onChange={(v) => userSet({ ...sRef.current, cmd: { ...sRef.current.cmd, yaw: v } })} />
        </div>
      ) : (
        <div class="group" style={{ display: 'grid', gap: '6px', width: '100%' }}>
          {geom.rotors.map((rt, i) => (
            <WideSlider
              key={rt.name}
              label={`מנוע ${ROTOR_HE[rt.name]} (${rt.spin > 0 ? 'עם כיוון השעון' : 'נגד כיוון השעון'})`}
              value={s.motors[i]!}
              min={0}
              max={1}
              step={0.01}
              format={pct}
              onChange={(v) => {
                const motors = [...sRef.current.motors] as MixerState['motors'];
                motors[i] = v;
                userSet({ ...sRef.current, motors });
              }}
            />
          ))}
        </div>
      )}
    </>
  );

  return (
    <div ref={wrap}>
      <SimShell
        fig={props.id}
        label={`איור חי: רחפן במבנה X במבט מלמעלה, החזית למעלה. ליד כל מדחף חץ כיוון הסיבוב ועמודת הדחף; לידו הדחף הכולל מול המשקל והמומנטים של גלגול, עלרוד וסבסוב. דחף כולל ${fmt(r.T)} ניוטון, משקל ${fmt(r.weight)} ניוטון.`}
        canvasRef={canvasRef}
        aspect={aspect}
        live={live}
        tasks={tasks}
        readout={readout}
        controls={controls}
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
