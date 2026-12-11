import { expect, test, type Locator } from '@playwright/test';
import { hydrated, inked, progress, runStep, soloSteps } from './helpers';

/** Lesson 1.3 (how four rotors steer): the QuadMixer figure fig-1-3a, its steps, the prediction and the self-check. */

const URL = '/lessons/1-3/';
const CHECK_IDS = ['Q-1.3-roll-direction', 'Q-1.3-hover-throttle', 'Q-1.3-same-direction', 'Q-1.3-yaw-left', 'Q-1.3-combined-command'];

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));

test.describe('lesson 1.3', () => {
  test('the figure hydrates and draws, with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(URL);
    const fig = page.locator('#fig-1-3a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
    expect(Number.isFinite(await num(fig, 'thrust'))).toBe(true);
    await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    expect(errors).toEqual([]);
  });

  test('a step moves the figure: the roll step gives a positive roll torque and no yaw', async ({ page }) => {
    await page.goto(URL);
    const fig = page.locator('#fig-1-3a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    // drive each step directly, with the scroll observer silenced (see runStep in helpers.ts)
    await soloSteps(page);
    const goStep = (id: string) => runStep(page, id);
    await goStep('step-roll');
    // motors 0.54, 0.44, 0.44, 0.54 on the micro craft: 0.689 mN·m (scripts/lessons/1-3.ts, block "steps")
    await expect.poll(() => num(fig, 'tauRoll')).toBeCloseTo(0.000689, 5);
    expect(Math.abs(await num(fig, 'tauYaw'))).toBeLessThan(1e-12);
    await goStep('step-yaw');
    await expect.poll(() => num(fig, 'tauYaw')).toBeCloseTo(0.0003, 6);
    // a text step never ticks a task
    expect(Object.keys((await progress(page))?.tasks ?? {})).not.toContain('fig-1-3a:roll-right');
  });

  test('the prediction accepts a choice and opens its flap', async ({ page }) => {
    await page.goto(URL);
    const predict = page.locator('[data-predict-id="pred-1-3"]');
    await predict.scrollIntoViewIfNeeded();
    await hydrated(predict);
    await predict.locator('input[type="radio"]').nth(1).check();
    await predict.getByRole('button', { name: 'זה החיזוי שלי' }).click();
    await expect(predict).toHaveClass(/is-open/);
    await expect.poll(async () => (await progress(page))?.predictions?.['pred-1-3']).toBeTruthy();
  });

  test('the self-check renders every question it lists', async ({ page }) => {
    await page.goto(URL);
    for (const id of CHECK_IDS) await expect(page.locator(`[data-qid="${id}"]`), id).toHaveCount(1);
  });
});
