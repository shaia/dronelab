import { expect, test, type Locator, type Page } from '@playwright/test';
import { hydrated, inked, progress, runStep, soloSteps } from './helpers';

/** Lesson 1.4 (טיסה בסימולטור): the FlightSim figure fig-1-4a, its steps, the prediction and the self-check. */

const CHECK_IDS = ['Q-1.4-four-channels', 'Q-1.4-mode1-climb', 'Q-1.4-angle-release', 'Q-1.4-rate-release', 'Q-1.4-rate-recover', 'Q-1.4-hover-throttle'];

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));

const open = async (page: Page) => {
  await page.goto('/lessons/1-4/');
  const fig = page.locator('#fig-1-4a');
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  return fig;
};

test.describe('lesson 1.4', () => {
  test('the simulator hydrates and draws, with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await open(page);
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
    for (const n of ['altitude', 'speed', 'roll', 'pitch', 'yaw', 'time']) expect(Number.isFinite(await num(fig, n)), n).toBe(true);
    await expect(fig.locator('.stick')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('a step places the craft tilted in rate mode, paused, and ticks no task', async ({ page }) => {
    const fig = await open(page);
    // drive the step directly, with the scroll observer silenced (see runStep in helpers.ts)
    await soloSteps(page);
    await runStep(page, 'explore-rate');
    await expect.poll(() => num(fig, 'roll')).toBeCloseTo(35, 0);
    await expect.poll(() => num(fig, 'altitude')).toBeCloseTo(5, 1);
    expect(await num(fig, 'time')).toBe(0);
    await expect(fig.locator('[data-readout="mode"]')).toContainText('מצב קצב');
    expect(Object.keys((await progress(page))?.tasks ?? {})).not.toContain('fig-1-4a:rate-recover');
  });

  test('the prediction accepts a choice and opens its flap', async ({ page }) => {
    await page.goto('/lessons/1-4/');
    const pred = page.locator('[data-predict-id="pred-1-4"]');
    await pred.scrollIntoViewIfNeeded();
    await hydrated(pred);
    await pred.locator('.q-choice').nth(1).click();
    await pred.getByRole('button', { name: 'זה החיזוי שלי' }).click();
    await expect(pred).toHaveClass(/is-open/);
    await expect.poll(async () => (await progress(page))?.predictions?.['pred-1-4']?.choice).toBe('1');
  });

  test('the self-check renders every question', async ({ page }) => {
    await page.goto('/lessons/1-4/');
    for (const id of CHECK_IDS) await expect(page.locator(`[data-block="check"] [data-qid="${id}"]`)).toBeAttached();
  });
});
