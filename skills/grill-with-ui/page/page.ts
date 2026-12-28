// The grill page: it polls the state, draws the views, and turns clicks and keys into actions.
import { morph } from './morph.ts';
import {
  accept,
  clearStaged,
  commit,
  currentRound,
  drawnVisual,
  explore,
  finish,
  grillKey,
  hooks,
  isLocked,
  local,
  markRead,
  pick,
  postJson,
  questionOf,
  refresh,
  removeNote,
  save,
  saveDraft,
  screen,
  send,
  showsVisual,
  stageDefer,
  stageDraft,
  stageReopen,
  state,
  toggle,
  visualize,
  withToken,
} from './store.ts';
import type { Theme } from './ui.ts';
import {
  bannerHtml,
  barHtml,
  docHtml,
  firstQuestion,
  headHtml,
  listHtml,
  nextQuestion,
  panelsHtml,
  skims,
  talkHtml,
  visualStripHtml,
  visualTalkHtml,
} from './views.ts';

const POLL_MS = 1000;
const root = document.documentElement;
const find = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T | null;
const element = <T extends HTMLElement>(id: string) => find<T>(id)!;
const hasOpenPanel = () => Boolean(document.querySelector('dialog[open]'));

// ---- drawing ----
function render() {
  const active = document.activeElement as HTMLElement | null;
  const home = active?.closest(
    'section[id], #head, #list, #talk, #bar, #visual-talk',
  );
  const wasInPage = active?.closest('dialog, #head, #page, #visual, #bar');
  document.title = pageTitle();
  morph(element('banner'), bannerHtml());
  morph(element('head'), headHtml(theme(), nextTheme()));
  morph(element('list'), listHtml());
  if (local.at !== last.question)
    element('list')
      .querySelector('[aria-current]')
      ?.scrollIntoView({ block: 'nearest' });
  morph(element('doc'), docHtml());
  renderTalk();
  renderVisual();
  morph(element('bar'), barHtml());
  morph(element('panels'), panelsHtml());
  if (wasInPage && home && !active?.isConnected)
    refocus(home.id, active?.dataset);
}

function pageTitle() {
  if (!grillKey) return 'grill';
  const intent = state.intent?.trim().slice(0, 80);
  return `grill · ${[state.topic, intent].filter(Boolean).join(' — ')}`;
}

let last = { question: '', message: '' };
/** A new last message comes into view. A new question starts at the top. */
function renderTalk() {
  const talk = element('talk');
  morph(talk, talkHtml());
  markRead();
  const message = [...talk.querySelectorAll('.g-message')].at(-1);
  const next = { question: local.at, message: message?.textContent ?? '' };
  const isNew = next.message && next.message !== last.message;
  const thread = talk.querySelector('.g-thread');
  if (thread && next.question !== last.question) thread.scrollTop = 0;
  else if (thread && isNew) thread.scrollTop = thread.scrollHeight;
  last = next;
}

function renderVisual() {
  const isShown = showsVisual();
  const frame = element<HTMLIFrameElement>('visual-frame');
  element('page').hidden = isShown;
  element('visual').hidden = !isShown;
  const visual = drawnVisual();
  if (!visual) {
    if (frame.dataset.v) frame.removeAttribute('src');
    delete frame.dataset.v;
    return;
  }
  // Only a new version loads the frame again, so the visual keeps its own state.
  const version = String(visual.version);
  if (frame.dataset.v !== version) {
    frame.dataset.v = version;
    frame.src = withToken(`/visual?v=${version}`);
  }
  if (!isShown) return;
  if (local.seen !== visual.version) {
    local.seen = visual.version;
    save();
  }
  morph(element('visual-strip'), visualStripHtml());
  morph(element('visual-talk'), visualTalkHtml());
}

// ---- focus ----
function focusOn(target: HTMLElement) {
  if (!target.matches('a, button, input, textarea')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}
/** The control that you used is gone. Go to the one that undoes it, else to the title. */
function refocus(homeId: string, { act = '', k = '' }: DOMStringMap = {}) {
  const after: Record<string, string> = {
    accept: '[data-act="next"]',
    clear: 'input:not(:disabled), textarea',
    finish: '[data-act="finish-yes"]',
    remove: '[data-draft="thread"]',
  };
  const home = find(homeId);
  const choices = [
    act === 'clear' && 'input[type="radio"]:checked',
    act === 'clear' && k && `input[value="${k}"]`,
    after[act],
    '[data-act="clear"]',
    '[id$="-title"]',
    '[aria-current]',
    'button:not(:disabled)',
  ];
  const next = choices
    .map((selector) => selector && home?.querySelector<HTMLElement>(selector))
    .find(Boolean);
  if (next) focusOn(next);
}
/** Shows a question. The page can scroll in the window, in the work area, or in the question. */
function goTo(id: string) {
  local.at = id;
  local.view = 'questions';
  commit();
  const doc = element('doc');
  for (const area of [doc, element('work')]) area.scrollTop = 0;
  if (doc.getBoundingClientRect().top < 0) doc.scrollIntoView();
  const title = find(`${id}-title`);
  if (title) focusOn(title);
}

// ---- the theme ----
const theme = () => (root.dataset.theme ?? 'system') as Theme;
/** From system, the first click goes to the theme that you do not see, so it always does something. */
function nextTheme(): Theme {
  const isDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const order: Theme[] = isDark
    ? ['system', 'light', 'dark']
    : ['system', 'dark', 'light'];
  return order[(order.indexOf(theme()) + 1) % order.length]!;
}
function changeTheme() {
  root.dataset.theme = nextTheme();
  render();
  postJson('/theme', { theme: theme() }).catch(() => {}); // the page has the theme already
}

// ---- actions: data-act on a control names one of these ----
const showPanel = (id: string) => () =>
  element<HTMLDialogElement>(id).showModal();
let questionsScroll = 0; // where you were before you opened the visual

const actions: Record<
  string,
  (data: DOMStringMap & { q: string }, control: HTMLElement) => unknown
> = {
  send,
  draw: visualize,
  questions: showPanel('questions'),
  terms: showPanel('terms'),
  theme: changeTheme,
  levels: showPanel('levels'),
  close: (_, control) => control.closest('dialog')?.close(),
  finish() {
    screen.confirmsFinish = true;
    render();
    element('bar')
      .querySelector<HTMLElement>('[data-act="finish-yes"]')
      ?.focus();
  },
  'finish-yes': finish,
  'finish-no'() {
    screen.confirmsFinish = false;
    render();
  },
  visual() {
    if (!drawnVisual()) return visualize();
    const isBack = showsVisual();
    if (!isBack) questionsScroll = scrollY;
    local.view = isBack ? 'questions' : 'visualize';
    commit();
    scrollTo(0, isBack ? questionsScroll : 0);
  },
  accept: ({ q }) => accept(questionOf(q)!),
  'accept-skim': () => skims().forEach(accept),
  clear({ q, k }) {
    const question = questionOf(q);
    if (k && question?.multi && local.staged[q]?.answer) toggle(question, k);
    else clearStaged(q);
  },
  'stage-text': ({ q }) => stageDraft(q, 'free'),
  add: ({ q }) => stageDraft(q, 'thread'),
  remove: ({ q, i }) => removeNote(q, Number(i)),
  defer: ({ q }) => stageDefer(q),
  reopen: ({ q }) => stageReopen(q),
  explore: ({ q }) => explore(q),
  next() {
    const next = nextQuestion();
    if (next) goTo(next.id);
  },
  older({ q }) {
    screen.allMessages.add(q);
    render();
  },
};

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const panel = target.closest('dialog');
  const control = target.closest<HTMLElement>('[data-act]');
  const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
  if (panel && target === panel) return panel.close(); // the area around the panel
  if (panel?.id === 'questions' && (control || link)) panel.close();
  if (link) {
    event.preventDefault();
    goTo(link.hash.slice(1));
  } else if (control) {
    actions[control.dataset.act!]?.(
      control.dataset as DOMStringMap & { q: string },
      control,
    );
  }
});

document.addEventListener('change', (event) => {
  const input = event.target as HTMLInputElement;
  const question = questionOf(input.name);
  if (input.id === 'use-subagent') {
    local.subagent = input.checked;
    commit();
  } else if (question && input.closest('.g-option'))
    pick(question, input.value);
});

type DraftField = { draft?: 'free' | 'thread'; q: string };
document.addEventListener('input', (event) => {
  const field = event.target as HTMLTextAreaElement;
  const { draft, q } = field.dataset as DraftField;
  if (!draft) return;
  saveDraft(q, draft, field.value);
  commit();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const target = event.target as HTMLElement;
  if (event.repeat && target.closest('button')) return event.preventDefault(); // a held key must not confirm the next step
  if (!(event.metaKey || event.ctrlKey) || isLocked() || hasOpenPanel()) return;
  event.preventDefault();
  // In a field, the first press stages the text. The next press sends it.
  const { draft, q } = target.dataset as DraftField;
  if (!(draft && stageDraft(q, draft))) send();
});

// ---- polling ----
let shown = { grill: '', round: 0 };
/** Selects the first question, and goes to a new round unless you are busy. */
function followNewRound() {
  const round = currentRound();
  const isNew = shown.grill === grillKey && round > shown.round;
  shown = { grill: grillKey, round };
  const active = document.activeElement;
  const isWriting =
    active instanceof HTMLTextAreaElement && active.value !== '';
  const isFree = !showsVisual() && !hasOpenPanel() && !isWriting;
  const first = firstQuestion();
  if (!first) return;
  if (isNew && isFree) goTo(first.id);
  else if (!questionOf(local.at)) local.at = first.id;
}
async function poll() {
  await refresh();
  followNewRound();
  render();
  setTimeout(poll, POLL_MS);
}
hooks.render = render;
render();
poll();
