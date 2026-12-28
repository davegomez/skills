# grill-with-ui development

`skills/grill-with-ui` is the skill. This folder holds its tests; an install does not copy it.

## Origin

The code comes from [`jasonku09/grill-with-ui`](https://github.com/jasonku09/grill-with-ui) at commit `fc0de407ff3ca5c981304afba0ecf059ed5ce6cd`, copyright (c) 2026 Jason Ku, MIT License. Keep `skills/grill-with-ui/LICENSE` with the skill: the MIT License requires it.

The runtime files started as exact copies. `SKILL.md` was then rewritten and split: `visualize.md`, `wait-mode.md`, and `finish.md` hold the steps that only some turns reach, and `mattpocock.md` and `standalone.md` hold the 2 sets of interview rules. In the tests, only the paths to the skill folder changed. The upstream `design/` and `docs/` folders and the CI files are not here.

## Tests

Run them from the repository root with Node 20 or later:

```sh
node --test supporting/grill-with-ui/tests/*.test.mjs
```

The `*.e2e.mjs` files need Playwright with its own Chromium. Run each one with `node`, and set `PLAYWRIGHT_PKG` to the `index.mjs` file of an installed `@playwright/test`. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects a browser binary for `page.e2e.mjs` and `visual-kit.e2e.mjs`. `GRILL_EVIDENCE_DIR` saves screenshots.

## Design system

`ui.css` holds the tokens and the look, `ui.js` holds the components as functions that return HTML, and `fonts/` holds Inter and IBM Plex Mono (SIL OFL 1.1). The server puts them in `page.html` in place of `<!-- grill-ui -->`, fonts included, so the page makes no other request. `page.html` holds the data, the staging, and the order of the parts. Its `morph()` changes only the nodes that differ, so an update from the agent keeps your focus, text selection, and scroll position. The Paper file "Grill UI" has the same components and token names on its page "Design system". Paper has no theme modes, so there each color token has a `-light` and a `-dark` version, and each component has a `theme` prop. A `compact` prop does the work of the container queries.

To see each component in each state, write the gallery and open `states.html`:

```sh
node supporting/grill-with-ui/ui-gallery.mjs <folder>
```

`ui.e2e.mjs` opens the gallery at 5 widths in the 2 themes. It checks contrast, sideways scroll, target size, names, the keyboard, larger text, and reduced motion.

## Differences from upstream

- `new --rules` is required. With `mattpocock`, the grill follows the `grilling` and `domain-modeling` skills, and keeps the glossary and the ADRs. These are the 2 skills that Matt Pocock's `grill-with-docs` calls. An agent cannot call `grill-with-docs` itself, because only a user can start it. With `standalone`, the grill writes only the design doc, as upstream does.
- `page.html` is a new page on the design system: 1 document in place of a list, a card, and a side panel. The data, the actions, and the server routes are the same.
- `patch --ack N` records what a send says, so the agent writes only replies and new questions. The page shows the agent as working from the unacknowledged send, without a separate patch.
- `visual-kit.css` and `visual-kit.js` give the visual its look, interactions, and diagram layout. The server puts them in place of `<!-- grill-kit -->`, and `export` writes the standalone file.
