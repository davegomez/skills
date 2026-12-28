// The parts of the page, made from the store with the components of ui.ts. Each function returns HTML.
import { esc } from '../lib/html.ts';
import {
  type Action,
  type Answer,
  DEFAULT_AXES,
  isOpen,
  type Level,
  type MessageData,
  type QuestionData,
} from '../lib/types.ts';
import { md } from './markdown.ts';
import {
  canAct,
  draftOf,
  drawnVisual,
  duration,
  grillKey,
  hasNewReply,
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
  questionOf,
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
  Composer,
  Confirm,
  Discussion,
  type ListItem,
  type ListRound,
  type Mark,
  Message,
  Note,
  Option,
  OptionSheet,
  OwnAnswer,
  PageHead,
  Panel,
  ProsCons,
  Question,
  QuestionFoot,
  QuestionHead,
  QuestionList,
  type SignalKind,
  StagedAction,
  Suggestion,
  Term,
  TermList,
  TextLink,
  type Theme,
  ThemeToggle,
  ToolGroup,
  VisualStrip,
  Wait,
} from './ui.ts';

const LAST_MESSAGES = 6;

/** In the order of the list: first the questions that need the most of your attention. */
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
  Boolean(q.level) && q.level !== 'careful' && hasRec(q);
const hasRec = (q: QuestionData) =>
  keysOf(q.rec).length > 0 || Boolean(q.rec.text);
const hasDraft = (q: QuestionData) =>
  Boolean(draftOf(q.id, 'free') || draftOf(q.id, 'thread'));
const hasTalk = (q: QuestionData) =>
  Boolean(q.thread?.length || local.staged[q.id]?.thread?.length) ||
  pendingOn(q.id).some(({ type }) => type === 'thread' || type === 'explore');
/** Low-stakes questions that one button accepts together. You wrote nothing on them. */
export const skims = () =>
  state.questions.filter(
    (q) =>
      q.level === 'skim' &&
      hasRec(q) &&
      isUnanswered(q) &&
      !q.explore &&
      !hasTalk(q) &&
      !hasDraft(q),
  );
const isUnanswered = (q: QuestionData) => isOpen(q) && !moveOf(q).mark;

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

const inOrder = () => rounds().flatMap(([, questions]) => questions);
/** The next question that waits for you: after this one, else from the start. */
export function nextQuestion(from = local.at) {
  const all = inOrder();
  const start = all.findIndex(({ id }) => id === from) + 1;
  return [...all.slice(start), ...all.slice(0, start)].find(
    (q) => q.id !== from && isUnanswered(q),
  );
}
/** The first open question of the last round, else the first question. */
export function firstQuestion() {
  const last = rounds().at(-1)?.[1] ?? [];
  return last.find(isUnanswered) ?? nextQuestion('') ?? inOrder()[0];
}

// ---- the discussion ----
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
  before?: string;
};
type TalkText = { title?: string; empty?: string; label?: string };
function discussionHtml(
  id: string,
  { thread = [], sent, staged = [], about, before }: Talk,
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
  if (isLocked() && !messages.length && !before) return '';
  const { title, empty, label } = text;
  const older = `Show ${count(hidden, 'older message')}`;
  const value = local.drafts[id]?.thread;
  return Discussion({
    id,
    before,
    title,
    empty: isLocked() ? 'No messages.' : empty,
    messages,
    older: hidden && TextLink({ label: older, data: { act: 'older', q: id } }),
    composer:
      !isLocked() &&
      Composer({ q: id, id: `${id}-thread`, label, about, value }),
  });
}

function prosConsHtml(q: QuestionData) {
  if (!q.options?.length || (isLocked() && !q.explore)) return '';
  const label = q.explore ? 'Explore again' : 'Explore deeper';
  const action = isExploring(q.id)
    ? Busy({ label: 'The agent writes the pros and cons' })
    : actionLink(label, 'explore', q.id, !canAct());
  const rows = q.explore?.rows.map(({ option = '', pros = [], cons = [] }) => ({
    k: option,
    prosHtml: pros.map(md),
    consHtml: cons.map(md),
  }));
  return ProsCons({ id: q.id, rows, action: !isLocked() && action });
}

export function talkHtml() {
  const q = questionOf(local.at);
  if (!q) return '';
  return discussionHtml(q.id, {
    thread: q.thread,
    sent: pendingOn(q.id).filter(({ type }) => type === 'thread'),
    staged: local.staged[q.id]?.thread,
    about: `for ${nameOf(q.id)}`,
    before: prosConsHtml(q),
  });
}

// ---- the question ----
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
  const { id, multi, options = [], rec } = q;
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
  const axes = state.axes ?? DEFAULT_AXES;
  const hasRatings = !isYours && options.some((o) => o.ratings);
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
      axes,
      ratings: isYours ? null : ratings,
      flag:
        isRec &&
        ({
          label: isYours ? 'My lean' : 'Recommended',
          tone: 'agent',
        } as const),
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

  return Question({
    id,
    parts: [
      QuestionHead({
        ...metaOf(q),
        id,
        titleHtml: esc(q.title),
        bodyHtml: md(q.body),
      }),
      isSuggestion && Suggestion({ textHtml: md(rec.text), whyHtml: why }),
      move.other &&
        StagedAction({ q: id, label: move.other, state: move.mark }),
      multi &&
        options.length &&
        !locked &&
        '<p class="g-hint"><b>Select 1 or more</b></p>',
      (rows.length || own || field) &&
        OptionSheet({
          labelledBy: `${id}-title`,
          multi: multi || !rows.length,
          axes: hasRatings ? axes : [],
          options: rows,
          own: own + field,
          whyLabel: joined(['Why', recNames], ' '),
          whyHtml: !isWhyOnOption && !isSuggestion && why,
        }),
      !locked && footHtml(q),
    ],
  });
}

function footHtml(q: QuestionData) {
  const keys = keysOf(q.rec).join(' + ');
  const next = nextQuestion(q.id);
  // A difficult question has no Accept: you read the options, and you select one.
  const canAccept =
    isUnanswered(q) &&
    hasRec(q) &&
    (isQuickType(q) || Boolean(q.multi) || !keys);
  const outcome = isOpen(q) ? 'defer' : 'reopen';
  return QuestionFoot({
    links: [actionLink(OUTCOMES[outcome], outcome, q.id)],
    actions: [
      canAccept &&
        Button({
          label: `Accept ${keys || 'the suggestion'}`,
          about: `for ${nameOf(q.id)}`,
          data: { act: 'accept', q: q.id },
        }),
      next &&
        Button({
          label: 'Next open question',
          about: `(${nameOf(next.id)})`,
          data: { act: 'next' },
        }),
    ],
  });
}

// ---- the document ----
const FILES_TEXT = {
  mattpocock:
    'Settled terms go to the glossary, and each decision that you approve becomes an ADR.',
  standalone: 'This grill writes no glossary and no ADR.',
};
export function headHtml(theme: Theme, next: Theme) {
  if (!grillKey) return '';
  const { topic, intent, doc } = state;
  return PageHead({
    title: topic || 'Grill',
    path: doc,
    intentHtml: esc(intent),
    tools: [...headTools(), ThemeToggle({ theme, next })],
  });
}

export function docHtml() {
  if (!grillKey)
    return Wait({
      title: 'The page connects to the grill…',
      text: 'This usually takes less than 1 second.',
    });
  const q = questionOf(local.at);
  if (!q)
    return Wait({
      title: 'The agent prepares the first questions.',
      text: 'It reads the codebase and the documents first. You can leave this page open. The questions appear here.',
    });
  const all = inOrder();
  const label = `Question ${all.indexOf(q) + 1} of ${all.length}`;
  const list = Button({
    label,
    about: '(all questions)',
    data: { act: 'questions' },
  });
  return `<div class="g-switch">${list}</div>${questionHtml(q)}`;
}

// ---- the list of questions: a column, and a panel on a small screen ----
const STATUS_TEXT = {
  open: 'Open',
  answered: 'Decided',
  deferred: 'Deferred',
  reopened: 'Reopened',
};
const MOVE_TEXT = { staged: 'Staged', sent: 'Sent' };
const STATUS_KIND = {
  open: undefined,
  answered: 'decided',
  deferred: 'deferred',
  reopened: 'reopened',
} as const;

function listRounds(): ListRound[] {
  const item = (q: QuestionData): ListItem => {
    const { mark, answer = !mark && q.status === 'answered' && q.answer } =
      moveOf(q);
    const needsYou = q.level === 'careful' || q.level === 'yours';
    return {
      id: q.id,
      title: q.title,
      state: mark ? MOVE_TEXT[mark] : STATUS_TEXT[q.status],
      kind: mark ?? STATUS_KIND[q.status],
      detail: joined(
        [
          isUnanswered(q) && needsYou && LEVEL_TEXT[q.level!][0],
          isUnanswered(q) && q.updated && 'Updated',
          hasNewReply(q) && 'New reply',
        ],
        ', ',
      ),
      answer: answer && (keysOf(answer).join(' + ') || 'Text'),
      current: q.id === local.at,
    };
  };
  return rounds().map(([round, questions]) => ({
    label: `Round ${round}`,
    items: questions.map(item),
  }));
}
function questionListHtml() {
  const low = isLocked() ? 0 : skims().length;
  const label = `Accept the ${low} low-stakes answers`;
  const all = Button({ label, data: { act: 'accept-skim' } });
  return (
    QuestionList({ rounds: listRounds() }) +
    (low > 1 ? `<div class="g-accept-all">${all}</div>` : '')
  );
}
export function listHtml() {
  if (!state.questions.length) return '';
  const note = state.note ? Note({ html: md(state.note) }) : '';
  return `${note}<nav aria-label="Questions">${questionListHtml()}</nav>`;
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

const tool = (label: string, act: string, more: object = {}) =>
  Button({ label, data: { act }, ...more });
const isAgentBusy = () => !canAct() || !state.questions.length;

function headTools() {
  const terms = state.terms?.length;
  const visualTool = () => {
    if (showsVisual())
      return tool('Back to questions', 'visual', { icon: 'back' });
    if (drawnVisual())
      return tool(
        isNewVisual()
          ? 'Open the visual'
          : `Visual · v${state.visual?.version}`,
        'visual',
        { icon: 'visual' },
      );
    if (isLocked()) return '';
    return isVisualizing()
      ? tool('Drawing', 'visual', { busy: true })
      : tool('Visualize', 'visual', {
          icon: 'visual',
          disabled: isAgentBusy(),
        });
  };
  const subagent =
    !isLocked() &&
    Checkbox({
      id: 'use-subagent',
      label: 'Use subagent',
      help: 'A subagent draws the visual while the agent continues the grill. Set this to off for a faster visual at the end.',
      checked: local.subagent,
    });
  return [
    ToolGroup({ label: 'Visual', tools: [visualTool(), subagent] }),
    tool('Terms', 'terms', { icon: 'book', count: terms }),
  ];
}
const finishTool = () =>
  isFinishing()
    ? tool('Finishing', 'finish', { busy: true })
    : tool('Finish grill', 'finish', {
        disabled: isAgentBusy(),
        variant: isReadyToFinish() ? 'primary' : 'quiet',
      });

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
    actions: [
      finishTool(),
      Button({
        label,
        variant: 'primary',
        disabled: isOff,
        data: { act: 'send' },
      }),
    ],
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
    const action = Button(again);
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
export function panelsHtml() {
  const terms = (state.terms ?? []).map(({ term, def, avoid }) =>
    Term({ name: term, html: md(def), avoid: avoid?.join(', ') }),
  );
  const levels = Object.values(LEVEL_TEXT).map(([name, meaning]) =>
    Term({ name, html: esc(meaning) }),
  );
  const noTerms =
    'No terms yet. The agent adds a word here when its meaning is clear.';
  return [
    Panel({
      id: 'terms',
      title: 'Terms',
      children: [
        TermList({ terms, empty: noTerms }),
        state.rules && `<p class="g-muted">${FILES_TEXT[state.rules]}</p>`,
      ],
    }),
    Panel({
      id: 'levels',
      title: 'Importance levels',
      children: [TermList({ terms: levels })],
    }),
    Panel({
      id: 'questions',
      title: 'Questions',
      children: [questionListHtml()],
    }),
  ].join('');
}
