# Releasing

This document describes the release process for the quiltt-sdks monorepo. Our release workflow is fully automated using [Changesets](https://github.com/changesets/changesets) and GitHub Actions.

For general contributing guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md). For project overview, see the [main README](README.md).

## Overview

All packages in this repository are versioned and released together at the same version number. The release process is:

1. **Contributors** create changesets to describe their changes
2. **Changesets Bot** creates/updates a "Version Packages" PR automatically
3. **Maintainers** review and merge the PR
4. **GitHub Actions** automatically publishes all packages to their respective registries

## Published Packages

### npm (JavaScript / TypeScript)

The following packages are published to npm on every release:

- `@quiltt/core`
- `@quiltt/react`
- `@quiltt/react-native`
- `@quiltt/vue`
- `@quiltt/capacitor`

### Native Mobile

The following packages are published to their respective registries automatically when the JS packages release:

| Package | Registry | Workflow |
| --- | --- | --- |
| Android (`io.quiltt:connector`) | Maven Central | `release-mobile.yml` |
| Flutter (`quiltt_connector`) | pub.dev | `release-flutter.yml` |
| iOS (`QuilttConnector`) | GitHub Releases + SPM (`vX.Y.Z`) tag | `release-mobile.yml` |

Mobile packages have `private: true` in their `package.json` so Changesets tracks their versions but does not publish them to npm. Publishing is handled by `.github/workflows/release-mobile.yml`, which triggers on the `@quiltt/core@*` git tags created by Changesets.

The example projects (`@quiltt/examples-*`) are excluded from publishing entirely.

## For Contributors: Creating a Changeset

### When to Create a Changeset

Create a changeset whenever you make changes that should be included in the next release:

- Bug fixes
- New features
- Breaking changes
- Documentation updates affecting the package API
- Dependency updates that affect consumers

A single changeset bumps all packages together due to the fixed versioning group. List **every package whose behaviour changed**: the fixed group applies the version bump to all 8 either way, but only the listed packages get the summary in their `CHANGELOG.md`. Listing a package that did not change attributes the work to the wrong package, so a release normally leaves some packages with a bare version heading and no note — often the native SDKs — and `@quiltt/capacitor` with only its `Updated dependencies` entry.

Every package is bumped at the same time and released on one shared version, so they always match across all platforms. That means a changeset uses **one bump type** on every package it lists — never `minor` for one and `patch` for another, which would describe a smaller release for a package that ships the group's version. The most significant change in the PR sets the version for all of them.

### How to Create a Changeset

1. Make your code changes in a feature branch

2. Run the changeset command:

   ```bash
   pnpm changeset
   ```

3. Follow the interactive prompts:
   - **Select packages**: Choose every package whose behaviour changed (the fixed group gives all 8 the same version regardless)
   - **Select bump type**: Choose the appropriate semantic version bump, and pick the same one for every package in the changeset:
     - **patch**: Bug fixes and minor updates (1.0.0 → 1.0.1)
     - **minor**: New features, backwards-compatible (1.0.0 → 1.1.0)
     - **major**: Breaking changes (1.0.0 → 2.0.0)
   - **Write summary**: Describe your changes in a user-friendly way

4. Commit the generated changeset file (`.changeset/*.md`) with your changes:

   ```bash
   git add .changeset
   git commit -m "Add changeset for feature X"
   ```

5. Push your branch and create a pull request

### Changeset Best Practices

- **Be descriptive**: Write clear, user-facing descriptions of changes
- **One changeset per logical change**: Create separate changesets for unrelated changes
- **Use proper semantic versioning**: Choose the correct bump type
- **Reference issues/PRs**: Include issue numbers when applicable

### Example Changeset

```markdown
---
"@quiltt/react": minor
---

Add new useAccountBalance hook for real-time balance updates.
```

## Snapshot Releases (Pre-release Testing)

Snapshot releases let you publish a test build from any branch without affecting the official release history. Use them when you want someone to test a change before merging.

### How to Publish a Snapshot

1. Ensure your branch has a changeset (`pnpm changeset` if not)
2. Go to **Actions → Snapshot Release → Run workflow**
3. Select your branch from the dropdown
4. Optionally set a dist-tag (default: `next`; use something like `pr-123` to namespace it)
5. Click **Run workflow**

The workflow versions all packages to `0.0.0-<tag>-<timestamp>`, builds, and publishes the 5 public JS packages to npm under the specified dist-tag. The step summary shows the exact install commands.

### Installing a Snapshot

```bash
# Install by exact version
pnpm add @quiltt/core@0.0.0-next-20260303T141200Z

# Or by dist-tag (always resolves to the latest snapshot under that tag)
pnpm add @quiltt/core@next
```

### Notes

- Snapshot versions never become `latest` on npm — they are always published under a named dist-tag
- The mobile packages (`android`, `flutter`, `ios`) are versioned internally but not published to npm
- Snapshots do not create git tags or GitHub releases
- Old snapshot versions accumulate on npm; this is expected and harmless

---

## For Maintainers: The Release Process

### Automated Workflow

Our release process is fully automated through two GitHub Actions workflows:

#### JS/TS Release (`release-js.yml`)

Runs on push to `main`. When changesets are present:

1. **Version PR**: Changesets aggregates pending changesets, bumps all package versions, updates `CHANGELOG.md` files, and opens a "Version Packages" PR
2. **Review and merge**: Maintainers review the PR and merge when ready
3. **Publish**: Upon merge, GitHub Actions builds and publishes all JS/TS packages to npm, creates git tags (`@quiltt/core@x.y.z`, etc.), and creates GitHub releases

   Publishing is idempotent: [`scripts/publish-packages.ts`](./scripts/publish-packages.ts) is the whole `publish` script. It asks [`scripts/check-published-versions.ts`](./scripts/check-published-versions.ts) whether the version is still missing from npm, builds the packages and publishes them only when it is, and then always runs `changeset tag` and forwards its `New tag:` lines to `changesets/action`, which pushes the git tags (`@quiltt/core@x.y.z`, etc.), creates the GitHub releases, and triggers `release-mobile.yml`. Tagging happens even when nothing was published, so a release whose tags never reached the remote is repaired by re-running instead of silently skipping the mobile and Flutter releases. The tag-only path is still taken per package, though: when a publish fails midway, the packages ordered before it are already on npm while it is not, so each package is confirmed individually and any that are missing are published before tagging — a version that never reached npm is never tagged. `release-js.yml` then finishes with a `Verify the release tag was pushed` step that fails the run if `@quiltt/core@x.y.z` is still absent from the remote, so a silent skip is loud instead of being discovered a version later. That step is skipped when the run only opened or updated a version PR, where the bumped version is not published or tagged yet.

   Packages are published with [npm provenance](https://docs.npmjs.com/generating-provenance-statements) (`id-token: write`). `NPM_TOKEN` is still the credential; once trusted publishing is configured for the repository on npmjs.com, the token steps in `release-js.yml` can be removed.

Note: `release-js.yml` does not update mobile package version source files. Mobile version file updates are owned by `release-mobile.yml`.

#### Mobile Release (`release-mobile.yml`)

Triggered automatically by the `@quiltt/core@*` tag pushed by the JS release:

1. **Extract version** from the Changesets tag
2. **Update version files, commit to `main`, and push platform tags:**
   - Updates the following files with the new version:
     - `packages/android/connector/build.gradle.kts`
     - `packages/android/connector/src/main/java/app/quiltt/connector/QuilttSdkVersion.kt`
     - `packages/flutter/pubspec.yaml`
     - `packages/flutter/lib/quiltt_sdk_version.dart`
     - `packages/ios/Sources/QuilttConnector/QuilttSdkVersion.swift`
   - Commits these changes directly to `main`
   - Pushes tags: `v*` (SemVer for SPM), plus platform tags `android/v*`, `flutter/v*`, `ios/v*` — the `flutter/v*` tag triggers `release-flutter.yml`
   - Tag creation is idempotent and validated:
     - Existing tags on origin are allowed only if they already point at the expected release commit
     - If an existing remote tag points at a different commit, the workflow fails fast
     - Missing tags are pushed together with an atomic tag push
3. **Publish in parallel** (each job checks out `main` after the version commit):
   - Android: builds, tests, publishes to Maven Central, creates `android/v*` GitHub release
   - Flutter: triggered separately by the `flutter/v*` tag via `release-flutter.yml` — analyzes, validates, publishes to pub.dev, creates `flutter/v*` GitHub release
   - iOS: builds and tests the root `Package.swift`, then creates `ios/v*` GitHub release (iOS is distributed via SPM using the SemVer `v*` tag)

Flutter publish auth: automated publishing uses GitHub Actions OIDC (`id-token: write`) and `dart-lang/setup-dart`. The Flutter job in `release-flutter.yml` deliberately declares no `environment:` — pub.dev only checks that claim when its automated publishing config sets "Require GitHub Actions environment", which is currently unchecked. If that requirement is enabled on pub.dev, add `environment: <name>` to the `publish-flutter` job using the same name configured there.

#### Swift Package Index (Optional)

To list the iOS SDK on [Swift Package Index](https://swiftpackageindex.com):

1. Sign in to Swift Package Index with GitHub
2. Click **Add a package**
3. Enter repository URL: `https://github.com/quiltt/quiltt-sdks`
4. Submit for indexing

Swift Package Index discovers updates automatically from new SemVer tags. No bot installation is required.

Requirements for successful indexing:

- Root `Package.swift` exists and builds
- SemVer tags (`vX.Y.Z`) are pushed for releases
- Repository is publicly accessible

### Configuration Details

#### Fixed Versions

All packages are configured with fixed versioning (they always release together with the same version):

```json
["@quiltt/core", "@quiltt/react", "@quiltt/react-native", "@quiltt/vue", "@quiltt/capacitor", "@quiltt/android", "@quiltt/flutter", "@quiltt/ios"]
```

#### Internal Dependencies

When a package updates its internal dependencies, it receives a `patch` bump automatically via the `updateInternalDependencies` setting.

### Manual Release (Emergency Only)

In rare cases where manual intervention is needed for JS/TS packages:

```bash
# 1. Ensure you're on main and up-to-date
git checkout main
git pull origin main

# 2. Version packages (if not already done)
pnpm run version

# 3. Build packages
pnpm run build

# 4. Publish to npm
pnpm run publish
```

**Note**: Manual releases should be avoided as they bypass the automated changelog and GitHub release creation. Mobile releases are triggered by `push` on `@quiltt/core@*` tags (there is no `workflow_dispatch` entry point).

If a mobile release must be retriggered for an existing version tag:

```bash
git fetch origin --tags
TAG='@quiltt/core@<version>'
SHA="$(git rev-list -n 1 "$TAG")"

# Re-emit the push-tag event
git push origin ":refs/tags/$TAG"
git tag -f "$TAG" "$SHA"
git push origin "refs/tags/$TAG"
```

## Troubleshooting

### Changeset PR Not Created

If the Changesets bot doesn't create a PR:

- Ensure changesets exist in `.changeset/` directory
- Check that the GitHub Action has permissions to create PRs
- Verify the workflow ran successfully in the Actions tab

### Failed npm Publish

If publishing fails:

- Check that `NPM_TOKEN` secret is valid and not expired
- Verify package names are available on npm
- Ensure all packages build successfully locally
- Check npm registry status at [status.npmjs.org](https://status.npmjs.org/)

### Failed Mobile Publish

If a mobile publish fails after the JS release:

- Re-trigger the workflow by re-pushing the corresponding `@quiltt/core@*` tag (see command snippet above)
- Check the specific job logs (Android, Flutter, or iOS) for the root cause

### Version Conflicts

If there are version conflicts:

- Ensure `main` branch is up-to-date before merging version PR
- Resolve conflicts in `package.json` and `CHANGELOG.md` files manually
- Re-run `pnpm install` to update lockfile

## GitHub Actions Configuration

### Required Secrets

#### JS/TS Release

- `NPM_TOKEN`: npm access token with publish permissions
  - **Important**: As of December 2025, npm requires granular access tokens that expire after 90 days. Rotate every 90 days to avoid CI/CD disruption.
- `RELEASE_GITHUB_TOKEN`: PAT for Changesets GitHub API interactions and for
  pushing the release commits, tags and Js/Mobile/Flutter hand-offs
  - **Important**: must be a **classic** PAT with `repo` + `workflow` scopes.
    The `workflow` scope is required because the released tags point at commits
    whose trees contain `.github/workflows/`. A token without it is rejected on
    push.
  - A push made with the built-in `GITHUB_TOKEN` **cannot trigger other
    workflows**, so this token is what allows `release-js.yml` → `@quiltt/core@*`
    tag → `release-mobile.yml` → `flutter/v*` tag → `release-flutter.yml` to
    chain. Each workflow asserts the secret is present and valid before writing
    anything, so a missing or expired token fails loudly instead of silently
    degrading to `GITHUB_TOKEN`.
  - Note: GitHub rejects secret names beginning with `GITHUB_`, which is why this
    is `RELEASE_GITHUB_TOKEN` rather than `GITHUB_RELEASE_TOKEN`.

#### Android Release

- `MAVEN_CENTRAL_USERNAME`: Maven Central Portal API token username
- `MAVEN_CENTRAL_PASSWORD`: Maven Central Portal API token password
- `ANDROID_SIGNING_KEY_ID`: GPG signing key ID
- `ANDROID_SIGNING_PASSWORD`: GPG signing key passphrase
- `ANDROID_SIGNING_KEY`: GPG signing key (base64 encoded)

> **Note**: `MAVEN_CENTRAL_USERNAME` and `MAVEN_CENTRAL_PASSWORD` must be Portal API tokens, not legacy OSSRH credentials. Generate them at [central.sonatype.com/account](https://central.sonatype.com/usertoken) → "Generate User Token".

#### Flutter Release

No *package-specific* secrets required. Publishing uses GitHub Actions OIDC —
pub.dev is configured to trust the `quiltt/quiltt-sdks` repository.

One configuration detail matters:

- pub.dev's automated publishing offers an optional "Require GitHub Actions
  environment" setting. While it is **unchecked**, the workflow must **not**
  declare `environment:` (declaring one is harmless but couples the workflow to a
  setting that does nothing). If it is ever checked, the `publish-flutter` job
  must declare `environment: <name>`, because the name is reflected in the OIDC
  token and pub.dev then rejects any run whose claim does not match.

Two constraints always apply:

- The workflow only runs for a **tag push** of `flutter/v*`. pub.dev rejects
  automated publishing from runs not triggered by a tag push, so
  `workflow_dispatch` cannot be used as a fallback. Re-pushing a tag that already
  exists at the same commit fires no event; the tag must be recreated.
- The workflow is read from the **tagged commit**, not from `main`. A fix to
  `release-flutter.yml` has no effect on a tag that points at an older commit.

The tag is pushed by `release-mobile.yml` using `RELEASE_GITHUB_TOKEN`, which is
therefore also required for Flutter releases.

### Workflow Triggers

| Workflow | Trigger |
| --- | --- |
| `release-js.yml` | Push to `main` |
| `release-mobile.yml` | Push of `@quiltt/core@*` tag |
| `release-flutter.yml` | Push of `flutter/v*` tag |
| `ci-js.yml` | Push to `main`, pull requests, manual |
| `ci-android.yml` | Push/PR touching `packages/android/**`, manual |
| `ci-flutter.yml` | Push/PR touching `packages/flutter/**`, manual |
| `ci-ios.yml` | Push/PR touching `packages/ios/**` or `Package.swift`, manual |
| `tests-unit.yml` | Push to `main`, pull requests, manual |
| `tests-integration-core.yml` | Push/PR touching `packages/core/**`, manual |
| `tests-integration-react.yml` | Push/PR touching `examples/react-nextjs/**`, `packages/react/**`, or `packages/core/**`, manual |
| `tests-integration-vue.yml` | Push/PR touching `examples/vue-nuxt/**`, `packages/vue/**`, or `packages/core/**`, manual |
| `tests-integration-capacitor.yml` | Push/PR touching `examples/capacitor-*/**`, `packages/capacitor/**`, `packages/react/**`, `packages/vue/**`, or `packages/core/**`, manual |
| `tests-integration-react-native.yml` | Push/PR touching `examples/react-native-expo/**`, `packages/react-native/**`, or `packages/core/**`, manual |
| `tests-integration-android.yml` | Push/PR touching `packages/android/**`, manual |
| `tests-integration-flutter.yml` | Push/PR touching `packages/flutter/**`, manual |
| `tests-integration-ios.yml` | Push/PR touching `packages/ios/**` or `Package.swift`, manual |
| `snapshot.yml` | Manual (`workflow_dispatch`) |
| `bundlewatch.yml` | Push to `main`, pull requests (runs `size-limit` via `pnpm bundlesize`) |
| `check-deprecations.yml` | Pull requests touching `.changeset/**` or `packages/*/src/**` |
| `check-version-drift.yml` | Pull requests touching `.changeset/config.json`, package manifests, or the drift check itself |

### Version-Only Commits

`release-mobile.yml` commits `chore: release vX.Y.Z` to `main`. It touches only
platform version files, but affected workflows do not maintain a duplicated list
of those paths. GitHub Actions does not support sharing `paths` or `paths-ignore`
configuration across workflow files, and the files can still contain executable
or compiled code. A release commit therefore runs the normal CI for the paths it
changes rather than relying on filters that could drift.

`[skip ci]` is deliberately **not** used. The skip instruction lives in the
commit message, and the `flutter/v*` tag pushed right after points at that same
commit — the instruction would suppress `release-flutter.yml`, leaving the
Flutter SDK unpublished.

## Related Documentation

- [Changesets Documentation](https://github.com/changesets/changesets)
- [Contributing Guidelines](CONTRIBUTING.md)
- [Main README](README.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

## Support

If you encounter issues with the release process:

- Check the [GitHub Actions logs](https://github.com/quiltt/quiltt-sdks/actions)
- Review [Changesets documentation](https://github.com/changesets/changesets/blob/main/docs/common-questions.md)
- Open an issue in the repository
