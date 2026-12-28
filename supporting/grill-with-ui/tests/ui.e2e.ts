// Browser check of the design system: layout, contrast, targets, names, keyboard. Needs Playwright:
//   PLAYWRIGHT_PKG=/path/to/@playwright/test/index.mjs bun supporting/grill-with-ui/tests/ui.e2e.ts
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeGallery } from '../ui-gallery.ts';

const { chromium } = await import(
  process.env.PLAYWRIGHT_PKG || '@playwright/test'
);
const folder = writeGallery(mkdtempSync(join(tmpdir(), 'grill-ui-e2e-')));
const address = (name) => pathToFileURL(join(folder, `${name}.html`)).href;
const evidence = process.env.GRILL_EVIDENCE_DIR;
if (evidence) mkdirSync(evidence, { recursive: true });

// Runs in the page. Returns each fault as a sentence.
function inspect() {
  const faults = [];
  const say = (el, text) =>
    faults.push(
      text +
        ': <' +
        el.tagName.toLowerCase() +
        ' ' +
        el.className +
        '> ' +
        (el.textContent || '').trim().slice(0, 50),
    );
  const canvas = document
    .createElement('canvas')
    .getContext('2d', { willReadFrequently: true });
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const lum = ([r, g, b]: number[]) =>
    [r, g, b]
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ground = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] === 1) return c;
    }
    return [255, 255, 255, 1];
  };
  const shown = (el) =>
    el.checkVisibility() &&
    !el.closest('.g-sr') &&
    el.getBoundingClientRect().width > 1;
  let lowest = 99;
  if (document.documentElement.scrollWidth > innerWidth)
    faults.push(
      `the page scrolls sideways: ${document.documentElement.scrollWidth} > ${innerWidth}`,
    );
  for (const el of document.body.querySelectorAll('*')) {
    if (!shown(el) || el.tagName === 'STYLE') continue;
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (box.right > innerWidth + 1) say(el, 'outside the screen');
    if (
      [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    ) {
      const [x, y] = [lum(rgba(s.color)), lum(ground(el))].sort(
        (a, b) => b - a,
      );
      const r = (x + 0.05) / (y + 0.05);
      lowest = Math.min(lowest, r);
      if (r < 4.5) say(el, `contrast ${r.toFixed(2)}`);
      if (Number.parseFloat(s.fontSize) < 15) say(el, 'text below 15 px');
    }
    if (el.matches('button, a, input, textarea')) {
      const target = el.matches('.g-choices input')
        ? el.nextElementSibling.getBoundingClientRect()
        : box;
      if (target.height < 24 || target.width < 24)
        say(
          el,
          `target ${Math.round(target.width)}x${Math.round(target.height)}`,
        );
      if (
        !(
          el.getAttribute('aria-label') ||
          el.textContent.trim() ||
          (el as HTMLInputElement).labels?.length
        )
      )
        say(el, 'no name');
    }
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  for (const id of ids.filter((v, i) => ids.indexOf(v) !== i))
    faults.push(`id used twice: ${id}`);
  for (const el of document.querySelectorAll(
    '[aria-labelledby], [aria-describedby]',
  ))
    for (const a of ['aria-labelledby', 'aria-describedby'])
      if (el.hasAttribute(a) && !document.getElementById(el.getAttribute(a)))
        say(el, `${a} points at nothing`);
  return { faults, lowest };
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
try {
  let lowest = 99;
  let views = 0;
  for (const colorScheme of ['light', 'dark'])
    for (const width of [1440, 1024, 768, 390, 320])
      for (const name of ['main', 'states']) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          colorScheme,
        });
        await page.goto(address(name));
        await page.evaluate(() => document.fonts.ready);
        const loaded = await page.evaluate(() =>
          [...document.fonts]
            .filter((f) => f.status === 'loaded')
            .map((f) => f.family.replaceAll('"', '')),
        );
        assert.ok(
          loaded.includes('Inter') && loaded.includes('IBM Plex Mono'),
          'the bundled fonts load',
        );
        const result = await page.evaluate(inspect);
        assert.deepEqual(
          result.faults,
          [],
          `${name}, ${width} px, ${colorScheme}`,
        );
        lowest = Math.min(lowest, result.lowest);
        views++;
        if (evidence)
          await page.addStyleTag({
            content: 'body > div { position: static !important; }',
          }); // a sticky bar lands in the middle of a full-page picture
        if (evidence)
          await page.screenshot({
            path: join(
              evidence,
              `${['ui', name, width, colorScheme].join('-')}.png`,
            ),
            fullPage: true,
          });
        await page.close();
      }

  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page.goto(address('main'));
  // Keyboard: arrows move in the radio group, and the focused control has a visible outline.
  await page.locator('#q4-B').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#q4-C').isChecked(), true);
  assert.equal(await page.locator('#q4-B').isChecked(), false);
  assert.equal(
    await page
      .locator('#q4-C')
      .evaluate((e) => getComputedStyle(e).outlineStyle),
    'solid',
  );
  await page.locator('label[for="q4-A"]').click();
  assert.equal(await page.locator('#q4-A').isChecked(), true);
  assert.equal(
    await page
      .getByRole('radiogroup', { name: /Two people edit the same report/ })
      .count(),
    1,
  );
  assert.equal(
    await page.getByRole('button', { name: 'Clear option B of Q4' }).count(),
    1,
  );
  // The Stage text button and its warning appear only while there is text.
  const stage = page.getByRole('button', { name: 'Stage text for Q4' });
  assert.equal(await stage.isVisible(), false);
  await page.locator('#q4-own').fill('Another rule');
  assert.equal(await stage.isVisible(), true);
  // The bar and the map change with the width.
  const seen = async (width) => {
    await page.setViewportSize({ width, height: 900 });
    return [
      await page.locator('.g-map').isVisible(),
      await page.locator('.g-bar-tools').isVisible(),
      await page.locator('.g-bar-more').isVisible(),
    ];
  };
  assert.deepEqual(await seen(1440), [true, true, false]);
  assert.deepEqual(await seen(1024), [false, false, true]);
  assert.deepEqual(await seen(390), [false, false, true]);
  // Larger text (WCAG 1.4.4) at a small width, reduced motion, and the theme setting against the system theme.
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  await page.setViewportSize({ width: 768, height: 900 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    'text at 200% does not scroll sideways',
  );
  await page.goto(address('states'));
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  assert.equal(
    await page
      .locator('.g-spin')
      .first()
      .evaluate((e) => getComputedStyle(e).animationName),
    'g-fade',
  );
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    'rgb(11, 21, 27)',
  );
  console.log(
    'design system e2e: passed (' +
      views +
      ' views, lowest text contrast ' +
      lowest.toFixed(2) +
      ', keyboard, names, targets, larger text, reduced motion, themes)',
  );
} finally {
  await browser.close();
}
