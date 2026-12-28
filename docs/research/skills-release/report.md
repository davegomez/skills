# Releasing the architecture skills through skills.sh

Verified 2026-12-16 UTC against the live official docs and published `skills` CLI **1.11.0**. npm's `latest.gitHead` and the annotated `v1.11.0` tag resolve to `5a6667828c196eb777dd1dc55189464b6f08a333`; source citations below pin that revision, not unreleased `main`. The CLI requires Node.js ≥22.20. Commands are instructions only: none was executed. [1][2][14]

## Publish: Git content, not a registry release

For these GitHub-hosted skills, publication means making the revised skill directories available at the Git ref consumers install. The CLI has no `publish` command; `init` scaffolds a `SKILL.md`, it does not publish it. A GitHub Release, npm package, per-skill version bump, manifest or skills.sh submission is not required for this Git-source route. The required frontmatter is `name` and `description`; `skills/<name>/SKILL.md` is a standard discovery location. This conclusion follows from the documented creation/install workflow and CLI dispatch, not a separate release API. [3][4]

**Repository-specific constraint:** GitHub reports `davegomez/skills` as public with default branch **main**. Unqualified installs resolve remote HEAD (with API fallbacks to main/master), not the author's local checkout. Work on **develop** therefore does not update the normal main channel until made available there; an explicit develop ref is a separate preview channel. [5][6]

Both [ios-architecture][7] and [rust-architecture][8] on remote main (`96ed56d…`) currently set `metadata.internal: true`; the inspected develop checkout does too. Public GitHub visibility does **not** make them normally discoverable. The creation docs say internal skills require `INSTALL_INTERNAL_SKILLS=1`, but **1.11.0 source is more permissive**: exact `--skill` names opt into internal discovery, as does `--include-internal`. Ordinary listing and bulk/glob selection omit internal skills by default. `internal` is a discovery filter, not access control. [3][9]

```sh
# Ordinary repository discovery; currently hides both internal skills.
npx skills@1.11.0 add davegomez/skills --list
# Inspect them without installing.
INSTALL_INTERNAL_SKILLS=1 npx skills@1.11.0 add davegomez/skills --list

# Exact names opt in, even with their current internal metadata.
npx skills@1.11.0 add davegomez/skills --skill ios-architecture
npx skills@1.11.0 add davegomez/skills --skill rust-architecture
```

These install to the current project by default; `-g` selects user-wide installation and `-a <agent>` selects an agent. For a future normally discoverable release, removing the internal marker would be a separate, deliberate skill change; this research does not make it. [3][9][10]

## Versions and refs

The **CLI package version** (`skills@1.11.0`) is independent of the **repository ref**. The parser accepts branches/tags via `#ref`, semver-shaped tags or full 40-character commits via `owner/repo@ref`, and GitHub `/tree/<ref>/<path>` URLs. Ordinary `owner/repo@name` selects a **skill**, not a branch: `@ios-architecture` selects that skill; `@develop`, `@latest` and even `@v2` are not branch/latest-release selectors. Use `#ref` when ambiguous. There is no Git-source semver-range/latest-GitHub-Release resolution in this parser. [10][11]

```sh
# Preview the remote develop branch, not the local working tree.
npx skills@1.11.0 add 'davegomez/skills#develop' --skill ios-architecture rust-architecture
# Hypothetical release tag: it must exist before this can work.
npx skills@1.11.0 add 'davegomez/skills#v1.2.3' --skill ios-architecture rust-architecture
```

A tag/ref addresses a repository revision containing both skills, not an independent per-skill package version. Updates retain the recorded ref: a branch follows that branch, an unchanged tag/full SHA stays there, and an unqualified source follows the default branch. Creating a newer tag does **not** move existing tag-pinned consumers; they must `add` again with the new ref and matching scope/agents. For immutable reproducibility prefer a full SHA or a tag that is never moved. [11][12]

## Directory discovery is not publication

The official FAQ says leaderboard inclusion happens automatically from anonymous telemetry when users run `skills add`; rankings use installation counts. The official CLI page documents `DISABLE_TELEMETRY=1` to opt out. No separate publish/reindex command or indexing SLA is documented there; do not promise immediate listing, ranking or refreshed page contents after a push/tag. `add --list` inspects a repository; `find` searches the skills.sh catalog. These are different checks. [10][13][15]

```sh
npx skills@1.11.0 find ios-architecture --owner davegomez
npx skills@1.11.0 find rust-architecture --owner davegomez
```

## Consumer updates and limits

Run from the consuming project, not this author repository. These commands target only the two installed skills from this source; update names are **positional**, not `--skill`. Use `-g` instead of `-p` for global installs. Bare `npx skills update` is supported, but its interactive/auto-detected scope is less explicit. [10][12]

```sh
npx skills@1.11.0 check -p --source davegomez/skills ios-architecture rust-architecture
npx skills@1.11.0 update -p --source davegomez/skills ios-architecture rust-architecture
```

- `check` does not reinstall; it returns exit 1 for available updates, project-local modifications, or a failed source check. `update` compares tracked skill content/path, not a frontmatter version, so changes to references/scripts count too. Publication does not automatically refresh existing installations. [1][10][12]
- Project `skills-lock.json` records content hashes and a Git `commit`. `skills install` restores that commit, including with `--frozen-lockfile`; it is **not** the fetch-latest command. `update` advances the installed content/commit within the recorded ref. Legacy entries without `skillPath` cannot update in place and require re-adding; untracked hand-copied skills are not a managed update channel. [1][12]
- Inspect/back up consumer edits first: update reinstalls changed upstream skills, not a three-way merge. Public-GitHub audit warnings can prompt interactively; `-y`/non-TTY proceeds with warnings rather than making audits a hard gate. `--discover` opts into installing newly found skills, but skips internal ones; it is unnecessary for updating these two already tracked names. [10][12]

## Verification and limits

Read the official pages, npm metadata, annotated tag target, parser, discovery/add pipeline and update source; checked the remote main/develop frontmatter and local develop files. No skills CLI commands, installs, releases, pushes, Git writes or skill edits were performed. No executable code changed, so no application test suite was applicable. Consumer installations, live catalog inclusion, refresh latency and audit verdicts remain untested; this is a source-verified release note, not an end-to-end release attestation.

[1]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/README.md
[2]: https://registry.npmjs.org/skills/latest
[3]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/docs/creating-skills.md
[4]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/cli.ts#L352-L499
[5]: https://api.github.com/repos/davegomez/skills
[6]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/sources/blob.ts#L306-L328
[7]: https://github.com/davegomez/internal-skills/blob/96ed56d0b4cb9c4e1971cd975bfff8a0c213dd3a/skills/ios-architecture/SKILL.md#L1-L6
[8]: https://github.com/davegomez/internal-skills/blob/96ed56d0b4cb9c4e1971cd975bfff8a0c213dd3a/skills/rust-architecture/SKILL.md#L1-L6
[9]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/commands/add/add.ts#L380-L409
[10]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/docs/commands.md
[11]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/sources/parser.ts#L380-L575
[12]: https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/commands/update/update.ts
[13]: https://skills.sh/docs/faq
[14]: https://api.github.com/repos/vercel-labs/skills/git/tags/b4cc32043697a23ba8758b28ffd214273b753b33
[15]: https://skills.sh/docs/cli
