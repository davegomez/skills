# Engineering skills

Agent skills for Claude Code, Codex, Cursor, and other agents that the [`skills`](https://github.com/vercel-labs/skills) CLI supports.

## Skills

| Skill | What it does |
|---|---|
| [`be-ambitious`](skills/be-ambitious/SKILL.md) | Rewrites a task or prompt to aim higher in altitude, depth, and range, with an outside judge that checks the result. |
| [`grill-with-ui`](skills/grill-with-ui/README.md) | Holds a grilling interview about a design or plan on a local browser page, then writes the design doc. |
| [`memory-triage`](skills/memory-triage/SKILL.md) | Sorts the notes of a Claude Code auto memory store with a script, so that Claude examines only the doubtful notes and you approve each change from 1 table. |
| [`react-testing-library`](skills/react-testing-library/SKILL.md) | Writes and reviews React and React Native component tests with Testing Library, with every rule tied to a source. |
| [`tutor`](skills/tutor/SKILL.md) | Teaches a skill through questions, explanations and worked examples, then checks what you can do without help. |

## Install

```sh
npx skills add davegomez/skills --skill be-ambitious
npx skills add davegomez/skills --skill grill-with-ui
npx skills add davegomez/skills --skill memory-triage
npx skills add davegomez/skills --skill react-testing-library
npx skills add davegomez/skills --skill tutor
```

## Use `be-ambitious`

In Claude Code, the skill runs only when you invoke it. Give it the task to rewrite:

```text
/be-ambitious fix the crash in the login screen
```

The reply has 2 parts:

- A rewritten prompt in 1 fenced block. Its last line starts with `Judge:` and names the evidence that shows the work is done.
- A ledger with 1 line for each change, and the actions that you must do.

The skill does not do the task. You read the prompt and decide what to run. Each addition outside the original scope is on a line that starts with `With my approval only:`. Each unconfirmed dependency is on a line that starts with `First check:`.

The method comes from Felix Rieseberg, [How to be more ambitious](https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/).

## Use `grill-with-ui`

It needs [Bun](https://bun.sh), or Node 24 or later, and no other package. Give it the topic:

```text
/grill-with-ui the offline mode of the app
```

The agent opens a local page with its questions, the options, and a recommendation for each one. You answer in any order, then send all the answers in 1 turn. At the end, the agent writes a design doc in your project.

When the `grilling` and `domain-modeling` skills from [`mattpocock/skills`](https://github.com/mattpocock/skills) are installed, the grill follows them. The [`grill-with-ui` README](skills/grill-with-ui/README.md) has the full instructions.

The skill comes from [`jasonku09/grill-with-ui`](https://github.com/jasonku09/grill-with-ui).

## Use `memory-triage`

In Claude Code, the skill runs only when you invoke it. Invoke it in the repository whose auto memory you want to review:

```text
/memory-triage
```

A script sorts each note of the memory store into 1 class. It needs Python 3.9 or later and no other package. Claude examines only the notes that the script marks as doubtful, then shows 1 table with a proposed action for each note. Nothing changes until you answer `apply`.

The skill keeps no backup. A dropped note is deleted for good.

## Use `tutor`

Ask for a lesson, practice or a quiz. Give the task you want to do on your own, for example, “Teach me to spot when a chart is misleading” or “Quiz me on Spanish past tenses, one sentence at a time.” If you have already tried the task, include your attempt. The tutor needs no other files or tools.

## Development

`supporting/` holds the test cases, the eval harness, and the history of each skill. An install does not copy it. These files tell how to change and check a skill: [`be-ambitious`](supporting/be-ambitious/README.md), [`grill-with-ui`](supporting/grill-with-ui/README.md), [`memory-triage`](supporting/memory-triage/README.md), and [`tutor`](supporting/tutor/README.md).

## License

[GNU Affero General Public License v3.0](LICENSE), except `grill-with-ui`, which keeps the [MIT License](skills/grill-with-ui/LICENSE) of its original.
