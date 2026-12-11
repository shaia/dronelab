/**
 * MODEL SPECIFICATION — constants and unit conversions
 *
 * System: the physical constants and hobby-unit conversions every module and lesson shares.
 * Dynamics: none.
 * Boundary: none.
 * Ignored: altitude and temperature variation of air density (ISA sea level only; chapter 2.6 adds them).
 * Valid when: always; the values are definitions or standard-atmosphere sea-level values.
 * Failure modes: none; a lesson that rounds g to 9.81 says so (CLAUDE.md "Drone conventions").
 */

/** standard gravity, m/s² (a definition) */
export const G0 = 9.80665;
/** ISA sea-level air density, kg/m³ */
export const RHO_SEA_LEVEL = 1.225;
/** one inch in metres (a definition) */
export const INCH = 0.0254;
/** seconds in an hour: 1 Wh = 3600 J */
export const SECONDS_PER_HOUR = 3600;

export const rpmToRadS = (rpm: number) => (rpm * 2 * Math.PI) / 60;
export const radSToRpm = (w: number) => (w * 60) / (2 * Math.PI);
export const inchToM = (inch: number) => inch * INCH;
export const degToRad = (deg: number) => (deg * Math.PI) / 180;
export const radToDeg = (rad: number) => (rad * 180) / Math.PI;
/** grams-force to newtons: hobby thrust tables give grams; F = m·g0 */
export const gramsForceToN = (g: number) => (g / 1000) * G0;
export const nToGramsForce = (n: number) => (n / G0) * 1000;
/** battery energy in watt-hours from capacity (mAh) and voltage (V) */
export const wattHours = (mAh: number, volts: number) => (mAh / 1000) * volts;
export const whToJ = (wh: number) => wh * SECONDS_PER_HOUR;
