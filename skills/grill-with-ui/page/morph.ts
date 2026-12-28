// Changes an element to match new HTML and keeps each node that stays. So the focus, the text
// selection, the scroll position, and the place of a screen reader survive an update.
const drawn = new Map<Element, string>();

export function morph(element: Element, html: string) {
  if (drawn.get(element) === html) return;
  drawn.set(element, html);
  const template = document.createElement('template');
  template.innerHTML = html;
  morphChildren(element, template.content);
}

const idOf = (node: Node) => (node instanceof Element ? node.id : '');
const isSame = (a: Node, b: Node) =>
  a.nodeName === b.nodeName && idOf(a) === idOf(b);

function morphChildren(element: Element, next: ParentNode & Node) {
  let current = element.firstChild;
  const removeUntil = (end: ChildNode | null) => {
    while (current && current !== end) {
      const after = current.nextSibling;
      current.remove();
      current = after;
    }
  };
  for (const wanted of [...next.childNodes]) {
    // Go past nodes only when an id is there to compare.
    let match = current;
    while (match && !isSame(match, wanted))
      match = idOf(wanted) || idOf(match) ? match.nextSibling : null;
    if (!match) {
      element.insertBefore(wanted, current);
      continue;
    }
    removeUntil(match);
    morphNode(match, wanted);
    current = match.nextSibling;
  }
  removeUntil(null);
}

function morphNode(a: Node, b: Node) {
  if (!(a instanceof Element && b instanceof Element)) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }
  for (const { name, value } of [...b.attributes])
    if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) {
    const isOurs =
      name === 'tabindex' ||
      (name === 'open' && a instanceof HTMLDialogElement);
    if (!isOurs && !b.hasAttribute(name)) a.removeAttribute(name);
  }
  if (a instanceof HTMLInputElement)
    a.checked = (b as HTMLInputElement).checked;
  else if (!(a instanceof HTMLTextAreaElement)) morphChildren(a, b);
  else if (a.value !== (b as HTMLTextAreaElement).value)
    a.value = (b as HTMLTextAreaElement).value;
}
