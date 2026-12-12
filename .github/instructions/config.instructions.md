---
description: 'Workspace manifest and tooling configuration conventions for package.json, pnpm workspace, Biome, and TypeScript configs.'
applyTo: '**/package.json, pnpm-workspace.yaml, biome.json, **/tsconfig*.json'
paths:
  - '**/package.json'
  - 'pnpm-workspace.yaml'
  - 'biome.json'
  - '**/tsconfig*.json'
---

# Workspace Configuration

This file covers the manifests and tool configs that define how packages build, type-check, and run. Language conventions live in [typescript.instructions.md](typescript.instructions.md); workflow YAML lives in [github-actions.instructions.md](github-actions.instructions.md).

## package.json

- Every package under `packages/` is ESM (`"type": "module"`) and publishes through Bunchee.
- Keep the `exports` map in sync with source entry points and build output. A new subpath needs an entry here, a source entry, and the generated `dist` file.
- Native packages (`android`, `ios`, `flutter`) set `"private": true`; `capacitor` publishes to npm.
- Keep `workspace:*` for internal dependencies. Do not pin a sibling package to a version.
- Do not add a second package manager or lockfile. `packageManager` at the root is authoritative.
- Scripts stay small and delegate to the tool: `build`, `typecheck`, `lint`, `clean`. Do not duplicate root logic in every package.
- New dependencies: check the standard library and existing dependencies first. Add them to the package that uses them, then run `pnpm check:packages` and `pnpm install`.

## TypeScript Config

- Package configs extend [`tsconfig.base.json`](../../tsconfig.base.json). Do not weaken `strict`, `verbatimModuleSyntax`, `moduleResolution: bundler`, or `noEmit`.
- Build configs use `tsconfig.build.json` for Bunchee; keep the package `typecheck` script pointed at `tsconfig.json`.
- Type checks use `node_modules/typescript-7` through the package script. There is no root `tsc` binary.

## Biome

- One config at the root ([`biome.json`](../../biome.json)) and one binary. Do not add Biome to individual packages.
- The formatter settings (100-column lines, 2-space indentation, single quotes, semicolons as needed, ES5 trailing commas) are repo-wide. Change them in the root config, not per file.
- Keep the `files.includes` exclusions intact: Markdown, YAML, `.agents`, `.claude`, native projects, `dist`, `coverage`, and generated directories are excluded on purpose.
- `pnpm lint` is one `biome check . --fix` process from the root.

## Task Graph

- `pnpm-workspace.yaml` defines the task graph under `tasks` and the named task sets under `pipelines`. There is no separate orchestrator.
- A new task needs a matching package script and the correct `dependsOn` and `outputs`. Only tasks with `outputs` are cached; `outputs: []` marks a no-file task cacheable, and omitting `outputs` keeps it uncacheable.
- `build` depends on upstream builds and lists every environment variable a build reads. pnpm matches exact names: wildcards such as `NEXT_PUBLIC_*` are silently ignored, so add each variable.
- `pnpm pipeline <name>` is the cached path. It runs a frozen install first and selects only projects affected since `origin/main`, so local scripts pass `--full`.
- The workspace root is excluded from pipeline selection; keep root task scripts from invoking the same task recursively.
- Do not add a task that hides a failure or runs native toolchains that CI does not install.

## pnpm Workspace

- `packages` includes `packages/*` and `examples/*`. Adding a workspace root requires updating this file.
- `tasks`, `pipelines`, `overrides`, and `patchedDependencies` live here; `overrides` and `patchedDependencies` are security or compatibility pins with a reason. Do not remove or loosen one without understanding the linked advisory or upstream issue.
- A dependency declared by more than one project goes in `catalog.entries` and is referenced as `catalog:`. Use a named catalog for a deliberate variant, such as Expo's React pair. `pnpm publish` rewrites the reference to the real range, so consumers never see it.
- `pnpm check:dedupe` reports transitive versions that could collapse. It is advisory: lockfile dedupe is its own change, validated with a full build and unit run.
- `permissions` grants build-script approval per dependency. Add an entry only for a package that needs it.
- Never hand-edit `pnpm-lock.yaml`; change the manifest and run `pnpm install`.

## CHANGELOGs and Versions

- Never hand-edit a package `CHANGELOG.md`; Changesets generates it. See [changesets.instructions.md](changesets.instructions.md).
- All 8 fixed-group packages share one version. `pnpm check:version-drift` enforces the group.
