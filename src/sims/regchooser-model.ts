/**
 * The pure model of RegChooser (lesson 1.5): the learner's planned flight (five answers), which questions of the law
 * apply to it, and, for each, the VERIFIED answers of the chosen jurisdiction from src/data/regulation.ts. No DOM.
 *
 * A question "applies" when the plan raises it: the place questions only for their place, insurance only for a
 * commercial flight, the rest always. A question with no CURRENT verified answer is reported as unverified, with the
 * regulator's name to check; draft and historical items are shown but labelled and never counted as verified.
 */

import { CRAFT } from '~/data/craft';
import {
  ANSWERS,
  QUESTIONS,
  UNVERIFIED,
  currentAnswers,
  type Answer,
  type HeightBin,
  type Jurisdiction,
  type MassClass,
  type Place,
  type Purpose,
  type Question,
  type QuestionId,
  type Sight,
} from '~/data/regulation';

export const TASK_IDS = ['classify-build-1', 'find-unknowns'] as const;
export const STEPS = ['mass', 'place', 'height', 'purpose', 'sight'] as const;
export type StepId = (typeof STEPS)[number];

export interface Plan {
  mass?: MassClass;
  place?: Place;
  height?: HeightBin;
  purpose?: Purpose;
  sight?: Sight;
}

export interface RcState {
  jurisdiction: Jurisdiction;
  plan: Plan;
}

/** the options of each walk question; an option's `he` is what the learner reads */
export const OPTIONS: { [K in StepId]: { id: NonNullable<Plan[K]>; he: string }[] } = {
  mass: [
    { id: 'under250', he: 'פחות מ-250 גרם' },
    { id: 'mid', he: '250 גרם עד 25 ק"ג' },
    { id: 'over25', he: 'יותר מ-25 ק"ג' },
  ],
  place: [
    { id: 'open', he: 'שטח פתוח, רחוק מאנשים' },
    { id: 'people', he: 'קרוב לאנשים' },
    { id: 'builtup', he: 'מעל שטח בנוי או אזור מיושב' },
    { id: 'airport', he: 'קרוב לשדה תעופה' },
  ],
  height: [
    { id: 'upto50', he: 'עד 50 מטרים' },
    { id: 'to100', he: '50 עד 100 מטרים' },
    { id: 'to120', he: '100 עד 120 מטרים' },
    { id: 'over120', he: 'יותר מ-120 מטרים' },
  ],
  purpose: [
    { id: 'recreational', he: 'שעשוע' },
    { id: 'commercial', he: 'עבודה (מסחרית)' },
  ],
  sight: [
    { id: 'vlos', he: 'בקו ראייה' },
    { id: 'beyond', he: 'מחוץ לקו ראייה' },
  ],
};

export const STEP_QUESTION: Record<StepId, string> = {
  mass: 'כמה הרחפן שוקל?',
  place: 'איפה טסים?',
  height: 'באיזה גובה?',
  purpose: 'למה טסים?',
  sight: 'האם הרחפן נשאר בקו ראייה?',
};

/** the weight class of a mass in kg (the same 250 g and 25 kg lines the EU facts F3.4, F3.5 use) */
export const massClassOf = (kg: number): MassClass => (kg < 0.25 ? 'under250' : kg <= 25 ? 'mid' : 'over25');

/** the model micro craft's case: 30 g, for fun, an open field, low, in sight */
export const MICRO_CASE: Required<Plan> = {
  mass: massClassOf(CRAFT.micro.mass),
  place: 'open',
  height: 'upto50',
  purpose: 'recreational',
  sight: 'vlos',
};

export const answeredCount = (plan: Plan) => STEPS.filter((k) => plan[k] !== undefined).length;

export function applies(q: QuestionId, plan: Plan): boolean {
  switch (q) {
    case 'people':
      return plan.place === 'people' || plan.place === 'builtup';
    case 'airports':
      return plan.place === 'airport';
    case 'builtup':
      return plan.place === 'builtup';
    case 'insurance':
      return plan.purpose === 'commercial';
    default:
      return true;
  }
}

export interface Row {
  question: Question;
  applies: boolean;
  /** the verified answers to show, in the data's order */
  answers: Answer[];
  /** at least one CURRENT verified answer */
  current: boolean;
  /** the Hebrew warnings that the plan falls outside what an answer describes */
  warnings: string[];
  /** unverified facts-file items for this question */
  unverifiedIds: string[];
}

export function rowsFor(s: RcState): Row[] {
  return QUESTIONS.map((question) => {
    const all = ANSWERS[s.jurisdiction][question.id] ?? [];
    const answers = all.filter((a) => !(a.masses && s.plan.mass && !a.masses.includes(s.plan.mass)));
    const warnings = answers.flatMap((a) => {
      const w = a.warn;
      if (!w) return [];
      const hit = (w.height && s.plan.height && w.height.includes(s.plan.height)) || (w.sight && s.plan.sight && w.sight.includes(s.plan.sight));
      return hit ? [w.text] : [];
    });
    return {
      question,
      applies: applies(question.id, s.plan),
      answers,
      current: answers.some((a) => a.status === 'current'),
      warnings,
      unverifiedIds: UNVERIFIED[s.jurisdiction][question.id] ?? [],
    };
  });
}

export interface Readouts {
  answered: number;
  applying: number;
  verified: number;
  unverified: number;
}

export function readouts(s: RcState): Readouts {
  const rows = rowsFor(s).filter((r) => r.applies);
  const verified = rows.filter((r) => r.current).length;
  return { answered: answeredCount(s.plan), applying: rows.length, verified, unverified: rows.length - verified };
}

/** the questions the course has no CURRENT verified answer for, in a jurisdiction (with the unverified item ids) */
export function unknownsOf(j: Jurisdiction): { question: Question; ids: string[] }[] {
  return QUESTIONS.filter((q) => currentAnswers(j, q.id).length === 0).map((question) => ({ question, ids: UNVERIFIED[j][question.id] ?? [] }));
}

/** Is the task done in this state? `find-unknowns` is an event of the learner (opening the list), not a state. */
export function taskDone(id: string, s: RcState): boolean {
  if (id === 'classify-build-1') return STEPS.every((k) => s.plan[k] === MICRO_CASE[k]);
  return false;
}

export const keyOf = (s: RcState) => [s.jurisdiction, ...STEPS.map((k) => s.plan[k] ?? '-')].join('|');

export function isJurisdiction(v: unknown): v is Jurisdiction {
  return v === 'il' || v === 'eu';
}

/** Keep only plan values that are real options. */
export function cleanPlan(raw: unknown): Plan {
  const out: Plan = {};
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as Record<string, unknown>;
  for (const k of STEPS) {
    const v = r[k];
    if (OPTIONS[k].some((o) => o.id === v)) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}
