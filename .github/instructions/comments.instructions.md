---
description: 'Comment and internal documentation conventions for all files'
applyTo: '**/*'
paths:
  - '**/*'
---

# Comments & Internal Docs

Default to none. Write only when the file cannot carry the meaning itself.

- Say only what the reader cannot get from the surrounding code or prose: a non-obvious constraint, a surprising choice, an external contract, or a why.
- One or two lines. If it needs a paragraph, restructure the code or the doc instead.
- Never restate what is already there — names, signatures, types, steps, or the preceding sentence.
- Never leak conversation, prompt, or iteration history ("as requested", "per review", "fixed in") into comments or maintainer-facing prose.
- Present tense, current state. No history — past fixes and renames belong in tests, changelogs, or issues.
- Reserve doc comments (JSDoc, KDoc, Dart doc comments, Swift doc comments) for public interfaces with a non-obvious contract. TypeScript public functions and classes require TSDoc; see [tsdoc.instructions.md](tsdoc.instructions.md).
- Operational scripts keep their rationale and selection criteria.
- Internal docs follow the same rules: describe current behavior and link to the source of truth instead of copying it.
