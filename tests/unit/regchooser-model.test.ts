import { describe, expect, it } from 'vitest';
import { ANSWERS, JURISDICTIONS, QUESTIONS, UNVERIFIED, VERIFIED_DATE, WARNING, currentAnswers } from '~/data/regulation';
import { MICRO_CASE, answeredCount, applies, cleanPlan, keyOf, massClassOf, readouts, rowsFor, taskDone, unknownsOf, type RcState } from '~/sims/regchooser-model';

/** the facts file's VERIFIED items that regulation.ts may cite (read in this session) */
const VERIFIED = new Set([
  'F1.4',
  ...Array.from({ length: 13 }, (_, i) => `F2.${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `F3.${i + 1}`),
  ...['F16.1', 'F16.2', 'F16.3', 'F16.4', 'F16.6', 'F16.7', 'F16.8', 'F16.9', 'F16.10'],
  ...['F17.1', 'F17.2', 'F17.3', 'F17.4', 'F17.5'],
]);
const UNVERIFIED_IDS = new Set(['F1.5', 'F2.14', 'F2.15', 'F2.16', 'F2.17', 'F2.18', 'F2.19', 'F3.10', 'F16.5', 'F16.11', 'F17.6']);

const st = (over: Partial<RcState> = {}): RcState => ({ jurisdiction: 'il', plan: {}, ...over });

describe('regchooser-model', () => {
  it('every answer cites VERIFIED items only, carries a source and the verification date', () => {
    for (const j of JURISDICTIONS)
      for (const q of QUESTIONS) {
        for (const a of ANSWERS[j][q.id] ?? []) {
          for (const f of a.facts) {
            expect(VERIFIED.has(f), `${j}:${q.id}:${f}`).toBe(true);
            expect(UNVERIFIED_IDS.has(f)).toBe(false);
          }
          expect(a.verified).toBe(VERIFIED_DATE);
          expect(a.source.length).toBeGreaterThan(3);
          expect(a.url).toMatch(/^https:\/\//);
        }
        for (const id of UNVERIFIED[j][q.id] ?? []) expect(UNVERIFIED_IDS.has(id), id).toBe(true);
      }
  });

  it('Israel: the regulation texts read on Nevo are current; drafts and superseded items are gone; the category stays unverified', () => {
    const il = Object.values(ANSWERS.il).flat();
    for (const a of il) expect(a.status, a.text.slice(0, 30)).toBe('current');
    // the Knesset drafts (F2.7–F2.9) and the 2018/2022 items (F2.10, F2.11, F2.13) are superseded by the regulation texts
    for (const id of ['F2.7', 'F2.8', 'F2.9', 'F2.10', 'F2.11', 'F2.13']) expect(il.some((a) => a.facts.includes(id)), id).toBe(false);
    // every Nevo answer names the version date and tells the learner to look for later amendments
    for (const a of il.filter((x) => x.url.includes('nevo.co.il'))) {
      expect(a.source).toContain('11.11.2024');
      expect(a.source).toContain('תיקונים');
    }
    // the verified טיסן rules (F16.9) answer the operating questions
    for (const q of ['people', 'airports', 'builtup', 'height', 'sight', 'daynight'] as const) {
      const cur = currentAnswers('il', q);
      expect(cur.length, q).toBeGreaterThan(0);
      expect(cur.every((a) => a.facts.includes('F16.9')), q).toBe(true);
    }
    const height = currentAnswers('il', 'height')[0]!;
    expect(height.text).toContain('50 מטרים');
    expect(height.text).toContain('פמ"ת');
    // which regulation covers a hobby quad is UNVERIFIED (F16.5): no current answer, listed as an unknown
    expect(currentAnswers('il', 'category')).toEqual([]);
    expect(unknownsOf('il').map((u) => u.question.id)).toEqual(['category']);
    expect(unknownsOf('il')[0]!.ids).toContain('F16.5');
  });

  it('Israel: the height and line-of-sight answers warn when the plan goes beyond them', () => {
    const rows = rowsFor(st({ plan: { height: 'to100', sight: 'beyond' } }));
    expect(rows.find((r) => r.question.id === 'height')!.warnings.length).toBe(1);
    expect(rows.find((r) => r.question.id === 'sight')!.warnings.length).toBe(1);
    const low = rowsFor(st({ plan: { height: 'upto50', sight: 'vlos' } }));
    expect(low.find((r) => r.question.id === 'height')!.warnings).toEqual([]);
    expect(low.find((r) => r.question.id === 'sight')!.warnings).toEqual([]);
  });

  it('the unverified question carries the Hebrew unknown message and the fixed warning is in place', () => {
    expect(WARNING).toContain('כללים משתנים');
    const rows = rowsFor(st({ plan: { ...MICRO_CASE } }));
    const category = rows.find((r) => r.question.id === 'category')!;
    expect(category.current).toBe(false);
    expect(category.unverifiedIds).toEqual(['F16.5', 'F16.11']);
    expect(rows.find((r) => r.question.id === 'sight')!.current).toBe(true);
  });

  it('which questions apply follows the plan: place questions only for their place, insurance only for commercial', () => {
    expect(applies('airports', { place: 'open' })).toBe(false);
    expect(applies('airports', { place: 'airport' })).toBe(true);
    expect(applies('people', { place: 'builtup' })).toBe(true);
    expect(applies('builtup', { place: 'people' })).toBe(false);
    expect(applies('insurance', { purpose: 'recreational' })).toBe(false);
    expect(applies('insurance', { purpose: 'commercial' })).toBe(true);
    const open = readouts(st({ plan: { place: 'open', purpose: 'recreational' } }));
    const busy = readouts(st({ plan: { place: 'builtup', purpose: 'commercial' } }));
    expect(busy.applying).toBe(open.applying + 3);
  });

  it('EU: the open-category answers are verified, the under-250 g registration line shows only for light craft', () => {
    const reg = (mass: 'under250' | 'mid') => rowsFor({ jurisdiction: 'eu', plan: { mass } }).find((r) => r.question.id === 'registration')!;
    expect(reg('under250').answers.length).toBe(3);
    expect(reg('mid').answers.length).toBe(2);
    // the 80 J wording is the regulation's: what the aircraft CAN transfer (F17.1)
    expect(reg('mid').answers.some((a) => a.facts.includes('F17.1') && a.text.includes('יכול להעביר'))).toBe(true);
    // the EASA sub-250 g table line is qualified by the regulation text: a light craft over 80 J still registers
    const table = reg('under250').answers.find((a) => a.facts.includes('F3.7'))!;
    expect(table.text).toContain('נוסח התקנה');
    expect(table.text).toContain('80');
    expect(reg('mid').current).toBe(true);
    const tall = rowsFor({ jurisdiction: 'eu', plan: { height: 'over120' } }).find((r) => r.question.id === 'height')!;
    expect(tall.warnings.length).toBe(1);
    const low = rowsFor({ jurisdiction: 'eu', plan: { height: 'upto50' } }).find((r) => r.question.id === 'height')!;
    expect(low.warnings).toEqual([]);
  });

  it('the model micro craft is under 250 g and the classify task needs exactly its case', () => {
    expect(massClassOf(0.03)).toBe('under250');
    expect(MICRO_CASE.mass).toBe('under250');
    expect(taskDone('classify-build-1', st({ plan: { ...MICRO_CASE } }))).toBe(true);
    expect(taskDone('classify-build-1', st({ plan: { ...MICRO_CASE, sight: 'beyond' } }))).toBe(false);
    expect(taskDone('classify-build-1', st({ plan: { mass: 'under250' } }))).toBe(false);
    expect(taskDone('find-unknowns', st({ plan: { ...MICRO_CASE } }))).toBe(false);
  });

  it('read-outs count answers and split the applying questions into verified and unverified', () => {
    const r0 = readouts(st());
    expect(r0.answered).toBe(0);
    const r1 = readouts(st({ plan: { ...MICRO_CASE } }));
    expect(r1.answered).toBe(5);
    expect(r1.verified + r1.unverified).toBe(r1.applying);
    expect(answeredCount({ mass: 'mid', sight: 'vlos' })).toBe(2);
    expect(keyOf(st())).not.toBe(keyOf(st({ plan: { mass: 'mid' } })));
  });

  it('cleanPlan keeps only real options', () => {
    expect(cleanPlan({ mass: 'under250', place: 'moon', height: 'upto50', extra: 1 })).toEqual({ mass: 'under250', height: 'upto50' });
    expect(cleanPlan(null)).toEqual({});
  });
});
