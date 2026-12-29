// End-to-end check of the page against a real `serve`. Needs Playwright with Chromium:
//   bun supporting/grill-with-ui/tests/page.e2e.ts
// Set PLAYWRIGHT_PKG to another installation's index.mjs to override the local package.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Locator, Route } from '@playwright/test';
import type {
  Action,
  QuestionData,
  Send,
  State,
} from '../../../skills/grill-with-ui/lib/types.ts';
import type { Theme } from '../../../skills/grill-with-ui/page/ui.ts';

const { chromium }: typeof import('@playwright/test') = await import(
  process.env.PLAYWRIGHT_PKG || '@playwright/test'
);
const here = dirname(fileURLToPath(import.meta.url));
const SERVER = join(here, '../../../skills/grill-with-ui', 'server.ts');
const home = mkdtempSync(join(tmpdir(), 'grill-e2e-home-'));
const env = { ...process.env, GRILL_HOME: home };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const { session } = JSON.parse(
  execFileSync(
    process.execPath,
    [
      SERVER,
      'new',
      '--rules',
      'standalone',
      '--topic',
      'E2E topic',
      '--doc',
      'docs/e2e-design.md',
    ],
    {
      encoding: 'utf8',
      env,
      cwd: mkdtempSync(join(tmpdir(), 'grill-e2e-proj-')),
    },
  ),
);
const stateFile = join(session, 'state.json');
const base: State = JSON.parse(readFileSync(stateFile, 'utf8'));
const now = new Date().toISOString();
const fixture = (): State => ({
  ...base,
  agent: { status: 'waiting', since: now, handled: 0 },
  terms: [
    {
      term: 'Send',
      def: 'One press of Send to Agent.',
      avoid: ['submit', 'reply'],
    },
  ],
  questions: [
    {
      id: 'q1',
      round: 1,
      deps: [],
      title: 'Root question',
      body: 'Answered earlier. Retries go through `retry_queue`; see [the guide](https://example.com/guide), not [the visual](/visual) or [elsewhere](//evil.example).',
      options: [
        { k: 'A', text: 'First' },
        { k: 'B', text: 'Second' },
      ],
      rec: { option: 'A', why: 'Because.' },
      status: 'answered',
      durable: true,
      updated: false,
      answer: { kind: 'option', option: 'B' },
      thread: [
        { who: 'user', text: 'Why not B?', at: now },
        { who: 'agent', text: 'B is fine too.', at: now },
      ],
    },
    {
      id: 'q2',
      round: 2,
      deps: ['q1'],
      title: 'Deferred one',
      body: 'Parked.',
      options: [{ k: 'A', text: 'Yes' }],
      rec: { option: 'A', why: 'Sure.' },
      status: 'deferred',
      durable: false,
      updated: false,
      thread: [],
    },
    {
      id: 'q3',
      round: 3,
      deps: ['q1'],
      title: 'Current open question',
      body: 'Pick one.',
      options: [
        { k: 'A', text: 'Alpha' },
        { k: 'B', text: 'Beta' },
        { k: 'C', text: 'Gamma' },
      ],
      rec: { option: 'B', why: 'Beta balances both.' },
      status: 'open',
      durable: false,
      updated: true,
      thread: [],
    },
    {
      id: 'q4',
      round: 3,
      deps: ['q2'],
      title: 'Free-text question',
      body: 'No options here.',
      options: [],
      rec: { text: 'Something short', why: 'Keeps it simple.' },
      status: 'open',
      durable: false,
      updated: false,
      thread: [],
    },
  ],
});
const writeState = (s: State) =>
  writeFileSync(stateFile, JSON.stringify(s, null, 2));
writeState(fixture());

function startServe() {
  const child = spawn(
    process.execPath,
    [SERVER, 'serve', '--session', session],
    {
      env,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  process.on('exit', () => child.kill()); // also when a check throws outside the main flow
  let buf = '';
  const lines: string[] = [];
  const waiters: (() => void)[] = [];
  child.stdout.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      lines.push(buf.slice(0, i));
      buf = buf.slice(i + 1);
      for (const wake of waiters.splice(0)) wake();
    }
  });
  const nth = (n: number) =>
    new Promise<string>((res) => {
      const c = () => (lines.length >= n ? res(lines[n - 1]) : waiters.push(c));
      c();
    });
  const stop = () =>
    new Promise<number | null>((res) => {
      if (child.exitCode !== null) return res(0);
      child.on('exit', res);
      child.kill();
    });
  return { child, lines, nth, stop };
}
let srv = startServe();
const ready = JSON.parse(await srv.nth(1));
const url = ready.url;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
const results: { name: string; ok: boolean; extra: string }[] = [];
const check = (name: string, ok: boolean, extra = '') => {
  results.push({ name, ok, extra });
  if (!ok) console.log('FAIL', name, extra);
};
const evidence = process.env.GRILL_EVIDENCE_DIR;
if (evidence) mkdirSync(evidence, { recursive: true });
const capture = async (name: string) => {
  if (evidence)
    await page.screenshot({ path: join(evidence, name), fullPage: true });
};

const act = (name: string, q?: string) =>
  page.locator(`#page [data-act="${name}"]${q ? `[data-q="${q}"]` : ''}`);
const bar = (name: string) =>
  page.locator(`:is(#head, #bar) [data-act="${name}"]:visible`);
const talk = page.locator('#talk');
const item = (q: string) => page.locator(`#list a[href="#${q}"]`);
/** Selects a question in the list. The page shows 1 question at a time. */
const go = async (q: string) => {
  await item(q).click();
  await section(q).waitFor();
};
const section = (q: string) => page.locator(`#${q}`);
const status = () => page.locator('#bar .g-bar-status p').first().textContent();
const detail = () =>
  page.locator('#bar .g-bar-status p + p > span:last-child').textContent();
const sendLabel = () => bar('send').textContent();
const waitStatus = (text: string) =>
  page.waitForFunction(
    (t) => document.querySelector('#bar .g-bar-status').textContent.includes(t),
    text,
    {
      timeout: 9000,
    },
  );
const order = () =>
  page
    .locator('#list a')
    .evaluateAll((e: HTMLAnchorElement[]) => e.map((x) => x.hash.slice(1)));
const option = (q: string, k: string) => page.locator(`#${q}-${k}`);
const optionState = (q: string, k: string) =>
  section(q)
    .locator('.g-option', { has: page.locator(`#${q}-${k}`) })
    .getAttribute('data-state');
const events = (): Send[] =>
  readFileSync(join(session, 'events.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const lastActions = async (n: number) => {
  for (let i = 0; i < 100 && !(events().length >= n); i++) await sleep(50);
  return events()[n - 1];
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
// Safari does not focus a button that you click, so a check of the focus uses the keyboard.
const focused = () =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLTextAreaElement;
    return a.id || a.dataset.act || a.tagName;
  });
const at = () => new Date().toISOString();
const has = async (locator: Locator, text: string) =>
  (await locator.textContent()).includes(text);
const setState = async (s: State, ready?: () => unknown) => {
  writeState(s);
  if (ready) await page.waitForFunction(ready, null, { timeout: 6000 });
};
writeFileSync(join(session, 'events.jsonl'), '');

let s: State;
try {
  // ---- first load: an old session with no levels, axes or ratings ----
  // ---- the list follows the current question on a low window ----
  const low = await browser.newPage({ viewport: { width: 1280, height: 480 } });
  await low.route('**/state*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const { state = body } = body;
    const [first] = state.questions;
    state.questions = Array.from({ length: 34 }, (_, i) => ({
      ...first,
      id: `q${i + 1}`,
      round: 1,
      status: i < 20 ? 'answered' : 'open',
      answer: i < 20 ? first.answer : undefined,
    }));
    await route.fulfill({ response, json: body });
  });
  await low.goto(url);
  await low.locator('#list [aria-current]').waitFor();
  await low.evaluate(() => document.fonts.ready);
  const decided = low.getByRole('link', { name: /Q20 .*Decided/ });
  check(
    'the question number stays on one line and the link names its decision',
    await decided
      .locator('.g-item-id')
      .evaluate(
        (id) =>
          id.clientHeight <=
          Math.ceil(Number.parseFloat(getComputedStyle(id).lineHeight)),
      ),
  );
  const hidden: string[] = [];
  for (let i = 0; i < 13; i++) {
    await low.locator('#doc [data-act="next"]').click({ timeout: 5000 });
    const row = await low.evaluate(() => {
      const list = document.getElementById('list')!.getBoundingClientRect();
      const current = document.querySelector('#list [aria-current]')!;
      const { top, bottom } = current.getBoundingClientRect();
      const isInView = top >= list.top && bottom <= list.bottom;
      return isInView ? '' : current.getAttribute('href')!;
    });
    if (row) hidden.push(row);
  }
  check(
    'the current row stays in view in a long list',
    !hidden.length,
    hidden.join(' '),
  );
  await low.locator('#doc textarea').fill('Another answer');
  await low.locator('#talk textarea').fill('A long message. '.repeat(90));
  await low.locator('#talk [data-act="add"]').click();
  for (const width of [1280, 768]) {
    await low.setViewportSize({ width, height: 480 });
    check(
      `long lists, drafts and messages scroll inside the panels at ${width}px`,
      await low.evaluate(() => {
        const list = document.getElementById('list')!;
        list.scrollTop = list.scrollHeight;
        const bar = document.getElementById('bar')!.getBoundingClientRect();
        return (
          list.scrollTop > 0 &&
          document.documentElement.scrollHeight === innerHeight &&
          Math.abs(bar.bottom - innerHeight) < 1
        );
      }),
    );
  }
  await low.close();

  await page.goto(url);
  await section('q3').waitFor();
  check(
    'the topic is the h1, the tab has the topic',
    (await page.locator('h1:visible').textContent()) === 'E2E topic' &&
      (await page.title()) === 'grill · E2E topic',
  );
  check(
    'the result path is in the head',
    await has(page.locator('#head'), 'docs/e2e-design.md'),
  );
  check(
    'old session: the list has the question order, with no level and no ratings',
    same(await order(), ['q1', 'q2', 'q3', 'q4']) &&
      (await page.locator('#doc .g-link-term, #doc .g-ratings').count()) === 0,
  );
  check(
    'the page shows 1 question: the first open one, marked in the list',
    same(
      await page
        .locator('#doc .g-question')
        .evaluateAll((e) => e.map((x) => x.id)),
      ['q3'],
    ) &&
      (await page.locator('#list [aria-current]').getAttribute('href')) ===
        '#q3',
  );
  check(
    'the list has each title, its state, and the answer',
    (await has(item('q1'), 'Root question')) &&
      (await has(item('q1'), 'Decided')) &&
      (await item('q1').locator('.g-answer').textContent()) === 'B' &&
      (await has(item('q2'), 'Deferred')) &&
      (await has(item('q3'), 'Open')) &&
      (await item('q3').locator('.g-answer').count()) === 0,
  );
  check(
    'the question, all its options, its discussion and Send are on 1 screen',
    await page.evaluate(() =>
      ['#q3-title', '#q3-A', '#q3-C', '#q3-own', '#q3-thread', '#bar']
        .map((x) => document.querySelector(x).getBoundingClientRect())
        .every(({ top, bottom }) => top >= 0 && bottom <= innerHeight),
    ),
  );
  check(
    'the recommendation has a flag and its reason',
    (await section('q3').locator('.g-option .g-flag').count()) === 1 &&
      (await has(section('q3'), 'Why B: Beta balances both.')),
  );
  check(
    'dependencies and a new recommendation are named',
    (await has(section('q3'), 'After Q1')) &&
      (await has(section('q3'), 'New recommendation')),
  );
  check(
    'nothing staged: Send is disabled',
    (await bar('send').isDisabled()) &&
      (await status()) === 'Nothing staged' &&
      /^Agent waiting for you · since /.test((await detail()).trim()),
  );
  check(
    'the page makes no request to another file',
    same(
      await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((r) => new URL(r.name).pathname)
          .filter((p) => !['/state', '/listener'].includes(p)),
      ),
      [],
    ),
  );
  check(
    'the fonts loaded from the page itself',
    await page.evaluate(async () => {
      await document.fonts.ready;
      return (
        document.fonts.check('500 16px "Inter"') &&
        [...document.fonts].some(
          (f) => f.family.includes('Inter') && f.status === 'loaded',
        )
      );
    }),
  );
  const geo = await page.evaluate(() => {
    const r = document.getElementById('bar').getBoundingClientRect();
    return {
      bottom: r.bottom,
      h: innerHeight,
      fits:
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight,
    };
  });
  check(
    'the bar is at the bottom, and the page itself does not scroll',
    Math.abs(geo.bottom - geo.h) < 2 && geo.fits,
    JSON.stringify(geo),
  );
  await capture('first-load.png');

  s = fixture();
  s.intent = 'Decide how sessions remember a user';
  delete s.rules;
  s.note = 'I read `sync.ts`.';
  await setState(s, () => document.title.includes('—'));
  check(
    'the intent and the note show',
    (await has(page.locator('#head'), 'Decide how sessions remember a user')) &&
      (await page.title()) ===
        'grill · E2E topic — Decide how sessions remember a user' &&
      (await page.locator('.g-note code').textContent()) === 'sync.ts',
  );

  check(
    'an old session with no rules says nothing about them',
    !(await has(page.locator('#terms'), 'glossary')),
  );
  s.rules = 'mattpocock';
  await setState(s, () =>
    document.querySelector('#terms').textContent.includes('Settled terms'),
  );
  check(
    "the Terms panel says that Matt's skills keep the glossary and the ADRs",
    await has(
      page.locator('#terms'),
      'Settled terms go to the glossary, and each decision that you approve becomes an ADR.',
    ),
  );
  s.rules = 'standalone';
  await setState(s, () =>
    document.querySelector('#terms').textContent.includes('no glossary'),
  );
  check(
    'the Terms panel says that a standalone grill writes only its document',
    await has(
      page.locator('#terms'),
      'This grill writes no glossary and no ADR.',
    ),
  );

  // ---- panels ----
  await bar('terms').press('Enter');
  check(
    'terms: the word, the meaning and the words to avoid',
    (await has(page.locator('#terms'), 'Do not use: submit, reply')) &&
      (await bar('terms').count()) === 1,
  );
  await page.keyboard.press('Escape');
  check(
    'Escape closes a panel and gives the focus back',
    !(await page.locator('#terms').isVisible()) &&
      (await focused()) === 'terms',
  );
  const isDark = () =>
    page.evaluate(
      () =>
        getComputedStyle(document.body)
          .backgroundColor.match(/\d+/g)
          .slice(0, 3)
          .reduce((n, v) => n + Number(v), 0) < 384,
    );
  /** Clicks the toggle until it shows this theme. */
  const theme = async (wanted: Theme) => {
    let clicks = 0;
    const now = () =>
      page.evaluate(() => document.documentElement.dataset.theme);
    for (; (await now()) !== wanted && clicks < 3; clicks++) {
      const saved = page.waitForResponse((x) => x.url().endsWith('/theme'));
      await bar('theme').click();
      if ((await saved).status() !== 200) return -1;
    }
    return clicks;
  };
  await page.emulateMedia({ colorScheme: 'dark' });
  check('theme: system follows a dark OS', await isDark());
  check(
    'theme: over a dark OS, the first click goes to light',
    (await theme('light')) === 1 && !(await isDark()),
  );
  await page.emulateMedia({ colorScheme: 'light' });
  await theme('system');
  check(
    'theme: over a light OS, the first click goes to dark',
    (await theme('dark')) === 1 && (await isDark()),
  );
  check(
    'theme: the toggle has an icon, and its name says what a click does',
    (await bar('theme').locator('svg').count()) === 1 &&
      (await bar('theme').getAttribute('aria-label')) ===
        'Theme: dark. Change to light.',
  );
  check(
    'the subagent checkbox is in 1 group with the visual, and there are no settings',
    (await page
      .getByRole('group', { name: 'Visual' })
      .locator('button, input')
      .count()) === 2 &&
      (await page.locator('#use-subagent').isVisible()) &&
      (await page.locator('#settings, [data-act="settings"]').count()) === 0,
  );
  await bar('terms').click();
  check(
    'a click around the panel closes it',
    await (async () => {
      await page.mouse.click(20, 20);
      return !(await page.locator('#terms').isVisible());
    })(),
  );
  await page.reload();
  await section('q3').waitFor();
  check(
    'theme: the choice survives a reload, and the server writes it',
    (await isDark()) &&
      (await (await fetch(url)).text()).includes('data-theme="dark"'),
  );
  await theme('system');

  // ---- markdown, and a question opened from the list ----
  await go('q1');
  check(
    'the list opens a question and moves the focus to it',
    (await section('q1').locator('.g-sheet').count()) === 1 &&
      (await focused()) === 'q1-title',
  );
  check(
    'the recorded answer is marked, and only absolute links are links',
    (await optionState('q1', 'B')) === 'decided' &&
      (await option('q1', 'B').isChecked()) &&
      same(
        await section('q1')
          .locator('.g-lead a')
          .evaluateAll((e: HTMLAnchorElement[]) =>
            e.map((x) => `${x.getAttribute('href')} ${x.target}`),
          ),
        ['https://example.com/guide _blank'],
      ) &&
      (await section('q1').locator('.g-lead code').textContent()) ===
        'retry_queue',
  );
  check(
    'its discussion shows the messages',
    same(
      await talk
        .locator('.g-message')
        .evaluateAll((e) =>
          e.map(
            (x) =>
              x.querySelector('.g-who').textContent.split(' ')[0] +
              x.lastElementChild.textContent,
          ),
        ),
      ['YouWhy not B?', 'AgentB is fine too.'],
    ),
  );
  await option('q1', 'A').click();
  check(
    'a change is staged and the old answer keeps its name',
    (await optionState('q1', 'A')) === 'staged' &&
      (await has(section('q1'), 'Your decision now')) &&
      (await status()) === '1 staged: Q1 → A',
  );
  await act('clear', 'q1').press('Enter');
  check(
    'Clear removes it, and the focus stays in the question',
    (await status()) === 'Nothing staged' &&
      (await optionState('q1', 'B')) === 'decided' &&
      (await focused()) === 'q1-B',
    await focused(),
  );
  await option('q1', 'A').click();
  await option('q1', 'B').click();
  check(
    'the decided answer again is no change',
    (await status()) === 'Nothing staged' &&
      (await optionState('q1', 'B')) === 'decided',
    await status(),
  );
  await act('reopen', 'q1').click();
  check(
    'reopen is staged',
    (await has(section('q1').locator('.g-staged'), 'Reopen this question')) &&
      (await status()) === '1 staged: Q1 reopened',
  );
  await act('clear', 'q1').click();
  await go('q3');

  // ---- staging ----
  await option('q3', 'B').click();
  check(
    'the recommended option stages an accept',
    (await status()) === '1 staged: Q3 → B' &&
      (await sendLabel()) === 'Send 1 to Agent' &&
      (await bar('send').isEnabled()),
  );
  await page.locator('#q3-B').press('ArrowDown');
  check(
    'the arrow keys select, and the focus stays on the radio',
    (await optionState('q3', 'C')) === 'staged' && (await focused()) === 'q3-C',
  );
  await act('defer', 'q3').click();
  check(
    'defer replaces the answer',
    (await has(section('q3').locator('.g-staged'), 'Defer this question')) &&
      (await status()) === '1 staged: Q3 deferred' &&
      !(await option('q3', 'C').isChecked()),
  );
  await option('q3', 'B').click();
  await page.locator('#q3-own').fill('My own words');
  check(
    'typed text is not staged, and the page says so',
    (await sendLabel()) === 'Send 1 to Agent' &&
      (await has(page.locator('#bar'), 'The text on Q3 is not staged.')) &&
      (await page.locator('#q3-own-note').isVisible()),
  );
  await act('stage-text', 'q3').press('Enter');
  check(
    'Stage text stages it as your answer',
    (await status()) === '1 staged: Q3 → text' &&
      (await has(section('q3'), 'Your answer')) &&
      !(await option('q3', 'B').isChecked()) &&
      (await focused()) === 'clear',
  );
  await act('clear', 'q3').click();
  check(
    'Clear gives your text back',
    (await page.locator('#q3-own').inputValue()) === 'My own words',
  );
  await page.locator('#q3-own').fill('');
  await option('q3', 'B').click();
  await go('q4');
  check(
    'a text question shows the suggestion of the agent',
    (await has(section('q4').locator('.g-suggestion'), 'Something short')) &&
      (await has(section('q4').locator('.g-suggestion'), 'Keeps it simple.')),
  );
  await act('accept', 'q4').click();
  check(
    'Accept stages the suggestion',
    (await status()) === '2 staged: Q3 → B · Q4 → text',
  );
  await act('clear', 'q4').click();
  await page.locator('#q4-own').fill('First line');
  await page.locator('#q4-own').press('Enter');
  await page.keyboard.type('second line');
  check(
    'Enter makes a new line',
    (await page.locator('#q4-own').inputValue()) === 'First line\nsecond line',
  );
  await page.locator('#q4-own').press('ControlOrMeta+Enter');
  check(
    'the first Cmd+Enter only stages the text',
    (await status()) === '2 staged: Q3 → B · Q4 → text' &&
      same(readFileSync(join(session, 'events.jsonl'), 'utf8'), ''),
  );
  await go('q3');
  await page.locator('#q3-thread').fill('Why not A?');
  await act('add', 'q3').click();
  await page.locator('#q3-thread').fill('And C?');
  await act('add', 'q3').click();
  check(
    'messages are staged',
    (await status()) === '4 staged: Q3 → B, +2 messages · Q4 → text' &&
      (await talk.locator('.g-message').count()) === 2,
  );
  await talk.locator('[data-act="remove"]').nth(1).press('Enter');
  check(
    'a staged message can be removed',
    (await status()) === '3 staged: Q3 → B, +1 message · Q4 → text' &&
      (await focused()) === 'q3-thread',
  );
  await page.locator('#q3-thread').fill('half a th');
  await page.reload();
  await section('q3').waitFor();
  check(
    'staging and typed text survive a reload',
    (await status()) === '4 staged: Q3 → B, +2 messages · Q4 → text' &&
      (await page.locator('#q3-thread').inputValue()) === 'half a th',
  );
  await page.locator('#q3-thread').fill('');

  // ---- an update from the agent keeps the caret, the selection and the scroll position ----
  await page.locator('#q3-thread').fill('I write this now');
  await page.locator('#q3-thread').evaluate((e: HTMLTextAreaElement) => {
    e.setSelectionRange(2, 7);
    e.dataset.probe = '1';
  });
  const { y } = await page.locator('#q3-thread').boundingBox();
  s.questions[2].thread = [
    { who: 'agent', text: 'A note while you write.', at: at() },
  ];
  await setState(s, () =>
    document
      .querySelector('#talk .g-message')
      ?.textContent.includes('A note while you write.'),
  );
  check(
    'the field keeps its text, caret and focus',
    await page.evaluate(() => {
      const e = document.activeElement as HTMLTextAreaElement;
      return (
        e.id === 'q3-thread' &&
        e.value === 'I write this now' &&
        e.selectionStart === 2 &&
        e.selectionEnd === 7
      );
    }),
  );
  check(
    'the field stays in its place',
    Math.abs((await page.locator('#q3-thread').boundingBox()).y - y) < 2,
  );
  await page.locator('#q3-thread').fill('');

  // ---- send ----
  await page.keyboard.press('Escape');
  await page.locator('h1:visible').click();
  await page.keyboard.press('ControlOrMeta+Enter');
  let ev = await lastActions(1);
  check(
    'Cmd+Enter sends the staged actions in one event',
    same(ev.actions, [
      { q: 'q3', type: 'answer', kind: 'accept', option: 'B' },
      { q: 'q3', type: 'thread', text: 'Why not A?' },
      {
        q: 'q4',
        type: 'answer',
        kind: 'text',
        text: 'First line\nsecond line',
      },
    ]),
    JSON.stringify(ev.actions),
  );
  await waitStatus('Sent 3 to the agent');
  await option('q3', 'A').click();
  check(
    'the list gives each state its own background',
    await page.evaluate(() => {
      const rows = ['q1', 'q2', 'q3', 'q4'].map((q) =>
        document.querySelector<HTMLElement>(`#list a[href="#${q}"]`),
      );
      const states = rows.map((row) => row.dataset.state).join();
      const colors = rows.map((row) => getComputedStyle(row).backgroundColor);
      return (
        states === 'decided,deferred,staged,sent' && new Set(colors).size === 4
      );
    }),
  );
  await act('clear', 'q3').click();
  check(
    'sent answers and messages say so',
    (await optionState('q3', 'B')) === 'sent' &&
      (await has(talk.locator('.g-message').last(), 'sent')) &&
      (await has(item('q4'), 'Sent')) &&
      /Agent working · \d+s/.test(await detail()),
  );
  check(
    'one send at a time: Send, Finish and Visualize wait',
    (await bar('send').isDisabled()) &&
      (await bar('finish').isDisabled()) &&
      (await bar('visual').isDisabled()) &&
      (await act('explore', 'q3').isDisabled()),
  );
  await option('q3', 'A').click();
  check(
    'you can stage while the agent works',
    (await status()) === 'Sent 3 · 1 staged: Q3 → A' &&
      (await has(section('q3'), 'Sent before')) &&
      (await bar('send').isDisabled()),
  );
  await option('q3', 'B').click();
  check(
    'the answer that you sent, selected again, stays Sent',
    (await status()) === 'Sent 3 to the agent' &&
      (await optionState('q3', 'B')) === 'sent',
    await status(),
  );
  await option('q3', 'A').click();
  await act('clear', 'q3').click();
  check(
    'Clear puts the focus on the answer that you sent',
    (await focused()) === 'q3-B',
    await focused(),
  );
  await capture('sent.png');
  s.agent = {
    status: 'working',
    since: new Date(Date.now() - 6 * 60 * 1000).toISOString(),
    handled: 0,
  };
  await setState(s, () =>
    document
      .querySelector('#bar')
      .textContent.includes('It is possible that it stopped'),
  );
  await option('q3', 'C').click();
  check(
    'after 5 minutes you can send anyway',
    /has worked for 6m/.test(await detail()) &&
      (await sendLabel()) === 'Send 1 anyway' &&
      (await bar('send').isEnabled()),
  );
  await act('clear', 'q3').click();

  // ---- the next round ----
  s = fixture();
  s.agent = { status: 'waiting', since: at(), handled: 1 };
  Object.assign(s.questions[2], {
    status: 'answered',
    answer: { kind: 'accept', option: 'B' },
  });
  Object.assign(s.questions[3], {
    status: 'answered',
    answer: { kind: 'text', text: 'First line' },
  });
  s.questions.push({
    id: 'q5',
    round: 4,
    deps: ['q3'],
    title: 'Next one',
    body: 'A new round.',
    options: [
      { k: 'A', text: '**Short.** And a long tail.' },
      { k: 'B', text: 'Two' },
    ],
    rec: { option: 'A', why: 'Fast.' },
    status: 'open',
    thread: [],
  });
  await setState(s, () => !!document.getElementById('q5'));
  check(
    'a new round takes the page and the focus to its first question',
    (await focused()) === 'q5-title' &&
      (await page.locator('#list [aria-current]').getAttribute('href')) ===
        '#q5',
  );

  // ---- explore ----
  await act('explore', 'q5').click();
  ev = await lastActions(2);
  await talk.getByText('The agent writes the pros and cons').waitFor();
  check(
    'Explore deeper is its own event, at once',
    same(ev.actions, [{ q: 'q5', type: 'explore' }]) &&
      (await act('explore', 'q5').count()) === 0,
  );
  s.agent.handled = 2;
  s.questions[4].explore = {
    at: at(),
    rows: [
      { option: 'A', pros: ['Fast'], cons: ['Risky'] },
      { option: 'B', pros: ['Safe'], cons: [] },
    ],
  };
  await setState(s, () => !!document.querySelector('#talk .g-proscons-row'));
  check(
    'the pros and cons show, and you can explore again',
    (await talk.locator('.g-proscons-row').count()) === 2 &&
      (await act('explore', 'q5').textContent()).startsWith('Explore again'),
  );

  // ---- a long discussion ----
  s.questions[4].thread = Array.from({ length: 9 }, (_, i) => ({
    who: i % 2 ? 'agent' : 'user',
    text: `Message ${i + 1}. ${'It has enough words for 3 lines. '.repeat(3)}`,
    at: at(),
  }));
  await setState(
    s,
    () => document.querySelectorAll('#talk .g-message').length === 6,
  );
  const scrolled = () => talk.locator('.g-thread').evaluate((e) => e.scrollTop);
  await act('older', 'q5').focus();
  const place = await scrolled();
  await act('older', 'q5').press('Enter');
  check(
    'the last 6 messages show first, then all',
    (await talk.locator('.g-message').count()) === 9,
  );

  check(
    'older messages open where their link was, and the thread does not jump',
    Math.abs((await scrolled()) - place) < 2 &&
      (await talk
        .locator('.g-thread')
        .evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight > 100)),
    `${place} ${await scrolled()}`,
  );

  // ---- a reply on a question that is not on the screen ----
  s.questions[2].thread = [
    { who: 'user', text: 'Why not A?', at: at() },
    { who: 'agent', text: 'A is slower.', at: at() },
  ];
  await setState(s, () =>
    document
      .querySelector('#list a[href="#q3"]')
      .textContent.includes('New reply'),
  );
  await go('q3');
  check(
    'the list says where a new reply is, until you read it',
    (await has(talk, 'A is slower.')) &&
      !(await has(item('q3'), 'New reply')) &&
      !(await has(page.locator('#list'), 'New reply')),
  );
  await page.reload();
  await section('q3').waitFor();
  await go('q5');
  check(
    'and a reload remembers it',
    !(await has(page.locator('#list'), 'New reply')),
  );

  // ---- visual ----
  await bar('visual').click();
  ev = await lastActions(3);
  await waitStatus('Sent to the agent');
  check(
    'Visualize is its own event',
    same(ev.actions, [{ type: 'visualize', subagent: true }]) &&
      (await bar('visual').count()) === 1 &&
      (await bar('visual').textContent()) === 'Drawing' &&
      (await bar('visual').isDisabled()),
  );
  const visualRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/visual'))
      visualRequests.push(new URL(r.url()).search);
  });
  s.agent.handled = 3;
  s.visual = {
    kind: 'prototype',
    version: 0,
    at: at(),
    drawing: { since: at(), seq: 3 },
    thread: [],
  };
  await setState(s, () =>
    document
      .querySelector('#bar')
      .textContent.includes('Agent waiting for you'),
  );
  await option('q5', 'B').click();
  check(
    'the grill continues while the first version is drawn',
    (await bar('send').isEnabled()) &&
      (await bar('visual').textContent()) === 'Drawing' &&
      visualRequests.length === 0,
  );
  await act('clear', 'q5').click();
  s.visual.drawing.since = new Date(Date.now() - 11 * 60 * 1000).toISOString();
  await setState(s, () =>
    document
      .querySelector('#bar')
      .textContent.includes('The visual is not ready after 10 minutes'),
  );
  check(
    'a stuck first draw can start again',
    (await bar('visual').isEnabled()) &&
      (await bar('visual').textContent()) === 'Visualize',
  );
  writeFileSync(
    join(session, 'visual.html'),
    "<!doctype html><h1 id='v'>One</h1><div style='height:3000px'></div>",
  );
  s.visual = {
    kind: 'prototype',
    version: 1,
    at: at(),
    note: 'the first screen',
    thread: [],
  };
  await setState(s, () =>
    document.querySelector('#head').textContent.includes('Open the visual'),
  );
  check(
    'a ready visual does not open by itself',
    (await page.locator('#page').isVisible()) &&
      (await has(page.locator('#bar'), 'The visual is ready')),
  );
  await bar('visual').click();
  check(
    'the visual, its strip and its feedback',
    (await page.frameLocator('#visual-frame').locator('#v').textContent()) ===
      'One' &&
      (await has(page.locator('#visual-strip'), 'the first screen')) &&
      !(await page.locator('#page').isVisible()) &&
      (await bar('visual').textContent()) === 'Back to questions' &&
      same(visualRequests, ['?v=1']),
  );
  await capture('visual.png');
  await page.locator('#__visual-thread').fill('Make the list narrower');
  await page.locator('#visual-talk [data-act="add"]').click();
  await page.locator('#__visual-thread').fill('And the title larger');
  check(
    'feedback is counted, added or only typed',
    (await status()) === '2 staged: visual, +2 messages',
  );
  await page.setViewportSize({ width: 768, height: 480 });
  check(
    'tablet: visual feedback scrolls above the bar, not behind it',
    await page.evaluate(() => {
      const visual = document.getElementById('visual')!;
      visual.scrollTop = visual.scrollHeight;
      const field = document.querySelector('#visual-talk textarea')!;
      const bar = document.getElementById('bar')!;
      return (
        visual.scrollTop > 0 &&
        document.documentElement.scrollHeight === innerHeight &&
        field.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top
      );
    }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await bar('send').click();
  ev = await lastActions(4);
  check(
    'Send carries the feedback',
    same(ev.actions, [
      {
        type: 'visual-feedback',
        text: 'Make the list narrower',
        subagent: true,
      },
      { type: 'visual-feedback', text: 'And the title larger', subagent: true },
    ]),
    JSON.stringify(ev.actions),
  );
  s.agent.handled = 4;
  s.visual.stale = true;
  s.visual.thread = [{ who: 'user', text: 'Make the list narrower', at: at() }];
  await setState(s, () =>
    document
      .querySelector('#visual-strip')
      .textContent.includes('is older than your last decisions'),
  );
  await page.locator('#visual-strip [data-act="draw"]').click();
  ev = await lastActions(5);
  await page.locator('#visual-strip').getByText('Drawing version 2').waitFor();
  check(
    'Draw it again requests a new version',
    same(ev.actions, [{ type: 'visualize', subagent: true }]) &&
      (await has(page.locator('#visual-strip'), 'Drawing version 2')),
  );
  s.agent.handled = 5;
  s.visual.drawing = {
    since: new Date(Date.now() - 11 * 60 * 1000).toISOString(),
    seq: 5,
  };
  await setState(s, () =>
    document
      .querySelector('#visual-strip')
      .textContent.includes('The visual is not ready after 10 minutes.'),
  );
  check(
    'a stuck redraw keeps the old version on screen and can start again',
    (await page.locator('#visual-strip [data-act="draw"]').isEnabled()) &&
      same(visualRequests, ['?v=1']),
  );
  writeFileSync(
    join(session, 'visual.html'),
    "<!doctype html><h1 id='v'>Two</h1>",
  );
  s.visual = { ...s.visual, version: 2, stale: false, drawing: null };
  await setState(s, () =>
    document.getElementById('visual-frame').getAttribute('src').includes('v=2'),
  );
  check(
    'only a new version loads the frame again',
    (await page.frameLocator('#visual-frame').locator('#v').textContent()) ===
      'Two' && same(visualRequests, ['?v=1', '?v=2']),
  );
  await bar('visual').click();
  check(
    'Back to questions, and the version is in the head',
    (await page.locator('#page').isVisible()) &&
      (await bar('visual').textContent()) === 'Visual · v2',
  );

  // ---- typed text goes with Send, a typed answer does not; a failed Send loses nothing ----
  await page.locator('#q5-own').fill('Loose answer');
  await page.locator('#q5-thread').fill('Typed, never added');
  check(
    'a typed message counts, a typed answer does not',
    (await status()) ===
      '1 staged: Q5, +1 message. The text on Q5 is not staged.' &&
      (await has(page.locator('#bar'), 'Select Stage text to include it')) &&
      (await sendLabel()) === 'Send 1 to Agent',
  );
  await capture('typed.png');
  const reject = (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'deliberate rejection' }),
    });
  await page.route('**/send', reject);
  await bar('send').click();
  await waitStatus('The Send failed: deliberate rejection.');
  check(
    'a failed Send stages the message and offers a new try',
    (await sendLabel()) === 'Send 1 again' &&
      (await talk.locator('[data-act="remove"]').count()) === 1 &&
      (await page.locator('#q5-thread').inputValue()) === '',
  );
  await page.reload();
  await section('q5').waitFor();
  check(
    'and the message survives a reload',
    (await status()).startsWith('1 staged: Q5, +1 message'),
  );
  await page.unroute('**/send', reject);
  await bar('send').click();
  ev = await lastActions(6);
  check(
    'the event has the message and no answer',
    same(ev.actions, [
      { q: 'q5', type: 'thread', text: 'Typed, never added' },
    ]) && (await page.locator('#q5-own').inputValue()) === 'Loose answer',
  );
  await page.locator('#q5-own').fill('');

  // ---- multiple choice ----
  s.agent.handled = 6;
  s.questions.push(
    {
      id: 'q6',
      round: 4,
      deps: [],
      title: 'Which channels?',
      body: 'Any mix.',
      multi: true,
      options: [
        { k: 'A', text: 'Email' },
        { k: 'B', text: 'SMS' },
        { k: 'C', text: 'Push' },
      ],
      rec: { options: ['A', 'C'], why: 'Both are free.' },
      status: 'open',
      thread: [],
    },
    {
      id: 'q7',
      round: 4,
      deps: [],
      title: 'Answered mix',
      body: 'Done.',
      multi: true,
      options: [
        { k: 'A', text: 'One' },
        { k: 'B', text: 'Two' },
        { k: 'C', text: 'Three' },
      ],
      rec: { options: ['A'], why: 'Fine.' },
      status: 'answered',
      answer: { kind: 'option', options: ['A', 'B'] },
      thread: [],
    },
  );
  await setState(s, () => !!document.querySelector('#list a[href="#q6"]'));
  await go('q6');
  check(
    'multi: a hint, 2 flags and 1 reason',
    (await has(section('q6'), 'Select 1 or more')) &&
      (await section('q6').locator('.g-option .g-flag').count()) === 2 &&
      (await has(section('q6'), 'Why A + C: Both are free.')),
  );
  await option('q6', 'A').click();
  await option('q6', 'B').click();
  check('multi: 2 options staged', (await status()) === '1 staged: Q6 → A + B');
  await section('q6').locator('[data-act="clear"][data-k="B"]').click();
  check(
    'multi: Clear removes 1 option',
    (await status()) === '1 staged: Q6 → A',
  );
  await option('q6', 'A').click();
  check(
    'multi: an empty set stages nothing',
    (await status()) === 'Nothing staged',
  );
  await act('accept', 'q6').click();
  check(
    'multi: the list has the recorded set',
    (await item('q7').locator('.g-answer').textContent()) === 'A + B',
  );
  await go('q7');
  await option('q7', 'C').click();
  check(
    'multi: a change starts from the recorded set',
    (await status()) === '2 staged: Q6 → A + C · Q7 → A + B + C',
  );
  await bar('send').click();
  ev = await lastActions(7);
  check(
    'multi: the event has the sets',
    same(ev.actions, [
      { q: 'q6', type: 'answer', kind: 'accept', options: ['A', 'C'] },
      { q: 'q7', type: 'answer', kind: 'option', options: ['A', 'B', 'C'] },
    ]),
    JSON.stringify(ev.actions),
  );
  await option('q7', 'A').click();
  const lessThanSent = await status();
  await option('q7', 'A').click();
  check(
    'multi: a change after a Send starts from the set that you sent',
    lessThanSent === 'Sent 2 · 1 staged: Q7 → B + C' &&
      (await status()) === 'Sent 2 to the agent',
    `${lessThanSent} | ${await status()}`,
  );

  // ---- levels, ratings and the recommended answer ----
  const lq = (id: string, extra: Partial<QuestionData>): QuestionData => ({
    id,
    round: 5,
    deps: [],
    title: `Levelled ${id}`,
    body: `The body of ${id}`,
    status: 'open',
    thread: [],
    options: [
      {
        k: 'A',
        text: '**Alpha.** The rest.',
        ratings: { ux: 'good', correct: 'mixed', risk: 'poor', cost: 'na' },
      },
      { k: 'B', text: 'Beta' },
    ],
    rec: { option: 'A', why: 'Its weakest point is risk.' },
    ...extra,
  });
  s = fixture();
  s.agent = { status: 'waiting', since: at(), handled: 7 };
  s.questions.push(
    lq('q10', { level: 'skim', levelReason: 'low stakes' }),
    lq('q11', { level: 'check', levelReason: 'high stakes, clear answer' }),
    lq('q12', { level: 'careful', levelReason: 'high stakes, close call.' }),
    lq('q13', { level: 'yours', levelReason: 'taste' }),
    lq('q14', {
      level: 'skim',
      multi: true,
      rec: { options: ['A', 'B'], why: 'Both.' },
    }),
    lq('q15', {}),
  );
  await setState(s, () => !!document.getElementById('q12'));
  const lastRound = async () => (await order()).slice(-6);
  check(
    'levels: difficult first, then the quick checks by level',
    same(await lastRound(), ['q12', 'q15', 'q13', 'q11', 'q10', 'q14']),
    JSON.stringify(await order()),
  );
  check(
    'levels: the list names the ones that need your attention',
    (await has(item('q12'), 'Decide carefully')) &&
      (await has(item('q13'), 'Your call')) &&
      !(await has(item('q11'), 'Check')) &&
      !(await has(item('q10'), 'Skim')),
  );
  check(
    'levels: the name and the reason',
    (await has(
      section('q12').locator('.g-meta'),
      'High stakes, close call.',
    )) && !(await has(section('q12').locator('.g-meta'), 'call..')),
  );
  check(
    'ratings: each axis has its name and its value',
    same(
      await section('q12')
        .locator('.g-ratings li')
        .evaluateAll((e) => e.map((x) => x.textContent)),
      [
        'User experience: Good',
        'Technical correctness: Mixed',
        'Risk: Poor',
        'Cost: Does not apply',
      ],
    ),
  );
  check(
    'a difficult question has no Accept: you select the option',
    (await act('accept', 'q12').count()) === 0,
  );
  await go('q11');
  check(
    'a quick check has the reason and 1 Accept button',
    (await has(section('q11'), 'Why A: Its weakest point is risk.')) &&
      (await act('accept', 'q11').textContent()).startsWith('Accept A'),
  );
  await section('q11').locator('[data-act="levels"]').click();
  check(
    'a level name opens the meanings',
    (await has(page.locator('#levels'), 'Read the reason and confirm.')) &&
      (await page.locator('#levels').isVisible()),
  );
  await page.locator('#levels [data-act="close"]').click();
  check(
    'Close gives the focus back to the level name',
    (await focused()) === 'levels',
  );
  await go('q13');
  check(
    'your call: a lean, no ratings',
    (await has(section('q13'), 'My lean')) &&
      (await has(section('q13'), 'Why I lean to A')) &&
      (await section('q13').locator('.g-ratings').count()) === 0,
  );
  await go('q11');
  await act('accept', 'q11').press('Enter');
  check(
    'Accept stages the answer, with the focus on Next',
    (await status()) === '1 staged: Q11 → A' &&
      (await has(item('q11'), 'Staged')) &&
      (await item('q11').locator('.g-answer').textContent()) === 'A' &&
      (await focused()) === 'next',
  );
  await page.keyboard.press('Enter');
  check(
    'Next goes to the next open question',
    (await focused()) === 'q10-title',
    await focused(),
  );
  check(
    'one button accepts the low-stakes answers',
    (await act('accept-skim').textContent()) ===
      'Accept the 2 low-stakes answers',
  );
  await act('accept-skim').click();
  check(
    'and stages each one',
    (await status()) === '3 staged: Q11 → A · Q10 → A · Q14 → A + B',
    await status(),
  );
  await go('q12');
  await option('q12', 'A').click();
  await act('next').click();
  check(
    'Next passes what is staged',
    (await page.locator('#list [aria-current]').getAttribute('href')) ===
      '#q15',
  );
  await option('q15', 'B').click();
  check(
    'a long list is short in the bar',
    (await status()) === '5 staged: Q11 → A · Q10 → A · and 3 more',
    await status(),
  );
  await capture('levels.png');
  await go('q12');
  s.axes = [
    { key: 'reach', name: 'Reach' },
    { key: 'price', name: 'Price' },
  ];
  s.questions.find((q) => q.id === 'q12').options[0].ratings = {
    reach: 'good',
    price: 'poor',
  };
  await setState(
    s,
    () =>
      document.querySelector('#q12 .g-ratings').textContent ===
      'Reach: GoodPrice: Poor',
  );
  check('custom axes', true);
  await bar('send').click();
  await lastActions(8);

  // ---- a small screen: 1 column, and the list is a panel ----
  await page.setViewportSize({ width: 390, height: 844 });
  check(
    'small screen: the question switch, the tools and Send',
    (await act('questions').textContent()).startsWith('Question 5 of 10') &&
      (await bar('send').isVisible()) &&
      (await bar('terms').isVisible()) &&
      !(await item('q12').isVisible()) &&
      (await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      )),
    await act('questions').textContent(),
  );
  await act('questions').click();
  check(
    'the switch opens the list without a second banner landmark',
    (await has(page.locator('#questions'), 'Levelled q13')) &&
      (await page.locator('#questions').getByRole('banner').count()) === 0,
  );
  await capture('questions.png');
  await page.locator('#questions a[href="#q13"]').click();
  check(
    'a question link closes the panel and goes to it',
    !(await page.locator('#questions').isVisible()) &&
      (await focused()) === 'q13-title',
  );
  await bar('terms').click();
  await page.keyboard.press('Escape');
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    check(
      `no sideways scroll at ${width}`,
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // ---- finish ----
  s = fixture();
  s.agent = { status: 'waiting', since: at(), handled: 8 };
  s.visual = { kind: 'prototype', version: 2, at: at(), thread: [] };
  Object.assign(s.questions[2], {
    status: 'answered',
    answer: { kind: 'accept', option: 'B' },
  });
  Object.assign(s.questions[3], { status: 'deferred' });
  await setState(s, () =>
    document
      .querySelector('#bar')
      .textContent.includes('All questions are decided'),
  );
  check(
    'all decided: Finish is the main button',
    (await bar('finish').getAttribute('class')).includes('g-button-primary') &&
      (await has(page.locator('#bar'), 'Finish writes the design doc')),
  );
  await go('q3');
  await page.locator('#q3-thread').fill('final note');
  await bar('finish').click();
  check(
    'Finish asks first, with the focus on the answer',
    (await focused()) === 'finish-yes' &&
      (await has(
        page.locator('#bar'),
        'The agent gets the 1 staged item, writes the design doc, and stops.',
      )),
  );
  await capture('confirm.png');
  await bar('finish-no').click();
  check(
    'Cancel keeps all',
    (await bar('finish').isVisible()) && events().length === 8,
  );
  await page.locator('#use-subagent').uncheck();
  await bar('finish').click();
  await bar('finish-yes').click();
  ev = await lastActions(9);
  check(
    'Finish sends the staged actions first and itself last',
    same(ev.actions, [
      { q: 'q3', type: 'thread', text: 'final note' },
      { type: 'finish', subagent: false },
    ]),
    JSON.stringify(ev.actions),
  );
  await waitStatus('The agent writes the design doc');
  check(
    'the bar shows Finishing',
    (await bar('finish').textContent()) === 'Finishing' &&
      (await bar('finish').isDisabled()),
  );

  // ---- the server stops and comes back ----
  await srv.stop();
  await page.locator('#banner .g-banner-warn').waitFor({ timeout: 9000 });
  check(
    'a banner says that the server stopped',
    (await has(page.locator('#banner'), 'The grill server stopped.')) &&
      (await bar('send').isDisabled()) &&
      (await detail()).trim() === 'Not connected',
  );
  srv = startServe();
  check(
    'a restart uses the same port',
    JSON.parse(await srv.nth(1)).url === url,
  );
  await page.waitForFunction(
    () => !document.querySelector('#banner').textContent,
    null,
    { timeout: 6000 },
  );
  check('the page connects again', true);
  errors.splice(
    0,
    errors.length,
    ...errors.filter(
      (e) =>
        !/ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_EMPTY_RESPONSE|Could not connect to the server|network connection was lost/.test(
          e,
        ),
    ),
  );

  // ---- finished ----
  s.agent.handled = 9;
  s.finished = {
    doc: 'docs/e2e-design.md',
    visual: 'docs/e2e-visual.html',
    at: at(),
  };
  await setState(s, () =>
    document
      .querySelector('#banner')
      .textContent.includes('This grill is finished.'),
  );
  await page.evaluate(() => {
    const k = Object.keys(localStorage)[0];
    const v = JSON.parse(localStorage[k]);
    v.staged = { q1: { answer: { kind: 'option', option: 'A' } } };
    localStorage[k] = JSON.stringify(v);
  });
  await page.reload();
  await section('q3').waitFor();
  check(
    'finished: the page says what was not sent, and offers no Clear',
    (await detail()).includes('1 staged item not sent') &&
      (await act('clear').count()) === 0,
  );
  check(
    'finished: the banner names the files, the bar counts the decisions',
    (await has(page.locator('#banner'), 'docs/e2e-visual.html')) &&
      (await status()) === '2 decisions, 2 deferred' &&
      (await bar('send').count()) === 0 &&
      (await bar('finish').count()) === 0,
  );
  await go('q1');
  check(
    'finished: a question opens read only',
    (await option('q1', 'A').isDisabled()) &&
      (await page.locator('#page textarea').count()) === 0 &&
      (await page
        .locator('#page [data-act]:not([data-act="questions"])')
        .count()) === 0,
  );
  check(
    'finished: keyboard users can focus the question and discussion to scroll',
    await page.evaluate(() =>
      ['#doc', '#talk .g-thread'].every((selector) => {
        const panel = document.querySelector<HTMLElement>(selector)!;
        panel.focus();
        return panel.tabIndex === 0 && document.activeElement === panel;
      }),
    ),
  );
  await bar('visual').click();
  check(
    'finished: the visual is final',
    (await has(page.locator('#visual-strip'), 'final')) &&
      (await page
        .locator('#visual textarea, #visual [data-act="draw"]')
        .count()) === 0,
  );
  await capture('finished.png');
  check('no console errors', errors.length === 0, errors.join(' | '));

  // LAN mode, through a real browser on a non-loopback socket, under a .local name: the page must carry
  // the per-serve credential on every request, and a valid one must let a Send through although the
  // .local Origin is on no allowlist. Chromium maps the made-up name to this machine's LAN address.
  const lanIp = Object.values(networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal);
  if (!lanIp)
    console.log('page e2e: LAN checks skipped (no LAN IPv4 interface)');
  else {
    const { session: lanSession } = JSON.parse(
      execFileSync(
        process.execPath,
        [SERVER, 'new', '--rules', 'standalone', '--topic', 'LAN topic'],
        {
          encoding: 'utf8',
          env,
          cwd: mkdtempSync(join(tmpdir(), 'grill-e2e-lan-')),
        },
      ),
    );
    writeFileSync(
      join(lanSession, 'state.json'),
      JSON.stringify({
        ...fixture(),
        topic: 'LAN topic',
        visual: { kind: 'diagram', version: 1, at: now, thread: [] },
      }),
    );
    writeFileSync(
      join(lanSession, 'visual.html'),
      "<!doctype html><h1 id='lan-visual'>LAN visual</h1>",
    );
    const child = spawn(
      process.execPath,
      [SERVER, 'serve', '--session', lanSession, '--lan'],
      {
        env,
        stdio: ['ignore', 'pipe', 'inherit'],
      },
    );
    const lanBrowser = await chromium.launch({
      args: [`--host-resolver-rules=MAP grill-e2e.local ${lanIp.address}`],
    });
    try {
      const line = await new Promise<string>((resolve) => {
        let out = '';
        child.stdout.on('data', (d) => {
          out += d;
          const l = out.split('\n').find((x) => x.includes('lanUrl'));
          if (l) resolve(l);
        });
      });
      const home = new URL(JSON.parse(line).lanUrl);
      home.hostname = 'grill-e2e.local';
      const lp = await lanBrowser.newPage();
      const seen: URL[] = [];
      const refused: string[] = [];
      lp.on('request', (r) => {
        if (r.url().startsWith(home.origin)) seen.push(new URL(r.url()));
      });
      lp.on('response', (r) => {
        if (r.url().startsWith(home.origin) && r.status() >= 400)
          refused.push(`${r.status()} ${new URL(r.url()).pathname}`);
      });
      await lp.goto(home.href);
      await lp.locator('#q3-C').check();
      await lp.locator('#q3-thread').fill('Typed over the LAN');
      const themed = lp.waitForResponse(
        (r) => new URL(r.url()).pathname === '/theme',
      );
      await lp.locator('#head [data-act="theme"]').click();
      check(
        'lan: the theme choice passes from a .local origin',
        (await themed).status() === 200,
      );
      await lp.keyboard.press('Escape');
      const sent = lp.waitForResponse(
        (r) => new URL(r.url()).pathname === '/send',
      );
      await lp.locator('#bar [data-act="send"]:visible').click();
      check(
        'lan: Send passes',
        (await sent).status() === 200 &&
          same(
            JSON.parse(
              readFileSync(join(lanSession, 'events.jsonl'), 'utf8'),
            ).actions.map((a: Action) => a.type),
            ['answer', 'thread'],
          ),
      );
      check(
        'lan: the visual loads',
        (await lp
          .frameLocator('#visual-frame')
          .locator('#lan-visual')
          .textContent()) === 'LAN visual',
      );
      check(
        'lan: each request carries the credential, and the server refused none',
        seen.length > 4 &&
          seen.every(
            (u) => u.searchParams.get('t') === home.searchParams.get('t'),
          ) &&
          refused.length === 0,
        seen
          .filter((u) => !u.searchParams.get('t'))
          .map((u) => u.pathname)
          .join(' ') + refused.join(' | '),
      );
      check(
        'lan: the page asked for all paths',
        ['/', '/state', '/listener', '/theme', '/send', '/visual'].every((p) =>
          seen.some((u) => u.pathname === p),
        ),
      );
    } finally {
      await lanBrowser.close();
      child.kill();
    }
  }
} finally {
  await browser.close();
  await srv.stop();
}
const failed = results.filter((r) => !r.ok);
console.log(
  `page e2e: ${results.length - failed.length} of ${results.length} checks passed`,
);
assert.equal(failed.length, 0, failed.map((f) => f.name).join('\n'));
