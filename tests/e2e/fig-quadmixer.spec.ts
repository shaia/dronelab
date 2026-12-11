import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

/** QuadMixer on the test-only page /dev/fig-quadmixer/ (ids fig-dev-qm-<key>). */

const KEYS = ['sticks', 'direct', 'sport'];
const READOUTS = ['thrust', 'weight', 'ratio', 'tauRoll', 'tauPitch', 'tauYaw', 'tFL', 'tFR', 'tRR', 'tRL', 'saturated'];

const open = async (page: Page, id: string, steps = false) => {
  await page.goto(steps ? '/dev/fig-quadmixer/?steps' : '/dev/fig-quadmixer/');
  if (!steps) await freezeSteps(page);
  const fig = page.locator(`#fig-dev-qm-${id}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  if (steps) await page.waitForTimeout(400);
  return fig;
};

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});
const slider = (fig: Locator, i: number) => fig.locator('input[type=range]').nth(i);

test.describe('QuadMixer', () => {
  test('every figure draws with no console errors, every read-out carries a number, the stage is LTR', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/dev/fig-quadmixer/');
    for (const k of KEYS) {
      const fig = page.locator(`#fig-dev-qm-${k}`);
      await fig.scrollIntoViewIfNeeded();
      await hydrated(fig.locator('canvas'));
      await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
      for (const n of READOUTS) expect(Number.isFinite(await num(fig, n)), `${k}:${n}`).toBe(true);
      await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    }
    expect(errors).toEqual([]);
  });

  test('the throttle slider moves the total thrust; hover ticks only from the learner', async ({ page }) => {
    const fig = await open(page, 'sticks');
    expect(await num(fig, 'thrust')).toBe(0);
    await slider(fig, 0).fill('0.49');
    await expect.poll(() => num(fig, 'ratio')).toBeCloseTo(0.9994, 3);
    await expect.poll(() => tasks(page)).toContain('fig-dev-qm-sticks:hover');
  });

  test('a roll command gives a positive roll torque and nothing else; full roll at high throttle saturates', async ({ page }) => {
    const fig = await open(page, 'sticks');
    await slider(fig, 0).fill('0.5');
    await slider(fig, 1).fill('0.4');
    await expect.poll(() => num(fig, 'tauRoll')).toBeGreaterThan(0);
    expect(Math.abs(await num(fig, 'tauPitch'))).toBeLessThan(1e-12);
    expect(Math.abs(await num(fig, 'tauYaw'))).toBeLessThan(1e-12);
    await slider(fig, 0).fill('0.95');
    await slider(fig, 1).fill('1');
    await expect.poll(() => num(fig, 'saturated')).toBeGreaterThan(0);
    await expect.poll(() => tasks(page)).toContain('fig-dev-qm-sticks:saturate');
  });

  test('direct mode: speeding up one diagonal gives pure yaw and ticks pure-yaw', async ({ page }) => {
    const fig = await open(page, 'direct');
    // FL, FR, RR, RL
    await slider(fig, 0).fill('0.39');
    await slider(fig, 1).fill('0.59');
    await slider(fig, 2).fill('0.39');
    await slider(fig, 3).fill('0.59');
    await expect.poll(() => num(fig, 'tauYaw')).toBeGreaterThan(0);
    expect(Math.abs(await num(fig, 'tauRoll'))).toBeLessThan(1e-12);
    await expect.poll(() => tasks(page)).toContain('fig-dev-qm-direct:pure-yaw');
  });

  test('a text step sets the figure but never ticks a task', async ({ page }) => {
    const fig = await open(page, 'direct', true);
    await page.locator('.step[data-fig="fig-dev-qm-direct"]').first().click();
    await expect.poll(() => num(fig, 'tauRoll')).toBeGreaterThan(0);
    expect(await tasks(page)).not.toContain('fig-dev-qm-direct:roll-right');
  });
});
