import { expect, test, type Locator } from '@playwright/test';
import { hydrated, inked, progress, runStep, soloSteps } from './helpers';

/** Lesson 1.1 (kinds of drone): the DroneTypes figure fig-1-1a, its steps, the prediction and the self-check. */

const URL = '/lessons/1-1/';
const CHECK_IDS = ['Q-1.1-what-holds', 'Q-1.1-who-hovers', 'Q-1.1-half-speed-lift', 'Q-1.1-more-rotors', 'Q-1.1-search-mission'];

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));

test.describe('lesson 1.1', () => {
  test('the figure hydrates and draws, with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(URL);
    const fig = page.locator('#fig-1-1a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
    expect(Number.isFinite(await num(fig, 'weight'))).toBe(true);
    await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    expect(errors).toEqual([]);
  });

  test('a step moves the figure: the wing carries the weight at 12 m/s, a quarter at 6 m/s and nothing at 0', async ({ page }) => {
    await page.goto(URL);
    const fig = page.locator('#fig-1-1a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    // drive each step directly, with the scroll observer silenced (see runStep in helpers.ts)
    await soloSteps(page);
    const goStep = (id: string) => runStep(page, id);
    // 1 kg × G0 = 9.80665 N; lift ∝ v², equal to the weight at 12 m/s (scripts/lessons/1-1.ts)
    await goStep('step-wing');
    await expect.poll(() => num(fig, 'wing')).toBeCloseTo(9.80665, 3);
    await goStep('step-wing-half');
    await expect.poll(() => num(fig, 'wing')).toBeCloseTo(2.4517, 3);
    expect(await num(fig, 'holds')).toBe(0);
    await goStep('step-wing-zero');
    await expect.poll(() => num(fig, 'wing')).toBe(0);
    // a text step never ticks a task
    const tasks = Object.keys((await progress(page))?.tasks ?? {});
    expect(tasks).not.toContain('fig-1-1a:can-hover');
    expect(tasks).not.toContain('fig-1-1a:pick-for-mission');
  });

  test('the prediction accepts a choice and opens its flap', async ({ page }) => {
    await page.goto(URL);
    const predict = page.locator('[data-predict-id="pred-1-1"]');
    await predict.scrollIntoViewIfNeeded();
    await hydrated(predict);
    await predict.locator('input[type="radio"]').nth(1).check();
    await predict.getByRole('button', { name: 'זה החיזוי שלי' }).click();
    await expect(predict).toHaveClass(/is-open/);
    await expect.poll(async () => (await progress(page))?.predictions?.['pred-1-1']).toBeTruthy();
  });

  test('the self-check renders every question it lists', async ({ page }) => {
    await page.goto(URL);
    for (const id of CHECK_IDS) await expect(page.locator(`[data-qid="${id}"]`), id).toHaveCount(1);
  });
});
