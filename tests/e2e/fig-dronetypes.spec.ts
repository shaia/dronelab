import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

/** DroneTypes on the test-only page /dev/fig-dronetypes/ (ids fig-dev-dt-<key>). */

const KEYS = ['shape', 'forces', 'table'];
const READOUTS = ['airspeed', 'weight', 'wing', 'rotor', 'total', 'ratio', 'holds', 'marked'];

const open = async (page: Page, id: string, steps = false) => {
  await page.goto(steps ? '/dev/fig-dronetypes/?steps' : '/dev/fig-dronetypes/');
  if (!steps) await freezeSteps(page);
  const fig = page.locator(`#fig-dev-dt-${id}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  if (steps) await page.waitForTimeout(400);
  return fig;
};

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});
const chip = (fig: Locator, name: string) => fig.locator('button.toggle', { hasText: name }).first();
const marks = (fig: Locator, name: string) => fig.locator('[aria-label="מי מרחף?"] button.toggle', { hasText: name });
const picks = (fig: Locator, name: string) => fig.locator('[aria-label="כרטיס משימה"] button.toggle', { hasText: name }).last();

test.describe('DroneTypes', () => {
  test('every figure draws with no console errors, every read-out carries a number, the stage is LTR', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/dev/fig-dronetypes/');
    for (const k of KEYS) {
      const fig = page.locator(`#fig-dev-dt-${k}`);
      await fig.scrollIntoViewIfNeeded();
      await hydrated(fig.locator('canvas'));
      await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
      for (const n of READOUTS) expect(Number.isFinite(await num(fig, n)), `${k}:${n}`).toBe(true);
      await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    }
    expect(errors).toEqual([]);
  });

  test('the airspeed slider moves the wing lift; at speed 0 the wing lift vanishes, the rotor thrust stays', async ({ page }) => {
    const fig = await open(page, 'forces');
    expect(await num(fig, 'wing')).toBeGreaterThan(0);
    await fig.locator('input[type=range]').first().fill('0');
    await expect.poll(() => num(fig, 'wing')).toBe(0);
    expect(await num(fig, 'holds')).toBe(0);
    await chip(fig, 'רב-רוטור').click();
    await expect.poll(() => num(fig, 'rotor')).toBeGreaterThan(0);
    expect(await num(fig, 'wing')).toBe(0);
    expect(await num(fig, 'holds')).toBe(1);
  });

  test('the table view draws the grid in the DOM with a symbol and a word in each cell', async ({ page }) => {
    const fig = await open(page, 'table');
    await expect(fig.locator('table tbody tr')).toHaveCount(4);
    const first = fig.locator('td[data-cell="cruise"]').first();
    await expect(first).toContainText(/[▲◆▼]/);
    await expect(first).toContainText(/גבוהה|בינונית|נמוכה/);
    await expect(fig.locator('td[data-cell="hover"]').first()).toContainText(/✓|✗/);
  });

  test('can-hover ticks only when exactly the hovering types are marked, from the learner', async ({ page }) => {
    const fig = await open(page, 'shape');
    await marks(fig, 'רב-רוטור').click();
    await marks(fig, 'מסוק').click();
    expect(await tasks(page)).not.toContain('fig-dev-dt-shape:can-hover');
    await marks(fig, 'המראה ונחיתה אנכית').click();
    await expect.poll(() => num(fig, 'marked')).toBe(3);
    await expect.poll(() => tasks(page)).toContain('fig-dev-dt-shape:can-hover');
  });

  test('pick-for-mission ticks on the best pick and shows a Hebrew reason', async ({ page }) => {
    const fig = await open(page, 'shape');
    await picks(fig, 'כנף קבועה').click();
    await expect(fig.locator('[data-pick-result="poor"]')).toBeVisible();
    expect(await tasks(page)).not.toContain('fig-dev-dt-shape:pick-for-mission');
    await picks(fig, 'המראה ונחיתה אנכית').click();
    await expect(fig.locator('[data-pick-result="best"]')).toBeVisible();
    await expect.poll(() => tasks(page)).toContain('fig-dev-dt-shape:pick-for-mission');
  });

  test('a text step sets the figure but never ticks a task', async ({ page }) => {
    const fig = await open(page, 'shape', true);
    await page.locator('.step[data-fig="fig-dev-dt-shape"]').first().click();
    await expect(fig.locator('[aria-label="כרטיס משימה"] p').nth(1)).toContainText('מרפסת');
    expect(await tasks(page)).toEqual([]);
  });

  test('no sideways scroll at 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const fig = await open(page, 'table');
    await expect(fig.locator('table')).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
