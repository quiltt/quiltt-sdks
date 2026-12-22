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
- Reserve doc comments for public interfaces with a non-obvious contract; TypeScript public functions and classes require TSDoc.
- Operational scripts keep their rationale and selection criteria.
- Internal docs follow the same rules: describe current behavior and link to the source of truth instead of copying it.

## Doc Comment Format

Use the language's own doc comment form and tags; never reuse another language's syntax in a file. Follow the linked rule for tag syntax and type annotations.

| Language | Format | Rules |
| --- | --- | --- |
| TypeScript / JavaScript | TSDoc in `/** ... */` | [tsdoc.instructions.md](tsdoc.instructions.md) |
| Kotlin | KDoc in `/** ... */` | [kotlin.instructions.md](kotlin.instructions.md) |
| Swift | Xcode markup in `/** ... */` or `///` | [swift.instructions.md](swift.instructions.md) |
| Dart | `///` doc comments | [dart.instructions.md](dart.instructions.md) |

- Plain comments carry only the why and use the file's native `//` form (or `#` in shell/YAML).
- `/** ... */` is for doc comments, not section banners or commented-out code.
- Match the doc style already in the file, including how tags are capitalized and ordered.
