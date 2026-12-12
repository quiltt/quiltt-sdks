---
description: 'GitHub Actions conventions for workflows and composite actions, including runners, permissions, pinning, and coverage.'
applyTo: '.github/workflows/**/*.yml, .github/workflows/**/*.yaml, .github/actions/**/*.yml, .github/actions/**/*.yaml'
paths:
  - '.github/workflows/**/*.yml'
  - '.github/workflows/**/*.yaml'
  - '.github/actions/**/*.yml'
  - '.github/actions/**/*.yaml'
---

# GitHub Actions

## Structure

- Reuse the composite actions in `.github/actions/` (`setup-js`, `setup-flutter`, `check-version-drift`, `check-deprecations`) instead of repeating setup steps.
- Most jobs run on WarpBuild runners (`warp-ubuntu-latest-x64-4x`, `warp-macos-*`); a few use GitHub-hosted `ubuntu-latest` or `macos-15`. Keep the existing runner label unless the change is explicitly about infrastructure.
- Give every job a `timeout-minutes` that reflects its real budget.
- Keep job and workflow names stable; branch protection and release tooling may depend on them.
- See the workflow map and per-suite commands in [docs/testing.md](../../docs/testing.md).

## Permissions and Concurrency

- Default to least privilege: `permissions: contents: read`, adding only the scopes a job needs.
- Use the existing concurrency pattern: supersede in-flight PR runs, but never cancel a run on `main`:

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

- Do not run untrusted fork code with secrets. Prefer `pull_request` over `pull_request_target`; if `pull_request_target` is unavoidable, do not check out or execute the PR head.

## Pinning

- Official `actions/*` actions may use a major tag (`actions/checkout@v7`).
- Third-party and vendor actions are pinned to a full commit SHA with a version comment, as the existing workflows do.
- Never use `@master`, `@main`, or a floating tag for a third-party action.

## Caching

- On WarpBuild runners, cache with `WarpBuilds/cache`, pinned to a full commit SHA. It works only on WarpBuild runners.
- `actions/cache` is for GitHub-hosted jobs, which means the release and snapshot workflows. Do not use it in a job that runs on a WarpBuild label.
- `setup-js` selects the backend from `runner.environment`, assuming every self-hosted runner here is WarpBuild; pass `cache-provider` to override it.
- Caches owned by an action we do not control keep their own backend: `actions/setup-node`'s pnpm store, `gradle/actions/setup-gradle`, `ruby/setup-ruby`'s `bundler-cache`, and `flutter-actions/setup-flutter`'s SDK cache.

## Secrets and Coverage

- Never echo secrets or write them to artifacts. Reference `${{ secrets.* }}` only in steps that need them.
- Coverage uploads use the pinned Qlty action and `coverage/lcov.info` (JS), the Android JaCoCo report, or the iOS lcov file. Keep the `coverage-complete` job's needs list accurate.
- Do not add a new test framework or runner in CI; use the existing scripts.

## Validation

Biome excludes YAML. Validate syntax with the editor or `yamllint` if installed, and keep the workflow parseable by GitHub. Do not add a `paths` filter that silently skips a required check on PRs.
