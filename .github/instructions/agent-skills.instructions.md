---
description: 'Principles for writing and maintaining agent skills and instruction files. Covers progressive disclosure, goals over prescription, rot prevention, and the symlink layout that keeps one copy per rule.'
applyTo: '.agents/**, .github/instructions/**, .claude/rules/**, .claude/skills/**'
paths:
  - '.agents/**'
  - '.github/instructions/**'
  - '.claude/rules/**'
  - '.claude/skills/**'
---

# Agent Skills & Instructions

These rules apply to `.agents/skills/`, `.github/instructions/`, `.claude/rules/`, and `.claude/skills`.

## 1. Progressive Disclosure

Agents have amnesia. Every conversation they rediscover the repo, pick the wrong tool, and repeat the same mistakes. Skills disclose information progressively, loaded only when the agent decides it is relevant. **A good skill is a router.**

- The `name` and `description` are the only parts always in context. Describe *when to read* the skill, *when to use* it, and *what it does*, in that order.
- Inside the file, keep `SKILL.md` a thin workflow linking to `references/` and `scripts/`, loaded only when the current step needs them.
- Agent effectiveness declines as skills multiply. Every new skill has a context cost; weigh it against the benefit.

## 2. Skills Are Not Just Code

- Be precise about the **goal** (what "done" looks like, how to self-verify), the **constraints** (security boundaries, no-go zones), and **context the agent cannot derive** (where data lives, which tool to use).
- Be ambiguous about **steps**, **failures**, and **runtime specifics**. The agent can read an error; do not prescribe a brittle sequence that breaks when the repo changes.
- Prefer a goal plus a verification criterion over a checklist of file edits.

## 3. Prevent Rot

1. **Split durable from volatile.** Hand-write the workflow and principles; reference schemas, endpoints, and CLI flags.
2. **Point to a single source of truth.** Link to docs, READMEs, or source files instead of duplicating them.
3. **Regenerate, don't patch.** When a skill needs significant updates, rewrite from a stable base rather than stacking patches.

## 4. Ask Questions, Don't Make Demands

Before writing a skill, learn what the agent can do and what broke on previous runs. Design around its tools and the context it can reach. Asking is cheaper than guessing.

## 5. Selective Creation

Write a skill when the work:

1. is repeated ("have I done this three times and will I do it three more?"),
2. is done badly by default,
3. needs context the model lacks (internal APIs, payload shapes, domain conventions),
4. or can run on autopilot with a goal, context, evaluation criteria, and schedule.

If the agent handles the task efficiently without a skill, do not add one.

---

## Quiltt Conventions

### File Layout

- **`.github/instructions/` is the single source of truth for rules.** One file per concern, holding the rule text plus `description`, `applyTo` (read by Copilot), and `paths` (read by Claude) in the same frontmatter. Each tool ignores the key it does not know.
- **`.claude/rules/` is symlinks, not copies.** Every `<name>.md` points at `../../.github/instructions/<name>.instructions.md`. Edit the target; never edit a link, and never replace it with a copy.
- **`.agents/skills/` is the single source of truth for skills.** `.claude/skills` is a symlink to that directory, so skill content exists exactly once.
- **Generated dependency skill symlinks (for example `apollo-client`) are not repository content.** The agent check skips symlinked skill directories and only validates real ones.
- **Rules cannot be `@`-included.** Copilot does not expand file references inside `*.instructions.md`, and Claude resolves a relative `@` import against the containing file. Put the text inline in the instruction file.
- **Use `applyTo` / `paths` globs to scope each file narrowly.** Keep each file's domain tight. Both keys carry the same glob list. Write `applyTo` as a comma-separated list of explicit globs; do not use brace expansion, because the comma is the separator.

### Instructions vs. Skills

- **Instructions** (`.instructions.md`) apply passively whenever someone edits a matching file. Use `applyTo` globs.
- **Skills** (`SKILL.md`) are workflows the agent chooses to invoke. Use when the agent needs to opt in.

### Maintenance

- **Check for conflicts** before adding a rule. A new instruction must not contradict another on the same topic.
- **Remove before adding.** Replace or update stale guidance instead of layering a second rule on top.
- **One skill, one purpose.** Split unrelated workflows.
- **Retire stale skills.** If a skill has not been triggered in weeks, remove it.
- **Start with an instruction.** If agents keep missing it, that is evidence a skill is needed.

---

## Checklist

When creating or reviewing a skill or instruction file:

- [ ] `pnpm check:agents` passes
- [ ] Rule text lives in exactly one file under `.github/instructions/`, and `.claude/rules/` holds only a symlink to it
- [ ] `applyTo` and `paths` list the same globs
- [ ] Skill content lives in `.agents/skills/` and is reached by symlink, never by a copy
- [ ] No hand edits to the `.claude/rules/` or `.claude/skills` symlinks
- [ ] `applyTo` / `paths` glob is as narrow as possible while covering all relevant files
- [ ] `description` follows the anatomy: when to read / when to use / what it does
- [ ] The skill is precise about goals, constraints, and non-derivable context; ambiguous about steps, failures, and runtime specifics
- [ ] Headings follow [markdown.instructions.md](markdown.instructions.md)
- [ ] No duplicated content exists in another skill or instruction file
