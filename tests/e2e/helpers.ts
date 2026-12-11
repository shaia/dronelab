import { expect, type Locator, type Page } from '@playwright/test';

export const progress = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('dronelab:v1') ?? 'null'));

/** Count of inked pixels (sampled) on a canvas: zero means the figure drew nothing. */
export const inked = (c: Locator) =>
  c.evaluate((el: HTMLCanvasElement) => {
    const d = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
    let n = 0;
    for (let k = 3; k < d.length; k += 4 * 7) if (d[k] > 0) n++;
    return n;
  });

/**
 * Wait until the island around `el` has hydrated (Astro then drops its `ssr` attribute). Text typed
 * or a choice clicked before that lands in the static HTML and never reaches the component.
 */
export const hydrated = (el: Locator) => expect(el.locator('xpath=ancestor-or-self::astro-island[1]')).not.toHaveAttribute('ssr');

/**
 * Stop text steps from driving the figures. Scrolling a figure into view can bring a step paragraph
 * to mid-screen, and the step then resets the figure mid-test (by design: it is scrollytelling).
 * The step is dropped at dispatch (`steps.ts` calls `window.dispatchEvent` each time). A capturing
 * listener cannot do it: the event targets window itself, and Chromium runs at-target listeners in
 * registration order, so a figure that hydrated before the freeze still heard every step.
 */
export const freezeSteps = (page: Page) =>
  page.evaluate(() => {
    const dispatch = window.dispatchEvent.bind(window);
    window.dispatchEvent = (e: Event) => (e.type === 'dronelab:step' ? true : dispatch(e));
  });

/**
 * Drive a text step by its element id, as the scroll observer would, while the observer itself is silenced: a test
 * that scrolls a step to mid-screen and clicks it races the observer, which may announce a neighbouring step just
 * after and reset the figure. Call `soloSteps(page)` once after hydration, then `runStep(page, id)` per step.
 */
export const soloSteps = (page: Page) =>
  page.evaluate(() => {
    const dispatch = window.dispatchEvent.bind(window);
    window.dispatchEvent = (e: Event) => (e.type === 'dronelab:step' && !(e as CustomEvent<{ byTest?: boolean }>).detail?.byTest ? true : dispatch(e));
  });

export const runStep = (page: Page, id: string) =>
  page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el || !el.dataset.fig || !el.dataset.state) throw new Error(`no step with id ${id}`);
    const detail = { fig: el.dataset.fig, id, state: JSON.parse(el.dataset.state), byTest: true };
    window.dispatchEvent(new CustomEvent('dronelab:step', { detail }));
  }, id);
