# grill-with-ui development

`skills/grill-with-ui` is the skill. This folder holds its tests; an install does not copy it.

## Origin

The code comes from [`jasonku09/grill-with-ui`](https://github.com/jasonku09/grill-with-ui) at commit `fc0de407ff3ca5c981304afba0ecf059ed5ce6cd`, copyright (c) 2026 Jason Ku, MIT License. Keep `skills/grill-with-ui/LICENSE` with the skill: the MIT License requires it.

The runtime files started as exact copies. `SKILL.md` was then rewritten and split: `visualize.md`, `wait-mode.md`, and `finish.md` hold the steps that only some turns reach, and `mattpocock.md` and `standalone.md` hold the 2 sets of interview rules. The code is now TypeScript, and only `LICENSE` remains as it was. The upstream `design/` and `docs/` folders and the CI files are not here.

## Runtime

`grill.sh` runs the skill in Bun, and in Node 24 or later as the fallback. For this reason it uses only `node:` modules, not `Bun.serve` or `Bun.build`, and only TypeScript syntax that a runtime can remove (no enums, no parameter properties). It has no dependencies and no build step, so an install is a copy of the folder.

`lib/assets.ts` makes the scripts of the page and of the visual kit. It joins the modules in the order of their imports and removes the types. This has 2 limits: 2 modules of the page cannot use the same top-level name, and only `import { a } from "./b.ts"` works. `assets.test.ts` finds a mistake in either one.

## Checks

The type checker and Biome are only in this folder. `biome.json` has the usual rules of the author, with 2 exceptions for the skill: `noNonNullAssertion` is off, because `noUncheckedIndexedAccess` needs `!` where the code knows that a value is there, and `noDescendingSpecificity` is off, because the CSS keeps the rules of a component together. The tests can also use `any`. Biome does not format Markdown here, because agents read `SKILL.md` as it is. Run the commands here:

```sh
bun install
bun run check      # types, lint, and format
bun run format     # fix the format and the safe lint faults
bun run test       # the unit tests in Bun
bun run test:node  # the same tests in Node
```

The `*.e2e.ts` files need Playwright with its own Chromium. Run each one with `bun` or `node`, and set `PLAYWRIGHT_PKG` to the `index.mjs` file of an installed `@playwright/test`. The server that a test starts uses the same runtime as the test. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects a browser binary for `page.e2e.ts`, `ui.e2e.ts` and `visual-kit.e2e.ts`. `GRILL_EVIDENCE_DIR` saves screenshots.

## Design system

The files are in `page/`. `ui.css` holds the tokens and the look, `ui.ts` holds the components as functions that return HTML, and `fonts/` holds Inter, Newsreader and JetBrains Mono (SIL OFL 1.1), with only the characters and weights that the page uses. The server puts them in `page.html` in place of `<!-- grill-ui -->`, fonts included, so the page makes no other request. `store.ts` holds the state and what is staged, `views.ts` makes the parts of the page from the store, and `page.ts` draws them and handles the clicks and keys. `morph.ts` changes only the nodes that differ, so an update from the agent keeps your focus, text selection, and scroll position. The Paper file "Grill UI" has the same components and token names on its page "Design system". Paper has no theme modes, so there each color token has a `-light` and a `-dark` version, and each component has a `theme` prop. A `compact` prop does the work of the media queries.

To see each component in each state, write the gallery and open `states.html`:

```sh
bun supporting/grill-with-ui/ui-gallery.ts <folder>
```

The page has 3 layouts: 1 column below 768 px, the list beside the question from 768 px, and the discussion beside both from 1200 px. `ui.e2e.ts` opens the gallery at 5 widths in the 2 themes. It checks contrast, sideways scroll, target size, names, the keyboard, larger text, and reduced motion.

## Differences from upstream

- `new --rules` is required. With `mattpocock`, the grill follows the `grilling` and `domain-modeling` skills, and keeps the glossary and the ADRs. These are the 2 skills that Matt Pocock's `grill-with-docs` calls. An agent cannot call `grill-with-docs` itself, because only a user can start it. With `standalone`, the grill writes only the design doc, as upstream does.
- The page is new, and it is built on the design system. Like upstream, it has a list, 1 question, and a discussion beside it. Each option has its ratings as small labels at the bottom, as upstream does, but a circle shows the value in place of a color. The look follows a DESIGN.md of Perplexity (a serif for the question, a sans for the controls, and 1 graphite action), with 5 state colors added, and the list shows new replies. The data, the actions, and the server routes are the same.
- `patch --ack N` records what a send says, so the agent writes only replies and new questions. The page shows the agent as working from the unacknowledged send, without a separate patch.
- The files in `kit/` give the visual its look, interactions, and diagram layout. The server puts them in place of `<!-- grill-kit -->`, and `export` writes the standalone file.
