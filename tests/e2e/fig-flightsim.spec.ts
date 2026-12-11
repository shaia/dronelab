import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

/** FlightSim on the test-only page /dev/fig-flightsim/ (ids fig-dev-fs-<key>). */

const KEYS = ['angle', 'rate', 'fig8'];
const READOUTS = ['altitude', 'speed', 'roll', 'pitch', 'yaw', 'time'];

const open = async (page: Page, id: string, steps = false) => {
  await page.goto(steps ? '/dev/fig-flightsim/?steps' : '/dev/fig-flightsim/');
  if (!steps) await freezeSteps(page);
  const fig = page.locator(`#fig-dev-fs-${id}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  if (steps) await page.waitForTimeout(400);
  return fig;
};

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});
const play = (fig: Locator) => fig.locator('[data-play]');

test.describe('FlightSim', () => {
  test('every figure draws with no console errors, every read-out carries a number, the stage and sticks are LTR', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/dev/fig-flightsim/');
    for (const k of KEYS) {
      const fig = page.locator(`#fig-dev-fs-${k}`);
      await fig.scrollIntoViewIfNeeded();
      await hydrated(fig.locator('canvas'));
      await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
      for (const n of READOUTS) expect(Number.isFinite(await num(fig, n)), `${k}:${n}`).toBe(true);
      await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
      await expect(fig.locator('.stick').first()).toHaveCSS('direction', 'ltr');
      await expect(fig.locator('.stick')).toHaveCount(2);
    }
    const fig8 = page.locator('#fig-dev-fs-fig8');
    expect(Number.isFinite(await num(fig8, 'gates'))).toBe(true);
    expect(errors).toEqual([]);
  });

  test('it starts paused: the clock stays at 0 until play, keys fly nothing while paused', async ({ page }) => {
    const fig = await open(page, 'angle');
    await expect(play(fig)).toContainText('הפעלה');
    expect(await num(fig, 'time')).toBe(0);
    await fig.locator('canvas').focus();
    await page.keyboard.down('w');
    await page.waitForTimeout(700);
    await page.keyboard.up('w');
    expect(await num(fig, 'time')).toBe(0);
    expect(await num(fig, 'altitude')).toBe(0);
  });

  test('play, then holding the throttle key raises the craft and the clock runs', async ({ page }) => {
    const fig = await open(page, 'angle');
    await play(fig).click();
    await fig.locator('canvas').focus();
    await page.keyboard.down('w');
    await expect.poll(() => num(fig, 'altitude'), { timeout: 10_000 }).toBeGreaterThan(0.5);
    await page.keyboard.up('w');
    expect(await num(fig, 'time')).toBeGreaterThan(0);
    await expect(play(fig)).toContainText('השהיה');
    await play(fig).click();
    await page.waitForTimeout(150);
    const t = await num(fig, 'time');
    await page.waitForTimeout(400);
    expect(await num(fig, 'time')).toBe(t);
  });

  test('angle mode: tilt with the arrow key, release, and the craft levels by itself (and ticks angle-release)', async ({ page }) => {
    const fig = await open(page, 'angle');
    await play(fig).click();
    await fig.locator('canvas').focus();
    await page.keyboard.down('w');
    await expect.poll(() => num(fig, 'altitude'), { timeout: 10_000 }).toBeGreaterThan(0.3);
    await page.keyboard.up('w');
    await page.keyboard.down('ArrowRight');
    await expect.poll(() => num(fig, 'roll'), { timeout: 8_000 }).toBeGreaterThan(9);
    await page.keyboard.up('ArrowRight');
    await expect.poll(async () => Math.abs(await num(fig, 'roll')), { timeout: 8_000 }).toBeLessThan(5);
    await expect.poll(() => tasks(page)).toContain('fig-dev-fs-angle:angle-release');
  });

  test('a text step places the craft but never ticks a task', async ({ page }) => {
    const fig = await open(page, 'rate', true);
    await page.locator('.step[data-fig="fig-dev-fs-rate"]').first().click();
    await expect.poll(() => num(fig, 'roll')).toBeCloseTo(-40, 0);
    expect(await num(fig, 'altitude')).toBeCloseTo(3, 1);
    expect(await num(fig, 'time')).toBe(0);
    // even running, a craft nobody flew ticks nothing
    await play(fig).click();
    await page.waitForTimeout(1200);
    expect(await tasks(page)).not.toContain('fig-dev-fs-rate:rate-recover');
  });

  test('no sideways scroll at 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const fig = await open(page, 'fig8');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
