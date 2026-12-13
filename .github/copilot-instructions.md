# Default Copilot Agent

## FIRST: Read AGENTS.md

**Before doing anything else, read [`AGENTS.md`](../AGENTS.md) at the repository root.** Copilot loads it natively, so the rules, behaviors, git policy, and PR defaults are not repeated here. This file carries only what is specific to Copilot.

## Instructions

Glob-scoped rules live in `.github/instructions/*.instructions.md` and load automatically for matching files. The `applyTo` frontmatter key is the subscription. Do not copy a rule into this file.

## Skills

At the start of a task, scan `.agents/skills/*/SKILL.md` and read each `name` and `description`. When one matches, read that `SKILL.md` and follow it rather than re-deriving the workflow. `.claude/skills` is a symlink to the same directory.

## Validation

Run `pnpm check:agents` after editing `AGENTS.md`, an instruction file, or a skill. CI runs the same check as **Agent Config Invariants**.
