// Browser check of the visual kit in the sandbox the grill serves it in. Needs Playwright:
//   PLAYWRIGHT_PKG=/path/to/@playwright/test/index.mjs bun supporting/grill-with-ui/tests/visual-kit.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(
  process.env.PLAYWRIGHT_PKG || '@playwright/test'
);
const server = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../skills/grill-with-ui',
  'server.ts',
);
const cwd = mkdtempSync(join(tmpdir(), 'grill-kit-e2e-'));
const env = { ...process.env, GRILL_HOME: join(cwd, 'home') };
const { session } = JSON.parse(
  execFileSync(
    process.execPath,
    [server, 'new', '--rules', 'standalone', '--topic', 'Kit'],
    {
      cwd,
      env,
      encoding: 'utf8',
    },
  ),
);
const evidence = process.env.GRILL_EVIDENCE_DIR;
if (evidence) mkdirSync(evidence, { recursive: true });
const visual = (body) =>
  writeFileSync(
    join(session, 'visual.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Kit</title><!-- grill-kit --></head><body>' +
      body +
      '</body></html>',
  );

const PROTOTYPE = `<div class="app">
  <nav class="side" aria-label="Main"><h3>Clinic</h3><button data-show="list">Claims</button><button data-show="rules">Rules</button></nav>
  <div>
    <section data-view id="list"><header class="top"><h1>Claims</h1><span class="badge warning">3 waiting</span><button class="primary push" data-dialog="new">New claim</button></header>
      <div class="main"><div class="grid"><div class="card"><small>Open</small><h2>12</h2></div><div class="card" data-assumed="Q4"><small>Average age</small><h2>9 days</h2></div></div>
      <table><thead><tr><th>Claim</th><th>Status</th><th></th></tr></thead><tbody><tr><td>A-104</td><td><span class="badge success">Paid</span></td><td><button data-toast="A-104 opened">Open</button></td></tr></tbody></table>
      <button data-toggle="more">Details</button><p id="more" hidden>More about these claims.</p></div></section>
    <section data-view id="rules"><div class="main"><h1>Rules</h1></div></section>
  </div></div>
  <dialog id="new"><div class="col"><h2>New claim</h2><label>Patient <input value="Sample"></label><label><input type="checkbox" checked> Urgent</label><div class="row"><button class="primary push" data-close data-toast="Claim saved">Save</button></div></div></dialog>`;
const DIAGRAMS = `<div class="main"><h1>Send path</h1><script type="application/json" data-diagram="flow">
{ "title": "Send path", "nodes": [{"id":"page","label":"Grill page"},{"id":"srv","label":"server.mjs","note":"loopback only"},{"id":"ev","label":"events.jsonl"},{"id":"st","label":"state.json"},{"id":"agent","label":"Agent","note":"woken by the Monitor"},{"id":"doc","label":"Design doc","assumed":"Q3"}],
  "edges": [["page","srv","POST /send"],["srv","ev","append"],["ev","agent","one line per Send"],["agent","st","patch"],["st","page","poll"],["agent","doc","finish"],["srv","agent","stdout"]] }
</script><script type="application/json" data-diagram="sequence">
{ "title": "One send", "actors": ["Page","Server","Agent"], "steps": [["Page","Server","POST /send"],["Server","Server","append to events.jsonl"],["Server","Agent","send line"],["Agent","Server","patch --ack"],{"from":"Server","to":"Page","label":"new state","assumed":"Q2"}] }
</script><script type="application/json" data-diagram="flow">{ "nodes": [{"id":"a"}], "edges": [["a","ghost"]] }</script></div>`;

const child = spawn(process.execPath, [server, 'serve', '--session', session], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const { url } = JSON.parse(
    await new Promise<any>((res) =>
      child.stdout.once('data', (d) => res(String(d).split('\n')[0])),
    ),
  );
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => {
    if (evidence)
      await page.screenshot({ path: join(evidence, name), fullPage: true });
  };

  visual(PROTOTYPE);
  await page.goto(`${url}visual`);
  assert.equal(
    await page.locator('#rules').isHidden(),
    true,
    'only the first view shows',
  );
  assert.equal(
    await page.locator('[data-show="list"]').getAttribute('aria-current'),
    'true',
  );
  assert.match(
    await page
      .locator('[data-assumed]')
      .evaluate((e) => getComputedStyle(e, '::after').content),
    /Q4/,
  );
  await shot('kit-prototype.png');
  await page.locator('[data-toggle="more"]').click();
  assert.equal(await page.locator('#more').isVisible(), true);
  assert.equal(
    await page.locator('[data-toggle="more"]').getAttribute('aria-expanded'),
    'true',
  );
  await page.locator('[data-dialog="new"]').click();
  assert.equal(await page.locator('dialog').isVisible(), true);
  await shot('kit-dialog.png');
  await page.locator('[data-close]').click();
  assert.equal(await page.locator('dialog').isVisible(), false);
  assert.equal(await page.locator('#kit-toast').textContent(), 'Claim saved');
  await page.locator('[data-show="rules"]').click();
  assert.deepEqual(
    [
      await page.locator('#list').isHidden(),
      await page.locator('#rules').isVisible(),
    ],
    [true, true],
  );

  visual(DIAGRAMS);
  await page.goto(`${url}visual`);
  assert.equal(await page.locator('figure.diagram svg').count(), 2);
  assert.match(
    await page.locator('[role=alert]').textContent(),
    /"ghost"/,
    'a broken spec says so on the page',
  );
  await shot('kit-diagrams.png');
  // A flow goes down when it does not fit, and the page scrolls down to it. It follows a new width.
  const flowSize = () =>
    page
      .locator('figure.diagram')
      .first()
      .evaluate((figure) => {
        const { width, height } = figure
          .querySelector('svg')
          .getBoundingClientRect();
        const root = document.documentElement;
        return {
          isDown: height > width,
          isInside: figure.scrollWidth <= figure.clientWidth,
          scrolls: root.scrollHeight > innerHeight,
        };
      });
  const isDown = (wanted) =>
    page.waitForFunction((down) => {
      const svg = document.querySelector('figure.diagram svg');
      const { width, height } = svg.getBoundingClientRect();
      return height > width === down;
    }, wanted);
  await page.setViewportSize({ width: 700, height: 500 });
  await isDown(true);
  assert.deepEqual(await flowSize(), {
    isDown: true,
    isInside: true,
    scrolls: true,
  });
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => scrollY > 0);
  await shot('kit-diagrams-narrow.png');
  await page.setViewportSize({ width: 1900, height: 800 });
  await isDown(false);
  assert.equal((await flowSize()).isInside, true);
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot('kit-diagrams-dark.png');
  assert.deepEqual(errors, []);
  console.log(
    'visual kit e2e: passed (views, toggle, dialog, toast, assumed marks, flow, flow in a narrow window, sequence, error message, sandboxed)',
  );
} finally {
  await browser?.close();
  child.kill();
}
