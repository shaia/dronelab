import { expect, test } from '@playwright/test';
import { TRACK_LABEL, chapters } from '../../src/course';

test.describe('the home page', () => {
  test('lists every chapter and lesson of the course map, in Hebrew RTL', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toHaveText('בונים רחפנים');
    await expect(page.locator('.chapters > li.chapter')).toHaveCount(chapters.length);
    await expect(page.locator('[data-lesson-id]')).toHaveCount(chapters.flatMap((c) => c.lessons).length);
  });

  test('the contents are split into the core path and the advanced track, each chapter in its own', async ({ page }) => {
    await page.goto('/');
    for (const track of ['core', 'advanced'] as const) {
      const section = page.locator(`.track[data-track="${track}"]`);
      await expect(section.locator('.track-h')).toHaveText(TRACK_LABEL[track]);
      await expect(section.locator('.chapters > li.chapter')).toHaveCount(chapters.filter((c) => c.track === track).length);
    }
    await expect(page.locator('.build-chip')).toHaveCount(chapters.filter((c) => c.build).length);
  });

  test('the cover: a quad in X layout, diagonal rotors spinning the same way', async ({ page }) => {
    await page.goto('/');
    const svg = page.locator('svg.cover-art');
    await expect(svg).toBeVisible();
    await expect(svg).toHaveAttribute('data-rotors', '4');
    await expect(svg).toHaveAttribute('data-cw', '2');
    await expect(svg).toHaveAttribute('data-ccw', '2');
    // rotors that spin the same way sit on the same diagonal: their centres are point-symmetric about the body
    const pairs = await svg.evaluate((el) => {
      const centre = (g: Element) => {
        const c = g.querySelector<SVGCircleElement>('circle.disk')!;
        return [c.cx.baseVal.value, c.cy.baseVal.value] as const;
      };
      const mid = (gs: Element[]) => {
        const [a, b] = gs.map(centre);
        return [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2];
      };
      return { cw: mid([...el.querySelectorAll('g.rotor.cw')]), ccw: mid([...el.querySelectorAll('g.rotor.ccw')]) };
    });
    expect(pairs.cw[0]).toBeCloseTo(pairs.ccw[0]!, 1);
    expect(pairs.cw[1]).toBeCloseTo(pairs.ccw[1]!, 1);
  });

  test('no sideways scroll', async ({ page }) => {
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});
