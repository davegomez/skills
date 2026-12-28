// Renders the design system (skills/grill-with-ui/page/ui.ts and ui.css) with sample data.
//   bun supporting/grill-with-ui/ui-gallery.ts <folder>   writes main.html and states.html there
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { esc } from '../../skills/grill-with-ui/lib/html.ts';
import type { Rating } from '../../skills/grill-with-ui/lib/types.ts';
import * as ui from '../../skills/grill-with-ui/page/ui.ts';

const skill = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../skills/grill-with-ui',
);

const AXES = [
  { key: 'ux', name: 'User experience' },
  { key: 'correct', name: 'Technical correctness' },
  { key: 'risk', name: 'Risk' },
  { key: 'cost', name: 'Cost' },
];
const rate = (...v: Rating[]) =>
  Object.fromEntries(AXES.map((a, i) => [a.key, v[i]!]));
const REC = { label: 'Recommended', tone: 'recommended' } as const;

type Props<
  K extends {
    [Name in keyof typeof ui]: (typeof ui)[Name] extends (
      props: never,
    ) => string
      ? Name
      : never;
  }[keyof typeof ui],
> = Parameters<(typeof ui)[K]>[0];
type Sample = Omit<Props<'QuestionHead'>, 'id'> & {
  id: string;
  multi?: boolean;
  options: (Partial<Props<'Option'>> & { k: string; textHtml: string })[];
};
type Look = {
  states?: Record<string, ui.Mark>;
  was?: Record<string, string>;
  own?: Partial<Props<'OwnAnswer'>>;
  tags?: string[];
  action?: { label: string; state: ui.Mark };
  discussion?: Partial<Talk>;
  locked?: boolean;
  links?: string[];
};
type Talk = Props<'Discussion'> & { value: string };
const Q4: Sample = {
  id: 'q4',
  levelName: 'Decide carefully',
  reason: 'High stakes, close call',
  deps: 'Q1, Q2',
  titleHtml: 'Two people edit the same report offline. Who wins?',
  bodyHtml:
    'Conflicts are rare: near 1 in 200 syncs. But a report can contain a safety note, and a bad rule can hide that note with no message. This rule also decides what the report history must store.',
  options: [
    {
      k: 'A',
      textHtml:
        '<strong>The newest save wins.</strong> The other edit goes to the report history, and nobody gets a message.',
      ratings: rate('good', 'poor', 'poor', 'good'),
    },
    {
      k: 'B',
      flag: REC,
      textHtml:
        '<strong>The app merges each field.</strong> It asks a person only when 2 people change the same field.',
      ratings: rate('good', 'good', 'good', 'mixed'),
      whyHtml:
        'Most conflicts touch different fields, so people see few questions. The weakest point is cost: each sync does 1 more comparison.',
    },
    {
      k: 'C',
      textHtml:
        '<strong>The second person selects.</strong> The app shows the 2 versions each time, and the second person keeps 1 of them.',
      ratings: rate('poor', 'good', 'good', 'good'),
    },
  ],
};
const Q5: Sample = {
  id: 'q5',
  levelName: 'Check',
  reason: 'High stakes, clear answer',
  titleHtml: 'Where does the app keep edits that wait to sync?',
  bodyHtml: 'The queue can hold up to 30 days of work.',
  options: [
    {
      k: 'A',
      flag: REC,
      textHtml:
        '<strong>In the app database.</strong> The edits use the same SQLite file as the reports.',
      ratings: rate('good', 'good', 'good', 'mixed'),
      whyHtml:
        'A crash cannot separate the edits from their reports. The weakest point is cost: the database grows until the next sync.',
    },
    {
      k: 'B',
      textHtml:
        '<strong>In a separate file.</strong> The app writes the edits to a log.',
      ratings: rate('good', 'mixed', 'poor', 'good'),
    },
  ],
};
const Q8: Sample = {
  id: 'q8',
  multi: true,
  levelName: 'Decide carefully',
  reason: 'High stakes, close call',
  titleHtml: 'Which files can people add offline?',
  bodyHtml:
    'Each file type needs storage on the phone and a rule for large files.',
  options: [
    {
      k: 'A',
      flag: REC,
      textHtml: '<strong>Photos.</strong> Most reports have 2 to 6 photos.',
      ratings: rate('good', 'good', 'good', 'mixed'),
    },
    {
      k: 'B',
      flag: REC,
      textHtml:
        '<strong>Voice notes.</strong> People use them when they wear gloves.',
      ratings: rate('good', 'good', 'mixed', 'mixed'),
    },
    {
      k: 'C',
      textHtml: '<strong>PDF files.</strong> A file can be larger than 50 MB.',
      ratings: rate('mixed', 'good', 'poor', 'poor'),
    },
  ],
};
const Q7: Sample = {
  id: 'q7',
  levelName: 'Your call',
  reason: 'A question of taste',
  titleHtml: 'What does the sync badge say?',
  options: [
    { k: 'A', textHtml: '<strong>“Waiting to sync”</strong>' },
    {
      k: 'B',
      flag: { label: 'My lean' },
      textHtml: '<strong>“Saved on this phone”</strong>',
      whyLabel: 'Why I lean to B',
      whyHtml: 'It tells the person that the work is safe.',
    },
  ],
};
const THREAD: [who: string, time: string, html: string][] = [
  ['You', '14:28', 'What happens to a photo that 2 people replace?'],
  [
    'Agent',
    '14:32',
    'A photo is 1 field. The report keeps the 2 photos, and the second person selects 1.',
  ],
];

// states: { B: "staged" } sets the state of an option. The other keys go to the parts of the question.
let serial = 0;
function question(
  q: Sample,
  {
    states = {},
    was = {},
    own = {},
    tags,
    action,
    discussion,
    locked,
    links,
  }: Look = {},
) {
  const id = q.id + (serial++ ? `-${serial}` : '');
  const options = q.options.map((o) =>
    ui.Option({
      q: id,
      multi: q.multi,
      axes: AXES,
      locked,
      ...o,
      state: states[o.k],
      checked: !!states[o.k],
      was: was[o.k],
    }),
  );
  return ui.Question({
    id,
    parts: [
      ui.QuestionHead({ ...q, id, tags }),
      action && ui.StagedAction({ q: id, ...action }),
      q.multi &&
        ui.SelectHint({ q: id, acceptLabel: 'Accept the recommended A + B' }),
      ui.OptionSheet({
        labelledBy: `${id}-title`,
        multi: q.multi,
        options,
        own: ui.OwnAnswer({ q: id, locked, ...own }),
        ...(q.multi
          ? {
              whyLabel: 'Why A + B',
              whyHtml: 'These 2 types cover 97% of the current uploads.',
            }
          : {}),
      }),
      !locked &&
        ui.Links({
          links: links || [
            ui.TextLink({ label: 'Explore deeper', about: `question ${id}` }),
            ui.TextLink({ label: 'Defer this question', about: id }),
          ],
        }),
      discussion && talk(id, discussion),
    ],
  });
}
const talk = (
  id: string,
  {
    messages = THREAD.map(([who, time, html]) =>
      ui.Message({ who, time, html }),
    ),
    value,
    ...rest
  }: Partial<Talk> = {},
) =>
  ui.Discussion({
    messages,
    composer: ui.Composer({
      q: id,
      id: `${id}-thread`,
      about: `for ${id}`,
      value,
    }),
    ...rest,
  });
const staged = ui.Message({
  who: 'You',
  state: 'staged',
  html: 'Then keep the old photo in the history too.',
  data: { act: 'remove', i: 0 },
});
const quick = (
  q: Partial<Props<'QuickCheck'>> & { id: string; titleHtml: string },
  props?: Partial<Props<'QuickCheck'>>,
) => {
  const id = `${q.id}-${++serial}`;
  return ui.QuickCheck({
    answerHtml: 'A. In the app database.',
    acceptLabel: 'Accept A',
    links: [
      ui.TextLink({ label: 'Read the 2 options', about: `of ${id}` }),
      ui.TextLink({ label: 'Ask a question', about: `about ${id}` }),
    ],
    whyHtml: 'A crash cannot separate the edits from their reports.',
    ...q,
    id,
    ...props,
  });
};
const Q6 = {
  id: 'q6',
  levelName: 'Skim',
  reason: 'Low stakes',
  titleHtml: 'When does a failed sync try again?',
  answerHtml: 'A. After 1, 5, and 15 minutes.',
  whyHtml: '',
};
type ButtonLook = Partial<Props<'Button'>>;
const btn = (label: string, props?: ButtonLook) =>
  ui.Button({ label, ...props });
const tools = (props: { visual?: ButtonLook; finish?: ButtonLook } = {}) => [
  btn('Terms · 6'),
  btn('Visualize', props.visual),
  btn('Settings'),
  btn('Finish grill', props.finish),
];
const send = (label = 'Send to Agent', disabled = false) =>
  btn(label, { variant: 'primary', disabled });
const off = { disabled: true };
const S3 = '3 staged: Q4 → B, +1 message · Q5 → A';

export function mainBody() {
  serial = 0;
  const map = ui.ReadingMap({
    left: '3 minutes left to read',
    rounds: [
      {
        label: 'Round 1',
        items: ['Q1', 'Q2', 'Q3'].map((label) => ({
          label,
          href: `#${label.toLowerCase()}`,
          state: 'Decided',
          decided: true,
        })),
      },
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
          {
            label: 'Q5',
            href: '#q5-2',
            state: 'Staged',
            pending: true,
            lines: 4,
          },
          { label: 'Q6', href: '#q6-3', state: 'Open', lines: 2 },
        ],
      },
    ],
  });
  const decisions = (
    [
      ['q1', 'What is the unit of sync?', 'Each field syncs on its own.'],
      ['q2', 'Who can edit offline?', 'Each person on the field team.'],
      [
        'q3',
        'How long does the phone keep offline edits?',
        '30 days, then the app asks the person to connect.',
      ],
    ] as const
  ).map(([id, titleHtml, answerHtml]) =>
    ui.Decision({ id, titleHtml, answerHtml }),
  );
  return `<div class="g-page">${map}<main class="g-doc">${ui.DocumentHead({ title: 'Offline sync', intentHtml: 'Let field teams edit reports with no connection, then merge the edits. The result goes to docs/offline-sync-design.md.' })}
    <div class="g-decisions">${decisions.join('')}</div>${ui.SectionHead({ title: 'Round 2', detail: '1 difficult decision and 2 quick checks' })}
    ${question(Q4, { states: { B: 'staged' }, discussion: { messages: [...THREAD.map(([who, time, html]) => ui.Message({ who, time, html })), staged] } })}
    ${ui.SectionHead({ title: '2 quick checks', detail: 'The agent proposes an answer. Accept it, or read the options.' })}${quick(Q5, { state: 'staged', answerHtml: '<strong>A.</strong> In the app database.' })}${quick(Q6)}</main></div>
    <div style="position:sticky;bottom:0">${ui.ActionBar({ status: S3, detail: 'Agent waiting for you · since 14:32', tools: tools(), primary: send('Send 3 to Agent') })}</div>`;
}

export function stateCells(): [name: string, html: string][] {
  serial = 0;
  type BarLook = Props<'ActionBar'> & {
    visual?: ButtonLook;
    finish?: ButtonLook;
    send?: string;
    sendOff?: boolean;
    narrow?: string;
  };
  const bar = (p: BarLook) =>
    ui.ActionBar({
      tools: tools(p),
      primary: send(p.send, p.sendOff),
      narrowPrimary: p.narrow,
      ...p,
    });
  const terms = [
    ui.Term({
      name: 'Sync unit',
      html: 'The smallest part of a report that syncs on its own.',
      avoid: 'record, chunk',
    }),
    ui.Term({
      name: 'Conflict',
      html: '2 offline edits of the same field.',
      avoid: 'collision',
    }),
  ];
  return [
    ['Open', question(Q5)],
    ['Answer staged', question(Q5, { states: { A: 'staged' } })],
    ['Answer sent', question(Q5, { states: { A: 'sent' } })],
    ['Answer decided', question(Q5, { states: { A: 'decided' } })],
    [
      'Decided A, change to B is staged',
      question(Q5, {
        states: { B: 'staged' },
        was: { A: 'Your decision now' },
      }),
    ],
    [
      'Text typed, not staged',
      question(Q5, { own: { draft: 'In the app database, but encrypted' } }),
    ],
    [
      'Text answer staged',
      question(Q5, {
        own: {
          state: 'staged',
          answerHtml: 'In the app database, but encrypted.',
        },
      }),
    ],
    [
      'Text answer decided',
      question(Q5, {
        own: {
          state: 'decided',
          answerHtml: 'In the app database, but encrypted.',
        },
      }),
    ],
    [
      'Defer staged',
      question(Q5, {
        action: { label: 'Defer this question', state: 'staged' },
      }),
    ],
    [
      'Deferred, reopen sent',
      question(Q5, {
        tags: ['Deferred'],
        action: { label: 'Reopen this question', state: 'sent' },
      }),
    ],
    [
      'Reopened, new recommendation',
      question(Q5, { tags: ['Reopened', 'New recommendation'] }),
    ],
    ['Read only', question(Q5, { states: { A: 'decided' }, locked: true })],
    [
      'Multiple choice, 2 staged',
      question(Q8, { states: { A: 'staged', C: 'staged' } }),
    ],
    ['Your call', question(Q7)],
    [
      'No options, only a suggestion',
      ui.Question({
        id: 'q9',
        parts: [
          ui.QuestionHead({
            id: 'q9',
            levelName: 'Your call',
            reason: 'A question of taste',
            titleHtml: 'What is the name of this feature in the app?',
          }),
          ui.Suggestion({
            q: 'q9',
            textHtml: 'Work offline',
            whyHtml:
              'It is short, and people know these words from other apps.',
          }),
          ui.OptionSheet({
            labelledBy: 'q9-title',
            multi: true,
            options: [],
            own: ui.OwnAnswer({ q: 'q9', placeholder: 'Write your answer' }),
          }),
        ],
      }),
    ],
    ['Quick check', quick(Q5)],
    ['Quick check staged', quick(Q5, { state: 'staged' })],
    ['Quick check sent', quick(Q5, { state: 'sent' })],
    [
      'Quick check, your call',
      quick(Q7, {
        lead: 'My lean:',
        answerHtml: 'B. “Saved on this phone”',
        acceptLabel: 'Accept B',
      }),
    ],
    [
      'Decision, long and deferred',
      `<div class="g-decisions">${ui.Decision({ id: 'q3', titleHtml: 'What does the app do when a different person signs in?', answerHtml: 'The app keeps the edits for the first person, encrypts them, and shows the second person only the number of edits that wait.' })}${ui.Decision({ id: 'q6', titleHtml: 'What does the sync badge say?', deferred: true })}</div>`,
    ],
    ['No messages', talk('t1', { messages: [] })],
    [
      'Message sent, text typed',
      talk('t2', {
        messages: [
          ui.Message({
            who: 'You',
            state: 'sent',
            html: 'Then keep the old photo in the history too.',
          }),
        ],
        value: 'And the video?',
        older: ui.TextLink({ label: 'Show 8 older messages' }),
      }),
    ],
    [
      'Pros and cons',
      ui.ProsCons({
        rows: [
          {
            k: 'A',
            prosHtml: ['Nobody must decide', 'No new screen'],
            consHtml: ['A safety note can disappear'],
          },
          {
            k: 'B',
            prosHtml: ['Few questions for people'],
            consHtml: ['1 more comparison in each sync'],
          },
        ],
      }),
    ],
    [
      'Note',
      ui.Note({
        html: 'I read <code>sync.ts</code>. The app already stores a time for each field, so Q4 needs no data migration.',
      }),
    ],
    [
      'Banners',
      ui.Banner({
        tone: 'warn',
        title: 'The grill server stopped.',
        html: 'Your staged answers are safe in this browser. Resume the grill from the terminal, and this page connects again.',
      }) +
        ui.Banner({
          title: 'This grill is finished.',
          html: 'The design doc is in docs/offline-sync-design.md.',
        }),
    ],
    [
      'Wait',
      ui.Wait({
        title: 'The agent prepares the first questions.',
        text: 'You can leave this page open. The questions appear here.',
      }),
    ],
    [
      'Terms',
      ui.Panel({
        id: 'p1',
        title: 'Terms',
        open: true,
        children: [ui.TermList({ terms })],
      }),
    ],
    [
      'Terms, empty',
      ui.Panel({
        id: 'p2',
        title: 'Terms',
        open: true,
        children: [
          ui.TermList({
            terms: [],
            empty:
              'No terms yet. The agent adds a word here when its meaning is clear.',
          }),
        ],
      }),
    ],
    [
      'Settings',
      ui.Panel({
        id: 'p3',
        title: 'Settings',
        open: true,
        children: [
          ui.Choices({
            name: 'theme',
            legend: 'Theme',
            options: [
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ],
            value: 'system',
          }),
          ui.Checkbox({
            id: 'sub',
            label: 'Use a subagent for the visual',
            help: 'The agent can continue the grill while the subagent draws.',
            checked: true,
          }),
        ],
      }),
    ],
    [
      'More',
      ui.Panel({
        id: 'p4',
        title: 'More',
        open: true,
        children: [
          ...tools(),
          ui.QuestionList({
            items: [
              { label: 'Q4', href: '#q4', state: 'Open, difficult' },
              { label: 'Q1–Q3', href: '#q1', state: 'Decided' },
            ],
          }),
        ],
      }),
    ],
    [
      'Pros and cons requested',
      ui.Links({
        links: [
          ui.Busy({ label: 'The agent writes the pros and cons' }),
          ui.TextLink({ label: 'Defer this question' }),
        ],
      }),
    ],
    [
      'Visual strips',
      [
        ui.VisualStrip({
          kind: 'Prototype',
          detail: 'version 2 at 14:51, with the conflict screen',
          action: ui.TextLink({ label: 'Draw it again' }),
        }),
        ui.VisualStrip({
          kind: 'Prototype',
          detail: 'version 2 is older than your last decisions',
          action: btn('Draw it again', { variant: 'soft' }),
        }),
        ui.VisualStrip({
          tone: 'warn',
          detail: 'The visual is not ready after 10 minutes.',
          action: ui.TextLink({ label: 'Draw it again' }),
        }),
      ].join(''),
    ],
    [
      'Bar: nothing staged',
      bar({
        status: 'Nothing staged',
        detail: 'Agent waiting for you · since 14:32',
        sendOff: true,
      }),
    ],
    [
      'Bar: text not staged',
      bar({
        status: `${S3}. The text on Q6 is not staged.`,
        signal: 'warn',
        detail: 'Select Stage text to include it',
        send: 'Send 3 to Agent',
      }),
    ],
    [
      'Bar: agent working',
      bar({
        status: 'Sent 3 to the agent',
        signal: 'working',
        detail: 'Agent working · 1m 12s',
        sendOff: true,
        visual: off,
        finish: off,
      }),
    ],
    [
      'Bar: no agent is listening',
      bar({
        status: S3,
        signal: 'idle',
        detail: 'No agent is listening. A Send waits until the agent resumes.',
        send: 'Send 3 to Agent',
      }),
    ],
    [
      'Bar: all decided',
      bar({
        status: 'All questions are decided',
        detail: 'Finish writes the design doc',
        finish: { variant: 'primary' },
        sendOff: true,
        narrow: btn('Finish grill', { variant: 'primary' }),
      }),
    ],
    [
      'Bar: first visual in progress',
      bar({
        status: 'Nothing staged',
        detail: 'Agent waiting for you · since 14:32',
        visual: { label: 'Drawing', busy: true },
        sendOff: true,
      }),
    ],
    [
      'Bar: confirm finish',
      ui.Confirm({
        title: 'Finish this grill?',
        detail:
          'The agent gets the 3 staged items, writes the design doc, and stops.',
        actions: [btn('Cancel'), btn('Finish grill', { variant: 'primary' })],
      }),
    ],
    [
      'Bar: finished',
      ui.ActionBar({
        signal: 'done',
        status: '6 decisions, 1 deferred',
        detail: 'Finished at 15:06',
        tools: [btn('Terms · 6'), btn('Settings')],
      }),
    ],
  ];
}
export const statesBody = () =>
  `<style>.cell{margin-bottom:56px}.cell>.name{margin:0 0 14px;font-size:1rem}.cell .g-panel{position:static;margin:0}</style><div class="g-page"><main class="g-doc"><h1 class="g-sr">Component states</h1>${stateCells()
    .map(
      ([name, html]) =>
        `<div class="cell"><h2 class="name g-muted">${esc(name)}</h2>${html}</div>`,
    )
    .join('')}</main></div>`;

// The link points at the real ui.css, so its relative font addresses work.
export const document = (
  body: string,
  { theme = 'system', title = 'Grill design system' } = {},
) =>
  `<!doctype html><html lang="en" data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="${pathToFileURL(join(skill, 'page/ui.css'))}"></head><body>${body}</body></html>`;

export function writeGallery(
  folder: string,
  options?: { theme?: string; title?: string },
) {
  mkdirSync(folder, { recursive: true });
  for (const [name, body] of Object.entries({
    main: mainBody(),
    states: statesBody(),
  }))
    writeFileSync(join(folder, `${name}.html`), document(body, options));
  return resolve(folder);
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (!process.argv[2]) {
    console.error('usage: ui-gallery.ts <folder>');
    process.exit(2);
  }
  console.log(writeGallery(process.argv[2]));
}
