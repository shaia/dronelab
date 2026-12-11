/**
 * RegChooser: what a regulator asks, and what the course could verify (lesson 1.5, the second Spread). A decision walk
 * in the DOM (no canvas): the learner answers five questions about a planned flight (weight class, place, height,
 * purpose, line of sight), and the card lists which QUESTIONS OF THE LAW that flight raises and, where the course has a
 * VERIFIED answer, what the source says, each with its source's name, its link and the date it was read. A fixed
 * Hebrew warning sits above the list: rules change and must be checked at the regulator's site before flying.
 * Where an answer is not verified the card says so ("לא אומת: בדקו באתר רשות התעופה האזרחית") and never gives a
 * guessed threshold. Israel's answers come from the 2024 regulations as read on Nevo (version 11.11.2024); a draft or
 * historical item, if the data ever holds one, is labelled as such and never counted as verified. The data is src/data/regulation.ts; the logic src/sims/regchooser-model.ts.
 *
 * JURISDICTIONS  'il' (Israel, facts F2) | 'eu' (EASA open-category structure, facts F3).
 *
 * Use:   <Spread figure={RegChooser} figureProps={{ jurisdiction: 'il', tasks: ['classify-build-1', 'find-unknowns'] }}>
 *        <Step fig="fig-1-5b" set={{ jurisdiction: 'eu', answers: { mass: 'under250', place: 'open' } }}>
 *
 * PROPS (all optional; `id` is added by the Spread)
 *   jurisdiction  'il' | 'eu'. Default 'il'.
 *   answers       the planned flight: { mass: 'under250' | 'mid' | 'over25', place: 'open' | 'people' | 'builtup' |
 *                 'airport', height: 'upto50' | 'to100' | 'to120' | 'over120', purpose: 'recreational' |
 *                 'commercial', sight: 'vlos' | 'beyond' }, any subset. Default: no answers.
 *   tasks         task ids below.
 * STEP KEYS  jurisdiction, answers (REPLACES the whole planned flight; { } clears it).
 * CONTROLS   jurisdiction chips; one chip group per walk question (aria-pressed); reset ↺; two <details>: the
 *            questions the plan does not raise, and the questions the course could not verify for the jurisdiction.
 * READ-OUTS  data-readout = key, the number in [data-num]:
 *   answered (0..5), applying (questions the plan raises), verified (of those, with a current verified answer),
 *   unverified (of those, without one).
 * TASKS (ticked only by the learner's own action, never by a step, nor by the exact state the last step produced)
 *   classify-build-1  walk the model micro craft's case to the end: under 250 g (the craft weighs 30 g), for fun, an
 *                     open field, up to 50 m, in line of sight (all five answers).
 *   find-unknowns     open the list of questions the course could not verify for Israel (Israel selected).
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { markTask, progress } from '~/progress/store';
import { subscribeSteps, type StepState } from '~/ui/steps';
import { useMounted } from '~/ui/useMounted';
import { Toggle } from './core/SimShell';
import { JURISDICTIONS, REGULATOR, WARNING, type Answer, type AnswerStatus, type Jurisdiction } from '~/data/regulation';
import { OPTIONS, STEPS, STEP_QUESTION, TASK_IDS, cleanPlan, isJurisdiction, keyOf, readouts, rowsFor, taskDone, unknownsOf, type Plan, type RcState, type StepId } from './regchooser-model';

export interface RegChooserProps {
  id: string;
  jurisdiction?: Jurisdiction;
  answers?: Plan;
  tasks?: string[];
}

const fresh = (p: RegChooserProps): RcState => ({ jurisdiction: isJurisdiction(p.jurisdiction) ? p.jurisdiction : 'il', plan: cleanPlan(p.answers) });

function applyStep(prev: RcState, st: StepState): RcState {
  return { jurisdiction: isJurisdiction(st.jurisdiction) ? st.jurisdiction : prev.jurisdiction, plan: 'answers' in st ? cleanPlan(st.answers) : prev.plan };
}

const TASK_LABEL: Record<string, string> = {
  'classify-build-1': 'עברו על המקרה של הרחפן הזעיר לדוגמה (30 גרם): טיסה לשעשוע, בשטח פתוח, עד 50 מטרים, בקו ראייה. ענו על חמש השאלות.',
  'find-unknowns': 'פתחו את הרשימה "מה הקורס לא הצליח לאמת" כשישראל נבחרה, וקראו אילו שאלות נשארו בלי תשובה מאומתת.',
};

const STATUS_HE: Record<AnswerStatus, string> = {
  current: '● נקרא במקור כתקף',
  draft: '◐ טיוטה: לא נוסח סופי',
  historical: '○ היסטורי: קודם לתקנות 2024, לא נבדק אם עדיין בתוקף',
};

const box = { border: '1px solid var(--rule)', borderRadius: 'var(--radius-sm)', padding: '8px 10px' } as const;
const small = { color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.5 } as const;

function AnswerView(p: { a: Answer }) {
  const { a } = p;
  return (
    <li data-answer={a.facts.join(',')} data-status={a.status} style={{ listStyle: 'none', margin: '6px 0 0', padding: '0' }}>
      <p style={{ margin: 0, lineHeight: 1.55 }}>{a.text}</p>
      <p style={{ margin: '2px 0 0', ...small }}>
        {STATUS_HE[a.status]}. מקור:{' '}
        <a href={a.url} target="_blank" rel="noopener noreferrer">
          {a.source}
        </a>
        . אומת ב-<bdi dir="ltr">{a.verified}</bdi>.
      </p>
    </li>
  );
}

export default function RegChooser(props: RegChooserProps) {
  const [s, setS] = useState<RcState>(() => fresh(props));
  const [live, setLive] = useState('');
  const sRef = useRef(s);
  sRef.current = s;
  const stepKey = useRef<string | null>(null);
  const mounted = useMounted();
  const done = mounted ? progress.value.tasks : {};

  const rows = rowsFor(s);
  const r = readouts(s);
  const applying = rows.filter((x) => x.applies);
  const other = rows.filter((x) => !x.applies);
  const unknowns = unknownsOf(s.jurisdiction);
  const reg = REGULATOR[s.jurisdiction];
  const tasks = (props.tasks ?? []).filter((t) => (TASK_IDS as readonly string[]).includes(t));

  const userSet = (next: RcState) => {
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
    const id = setTimeout(() => setLive(`${reg.name}. ענו על ${r.answered} מתוך 5 שאלות. ${r.applying} שאלות של החוק עולות מהתכנון, ${r.verified} מהן עם תשובה מאומתת ו-${r.unverified} בלי.`), 400);
    return () => clearTimeout(id);
  }, [keyOf(s)]);

  const out = (name: string, label: string, value: number) => (
    <span data-readout={name}>
      {label}{' '}
      <b class="q" dir="ltr">
        <span data-value data-num={String(value)}>
          {value}
        </span>
      </b>
    </span>
  );

  const question = (x: (typeof rows)[number]) => (
    <li key={x.question.id} data-q={x.question.id} data-verified={x.current ? '1' : '0'} style={{ listStyle: 'none', ...box }}>
      <b>{x.question.he}</b>
      <p style={{ margin: '2px 0 0', ...small }}>למה שואלים: {x.question.why}</p>
      {!x.current && (
        <p data-unknown style={{ margin: '6px 0 0', fontWeight: 600 }}>
          ⚠ {reg.unknown}
        </p>
      )}
      {x.answers.length > 0 && <ul style={{ margin: 0, padding: 0 }}>{x.answers.map((a) => <AnswerView key={a.facts.join(',') + a.text.slice(0, 12)} a={a} />)}</ul>}
      {x.warnings.map((w) => (
        <p key={w} data-warn style={{ margin: '6px 0 0', fontWeight: 600 }}>
          ⚠ {w}
        </p>
      ))}
    </li>
  );

  return (
    <div class="sim" data-regchooser>
      <div class="sim-controls">
        <div class="group" role="group" aria-label="תחום שיפוט">
          {JURISDICTIONS.map((j) => (
            <Toggle key={j} label={REGULATOR[j].name} on={s.jurisdiction === j} onChange={() => userSet({ ...sRef.current, jurisdiction: j })} />
          ))}
          <button
            type="button"
            class="toggle"
            aria-label="איפוס"
            title="איפוס"
            onClick={() => {
              const f = fresh(props);
              sRef.current = f;
              setS(f);
              stepKey.current = null;
              setLive('האיור אופס.');
            }}
          >
            ↺
          </button>
        </div>
      </div>
      <p role="note" data-warning style={{ margin: 0, ...box, borderColor: 'var(--ink-3)', background: 'var(--paper-2)', lineHeight: 1.55, fontWeight: 600 }}>
        ⚠ {WARNING}
      </p>
      <div class="sim-readout">
        {out('answered', 'ענו על', r.answered)}
        {out('applying', 'שאלות שעולות', r.applying)}
        {out('verified', 'עם תשובה מאומתת', r.verified)}
        {out('unverified', 'בלי תשובה מאומתת', r.unverified)}
      </div>
      <div class="sim-controls" style={{ display: 'grid', gap: '8px' }}>
        {STEPS.map((k: StepId, i) => (
          <div class="group" role="group" aria-label={STEP_QUESTION[k]} key={k}>
            <p style={{ margin: 0, width: '100%', color: 'var(--ink-2)', fontSize: '0.85rem', fontWeight: 600 }}>
              {i + 1}. {STEP_QUESTION[k]}
            </p>
            {OPTIONS[k].map((o) => (
              <Toggle
                key={o.id}
                label={o.he}
                on={s.plan[k] === o.id}
                onChange={() => userSet({ ...sRef.current, plan: { ...sRef.current.plan, [k]: o.id } })}
              />
            ))}
          </div>
        ))}
      </div>
      <p style={{ margin: 0, fontWeight: 600 }}>
        השאלות של החוק שהטיסה שלכם מעלה ({reg.name}):
      </p>
      <ol data-list="applying" style={{ margin: 0, padding: 0, display: 'grid', gap: '8px' }}>
        {applying.map(question)}
      </ol>
      {other.length > 0 && (
        <details data-details="other">
          <summary>שאלות שהתכנון שלכם לא מעלה ({other.length})</summary>
          <ol style={{ margin: '8px 0 0', padding: 0, display: 'grid', gap: '8px' }}>{other.map(question)}</ol>
        </details>
      )}
      <details
        data-details="unknowns"
        onToggle={(e) => {
          if ((e.currentTarget as HTMLDetailsElement).open && sRef.current.jurisdiction === 'il') for (const id of props.tasks ?? []) if (id === 'find-unknowns') markTask(`${props.id}:${id}`);
        }}
      >
        <summary>מה הקורס לא הצליח לאמת: {reg.name}</summary>
        <p style={{ margin: '8px 0 4px', ...small }}>לשאלות האלה אין לקורס תשובה מאומתת של תקנה בתוקף. בדקו אותן באתר הרגולטור; ההערות מציינות פריטים בקובץ העובדות שלא עברו אימות.</p>
        <ul data-list="unknowns" style={{ margin: 0, paddingInlineStart: '1.2em' }}>
          {unknowns.map((u) => (
            <li key={u.question.id} data-unknown-q={u.question.id}>
              {u.question.he}
              {u.ids.length > 0 && (
                <span style={small}>
                  {' '}
                  (פריט לא מאומת: <bdi dir="ltr">{u.ids.join(', ')}</bdi>)
                </span>
              )}
            </li>
          ))}
        </ul>
      </details>
      {tasks.length > 0 && (
        <ol class="sim-tasks" aria-label="משימות">
          {tasks.map((id) => {
            const ok = !!done[`${props.id}:${id}`];
            return (
              <li class={ok ? 'done' : ''} key={id}>
                <span class="tick" aria-hidden="true">
                  {ok ? '✓' : ''}
                </span>
                <span>{TASK_LABEL[id] ?? id}</span>
                {ok && <span class="sr-only"> (הושלם)</span>}
              </li>
            );
          })}
        </ol>
      )}
      <p class="sr-only" aria-live="polite">
        {live}
      </p>
    </div>
  );
}
