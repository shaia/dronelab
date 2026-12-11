import { expect, test, type Locator } from '@playwright/test';
import { hydrated, inked, progress, runStep, soloSteps } from './helpers';

/**
 * Lesson 1.5 (safety and law): the EnergyRisk figure fig-1-5a and the RegChooser card fig-1-5b, their steps, the
 * prediction and the self-check.
 */

const URL = '/lessons/1-5/';
const CHECK_IDS = ['Q-1.5-most-energy', 'Q-1.5-battery-joules', 'Q-1.5-mah-not-energy', 'Q-1.5-charge-swollen', 'Q-1.5-law-structure'];

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));

test.describe('lesson 1.5', () => {
  test('both figures hydrate and draw, with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(URL);
    const energy = page.locator('#fig-1-5a');
    await energy.scrollIntoViewIfNeeded();
    await hydrated(energy.locator('canvas'));
    await expect.poll(() => inked(energy.locator('canvas'))).toBeGreaterThan(50);
    // the sport craft's battery, 4S 650 mAh at 3.7 V per cell: 34 632 J (scripts/lessons/1-5.ts)
    await expect.poll(() => num(energy, 'battery')).toBeCloseTo(34632, 0);
    await expect(energy.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    const law = page.locator('#fig-1-5b');
    await law.scrollIntoViewIfNeeded();
    await hydrated(law.locator('[data-regchooser]'));
    await expect(law.locator('[data-warning]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a step moves each figure', async ({ page }) => {
    await page.goto(URL);
    const energy = page.locator('#fig-1-5a');
    await energy.scrollIntoViewIfNeeded();
    await hydrated(energy.locator('canvas'));
    // drive each step directly, with the scroll observer silenced (see runStep in helpers.ts)
    await soloSteps(page);
    const goStep = (id: string) => runStep(page, id);
    // sport craft at 20 m/s: ½ · 0.25 · 20² = 50 J
    await goStep('step-kinetic');
    await expect.poll(() => num(energy, 'kinetic')).toBeCloseTo(50, 6);
    // half rpm: tip speed 69.8 m/s (scripts/lessons/1-5.ts)
    await goStep('step-half-rpm');
    await expect.poll(() => num(energy, 'tip')).toBeCloseTo(69.82, 1);
    // the law card: the EU step answers all five questions
    const law = page.locator('#fig-1-5b');
    await law.scrollIntoViewIfNeeded();
    await hydrated(law.locator('[data-regchooser]'));
    await goStep('step-law-eu');
    await expect.poll(() => num(law, 'answered')).toBe(5);
    // a text step never ticks a task
    const tasks = Object.keys((await progress(page))?.tasks ?? {});
    expect(tasks).not.toContain('fig-1-5a:battery-vs-kinetic');
    expect(tasks).not.toContain('fig-1-5b:classify-build-1');
  });

  test('the prediction accepts a choice and opens its flap', async ({ page }) => {
    await page.goto(URL);
    const predict = page.locator('[data-predict-id="pred-1-5"]');
    await predict.scrollIntoViewIfNeeded();
    await hydrated(predict);
    await predict.locator('input[type="radio"]').nth(2).check();
    await predict.getByRole('button', { name: 'זה החיזוי שלי' }).click();
    await expect(predict).toHaveClass(/is-open/);
    await expect.poll(async () => (await progress(page))?.predictions?.['pred-1-5']).toBeTruthy();
  });

  test('the self-check renders every question it lists', async ({ page }) => {
    await page.goto(URL);
    for (const id of CHECK_IDS) await expect(page.locator(`[data-qid="${id}"]`), id).toHaveCount(1);
  });
});
