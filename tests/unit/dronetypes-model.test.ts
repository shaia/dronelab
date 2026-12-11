import { describe, expect, it } from 'vitest';
import { G0 } from '~/physics/constants';
import { DRONE_CLASSES, DRONE_CLASS_IDS, MISSIONS } from '~/data/drone-classes';
import { AIRSPEED_MAX, EXAMPLE_MASS, V_BALANCE, hoverTruth, keyOf, liftSplit, noMarks, normalise, readouts, taskDone, type DtState } from '~/sims/dronetypes-model';

const base = (over: Partial<DtState> = {}): DtState =>
  normalise({ view: 'forces', type: 'multirotor', airspeed: 0, mission: MISSIONS[0]!.id, marks: noMarks(), pick: null, ...over });

describe('dronetypes-model', () => {
  it('at airspeed 0 a wing makes no lift but a rotor still holds the weight', () => {
    expect(liftSplit('fixed-wing', 0)).toEqual({ wing: 0, rotor: 0 });
    expect(liftSplit('multirotor', 0)).toEqual({ wing: 0, rotor: 1 });
    expect(liftSplit('helicopter', 0)).toEqual({ wing: 0, rotor: 1 });
    const w = readouts(base({ type: 'fixed-wing' }));
    expect(w.wing).toBe(0);
    expect(w.holds).toBe(0);
    expect(readouts(base({ type: 'multirotor' })).holds).toBe(1);
  });

  it('wing lift grows as airspeed squared and balances the weight at V_BALANCE', () => {
    const r = readouts(base({ type: 'fixed-wing', airspeed: V_BALANCE }));
    expect(r.wing).toBeCloseTo(EXAMPLE_MASS * G0, 9);
    expect(r.holds).toBe(1);
    expect(liftSplit('fixed-wing', V_BALANCE / 2).wing).toBeCloseTo(0.25, 12);
    expect(readouts(base({ type: 'fixed-wing', airspeed: V_BALANCE / 2 })).holds).toBe(0);
    expect(liftSplit('fixed-wing', AIRSPEED_MAX).wing).toBeGreaterThan(1);
  });

  it('a VTOL always holds the weight: the wing takes over from the rotors as speed rises', () => {
    for (const v of [0, 3, 6, 9, V_BALANCE, AIRSPEED_MAX]) {
      const f = liftSplit('vtol', v);
      expect(f.wing + f.rotor).toBeCloseTo(1, 12);
    }
    expect(liftSplit('vtol', 0).rotor).toBe(1);
    expect(liftSplit('vtol', V_BALANCE).rotor).toBeCloseTo(0, 12);
  });

  it('the types that can hover are multirotor, helicopter and VTOL; the table agrees', () => {
    expect(hoverTruth()).toEqual(['multirotor', 'helicopter', 'vtol']);
    expect(DRONE_CLASSES['fixed-wing'].canHover).toBe(false);
    // a type that needs airspeed for its wing either also has rotors (VTOL) or cannot hover
    for (const id of DRONE_CLASS_IDS) if (DRONE_CLASSES[id].lift === 'wing') expect(DRONE_CLASSES[id].canHover).toBe(false);
  });

  it('can-hover ticks only for exactly the hovering types', () => {
    const m = noMarks();
    expect(taskDone('can-hover', base({ marks: m }))).toBe(false);
    const right = { ...m, multirotor: true, helicopter: true, vtol: true };
    expect(taskDone('can-hover', base({ marks: right }))).toBe(true);
    expect(taskDone('can-hover', base({ marks: { ...right, 'fixed-wing': true } }))).toBe(false);
    expect(taskDone('can-hover', base({ marks: { ...right, vtol: false } }))).toBe(false);
  });

  it('pick-for-mission accepts only the best verdict of the shown mission', () => {
    const m = MISSIONS[0]!;
    expect(m.verdict.vtol).toBe('best');
    expect(taskDone('pick-for-mission', base({ mission: m.id, pick: 'vtol' }))).toBe(true);
    expect(taskDone('pick-for-mission', base({ mission: m.id, pick: 'helicopter' }))).toBe(false);
    expect(taskDone('pick-for-mission', base({ mission: m.id, pick: null }))).toBe(false);
  });

  it('every mission has a best answer and a Hebrew reason for every type', () => {
    for (const m of MISSIONS) {
      expect(DRONE_CLASS_IDS.some((id) => m.verdict[id] === 'best')).toBe(true);
      for (const id of DRONE_CLASS_IDS) expect(m.reason[id].length).toBeGreaterThan(10);
    }
  });

  it('every class cites VERIFIED F10/F6 items only, and the state key tells states apart', () => {
    const allowed = /^F(10\.[1-6]|6\.6)$/;
    for (const id of DRONE_CLASS_IDS) for (const f of DRONE_CLASSES[id].facts) expect(f.id).toMatch(allowed);
    expect(keyOf(base())).not.toBe(keyOf(base({ airspeed: 1 })));
    expect(keyOf(base())).not.toBe(keyOf(base({ pick: 'vtol' })));
    expect(normalise(base({ airspeed: 999 })).airspeed).toBe(AIRSPEED_MAX);
  });
});
