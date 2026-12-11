/**
 * A virtual transmitter stick: a square pad with a knob. Controlled: `value` {x, y} in [−1, 1], y up positive.
 *
 * Pointer: press anywhere on the pad to put the knob there and drag (pointer capture). On release an axis that
 * springs (springX, springY; both default true) returns to 0; an axis that does not spring (the throttle axis) stays.
 * Keyboard (the pad is focusable): the arrow keys move the knob 0.1 per press (Shift: 0.25); Space, Enter, Home or 0
 * return the spring axes to 0. A keyboard value stays until moved or centred, since a key press cannot be "held".
 * The pad is LTR whatever the page direction: physical axes.
 */

import { useRef, useState } from 'preact/hooks';
import './Stick.css';

export interface StickValue {
  x: number;
  y: number;
}

interface Props {
  /** Hebrew accessible name, e.g. "מוט שמאל" */
  label: string;
  value: StickValue;
  onChange: (v: StickValue) => void;
  springX?: boolean;
  springY?: boolean;
  /** side of the pad, CSS px */
  size?: number;
  /** a short line under the pad (what the axes do) */
  caption?: string;
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
const KNOB = 28;
const f2 = (v: number) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2).replace('-', '−'));

export default function Stick(p: Props) {
  const springX = p.springX ?? true;
  const springY = p.springY ?? true;
  const size = p.size ?? 140;
  const pad = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const valueRef = useRef(p.value);
  valueRef.current = p.value;

  const fromPointer = (e: PointerEvent): StickValue => {
    const r = pad.current!.getBoundingClientRect();
    const span = Math.max(1, r.width - KNOB);
    return { x: clamp1(((e.clientX - r.left - KNOB / 2) / span) * 2 - 1), y: clamp1(-(((e.clientY - r.top - KNOB / 2) / Math.max(1, r.height - KNOB)) * 2 - 1)) };
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== undefined && e.button > 0) return;
    pad.current?.setPointerCapture(e.pointerId);
    setDrag(true);
    p.onChange(fromPointer(e));
  };
  const onMove = (e: PointerEvent) => {
    if (drag) p.onChange(fromPointer(e));
  };
  const onUp = (e: PointerEvent) => {
    if (!drag) return;
    setDrag(false);
    if (pad.current?.hasPointerCapture(e.pointerId)) pad.current.releasePointerCapture(e.pointerId);
    const v = fromPointer(e);
    p.onChange({ x: springX ? 0 : v.x, y: springY ? 0 : v.y });
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.25 : 0.1;
    const v = valueRef.current;
    let next: StickValue | null = null;
    if (e.key === 'ArrowLeft') next = { x: clamp1(v.x - step), y: v.y };
    else if (e.key === 'ArrowRight') next = { x: clamp1(v.x + step), y: v.y };
    else if (e.key === 'ArrowUp') next = { x: v.x, y: clamp1(v.y + step) };
    else if (e.key === 'ArrowDown') next = { x: v.x, y: clamp1(v.y - step) };
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'Home' || e.key === '0') next = { x: springX ? 0 : v.x, y: springY ? 0 : v.y };
    if (!next) return;
    e.preventDefault();
    p.onChange(next);
  };

  const fx = (p.value.x + 1) / 2;
  const fy = (1 - p.value.y) / 2;
  return (
    <div class="stick" dir="ltr" style={{ width: `${size}px` }}>
      <div
        ref={pad}
        class={`stick-pad${drag ? ' dragging' : ''}`}
        style={`width:${size}px;height:${size}px;--kx:${fx};--ky:${fy}`}
        role="slider"
        tabIndex={0}
        aria-label={p.label}
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={Number(p.value.x.toFixed(2))}
        aria-valuetext={`אופקי ${f2(p.value.x)}, אנכי ${f2(p.value.y)}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <span class="stick-h" aria-hidden="true" />
        <span class="stick-v" aria-hidden="true" />
        <span class="stick-knob" aria-hidden="true" />
      </div>
      {p.caption && <div class="stick-caption">{p.caption}</div>}
    </div>
  );
}
