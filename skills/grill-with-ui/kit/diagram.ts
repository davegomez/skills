// Diagrams from a JSON spec, drawn as SVG: `flow` puts boxes in layers, `sequence` puts steps under actors.
import { esc } from '../lib/html.ts';

type Point = [x: number, y: number];
type EdgeSpec = { from: string; to: string; label?: string; assumed?: string };
type NodeSpec = { id: string; label?: string; note?: string; assumed?: string };
type ActorSpec = { id: string; label?: string; assumed?: string };
export type FlowSpec = {
  title?: string;
  dir?: 'right' | 'down';
  nodes: NodeSpec[];
  edges?: (EdgeSpec | string[])[];
};
export type SequenceSpec = {
  title?: string;
  actors: (ActorSpec | string)[];
  steps: (EdgeSpec | string[])[];
};

/** A place in a layer: a node, or an empty slot that a long edge goes through. */
type Slot = {
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
  index: number;
};
type FlowNode = NodeSpec & Slot & { lines: string[]; notes: string[] };
type FlowEdge = EdgeSpec & {
  points: Point[];
  isBack: boolean;
  isLoop: boolean;
};
type Link = { edge: FlowEdge; from: FlowNode; to: FlowNode; via: Slot[] };

const GAP = 34; // between the nodes of a layer
const PAD = 20;
const SWEEPS = 8;
const STEP = 48; // the height of a step in a sequence
const FIRST_STEP = 100;

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);
const mean = (numbers: number[]) => sum(numbers) / numbers.length;

// ---- the spec ----
function fail(message: string): never {
  throw new Error(message);
}
const listOf = <T>(value: T[] | undefined, name: string) =>
  Array.isArray(value) ? value : fail(`the diagram needs a "${name}" array`);

function byId<T extends { id: string }>(items: T[], what: string) {
  const map = new Map<string, T>();
  for (const item of items) {
    if (map.has(item.id)) fail(`${what} "${item.id}" appears twice`);
    map.set(item.id, item);
  }
  return map;
}
/** `["a", "b", "label"]` is the short form of an edge or a step. */
function edgeOf(
  spec: EdgeSpec | string[],
  ids: Map<string, unknown>,
): EdgeSpec {
  const edge = Array.isArray(spec)
    ? { from: spec[0]!, to: spec[1]!, label: spec[2] }
    : spec;
  for (const id of [edge.from, edge.to])
    if (!ids.has(id))
      fail(`an edge or step names "${id}", which is not in the diagram`);
  return edge;
}
function wrap(text: string, max: number) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = `${lines.at(-1)} ${word}`;
    if (lines.length && longer.length <= max) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

const tagOf = (assumed: string) => `assumed · ${assumed}`;

// ---- the layout of a flow ----
function nodeOf(spec: NodeSpec): FlowNode {
  const lines = wrap(String(spec.label ?? spec.id), 26);
  const notes = wrap(String(spec.note ?? ''), 34);
  // The assumed tag is above the right half of the box, and an arrow comes in at the middle.
  const tag = spec.assumed ? tagOf(spec.assumed).length * 6.2 + 10 : 0;
  const w = Math.max(
    90,
    2 * tag,
    ...lines.map((l) => l.length * 8 + 32),
    ...notes.map((l) => l.length * 6.6 + 32),
  );
  const h = 24 + lines.length * 19 + notes.length * 16;
  return { ...spec, lines, notes, w, h, x: 0, y: 0, layer: 0, index: 0 };
}

/** An edge back to a node on the current walk makes a cycle. The layout reverses it. */
function markCycles(nodes: Map<string, FlowNode>, edges: FlowEdge[]) {
  const onWalk = new Set<string>();
  const done = new Set<string>();
  const walk = (id: string) => {
    onWalk.add(id);
    for (const edge of edges.filter((e) => e.from === id && !e.isLoop)) {
      if (onWalk.has(edge.to)) edge.isBack = true;
      else if (!done.has(edge.to)) walk(edge.to);
    }
    onWalk.delete(id);
    done.add(id);
  };
  for (const id of nodes.keys()) if (!done.has(id)) walk(id);
}

/** Each node goes in the layer after its deepest parent. Long edges get a slot in each layer between. */
function layersOf(nodes: FlowNode[], links: Link[], isAcross: boolean) {
  for (let moved = true; moved; ) {
    moved = false;
    for (const { from, to } of links)
      if (to.layer <= from.layer) {
        to.layer = from.layer + 1;
        moved = true;
      }
  }
  const layers: Slot[][] = [];
  const put = <T extends Slot>(slot: T) => {
    layers[slot.layer] ??= [];
    layers[slot.layer]!.push(slot);
    return slot;
  };
  nodes.forEach(put);
  const size = isAcross ? { w: 0, h: 24 } : { w: 24, h: 0 };
  for (const { from, to, via } of links)
    for (let layer = from.layer + 1; layer < to.layer; layer++)
      via.push(put({ ...size, x: 0, y: 0, layer, index: 0 }));
  return layers;
}

/** Moves each slot toward the middle of its neighbours, so that fewer edges cross. */
function sortLayers(layers: Slot[][], links: Link[]) {
  const pairs = links.flatMap(({ from, to, via }) => {
    const chain = [from, ...via, to];
    return chain.slice(1).map((slot, i) => [chain[i]!, slot] as const);
  });
  const setIndexes = (layer: Slot[]) =>
    layer.forEach((slot, i) => {
      slot.index = i - (layer.length - 1) / 2;
    });
  layers.forEach(setIndexes);
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    const isDown = sweep % 2 === 0;
    for (const layer of isDown ? layers : layers.toReversed()) {
      const wanted = new Map(
        layer.map((slot) => {
          const near = isDown
            ? pairs.filter(([, to]) => to === slot).map(([from]) => from.index)
            : pairs.filter(([from]) => from === slot).map(([, to]) => to.index);
          return [slot, near.length ? mean(near) : slot.index];
        }),
      );
      layer.sort(
        (a, b) => wanted.get(a)! - wanted.get(b)! || a.index - b.index,
      );
      setIndexes(layer);
    }
  }
}

/** Gives each slot its position. "main" goes along the layers, and "side" goes along one layer. */
function place(layers: Slot[][], isAcross: boolean, widestLabel: number) {
  const [main, side, depth, breadth] = isAcross
    ? (['x', 'y', 'w', 'h'] as const)
    : (['y', 'x', 'h', 'w'] as const);
  const lengthOf = (layer: Slot[]) =>
    sum(layer.map((slot) => slot[breadth] + GAP)) - GAP;
  // On the way down, a label needs width like a box. Across, it needs space between 2 layers.
  const longest = Math.max(isAcross ? 0 : widestLabel, ...layers.map(lengthOf));
  const between = isAcross ? Math.max(110, widestLabel + 30) : 70;
  let position = PAD;
  for (const layer of layers) {
    const deepest = Math.max(...layer.map((slot) => slot[depth]));
    let next = PAD + 14 + (longest - lengthOf(layer)) / 2;
    for (const slot of layer) {
      slot[side] = next;
      slot[main] = position + (deepest - slot[depth]) / 2;
      next += slot[breadth] + GAP;
    }
    position += deepest + between;
  }
  const length = position - between + PAD;
  const breadthOfAll = longest + 2 * PAD;
  return isAcross
    ? { width: length, height: breadthOfAll + 14 }
    : { width: breadthOfAll, height: length };
}

function connect(links: Link[], isAcross: boolean) {
  const middle = ({ x, y, w, h }: Slot): Point => [x + w / 2, y + h / 2];
  const lanes = new Map<string, number>(); // the edges between the same 2 nodes do not cover each other
  for (const { edge, from, to, via } of links) {
    const key = JSON.stringify([from.id, to.id]);
    const lane = lanes.get(key) ?? 0;
    lanes.set(key, lane + 1);
    const shift = Math.ceil(lane / 2) * (lane % 2 ? 16 : -16);
    const [fromX, fromY] = middle(from);
    const [toX, toY] = middle(to);
    const start: Point = isAcross
      ? [from.x + from.w, fromY + shift]
      : [fromX + shift, from.y + from.h];
    const end: Point = isAcross ? [to.x, toY + shift] : [toX + shift, to.y];
    const points = [start, ...via.map(middle), end];
    edge.points = edge.isBack ? points.reverse() : points;
  }
}

export function flow(spec: FlowSpec) {
  const isAcross = spec.dir !== 'down';
  const nodes = listOf(spec.nodes, 'nodes').map(nodeOf);
  const ids = byId(nodes, 'node');
  const edges = (spec.edges ?? []).map((given): FlowEdge => {
    const edge = edgeOf(given, ids);
    return {
      ...edge,
      points: [],
      isBack: false,
      isLoop: edge.from === edge.to,
    };
  });
  markCycles(ids, edges);
  const links = edges
    .filter((edge) => !edge.isLoop)
    .map((edge): Link => {
      const [from, to] = [ids.get(edge.from)!, ids.get(edge.to)!];
      return edge.isBack
        ? { edge, from: to, to: from, via: [] }
        : { edge, from, to, via: [] };
    });
  const layers = layersOf(nodes, links, isAcross);
  sortLayers(layers, links);
  const labels = edges.map(({ label }) => String(label ?? '').length * 6.6);
  const size = place(layers, isAcross, Math.max(0, ...labels));
  connect(links, isAcross);
  for (const edge of edges.filter((e) => e.isLoop)) {
    const { x, y, w } = ids.get(edge.from)!;
    edge.points = [
      [x + w - 30, y],
      [x + w - 10, y],
    ];
  }
  return { isAcross, nodes, edges, ...size };
}

export function sequence(spec: SequenceSpec) {
  const actors = listOf(spec.actors, 'actors').map((given) => {
    const actor: ActorSpec = typeof given === 'string' ? { id: given } : given;
    return { ...actor, label: String(actor.label ?? actor.id), x: 0 };
  });
  const ids = byId(actors, 'actor');
  const steps = listOf(spec.steps, 'steps').map((given) => edgeOf(given, ids));
  const column = Math.max(
    170,
    ...steps.map(({ label }) => String(label ?? '').length * 6.8 + 40),
    ...actors.map(({ label }) => label.length * 8 + 60),
  );
  actors.forEach((actor, i) => {
    actor.x = PAD + column / 2 + i * column;
  });
  return {
    actors,
    steps: steps.map((step, i) => ({
      ...step,
      y: FIRST_STEP + i * STEP,
      x1: ids.get(step.from)!.x,
      x2: ids.get(step.to)!.x,
    })),
    column,
    width: actors.length * column + 2 * PAD,
    height: FIRST_STEP + steps.length * STEP,
  };
}

// ---- the drawing ----
type Anchor = 'start' | 'middle' | 'end';
const text = (
  x: number,
  y: number,
  words: string | undefined,
  className = '',
  anchor: Anchor = 'middle',
) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}"${className && ` class="${className}"`}>${esc(words)}</text>`;
const box = (x: number, y: number, w: number, h: number, assumed?: string) =>
  `<rect class="d-node${assumed ? ' assumed' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>`;
const line = (path: string, assumed?: string) =>
  `<path class="d-line${assumed ? ' assumed' : ''}" d="${path}" marker-end="url(#kit-arrow)"/>`;
const assumption = (x: number, y: number, assumed?: string, anchor?: Anchor) =>
  assumed ? text(x, y, tagOf(assumed), 'd-assumed', anchor) : '';

function curve(points: Point[], isAcross: boolean) {
  const parts = points.slice(1).map(([x, y], i) => {
    const [fromX, fromY] = points[i]!;
    const [middleX, middleY] = [(fromX + x) / 2, (fromY + y) / 2];
    return isAcross
      ? `C${middleX} ${fromY} ${middleX} ${y} ${x} ${y}`
      : `C${fromX} ${middleY} ${x} ${middleY} ${x} ${y}`;
  });
  return `M${points[0]!.join(' ')}${parts.join('')}`;
}

function flowSvg({ isAcross, nodes, edges }: ReturnType<typeof flow>) {
  const lines = edges.map(({ points, isLoop, assumed }) =>
    line(
      isLoop
        ? `M${points[0]!.join(' ')}c-6 -26 26 -26 20 -1`
        : curve(points, isAcross),
      assumed,
    ),
  );
  const boxes = nodes.map(({ x, y, w, h, lines, notes, assumed }) => {
    const words = lines.map((l, i) => text(x + w / 2, y + 26 + i * 19, l));
    const small = notes.map((l, i) =>
      text(x + w / 2, y + 24 + lines.length * 19 + i * 16, l, 'd-note'),
    );
    return [
      box(x, y, w, h, assumed),
      ...words,
      ...small,
      assumption(x + w, y - 5, assumed, 'end'),
    ].join('');
  });
  const labels = edges.map(({ points, isLoop, label, assumed }) => {
    const i = Math.floor((points.length - 1) / 2);
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[i + 1]!;
    const x = (x1 + x2) / 2;
    const y = (y1 + y2) / 2 - (isLoop ? 22 : 4);
    return (
      (label ? text(x, y, label, 'd-label') : '') +
      assumption(x, y + 14, assumed)
    );
  });
  return [...lines, ...boxes, ...labels].join('');
}

function sequenceSvg({
  actors,
  steps,
  column,
  height,
}: ReturnType<typeof sequence>) {
  const columns = actors.map(
    ({ x, label, assumed }) =>
      `<line class="d-life" x1="${x}" x2="${x}" y1="56" y2="${height - 10}"/>` +
      box(x - column / 2 + 12, 16, column - 24, 40, assumed) +
      text(x, 41, label),
  );
  const arrows = steps.map(({ x1, x2, y, label, assumed }) => {
    const middle = (x1 + x2) / 2;
    const arrow =
      x1 === x2
        ? line(`M${x1} ${y - 6}h30v16h-28`, assumed) +
          text(x1 + 38, y + 6, label, 'd-label', 'start')
        : line(`M${x1} ${y}H${x2 + (x2 > x1 ? -2 : 2)}`, assumed) +
          text(middle, y - 7, label, 'd-label');
    return arrow + assumption(middle, y + 15, assumed);
  });
  return [...columns, ...arrows].join('');
}

const ARROW =
  '<defs><marker id="kit-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" ' +
  'orient="auto-start-reverse"><path class="d-head" d="M0 0L10 5L0 10z"/></marker></defs>';

function svg(
  title: string | undefined,
  items: { id: string; label?: string }[],
  width: number,
  height: number,
  body: string,
) {
  const name = `${title || 'Diagram'}: ${items.map(({ id, label }) => label ?? id).join(', ')}`;
  const size = `width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"`;
  return `<svg ${size} role="img" aria-label="${esc(name)}">${ARROW}${body}</svg>`;
}

/** A flow that is wider than the room goes down, because a page scrolls down more easily than sideways. */
function flowIn(spec: FlowSpec, room: number) {
  const layout = flow(spec);
  if (!layout.isAcross || layout.width <= room) return layout;
  const down = flow({ ...spec, dir: 'down' });
  return down.width < layout.width ? down : layout;
}

export function draw(
  kind: string,
  spec: FlowSpec | SequenceSpec,
  room = Number.POSITIVE_INFINITY,
) {
  if (kind === 'flow') {
    const layout = flowIn(spec as FlowSpec, room);
    return svg(
      spec.title,
      layout.nodes,
      layout.width,
      layout.height,
      flowSvg(layout),
    );
  }
  if (kind === 'sequence') {
    const layout = sequence(spec as SequenceSpec);
    return svg(
      spec.title,
      layout.actors,
      layout.width,
      layout.height,
      sequenceSvg(layout),
    );
  }
  return fail(`unknown diagram "${kind}"; use flow or sequence`);
}
