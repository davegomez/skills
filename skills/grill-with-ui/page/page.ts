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
import {
  bannerHtml,
  barHtml,
  docHtml,
  mapHtml,
  panelsHtml,
  skims,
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
    'section[id], .g-decision[id], #bar, #visual-talk',
  );
  const wasInPage = active?.closest('dialog, #page, #visual, #bar');
  document.title = pageTitle();
  morph(element('banner'), bannerHtml());
  morph(element('doc'), docHtml());
  renderVisual();
  renderMap();
  morph(element('bar'), barHtml());
  morph(element('panels'), panelsHtml(root.dataset.theme ?? 'system'));
  if (wasInPage && home && !active?.isConnected)
    refocus(home.id, active?.dataset.act);
}

function pageTitle() {
  if (!grillKey) return 'grill';
  const intent = state.intent?.trim().slice(0, 80);
  return `grill · ${[state.topic, intent].filter(Boolean).join(' — ')}`;
}

function renderMap() {
  // You read the last question whose top is in the upper part of the window. Rows do not count.
  const tops = state.questions
    .map(({ id }) => find(id))
    .filter((el) => el?.matches('section'))
    .map((el) => ({ id: el!.id, top: el!.getBoundingClientRect().top }))
    .sort((a, b) => a.top - b.top);
  screen.inView =
    (tops.findLast(({ top }) => top < innerHeight * 0.4) ?? tops[0])?.id ?? '';
  morph(element('map'), mapHtml());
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
function refocus(homeId: string, act = '') {
  const after: Record<string, string> = {
    clear: '[data-act="accept"], input:not(:disabled), textarea',
    finish: '[data-act="finish-yes"]',
    remove: '[data-draft="thread"]',
  };
  const home = find(homeId);
  const choices = [
    after[act] ?? '[data-act="clear"]',
    '[id$="-title"]',
    'button:not(:disabled)',
  ];
  const next = choices
    .map((selector) => home?.querySelector<HTMLElement>(selector))
    .find(Boolean);
  if (next) focusOn(next);
}
function goTo(id: string, focusId?: string) {
  if (showsVisual()) {
    local.view = 'questions';
    commit();
  }
  const place = find(id);
  if (!place) return;
  const field = focusId ? find(focusId) : null;
  focusOn(field ?? find(`${id}-title`) ?? place);
  (field ?? place).scrollIntoView({ block: field ? 'center' : 'start' });
}
function openQuestion(id: string, focusId?: string) {
  local.opened[id] = true;
  commit();
  goTo(id, focusId);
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
  more: showPanel('more'),
  terms: showPanel('terms'),
  settings: showPanel('settings'),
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
  open: ({ q }) => openQuestion(q),
  ask: ({ q }) => openQuestion(q, `${q}-thread`),
  write: ({ q }) => openQuestion(q, `${q}-own`),
  fold({ q }) {
    delete local.opened[q];
    commit();
    goTo(q);
  },
  older({ q }) {
    screen.allMessages.add(q);
    render();
  },
  all: () => showAllDecisions('decisions'),
};
function showAllDecisions(id: string) {
  screen.showsAllDecisions = true;
  render();
  goTo(id);
}

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const panel = target.closest('dialog');
  const control = target.closest<HTMLElement>('[data-act]');
  const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
  if (panel && target === panel) return panel.close(); // the area around the panel
  if (panel?.id === 'more' && (control || link)) panel.close();
  if (link) {
    event.preventDefault();
    const id = link.hash.slice(1);
    if (find(id) || !questionOf(id)) goTo(id);
    else showAllDecisions(id);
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
  } else if (input.name === 'theme') {
    root.dataset.theme = input.value;
    render();
    postJson('/theme', { theme: input.value }).catch(() => {}); // the page has the theme already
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

let isScrollQueued = false;
addEventListener(
  'scroll',
  () => {
    if (isScrollQueued) return;
    isScrollQueued = true;
    requestAnimationFrame(() => {
      isScrollQueued = false;
      renderMap();
    });
  },
  { passive: true },
);

// ---- polling ----
let shown = { grill: '', round: 0 };
function followNewRound() {
  const round = currentRound();
  const isSame = shown.grill === grillKey;
  const isNew = isSame && round > shown.round;
  shown = {
    grill: grillKey,
    round: isSame ? Math.max(round, shown.round) : round,
  };
  const active = document.activeElement;
  const isWriting =
    active instanceof HTMLTextAreaElement && active.value !== '';
  if (isNew && !showsVisual() && !hasOpenPanel() && !isWriting) goTo('round');
}
async function poll() {
  await refresh();
  render();
  followNewRound();
  setTimeout(poll, POLL_MS);
}
hooks.render = render;
render();
poll();
