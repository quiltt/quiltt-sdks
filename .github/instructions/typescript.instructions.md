---
description: 'TypeScript and JavaScript conventions for the SDK packages, examples, and repo scripts.'
applyTo: '**/*.ts, **/*.tsx, **/*.js, **/*.jsx, **/*.cjs, **/*.mjs'
paths:
  - '**/*.ts'
  - '**/*.tsx'
  - '**/*.js'
  - '**/*.jsx'
  - '**/*.cjs'
  - '**/*.mjs'
---

# TypeScript & JavaScript

This is a satellite manifest for repo-specific conventions. For general TypeScript or React knowledge, rely on your training and the repo rules in this file.

## Formatting and Linting

- Biome is the only formatter and linter. Run `pnpm exec biome check <paths> --fix`.
- Biome enforces 100-character lines, 2-space indentation, single quotes, semicolons as needed, ES5 trailing commas, and always-parenthesized arrow parameters. Import organization is automatic.
- Use `// biome-ignore <rule>: <explanation>` sparingly and always include a meaningful explanation.
- Root `pnpm lint` is one `biome check . --fix` process; do not add Biome to individual packages.

## TypeScript

- Every package extends [`tsconfig.base.json`](../../tsconfig.base.json): `strict`, `verbatimModuleSyntax`, `module: preserve`, `moduleResolution: bundler`, `target: esnext`, `noEmit`.
- Use `import type` for type-only imports. `verbatimModuleSyntax` makes a value import fail when only a type is used.
- Use `interface` for object shapes and `type` for unions and intersections.
- Export public types from the package entry point so consumers do not need deep imports.
- Avoid `any`. Prefer explicit types at package boundaries and let inference handle locals.
- All JS packages are ESM (`"type": "module"`). Keep the `exports` map in `package.json` in sync with source entry points and build output.

## Package Boundaries

- `packages/core` is platform-agnostic and must not import from framework packages.
- `packages/react` and `packages/vue` build on core; `packages/react-native` builds on core and react; `packages/capacitor` wraps react and vue.
- Framework adapters stay thin and explicit. Do not deep-import another package's internals; consume its public exports.
- Examples are integration references, not a place to patch SDK behavior. Fix the package and let the example consume it.

## Shared Utilities

- Before writing a helper, look for one in the package's `utils/` and in the shared packages (`@quiltt/core`, `@quiltt/core/utils`, `@quiltt/react`, `@quiltt/vue`).
- A helper needed by more than one package lives once in `@quiltt/core` and is imported through a public export or subpath. Never copy the same helper into two JS packages, and do not leave a near-copy behind when extracting one.
- A helper exported for other SDK packages rather than consumers, including everything on `@quiltt/core/utils`, is marked `@internal` in its TSDoc. See [tsdoc.instructions.md](tsdoc.instructions.md).
- Keep helpers in the concern's `src/utils/` module (for example `packages/core/src/utils/url.ts`) with tests at the mirrored `tests/utils/` path. Fixtures shared by several test files go in `tests/fixtures/`.

## Tests

- Place unit tests in `packages/<package>/tests/`, mirroring the `src/` layout.
- Use the existing Vitest projects; do not add another test runner.
- Run the smallest relevant scope: `pnpm vitest run --project <core|react|react-native|capacitor|vue> [path]`.
- Run all JS unit tests with `pnpm test:unit` (coverage enabled).
- Never weaken, skip, or delete a test to make a change pass.

## Build and Type Check

- Builds use Bunchee. Do not switch to another bundler.
- `pnpm --filter @quiltt/<package> build`
- `pnpm --filter @quiltt/<package> typecheck` runs the package script, which uses `node_modules/typescript-7`. There is no root `tsc` binary.
- Examples have their own `typecheck` scripts; root `pnpm typecheck` runs them through the pnpm task graph.

## Naming and Exports

| Entity | Convention | Example |
| --- | --- | --- |
| React components | PascalCase | `QuilttConnector.tsx` |
| Hooks | camelCase with `use` | `useQuilttSession.ts` |
| Functions and variables | camelCase | `getSDKAgent` |
| Constants | UPPER_SNAKE_CASE | `DEFAULT_STARTUP_TIMEOUT_MS` |
| Types and interfaces | PascalCase | `ConnectorSDKCallbacks` |
| Directories | match the area they hold | `components/`, `providers/` |

- Prefer named exports; default exports only where a framework requires them.
- Keep version and telemetry helpers in the established `version.ts` and `utils/` modules.

## Skills

Skills live in `.agents/skills/` and are loaded on demand. The scoped rules in this file take precedence over generic best-practice advice.

## Environment

- Use the Node version in [`.nvmrc`](../../.nvmrc) and the pnpm version in `package.json#packageManager`.
- Never switch package managers or add a second lockfile.
- Follow [comments.instructions.md](comments.instructions.md) and [tsdoc.instructions.md](tsdoc.instructions.md) for comment style.
