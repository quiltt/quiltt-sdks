---
description: 'Commit message conventions and standards.'
---

# Commit Messages

Write commit messages in imperative mood with no type prefix. Create commits only when the user explicitly asks (see [AGENTS.md](../../AGENTS.md#git--version-control)).

## Format

```text
Subject line (≤50 chars)

Optional body — wrap at 72 chars. Explain what changed and why,
not how. One blank line between subject and body.
```

## Subject Line

- ≤50 characters; no trailing period
- Imperative verb: `Add`, `Fix`, `Remove`, `Refactor`, `Update`, `Drop`, `Handle`, `Allow`, `Convert`, `Bump`
- Sentence case — capitalize the first word only; preserve proper nouns, class names, and acronyms
- No `feat:`, `fix:`, or `chore:` prefixes
- Square-bracket tags only for cross-cutting concerns: `[Hotfix]`, `[Release]`
- One subject line per commit, never a list
- Be specific: "Fix Connector startup timeout not clearing on success", not "Fix error handling"

**Test**: _"If applied, this commit will **[subject]**"_ should read naturally.

## What to Describe

Focus on the behavioral change — what users, callers, or the system can now do (or no longer do).

- If a changeset exists, use it to understand the change, but do not quote or reference it.
- Do not mention tests unless the commit is exclusively or primarily test changes.

## Body

Use the body only when the subject leaves out context a future debugger needs:

- Why this approach was chosen over alternatives
- Non-obvious side effects or limitations
- What problem this fixes that is not clear from the diff

Skip it for straightforward changes. Do not list implementation steps or enumerate changed files; the diff shows that.

## Attribution

- Include the `Co-authored-by` trailer required by the session runtime, if any.
- Do not add "Generated with" branding, harness names, or AI footers.
- Never add a trailer that identifies a person who did not contribute.

## Examples

```text
Fix Connector startup timeout not clearing on success

Add React and Vue adapters for the Capacitor plugin

Remove deprecated connector configuration fields

Bump Android Gradle wrapper to 8.12.1
```
