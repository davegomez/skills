// The design system of the grill page: functions that return HTML. ui.css has the styles.
// A prop whose name ends in Html is safe HTML already, from md(). Each other value is escaped here.
import { esc } from '../lib/html.ts';
import type { Axis, Rating } from '../lib/types.ts';

type Falsy = false | null | undefined | '' | 0;
type Text = string | Falsy;
/** { act: "clear", q: "q4" } becomes data-act and data-q. The page listens to them. */
type Data = Record<string, string | number | undefined>;
export type Mark = 'staged' | 'sent' | 'decided';

/** An element. Attributes are escaped. Children are HTML, and a falsy child is left out. */
function h(
  tag: string,
  { data = {}, ...attributes }: Record<string, unknown> & { data?: Data },
  ...children: Text[]
) {
  const all = [
    ...Object.entries(attributes),
    ...Object.entries(data).map(([key, value]) => [`data-${key}`, value]),
  ];
  const text = all.map(([name, value]) => {
    if (value === true) return ` ${name}`;
    return value === false || value === null || value === undefined
      ? ''
      : ` ${name}="${esc(value)}"`;
  });
  const start = `<${tag}${text.join('')}>`;
  return tag === 'input'
    ? start
    : `${start}${children.filter(Boolean).join('')}</${tag}>`;
}
const cls = (...names: Text[]) => names.filter(Boolean).join(' ') || undefined;
const upper = (id: string) => id.toUpperCase();
const muted = (text: Text) => text && h('p', { class: 'g-muted' }, esc(text));
const srOnly = (text: Text) =>
  text && h('span', { class: 'g-sr' }, ` ${esc(text)}`);
const because = (label: string, html: Text, name?: string) =>
  html && h('p', { class: name }, h('strong', {}, `${esc(label)}:`), ' ', html);

// ---- small parts ----
const PATHS = {
  check: 'M3.5 8.5l3 3 6-7',
  alert: 'M8 2.5l6 11H2zM8 6.5v3.2M8 11.4v.4',
  plus: 'M8 3.5v9M3.5 8h9',
  minus: 'M3.5 8h9',
  sent: 'M8 13V3.5M4 7.5l4-4 4 4',
  book: 'M8 4.2C6.6 3.2 4.6 2.9 2 3v9.4c2.6-.1 4.6.2 6 1.1 1.4-.9 3.4-1.2 6-1.1V3c-2.6-.1-4.6.2-6 1.2zM8 4.2v9.3',
  visual: 'M2 2.5h4.5V7H2zM9.5 9H14v4.5H9.5zM6.5 4.8h5.2V9',
  back: 'M6.5 3.5L2 8l4.5 4.5M2 8h12',
  system: 'M2 3h12v8H2zM5.5 13.5h5M8 11v2.5',
  light:
    'M8 5.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6zM8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9',
  dark: 'M13.4 9.6A5.8 5.8 0 0 1 6.4 2.6a5.8 5.8 0 1 0 7 7z',
};
/** A line icon. The text beside it says the same. */
const Icon = (name: keyof typeof PATHS) =>
  h(
    'svg',
    {
      class: `g-icon g-icon-${name}`,
      viewBox: '0 0 16 16',
      'aria-hidden': 'true',
    },
    h('path', { d: PATHS[name] }),
  );
export const Spin = () => h('span', { class: 'g-spin', 'aria-hidden': 'true' });

/** The state of the agent. idle: no agent listens. */
export type SignalKind = 'waiting' | 'working' | 'idle' | 'warn' | 'done';
export function Signal(kind: SignalKind = 'waiting') {
  if (kind === 'working') return Spin();
  if (kind === 'warn') return Icon('alert');
  return h('span', { class: `g-dot g-dot-${kind}`, 'aria-hidden': 'true' });
}

type ButtonProps = {
  label: string;
  about?: Text; // for screen readers: what the button is about
  variant?: 'primary' | 'quiet'; // primary: 1 in each view
  icon?: keyof typeof PATHS;
  count?: number;
  busy?: boolean;
  disabled?: boolean;
  id?: string;
  title?: string;
  data?: Data;
};
export const Button = ({
  label,
  about,
  variant = 'quiet',
  icon,
  count,
  busy,
  disabled,
  id,
  title,
  data,
}: ButtonProps) =>
  h(
    'button',
    {
      type: 'button',
      class: cls('g-button', variant !== 'quiet' && `g-button-${variant}`),
      id,
      title,
      disabled: Boolean(disabled || busy),
      'aria-busy': busy ? 'true' : undefined,
      data,
    },
    busy ? Spin() : icon && Icon(icon),
    esc(label),
    count && ` ${h('span', { class: 'g-count' }, String(count))}`,
    srOnly(about),
  );

type LinkProps = Pick<
  ButtonProps,
  'label' | 'about' | 'id' | 'disabled' | 'data'
> & { href?: string; term?: boolean };
export function TextLink({
  label,
  about,
  href,
  id,
  term,
  disabled,
  data,
}: LinkProps) {
  const name = cls('g-link', term && 'g-link-term');
  const text = [esc(label), srOnly(about)];
  return href === undefined
    ? h('button', { type: 'button', class: name, id, disabled, data }, ...text)
    : h('a', { class: name, id, href, data }, ...text);
}

export const Busy = ({ label }: { label: string }) =>
  h('b', { class: 'g-row g-busy' }, Spin(), esc(label));

type FlagProps = { label: string; tone?: 'agent' };
export const Flag = ({ label, tone }: FlagProps) =>
  h('span', { class: cls('g-flag', tone && `g-flag-${tone}`) }, esc(label));

/** The bold first words of an option are its title. */
const titled = (html: string) =>
  html.replace(/^\s*<strong>/, '<strong class="g-option-title">');

const MARKS: Record<Mark, string> = {
  staged: 'Staged',
  sent: 'Sent',
  decided: 'Decided',
};
export const StateLabel = ({
  state,
  about,
  data,
}: {
  state?: Mark | '';
  about?: Text;
  data?: Data;
}) =>
  state
    ? h(
        'span',
        { class: 'g-state' },
        Icon(state === 'sent' ? 'sent' : 'check'),
        h('b', {}, MARKS[state]),
        state === 'staged' && data && TextLink({ label: 'Clear', about, data }),
      )
    : '';

type FieldProps = {
  id: string;
  label: string;
  placeholder?: string;
  value?: string;
  describedBy?: string;
  data?: Data;
};
export const Field = ({
  id,
  label,
  placeholder = label,
  value = '',
  describedBy,
  data,
}: FieldProps) =>
  h(
    'textarea',
    {
      class: 'g-field',
      rows: 1,
      id,
      'aria-label': label,
      placeholder,
      'aria-describedby': describedBy,
      data,
    },
    `\n${esc(value)}`, // the parser drops this first line break, so a value that starts with one keeps it
  );

// ---- a question ----
const VALUES = new Map<string, string>([
  ['good', 'Good'],
  ['mixed', 'Mixed'],
  ['poor', 'Poor'],
  ['na', 'Does not apply'],
]);
const MAX_COLUMNS = 4; // with more axes, the ratings stay below the text of the option
type RatingsProps = { axes?: Axis[]; ratings?: Record<string, Rating> | null };
/** One cell for each axis. A cell keeps its column when the axis before it has no rating. */
export function Ratings({ axes = [], ratings }: RatingsProps) {
  const cells = axes.map(({ key, name }, i) => {
    const value = ratings?.[key];
    const word = value && VALUES.get(value);
    return (
      word &&
      h(
        'li',
        { style: `--column:${i + 1}`, data: { value } },
        h('span', { class: 'g-rating-axis' }, `${esc(name)}: `),
        h('span', { class: 'g-rating' }, word),
      )
    );
  });
  return cells.some(Boolean) ? h('ul', { class: 'g-ratings' }, ...cells) : '';
}

type OptionProps = RatingsProps & {
  q: string;
  k: string;
  textHtml: string;
  multi?: boolean;
  checked?: boolean;
  state?: Mark | '';
  flag?: FlagProps | Falsy;
  was?: Text;
  whyLabel?: Text;
  whyHtml?: Text;
  locked?: boolean;
};
export function Option(props: OptionProps) {
  const {
    q,
    k,
    textHtml,
    multi,
    checked,
    state,
    flag,
    was,
    ratings,
    axes,
    whyLabel,
    whyHtml,
    locked,
  } = props;
  const id = `${q}-${k}`;
  const type = multi ? 'checkbox' : 'radio';
  const label = StateLabel({
    state,
    about: `option ${k} of ${upper(q)}`,
    data: { act: 'clear', q, k },
  });
  const head = [flag && Flag(flag), was && h('b', {}, esc(was))]
    .filter(Boolean)
    .join('');
  return h(
    'div',
    { class: 'g-option', 'data-state': state || undefined },
    h('input', {
      type,
      class: 'g-choice',
      id,
      name: q,
      value: k,
      checked,
      disabled: locked,
    }),
    h(
      'div',
      { class: 'g-option-text' },
      (head || label) &&
        h(
          'div',
          { class: 'g-option-head' },
          h('span', { class: 'g-row' }, head),
          label,
        ),
      h(
        'label',
        { for: id },
        h('span', { class: 'g-sr' }, `Option ${esc(k)}. `),
        titled(textHtml),
      ),
    ),
    Ratings({ axes, ratings }),
    because(whyLabel || `Why ${k}`, whyHtml, 'g-why'),
  );
}

type OwnAnswerProps = {
  q: string;
  draft?: string;
  state?: Mark | '';
  answerHtml?: string;
  placeholder?: string;
  locked?: boolean;
};
/** ui.css shows the Stage text button and its warning only while the field has text. */
export function OwnAnswer(props: OwnAnswerProps) {
  const {
    q,
    draft,
    state,
    answerHtml = '',
    placeholder = 'Write a different answer',
    locked,
  } = props;
  const name = upper(q);
  if (state) {
    const label = StateLabel({
      state,
      about: `your answer to ${name}`,
      data: { act: 'clear', q },
    });
    return h(
      'div',
      { class: 'g-option', 'data-state': state },
      h('span', { class: 'g-choice g-choice-on', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'g-option-text' },
        h('div', { class: 'g-option-head' }, h('b', {}, 'Your answer'), label),
        h('p', { class: 'g-own-text' }, answerHtml),
      ),
    );
  }
  if (locked) return '';
  const [id, note] = [`${q}-own`, `${q}-own-note`];
  const data = { draft: 'free', q };
  return h(
    'div',
    { class: 'g-prompt g-own' },
    Field({
      id,
      label: `${placeholder} to ${name}`,
      placeholder,
      value: draft,
      describedBy: note,
      data,
    }),
    Button({
      label: 'Stage text',
      about: `for ${name}`,
      data: { act: 'stage-text', q },
    }),
    h(
      'p',
      { class: 'g-prompt-note', id: note },
      'This text is not staged. Send does not include it.',
    ),
  );
}

type OptionSheetProps = {
  labelledBy: string;
  multi?: boolean;
  axes?: Axis[]; // the column heads, when an option has ratings
  options: string[];
  whyLabel?: string;
  whyHtml?: Text;
  own?: Text;
};
/** On a wide page the options are a table: 1 row for each option, 1 column for each axis. */
export function OptionSheet({
  labelledBy,
  multi,
  axes = [],
  options,
  whyLabel = 'Why',
  whyHtml,
  own,
}: OptionSheetProps) {
  const isTable = axes.length > 0 && axes.length <= MAX_COLUMNS;
  const heads = axes.map(({ name }) => h('span', {}, esc(name)));
  return h(
    'div',
    {
      class: cls('g-sheet', isTable && 'g-sheet-table'),
      style: `--axes:${axes.length || 1}`,
      role: multi ? 'group' : 'radiogroup',
      'aria-labelledby': labelledBy,
    },
    isTable && h('div', { class: 'g-axes', 'aria-hidden': 'true' }, ...heads), // each cell names its axis
    ...options,
    because(whyLabel, whyHtml, 'g-sheet-why'),
    own,
  );
}

type MetaProps = {
  levelName?: Text;
  reason?: Text;
  deps?: Text;
  tags?: string[];
};
export function Meta({
  q,
  levelName,
  reason,
  deps,
  tags = [],
}: MetaProps & { q: string }) {
  const data = { act: 'levels', q };
  const level =
    levelName &&
    TextLink({
      label: levelName,
      term: true,
      about: '(what the levels mean)',
      data,
    }) + (reason ? '. ' : '.');
  const parts = [
    h('b', {}, esc(upper(q))),
    (level || reason) && h('span', {}, level, reason && `${esc(reason)}.`),
    deps && h('span', { class: 'g-muted' }, `After ${esc(deps)}`),
    ...tags.map((label) => Flag({ label })),
  ].filter(Boolean);
  return h('div', { class: 'g-meta' }, ...parts);
}

type HeadProps = MetaProps & { id: string; titleHtml: string };
export const QuestionHead = ({
  id,
  titleHtml,
  bodyHtml,
  ...meta
}: HeadProps & { bodyHtml?: Text }) =>
  h(
    'header',
    { class: 'g-question-head' },
    Meta({ q: id, ...meta }),
    h('h2', { class: 'g-title', id: `${id}-title` }, titleHtml),
    bodyHtml && h('p', { class: 'g-lead' }, bodyHtml),
  );
export const Question = ({ id, parts }: { id: string; parts: Text[] }) =>
  h(
    'section',
    { class: 'g-question', id, 'aria-labelledby': `${id}-title` },
    ...parts,
  );
/** The commands of the question. They stay in 1 place, so Accept and Next do not move. */
export const QuestionFoot = ({
  links,
  actions,
}: {
  links: Text[];
  actions: Text[];
}) =>
  h(
    'footer',
    { class: 'g-foot' },
    h('div', { class: 'g-row' }, ...links),
    h('div', { class: 'g-row' }, ...actions),
  );

type SuggestionProps = { textHtml: string; whyHtml?: Text };
export const Suggestion = ({ textHtml, whyHtml }: SuggestionProps) =>
  h(
    'div',
    { class: 'g-suggestion' },
    h('p', {}, h('strong', {}, 'The agent suggests:'), ' ', textHtml),
    because('Why', whyHtml),
  );

/** A staged action that is not an answer: defer or reopen. */
export const StagedAction = ({
  q,
  label,
  state,
}: {
  q: string;
  label: string;
  state?: Mark;
}) =>
  h(
    'div',
    { class: 'g-staged', 'data-state': state },
    h('b', {}, esc(label)),
    StateLabel({
      state,
      about: `"${label}" for ${upper(q)}`,
      data: { act: 'clear', q },
    }),
  );

// ---- discussion ----
type MessageProps = {
  who: string;
  time?: Text;
  state?: 'staged' | 'sent' | 'not sent';
  html: string;
  data?: Data;
};
export const Message = ({ who, time, state, html, data }: MessageProps) =>
  h(
    'li',
    { class: 'g-message' },
    h(
      'p',
      { class: 'g-who' },
      state === 'sent' && Icon('sent'),
      h('b', {}, esc(who)),
      h('span', {}, esc(` ${time || state || ''}`)),
      state === 'staged' &&
        TextLink({ label: 'Remove', about: 'this message', data }),
    ),
    h('div', {}, html),
  );

type ComposerProps = {
  q: string;
  id: string;
  label?: string;
  value?: string;
  about?: Text;
};
export function Composer({
  q,
  id,
  label = 'Ask about this question',
  value,
  about,
}: ComposerProps) {
  const note = `${id}-note`;
  const name = about ? `${label} ${about}` : label;
  const button = about && `the message ${about}`;
  return h(
    'div',
    { class: 'g-prompt g-composer' },
    Field({
      id,
      label: name,
      placeholder: label,
      value,
      describedBy: note,
      data: { draft: 'thread', q },
    }),
    Button({
      label: 'Add',
      about: button,
      data: { act: 'add', q },
    }),
    h(
      'p',
      { class: 'g-prompt-note g-muted', id: note },
      'Send includes this text, with or without Add.',
    ),
  );
}

type DiscussionProps = {
  id: string;
  title?: string;
  before?: Text; // the pros and cons
  messages?: string[];
  empty?: string;
  older?: Text;
  composer?: Text;
};
/** The messages scroll, and the field below them stays. */
export function Discussion({
  id,
  title = 'Discussion',
  before,
  messages = [],
  empty = 'Ask anything about this question. The agent answers after the next Send.',
  older,
  composer,
}: DiscussionProps) {
  const thread = h(
    'div',
    { class: 'g-thread' },
    before,
    h('h2', { class: 'g-heading', id: `${id}-discussion-title` }, esc(title)),
    older,
    messages.length
      ? h('ol', { class: 'g-messages' }, ...messages)
      : muted(empty),
  );
  return thread + (composer || '');
}

type ProsConsRow = { k: string; prosHtml?: string[]; consHtml?: string[] };
export function ProsCons({
  id,
  rows = [],
  action,
}: {
  id: string;
  rows?: ProsConsRow[];
  action?: Text;
}) {
  const side = (name: string, icon: 'plus' | 'minus', items: string[] = []) =>
    items.length > 0 &&
    h(
      'ul',
      { 'aria-label': name },
      ...items.map((item) => h('li', {}, Icon(icon), h('span', {}, item))),
    );
  return h(
    'div',
    { class: 'g-proscons' },
    h(
      'div',
      { class: 'g-between' },
      h(
        'h2',
        { class: 'g-heading', id: `${id}-proscons-title` },
        'Pros and cons',
      ),
      action,
    ),
    ...rows.map(({ k, prosHtml, consHtml }) =>
      h(
        'div',
        { class: 'g-proscons-row' },
        h('b', {}, esc(k)),
        h(
          'div',
          {},
          side(`Pros of ${k}`, 'plus', prosHtml),
          side(`Cons of ${k}`, 'minus', consHtml),
        ),
      ),
    ),
  );
}

// ---- page ----
type PageHeadProps = {
  title: string;
  path?: Text; // where the design doc goes
  intentHtml?: Text;
  tools?: Text[];
};
export const PageHead = ({
  title,
  path,
  intentHtml,
  tools = [],
}: PageHeadProps) =>
  h(
    'header',
    { class: 'g-head' },
    h(
      'div',
      {},
      h(
        'div',
        { class: 'g-row g-head-title' },
        h('h1', {}, esc(title)),
        path && h('span', { class: 'g-path' }, esc(path)),
      ),
      intentHtml && h('p', {}, intentHtml),
    ),
    h('div', { class: 'g-row' }, ...tools),
  );
export const Note = ({
  label = 'Note from the agent',
  html,
}: {
  label?: string;
  html: string;
}) =>
  h('aside', { class: 'g-note' }, h('strong', {}, `${esc(label)}:`), ' ', html);

export function Banner({
  tone,
  title,
  html = '',
}: {
  tone?: 'warn';
  title: string;
  html?: string;
}) {
  return h(
    'div',
    {
      class: cls('g-banner', tone && 'g-banner-warn'),
      role: tone ? 'alert' : 'status',
    },
    Icon(tone ? 'alert' : 'check'),
    h('p', {}, h('strong', {}, esc(title)), ' ', html),
  );
}
export const Wait = ({ title, text }: { title: string; text?: string }) =>
  h(
    'div',
    { class: 'g-wait', role: 'status' },
    Spin(),
    h('div', {}, h('p', { class: 'g-heading' }, esc(title)), muted(text)),
  );

export type ListItem = {
  id: string;
  title: string;
  state: string;
  kind?: Mark | 'deferred' | 'reopened'; // the color of the row. An open question has none.
  detail?: Text; // the level, and what is new
  answer?: Text; // the letters of your answer
  current?: boolean;
};
export type ListRound = { label: string; items: ListItem[] };
export function QuestionList({ rounds }: { rounds: ListRound[] }) {
  const item = (props: ListItem) => {
    const { id, title, state, kind, detail, answer, current } = props;
    // The answer and the color say it, so the word is only for screen readers.
    const isQuiet = kind === 'decided' && !detail;
    return h(
      'li',
      {},
      h(
        'a',
        {
          href: `#${id}`,
          'aria-current': current ? 'true' : undefined,
          'data-state': kind,
        },
        h('span', { class: 'g-item-id' }, esc(upper(id))),
        h('span', { class: 'g-item-title' }, esc(title)),
        answer && h('span', { class: 'g-answer' }, esc(answer)),
        h(
          'span',
          { class: isQuiet ? 'g-sr' : 'g-item-state' },
          h('span', {}, esc(state)),
          detail && h('b', {}, esc(detail)),
        ),
      ),
    );
  };
  return rounds
    .map(
      ({ label, items }) =>
        h('h2', { class: 'g-list-round' }, esc(label)) +
        h('ol', { class: 'g-list' }, ...items.map(item)),
    )
    .join('');
}

type ActionBarProps = {
  signal?: SignalKind;
  status: string;
  detail?: Text;
  actions?: Text[];
};
export const ActionBar = ({
  signal,
  status,
  detail,
  actions = [],
}: ActionBarProps) =>
  h(
    'footer',
    { class: 'g-bar' },
    h(
      'div',
      { class: 'g-bar-status' },
      h('p', { role: 'status' }, esc(status)),
      detail &&
        h(
          'p',
          { class: cls('g-row', signal !== 'warn' && 'g-muted') },
          Signal(signal),
          h('span', {}, esc(detail)),
        ),
    ),
    h('div', { class: 'g-bar-actions' }, ...actions),
  );
export const Confirm = ({
  title,
  detail,
  actions,
}: {
  title: string;
  detail: string;
  actions: string[];
}) =>
  h(
    'footer',
    { class: 'g-bar', role: 'group', 'aria-label': title },
    h('div', { class: 'g-bar-status' }, h('p', {}, esc(title)), muted(detail)),
    h('div', { class: 'g-bar-actions' }, ...actions),
  );

type PanelProps = {
  id: string;
  title: string;
  children?: Text[];
  open?: boolean;
};
export const Panel = ({ id, title, children = [], open }: PanelProps) =>
  h(
    'dialog',
    { class: 'g-panel', id, open, 'aria-labelledby': `${id}-title` },
    h(
      'header',
      { class: 'g-between' },
      h('h2', { id: `${id}-title` }, esc(title)),
      TextLink({ label: 'Close', about: title, data: { act: 'close' } }),
    ),
    ...children,
  );

export const Term = ({
  name,
  html,
  avoid,
}: {
  name: string;
  html: string;
  avoid?: Text;
}) =>
  h(
    'div',
    { class: 'g-term' },
    h('dt', {}, esc(name)),
    h('dd', {}, html, muted(avoid && `Do not use: ${avoid}`)),
  );
export const TermList = ({
  terms,
  empty,
}: {
  terms: string[];
  empty?: Text;
}) => (terms.length ? h('dl', { class: 'g-terms' }, ...terms) : muted(empty));

type CheckboxProps = {
  id: string;
  label: string;
  help?: string;
  checked?: boolean;
};
export function Checkbox({ id, label, help, checked }: CheckboxProps) {
  const helpId = help && `${id}-help`;
  return h(
    'div',
    { class: 'g-check', title: help },
    h('input', {
      type: 'checkbox',
      class: 'g-choice',
      id,
      checked,
      'aria-describedby': helpId,
    }),
    h('label', { for: id }, esc(label)),
    help && h('span', { class: 'g-sr', id: helpId }, esc(help)),
  );
}

/** Tools for 1 purpose, joined in 1 control. */
export function ToolGroup({ label, tools }: { label: string; tools: Text[] }) {
  const attributes = { class: 'g-group', role: 'group', 'aria-label': label };
  return tools.some(Boolean) ? h('div', attributes, ...tools) : '';
}

export type Theme = 'system' | 'light' | 'dark';
/** One button for the 3 themes. It shows the theme that is on. */
export const ThemeToggle = ({ theme, next }: { theme: Theme; next: Theme }) => {
  const name = `Theme: ${theme}. Change to ${next}.`;
  return h(
    'button',
    {
      type: 'button',
      class: 'g-button g-theme',
      title: name,
      'aria-label': name,
      data: { act: 'theme' },
    },
    Icon(theme),
  );
};

type VisualStripProps = {
  kind?: string;
  detail: string;
  action?: Text;
  tone?: 'warn';
};
export const VisualStrip = ({ kind, detail, action, tone }: VisualStripProps) =>
  h(
    'div',
    { class: cls('g-strip', tone && 'g-strip-warn') },
    tone && Icon('alert'),
    h('p', {}, kind && `${h('strong', {}, esc(kind))} · `, esc(detail)),
    action,
  );
