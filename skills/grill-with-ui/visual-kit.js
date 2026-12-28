// Visual kit: diagrams from a JSON spec, and the usual prototype interactions from data attributes.
// The server inlines this file and visual-kit.css into a visual that carries the kit marker.
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fail = (msg) => { throw new Error(msg); };
  const list = (v, name) => (Array.isArray(v) ? v : fail('the diagram needs a "' + name + '" array'));
  const edgeOf = (e) => (Array.isArray(e) ? { from: e[0], to: e[1], label: e[2] } : { ...e });
  const wrap = (text, max) => {
    const lines = [""];
    for (const word of String(text ?? "").split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last && (last + " " + word).length > max) lines.push(word); else lines[lines.length - 1] = last ? last + " " + word : word;
    }
    return lines.filter(Boolean);
  };
  const byIds = (items, what) => {
    const map = new Map();
    for (const n of items) { if (map.has(n.id)) fail(what + ' "' + n.id + '" appears twice'); map.set(n.id, n); }
    return map;
  };
  const known = (map, e) => { for (const id of [e.from, e.to]) if (!map.has(id)) fail('an edge or step names "' + id + '", which is not in the diagram'); return e; };

  // Layered layout: break cycles, give each node the layer after its deepest parent, thread long
  // edges through empty slots, order each layer by its neighbours, then place the layers.
  function flow(spec) {
    const across = spec.dir !== "down", GAP = 34, LAYER = across ? 110 : 70, PAD = 20;
    const nodes = list(spec.nodes, "nodes").map((n) => {
      const lines = wrap(n.label ?? n.id, 26), notes = n.note ? wrap(n.note, 34) : [];
      const w = Math.max(90, ...lines.map((l) => l.length * 8 + 32), ...notes.map((l) => l.length * 6.6 + 32));
      return { ...n, lines, notes, w, h: 24 + lines.length * 19 + notes.length * 16 };
    });
    const map = byIds(nodes, "node");
    const edges = (spec.edges || []).map((e) => known(map, edgeOf(e)));
    // Cycles: an edge back to a node still on the walk is laid out reversed and drawn as given.
    const out = new Map(nodes.map((n) => [n, []])), seen = new Map();
    for (const e of edges) if (e.from !== e.to) out.get(map.get(e.from)).push(e);
    const walk = (n) => { seen.set(n, 1); for (const e of out.get(n)) { const m = map.get(e.to); if (seen.get(m) === 1) e.back = true; else if (!seen.has(m)) walk(m); } seen.set(n, 2); };
    for (const n of nodes) if (!seen.has(n)) walk(n);
    const links = edges.filter((e) => e.from !== e.to).map((e) => ({ e, a: map.get(e.back ? e.to : e.from), b: map.get(e.back ? e.from : e.to) }));
    for (const n of nodes) n.layer = 0;
    for (let i = 0, moved = true; moved && i <= nodes.length; i++) { moved = false; for (const { a, b } of links) if (b.layer <= a.layer) { b.layer = a.layer + 1; moved = true; } }
    const layers = [];
    const put = (n) => { (layers[n.layer] ||= []).push(n); return n; };
    nodes.forEach(put);
    const pairs = [];
    for (const l of links) {
      l.via = [];
      for (let k = l.a.layer + 1; k < l.b.layer; k++) l.via.push(put({ layer: k, w: across ? 0 : 24, h: across ? 24 : 0, slot: true }));
      const chain = [l.a, ...l.via, l.b];
      for (let i = 1; i < chain.length; i++) pairs.push([chain[i - 1], chain[i]]);
    }
    const index = () => layers.forEach((l) => l.forEach((n, i) => { n.i = i - (l.length - 1) / 2; }));
    index();
    for (let sweep = 0; sweep < 8; sweep++) {
      const down = sweep % 2 === 0;
      for (const layer of down ? layers : layers.slice().reverse()) {
        for (const n of layer) { const near = pairs.filter((p) => p[down ? 1 : 0] === n).map((p) => p[down ? 0 : 1].i); n.want = near.length ? near.reduce((s, x) => s + x, 0) / near.length : n.i; }
        layer.sort((p, q) => p.want - q.want || p.i - q.i); index();
      }
    }
    // Place: "main" runs along the layers, "side" within one.
    const main = across ? "x" : "y", side = across ? "y" : "x", mainLen = across ? "w" : "h", sideLen = across ? "h" : "w";
    const span = (l) => l.reduce((s, n) => s + n[sideLen] + GAP, -GAP);
    const widest = Math.max(0, ...layers.map(span));
    let pos = PAD;
    for (const layer of layers) {
      const deep = Math.max(...layer.map((n) => n[mainLen]));
      let s = PAD + 14 + (widest - span(layer)) / 2;
      for (const n of layer) { n[side] = s; n[main] = pos + (deep - n[mainLen]) / 2; s += n[sideLen] + GAP; }
      pos += deep + LAYER;
    }
    const mid = (n) => [n.x + n.w / 2, n.y + n.h / 2];
    const lanes = new Map();
    for (const l of links) {
      const key = [l.a.id, l.b.id].join("\n"), lane = lanes.get(key) || 0; lanes.set(key, lane + 1);
      const shift = lane ? Math.ceil(lane / 2) * (lane % 2 ? 16 : -16) : 0;
      const nudge = ([x, y]) => (across ? [x, y + shift] : [x + shift, y]);
      const [ax, ay] = mid(l.a), [bx, by] = mid(l.b);
      const pts = [nudge(across ? [l.a.x + l.a.w, ay] : [ax, l.a.y + l.a.h]), ...l.via.map(mid), nudge(across ? [l.b.x, by] : [bx, l.b.y])];
      l.e.points = l.e.back ? pts.reverse() : pts;
    }
    for (const e of edges) if (e.from === e.to) { const n = map.get(e.from); e.points = [[n.x + n.w - 30, n.y], [n.x + n.w - 10, n.y]]; e.loop = true; }
    return { across, nodes, edges, width: across ? pos - LAYER + PAD : widest + 2 * PAD, height: across ? widest + 2 * PAD + 14 : pos - LAYER + PAD };
  }

  function sequence(spec) {
    const actors = list(spec.actors, "actors").map((a) => (typeof a === "string" ? { id: a, label: a } : { ...a, label: a.label ?? a.id }));
    const map = byIds(actors, "actor");
    const steps = list(spec.steps, "steps").map((s) => known(map, edgeOf(s)));
    const col = Math.max(170, ...steps.map((s) => String(s.label ?? "").length * 6.8 + 40), ...actors.map((a) => String(a.label).length * 8 + 60));
    actors.forEach((a, i) => { a.x = 20 + col / 2 + i * col; });
    steps.forEach((s, i) => { s.y = 100 + i * 48; s.x1 = map.get(s.from).x; s.x2 = map.get(s.to).x; });
    return { actors, steps, col, width: actors.length * col + 40, height: 100 + steps.length * 48 };
  }

  const text = (x, y, s, cls, anchor = "middle") => '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '"' + (cls ? ' class="' + cls + '"' : "") + ">" + esc(s) + "</text>";
  const box = (x, y, w, h, assumed) => '<rect class="d-node' + (assumed ? " assumed" : "") + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8"/>';
  const line = (d, assumed) => '<path class="d-line' + (assumed ? " assumed" : "") + '" d="' + d + '" marker-end="url(#kit-arrow)"/>';
  const tag = (a) => "assumed · " + a;

  function drawFlow(g) {
    const curve = (p) => p.slice(1).reduce((d, [x, y], i) => {
      const [px, py] = p[i], mx = (px + x) / 2, my = (py + y) / 2;
      return d + (g.across ? "C" + [mx, py, mx, y, x, y] : "C" + [px, my, x, my, x, y]).replaceAll(",", " ");
    }, "M" + p[0].join(" "));
    const lines = g.edges.map((e) => line(e.loop ? "M" + e.points[0].join(" ") + "c-6 -26 26 -26 20 -1" : curve(e.points), e.assumed)).join("");
    const labels = g.edges.map((e) => {
      const i = Math.floor((e.points.length - 1) / 2), [x1, y1] = e.points[i], [x2, y2] = e.points[i + 1];
      const x = (x1 + x2) / 2, y = (y1 + y2) / 2 - (e.loop ? 22 : 4);
      return (e.label ? text(x, y, e.label, "d-label") : "") + (e.assumed ? text(x, y + 14, tag(e.assumed), "d-assumed") : "");
    }).join("");
    const nodes = g.nodes.map((n) => box(n.x, n.y, n.w, n.h, n.assumed)
      + n.lines.map((l, i) => text(n.x + n.w / 2, n.y + 26 + i * 19, l)).join("")
      + n.notes.map((l, i) => text(n.x + n.w / 2, n.y + 24 + n.lines.length * 19 + i * 16, l, "d-note")).join("")
      + (n.assumed ? text(n.x + n.w, n.y - 5, tag(n.assumed), "d-assumed", "end") : "")).join("");
    return lines + nodes + labels;
  }
  function drawSequence(g) {
    return g.actors.map((a) => '<line class="d-life" x1="' + a.x + '" x2="' + a.x + '" y1="56" y2="' + (g.height - 10) + '"/>' + box(a.x - g.col / 2 + 12, 16, g.col - 24, 40, a.assumed) + text(a.x, 41, a.label)).join("")
      + g.steps.map((s) => (s.x1 === s.x2 ? line("M" + s.x1 + " " + (s.y - 6) + "h30v16h-28", s.assumed) + text(s.x1 + 38, s.y + 6, s.label, "d-label", "start")
        : line("M" + s.x1 + " " + s.y + "H" + (s.x2 + (s.x2 > s.x1 ? -2 : 2)), s.assumed) + text((s.x1 + s.x2) / 2, s.y - 7, s.label, "d-label"))
        + (s.assumed ? text((s.x1 + s.x2) / 2, s.y + 15, tag(s.assumed), "d-assumed") : "")).join("");
  }
  const kinds = { flow: [flow, drawFlow], sequence: [sequence, drawSequence] };
  function draw(kind, spec) {
    if (!Object.hasOwn(kinds, kind)) fail('unknown diagram "' + kind + '"; use flow or sequence');
    const g = kinds[kind][0](spec);
    const names = (g.nodes || g.actors).map((n) => n.label ?? n.id).join(", ");
    return '<svg width="' + g.width + '" height="' + g.height + '" viewBox="0 0 ' + g.width + " " + g.height + '" role="img" aria-label="' + esc((spec.title || "Diagram") + ": " + names) + '">'
      + '<defs><marker id="kit-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="d-head" d="M0 0L10 5L0 10z"/></marker></defs>'
      + kinds[kind][1](g) + "</svg>";
  }
  globalThis.grillKit = { flow, sequence, draw };
  if (typeof document === "undefined") return;

  const el = (id) => document.getElementById(id);
  const actions = {
    // Show one view and hide the others beside it: tabs, sidebar screens, wizard steps.
    show(id) {
      const view = el(id); if (!view) return;
      for (const v of view.parentElement.children) if (v.hasAttribute("data-view")) v.hidden = v !== view;
      mark();
    },
    toggle(id, from) { const t = el(id); if (t) { t.hidden = !t.hidden; from.setAttribute("aria-expanded", String(!t.hidden)); } },
    dialog(id) { el(id)?.showModal?.(); },
    close(_, from) { from.closest("dialog")?.close(); },
    toast(message) { const t = el("kit-toast"); t.textContent = message; clearTimeout(actions.timer); actions.timer = setTimeout(() => { t.textContent = ""; }, 3000); },
  };
  const mark = () => document.querySelectorAll("[data-show]").forEach((b) => b.setAttribute("aria-current", String(!!el(b.dataset.show) && !el(b.dataset.show).hidden)));
  document.addEventListener("click", (e) => {
    const from = e.target.closest("[data-show], [data-toggle], [data-dialog], [data-close], [data-toast]");
    if (from) for (const k of ["close", "show", "toggle", "dialog", "toast"]) if (k in from.dataset) actions[k](from.dataset[k], from);
  });
  document.addEventListener("DOMContentLoaded", () => {
    for (const s of document.querySelectorAll("script[data-diagram]")) {
      const f = document.createElement("figure");
      try { f.className = "diagram"; f.innerHTML = draw(s.dataset.diagram, JSON.parse(s.textContent)); } catch (e) { f.className = "kit-error"; f.setAttribute("role", "alert"); f.textContent = "This diagram could not be drawn: " + e.message; }
      s.after(f);
    }
    for (const parent of new Set([...document.querySelectorAll("[data-view]")].map((v) => v.parentElement))) {
      const views = [...parent.children].filter((v) => v.hasAttribute("data-view")), first = views.find((v) => !v.hidden) || views[0];
      for (const v of views) v.hidden = v !== first;
    }
    for (const b of document.querySelectorAll("[data-toggle]")) b.setAttribute("aria-expanded", String(!!el(b.dataset.toggle) && !el(b.dataset.toggle).hidden));
    const toast = document.createElement("div"); toast.id = "kit-toast"; toast.setAttribute("role", "status"); document.body.append(toast);
    mark();
  });
})();
