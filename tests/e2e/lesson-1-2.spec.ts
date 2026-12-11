import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress, runStep, soloSteps } from './helpers';

/** Lesson 1.2 (the anatomy of a drone): the QuadAnatomy figure fig-1-2a, its steps, the Predict and the Check. */

const LESSON = '/lessons/1-2/';
const FIG = 'fig-1-2a';

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});

const openFigure = async (page: Page) => {
  const fig = page.locator(`#${FIG}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  return fig;
};

test.describe('lesson 1.2: the anatomy of a drone', () => {
  test('the figure hydrates and draws, in an LTR stage, with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(LESSON);
    const fig = await openFigure(page);
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
    await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
    for (const n of ['selected', 'pathLength', 'traceProgress']) expect(Number.isFinite(await num(fig, n)), n).toBe(true);
    // every part of the craft and the transmitter is listed for the keyboard
    await expect(fig.locator('ul[data-parts] li')).toHaveCount(19);
    expect(errors).toEqual([]);
  });

  test('a text step draws a path on the figure and never ticks a task', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await openFigure(page);
    // drive each step directly, with the scroll observer silenced (see runStep in helpers.ts)
    await soloSteps(page);
    await runStep(page, 'step-signal');
    // the signal overlay: transmitter → receiver → flight controller → ESC → motor, 4 hops
    await expect.poll(() => num(fig, 'pathLength')).toBe(4);
    await runStep(page, 'step-power');
    // the power overlay: battery → ESC → motor → propeller, 3 hops
    await expect.poll(() => num(fig, 'pathLength')).toBe(3);
    expect(await tasks(page)).toEqual([]);
  });

  test('selecting the flight controller by keyboard ticks find-fc', async ({ page }) => {
    await page.goto(LESSON);
    await freezeSteps(page);
    const fig = await openFigure(page);
    const list = fig.locator('ul[data-parts]');
    await fig.locator('canvas').focus();
    await expect(list).toHaveAttribute('data-focus', /.+/);
    const order = await list.locator('li').evaluateAll((els) => els.map((e) => e.getAttribute('data-part') ?? ''));
    const from = order.indexOf((await list.getAttribute('data-focus')) ?? '');
    const to = order.indexOf('fc');
    for (let i = 0; i < Math.abs(to - from); i++) await page.keyboard.press(to > from ? 'Tab' : 'Shift+Tab');
    await expect(list).toHaveAttribute('data-focus', 'fc');
    await page.keyboard.press('Enter');
    await expect(fig.locator('[data-readout="selected"]')).toHaveAttribute('data-id', 'fc');
    await expect.poll(() => tasks(page)).toContain(`${FIG}:find-fc`);
  });

  test('the Predict accepts a choice and opens its flap', async ({ page }) => {
    await page.goto(LESSON);
    const pred = page.locator('[data-predict-id="pred-1-2"]');
    await pred.scrollIntoViewIfNeeded();
    await hydrated(pred);
    await pred.locator('label.q-choice').nth(1).click();
    await pred.getByRole('button', { name: 'זה החיזוי שלי' }).click();
    await expect(pred).toHaveClass(/is-open/);
    await expect.poll(async () => (await progress(page))?.predictions?.['pred-1-2']?.choice).toBe('1');
  });

  test('the Check renders its five bank questions, and the six worked examples are there', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of ['Q-1.2-who-decides', 'Q-1.2-fc-power', 'Q-1.2-signal-order', 'Q-1.2-prop-mm', 'Q-1.2-4s-voltage']) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    await expect(page.locator('[id^="ex-1-2-"]')).toHaveCount(6);
  });
});
