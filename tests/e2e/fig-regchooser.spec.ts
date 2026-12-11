import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, progress } from './helpers';

/** RegChooser on the test-only page /dev/fig-regchooser/ (ids fig-dev-rc-<key>). No canvas: a DOM card. */

const KEYS = ['il', 'eu'];
const READOUTS = ['answered', 'applying', 'verified', 'unverified'];

const open = async (page: Page, id: string, steps = false) => {
  await page.goto(steps ? '/dev/fig-regchooser/?steps' : '/dev/fig-regchooser/');
  if (!steps) await freezeSteps(page);
  const fig = page.locator(`#fig-dev-rc-${id}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('[data-regchooser]'));
  if (steps) await page.waitForTimeout(400);
  return fig;
};

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});
const chip = (fig: Locator, name: string) => fig.locator('button.toggle', { hasText: name }).first();

test.describe('RegChooser', () => {
  test('every figure renders with no console errors, every read-out carries a number, the warning is fixed above the list', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/dev/fig-regchooser/');
    for (const k of KEYS) {
      const fig = page.locator(`#fig-dev-rc-${k}`);
      await fig.scrollIntoViewIfNeeded();
      await hydrated(fig.locator('[data-regchooser]'));
      for (const n of READOUTS) expect(Number.isFinite(await num(fig, n)), `${k}:${n}`).toBe(true);
      await expect(fig.locator('[data-warning]')).toContainText('כללים משתנים');
    }
    expect(errors).toEqual([]);
  });

  test('the unverified Israeli question says to check the regulator, with a source, a version and a date on the verified ones', async ({ page }) => {
    const fig = await open(page, 'il');
    await expect(fig.locator('[data-q="category"] [data-unknown]')).toContainText('לא אומת: בדקו באתר רשות התעופה האזרחית');
    await expect(fig.locator('[data-q="sight"] [data-unknown]')).toHaveCount(0);
    const reg = fig.locator('[data-q="registration"] [data-answer]').first();
    await expect(reg).toContainText('אומת ב-');
    await expect(reg).toContainText('2026-12-11');
    await expect(reg).toContainText('הפעלת טיסן');
    await expect(reg).toContainText('11.11.2024');
    await expect(fig.locator('[data-q="registration"] [data-answer][data-status="historical"]')).toHaveCount(0);
  });

  test('a control changes a read-out: a place near an airport raises one more question; switching to the EU changes the verified count', async ({ page }) => {
    const fig = await open(page, 'il');
    const before = await num(fig, 'applying');
    await chip(fig, 'קרוב לשדה תעופה').click();
    await expect.poll(() => num(fig, 'applying')).toBe(before + 1);
    await expect.poll(() => num(fig, 'answered')).toBe(1);
    const v = await num(fig, 'verified');
    await chip(fig, 'האיחוד האירופי').click();
    await expect.poll(() => num(fig, 'verified')).not.toBe(v);
  });

  test('classify-build-1 ticks from the learner after the five answers of the micro craft, not before', async ({ page }) => {
    const fig = await open(page, 'il');
    for (const name of ['פחות מ-250 גרם', 'שטח פתוח, רחוק מאנשים', 'עד 50 מטרים', 'שעשוע', 'בקו ראייה']) {
      expect(await tasks(page)).not.toContain('fig-dev-rc-il:classify-build-1');
      await chip(fig, name).click();
    }
    await expect.poll(() => tasks(page)).toContain('fig-dev-rc-il:classify-build-1');
  });

  test('find-unknowns ticks when the learner opens the list of what was not verified for Israel', async ({ page }) => {
    const fig = await open(page, 'il');
    expect(await tasks(page)).not.toContain('fig-dev-rc-il:find-unknowns');
    await fig.locator('[data-details="unknowns"] summary').click();
    await expect(fig.locator('[data-list="unknowns"] li').first()).toBeVisible();
    await expect.poll(() => tasks(page)).toContain('fig-dev-rc-il:find-unknowns');
  });

  test('the EU shows the 120 m warning for a plan above it', async ({ page }) => {
    const fig = await open(page, 'eu');
    await expect(fig.locator('[data-q="height"] [data-warn]')).toContainText('גבוה');
  });

  test('a text step sets the figure but never ticks a task', async ({ page }) => {
    const fig = await open(page, 'il', true);
    await page.locator('.step[data-fig="fig-dev-rc-il"]').first().click();
    await expect.poll(() => num(fig, 'answered')).toBe(5);
    expect(await tasks(page)).toEqual([]);
  });

  test('no sideways scroll at 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const fig = await open(page, 'il');
    await fig.locator('[data-details="other"] summary').click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
