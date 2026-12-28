// Focused real-server contract test. Agent patches below model the documented draw
// lifecycle; this does not invoke an LLM or test a model's instruction-following.
// PLAYWRIGHT_PKG=/path/to/@playwright/test/index.mjs bun supporting/grill-with-ui/tests/subagent-toggle.e2e.ts
// Optional GRILL_EVIDENCE_DIR saves screenshots and the actual persisted sends.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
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
const scratch = mkdtempSync(join(tmpdir(), 'grill-toggle-'));
const env = { ...process.env, GRILL_HOME: join(scratch, 'home') };
const evidence = process.env.GRILL_EVIDENCE_DIR;
if (evidence) mkdirSync(evidence, { recursive: true });
const cli = (args: string[], input?: string) =>
  execFileSync(process.execPath, [server, ...args], {
    env,
    cwd: scratch,
    encoding: 'utf8',
    input,
  });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
let child;
let port;
async function stop() {
  if (child && child.exitCode === null)
    await new Promise<any>((resolve) => {
      child.once('exit', resolve);
      child.kill();
    });
}
try {
  // Reuse the same browser and origin for two grills: the unchecked preference
  // from the first must not leak into the second.
  for (const subagent of [false, true]) {
    const { session } = JSON.parse(
      cli([
        'new',
        '--rules',
        'standalone',
        '--topic',
        `Draw preference: ${subagent ? 'background' : 'inline'}`,
      ]),
    );
    const patch = (value) =>
      cli(['patch', '--session', session], JSON.stringify(value));
    patch({
      agent: { status: 'waiting', handled: 0 },
      questions: [
        {
          id: 'q1',
          round: 1,
          title: 'Choose the drawing mode',
          body: 'Test the visualization preference.',
          rec: {
            text: 'Use the default',
            why: 'Keep interview context small.',
          },
          status: 'open',
        },
      ],
    });
    child = spawn(
      process.execPath,
      [
        server,
        'serve',
        '--session',
        session,
        ...(port ? ['--port', String(port)] : []),
      ],
      { env, stdio: ['ignore', 'pipe', 'inherit'] },
    );
    const ready = await new Promise<{ url: string }>((resolve, reject) => {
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
        const line = output
          .split('\n')
          .find((s) => s.includes('"type":"ready"'));
        if (line) {
          clearTimeout(timeout);
          resolve(JSON.parse(line));
        }
      });
    });
    port = new URL(ready.url).port;
    const bar = (act) => `#bar [data-act="${act}"]:visible`;
    const openSettings = async () => {
      await page.locator('#q1').waitFor();
      await page.locator(bar('settings')).click();
    };
    const setSubagent = async (on) => {
      await page.locator(bar('settings')).click();
      await page.locator('#use-subagent').setChecked(on);
      await page.keyboard.press('Escape');
    };
    await page.goto(ready.url);
    await openSettings();
    assert.equal(
      await page.locator('#use-subagent').isChecked(),
      true,
      'each grill defaults to subagents, including on a reused origin',
    );
    await page.locator('#use-subagent').setChecked(subagent);
    await page.reload();
    await openSettings();
    assert.equal(
      await page.locator('#use-subagent').isChecked(),
      subagent,
      'preference survives reload',
    );
    await page.keyboard.press('Escape');
    const sends = () =>
      readFileSync(join(session, 'events.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
    const send = async (selector, actions) => {
      const response = page.waitForResponse(
        (r) => r.url().endsWith('/send') && r.request().method() === 'POST',
      );
      await page.locator(selector).click();
      assert.equal((await response).status(), 200);
      const event = sends().at(-1);
      assert.deepEqual(event.actions, actions);
      return event.seq;
    };
    let version = 0;
    const draw = async (seq) => {
      // Inline draws keep the Send unacknowledged until the file is ready.
      patch({
        agent: {
          status: subagent ? 'waiting' : 'working',
          ...(subagent ? { handled: seq } : {}),
        },
        visual: {
          kind: 'prototype',
          version,
          thread: [],
          stale: false,
          drawing: { seq },
        },
      });
      await page.waitForFunction(
        () =>
          document.querySelector('#bar').textContent.includes('Drawing') ||
          document
            .querySelector('#visual-strip')
            .textContent.includes('Drawing version'),
      );
      if (!subagent) {
        await page.waitForFunction(() =>
          document.querySelector('#bar').textContent.includes('Agent working'),
        );
        assert.equal(await page.locator(bar('send')).isDisabled(), true);
        const state = JSON.parse(
          readFileSync(join(session, 'state.json'), 'utf8'),
        );
        assert.equal(
          state.agent.handled,
          seq - 1,
          'inline send is not acknowledged before drawing completes',
        );
        if (evidence && version === 0)
          await page.screenshot({
            path: join(evidence, 'inline-drawing.png'),
            fullPage: true,
          });
      }
      version++;
      writeFileSync(
        join(session, 'visual.html'),
        `<!doctype html><title>Draw lifecycle fixture</title><h1>Visual version ${version}</h1><p>Fixture for ${subagent ? 'background' : 'inline'} draw delivery.</p>`,
      );
      patch({
        visual: {
          version,
          drawing: null,
          note: `Version ${version} delivered`,
        },
        agent: { handled: seq, status: 'waiting' },
      });
      await page.waitForFunction(
        (v) =>
          document.querySelector('#visual-frame')?.getAttribute('src') ===
            `/visual?v=${v}` && document.querySelector('#bar .g-dot-waiting'),
        version,
      );
      assert.equal(
        await page.frameLocator('#visual-frame').locator('h1').textContent(),
        `Visual version ${version}`,
      );
    };
    await draw(await send(bar('visual'), [{ type: 'visualize', subagent }]));
    await page.locator(bar('visual')).click();
    await draw(
      await send('#visual-strip [data-act="draw"]', [
        { type: 'visualize', subagent },
      ]),
    );
    // Read the flag at Send time, not when individual feedback messages are staged.
    await setSubagent(!subagent);
    for (const text of ['Use a narrower list', 'Keep the title visible']) {
      await page.locator('#__visual-thread').fill(text);
      await page.locator('#visual-talk [data-act="add"]').click();
    }
    await setSubagent(subagent);
    await draw(
      await send(
        bar('send'),
        ['Use a narrower list', 'Keep the title visible'].map((text) => ({
          type: 'visual-feedback',
          text,
          subagent,
        })),
      ),
    );
    await page.locator(bar('finish')).click();
    const seq = await send(bar('finish-yes'), [{ type: 'finish', subagent }]);
    await draw(seq);
    patch({
      finished: { doc: 'docs/design.md', visual: 'docs/design-visual.html' },
    });
    await page
      .locator('#banner')
      .getByText('This grill is finished.')
      .waitFor();
    assert.equal(await page.locator('#use-subagent').count(), 0);
    if (evidence)
      writeFileSync(
        join(evidence, `toggle-${subagent}-events.jsonl`),
        readFileSync(join(session, 'events.jsonl')),
      );
    await page.goto('about:blank');
    await stop();
  }
  assert.deepEqual(errors, []);
  console.log(
    'subagent toggle e2e: passed (both flags on every draw action, multiple feedback notes, Send-time choice, reload, per-grill isolation, inline drawing/acknowledgement, finished control)',
  );
} finally {
  await browser.close();
  await stop();
  rmSync(scratch, { recursive: true, force: true });
}
