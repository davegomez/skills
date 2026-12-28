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
    ui.PageHead({ title: XSS, path: XSS }),
    ui.OptionSheet({
      labelledBy: XSS,
      axes: [{ key: 'a', name: XSS }],
      options: [],
    }),
    ui.QuestionList({
      rounds: [
        {
          label: XSS,
          items: [
            { id: XSS, title: XSS, state: XSS, detail: XSS, answer: XSS },
          ],
        },
      ],
    }),
    ui.VisualStrip({ kind: XSS, detail: XSS }),
    ui.Wait({ title: XSS, text: XSS }),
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

test('Option: the bold first words are its title, and other bold text stays in the line', () => {
  const option = (textHtml: string) => ui.Option({ q: 'q', k: 'A', textHtml });
  assert.match(
    option('<strong>Merge.</strong> Each <strong>field</strong>.'),
    /<strong class="g-option-title">Merge\.<\/strong> Each <strong>field<\/strong>\./,
  );
  assert.doesNotMatch(
    option('Merge each <strong>field</strong>.'),
    /g-option-title/,
  );
});

test('Ratings: 1 cell for each axis in its own column, unrated and unknown values left out', () => {
  const axes = [
    { key: 'ux', name: 'User experience' },
    { key: 'x', name: 'Extra' },
    { key: 'risk', name: 'Risk' },
  ];
  assert.equal(
    ui.Ratings({
      axes,
      ratings: { ux: 'poor', risk: 'good', x: 'toString' as never },
    }),
    '<ul class="g-ratings">' +
      '<li style="--column:1" data-value="poor"><span class="g-rating-axis">User experience: </span><span class="g-rating">Poor</span></li>' +
      '<li style="--column:3" data-value="good"><span class="g-rating-axis">Risk: </span><span class="g-rating">Good</span></li>' +
      '</ul>',
  );
  assert.match(ui.Ratings({ axes, ratings: { ux: 'na' } }), /Does not apply/);
  assert.equal(ui.Ratings({ axes, ratings: null }), '');
  assert.equal(ui.Ratings({ axes, ratings: {} }), '');
});

test('OptionSheet: column heads for 1 to 4 axes, and no table for more', () => {
  const axes = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ key: `a${i}`, name: `Axis ${i}` }));
  const sheet = (n: number) =>
    ui.OptionSheet({ labelledBy: 'q4-title', axes: axes(n), options: ['x'] });
  assert.match(sheet(4), /class="g-sheet g-sheet-table" style="--axes:4"/);
  assert.match(
    sheet(4),
    /<div class="g-axes" aria-hidden="true"><span>Axis 0</,
  );
  for (const n of [0, 5]) assert.doesNotMatch(sheet(n), /g-axes|g-sheet-table/);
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
    /<p class="g-own-text">Mine<\/p>/,
  );
  assert.equal(ui.OwnAnswer({ q: 'q4', locked: true }), '');
});

test('icons are hidden from a screen reader', () => {
  const html = [
    ui.StateLabel({ state: 'staged' }),
    ui.Banner({ tone: 'warn', title: 'x' }),
    ui.ProsCons({
      id: 'q',
      rows: [{ k: 'A', prosHtml: ['x'], consHtml: ['y'] }],
    }),
  ].join('');
  assert.equal(count(html, '<svg'), 4);
  assert.equal(count(html, 'aria-hidden="true"'), 4);
});

test('ToolGroup: the parts of 1 control have 1 name, and an empty group is nothing', () => {
  assert.equal(
    ui.ToolGroup({ label: 'Visual', tools: ['<a></a>', false, '<b></b>'] }),
    '<div class="g-group" role="group" aria-label="Visual"><a></a><b></b></div>',
  );
  assert.equal(ui.ToolGroup({ label: 'Visual', tools: ['', false] }), '');
});

test('Button: a count is a part of the name', () => {
  const button = ui.Button({ label: 'Terms', icon: 'book', count: 2 });
  assert.match(button, /<svg.*<\/svg>Terms <span class="g-count">2<\/span>/);
  assert.doesNotMatch(ui.Button({ label: 'Terms', count: 0 }), /g-count/);
});

test('ThemeToggle: its name has the theme and the next one, and each theme has its own icon', () => {
  const icons = (['system', 'light', 'dark'] as const).map((theme) => {
    const html = ui.ThemeToggle({ theme, next: 'dark' });
    assert.ok(html.includes(`aria-label="Theme: ${theme}. Change to dark."`));
    return /<svg.*<\/svg>/.exec(html)![0];
  });
  assert.equal(new Set(icons).size, 3);
  for (const icon of icons) assert.match(icon, /aria-hidden="true"/);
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
  // Sent is not work in progress, so its icon does not move.
  for (const sent of [
    ui.Message({ who: 'You', state: 'sent', html: 'x' }),
    ui.StateLabel({ state: 'sent' }),
  ]) {
    assert.match(sent, /g-icon-sent/);
    assert.doesNotMatch(sent, /g-spin/);
  }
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

test('ActionBar: only the summary is announced, so the timer stays silent', () => {
  const bar = ui.ActionBar({
    signal: 'working',
    status: 'Sent 3',
    detail: 'Agent working · 1m 12s',
    actions: [ui.Button({ label: 'Send' })],
  });
  assert.equal(count(bar, 'role="status"'), 1);
  assert.match(bar, /role="status">Sent 3</);
  assert.equal(count(bar, '>Send<'), 1);
});

test('QuestionList: links with the title, the state and your answer, and the current one', () => {
  const list = ui.QuestionList({
    rounds: [
      {
        label: 'Round 2',
        items: [
          {
            id: 'q4',
            title: 'Who wins?',
            state: 'Open',
            detail: 'Decide carefully',
            current: true,
          },
          {
            id: 'q1',
            title: 'Which unit?',
            state: 'Decided',
            answer: 'A',
            kind: 'decided',
          },
        ],
      },
    ],
  });
  assert.match(list, /href="#q4" aria-current="true"/);
  assert.equal(count(list, 'aria-current'), 1);
  assert.match(list, /Who wins\?/);
  assert.match(list, /<b>Decide carefully<\/b>/);
  assert.equal(count(list, 'g-answer'), 1, 'only an answer has the badge');
  assert.match(
    list,
    /<span class="g-answer">A<\/span><span class="g-sr"><span>Decided/,
    'the answer shows the state, and a screen reader gets the word',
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
const GROUNDS = ['canvas', 'surface', 'surface-subtle'];
const STATES = ['staged', 'sent', 'decided', 'deferred', 'reopened'];
type Pair = [fg: string, bg: string, min: number];
const PAIRS: Pair[] = [
  ...GROUNDS.flatMap((g): Pair[] => [
    ['ink', g, 4.5],
    ['ink-muted', g, 4.5],
    ['control', g, 3],
  ]),
  ...STATES.flatMap((state): Pair[] => [
    ['ink', `state-${state}`, 4.5],
    ['ink-muted', `state-${state}`, 4.5],
  ]),
  ['ink', 'surface-tonal', 4.5],
  ['ink-muted', 'surface-tonal', 4.5],
  ['on-primary', 'primary', 4.5],
  ['on-disabled', 'disabled', 4.5],
  ['accent', 'accent-tint', 4.5],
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
