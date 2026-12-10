# Agent Tooling

How this repository exposes instructions, skills, and validation to coding agents.

Content lives where the most tools look for it natively. When a second tool needs the same file, it is reached by symlink rather than by copy.

## Layout

| Content | Lives in | Read natively by |
| --- | --- | --- |
| Instructions | [`AGENTS.md`](../AGENTS.md) | Copilot, Claude Code, Codex, Gemini CLI, Amp, Zed, and other `AGENTS.md`-aware tools |
| Glob-scoped rules | `.github/instructions/<name>.instructions.md` | Copilot directly; Claude Code through `.claude/rules/<name>.md` |
| Skills | `.agents/skills/<name>/SKILL.md` | Copilot and other Agent Skills clients; Claude Code through `.claude/skills` |
| Claude rules | `.claude/rules/<name>.md` | Claude Code |

Exactly two things are bridges rather than copies:

- `.claude/skills` → `../.agents/skills`, because Claude Code reads skills from `.claude/`, not `.agents/`.
- `.claude/rules/<name>.md` → `../../.github/instructions/<name>.instructions.md`.

Everything else is read in place.

## Instructions

`AGENTS.md` is the always-on routing document. It carries the workflow, the agent behaviors, and the git policy, and links to the scoped rules by path.

[`CLAUDE.md`](../CLAUDE.md) exists only to point Claude Code at `AGENTS.md`, because Claude Code suppresses `AGENTS.md` when a `CLAUDE.md` is present at or above the working directory.

## Glob-Scoped Rules

Extension scoping has no cross-vendor mechanism, so this is the one place where a vendor directory is unavoidable:

- Copilot reads `.github/instructions/**/*.instructions.md` and does not expand `@file` references inside one.
- Claude reads `.claude/rules/**/*.md` and resolves a relative `@` import against the rule file itself, so a pointer to another file would arrive as a bare path.

The rule text is therefore written once, in the Copilot location, and `.claude/rules/` holds a symlink to it. One file serves both tools because each ignores the frontmatter keys it does not know:

```markdown
---
description: 'Markdown authoring rules for all .md files'
applyTo: '**/*.md'
paths:
  - '**/*.md'
---
```

`description` and `applyTo` are Copilot's; `paths` is Claude's. Keep the two glob lists identical. Write `applyTo` as a comma-separated list of explicit globs; do not use brace expansion, because the comma is the separator. A rule with neither key is loaded unconditionally by that tool, which is how the commit-message, pull-request, and AI-disclosure rules are delivered — there is no file that *is* a commit message or a pull request body.

## Skills

A skill is a directory with a `SKILL.md` whose frontmatter has `name` (equal to the directory name — Copilot silently drops a skill whose name does not match) and `description`.

`.agents/skills/` is the cross-client location. `.claude/skills` is a symlink to it. Generated dependency skill symlinks (for example `apollo-client`, installed by pnpm) are not repository content; `pnpm check:agents` skips symlinked skill directories and validates only real ones.

### Using Skills

At the start of a task, scan `.agents/skills/*/SKILL.md` and read each `name` and `description`. If one matches, read that `SKILL.md` and follow it. Skills are opt-in workflows; the glob-scoped rules are passive. Do not load unrelated skills — each one costs context.

## Adding a Rule

1. Create `.github/instructions/<name>.instructions.md` with the frontmatter above and the rule text inline.
2. Add `.claude/rules/<name>.md` as a relative symlink:

   ```sh
   ln -s ../../.github/instructions/<name>.instructions.md .claude/rules/<name>.md
   ```

3. Add it to the routing list in `AGENTS.md`.
4. Run `pnpm check:agents`.

## Adding a Skill

Create `.agents/skills/<name>/SKILL.md` with a `name` matching the directory and a description that says when to read it, when to use it, and what it does. No bridge to maintain: `.claude/skills` already points at the directory. Run `pnpm check:agents`.

## Guardrails

`pnpm check:agents` — run directly or by the `Agent Config Invariants` workflow in CI — fails when:

- a required link is missing, is a regular file, or does not resolve
- a rule is missing `description`, or has `applyTo` and `paths` out of step
- a `.claude/rules/` entry has no matching `.github/instructions/` file, or the reverse
- a `.instructions.md` copy appears under `.claude/`
- a skill's `name:` does not match its directory, or a real skill directory is not tracked by git
- `AGENTS.md` grows past its 28 KB budget (Codex truncates the instruction chain silently at 32 KiB)
- a relative Markdown link in an agent document does not resolve from the file containing it

It generates nothing and repairs nothing; it only reports.

## Known Limits

- Copilot's support for symlinked instruction files and skill directories is undocumented. It is reported to load them while the Customizations view omits them, so check discovery there before assuming a file is wrong.
- Replacing a symlink with a copy reintroduces the drift this layout removes. The check only catches a copy in a checked location.
- Windows clones need `core.symlinks=true`; otherwise Git checks a symlink out as a text file holding the target path.
