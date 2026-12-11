---
description: 'Release runbook for agents: changesets, automated publish workflows, snapshots, and release guardrails.'
applyTo: 'RELEASING.md, .github/workflows/release-*.yml, .github/workflows/snapshot.yml, packages/*/CHANGELOG.md'
paths:
  - 'RELEASING.md'
  - '.github/workflows/release-*.yml'
  - '.github/workflows/snapshot.yml'
  - 'packages/*/CHANGELOG.md'
---

# Releases

[RELEASING.md](../../RELEASING.md) is the source of truth. This file is the agent-facing summary of what not to break.

## Release Model

- All 8 fixed-group packages share one version and release together: `@quiltt/core`, `@quiltt/react`, `@quiltt/react-native`, `@quiltt/vue`, `@quiltt/capacitor`, `@quiltt/android`, `@quiltt/flutter`, `@quiltt/ios`.
- The 5 JS packages publish to npm. Native artifacts publish to Maven Central, pub.dev, and GitHub Releases through the mobile release workflows.
- The chain is automated:
  1. A merged changeset makes `release-js.yml` open or update a **Version Packages** PR on `main`.
  2. Merging that PR publishes npm packages and pushes the Changesets tags.
  3. The `@quiltt/core@*` tag triggers `release-mobile.yml`, which updates native version files and pushes the platform tags.
  4. The `flutter/v*` tag triggers `release-flutter.yml`, which publishes to pub.dev.
- Do not merge a Version Packages PR unless the user explicitly asks.

## Agent Guardrails

Never run a release step unless the user explicitly asks. That includes:

- `pnpm version` / `pnpm run version` (`changeset version`)
- `pnpm publish` / `pnpm run publish`
- `gh workflow run`, `gh release`, tag creation, tag deletion, or tag re-emission
- Any direct `npm publish`, `flutter pub publish`, Gradle publishing, or Xcode archive command

Manual releases are emergency-only and maintainer-run; they bypass changelog and GitHub release generation. Point the user at RELEASING.md instead of doing one.

## Changesets

- Never hand-edit a package `CHANGELOG.md`. Changesets generates it from the fragments.
- Follow [changesets.instructions.md](changesets.instructions.md) and [`.agents/skills/changeset-fragment/SKILL.md`](../../.agents/skills/changeset-fragment/SKILL.md) when writing a fragment.
- Never bump a native version file by hand; `release-mobile.yml` does it from the Changesets tag.

## Snapshots

- `snapshot.yml` is manual (`workflow_dispatch`) and publishes the 5 public JS packages under a dist-tag such as `next` or `pr-123`. It requires a changeset.
- Run it only when the user asks for a snapshot. It publishes real versions to npm and never becomes `latest`.

## Pre-Release Checks

Run these before proposing a release, and report the result:

```bash
pnpm check:version-drift
pnpm check:tool-versions
pnpm check:deprecations
pnpm check:published
pnpm build:packages
pnpm bundlesize
```

- `check:published` distinguishes "already on npm" from an indeterminate registry state; do not treat a failure as success.
- Release secrets live in GitHub Actions (`NPM_TOKEN`, `RELEASE_GITHUB_TOKEN`, signing keys). Never ask for or handle them locally.

## Verification

- To inspect a release, read the workflow run and its logs (`gh run view`), and report the result. Do not re-run or re-trigger a destructive step.
- If a release looks incomplete, compare the published version, the git tags, and the release notes before proposing any action.
