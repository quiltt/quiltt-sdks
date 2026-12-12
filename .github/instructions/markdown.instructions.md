---
description: 'Markdown authoring rules for all .md files. Covers headings, lists, code blocks, links, tables, whitespace, and inline formatting.'
applyTo: '**/*.md'
paths:
  - '**/*.md'
---

# Markdown Authoring

[`.markdownlint.json`](../../.markdownlint.json) is the source of truth for which rules are enforced. MD013 (line length) and MD024 (duplicate headings) are disabled in this repo.

## Headings

- Use ATX style (`##` prefix), never Setext style — MD003
- Use at most one H1 (`#`) per document — MD025
- Increment heading levels by one at a time — MD001
- Surround every heading with blank lines above and below — MD022
- No trailing punctuation in headings — MD026

## Lists

- Use `-` for unordered list markers — MD004
- Indent nested items with 2 spaces — MD007
- One space after the list marker — MD030
- Surround lists with blank lines when adjacent to other block elements — MD032

## Code

- Use fenced code blocks, never indented blocks — MD046
- Always specify a language after the opening fence — MD040
- Use backtick fences, not tildes — MD048
- Surround fenced blocks with blank lines above and below — MD031

## Links and Images

- Never use bare URLs; use `[descriptive text](url)` — MD034. Agent-facing files (`AGENTS.md`, `SKILL.md`, instruction files) are exempt.
- Never create empty links — MD042
- Every image needs descriptive alt text — MD045
- Use inline links; reference-style links only when the same URL appears 3+ times

## Tables

- Include leading and trailing pipes on every row — MD055
- Every row must have the same number of cells — MD056
- Surround tables with blank lines — MD058

## Whitespace and Formatting

- No trailing spaces — MD009
- No hard tabs — MD010
- No more than one consecutive blank line — MD012
- End files with a single newline — MD047

## Inline Formatting

- Do not use bold or italic as a substitute for a heading — MD036
- No spaces inside emphasis markers — MD037
- No spaces inside inline code spans — MD038
- Use `_text_` for italic and `**text**` for bold — MD049/MD050

## HTML

- Avoid raw inline HTML; use Markdown equivalents — MD033
