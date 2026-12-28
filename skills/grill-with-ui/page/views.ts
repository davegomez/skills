// The parts of the page, made from the store with the components of ui.ts. Each function returns HTML.
import { esc } from '../lib/html.ts';
import {
  type Action,
  type Answer,
  type Choice,
  DEFAULT_AXES,
  isOpen,
  type Level,
  type MessageData,
  type QuestionData,
} from '../lib/types.ts';
import { md } from './markdown.ts';
import {
  canAct,
  currentRound,
  draftOf,
  drawnVisual,
  duration,
  grillKey,
  isAllSettled,
  isBadLink,
  isDrawingStuck,
  isExploring,
  isFinishing,
  isGone,
  isLocked,
  isNewVisual,
  isUnheard,
  isVisualizing,
  keysOf,
  local,
  pendingActions,
  pendingOn,
  screen,
  sendError,
  sendGate,
  showsVisual,
  stagedCount,
  state,
  typedAnswers,
  typedNotes,
  VISUAL,
  workingTime,
} from './store.ts';
import {
  ActionBar,
  Banner,
  Busy,
  Button,
  Checkbox,
  Choices,
  Composer,
  Confirm,
  Decision,
  Discussion,
  DocumentHead,
  Links,
  type MapItem,
  type MapRound,
  type Mark,
  Message,
  Note,
  Option,
  OptionSheet,
  OwnAnswer,
  Panel,
  ProsCons,
  Question,
  QuestionHead,
  QuestionList,
  QuickCheck,
  ReadingMap,
  SectionHead,
  SelectHint,
  type SignalKind,
  StagedAction,
  Suggestion,
  Term,
  TermList,
  TextLink,
  VisualStrip,
  Wait,
} from './ui.ts';

const LAST_MESSAGES = 6;
const WORDS_IN_LINE = 12;
const WORDS_IN_MINUTE = 200;

/** In the order of the page: first the questions that need the most of your attention. */
const LEVEL_TEXT: Record<Level, [name: string, meaning: string]> = {
  careful: [
    'Decide carefully',
    'High stakes and a close call. Your judgement changes the result.',
  ],
  yours: ['Your call', 'A question of taste. The agent has only a lean.'],
  check: [
    'Check',
    'High stakes, but the answer is clear. Read the reason and confirm.',
  ],
  skim: ['Skim', 'Low stakes. Accept, unless you see a problem.'],
};
const OUTCOMES = {
  defer: 'Defer this question',
  reopen: 'Reopen this question',
};

// ---- text ----
const nameOf = (id: string) => id.toUpperCase();
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const joined = (parts: (string | false | undefined)[], between: string) =>
  parts.filter(Boolean).join(between);
const byNumber = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true });
const sentence = (text: string) =>
  text && !/[.!?…]$/.test(text) ? `${text}.` : text;
function timeOf(iso?: string) {
  const date = new Date(iso ?? '');
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
/** The short form of an option: its bold first words, else all of it. */
const gist = (text = '') =>
  /^\s*\*\*(?!\s)([^*]+?)\*\*/.exec(text)?.[1] ?? text;

function answerHtml(
  q: QuestionData,
  answer?: Choice,
  { hasLetters = false } = {},
) {
  const keys = keysOf(answer);
  if (!keys.length) return md(answer?.text);
  const parts = keys.map((key) => {
    const text = md(gist(q.options?.find(({ k }) => k === key)?.text ?? key));
    return hasLetters ? `<strong>${esc(key)}.</strong> ${text}` : text;
  });
  return parts.join(hasLetters ? ' ' : ' + ');
}

const actionLink = (label: string, act: string, q: string, disabled = false) =>
  TextLink({ label, about: `(${nameOf(q)})`, disabled, data: { act, q } });

// ---- the state of a question ----
type Move = {
  mark?: 'staged' | 'sent';
  answer?: Answer | Action;
  other?: string;
};
/** What you did with a question that the agent did not record: staged first, then sent. */
function moveOf(q: QuestionData): Move {
  if (isLocked()) return {}; // the bar says what was not sent
  const { answer, defer, reopen } = local.staged[q.id] ?? {};
  if (answer || defer || reopen)
    return {
      mark: 'staged',
      answer,
      other: defer ? OUTCOMES.defer : reopen ? OUTCOMES.reopen : '',
    };
  const last = pendingOn(q.id).findLast(
    ({ type }) => type === 'answer' || type === 'defer' || type === 'reopen',
  );
  if (!last) return {};
  if (last.type === 'answer') return { mark: 'sent', answer: last };
  return {
    mark: 'sent',
    other: last.type === 'defer' ? OUTCOMES.defer : OUTCOMES.reopen,
  };
}

/** A question that the agent can almost answer alone. */
const isQuickType = (q: QuestionData) =>
  Boolean(q.level) &&
  q.level !== 'careful' &&
  (keysOf(q.rec).length > 0 || Boolean(q.rec.text));
const hasDraft = (q: QuestionData) =>
  Boolean(draftOf(q.id, 'free') || draftOf(q.id, 'thread'));
const hasTalk = (q: QuestionData) =>
  Boolean(q.thread?.length || local.staged[q.id]?.thread?.length) ||
  pendingOn(q.id).some(({ type }) => type === 'thread' || type === 'explore');
const isQuick = (q: QuestionData) =>
  isQuickType(q) &&
  isOpen(q) &&
  !local.opened[q.id] &&
  !q.explore &&
  !hasTalk(q) &&
  !hasDraft(q);
/** A settled question is one row, until you open it or change it. */
const isRow = (q: QuestionData) =>
  !isOpen(q) &&
  !local.opened[q.id] &&
  (isLocked() ||
    !(local.staged[q.id] || hasDraft(q) || pendingOn(q.id).length));
/** Low-stakes questions that one button accepts together. */
export const skims = () =>
  state.questions.filter(
    (q) => q.level === 'skim' && isQuick(q) && !moveOf(q).mark,
  );

function rounds(): [round: number, questions: QuestionData[]][] {
  const order = Object.keys(LEVEL_TEXT);
  const rank = (q: QuestionData) => order.indexOf(q.level ?? 'check');
  return [...Map.groupBy(state.questions, (q) => q.round)]
    .sort(([a], [b]) => a - b)
    .map(([round, all]) => {
      // A round from an older session has no levels, and keeps its order.
      const list = all.some((q) => q.level)
        ? all.toSorted((a, b) => rank(a) - rank(b) || byNumber(a.id, b.id))
        : all;
      return [
        round,
        [...list.filter((q) => !isQuickType(q)), ...list.filter(isQuickType)],
      ];
    });
}

// ---- a question ----
const messageHtml = ({ who, at, text }: MessageData) =>
  Message({
    who: who === 'agent' ? 'Agent' : 'You',
    time: timeOf(at),
    html: md(text),
  });

type Talk = {
  thread?: MessageData[];
  sent: Action[];
  staged?: string[];
  about: string;
};
type TalkText = { title?: string; empty?: string; label?: string };
function discussionHtml(
  id: string,
  { thread = [], sent, staged = [], about }: Talk,
  text: TalkText = {},
) {
  const hidden = screen.allMessages.has(id)
    ? 0
    : Math.max(0, thread.length - LAST_MESSAGES);
  const messages = [
    ...thread.slice(hidden).map(messageHtml),
    ...sent.map((action) =>
      Message({ who: 'You', state: 'sent', html: md(action.text) }),
    ),
    ...staged.map((note, i) =>
      Message({
        who: 'You',
        state: isLocked() ? 'not sent' : 'staged',
        html: md(note),
        data: { act: 'remove', q: id, i },
      }),
    ),
  ];
  if (isLocked() && !messages.length) return '';
  const { title, empty, label } = text;
  const older = `Show ${count(hidden, 'older message')}`;
  const value = local.drafts[id]?.thread;
  return Discussion({
    title,
    empty,
    messages,
    older: hidden && TextLink({ label: older, data: { act: 'older', q: id } }),
    composer:
      !isLocked() &&
      Composer({ q: id, id: `${id}-thread`, label, about, value }),
  });
}

function metaOf(q: QuestionData) {
  const reason = (q.levelReason ?? '').trim().replace(/\.$/, '');
  return {
    levelName: q.level && LEVEL_TEXT[q.level][0],
    reason: q.level && reason && reason[0]!.toUpperCase() + reason.slice(1),
    deps: q.deps?.map(nameOf).join(', '),
    tags: [
      q.status === 'deferred' ? 'Deferred' : '',
      q.status === 'reopened' ? 'Reopened' : '',
      q.updated ? 'New recommendation' : '',
    ].filter(Boolean),
  };
}

function questionHtml(q: QuestionData) {
  if (isQuick(q)) return quickHtml(q);
  if (!isRow(q)) return fullHtml(q);
  return Decision({
    id: q.id,
    titleHtml: esc(q.title),
    answerHtml: answerHtml(q, q.answer),
    deferred: q.status === 'deferred',
    action: isLocked() && 'Read',
  });
}

function quickHtml(q: QuestionData) {
  const { mark, answer, other } = moveOf(q);
  const keys = keysOf(q.rec);
  const options = q.options?.length ?? 0;
  const lean = q.level === 'yours' ? 'My lean:' : '';
  return QuickCheck({
    ...metaOf(q),
    id: q.id,
    multi: q.multi && Boolean(answer),
    titleHtml: esc(q.title),
    state: mark,
    lead: keys.length ? lean : 'The agent suggests:',
    answerHtml: other || answerHtml(q, answer ?? q.rec, { hasLetters: true }),
    acceptLabel: joined(['Accept', keys.join(' + ')], ' '),
    whyHtml: md(q.rec.why),
    links: [
      options
        ? actionLink(`Read the ${count(options, 'option')}`, 'open', q.id)
        : actionLink('Write a different answer', 'write', q.id),
      actionLink('Ask a question', 'ask', q.id),
    ],
  });
}

function fullHtml(q: QuestionData) {
  const { id, multi, options = [], rec, explore } = q;
  const locked = isLocked();
  const move = moveOf(q);
  const recKeys = keysOf(rec);
  const recorded = q.status === 'answered' ? q.answer : undefined;
  const shown = move.answer ?? recorded;
  const mark: Mark | '' =
    (move.answer && move.mark) || (recorded ? 'decided' : '');
  const why = md(rec.why);
  const isYours = q.level === 'yours';
  const isSuggestion = !recKeys.length && Boolean(rec.text);
  const isWhyOnOption = !multi && recKeys.length === 1;

  const sentKeys = keysOf(
    pendingOn(id).findLast(({ type }) => type === 'answer'),
  );
  const was = (key: string) => {
    if (keysOf(shown).includes(key)) return '';
    if (move.mark === 'staged' && sentKeys.includes(key)) return 'Sent before';
    return move.answer && keysOf(recorded).includes(key)
      ? 'Your decision now'
      : '';
  };
  const rows = options.map(({ k, text, ratings }) => {
    const isRec = recKeys.includes(k);
    const checked = keysOf(shown).includes(k);
    return Option({
      q: id,
      k,
      textHtml: md(text),
      multi,
      checked,
      state: checked ? mark : '',
      was: was(k),
      locked,
      axes: state.axes ?? DEFAULT_AXES,
      ratings: isYours ? null : ratings,
      flag:
        isRec &&
        (isYours
          ? { label: 'My lean' }
          : { label: 'Recommended', tone: 'recommended' }),
      whyHtml: isRec && isWhyOnOption && why,
      whyLabel: isYours && `Why I lean to ${k}`,
    });
  });

  const isOwnAnswer = shown && !keysOf(shown).length;
  const own = isOwnAnswer
    ? OwnAnswer({ q: id, state: mark, answerHtml: md(shown.text) })
    : '';
  const placeholder = options.length
    ? 'Write a different answer'
    : 'Write your answer';
  const hasField = !locked && !(own && mark === 'staged');
  const field = hasField
    ? OwnAnswer({ q: id, draft: local.drafts[id]?.free, placeholder })
    : '';

  const recNames = recKeys.join(' + ');
  const exploreLink = isExploring(id)
    ? Busy({ label: 'The agent writes the pros and cons' })
    : actionLink(
        explore ? 'Explore again' : 'Explore deeper',
        'explore',
        id,
        !canAct(),
      );
  const links = [
    options.length && exploreLink,
    isOpen(q)
      ? actionLink(OUTCOMES.defer, 'defer', id)
      : actionLink(OUTCOMES.reopen, 'reopen', id),
    local.opened[id] &&
      (isQuickType(q) || !isOpen(q)) &&
      actionLink('Close', 'fold', id),
  ];
  const prosCons = explore?.rows.map(
    ({ option = '', pros = [], cons = [] }) => ({
      k: option,
      prosHtml: pros.map(md),
      consHtml: cons.map(md),
    }),
  );
  const thread = {
    thread: q.thread,
    sent: pendingOn(id).filter(({ type }) => type === 'thread'),
    staged: local.staged[id]?.thread,
    about: `for ${nameOf(id)}`,
  };

  return Question({
    id,
    parts: [
      QuestionHead({
        ...metaOf(q),
        id,
        titleHtml: esc(q.title),
        bodyHtml: md(q.body),
      }),
      isSuggestion &&
        Suggestion({ q: id, textHtml: md(rec.text), whyHtml: why, locked }),
      move.other &&
        StagedAction({ q: id, label: move.other, state: move.mark }),
      multi &&
        options.length &&
        !locked &&
        SelectHint({
          q: id,
          acceptLabel: recNames && `Accept the recommended ${recNames}`,
        }),
      (rows.length || own || field) &&
        OptionSheet({
          labelledBy: `${id}-title`,
          multi: multi || !rows.length,
          options: rows,
          own: own + field,
          whyLabel: joined(['Why', recNames], ' '),
          whyHtml: !isWhyOnOption && !isSuggestion && why,
        }),
      !locked && Links({ links }),
      prosCons?.length && ProsCons({ rows: prosCons }),
      discussionHtml(id, thread),
    ],
  });
}

// ---- the document ----
const FILES_TEXT = {
  mattpocock:
    'Settled terms go to the glossary, and each decision that you approve becomes an ADR.',
  standalone: 'This grill writes no glossary and no ADR.',
};
function headHtml() {
  const { topic, intent = '', doc, rules } = state;
  const goals = isLocked()
    ? []
    : [doc && `The result goes to ${doc}.`, rules && FILES_TEXT[rules]];
  return DocumentHead({
    title: topic || 'Grill',
    intentHtml: esc(joined([sentence(intent.trim()), ...goals], ' ')),
  });
}

export function docHtml() {
  if (!grillKey)
    return Wait({
      title: 'The page connects to the grill…',
      text: 'This usually takes less than 1 second.',
    });
  const current = currentRound();
  const all = rounds().flatMap(([, questions]) => questions);
  // First the settled questions and all the earlier rounds, then what this round asks.
  const early = all.filter(
    (q) => isLocked() || q.round < current || !isOpen(q),
  );
  const open = all.filter((q) => !early.includes(q));
  return [
    headHtml(),
    decisionsHtml(early, open.length > 0),
    state.note && Note({ html: md(state.note) }),
    roundHtml(open),
  ]
    .filter(Boolean)
    .join('');
}

function decisionsHtml(questions: QuestionData[], hasMore: boolean) {
  if (!questions.length) return '';
  const rows = questions.filter(isRow);
  const isFolded = rows.length > 3 && hasMore && !screen.showsAllDecisions;
  const shown = isFolded
    ? questions.filter((q) => !isRow(q) || q === rows.at(-1))
    : questions;
  const label = `Read all ${rows.length} decisions`;
  const all = isFolded
    ? `<p>${TextLink({ label, data: { act: 'all' } })}</p>`
    : '';
  return `<div class="g-decisions" id="decisions">${shown.map(questionHtml).join('')}${all}</div>`;
}

function roundHtml(questions: QuestionData[]) {
  if (!state.questions.length)
    return Wait({
      title: 'The agent prepares the first questions.',
      text: 'It reads the codebase and the documents first. You can leave this page open. The questions appear here.',
    });
  if (isLocked()) return '';
  const quick = questions.filter(isQuickType);
  const hard = questions.filter((q) => !isQuickType(q));
  const checks = count(quick.length, 'quick check');
  const summary = () => {
    if (workingTime() !== null)
      return 'You can continue to read and stage answers. Send is available when the agent is ready.';
    if (!questions.length) return 'No open question in this round.';
    if (!hard.length) return 'No difficult decision in this round';
    return joined(
      [count(hard.length, 'difficult decision'), quick.length > 0 && checks],
      ' and ',
    );
  };
  const low = skims().length;
  const acceptAll = {
    label: `Accept the ${low} low-stakes answers`,
    data: { act: 'accept-skim' },
  };
  return [
    SectionHead({
      id: 'round',
      title: `Round ${currentRound()}`,
      detail: summary(),
    }),
    ...hard.map(questionHtml),
    hard.length && quick.length
      ? SectionHead({
          id: 'checks',
          title: checks,
          detail:
            'The agent proposes an answer. Accept it, or read the options.',
        })
      : '',
    ...quick.map(questionHtml),
    low > 1
      ? `<div class="g-accept-all">${Button({ ...acceptAll, variant: 'soft' })}</div>`
      : '',
  ].join('');
}

// ---- the reading map, and the same list in the More panel ----
const STATUS_TEXT = {
  open: 'Open',
  answered: 'Decided',
  deferred: 'Deferred',
  reopened: 'Reopened',
};
const MOVE_TEXT = { staged: 'Staged', sent: 'Sent' };
const wordsOf = (q: QuestionData) =>
  joined(
    [
      q.title,
      q.body,
      q.rec.why,
      q.rec.text,
      ...(q.options ?? []).map((o) => o.text),
    ],
    ' ',
  ).split(/\s+/).length;

function mapRounds(): MapRound[] {
  const all = rounds();
  const early = all.slice(0, -1);
  const item = (q: QuestionData): MapItem => {
    const { mark } = moveOf(q);
    return {
      label: nameOf(q.id),
      href: `#${q.id}`,
      state: mark ? MOVE_TEXT[mark] : STATUS_TEXT[q.status],
      kind: isQuickType(q) ? 'quick check' : 'difficult',
      lines: Math.round(wordsOf(q) / WORDS_IN_LINE),
      current: q.id === screen.inView,
      decided: q.status === 'answered' && !mark,
      pending: Boolean(mark),
    };
  };
  const roundOf = ([round, questions]: [number, QuestionData[]]): MapRound => ({
    label: `Round ${round}`,
    items: questions.map(item),
  });
  const last = all
    .slice(-1)
    .map((round) => ({ ...roundOf(round), current: !isLocked() }));

  // Many settled questions become 1 entry.
  const settled = early.flatMap(([, questions]) => questions);
  const isGroup =
    settled.length > 4 &&
    settled.every((q) => q.status === 'answered' && isRow(q));
  if (!isGroup) return [...early.map(roundOf), ...last];
  const names = settled.map((q) => nameOf(q.id)).sort(byNumber);
  const [from, to] = [early[0]![0], early.at(-1)![0]];
  return [
    {
      label: from === to ? `Round ${from}` : `Rounds ${from} to ${to}`,
      items: [
        {
          label: `${names[0]}–${names.at(-1)}`,
          href: '#decisions',
          state: 'Decided',
          decided: true,
        },
      ],
    },
    ...last,
  ];
}

export function mapHtml() {
  if (!state.questions.length) return '';
  const toRead = state.questions.filter((q) => isOpen(q) && !moveOf(q).mark);
  const words = toRead.reduce((sum, q) => sum + wordsOf(q), 0);
  const isYourTurn = words > 0 && !isLocked() && workingTime() === null;
  const left =
    isYourTurn &&
    `${count(Math.ceil(words / WORDS_IN_MINUTE), 'minute')} left to read`;
  return ReadingMap({ rounds: mapRounds(), left });
}

// ---- the action bar ----
/** "3 staged: Q4 → B, +1 message · Q5 → A" */
function stagedSummary() {
  const typed = typedNotes();
  const messages = (n: number) => n > 0 && `+${count(n, 'message')}`;
  const ids = new Set([
    ...Object.keys(local.staged),
    ...typed.filter((id) => id !== VISUAL),
  ]);
  const parts = [...ids].map((id) => {
    const { answer, defer, reopen, thread = [] } = local.staged[id] ?? {};
    const outcome = defer ? ' deferred' : reopen ? ' reopened' : '';
    const what = answer
      ? ` → ${keysOf(answer).join(' + ') || 'text'}`
      : outcome;
    return joined(
      [nameOf(id) + what, messages(thread.length + Number(typed.includes(id)))],
      ', ',
    );
  });
  const onVisual = messages(
    local.vfeedback.length + Number(typed.includes(VISUAL)),
  );
  if (onVisual) parts.push(`visual, ${onVisual}`);
  const shown =
    parts.length > 3
      ? [...parts.slice(0, 2), `and ${parts.length - 2} more`]
      : parts;
  return parts.length ? `${stagedCount()} staged: ${shown.join(' · ')}` : '';
}

const isReadyToFinish = () =>
  isAllSettled() && !stagedCount() && !typedAnswers().length && canAct();

function toolButtons() {
  const tool = (label: string, act: string, more: object = {}) =>
    Button({ label, data: { act }, ...more });
  const disabled = !canAct() || !state.questions.length;
  const terms = state.terms?.length;
  const visualTool = () => {
    if (showsVisual()) return tool('Back to questions', 'visual');
    if (drawnVisual())
      return tool(
        isNewVisual()
          ? 'Open the visual'
          : `Visual · v${state.visual?.version}`,
        'visual',
      );
    if (isLocked()) return '';
    return isVisualizing()
      ? tool('Drawing', 'visual', { busy: true })
      : tool('Visualize', 'visual', { disabled });
  };
  const finishTool = () => {
    if (isLocked()) return '';
    if (isFinishing()) return tool('Finishing', 'finish', { busy: true });
    return tool('Finish grill', 'finish', {
      disabled,
      variant: isReadyToFinish() ? 'primary' : 'quiet',
    });
  };
  return [
    tool(terms ? `Terms · ${terms}` : 'Terms', 'terms'),
    visualTool(),
    tool('Settings', 'settings'),
    finishTool(),
  ];
}

type Situation = { signal?: SignalKind; status?: string; detail: string };
/** What the agent does, or what you must know before you send. The first one that applies. */
function situation(): Situation {
  const staged = stagedCount();
  const { why } = sendGate({ needsItems: false });
  const working = workingTime();
  if (!grillKey)
    return isGone
      ? { signal: 'idle', status: 'Not connected yet', detail: 'Not connected' }
      : {
          signal: 'working',
          status: 'Not connected yet',
          detail: 'The page connects to the grill server',
        };
  if (isGone) return { signal: 'idle', detail: 'Not connected' };
  if (sendError) {
    const items = staged === 1 ? 'staged item is' : `${staged} items are`;
    const status = joined(
      [
        `The Send failed: ${sendError}.`,
        staged > 0 && `Your ${items} still staged.`,
      ],
      ' ',
    );
    return { signal: 'warn', status, detail: 'Try again' };
  }
  if (why) return { signal: 'warn', detail: why };
  if (working !== null) {
    const later = staged > 0 && 'You can send again when the agent is ready.';
    return {
      signal: 'working',
      detail: joined([`Agent working · ${duration(working)}`, later], '. '),
    };
  }
  if (typedAnswers().length)
    return { signal: 'warn', detail: 'Select Stage text to include it' };
  if (isUnheard())
    return {
      signal: 'idle',
      detail: local.pending.length
        ? 'No agent is listening. Resume the grill in the terminal.'
        : 'No agent is listening. A Send waits until the agent resumes.',
    };
  if (!drawnVisual() && isDrawingStuck())
    return {
      signal: 'warn',
      detail:
        'The visual is not ready after 10 minutes. You can visualize again.',
    };
  if (isReadyToFinish())
    return {
      status: 'All questions are decided',
      detail: 'Finish writes the design doc',
    };
  if (drawnVisual() && !showsVisual() && isNewVisual())
    return { detail: 'The visual is ready · agent waiting for you' };
  const since = timeOf(state.agent?.since);
  return {
    detail: joined(['Agent waiting for you', since && `since ${since}`], ' · '),
  };
}

/** What is staged, what is sent, and what you typed but did not stage. */
function itemsStatus() {
  const staged = stagedSummary();
  const sentItems = pendingActions().filter(
    ({ type }) => !['explore', 'visualize', 'finish'].includes(type),
  ).length;
  const sent = sentItems ? `Sent ${sentItems}` : 'Sent';
  const items = () => {
    if (staged) return local.pending.length ? `${sent} · ${staged}` : staged;
    if (isFinishing()) return 'The agent writes the design doc';
    if (!local.pending.length) return '';
    if (isUnheard())
      return `${sent}. ${sentItems > 1 ? 'They wait' : 'It waits'} in the queue.`;
    return `${sent} to the agent`;
  };
  const loose = typedAnswers().map(nameOf);
  if (!loose.length) return items();
  return joined(
    [sentence(items()), `The text on ${loose.join(', ')} is not staged.`],
    ' ',
  );
}

export function barHtml() {
  const staged = stagedCount();
  const items = count(staged, 'staged item');
  if (isLocked()) {
    const decided = state.questions.filter(
      (q) => q.status === 'answered',
    ).length;
    const deferred = state.questions.filter(
      (q) => q.status === 'deferred',
    ).length;
    const at = timeOf(state.finished?.at);
    return ActionBar({
      signal: 'done',
      status: joined(
        [count(decided, 'decision'), deferred > 0 && `${deferred} deferred`],
        ', ',
      ),
      detail: joined(
        [joined(['Finished', at], ' at '), staged > 0 && `${items} not sent`],
        ' · ',
      ),
      tools: toolButtons(),
    });
  }
  if (screen.confirmsFinish)
    return Confirm({
      title: 'Finish this grill?',
      detail: staged
        ? `The agent gets the ${items}, writes the design doc, and stops.`
        : 'The agent writes the design doc and stops.',
      actions: [
        Button({ label: 'Cancel', data: { act: 'finish-no' } }),
        Button({
          label: 'Finish grill',
          variant: 'primary',
          disabled: !canAct(),
          data: { act: 'finish-yes' },
        }),
      ],
    });

  const { signal, status, detail } = situation();
  const { isOff, why } = sendGate({ needsItems: true });
  const again = sendError ? ' again' : why ? ' anyway' : ' to Agent';
  const label = staged && !isGone ? `Send ${staged}${again}` : 'Send to Agent';
  return ActionBar({
    signal,
    status:
      status ||
      itemsStatus() ||
      (state.questions.length ? 'Nothing staged' : 'Nothing to send yet'),
    detail,
    tools: toolButtons(),
    primary: Button({
      label,
      variant: 'primary',
      disabled: isOff,
      data: { act: 'send' },
    }),
    narrowPrimary:
      isReadyToFinish() &&
      Button({
        label: 'Finish grill',
        variant: 'primary',
        data: { act: 'finish' },
      }),
  });
}

export function bannerHtml() {
  if (state.finished) {
    const { doc = state.doc || 'the doc path', visual } = state.finished;
    const files = joined(
      [`The design doc is in ${doc}`, visual && `the visual is in ${visual}`],
      ', and ',
    );
    return Banner({ title: 'This grill is finished.', html: esc(`${files}.`) });
  }
  if (!isGone) return '';
  if (isBadLink)
    return Banner({
      tone: 'warn',
      title: 'This link is no longer valid.',
      html: 'Open the new link from the terminal.',
    });
  return Banner({
    tone: 'warn',
    title: 'The grill server stopped.',
    html: 'Your staged answers are safe in this browser. Resume the grill from the terminal, and this page connects again.',
  });
}

// ---- the visual ----
export function visualStripHtml() {
  const visual = drawnVisual();
  if (!visual) return '';
  const kind = visual.kind === 'diagram' ? 'Diagram' : 'Prototype';
  const version = `version ${visual.version}`;
  const again = {
    label: 'Draw it again',
    disabled: !canAct(),
    data: { act: 'draw' },
  };
  if (isLocked()) return VisualStrip({ kind, detail: `${version}, final` });
  if (isVisualizing())
    return VisualStrip({
      kind,
      detail: version,
      action: Busy({ label: `Drawing version ${visual.version + 1}` }),
    });
  if (isDrawingStuck())
    return VisualStrip({
      tone: 'warn',
      detail: 'The visual is not ready after 10 minutes.',
      action: TextLink(again),
    });
  if (visual.stale) {
    const action = Button({ ...again, variant: 'soft' });
    return VisualStrip({
      kind,
      detail: `${version} is older than your last decisions`,
      action,
    });
  }
  const at = timeOf(visual.at);
  return VisualStrip({
    kind,
    detail: joined([joined([version, at], ' at '), visual.note], ', '),
    action: TextLink(again),
  });
}
export const visualTalkHtml = () =>
  discussionHtml(
    VISUAL,
    {
      thread: state.visual?.thread,
      sent: pendingActions().filter(({ type }) => type === 'visual-feedback'),
      staged: local.vfeedback,
      about: 'in the visual',
    },
    {
      title: 'Feedback on the visual',
      label: 'Write what is wrong',
      empty:
        'No messages. Write what is wrong or missing. The agent draws the visual again after the next Send. If your text changes a decision, the agent opens that question again.',
    },
  );

// ---- panels ----
export function panelsHtml(theme: string) {
  const terms = (state.terms ?? []).map(({ term, def, avoid }) =>
    Term({ name: term, html: md(def), avoid: avoid?.join(', ') }),
  );
  const levels = Object.values(LEVEL_TEXT).map(([name, meaning]) =>
    Term({ name, html: esc(meaning) }),
  );
  const questions = mapRounds()
    .reverse()
    .flatMap(({ items }) => items)
    .map((item) => {
      const kind = !item.decided && !isLocked() && item.kind;
      return { ...item, state: joined([item.state, kind], ', ') };
    });
  const themeChoices = Choices({
    name: 'theme',
    legend: 'Theme',
    options: [
      ['system', 'System'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ],
    value: theme,
  });
  const subagent = Checkbox({
    id: 'use-subagent',
    label: 'Use a subagent for the visual',
    help: 'The agent can continue the grill while the subagent draws. Set this to off for a faster visual at the end.',
    checked: local.subagent,
  });
  const noTerms =
    'No terms yet. The agent adds a word here when its meaning is clear.';
  return [
    Panel({
      id: 'terms',
      title: 'Terms',
      children: [TermList({ terms, empty: noTerms })],
    }),
    Panel({
      id: 'levels',
      title: 'Importance levels',
      children: [TermList({ terms: levels })],
    }),
    Panel({
      id: 'settings',
      title: 'Settings',
      children: [themeChoices, !isLocked() && subagent],
    }),
    Panel({
      id: 'more',
      title: 'More',
      children: [
        ...toolButtons(),
        questions.length && QuestionList({ items: questions }),
      ],
    }),
  ].join('');
}
