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
  check: 'M4 10.5l4 4 8-9.5',
  pause: 'M7 4v12M13 4v12',
  plus: 'M10 4v12M4 10h12',
  minus: 'M4 10h12',
  alert: 'M10 2.5l8 14.5H2zM10 7.5v4.5M10 13.7v1.6',
  pencil: 'M3.5 16.5l1-4L14 3l3 3-9.5 9.5z',
};
export const Icon = (name: keyof typeof PATHS) =>
  h(
    'svg',
    {
      class: `g-icon g-icon-${name}`,
      viewBox: '0 0 20 20',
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
  variant?: 'primary' | 'soft' | 'quiet'; // primary: one in each view. soft: accept or add.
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
    busy && Spin(),
    esc(label),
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

type FlagProps = { label: string; tone?: 'info' | 'recommended' };
export const Flag = ({ label, tone }: FlagProps) =>
  h(
    'span',
    { class: cls('g-flag', tone === 'recommended' && 'g-flag-recommended') },
    esc(label),
  );

export const Marker = ({ textHtml }: { textHtml: string }) =>
  h('mark', { class: 'g-marker' }, textHtml);
/** Marks the bold first sentence, or all the text when there is none. */
function markLead(html: string) {
  const lead = /^\s*(<strong>.*?<\/strong>)/s.exec(html);
  return lead
    ? Marker({ textHtml: lead[1]! }) + html.slice(lead[0].length)
    : Marker({ textHtml: html });
}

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
        state === 'sent' ? Spin() : Icon('check'),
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
const VALUES: [Rating, string][] = [
  ['good', 'Good'],
  ['mixed', 'Mixed'],
  ['poor', 'Poor'],
  ['na', 'Does not apply'],
];
type RatingsProps = { axes?: Axis[]; ratings?: Record<string, Rating> | null };
export function Ratings({ axes = [], ratings }: RatingsProps) {
  // "Risk" becomes "risk" in the sentence, and "ROI" stays.
  const inSentence = (name: string) =>
    /^.[a-z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name;
  const groups = VALUES.map(([value, label]) => {
    const names = axes
      .filter(({ key }) => ratings?.[key] === value)
      .map(({ name }) => esc(inSentence(name)));
    return names.length && `<strong>${label}:</strong> ${names.join(', ')}.`;
  }).filter(Boolean);
  return groups.length ? h('p', { class: 'g-ratings' }, groups.join(' ')) : '';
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
    h('b', { class: 'g-key', 'aria-hidden': 'true' }, esc(k)),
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
        state === 'decided' ? markLead(textHtml) : textHtml,
      ),
      Ratings({ axes, ratings }),
      because(whyLabel || `Why ${k}`, whyHtml, 'g-why'),
    ),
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
        h(
          'p',
          { class: 'g-own-text' },
          state === 'decided' ? Marker({ textHtml: answerHtml }) : answerHtml,
        ),
      ),
    );
  }
  if (locked) return '';
  const [id, note] = [`${q}-own`, `${q}-own-note`];
  const data = { draft: 'free', q };
  return h(
    'div',
    { class: 'g-own' },
    Icon('pencil'),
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
      variant: 'soft',
      about: `for ${name}`,
      data: { act: 'stage-text', q },
    }),
    h(
      'p',
      { class: 'g-own-note', id: note },
      'This text is not staged. Send does not include it.',
    ),
  );
}

type OptionSheetProps = {
  labelledBy: string;
  multi?: boolean;
  options: string[];
  whyLabel?: string;
  whyHtml?: Text;
  own?: Text;
};
export const OptionSheet = ({
  labelledBy,
  multi,
  options,
  whyLabel = 'Why',
  whyHtml,
  own,
}: OptionSheetProps) =>
  h(
    'div',
    {
      class: 'g-sheet',
      role: multi ? 'group' : 'radiogroup',
      'aria-labelledby': labelledBy,
    },
    ...options,
    because(whyLabel, whyHtml, 'g-sheet-why'),
    own,
  );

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
    (level || reason) && h('span', {}, level, reason && `${esc(reason)}.`),
    deps && h('span', { class: 'g-muted' }, `After ${esc(deps)}`),
    ...tags.map((label) => Flag({ label })),
  ].filter(Boolean);
  return parts.length ? h('div', { class: 'g-meta' }, ...parts) : '';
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
    h('h3', { class: 'g-title', id: `${id}-title` }, titleHtml),
    bodyHtml && h('p', { class: 'g-lead' }, bodyHtml),
  );
export const Question = ({ id, parts }: { id: string; parts: Text[] }) =>
  h(
    'section',
    { class: 'g-question', id, 'aria-labelledby': `${id}-title` },
    ...parts,
  );
export const SelectHint = ({
  q,
  acceptLabel,
}: {
  q: string;
  acceptLabel?: Text;
}) =>
  h(
    'div',
    { class: 'g-hint' },
    h('b', {}, 'Select 1 or more'),
    acceptLabel &&
      TextLink({
        label: acceptLabel,
        about: `for ${upper(q)}`,
        data: { act: 'accept', q },
      }),
  );
export const Links = ({ links }: { links: Text[] }) =>
  h('div', { class: 'g-links' }, ...links);

type SuggestionProps = {
  q: string;
  textHtml: string;
  whyHtml?: Text;
  locked?: boolean;
};
export function Suggestion({ q, textHtml, whyHtml, locked }: SuggestionProps) {
  const about = `the suggestion for ${upper(q)}`;
  return h(
    'div',
    { class: 'g-suggestion' },
    h('b', {}, 'The agent suggests'),
    h(
      'div',
      { class: 'g-between' },
      h('p', { class: 'g-subtitle' }, textHtml),
      !locked &&
        Button({
          label: 'Accept',
          variant: 'soft',
          about,
          data: { act: 'accept', q },
        }),
    ),
    because('Why', whyHtml),
  );
}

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
    { class: 'g-staged' },
    h('b', {}, esc(label)),
    StateLabel({
      state,
      about: `"${label}" for ${upper(q)}`,
      data: { act: 'clear', q },
    }),
  );

type QuickCheckProps = HeadProps & {
  multi?: boolean;
  lead?: Text;
  answerHtml: string;
  acceptLabel?: string;
  state?: Mark | '';
  whyHtml?: Text;
  links?: Text[];
};
export function QuickCheck(props: QuickCheckProps) {
  const {
    id,
    multi,
    titleHtml,
    lead,
    answerHtml,
    acceptLabel = 'Accept',
    state,
    whyHtml,
    links,
    ...meta
  } = props;
  const clear = { act: 'clear', q: id };
  const accept = { act: 'accept', q: id };
  const answer = state
    ? h(
        'div',
        { class: 'g-staged' },
        h(
          'span',
          { class: 'g-row' },
          h('span', {
            class: cls('g-choice g-choice-on', multi && 'g-choice-box'),
            'aria-hidden': 'true',
          }),
          h('span', {}, answerHtml),
        ),
        StateLabel({ state, about: `the answer to ${upper(id)}`, data: clear }),
      )
    : h(
        'div',
        { class: 'g-between' },
        h('p', {}, lead && `${esc(lead)} `, h('strong', {}, answerHtml)),
        Button({
          label: acceptLabel,
          variant: 'soft',
          about: `for ${upper(id)}`,
          data: accept,
        }),
      );
  return h(
    'section',
    { class: 'g-quick', id, 'aria-labelledby': `${id}-title` },
    Meta({ q: id, ...meta }),
    h('h3', { class: 'g-subtitle', id: `${id}-title` }, titleHtml),
    answer,
    because('Why', whyHtml),
    links?.length && Links({ links }),
  );
}

type DecisionProps = {
  id: string;
  titleHtml: string;
  answerHtml?: string;
  deferred?: boolean;
  action?: Text;
};
export const Decision = ({
  id,
  titleHtml,
  answerHtml = '',
  deferred,
  action,
}: DecisionProps) =>
  h(
    'div',
    { class: 'g-decision', id },
    h(
      'div',
      {},
      h('p', { class: 'g-muted', id: `${id}-title` }, titleHtml),
      h(
        'p',
        {},
        deferred
          ? h('b', { class: 'g-row' }, Icon('pause'), 'Deferred')
          : Marker({ textHtml: answerHtml }),
      ),
    ),
    TextLink({
      label: action || (deferred ? 'Answer' : 'Change'),
      about: upper(id),
      data: { act: 'open', q: id },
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
      { class: cls('g-who', who === 'You' && !state && 'g-muted') },
      state === 'sent' && Spin(),
      h('span', {}, esc([who, time || state].filter(Boolean).join(' · '))),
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
    { class: 'g-composer' },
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
      variant: 'soft',
      about: button,
      data: { act: 'add', q },
    }),
    h(
      'p',
      { class: 'g-composer-note g-muted', id: note },
      'Send includes this text, also if you do not select Add.',
    ),
  );
}

type DiscussionProps = {
  title?: string;
  messages?: string[];
  empty?: string;
  older?: Text;
  composer?: Text;
};
export function Discussion(props: DiscussionProps) {
  const {
    title = 'Discussion of this question',
    messages = [],
    older,
    composer,
  } = props;
  const {
    empty = 'No messages. Ask anything about this question. The agent answers after the next Send.',
  } = props;
  return h(
    'div',
    { class: 'g-discussion' },
    h('h4', { class: 'g-heading' }, esc(title)),
    older,
    messages.length
      ? h('ol', { class: 'g-messages' }, ...messages)
      : muted(empty),
    composer,
  );
}

type ProsConsRow = { k: string; prosHtml?: string[]; consHtml?: string[] };
export function ProsCons({
  rows,
  title = 'Pros and cons',
}: {
  rows: ProsConsRow[];
  title?: string;
}) {
  const side = (name: string, icon: 'plus' | 'minus', items: string[] = []) =>
    h(
      'div',
      {},
      h('b', {}, name),
      h(
        'ul',
        {},
        ...items.map((item) => h('li', {}, Icon(icon), h('span', {}, item))),
      ),
    );
  return h(
    'div',
    { class: 'g-proscons' },
    h('h4', { class: 'g-heading' }, esc(title)),
    ...rows.map(({ k, prosHtml, consHtml }) =>
      h(
        'div',
        { class: 'g-proscons-row' },
        h('b', { class: 'g-key' }, esc(k)),
        side('Pros', 'plus', prosHtml),
        side('Cons', 'minus', consHtml),
      ),
    ),
  );
}

// ---- page ----
export const DocumentHead = ({
  title,
  intentHtml,
}: {
  title: string;
  intentHtml?: Text;
}) =>
  h(
    'header',
    { class: 'g-doc-head' },
    h('h1', {}, esc(title)),
    intentHtml && h('p', { class: 'g-muted' }, intentHtml),
  );
export const SectionHead = ({
  id,
  title,
  detail,
}: {
  id?: string;
  title: string;
  detail?: Text;
}) =>
  h(
    'header',
    { class: 'g-section-head', id },
    h('h2', { id: id && `${id}-title` }, esc(title)),
    muted(detail),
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
    h('div', {}, h('p', { class: 'g-subtitle' }, esc(title)), muted(text)),
  );

export type MapItem = {
  label: string;
  href: string;
  state: string;
  kind?: string;
  lines?: number; // the length of the question, as lines of text
  current?: boolean;
  decided?: boolean;
  pending?: boolean; // staged or sent
};
export type MapRound = { label: string; current?: boolean; items: MapItem[] };
export function ReadingMap({
  rounds,
  left,
}: {
  rounds: MapRound[];
  left?: Text;
}) {
  const item = ({
    label,
    href,
    state,
    lines = 2,
    current,
    decided,
    pending,
  }: MapItem) => {
    const bars = {
      class: cls('g-map-lines', decided && 'g-map-decided'),
      style: `--lines:${Math.max(1, Math.min(20, lines))}`,
      'aria-hidden': 'true',
    };
    return h(
      'li',
      {},
      h(
        'a',
        { href, 'aria-current': current ? 'true' : undefined },
        h('span', {}, esc(label)),
        h('span', bars),
        h(
          'span',
          { class: cls('g-map-state', pending && 'g-map-pending') },
          esc(state),
        ),
      ),
    );
  };
  const round = ({ label, current, items }: MapRound) =>
    h('h2', { class: cls(!current && 'g-muted') }, esc(label)) +
    h('ol', {}, ...items.map(item));
  return h(
    'nav',
    { class: 'g-map', 'aria-label': 'Reading map' },
    ...rounds.map(round),
    muted(left),
  );
}
/** The questions in the More panel, where the reading map has no space. */
export const QuestionList = ({
  items,
}: {
  items: Pick<MapItem, 'label' | 'href' | 'state'>[];
}) =>
  h('h3', { class: 'g-heading' }, 'Questions') +
  h(
    'ul',
    { class: 'g-question-list' },
    ...items.map(({ label, href, state }) =>
      h(
        'li',
        {},
        h(
          'a',
          { href },
          h('b', {}, esc(label)),
          h('span', { class: 'g-muted' }, esc(state)),
        ),
      ),
    ),
  );

type ActionBarProps = {
  signal?: SignalKind;
  status: string;
  detail?: Text;
  tools?: Text[];
  primary?: Text;
  narrowPrimary?: Text; // replaces primary on a small screen, which has space for More and 1 button
};
export function ActionBar({
  signal,
  status,
  detail,
  tools = [],
  primary,
  narrowPrimary,
}: ActionBarProps) {
  const primaries = narrowPrimary
    ? h('span', { class: 'g-bar-wide' }, primary) +
      h('span', { class: 'g-bar-narrow' }, narrowPrimary)
    : primary && h('span', { class: 'g-bar-primary' }, primary);
  const line = { class: cls('g-bar-detail', signal !== 'warn' && 'g-muted') };
  return h(
    'footer',
    { class: 'g-bar' },
    h(
      'div',
      { class: 'g-bar-in' },
      h(
        'div',
        { class: 'g-bar-status' },
        h('p', { role: 'status' }, esc(status)),
        detail && h('p', line, Signal(signal), h('span', {}, esc(detail))),
      ),
      h(
        'div',
        { class: 'g-bar-actions' },
        h('span', { class: 'g-bar-tools' }, ...tools),
        h(
          'span',
          { class: 'g-bar-more' },
          Button({ label: 'More', data: { act: 'more' } }),
        ),
        primaries,
      ),
    ),
  );
}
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
    h(
      'div',
      { class: 'g-bar-in' },
      h(
        'div',
        { class: 'g-bar-status' },
        h('p', {}, esc(title)),
        muted(detail),
      ),
      h('div', { class: 'g-bar-actions' }, ...actions),
    ),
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

type ChoicesProps = {
  name: string;
  legend: string;
  options: [value: string, label: string][];
  value?: string;
};
export const Choices = ({ name, legend, options, value }: ChoicesProps) =>
  h(
    'fieldset',
    { class: 'g-choices' },
    h('legend', {}, esc(legend)),
    ...options.map(([v, label]) =>
      h(
        'label',
        {},
        h('input', { type: 'radio', name, value: v, checked: v === value }),
        h('span', {}, esc(label)),
      ),
    ),
  );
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
    { class: 'g-check' },
    h('input', {
      type: 'checkbox',
      class: 'g-choice',
      id,
      checked,
      'aria-describedby': helpId,
    }),
    h(
      'div',
      {},
      h('label', { for: id }, esc(label)),
      help && h('p', { class: 'g-muted', id: helpId }, esc(help)),
    ),
  );
}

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
