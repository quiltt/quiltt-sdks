---
description: 'Changeset fragment conventions for .changeset files in this fixed-version monorepo.'
applyTo: '.changeset/**'
paths:
  - '.changeset/**'
---

# Changesets

The full workflow lives in [`.agents/skills/changeset-fragment/SKILL.md`](../../.agents/skills/changeset-fragment/SKILL.md). Read it before writing or editing a fragment; the conventions are not guessable from a template.

## Non-negotiables

- All 8 fixed-group packages always share a version: `@quiltt/core`, `@quiltt/react`, `@quiltt/react-native`, `@quiltt/vue`, `@quiltt/capacitor`, `@quiltt/android`, `@quiltt/flutter`, `@quiltt/ios`.
- A fragment declares one bump type and uses it on every package it lists. Never mix `patch`, `minor`, and `major` in one fragment.
- Deprecating a public API is `minor`; removing it is `major`, in the PR that deletes the code. A `major` fragment fails `scripts/check-deprecations.ts` while any `@deprecated` code remains anywhere under `packages/`.
- List only the packages whose behavior changed. The fixed group still versions and releases all 8; the list decides whose `CHANGELOG.md` records the change.
- Keep package order consistent with `.changeset/config.json`.
- The example packages (`@quiltt/examples-*`) are ignored and stay on their own version.
- Never hand-edit a package `CHANGELOG.md`; Changesets generates it from the fragments.

## When a Fragment Is Required

- A change that affects a published package's behavior or public API needs a fragment.
- A docs-only, test-only, or CI-only change does not affect published behavior and does not need one.
- A package added under `packages/` must be added to the `fixed` group in `.changeset/config.json` in the same PR. `pnpm check:version-drift` enforces this; `check-version-drift.yml` runs it in CI.

## Workflow

```bash
pnpm changeset            # interactive prompt; prefer this
pnpm check:version-drift
pnpm check:deprecations   # when the fragment declares major
```

Commit the generated `.changeset/*.md` file with the code changes. The PR body is not a changelog; the fragment is the only copy.
