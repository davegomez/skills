// Regression: answering a new round acknowledges the send without redrawing an existing visual.
// PLAYWRIGHT_PKG=/path/to/@playwright/test/index.mjs bun supporting/grill-with-ui/tests/manual-visual.e2e.ts
// Optional GRILL_EVIDENCE_DIR saves sandbox screenshots and the actual persisted sends.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(
  process.env.PLAYWRIGHT_PKG || '@playwright/test'
);
const evidence = process.env.GRILL_EVIDENCE_DIR;
if (evidence) mkdirSync(evidence, { recursive: true });
const server = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../skills/grill-with-ui',
  'server.ts',
);
const env = {
  ...process.env,
  GRILL_HOME: mkdtempSync(join(tmpdir(), 'grill-manual-visual-')),
};
const { session } = JSON.parse(
  execFileSync(
    process.execPath,
    [server, 'new', '--rules', 'standalone', '--topic', 'Manual visuals'],
    {
      env,
      encoding: 'utf8',
    },
  ),
);
const stateFile = join(session, 'state.json');
const state = JSON.parse(readFileSync(stateFile, 'utf8'));
const question = (id, round) => ({
  id,
  round,
  deps: [],
  title: `Question ${round}`,
  body: 'Choose a direction.',
  options: [
    { k: 'A', text: 'First' },
    { k: 'B', text: 'Second' },
  ],
  rec: { option: 'A', why: 'A fits.' },
  status: 'open',
  thread: [],
});
state.questions = [question('q1', 1)];
state.agent = {
  status: 'waiting',
  since: new Date().toISOString(),
  handled: 0,
};
state.visual = {
  kind: 'prototype',
  version: 1,
  at: new Date().toISOString(),
  note: 'Initial visual',
  thread: [],
};
const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 2));
save();
writeFileSync(
  join(session, 'visual.html'),
  "<!doctype html><title>Visual fixture</title><p id='content'>Version one</p>",
);
const child = spawn(process.execPath, [server, 'serve', '--session', session], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const url = await new Promise<string>((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(
      () => reject(new Error('Server did not become ready')),
      5000,
    );
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const line = output.split('\n').find((s) => s.includes('"type":"ready"'));
      if (line) {
        clearTimeout(timeout);
        resolve(JSON.parse(line).url);
      }
    });
  });
  browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  const bar = (act) =>
    page.locator(`:is(#head, #bar) [data-act="${act}"]:visible`);
  await page.locator('#q1-A').waitFor();
  await page
    .frameLocator('#visual-frame')
    .locator('#content')
    .waitFor({ state: 'attached' });
  await page
    .frameLocator('#visual-frame')
    .locator('#content')
    .evaluate((el) => {
      el.dataset.retained = 'yes';
    });
  await page.locator('#q1-A').click();
  await bar('send').click();
  await page.locator('#q1 [data-state="sent"] .g-icon-sent').waitFor();

  // The agent publishes the answer, next question, acknowledgement, and stale flag together.
  // There is intentionally no new HTML file or visual version.
  state.questions[0].status = 'answered';
  state.questions[0].answer = { kind: 'accept', option: 'A' };
  state.questions.push(question('q2', 2));
  state.agent.handled = 1;
  state.agent.since = new Date().toISOString();
  state.visual.stale = true;
  save();
  await page.waitForFunction(() => !!document.getElementById('q2'));
  assert.equal(
    await page.locator('[data-state="sent"], #bar .g-spin').count(),
    0,
    'the completed send clears without a visual redraw',
  );
  assert.equal(await page.locator('#list a[href="#q1"] .g-answer').count(), 1);
  await page.locator('#q2-A').click();
  assert.equal(
    await bar('send').isEnabled(),
    true,
    'the new round can be answered immediately',
  );
  assert.equal(
    await page
      .frameLocator('#visual-frame')
      .locator('#content')
      .getAttribute('data-retained'),
    'yes',
    'a new round must not reload the visual',
  );
  await bar('visual').click();
  const strip = page.locator('#visual-strip');
  assert.match(
    await strip.textContent(),
    /version 1 is older than your last decisions/,
    'an older visual is visibly marked out of date',
  );
  assert.equal(
    readFileSync(join(session, 'events.jsonl'), 'utf8').trim().split('\n')
      .length,
    1,
    'ordinary updates and viewing the visual do not request regeneration',
  );

  // Staleness and the acknowledged send remain correct across reloads.
  await page.reload();
  await strip.getByText('is older than your last decisions').waitFor();
  assert.equal(
    await page.locator('[data-state="sent"], #bar .g-spin').count(),
    0,
  );
  await strip.locator('[data-act="draw"]').click();
  await strip.getByText('Drawing version 2').waitFor();
  const events = readFileSync(join(session, 'events.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    events[1].actions,
    [{ type: 'visualize', subagent: true }],
    'only the explicit Draw it again click requests a draw',
  );
  assert.equal(events.length, 2);

  writeFileSync(
    join(session, 'visual.html'),
    "<!doctype html><title>Visual fixture</title><p id='content'>Version two</p>",
  );
  state.visual.version = 2;
  state.visual.stale = false;
  state.agent.handled = 2;
  save();
  await page.waitForFunction(
    () =>
      document.querySelector('#visual-frame')?.getAttribute('src') ===
      '/visual?v=2',
  );
  assert.doesNotMatch(
    await strip.textContent(),
    /older/,
    'a successful requested draw clears the stale indication',
  );
  assert.equal(
    await page.frameLocator('#visual-frame').locator('#content').textContent(),
    'Version two',
  );

  // The visual's scripts run, but never with the grill's origin: not in the iframe, and not
  // when the visual is opened directly in a tab (the server sends a sandbox CSP with it).
  writeFileSync(
    join(session, 'visual.html'),
    `<!doctype html><title>Visual sandbox check</title><h1 id='content'>Visual sandbox check</h1><p>Script execution: <span id='ran'></span></p><p>Session read (/state): <span id='read'></span></p><p>Send to agent (/send): <span id='sent'></span></p>
<script>
const put = (id, v) => { document.getElementById(id).textContent = v; };
put("ran", "scripts run");
fetch("/state").then((r) => r.text()).then((t) => (t.includes("Manual visuals") ? "read" : "empty"), () => "blocked").then((v) => put("read", v));
fetch("/send", { method: "POST", body: JSON.stringify({ actions: [{ type: "visualize" }] }) }).then((r) => "status " + r.status, () => "blocked").then((v) => put("sent", v));
</script>`,
  );
  state.visual.version = 3;
  save();
  await page.waitForFunction(
    () =>
      document.querySelector('#visual-frame')?.getAttribute('src') ===
      '/visual?v=3',
  );
  const frame = page.frameLocator('#visual-frame');
  await frame.locator('#sent').filter({ hasText: /./ }).waitFor();
  await frame.locator('#read').filter({ hasText: /./ }).waitFor();
  assert.equal(
    await frame.locator('#ran').textContent(),
    'scripts run',
    "the visual's scripts still run in the iframe",
  );
  assert.equal(
    await frame.locator('#read').textContent(),
    'blocked',
    'the iframed visual cannot read /state',
  );
  assert.notEqual(
    await frame.locator('#sent').textContent(),
    'status 200',
    'the iframed visual cannot send to the agent',
  );
  if (evidence)
    await page.screenshot({
      path: join(evidence, 'sandbox-iframe.png'),
      fullPage: true,
    });
  const tab = await browser.newPage();
  tab.on('pageerror', (error) => errors.push(error.message));
  await tab.goto(`${url}visual?v=3`);
  await tab.locator('#sent').filter({ hasText: /./ }).waitFor();
  await tab.locator('#read').filter({ hasText: /./ }).waitFor();
  assert.equal(
    await tab.locator('#ran').textContent(),
    'scripts run',
    "the visual's scripts run when opened directly",
  );
  assert.equal(
    await tab.locator('#read').textContent(),
    'blocked',
    'the visual opened directly cannot read /state',
  );
  assert.notEqual(
    await tab.locator('#sent').textContent(),
    'status 200',
    'the visual opened directly cannot send to the agent',
  );
  if (evidence) {
    await tab.screenshot({
      path: join(evidence, 'sandbox-direct-tab.png'),
      fullPage: true,
    });
    writeFileSync(
      join(evidence, 'sandbox-events.jsonl'),
      readFileSync(join(session, 'events.jsonl')),
    );
    const results = async (surface) => ({
      scripts: await surface.locator('#ran').textContent(),
      stateRead: await surface.locator('#read').textContent(),
      send: await surface.locator('#sent').textContent(),
    });
    writeFileSync(
      join(evidence, 'sandbox-results.json'),
      JSON.stringify(
        {
          iframe: await results(frame),
          directTab: await results(tab),
          eventsBeforeVisual: events.length,
          eventsAfterVisual: readFileSync(join(session, 'events.jsonl'), 'utf8')
            .trim()
            .split('\n').length,
        },
        null,
        2,
      ),
    );
  }
  await tab.close();
  assert.equal(
    readFileSync(join(session, 'events.jsonl'), 'utf8').trim().split('\n')
      .length,
    2,
    'neither copy of the visual landed a send',
  );

  assert.deepEqual(errors, []);
  console.log(
    'manual visual e2e: passed (acknowledgement, next-round input, preserved iframe, stale status, explicit regeneration, reload, sandboxed visual)',
  );
} finally {
  await browser?.close();
  if (child.exitCode === null)
    await new Promise<any>((resolve) => {
      child.once('exit', resolve);
      child.kill();
    });
}
