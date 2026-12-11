/**
 * EnergyRisk: how much energy is in a small drone (lesson 1.5). Four horizontal bars on ONE logarithmic energy axis
 * (joules, a tick at every decade): the craft's kinetic energy at the chosen speed, its potential energy at the chosen
 * height, ONE propeller's rotational energy (a thin-rod model, an upper-bound estimate: src/physics/rotor.ts), and the
 * battery's stored energy (cells × nominal 3.7 V (facts F7.1) × Ah × 3600). The bars compare MAGNITUDES, not harm: a
 * battery's energy is released by fire, not by impact, and a note under the plot says so.
 * The craft are hypothetical ("לדוגמה"); propeller mass and rpm are hypothetical round numbers (energyrisk-model.ts).
 *
 * Use:   <Spread figure={EnergyRisk} figureProps={{ preset: 'sport', tasks: ['battery-vs-kinetic', 'halve-tip-speed'] }}>
 *        <Step fig="fig-1-5a" set={{ preset: 'sport', speed: 20 }}>
 *
 * PROPS (all optional; `id` is added by the Spread)
 *   preset      'micro' | 'sport' | 'free'. Default 'sport' (src/data/craft.ts). 'free' starts from the sport craft.
 *   mass        kg.   speed m/s.   height m.   propD m (propeller diameter).   propMass kg (one propeller).
 *   rpm         propeller speed.   cells   cells in series (S).   mAh   pack capacity.
 *               Any of these overrides the preset's value and makes the figure 'free'.
 *   thresholds  true draws the regulators' reference lines (default false; a Toggle shows them).
 *   tasks       task ids below.
 * STEP KEYS  preset, mass, speed, height, propD, propMass, rpm, cells, mAh, thresholds. A step with `preset` loads
 *            that craft first, then applies the other keys.
 * CONTROLS   preset chips (micro, sport, free); a threshold toggle; eight sliders (dir="ltr"): mass (g), speed (m/s),
 *            height (m), propeller diameter (in), propeller mass (g), rpm, cells (S), capacity (mAh); reset ↺.
 *            Moving any slider makes the figure 'free'; the last named craft stays the task baseline.
 * READ-OUTS  data-readout = key, the number in [data-num] (raw, SI) and shown formatted:
 *   kinetic, potential, prop, battery (J), batteryWh (Wh), ratioKB, ratioPB, ratioRB (each energy / battery energy),
 *   tip (propeller tip speed, m/s).
 * REFERENCE LINES (toggle) "a threshold one regulator uses for its own purpose", never safe/unsafe: EASA registration
 *   trigger 80 J (F11.1); US Part 107 category 2 and 3 over-people tests, 11 and 25 ft·lbf = 14.9 and 33.9 J
 *   (F11.3, F11.4 with F11.5/F11.6).
 * TASKS (ticked only by the learner's own change, never by a step, nor by the exact state the last step produced)
 *   battery-vs-kinetic  a speed above zero at which the craft's kinetic energy is at least 1/1000 of its battery
 *                       energy: the point is how far below the battery even a fast craft stays.
 *   halve-tip-speed     with the same propeller (diameter and mass within 2%) as the last named craft, change the rpm
 *                       so the propeller's energy falls to a quarter (within 6%): halving ω halves the tip speed and
 *                       quarters the energy, because the energy is proportional to ω².
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { markTask } from '~/progress/store';
import { subscribeSteps, type StepState } from '~/ui/steps';
import { INCH } from '~/physics/constants';
import type { CraftId } from '~/data/craft';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { sci } from './core/format';
import { withAlpha } from './core/ink';
import { iso } from './core/iso';
import { decadeTicks, drawAxes, insetBox, makePlot } from './core/plot';
import SimShell, { Toggle, WideSlider, type TaskDef } from './core/SimShell';
import {
  AXIS,
  BARS,
  TASK_IDS,
  THRESHOLDS,
  energies,
  fmt,
  keyOf,
  normalise,
  onAxis,
  presetState,
  taskDone,
  type BarId,
  type ErState,
  type PresetId,
} from './energyrisk-model';

export interface EnergyRiskProps {
  id: string;
  preset?: PresetId;
  mass?: number;
  speed?: number;
  height?: number;
  propD?: number;
  propMass?: number;
  rpm?: number;
  cells?: number;
  mAh?: number;
  thresholds?: boolean;
  tasks?: string[];
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPreset = (v: unknown): v is PresetId => v === 'micro' || v === 'sport' || v === 'free';
const NUM_KEYS = ['mass', 'speed', 'height', 'propD', 'propMass', 'rpm', 'cells', 'mAh'] as const;

interface View {
  s: ErState;
  thresholds: boolean;
}

function withKeys(base: ErState, src: Record<string, unknown>): ErState {
  let next: ErState = { ...base };
  const named = isPreset(src.preset);
  if (named) next = src.preset === 'free' ? { ...next, preset: 'free' } : presetState(src.preset as CraftId);
  let touched = false;
  for (const k of NUM_KEYS) {
    const val = src[k];
    if (num(val)) {
      next[k] = val;
      touched = true;
    }
  }
  if (touched && !named) next.preset = 'free';
  return normalise(next);
}

const fresh = (p: EnergyRiskProps): View => {
  const p0: PresetId = isPreset(p.preset) ? p.preset : 'sport';
  const start = p0 === 'free' ? { ...presetState('sport'), preset: 'free' as PresetId } : presetState(p0);
  return { s: withKeys(start, { ...p, preset: p0 }), thresholds: p.thresholds === true };
};

function applyStep(prev: View, st: StepState): View {
  return { s: withKeys(prev.s, st), thresholds: typeof st.thresholds === 'boolean' ? st.thresholds : prev.thresholds };
}

const PRESET_LABEL: Record<PresetId, string> = { micro: 'הרחפן הזעיר לדוגמה', sport: 'רחפן הספורט לדוגמה', free: 'חופשי' };

const BAR_LABEL: Record<BarId, string> = {
  kinetic: 'אנרגיה קינטית של הרחפן',
  potential: 'אנרגיה פוטנציאלית בגובה',
  prop: 'אנרגיה של מדחף אחד (הערכת חסם עליון)',
  battery: 'אנרגיה אגורה בסוללה',
};

const TASK_LABEL: Record<string, string> = {
  'battery-vs-kinetic': `מצאו מהירות (גדולה מאפס) שבה האנרגיה הקינטית של הרחפן היא לפחות ${iso('1/1000')} מהאנרגיה של הסוללה שלו.`,
  'halve-tip-speed': 'שנו את מספר הסיבובים (rpm) כך שהאנרגיה של המדחף תרד לרבע, בלי לשנות את המדחף עצמו. מה קורה למהירות הקצה?',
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

type Fill = 'solid' | 'diag' | 'cross' | 'dots';
const FILL: Record<BarId, Fill> = { kinetic: 'solid', potential: 'diag', prop: 'cross', battery: 'dots' };

/** A bar whose pattern, not only its hue, says which energy it is. */
function fillBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, style: Fill) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = withAlpha(color, style === 'solid' ? 0.85 : 0.14);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  if (style === 'diag' || style === 'cross') {
    ctx.beginPath();
    for (let k = -h; k < w; k += 7) {
      ctx.moveTo(x + k, y + h);
      ctx.lineTo(x + k + h, y);
      if (style === 'cross') {
        ctx.moveTo(x + k, y);
        ctx.lineTo(x + k + h, y + h);
      }
    }
    ctx.stroke();
  }
  if (style === 'dots') {
    for (let gx = x + 4; gx < x + w; gx += 8) for (let gy = y + 4; gy < y + h; gy += 8) ctx.fillRect(gx - 1.2, gy - 1.2, 2.4, 2.4);
  }
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

export default function EnergyRisk(props: EnergyRiskProps) {
  const [v, setV] = useState<View>(() => fresh(props));
  const [live, setLive] = useState('');
  const [wrap, boxW] = useWidth();
  const vRef = useRef(v);
  vRef.current = v;
  const stepKey = useRef<string | null>(null);

  const s = v.s;
  const e = energies(s);
  const wide = boxW >= NARROW_W;
  const tasks: TaskDef[] = (props.tasks ?? []).filter((t) => (TASK_IDS as readonly string[]).includes(t)).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));

  const userSet = (raw: ErState) => {
    const next = normalise(raw);
    const changed = keyOf(next) !== keyOf(vRef.current.s);
    vRef.current = { ...vRef.current, s: next };
    setV(vRef.current);
    if (!changed || keyOf(next) === stepKey.current) return;
    for (const id of props.tasks ?? []) if (taskDone(id, next)) markTask(`${props.id}:${id}`);
  };
  const setField = (patch: Partial<ErState>) => userSet({ ...vRef.current.s, ...patch, preset: 'free' });

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setV((prev) => {
          const next = applyStep(prev, st);
          stepKey.current = keyOf(next.s);
          return next;
        });
      }),
    [props.id],
  );

  useEffect(() => {
    const id = setTimeout(() => {
      setLive(
        `אנרגיה קינטית ${fmt(e.kinetic, 3)} ג׳אול, פוטנציאלית ${fmt(e.potential, 3)} ג׳אול, מדחף אחד ${fmt(e.prop, 3)} ג׳אול, סוללה ${fmt(e.battery, 3)} ג׳אול, שהם ${fmt(e.batteryWh, 3)} ואט-שעה.`,
      );
    }, 400);
    return () => clearTimeout(id);
  }, [keyOf(s)]);

  const values: Record<BarId, number> = { kinetic: e.kinetic, potential: e.potential, prop: e.prop, battery: e.battery };

  const draw = ({ ctx, view, palette: c }: FrameInfo) => {
    const W = view.w;
    const H = view.h;
    const top = v.thresholds ? 58 : 10;
    const box = insetBox({ x: 0, y: 0, w: W, h: H }, { l: 14, r: 16, t: top, b: 46 });
    const ticks = box.w < 300 ? decadeTicks(AXIS.min, AXIS.max, 5) : decadeTicks(AXIS.min, AXIS.max, 9);
    const plot = makePlot(box, { min: AXIS.min, max: AXIS.max, scale: 'log', label: 'אנרגיה (J), ציר לוגריתמי', ticks }, { min: 0, max: 1, ticks: [] });
    drawAxes(ctx, plot, c);
    const color: Record<BarId, string> = { kinetic: c.thrust, potential: c.track, prop: c.rotorCw, battery: c.power };
    const rowH = box.h / BARS.length;
    BARS.forEach((id, i) => {
      const y0 = box.y + i * rowH;
      const val = values[id];
      text(ctx, c, BAR_LABEL[id], box.x + 4, y0 + rowH * 0.2, { align: 'left', size: wide ? 12 : 11, weight: 600 });
      const by = y0 + rowH * 0.36;
      const bh = rowH * 0.42;
      const shown = onAxis(val);
      const bw = shown > 0 ? Math.max(3, plot.px(shown) - box.x) : 0;
      if (bw > 0) fillBar(ctx, box.x, by, bw, bh, color[id], FILL[id]);
      const label = `${fmt(val, 4)} J`;
      ctx.save();
      ctx.font = `700 12px ${c.fontUi}`;
      const tw = ctx.measureText(label).width;
      ctx.restore();
      const inside = box.x + bw + tw + 12 > box.x + box.w;
      const lx = inside ? box.x + bw - 6 : box.x + bw + 6;
      if (inside) {
        ctx.save();
        ctx.fillStyle = withAlpha(c.paper, 0.9);
        ctx.fillRect(lx - tw - 4, by + bh / 2 - 9, tw + 8, 18);
        ctx.restore();
      }
      text(ctx, c, label, lx, by + bh / 2, { align: inside ? 'right' : 'left', size: 12, weight: 700, dir: 'ltr' });
    });
    if (v.thresholds) {
      THRESHOLDS.forEach((t, i) => {
        const x = plot.px(t.joules);
        const ly = box.y - 10 - i * 15;
        ctx.save();
        ctx.strokeStyle = c.ink2;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x, ly + 7);
        ctx.lineTo(x, box.y + box.h);
        ctx.stroke();
        ctx.restore();
        text(ctx, c, t.label, i === 0 ? x - 4 : x + 4, ly, { align: i === 0 ? 'right' : 'left', size: 10, color: c.ink2, weight: 600 });
      });
    }
  };

  const aspect = wide ? 1.9 : 1.1;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1 / aspect, animate: false });
  useEffect(invalidate, [v, boxW]);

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
      <p style={{ margin: 0, flexBasis: '100%', lineHeight: 1.5 }} data-note="energy-vs-harm">
        הסרגלים משווים סדרי גודל של אנרגיה, לא נזק. האנרגיה של הסוללה משתחררת בשריפה ולא בפגיעה, והאנרגיה הקינטית היא זו שעוברת בפגיעה. המדחף מחושב כמוט אחיד, ולכן ערכו הוא הערכת חסם עליון. המתח לתא הוא ממוצע נומינלי של <bdi dir="ltr">3.7 V</bdi>.
      </p>
      {out('kinetic', 'קינטית', e.kinetic, fmt(e.kinetic, 4), 'J')}
      {out('potential', 'פוטנציאלית', e.potential, fmt(e.potential, 4), 'J')}
      {out('prop', 'מדחף אחד', e.prop, fmt(e.prop, 4), 'J')}
      {out('battery', 'סוללה', e.battery, fmt(e.battery, 4), 'J')}
      {out('batteryWh', 'סוללה', e.batteryWh, fmt(e.batteryWh, 4), 'Wh')}
      {out('ratioKB', 'קינטית/סוללה', e.ratioKB, sci(e.ratioKB), '')}
      {out('ratioPB', 'פוטנציאלית/סוללה', e.ratioPB, sci(e.ratioPB), '')}
      {out('ratioRB', 'מדחף/סוללה', e.ratioRB, sci(e.ratioRB), '')}
      {out('tip', 'מהירות קצה המדחף', e.tip, fmt(e.tip, 3), 'm/s')}
    </>
  );

  const slider = (label: string, value: number, min: number, max: number, step: number, format: (x: number) => string, set: (x: number) => Partial<ErState>) => (
    <WideSlider key={label} label={label} value={value} min={min} max={max} step={step} format={format} onChange={(x) => setField(set(x))} />
  );

  const controls = (
    <>
      <div class="group">
        {(['micro', 'sport', 'free'] as PresetId[]).map((id) => (
          <Toggle
            key={id}
            label={PRESET_LABEL[id]}
            on={s.preset === id}
            onChange={() => (id === 'free' ? userSet({ ...vRef.current.s, preset: 'free' }) : userSet(presetState(id)))}
          />
        ))}
        <Toggle
          label="סימון ספים שרגולטורים משתמשים בהם"
          on={v.thresholds}
          onChange={(on) => {
            vRef.current = { ...vRef.current, thresholds: on };
            setV(vRef.current);
          }}
        />
      </div>
      {v.thresholds && (
        <p style={{ margin: 0, width: '100%', lineHeight: 1.5, color: 'var(--ink-2)', fontSize: '0.85rem' }} data-note="thresholds">
          הקווים המקווקווים הם ספים שרגולטור אחד משתמש בהם למטרה שלו: רישום מפעיל באיחוד האירופי, ותנאי להפעלה מעל אנשים בארה״ב (קטגוריות 2 ו-3). הם אינם קו שבין ״בטוח״ ל״מסוכן״. המספרים נקראו במקורות ב-11 בדצמבר 2026; בדקו את הכלל העדכני אצל הרגולטור.
        </p>
      )}
      <div class="group" style={{ display: 'grid', gap: '6px', width: '100%', gridTemplateColumns: wide ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' }}>
        {slider('מסה', s.mass * 1000, 10, 2000, 1, (x) => iso(`${fmt(x)} g`), (x) => ({ mass: x / 1000 }))}
        {slider('מהירות', s.speed, 0, 40, 0.5, (x) => iso(`${fmt(x)} m/s`), (x) => ({ speed: x }))}
        {slider('גובה', s.height, 0, 120, 1, (x) => iso(`${fmt(x)} m`), (x) => ({ height: x }))}
        {slider('קוטר המדחף (באינצ׳ים)', s.propD / INCH, 1, 10, 0.01, (x) => iso(`${fmt(x)} in`), (x) => ({ propD: x * INCH }))}
        {slider('מסת מדחף אחד', s.propMass * 1000, 0.1, 20, 0.1, (x) => iso(`${fmt(x)} g`), (x) => ({ propMass: x / 1000 }))}
        {slider('מספר סיבובים (rpm)', s.rpm, 1000, 60000, 500, (x) => iso(`${fmt(x, 5)} rpm`), (x) => ({ rpm: x }))}
        {slider('מספר תאים בטור (S)', s.cells, 1, 6, 1, (x) => iso(`${x}S`), (x) => ({ cells: x }))}
        {slider('קיבול', s.mAh, 100, 5000, 10, (x) => iso(`${fmt(x)} mAh`), (x) => ({ mAh: x }))}
      </div>
    </>
  );

  return (
    <div ref={wrap}>
      <SimShell
        fig={props.id}
        label={`איור חי: ארבעה סרגלים על ציר אנרגיה לוגריתמי: אנרגיה קינטית ${fmt(e.kinetic, 3)} ג׳אול, פוטנציאלית ${fmt(e.potential, 3)} ג׳אול, מדחף אחד ${fmt(e.prop, 3)} ג׳אול (הערכת חסם עליון), סוללה ${fmt(e.battery, 3)} ג׳אול. הסרגלים משווים סדרי גודל ולא נזק.`}
        canvasRef={canvasRef}
        aspect={aspect}
        live={live}
        tasks={tasks}
        readout={readout}
        controls={controls}
        onReset={() => {
          const f = fresh(props);
          vRef.current = f;
          setV(f);
          stepKey.current = null;
          setLive('האיור אופס.');
        }}
      />
    </div>
  );
}
