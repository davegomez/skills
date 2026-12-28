// The design system of the grill page: pure functions that return HTML, styled by ui.css.
// A value whose name ends in Html is safe HTML already (from md()). Every other value is escaped here.
// data: { act: "clear", q: "q4" } becomes data-act and data-q, which the page listens to.
globalThis.grillUI = (() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const attrs = (o) => Object.entries(o).map(([k, v]) => (v === true ? ` ${k}` : v === undefined || v === null || v === false ? "" : ` ${k}="${esc(v)}"`)).join("");
  const dataAttrs = (data = {}) => attrs(Object.fromEntries(Object.entries(data).map(([k, v]) => ["data-" + k, v])));
  const cls = (...names) => names.filter(Boolean).join(" ");
  const sr = (text) => (text ? `<span class="g-sr"> ${esc(text)}</span>` : "");
  const list = (items) => (items || []).filter(Boolean).join("");
  const up = (id) => String(id ?? "").toUpperCase();

  // ---- small parts ----
  const PATHS = {
    check: "M4 10.5l4 4 8-9.5", pause: "M7 4v12M13 4v12", plus: "M10 4v12M4 10h12", minus: "M4 10h12",
    alert: "M10 2.5l8 14.5H2zM10 7.5v4.500M10 13.700v1.600", pencil: "M3.500 16.500l1-4L14 3l3 3-9.500 9.500z",
  };
  const Icon = (name) => `<svg class="g-icon g-icon-${name}" viewBox="0 0 20 20" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
  const Spin = () => '<span class="g-spin" aria-hidden="true"></span>';
  // The state of the agent: waiting, working, idle (nobody listens), warn, done.
  const Signal = (kind = "waiting") => (kind === "working" ? Spin() : kind === "warn" ? Icon("alert") : `<span class="g-dot g-dot-${esc(kind)}" aria-hidden="true"></span>`);

  // variant: "primary" (one per view), "soft" (accept or add), "quiet" (the default)
  const Button = ({ label, about, variant = "quiet", busy, disabled, id, title, data }) =>
    `<button type="button" class="${cls("g-button", variant !== "quiet" && "g-button-" + variant)}"${attrs({ id, title, disabled: !!(disabled || busy), "aria-busy": busy ? "true" : null })}${dataAttrs(data)}>${busy ? Spin() : ""}${esc(label)}${sr(about)}</button>`;
  const TextLink = ({ label, about, href, id, term, disabled, data }) => {
    const c = cls("g-link", term && "g-link-term");
    return href !== undefined ? `<a class="${c}"${attrs({ id, href })}${dataAttrs(data)}>${esc(label)}${sr(about)}</a>`
      : `<button type="button" class="${c}"${attrs({ id, disabled: !!disabled })}${dataAttrs(data)}>${esc(label)}${sr(about)}</button>`;
  };
  const Busy = ({ label }) => `<b class="g-row g-busy">${Spin()}${esc(label)}</b>`;
  const Flag = ({ label, tone = "info" }) => `<span class="${cls("g-flag", tone === "recommended" && "g-flag-recommended")}">${esc(label)}</span>`;
  const Marker = ({ textHtml }) => `<mark class="g-marker">${textHtml}</mark>`;
  const markLead = (html) => { const m = /^\s*<strong>.*?<\/strong>/s.exec(html); return m ? Marker({ textHtml: m[0].trim() }) + html.slice(m[0].length) : Marker({ textHtml: html }); };

  const STATES = { staged: "Staged", sent: "Sent", decided: "Decided" };
  const StateLabel = ({ state, about, data }) => (!Object.hasOwn(STATES, state || "") ? ""
    : `<span class="g-state">${state === "sent" ? Spin() : Icon("check")}<b>${STATES[state]}</b>${state === "staged" && data ? TextLink({ label: "Clear", about, data }) : ""}</span>`);
  const Field = ({ id, label, placeholder, value = "", describedBy, data }) =>
    `<textarea class="g-field" rows="1"${attrs({ id, "aria-label": label, placeholder: placeholder || label, "aria-describedby": describedBy })}${dataAttrs(data)}>\n${esc(value)}</textarea>`; // the parser drops this first line break, so a value that starts with one keeps it

  // ---- a question ----
  const VALUES = [["good", "Good"], ["mixed", "Mixed"], ["poor", "Poor"], ["na", "Does not apply"]];
  const inSentence = (name) => (/^.[a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
  const Ratings = ({ axes = [], ratings }) => {
    const groups = VALUES.map(([v, name]) => [name, axes.filter((a) => ratings && ratings[a.key] === v).map((a) => esc(inSentence(String(a.name))))]).filter(([, names]) => names.length);
    return groups.length ? `<p class="g-ratings">${groups.map(([name, names]) => `<strong>${name}:</strong> ${names.join(", ")}.`).join(" ")}</p>` : "";
  };
  const Option = ({ q, k, textHtml, multi, checked, state, flag, was, ratings, axes, whyLabel, whyHtml, locked }) => {
    const id = `${q}-${k}`, head = list([flag && Flag(flag), was && `<b>${esc(was)}</b>`]);
    return `<div class="g-option"${attrs({ "data-state": state })}>
      <input type="${multi ? "checkbox" : "radio"}" class="g-choice"${attrs({ id, name: q, value: k, checked: !!checked, disabled: !!locked })}><b class="g-key" aria-hidden="true">${esc(k)}</b>
      <div class="g-option-text">${head || state ? `<div class="g-option-head"><span class="g-row">${head}</span>${StateLabel({ state, about: `option ${k} of ${up(q)}`, data: { act: "clear", q, k } })}</div>` : ""}
        <label${attrs({ for: id })}><span class="g-sr">Option ${esc(k)}. </span>${state === "decided" ? markLead(textHtml) : textHtml}</label>${Ratings({ axes, ratings })}${whyHtml ? `<p class="g-why"><strong>${esc(whyLabel || `Why ${k}`)}:</strong> ${whyHtml}</p>` : ""}</div></div>`;
  };
  // An empty field answers nothing. ui.css shows the Stage text button and its warning only while there is text.
  const OwnAnswer = ({ q, draft = "", state, answerHtml, placeholder = "Write a different answer", locked }) => {
    const id = `${q}-own`;
    if (state) return `<div class="g-option"${attrs({ "data-state": state })}><span class="g-choice g-choice-on" aria-hidden="true"></span><div class="g-option-text"><div class="g-option-head"><b>Your answer</b>${StateLabel({ state, about: `your answer to ${up(q)}`, data: { act: "clear", q } })}</div><p class="g-own-text">${state === "decided" ? Marker({ textHtml: answerHtml }) : answerHtml}</p></div></div>`;
    if (locked) return "";
    return `<div class="g-own">${Icon("pencil")}${Field({ id, label: `${placeholder} to ${up(q)}`, placeholder, value: draft, describedBy: id + "-note", data: { draft: "free", q } })}${Button({ label: "Stage text", variant: "soft", about: "for " + up(q), data: { act: "stage-text", q } })}<p class="g-own-note" id="${esc(id)}-note">This text is not staged. Send does not include it.</p></div>`;
  };
  const OptionSheet = ({ labelledBy, multi, options, whyLabel, whyHtml, own }) =>
    `<div class="g-sheet"${attrs({ role: multi ? "group" : "radiogroup", "aria-labelledby": labelledBy })}>${list(options)}${whyHtml ? `<p class="g-sheet-why"><strong>${esc(whyLabel)}:</strong> ${whyHtml}</p>` : ""}${own || ""}</div>`;
  const Meta = ({ q, levelName, reason, deps, tags }) => {
    const parts = list([(levelName || reason) && `<span>${levelName ? TextLink({ label: levelName, term: true, about: "(what the levels mean)", data: { act: "levels", q } }) + "." : ""}${reason ? ` ${esc(reason)}.` : ""}</span>`, deps && `<span class="g-muted">After ${esc(deps)}</span>`, ...(tags || []).map((label) => Flag({ label }))]);
    return parts ? `<div class="g-meta">${parts}</div>` : "";
  };
  const QuestionHead = ({ id, titleHtml, bodyHtml, ...meta }) =>
    `<header class="g-question-head">${Meta({ q: id, ...meta })}<h3 class="g-title"${attrs({ id: id + "-title" })}>${titleHtml}</h3>${bodyHtml ? `<p class="g-lead">${bodyHtml}</p>` : ""}</header>`;
  const Question = ({ id, parts }) => `<section class="g-question"${attrs({ id, "aria-labelledby": id + "-title" })}>${list(parts)}</section>`;
  const SelectHint = ({ q, acceptLabel }) => `<div class="g-hint"><b>Select 1 or more</b>${acceptLabel ? TextLink({ label: acceptLabel, about: "for " + up(q), data: { act: "accept", q } }) : ""}</div>`;
  const Links = ({ links }) => `<div class="g-links">${list(links)}</div>`;
  const Suggestion = ({ q, textHtml, whyHtml, locked }) =>
    `<div class="g-suggestion"><b>The agent suggests</b><div class="g-between"><p class="g-subtitle">${textHtml}</p>${locked ? "" : Button({ label: "Accept", variant: "soft", about: "the suggestion for " + up(q), data: { act: "accept", q } })}</div>${whyHtml ? `<p><strong>Why:</strong> ${whyHtml}</p>` : ""}</div>`;
  // A staged action that is not an answer: defer or reopen.
  const StagedAction = ({ q, label, state }) => `<div class="g-staged"><b>${esc(label)}</b>${StateLabel({ state, about: `"${label}" for ${up(q)}`, data: { act: "clear", q } })}</div>`;
  const QuickCheck = ({ id, multi, titleHtml, lead, answerHtml, acceptLabel = "Accept", state, whyHtml, links, ...meta }) =>
    `<section class="g-quick"${attrs({ id, "aria-labelledby": id + "-title" })}>${Meta({ q: id, ...meta })}<h3 class="g-subtitle"${attrs({ id: id + "-title" })}>${titleHtml}</h3>${state
      ? `<div class="g-staged"><span class="g-row"><span class="${cls("g-choice g-choice-on", multi && "g-choice-box")}" aria-hidden="true"></span><span>${answerHtml}</span></span>${StateLabel({ state, about: "the answer to " + up(id), data: { act: "clear", q: id } })}</div>`
      : `<div class="g-between"><p>${lead ? esc(lead) + " " : ""}<strong>${answerHtml}</strong></p>${Button({ label: acceptLabel, variant: "soft", about: "for " + up(id), data: { act: "accept", q: id } })}</div>`}${whyHtml ? `<p><strong>Why:</strong> ${whyHtml}</p>` : ""}${links && links.length ? Links({ links }) : ""}</section>`;
  const Decision = ({ id, titleHtml, answerHtml, deferred, action }) =>
    `<div class="g-decision"${attrs({ id })}><div><p class="g-muted"${attrs({ id: id + "-title" })}>${titleHtml}</p><p>${deferred ? `<b class="g-row">${Icon("pause")}Deferred</b>` : Marker({ textHtml: answerHtml })}</p></div>${TextLink({ label: action || (deferred ? "Answer" : "Change"), about: up(id), data: { act: "open", q: id } })}</div>`;

  // ---- discussion ----
  const Message = ({ who, time, state, html, data }) =>
    `<li class="g-message"><p class="g-who${who === "You" && !state ? " g-muted" : ""}">${state === "sent" ? Spin() : ""}<span>${[who, time || state].filter(Boolean).map(esc).join(" · ")}</span>${state === "staged" ? TextLink({ label: "Remove", about: "this message", data }) : ""}</p><div>${html}</div></li>`;
  const Composer = ({ q, id, label = "Ask about this question", value = "", about }) =>
    `<div class="g-composer">${Field({ id, label: label + (about ? " " + about : ""), placeholder: label, value, describedBy: id + "-note", data: { draft: "thread", q } })}${Button({ label: "Add", variant: "soft", about: about ? "the message " + about : "", data: { act: "add", q } })}<p class="g-composer-note g-muted" id="${esc(id)}-note">Send includes this text, also if you do not select Add.</p></div>`;
  const Discussion = ({ title = "Discussion of this question", messages = [], empty = "No messages. Ask anything about this question. The agent answers after the next Send.", older, composer }) =>
    `<div class="g-discussion"><h4 class="g-heading">${esc(title)}</h4>${older || ""}${messages.length ? `<ol class="g-messages">${list(messages)}</ol>` : `<p class="g-muted">${esc(empty)}</p>`}${composer || ""}</div>`;
  const ProsCons = ({ rows, title = "Pros and cons" }) => {
    const side = (name, icon, items) => `<div><b>${name}</b><ul>${(items || []).map((h) => `<li>${Icon(icon)}<span>${h}</span></li>`).join("")}</ul></div>`;
    return `<div class="g-proscons"><h4 class="g-heading">${esc(title)}</h4>${rows.map((r) => `<div class="g-proscons-row"><b class="g-key">${esc(r.k)}</b>${side("Pros", "plus", r.prosHtml)}${side("Cons", "minus", r.consHtml)}</div>`).join("")}</div>`;
  };

  // ---- page ----
  const DocumentHead = ({ title, intentHtml }) => `<header class="g-doc-head"><h1>${esc(title)}</h1>${intentHtml ? `<p class="g-muted">${intentHtml}</p>` : ""}</header>`;
  const SectionHead = ({ id, title, detail }) => `<header class="g-section-head"${attrs({ id })}><h2${attrs({ id: id && id + "-title" })}>${esc(title)}</h2>${detail ? `<p class="g-muted">${esc(detail)}</p>` : ""}</header>`;
  const Note = ({ label = "Note from the agent", html }) => `<aside class="g-note"><strong>${esc(label)}:</strong> ${html}</aside>`;
  const Banner = ({ tone, title, html = "" }) => `<div class="${cls("g-banner", tone === "warn" && "g-banner-warn")}" role="${tone === "warn" ? "alert" : "status"}">${Icon(tone === "warn" ? "alert" : "check")}<p><strong>${esc(title)}</strong> ${html}</p></div>`;
  const Wait = ({ title, text }) => `<div class="g-wait" role="status">${Spin()}<div><p class="g-subtitle">${esc(title)}</p>${text ? `<p class="g-muted">${esc(text)}</p>` : ""}</div></div>`;
  const ReadingMap = ({ rounds, left }) =>
    `<nav class="g-map" aria-label="Reading map">${rounds.map((r) => `<h2 class="${r.current ? "" : "g-muted"}">${esc(r.label)}</h2><ol>${r.items.map((i) => `<li><a${attrs({ href: i.href, "aria-current": i.current ? "true" : null })}><span>${esc(i.label)}</span><span class="${cls("g-map-lines", i.decided && "g-map-decided")}" style="--lines:${Math.max(1, Math.min(20, Number(i.lines) || 2))}" aria-hidden="true"></span><span class="${cls("g-map-state", i.pending && "g-map-pending")}">${esc(i.state)}</span></a></li>`).join("")}</ol>`).join("")}${left ? `<p class="g-muted">${esc(left)}</p>` : ""}</nav>`;
  // The questions in the More panel, where the reading map has no space.
  const QuestionList = ({ items }) => `<h3 class="g-heading">Questions</h3><ul class="g-question-list">${items.map((i) => `<li><a${attrs({ href: i.href })}><b>${esc(i.label)}</b><span class="g-muted">${esc(i.state)}</span></a></li>`).join("")}</ul>`;
  // On a small screen the bar keeps More and one primary button. narrowPrimary replaces primary there.
  const ActionBar = ({ signal, status, detail, tools = [], primary = "", narrowPrimary }) =>
    `<footer class="g-bar"><div class="g-bar-in"><div class="g-bar-status"><p role="status">${esc(status)}</p>${detail ? `<p class="g-bar-detail${signal === "warn" ? "" : " g-muted"}">${Signal(signal)}<span>${esc(detail)}</span></p>` : ""}</div><div class="g-bar-actions"><span class="g-bar-tools">${list(tools)}</span><span class="g-bar-more">${Button({ label: "More", data: { act: "more" } })}</span>${narrowPrimary ? `<span class="g-bar-wide">${primary}</span><span class="g-bar-narrow">${narrowPrimary}</span>` : primary ? `<span class="g-bar-primary">${primary}</span>` : ""}</div></div></footer>`;
  const Confirm = ({ title, detail, actions }) => `<footer class="g-bar" role="group"${attrs({ "aria-label": title })}><div class="g-bar-in"><div class="g-bar-status"><p>${esc(title)}</p><p class="g-muted">${esc(detail)}</p></div><div class="g-bar-actions">${list(actions)}</div></div></footer>`;
  const Panel = ({ id, title, children, open }) => `<dialog class="g-panel"${attrs({ id, open: !!open, "aria-labelledby": id + "-title" })}><header class="g-between"><h2${attrs({ id: id + "-title" })}>${esc(title)}</h2>${TextLink({ label: "Close", about: title, data: { act: "close" } })}</header>${list(children)}</dialog>`;
  const Term = ({ name, html, avoid }) => `<div class="g-term"><dt>${esc(name)}</dt><dd>${html}${avoid ? `<p class="g-muted">Do not use: ${esc(avoid)}</p>` : ""}</dd></div>`;
  const TermList = ({ terms, empty }) => (terms.length ? `<dl class="g-terms">${list(terms)}</dl>` : `<p class="g-muted">${esc(empty)}</p>`);
  const Choices = ({ name, legend, options, value }) => `<fieldset class="g-choices"><legend>${esc(legend)}</legend>${options.map(([v, label]) => `<label><input type="radio"${attrs({ name, value: v, checked: v === value })}><span>${esc(label)}</span></label>`).join("")}</fieldset>`;
  const Checkbox = ({ id, label, help, checked }) => `<div class="g-check"><input type="checkbox" class="g-choice"${attrs({ id, checked: !!checked, "aria-describedby": help ? id + "-help" : null })}><div><label${attrs({ for: id })}>${esc(label)}</label>${help ? `<p class="g-muted" id="${esc(id)}-help">${esc(help)}</p>` : ""}</div></div>`;
  const VisualStrip = ({ kind, detail, action, tone }) => `<div class="${cls("g-strip", tone === "warn" && "g-strip-warn")}">${tone === "warn" ? Icon("alert") : ""}<p>${kind ? `<strong>${esc(kind)}</strong> · ` : ""}${esc(detail)}</p>${action || ""}</div>`;

  return { esc, Icon, Spin, Signal, Busy, Button, TextLink, Flag, Marker, StateLabel, Field, Ratings, Option, OwnAnswer, OptionSheet, Meta, QuestionHead, Question, SelectHint, Links, Suggestion, StagedAction, QuickCheck, Decision,
    Message, Composer, Discussion, ProsCons, DocumentHead, SectionHead, Note, Banner, Wait, ReadingMap, QuestionList, ActionBar, Confirm, Panel, Term, TermList, Choices, Checkbox, VisualStrip };
})();
