// The visual kit in the browser: it draws the diagrams, and data attributes give a prototype its interactions.
// The server puts this and visual-kit.css in each visual that has the kit marker.
import { draw } from './diagram.ts';

const TOAST_MS = 3000;
const find = (id = '') => document.getElementById(id);
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const viewsIn = (parent: Element) =>
  [...parent.children].filter((child): child is HTMLElement =>
    child.hasAttribute('data-view'),
  );
const setAttributes = (
  selector: string,
  name: string,
  isOn: (data: DOMStringMap) => boolean,
) => {
  for (const control of all(selector))
    control.setAttribute(name, String(isOn(control.dataset)));
};
const isShown = (id?: string) => find(id)?.hidden === false;

function showView(view: HTMLElement) {
  for (const other of viewsIn(view.parentElement!))
    other.hidden = other !== view;
}
function markControls() {
  setAttributes('[data-show]', 'aria-current', ({ show }) => isShown(show));
  setAttributes('[data-toggle]', 'aria-expanded', ({ toggle }) =>
    isShown(toggle),
  );
}

let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string) {
  const status = find('kit-toast')!;
  status.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (status.textContent = ''), TOAST_MS);
}

document.addEventListener('click', (event) => {
  const selector =
    '[data-show], [data-toggle], [data-dialog], [data-close], [data-toast]';
  const control = (event.target as Element).closest<HTMLElement>(selector);
  if (!control) return;
  const { close, show, toggle, dialog, toast: message } = control.dataset;
  if (close !== undefined) control.closest('dialog')?.close();
  const view = find(show);
  if (view) showView(view);
  const target = find(toggle);
  if (target) target.hidden = !target.hidden;
  const panel = find(dialog);
  if (panel instanceof HTMLDialogElement) panel.showModal();
  if (message !== undefined) toast(message);
  markControls();
});

function drawFigure(source: HTMLElement) {
  const figure = document.createElement('figure');
  figure.className = 'diagram';
  source.after(figure);
  let drawn = '';
  const render = () => {
    const { paddingLeft, paddingRight } = getComputedStyle(figure);
    const room =
      figure.clientWidth -
      Number.parseFloat(paddingLeft) -
      Number.parseFloat(paddingRight);
    const svg = draw(
      source.dataset.diagram ?? '',
      JSON.parse(source.textContent),
      room > 0 ? room : undefined, // no room: the diagram is in a view that is not shown yet
    );
    if (svg !== drawn) figure.innerHTML = svg;
    drawn = svg;
  };
  try {
    render();
    new ResizeObserver(render).observe(figure);
  } catch (error) {
    figure.className = 'kit-error';
    figure.setAttribute('role', 'alert');
    figure.textContent = `This diagram could not be drawn: ${(error as Error).message}`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  all('script[data-diagram]').forEach(drawFigure);
  for (const parent of new Set(
    all('[data-view]').map((view) => view.parentElement!),
  )) {
    const views = viewsIn(parent);
    showView(views.find((view) => !view.hidden) ?? views[0]!);
  }
  const status = document.createElement('div');
  status.id = 'kit-toast';
  status.setAttribute('role', 'status');
  document.body.append(status);
  markControls();
});
