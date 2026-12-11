import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

/** EnergyRisk on the test-only page /dev/fig-energyrisk/ (ids fig-dev-er-<key>). */

const KEYS = ['sport', 'micro', 'free'];
const READOUTS = ['kinetic', 'potential', 'prop', 'battery', 'batteryWh', 'ratioKB', 'ratioPB', 'ratioRB', 'tip'];
// slider order: mass, speed, height, propeller diameter, propeller mass, rpm, cells, capacity
const S = { mass: 0, speed: 1, height: 2, propD: 3, propMass: 4, rpm: 5, cells: 6, mAh: 7 };

const open = async (page: Page, id: string, steps = false) => {
  await page.goto(steps ? '/dev/fig-energyrisk/?steps' : '/dev/fig-energyrisk/');
  if (!steps) await freezeSteps(page);
  const fig = page.locator(`#fig-dev-er-${id}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  if (steps) await page.waitForTimeout(400);
  return fig;
};

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});
const slider = (fig: Locator, i: number) => fig.locator('input[type=range]').nth(i);

test.describe('EnergyRisk', () => {
  test('every figure draws with no console errors, every read-out carries a number, the stage is LTR', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/dev/fig-energyrisk/');
    for (const k of KEYS) {
      const fig = page.locator(`#fig-dev-er-${k}`);
      await fig.scrollIntoViewIfNeeded();
      await hydrated(fig.locator('canvas'));
      await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
      for (const n of READOUTS) expect(Number.isFinite(await num(fig, n)), `${k}:${n}`).toBe(true);
      await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    }
    expect(errors).toEqual([]);
  });

  test('the sport craft starts at 34 632 J = 9.62 Wh; the speed slider changes the kinetic energy', async ({ page }) => {
    const fig = await open(page, 'sport');
    expect(await num(fig, 'battery')).toBeCloseTo(34632, 3);
    expect(await num(fig, 'batteryWh')).toBeCloseTo(9.62, 2);
    await slider(fig, S.speed).fill('20');
    await expect.poll(() => num(fig, 'kinetic')).toBeCloseTo(50, 6);
  });

  test('the note says the bars compare magnitudes, not harm, and the thresholds toggle explains itself', async ({ page }) => {
    const fig = await open(page, 'sport');
    await expect(fig.locator('[data-note="energy-vs-harm"]')).toContainText('שריפה');
    await fig.locator('button.toggle', { hasText: 'סימון ספים' }).click();
    await expect(fig.locator('[data-note="thresholds"]')).toContainText('אינם קו');
  });

  test('battery-vs-kinetic ticks from the learner only once the speed is high enough', async ({ page }) => {
    const fig = await open(page, 'sport');
    await slider(fig, S.speed).fill('10');
    expect(await tasks(page)).not.toContain('fig-dev-er-sport:battery-vs-kinetic');
    await slider(fig, S.speed).fill('18');
    await expect.poll(() => tasks(page)).toContain('fig-dev-er-sport:battery-vs-kinetic');
  });

  test('halve-tip-speed: half the rpm quarters the propeller energy and ticks the task', async ({ page }) => {
    const fig = await open(page, 'sport');
    const before = await num(fig, 'prop');
    const tip = await num(fig, 'tip');
    await slider(fig, S.rpm).fill('15000');
    await expect.poll(() => num(fig, 'prop')).toBeCloseTo(before / 4, 6);
    expect(await num(fig, 'tip')).toBeCloseTo(tip / 2, 6);
    await expect.poll(() => tasks(page)).toContain('fig-dev-er-sport:halve-tip-speed');
  });

  test('a text step sets the figure but never ticks a task', async ({ page }) => {
    const fig = await open(page, 'sport', true);
    await page.locator('.step[data-fig="fig-dev-er-sport"]').first().click();
    await expect.poll(() => num(fig, 'kinetic')).toBeCloseTo(50, 6);
    expect(await tasks(page)).toEqual([]);
  });

  test('no sideways scroll at 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const fig = await open(page, 'micro');
    await expect(fig.locator('canvas')).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
