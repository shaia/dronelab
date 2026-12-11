/**
 * The anatomy of a multirotor as data (lesson 1.2): the parts, where each sits in a schematic top view, and which
 * part feeds which. Plain structural knowledge: no product names, no numbers.
 *
 * Coordinates are world units of the exploded-view drawing: x to the right, y DOWN the screen, the craft's centre at
 * (0, 0), forward = up = negative y, so the receiver and its antenna ("the back") have positive y. They are not
 * metres: the figure scales them to the canvas.
 *
 * `pos` is the assembled position; the exploded position is `pos + factor * push * dir` (dir a unit vector).
 * `pos4in1` is the position of an ESC when the four ESCs share one board under the flight controller.
 * `txNarrow` is the transmitter's position on a narrow canvas, where it is drawn below the craft instead of beside it.
 */

export type PartKind = 'frame' | 'arms' | 'battery' | 'fc' | 'rx' | 'antenna' | 'tx' | 'esc' | 'motor' | 'prop';
export type EdgeKind = 'power' | 'signal' | 'mechanical' | 'radio';
export type Corner = 'FL' | 'FR' | 'RR' | 'RL';

export type Shape = { t: 'circle'; r: number } | { t: 'rect'; hw: number; hh: number } | { t: 'arms' };

export interface PartNode {
  id: string;
  kind: PartKind;
  /** Hebrew name, as the glossary fixes it (the corner is appended by `fullName`) */
  name: string;
  /** English hobby name, shown once in parentheses next to the Hebrew name */
  en?: string;
  /** short Hebrew label drawn on the canvas */
  short: string;
  /** one-line Hebrew job */
  job: string;
  corner?: Corner;
  pos: [number, number];
  pos4in1?: [number, number];
  txNarrow?: [number, number];
  dir: [number, number];
  push: number;
  shape: Shape;
  onCraft: boolean;
  optional?: boolean;
}

export interface Edge {
  from: string;
  to: string;
  kind: EdgeKind;
}

export const CORNERS: readonly Corner[] = ['FL', 'FR', 'RR', 'RL'];
export const CORNER_HE: Record<Corner, string> = { FL: 'קדמי שמאלי', FR: 'קדמי ימני', RR: 'אחורי ימני', RL: 'אחורי שמאלי' };

const SX: Record<Corner, number> = { FL: -1, FR: 1, RR: 1, RL: -1 };
const SY: Record<Corner, number> = { FL: -1, FR: -1, RR: 1, RL: 1 };
const D = Math.SQRT1_2;

const perCorner = (make: (c: Corner, sx: number, sy: number) => PartNode): PartNode[] => CORNERS.map((c) => make(c, SX[c], SY[c]));

const SINGLES: PartNode[] = [
  {
    id: 'frame',
    kind: 'frame',
    name: 'מסגרת',
    short: 'מסגרת',
    job: 'השלד שנושא את כל החלקים ומחזיק אותם במקומם.',
    pos: [0, 0],
    dir: [0, 0],
    push: 0,
    shape: { t: 'rect', hw: 0.2, hh: 0.3 },
    onCraft: true,
  },
  {
    id: 'arms',
    kind: 'arms',
    name: 'זרועות',
    short: 'זרועות',
    job: 'מוציאות את המנועים והמדחפים החוצה מהמרכז, כך שהמדחפים לא נוגעים זה בזה ולא בגוף הרחפן.',
    pos: [0, 0],
    dir: [0, 0],
    push: 0,
    shape: { t: 'arms' },
    onCraft: true,
  },
  {
    id: 'battery',
    kind: 'battery',
    name: 'סוללה, עם כבל ומחבר',
    short: 'סוללה',
    job: 'מקור כל האנרגיה על הרחפן; הכבל והמחבר מובילים את החשמל אל בקרי המהירות ואל בקר הטיסה.',
    pos: [0, 0.34],
    dir: [0, 1],
    push: 0.16,
    shape: { t: 'rect', hw: 0.15, hh: 0.13 },
    onCraft: true,
  },
  {
    id: 'fc',
    kind: 'fc',
    name: 'בקר טיסה',
    en: 'flight controller',
    short: 'בקר טיסה',
    job: 'המוח של הרחפן: קורא את פקודות הטייס ואת מצב הרחפן, ומחשב את הפקודה שמקבל כל בקר מהירות.',
    pos: [0, 0],
    dir: [0, -1],
    push: 0.26,
    shape: { t: 'rect', hw: 0.15, hh: 0.13 },
    onCraft: true,
  },
  {
    id: 'rx',
    kind: 'rx',
    name: 'מקלט',
    en: 'receiver',
    short: 'מקלט',
    job: 'קולט את אות הרדיו מהמשדר ומוסר את פקודות הטייס לבקר הטיסה.',
    pos: [0, 0.6],
    dir: [0, 1],
    push: 0.22,
    shape: { t: 'rect', hw: 0.07, hh: 0.05 },
    onCraft: true,
  },
  {
    id: 'antenna',
    kind: 'antenna',
    name: 'אנטנה',
    short: 'אנטנה',
    job: 'קולטת את גלי הרדיו של המשדר ומעבירה אותם אל המקלט.',
    pos: [-0.14, 0.82],
    dir: [-0.5, 0.87],
    push: 0.22,
    shape: { t: 'circle', r: 0.05 },
    onCraft: true,
  },
  {
    id: 'tx',
    kind: 'tx',
    name: 'משדר',
    en: 'transmitter',
    short: 'משדר (ביד הטייס)',
    job: 'נמצא ביד הטייס, מחוץ לרחפן: הופך את תנועות המוטות לגלי רדיו שנשלחים אל המקלט.',
    pos: [1.75, 0.2],
    txNarrow: [0.6, 1.75],
    dir: [0, 0],
    push: 0,
    shape: { t: 'rect', hw: 0.17, hh: 0.22 },
    onCraft: false,
  },
];

const ESCS = perCorner((c, sx, sy) => ({
  id: `esc${c}`,
  kind: 'esc',
  name: 'בקר מהירות אלקטרוני',
  en: 'ESC',
  short: 'בקר מהירות',
  job: 'מקבל מבקר הטיסה פקודה ומזין את המנוע שלו מהסוללה, בשלוש הפאזות של המנוע: מחליף את הזרם בין הסלילים בקצב הסיבוב של המנוע עצמו, והפקודה קובעת כמה מהמתח לתת. אחד לכל מנוע, או ארבעה על לוח אחד.',
  corner: c,
  pos: [0.33 * sx, 0.33 * sy],
  pos4in1: [0.23 * sx, 0.19 * sy],
  dir: [D * sx, D * sy],
  push: 0.16,
  shape: { t: 'rect', hw: 0.07, hh: 0.06 },
  onCraft: true,
}));

const MOTORS = perCorner((c, sx, sy) => ({
  id: `motor${c}`,
  kind: 'motor',
  name: 'מנוע ללא מברשות',
  en: 'brushless motor',
  short: 'מנוע',
  job: 'הופך חשמל לסיבוב: מסובב מדחף אחד, ובכך יוצר את הדחף ואת מומנט התגובה של אותו רוטור.',
  corner: c,
  pos: [0.62 * sx, 0.62 * sy],
  dir: [D * sx, D * sy],
  push: 0.2,
  shape: { t: 'circle', r: 0.07 },
  onCraft: true,
}));

const PROPS = perCorner((c, sx, sy) => ({
  id: `prop${c}`,
  kind: 'prop',
  name: 'מדחף',
  short: 'מדחף',
  job: 'מסתובב עם המנוע ודוחף אוויר כלפי מטה; התגובה לדחיפה הזאת היא הדחף שמרים את הרחפן.',
  corner: c,
  pos: [0.62 * sx, 0.62 * sy],
  dir: [D * sx, D * sy],
  push: 0.42,
  shape: { t: 'circle', r: 0.26 },
  onCraft: true,
}));

/** Keyboard order (Tab) and drawing order of the parts. */
export const NODES: readonly PartNode[] = [...SINGLES, ...ESCS, ...MOTORS, ...PROPS];

export const NODE_BY_ID: Readonly<Record<string, PartNode>> = Object.fromEntries(NODES.map((n) => [n.id, n]));

const edge = (from: string, to: string, kind: EdgeKind): Edge => ({ from, to, kind });

export const EDGES: readonly Edge[] = [
  // power: battery -> ESCs -> motors; battery -> regulator on the flight controller -> flight controller -> receiver
  ...CORNERS.map((c) => edge('battery', `esc${c}`, 'power')),
  ...CORNERS.map((c) => edge(`esc${c}`, `motor${c}`, 'power')),
  edge('battery', 'fc', 'power'),
  edge('fc', 'rx', 'power'),
  // signal: receiver -> flight controller -> ESCs
  edge('rx', 'fc', 'signal'),
  ...CORNERS.map((c) => edge('fc', `esc${c}`, 'signal')),
  // radio: transmitter -> receiver
  edge('tx', 'rx', 'radio'),
  // mechanical: the motor turns the propeller; the frame carries the arms, the arms carry the motors and the antenna sits on the receiver
  ...CORNERS.map((c) => edge(`motor${c}`, `prop${c}`, 'mechanical')),
  edge('frame', 'arms', 'mechanical'),
  ...CORNERS.map((c) => edge('arms', `motor${c}`, 'mechanical')),
  edge('rx', 'antenna', 'mechanical'),
];

/** Hebrew name with its English hobby name once in parentheses and the corner, e.g. "בקר מהירות אלקטרוני (ESC), קדמי שמאלי". */
export function fullName(n: PartNode, withEnglish = true): string {
  const base = withEnglish && n.en ? `${n.name} (${n.en})` : n.name;
  return n.corner ? `${base}, ${CORNER_HE[n.corner]}` : base;
}

/** Hebrew name without the English part, used inside hints. */
export const plainName = (n: PartNode): string => fullName(n, false);
