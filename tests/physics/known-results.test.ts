/** Arithmetic identities the lessons quote: unit conversions, energies, tip speed. */
import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/vec';
import { G0, gramsForceToN, inchToM, rpmToRadS, wattHours, whToJ } from '~/physics/constants';
import { batteryEnergy, dropSpeed, equivalentDropHeight, kineticEnergy, potentialEnergy } from '~/physics/energy';
import { hoverThrottle, thrustToWeight } from '~/physics/quad';
import { bladeKineticEnergy, tipSpeed } from '~/physics/rotor';

describe('conversions', () => {
  it('a 4-cell 1500 mAh pack at 3.7 V per cell stores 22.2 Wh = 79 920 J', () => {
    expect(relativeError(wattHours(1500, 4 * 3.7), 22.2)).toBeLessThan(1e-12);
    expect(relativeError(batteryEnergy(4, 1500, 3.7), 79_920)).toBeLessThan(1e-12);
    expect(relativeError(whToJ(1), 3600)).toBeLessThan(1e-15);
  });

  it('5 inches is 0.127 m; 6000 rpm is 200π rad/s; 100 gf is 0.980665 N', () => {
    expect(relativeError(inchToM(5), 0.127)).toBeLessThan(1e-12);
    expect(relativeError(rpmToRadS(6000), 200 * Math.PI)).toBeLessThan(1e-12);
    expect(relativeError(gramsForceToN(100), 0.980665)).toBeLessThan(1e-12);
  });
});

describe('energies', () => {
  it('a 0.25 kg drone at 20 m/s carries 50 J; at 10 m height 24.5 J (g = 9.80665)', () => {
    expect(kineticEnergy(0.25, 20)).toBe(50);
    expect(relativeError(potentialEnergy(0.25, 10), 24.516625)).toBeLessThan(1e-12);
  });

  it('a drop from h gives the energy of h: dropSpeed and equivalentDropHeight invert kinetic energy', () => {
    const v = dropSpeed(5);
    expect(relativeError(kineticEnergy(1, v), potentialEnergy(1, 5))).toBeLessThan(1e-12);
    expect(relativeError(equivalentDropHeight(50, 0.25), 50 / (0.25 * G0))).toBeLessThan(1e-12);
  });

  it('a 5-inch propeller at 20 000 rpm has a tip speed of 133 m/s', () => {
    // v = π·D·n/60 = π · 0.127 m · 20 000 / 60 s = 132.99 m/s
    expect(relativeError(tipSpeed(inchToM(5), rpmToRadS(20_000)), (Math.PI * 0.127 * 20_000) / 60)).toBeLessThan(1e-12);
    expect(Math.round(tipSpeed(inchToM(5), rpmToRadS(20_000)))).toBe(133);
  });

  it('a 4 g rod of 0.127 m at 20 000 rpm stores ½·(mD²/12)·ω²', () => {
    const w = rpmToRadS(20_000);
    expect(relativeError(bladeKineticEnergy(0.004, 0.127, w), 0.5 * ((0.004 * 0.127 ** 2) / 12) * w * w)).toBeLessThan(1e-12);
  });
});

describe('hover', () => {
  it('hover throttle and thrust-to-weight are reciprocals', () => {
    expect(relativeError(hoverThrottle(0.25, 1.5, G0) * thrustToWeight(0.25, 1.5, G0), 1)).toBeLessThan(1e-12);
  });
});
