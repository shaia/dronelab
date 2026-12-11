import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

/** QuadAnatomy on the test-only page /dev/fig-quadanatomy/ (ids fig-dev-qa-<key>). */

const KEYS = ['assembled', 'exploded', 'tracing'];
const READOUTS = ['selected', 'pathLength', 'traceProgress'];

const open = async (page: Page, id: string, steps = false) => {
  await page.goto(steps ? '/dev/fig-quadanatomy/?steps' : '/dev/fig-quadanatomy/');
  if (!steps) await freezeSteps(page);
  const fig = page.locator(`#fig-dev-qa-${id}`);
  await fig.scrollIntoViewIfNeeded();
  await hydrated(fig.locator('canvas'));
  if (steps) await page.waitForTimeout(400);
  return fig;
};

const num = async (fig: Locator, name: string) => Number(await fig.locator(`[data-readout="${name}"] [data-num]`).first().getAttribute('data-num'));
const tasks = async (page: Page) => Object.keys((await progress(page))?.tasks ?? {});
const parts = (fig: Locator) => fig.locator('ul[data-parts]');
const centre = async (fig: Locator, id: string) => {
  const li = parts(fig).locator(`li[data-part="${id}"]`);
  return { x: Number(await li.getAttribute('data-cx')), y: Number(await li.getAttribute('data-cy')) };
};

/** Move the keyboard focus ring to a part: focus the canvas, then Tab / Shift+Tab along the list order. */
const focusPart = async (page: Page, fig: Locator, id: string) => {
  const list = parts(fig);
  // the figure attaches its focus listener in an effect after hydration: retry the focus until it is heard
  await expect(async () => {
    await fig.locator('canvas').blur();
    await fig.locator('canvas').focus();
    await expect(list).toHaveAttribute('data-focus', /.+/, { timeout: 500 });
  }).toPass({ timeout: 8_000 });
  const order = await list.locator('li').evaluateAll((els) => els.map((e) => e.getAttribute('data-part') ?? ''));
  const from = order.indexOf((await list.getAttribute('data-focus')) ?? '');
  const to = order.indexOf(id);
  expect(to, `${id} is listed`).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < Math.abs(to - from); i++) await page.keyboard.press(to > from ? 'Tab' : 'Shift+Tab');
  await expect(list).toHaveAttribute('data-focus', id);
};

const select = async (page: Page, fig: Locator, id: string) => {
  await focusPart(page, fig, id);
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-readout="selected"]')).toHaveAttribute('data-id', id);
};

test.describe('QuadAnatomy', () => {
  test('every figure draws with no console errors, every read-out is present, the stage is LTR', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/dev/fig-quadanatomy/');
    const expectedPath: Record<string, number> = { assembled: 3, exploded: 4, tracing: 0 };
    for (const k of KEYS) {
      const fig = page.locator(`#fig-dev-qa-${k}`);
      await fig.scrollIntoViewIfNeeded();
      await hydrated(fig.locator('canvas'));
      await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(50);
      for (const n of READOUTS) expect(Number.isFinite(await num(fig, n)), `${k}:${n}`).toBe(true);
      expect(await num(fig, 'selected')).toBe(0);
      expect(await num(fig, 'pathLength'), k).toBe(expectedPath[k]);
      await expect(fig.locator('.sim-stage')).toHaveCSS('direction', 'ltr');
      await expect(parts(fig).locator('li')).toHaveCount(19);
    }
    expect(errors).toEqual([]);
  });

  test('selecting by keyboard shows the part’s Hebrew name and job, and finding the flight controller ticks find-fc', async ({ page }) => {
    const fig = await open(page, 'assembled');
    await select(page, fig, 'fc');
    await expect(fig.locator('[data-readout="selected"]')).toContainText('בקר טיסה');
    await expect(fig.locator('[data-readout="job"]')).toContainText('המוח');
    await expect.poll(() => tasks(page)).toContain('fig-dev-qa-assembled:find-fc');
    await select(page, fig, 'escFL');
    await expect(fig.locator('[data-readout="selected"]')).toContainText('בקר מהירות אלקטרוני (ESC), קדמי שמאלי');
    await select(page, fig, 'tx');
    await expect(fig.locator('[data-readout="selected"]')).toContainText('משדר');
  });

  test('a click on a part’s listed centre selects it, and the transmitter sits off the craft', async ({ page }) => {
    const fig = await open(page, 'assembled');
    const canvas = fig.locator('canvas');
    for (const id of ['motorFR', 'battery', 'tx']) {
      await canvas.click({ position: await centre(fig, id) });
      await expect(fig.locator('[data-readout="selected"]')).toHaveAttribute('data-id', id);
    }
    // beside the craft on a wide canvas, below it on a narrow one
    const tx = await centre(fig, 'tx');
    const fr = await centre(fig, 'motorFR');
    const rx = await centre(fig, 'rx');
    expect(tx.x > fr.x || tx.y > rx.y).toBe(true);
  });

  test('the explode slider moves the motors apart', async ({ page }) => {
    const fig = await open(page, 'assembled');
    const before = await centre(fig, 'motorFR');
    const txBefore = await centre(fig, 'tx');
    await fig.locator('input[type=range]').fill('1');
    await expect.poll(async () => (await centre(fig, 'motorFR')).x).toBeGreaterThan(before.x + 5);
    expect(await centre(fig, 'tx')).toEqual(txBefore);
  });

  test('a correct power trace ticks trace-power; a wrong click gives a hint and does not tick', async ({ page }) => {
    const fig = await open(page, 'tracing');
    await select(page, fig, 'battery');
    expect(await num(fig, 'traceProgress')).toBe(1);
    // skipping the ESC is wrong
    await select(page, fig, 'motorFL');
    await expect(fig.locator('[data-readout="hint"]')).toContainText('בקר מהירות אלקטרוני');
    expect(await num(fig, 'traceProgress')).toBe(1);
    expect(await tasks(page)).not.toContain('fig-dev-qa-tracing:trace-power');
    await select(page, fig, 'escFL');
    expect(await num(fig, 'traceProgress')).toBe(2);
    await expect(fig.locator('[data-readout="hint"]')).toHaveText('');
    expect(await tasks(page)).not.toContain('fig-dev-qa-tracing:trace-power');
    await select(page, fig, 'motorFL');
    expect(await num(fig, 'traceProgress')).toBe(3);
    await expect.poll(() => tasks(page)).toContain('fig-dev-qa-tracing:trace-power');
  });

  test('the battery leads to the flight controller, but that is a dead end for the motor trace', async ({ page }) => {
    const fig = await open(page, 'tracing');
    await select(page, fig, 'battery');
    await select(page, fig, 'fc');
    await expect(fig.locator('[data-readout="hint"]')).toContainText('לא מוביל למנוע');
    expect(await num(fig, 'traceProgress')).toBe(1);
    // selecting the flight controller may tick find-fc (it is the flight controller); the trace must not complete
    expect(await tasks(page)).not.toContain('fig-dev-qa-tracing:trace-power');
  });

  test('a correct signal trace through the chip ticks trace-signal', async ({ page }) => {
    const fig = await open(page, 'tracing');
    await fig.getByRole('button', { name: 'מעקב אחרי האות' }).click();
    for (const id of ['tx', 'rx', 'fc', 'escFR', 'motorFR']) await select(page, fig, id);
    expect(await num(fig, 'traceProgress')).toBe(5);
    await expect.poll(() => tasks(page)).toContain('fig-dev-qa-tracing:trace-signal');
    expect(await tasks(page)).not.toContain('fig-dev-qa-tracing:trace-power');
  });

  test('a text step sets the figure but never ticks a task', async ({ page }) => {
    const fig = await open(page, 'assembled', true);
    await page.locator('.step[data-fig="fig-dev-qa-assembled"]').first().click();
    await expect.poll(() => num(fig, 'pathLength')).toBe(4);
    expect(await tasks(page)).toEqual([]);
    const tr = page.locator('#fig-dev-qa-tracing');
    await tr.scrollIntoViewIfNeeded();
    await hydrated(tr.locator('canvas'));
    await page.locator('.step[data-fig="fig-dev-qa-tracing"]').first().click();
    await expect(tr.locator('[data-readout="traceProgress"]')).toContainText('0 מתוך 5');
    expect(await tasks(page)).toEqual([]);
  });

  test('no sideways scroll at 390 px; the transmitter is drawn below the craft', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const fig = await open(page, 'tracing');
    await expect.poll(async () => (await centre(fig, 'tx')).y).toBeGreaterThan((await centre(fig, 'rx')).y);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
