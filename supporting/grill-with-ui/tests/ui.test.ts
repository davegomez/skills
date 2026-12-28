// The design system: component functions (pure) and the contrast of the color tokens.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as ui from '../../../skills/grill-with-ui/page/ui.ts';

const skill = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../skills/grill-with-ui',
);
const css = readFileSync(join(skill, 'page/ui.css'), 'utf8');
const XSS = '<img src=x onerror="alert(1)">';
const count = (html, part) => html.split(part).length - 1;

test('plain values are escaped, in text and in attributes', () => {
  const html = [
    ui.Button({ label: XSS, id: XSS, title: XSS, data: { q: XSS } }),
    ui.TextLink({ label: XSS, about: XSS, data: { q: XSS } }),
    ui.Flag({ label: XSS }),
    ui.Field({ id: XSS, label: XSS, placeholder: XSS, value: XSS }),
    ui.Option({
      q: XSS,
      k: XSS,
      textHtml: 'ok',
      was: XSS,
      axes: [{ key: 'a', name: XSS }],
      ratings: { a: 'good' },
    }),
    ui.QuestionHead({
      id: XSS,
      levelName: XSS,
      reason: XSS,
      deps: XSS,
      tags: [XSS],
      titleHtml: 'ok',
    }),
    ui.Message({ who: XSS, time: XSS, html: 'ok' }),
    ui.ActionBar({ status: XSS, detail: XSS }),
    ui.Banner({ title: XSS }),
    ui.Panel({ id: XSS, title: XSS }),
    ui.Term({ name: XSS, avoid: XSS, html: 'ok' }),
    ui.ReadingMap({
      left: XSS,
      rounds: [{ label: XSS, items: [{ label: XSS, href: XSS, state: XSS }] }],
    }),
    ui.VisualStrip({ kind: XSS, detail: XSS }),
    ui.Wait({ title: XSS, text: XSS }),
    ui.Choices({ name: XSS, legend: XSS, options: [[XSS, XSS]], value: XSS }),
    ui.Checkbox({ id: XSS, label: XSS, help: XSS }),
  ].join('');
  assert.ok(!html.includes('<img'), 'no markup from a plain value');
  assert.ok(!/="[^"]*onerror="/.test(html), 'no value closes its attribute');
});

test('Button: a busy button cannot be pressed and says that it is busy', () => {
  assert.match(
    ui.Button({ label: 'Send' }),
    /^<button type="button" class="g-button">Send<\/button>$/,
  );
  const busy = ui.Button({ label: 'Drawing', busy: true, variant: 'primary' });
  assert.match(busy, /g-button-primary/);
  assert.match(busy, / disabled/);
  assert.match(busy, /aria-busy="true"/);
  assert.match(busy, /g-spin/);
});

test('TextLink: a button for an action, an anchor for an address, with hidden context for a screen reader', () => {
  assert.match(
    ui.TextLink({
      label: 'Clear',
      about: 'the answer to Q4',
      data: { act: 'clear' },
    }),
    /^<button type="button" class="g-link" data-act="clear">Clear<span class="g-sr"> the answer to Q4<\/span><\/button>$/,
  );
  assert.match(
    ui.TextLink({ label: 'Q4', href: '#q4' }),
    /^<a class="g-link" href="#q4">Q4<\/a>$/,
  );
});

test('Option: the control type, the name and the checked state are native', () => {
  const one = ui.Option({
    q: 'q4',
    k: 'B',
    textHtml: '<strong>Merge.</strong> Each field.',
    checked: true,
    state: 'staged',
  });
  assert.match(
    one,
    /<input type="radio" class="g-choice" id="q4-B" name="q4" value="B" checked>/,
  );
  assert.match(one, /<label for="q4-B">/);
  assert.match(one, /Staged/);
  assert.match(one, /data-act="clear"/);
  const many = ui.Option({ q: 'q8', k: 'A', multi: true, textHtml: 'Photos' });
  assert.match(many, /type="checkbox"/);
  assert.ok(!many.includes('checked'));
  assert.ok(!many.includes('Clear'));
});

test('Option: only a staged answer can be cleared, and a locked option is disabled', () => {
  for (const state of ['sent', 'decided'] as const)
    assert.ok(
      !ui
        .Option({ q: 'q', k: 'A', textHtml: 'x', checked: true, state })
        .includes('data-act="clear"'),
      state,
    );
  assert.match(
    ui.Option({ q: 'q', k: 'A', textHtml: 'x', locked: true }),
    /<input[^>]* disabled>/,
  );
});

test('Option: the marker covers the bold first sentence, or all the text when there is none', () => {
  assert.match(
    ui.Option({
      q: 'q',
      k: 'A',
      textHtml: '<strong>Merge.</strong> Each field.',
      checked: true,
      state: 'decided',
    }),
    /<mark class="g-marker"><strong>Merge\.<\/strong><\/mark> Each field\./,
  );
  assert.match(
    ui.Option({
      q: 'q',
      k: 'A',
      textHtml: 'Merge each field.',
      checked: true,
      state: 'decided',
    }),
    /<mark class="g-marker">Merge each field\.<\/mark>/,
  );
  assert.ok(
    !ui
      .Option({ q: 'q', k: 'A', textHtml: 'x', checked: true, state: 'staged' })
      .includes('<mark'),
    'a staged answer is not marked as decided',
  );
});

test('Ratings: axes grouped by value in a fixed order, unrated and unknown values left out', () => {
  const axes = [
    { key: 'ux', name: 'User experience' },
    { key: 'roi', name: 'ROI' },
    { key: 'risk', name: 'Risk' },
    { key: 'x', name: 'Extra' },
  ];
  assert.equal(
    ui.Ratings({
      axes,
      ratings: {
        ux: 'poor',
        roi: 'good',
        risk: 'good',
        x: 'toString' as never,
      },
    }),
    '<p class="g-ratings"><strong>Good:</strong> ROI, risk. <strong>Poor:</strong> user experience.</p>',
  );
  assert.match(ui.Ratings({ axes, ratings: { ux: 'na' } }), /Does not apply:/);
  assert.equal(ui.Ratings({ axes, ratings: null }), '');
  assert.equal(ui.Ratings({ axes, ratings: {} }), '');
});

test('OptionSheet: a radio group or a group, named by the question', () => {
  assert.match(
    ui.OptionSheet({ labelledBy: 'q4-title', options: ['x'] }),
    /role="radiogroup" aria-labelledby="q4-title"/,
  );
  assert.match(
    ui.OptionSheet({ labelledBy: 'q8-title', multi: true, options: ['x'] }),
    /role="group"/,
  );
});

test('OwnAnswer: a field while open, the text when staged or decided, nothing when locked and empty', () => {
  assert.match(
    ui.OwnAnswer({ q: 'q4', draft: 'text' }),
    /<textarea[^>]*id="q4-own"[^>]*>\ntext<\/textarea>/,
  );
  assert.match(
    ui.OwnAnswer({ q: 'q4', draft: '' }),
    /Send does not include it/,
  );
  assert.match(
    ui.OwnAnswer({ q: 'q4', state: 'staged', answerHtml: 'Mine' }),
    /data-act="clear"/,
  );
  assert.match(
    ui.OwnAnswer({ q: 'q4', state: 'decided', answerHtml: 'Mine' }),
    /<mark class="g-marker">Mine<\/mark>/,
  );
  assert.equal(ui.OwnAnswer({ q: 'q4', locked: true }), '');
});

test('QuickCheck: an Accept button while open, the staged answer after that', () => {
  const open = ui.QuickCheck({
    id: 'q5',
    titleHtml: 'Where?',
    answerHtml: 'A. In the database.',
    acceptLabel: 'Accept A',
    links: [],
  });
  assert.match(open, /data-act="accept"/);
  assert.match(open, /Accept A<span class="g-sr"> for Q5/);
  const staged = ui.QuickCheck({
    id: 'q5',
    titleHtml: 'Where?',
    answerHtml: 'A. In the database.',
    acceptLabel: 'Accept A',
    state: 'staged',
    links: [],
  });
  assert.ok(!staged.includes('data-act="accept"'));
  assert.match(staged, /data-act="clear"/);
});

test('Decision: marked when decided, not marked when deferred', () => {
  assert.match(
    ui.Decision({ id: 'q1', titleHtml: 'Unit?', answerHtml: 'Each field.' }),
    /<mark[^>]*>Each field\.<\/mark>.*Change/s,
  );
  const d = ui.Decision({
    id: 'q7',
    titleHtml: 'Badge?',
    deferred: true,
    action: 'Read',
  });
  assert.ok(!d.includes('<mark'));
  assert.match(d, /Deferred/);
  assert.match(d, /Read/);
});

test('Message: only a staged message can be removed', () => {
  assert.match(
    ui.Message({
      who: 'You',
      state: 'staged',
      html: 'x',
      data: { act: 'remove', i: 0 },
    }),
    /data-act="remove" data-i="0"/,
  );
  assert.match(ui.Message({ who: 'You', state: 'sent', html: 'x' }), /g-spin/);
  assert.ok(
    !ui.Message({ who: 'Agent', time: '14:32', html: 'x' }).includes('Remove'),
  );
});

test('Banner: a warning interrupts, other news waits', () => {
  assert.match(
    ui.Banner({ tone: 'warn', title: 'The grill server stopped.' }),
    /role="alert"/,
  );
  assert.match(
    ui.Banner({ title: 'This grill is finished.' }),
    /role="status"/,
  );
});

test('ActionBar: only the summary is announced, so the timer stays silent; small screens get More', () => {
  const bar = ui.ActionBar({
    signal: 'working',
    status: 'Sent 3',
    detail: 'Agent working · 1m 12s',
    tools: [ui.Button({ label: 'Terms' })],
    primary: ui.Button({ label: 'Send' }),
  });
  assert.equal(count(bar, 'role="status"'), 1);
  assert.match(bar, /role="status">Sent 3</);
  assert.match(bar, /g-bar-more/);
  assert.equal(count(bar, '>Send<'), 1);
  assert.equal(
    count(
      ui.ActionBar({
        status: 'x',
        primary: ui.Button({ label: 'Send' }),
        narrowPrimary: ui.Button({ label: 'Finish' }),
      }),
      '>Finish<',
    ),
    1,
  );
});

test('ReadingMap: links to the questions and names the current one', () => {
  const map = ui.ReadingMap({
    rounds: [
      {
        label: 'Round 2',
        current: true,
        items: [
          {
            label: 'Q4',
            href: '#q4',
            state: 'Staged',
            pending: true,
            lines: 12,
            current: true,
          },
          { label: 'Q1', href: '#q1', state: 'Decided', decided: true },
        ],
      },
    ],
    left: '3 minutes left to read',
  });
  assert.match(map, /<nav[^>]*aria-label="Reading map"/);
  assert.match(map, /href="#q4" aria-current="true"/);
  assert.match(map, /g-map-decided/);
  assert.equal(
    map.match(/g-map-pending/g).length,
    1,
    'only an answer that is staged or sent is bold',
  );
});

// ---- tokens ----
const tokens = Object.fromEntries(
  [
    ...css.matchAll(/--color-([\w-]+):\s*light-dark\((#\w{6}),\s*(#\w{6})\)/g),
  ].map(([, n, light, dark]) => [n, { light, dark }]),
);
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const GROUNDS = ['bg', 'sheet', 'selected', 'note'];
type Pair = [fg: string, bg: string, min: number];
const PAIRS: Pair[] = [
  ...GROUNDS.flatMap((g): Pair[] => [
    ['ink', g, 4.5],
    ['ink-muted', g, 4.5],
    ['link', g, 4.5],
  ]),
  ['control', 'bg', 3],
  ['control', 'sheet', 3],
  ['link', 'flag', 4.5],
  ['ink', 'quiet', 4.5],
  ['on-marker', 'marker', 4.5],
  ['on-primary', 'primary', 4.5],
  ['on-recommend', 'recommend', 4.5],
  ['on-warn', 'warn', 4.5],
  ['error', 'warn', 3],
  ['error', 'sheet', 3],
  ['ok', 'sheet', 3],
];
for (const theme of ['light', 'dark'])
  test(`tokens: WCAG AA contrast in the ${theme} theme`, () => {
    for (const [fg, bg, min] of PAIRS) {
      assert.ok(tokens[fg] && tokens[bg], `${fg} and ${bg} are tokens`);
      const r = contrast(tokens[fg][theme], tokens[bg][theme]);
      assert.ok(r >= min, `${fg} on ${bg}: ${r.toFixed(2)} is below ${min}`);
    }
  });

test('ui.css: components use tokens, and nothing is loaded from the network', () => {
  const rules = css.slice(css.indexOf('/* ---- base ---- */'));
  assert.ok(rules.length > 1000);
  assert.deepEqual(rules.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.ok(!/url\(\s*["']?(https?:)?\/\//.test(css));
});
