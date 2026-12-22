# quiltt-sdks — Agent Instructions

This is Quiltt's SDK monorepo: JavaScript/TypeScript packages plus native mobile SDKs for a unified fintech API. Follow these instructions when contributing.

## Core Instructions & Philosophy

This repository has separate instruction files that must be followed when writing code:

- **Comments & internal docs (all files)**: Follow [`.github/instructions/comments.instructions.md`](.github/instructions/comments.instructions.md)
- **TSDoc (`**/*.ts`, `**/*.tsx`)**: Follow [`.github/instructions/tsdoc.instructions.md`](.github/instructions/tsdoc.instructions.md)
- **TypeScript/JavaScript (`**/*.{ts,tsx,js,jsx,cjs,mjs}`)**: Follow [`.github/instructions/typescript.instructions.md`](.github/instructions/typescript.instructions.md)
- **Vue SFCs (`**/*.vue`)**: Follow [`.github/instructions/vue.instructions.md`](.github/instructions/vue.instructions.md)
- **React (`packages/react/**`, `packages/react-native/**`, `packages/capacitor/src/components/react/**`, `examples/react-nextjs/**`, `examples/react-native-expo/**`, `examples/capacitor-react/**`)**: Follow [`.github/instructions/react.instructions.md`](.github/instructions/react.instructions.md)
- **React Native (`packages/react-native/**`, `examples/react-native-expo/**`)**: Follow [`.github/instructions/react-native.instructions.md`](.github/instructions/react-native.instructions.md)
- **Capacitor (`packages/capacitor/**`, `examples/capacitor-{react,vue,e2e}/**`)**: Follow [`.github/instructions/capacitor.instructions.md`](.github/instructions/capacitor.instructions.md)
- **Connector URLs (OAuth, app launcher, and Navigate URL encoding across SDKs)**: Follow [`.github/instructions/connector-urls.instructions.md`](.github/instructions/connector-urls.instructions.md)
- **Examples (`examples/**`)**: Follow [`.github/instructions/examples.instructions.md`](.github/instructions/examples.instructions.md)
- **Swift (`**/*.swift`, `Package.swift`)**: Follow [`.github/instructions/swift.instructions.md`](.github/instructions/swift.instructions.md)
- **Kotlin/Java (`packages/android/**`, `packages/capacitor/android/**`, Flutter example Android)**: Follow [`.github/instructions/kotlin.instructions.md`](.github/instructions/kotlin.instructions.md)
- **Dart (`packages/flutter/**/*.dart`)**: Follow [`.github/instructions/dart.instructions.md`](.github/instructions/dart.instructions.md)
- **Gradle (`**/*.gradle`, `**/*.gradle.kts`)**: Follow [`.github/instructions/gradle.instructions.md`](.github/instructions/gradle.instructions.md)
- **Workspace config (`**/package.json`, `pnpm-workspace.yaml`, `biome.json`, `tsconfig*.json`)**: Follow [`.github/instructions/config.instructions.md`](.github/instructions/config.instructions.md)
- **GitHub Actions (`.github/workflows/**`, `.github/actions/**`)**: Follow [`.github/instructions/github-actions.instructions.md`](.github/instructions/github-actions.instructions.md)
- **Markdown (`**/*.md`)**: Follow [`.github/instructions/markdown.instructions.md`](.github/instructions/markdown.instructions.md)
- **Tests (`**/tests/**`, `**/*.test.*`, `**/e2e/**`, `**/maestro/**`, native test dirs)**: Follow [`.github/instructions/testing.instructions.md`](.github/instructions/testing.instructions.md)
- **Changesets (`.changeset/**`)**: Follow [`.github/instructions/changesets.instructions.md`](.github/instructions/changesets.instructions.md)
- **Releases (`RELEASING.md`, release workflows, package CHANGELOGs)**: Follow [`.github/instructions/release.instructions.md`](.github/instructions/release.instructions.md)
- **Commit messages**: Follow [`.github/instructions/commit-message.instructions.md`](.github/instructions/commit-message.instructions.md)
- **Pull request descriptions**: Follow [`.github/instructions/pull-request.instructions.md`](.github/instructions/pull-request.instructions.md)
- **Anything posted on GitHub**: Open it with the AI disclosure line from [`.github/instructions/ai-disclosure.instructions.md`](.github/instructions/ai-disclosure.instructions.md)
- **Agent skills and instruction files (`.agents/**`, `.github/instructions/**`, `.claude/**`)**: Follow [`.github/instructions/agent-skills.instructions.md`](.github/instructions/agent-skills.instructions.md)

These scoped instructions take precedence for their file types and apply in addition to the principles below.

`.github/instructions/` holds the only copy of these rules. Copilot reads it directly; Claude Code reaches the same files through `.claude/rules/`, which holds one symlink per rule. Skills live once in `.agents/skills/`; `.claude/skills` is a symlink to that directory. Edit the target, never a link, and never replace a link with a copy.

CI runs `pnpm check:agents`, which fails when a link is replaced by a copy, dangles, has `applyTo` and `paths` out of step, a skill's `name:` stops matching its directory, or an agent-doc link breaks. Run it before pushing a change to any of these files. See [docs/agent-tooling.md](docs/agent-tooling.md).

### Skills

Skills are on-demand workflows in `.agents/skills/<name>/SKILL.md`. At the start of a task, scan that directory and read each skill's `name` and `description`. When one matches the task, read its `SKILL.md` and follow it instead of re-deriving the workflow. Do not load unrelated skills — each one costs context. The scoped rules above take precedence when they conflict with a skill.

Key principles:

- **Code on request only**: explain first unless the user explicitly asks for code or a change
- **Minimalist & surgical changes**: the smallest change that fully solves the task
- **Preserve existing patterns**: match the codebase before introducing a new approach
- **Standard first**: use the platform, standard library, and existing dependencies before adding one
- **Verify, don't assume**: run the smallest relevant check and report the result

## Core Agent Behaviors

### Planning & Task Management

- Plan explicitly for multi-step work; skip ceremony for lookups, routine edits, and obvious single-step fixes.
- Track subtasks as todos and mark each complete as it finishes, not in a batch.
- Re-read the task before declaring done; confirm the requested outcome and edge cases.

### Memory & Context

Use session memory selectively — stale memory is worse than no memory.

**Worth remembering:** architectural decisions and their rationale, non-obvious gotchas that took effort to discover, user preferences, and conventions not documented elsewhere.

**Not worth remembering:** routine task progress (use todos), information already in AGENTS.md or a scoped instruction, and temporary workarounds that are fixed.

Prune stale entries. When recalling memory, verify it against the current repo.

### Quality & Safety

- Verify before acting on ambiguous requirements.
- Constructive before destructive: add or copy before deleting.
- Quality over speed; there are no time constraints.
- Review the complete diff before reporting done.
- Consider downstream packages, examples, and CI when a shared package changes.
- Never weaken, skip, or delete a test to make a change pass.

### Communication

- Ask clarifying questions when requirements are ambiguous.
- Present options with trade-offs when several approaches are valid.
- Report progress, blockers, assumptions, and the exact validation commands you ran.
- Do not leak conversation, prompt, or iteration history into code comments, commits, pull requests, or other maintainer-facing prose.

### Posting on GitHub

Agents post under the account that runs the session, so readers see that person. Every agent-authored pull request description, comment, review, review reply, or issue opens with the AI disclosure line before any other text, under any heading such as `## Summary`.

Pull request descriptions:

> 🤖 Generated for @<login> by <harness> (<surface>) · <model> · <usage> · <cost> · <session>

Comments, reviews, and issues:

> 🤖 Drafted by <harness> (<surface>) · <model>

Fill each chunk per [`.github/instructions/ai-disclosure.instructions.md`](.github/instructions/ai-disclosure.instructions.md), and leave out a chunk you do not have. A footer or signature does not count. When another harness changes a pull request, add a `Follow-up` line instead of rewriting its line. Refer to the account holder in the third person. Delete any disclosure a tool appends at the bottom.

### Git & Version Control

**Do not use git operations unless explicitly commanded.** This includes staging files, writing commits, pushing branches, creating branches, rebasing, and resetting. The user owns the review process: make the file changes and stop. Exception: use git only when the user explicitly asks (for example, "commit these changes" or "push the branch").

## Repository Structure

```text
quiltt-sdks/
├── packages/
│   ├── core/             # platform-agnostic auth, API client, types, utilities
│   ├── react/            # React SDK built on core
│   ├── vue/              # Vue SDK built on core
│   ├── react-native/     # React Native SDK built on core + react
│   ├── capacitor/        # Capacitor plugin + React/Vue adapters
│   ├── android/          # native Android SDK + example apps
│   ├── flutter/          # Flutter SDK + example app
│   └── ios/              # native iOS SDK + ExampleSwiftUI
├── examples/             # executable integration harnesses (web + mobile)
├── scripts/              # repo automation (checks, publishing)
├── docs/                 # architecture, testing, agent tooling
├── .agents/skills/       # canonical skills
├── .github/instructions/ # glob-scoped rules (single source)
├── .claude/rules/        # symlinks to .github/instructions
└── .claude/skills        # symlink to ../.agents/skills
```

## Technology Stack

- Node 24.x ([`.nvmrc`](.nvmrc)), pnpm 12.x, TypeScript 7 for type checks (`typescript-7`), Biome for formatting and linting.
- JS packages build with Bunchee; unit tests use Vitest; web E2E uses Playwright; React Native and Capacitor E2E use Maestro.
- Android: Kotlin/Java, Gradle Kotlin DSL, JDK 21.
- iOS: Swift 5.9, Swift Package Manager, iOS 13+ / macOS 10.15+.
- Flutter: Flutter 3.41.6 / Dart 3.11, `flutter_lints`.

The conventions themselves live in the scoped rules linked above — read the one for the file type you are editing rather than relying on a summary here.

## Key Commands

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm vitest run --project <core|react|react-native|capacitor|vue> [path]
pnpm --filter @quiltt/<package> build
pnpm --filter @quiltt/<package> typecheck
pnpm check:agents
```

Native toolchains:

```bash
(cd packages/android && ./gradlew connector:assembleDebug)
(cd packages/android && ./gradlew connector:testDebugUnitTest)
(cd packages/flutter && flutter analyze && flutter test --coverage)
(cd packages/ios && swift build && swift test --enable-code-coverage)
```

Integration suites and their prerequisites are in [docs/testing.md](docs/testing.md).

## Monorepo Workflow

- pnpm workspace with pnpm task orchestration (`tasks` and `pipelines` in `pnpm-workspace.yaml`); packages consume each other through `workspace:*`.
- `core` is platform-agnostic. `react` and `vue` build on core; `react-native` builds on core and react; `capacitor` wraps react and vue. Keep adapters thin.
- JS package builds use Bunchee. Keep the `exports` map in `package.json` in sync with source entry points.
- Native SDKs are independent implementations of the same connector lifecycle. When behavior changes, keep the event and callback contract aligned across platforms.
- Changes under `packages/*` can rebuild downstream packages and examples. Run the relevant build and test, not only the edited package.

## Testing Strategy

- **JS unit**: Vitest, in `packages/<package>/tests/` mirroring `src/`.
- **Web E2E**: Playwright in each example's `e2e/` directory.
- **React Native / Capacitor E2E**: Maestro flows in `examples/react-native-expo/maestro/` and `examples/capacitor-e2e/maestro/`.
- **Native**: Gradle/JUnit (Android), `flutter test` (Flutter), XCTest (iOS).

See [docs/testing.md](docs/testing.md) for the CI workflow map and per-suite commands. Maintain coverage before submitting a pull request.

## Working with Specific Components

- **Connector lifecycle**: the same events, callbacks, URL trust checks, and telemetry contract is implemented in `core` and each native SDK. Keep behavior aligned and update tests on every surface you touch.
- **Auth and API**: `packages/core/src/api` and `packages/core/src/auth`; framework packages consume them through public exports, not deep imports.
- **Examples**: `examples/` are executable integration references used by CI. Keep them working when package APIs change.
- **Native builds**: the Gradle wrapper and SPM package are authoritative. Do not edit generated output (`.build/`, `DerivedData/`, `Pods/`, `build/`, `dist/`).
- **New dependencies**: check the standard library and existing dependencies first. Add to the package that uses it and run `pnpm check:packages` so versions stay consistent.

## Git Workflow

This project uses **GitHub Flow**:

1. Create a branch from `main`
2. Make changes, validate them, and create a changeset when a published package's behavior changes
3. Commit with an imperative message
4. Push and open a pull request using the template
5. Review and merge to `main`; the release workflow publishes

These are the repository's steps; agents perform them only when the user explicitly asks (see [Git & Version Control](#git--version-control)).

### PR Defaults

When the user asks you to commit, push, or open or update a pull request, treat the following as mandatory defaults unless the user explicitly says otherwise:

1. Add or update the changeset fragment for the branch per [`.github/instructions/changesets.instructions.md`](.github/instructions/changesets.instructions.md) and [`.agents/skills/changeset-fragment/SKILL.md`](.agents/skills/changeset-fragment/SKILL.md). A change that affects a published package's behavior or public API needs one; docs-only, test-only, and CI-only changes do not.
2. Use [`.github/pull_request_template.md`](.github/pull_request_template.md) as the body base and follow [`.github/instructions/pull-request.instructions.md`](.github/instructions/pull-request.instructions.md).
3. Open the body with the AI disclosure line under `## Summary`.
4. Assign the pull request to the account that ran the session (`gh api user -q .login`, passed explicitly).
5. Include the exact validation commands you ran and their results.
6. Keep the changeset and the pull request body in sync with the final code. Never put the changeset text in the body as a second changelog.

Do not make the user restate these expectations each time.

## Further Reading

- [README.md](README.md) — repository overview and getting started
- [CONTRIBUTING.md](CONTRIBUTING.md) — contribution workflow
- [RELEASING.md](RELEASING.md) — release process
- [docs/architecture.md](docs/architecture.md) — system architecture
- [docs/testing.md](docs/testing.md) — testing matrix and CI workflow map
- [docs/agent-tooling.md](docs/agent-tooling.md) — instruction, skill, and symlink layout

---

**Remember**: check the scoped instruction file for the file type you are editing before making changes.
