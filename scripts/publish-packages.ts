#!/usr/bin/env node

/**
 * publish-packages.ts
 *
 * Publishes every package under `packages/` that is not yet on npm, in
 * dependency order, then tags the release.
 *
 * This replaces `pnpm -r publish` in the `publish` script, for two reasons seen
 * in the 6.3.0 release:
 *
 *  1. `pnpm -r publish` is not idempotent. It sends one request per package and
 *     aborts the whole run on the first `409 Conflict` ("Cannot publish over
 *     previously staged version"), so a release that re-ran against versions it
 *     had just published failed instead of converging — and any package ordered
 *     after the conflicting one was never published at all.
 *  2. `changeset tag` used to run *before* the publish, so a publish that failed
 *     still left git tags pointing at versions that were never released.
 *
 * Registry reads lag behind writes (the 6.3.0 check probed a version published
 * 66 seconds earlier and still got a 404), so "not found" is confirmed with a
 * few retries before a package is considered unpublished, and a rejected
 * publish is re-checked against the registry before it is treated as a failure.
 *
 * Everything the release has to decide lives here rather than in a `||` chain in
 * package.json, where the same logic was four nested braces deep:
 *
 *   1. `needsPublish()` asks check-published-versions.ts whether this version is
 *      still missing from npm. When that answers "nothing to do", each package
 *      is still confirmed individually: the check reads one package and answers
 *      for the whole set, which is wrong for a release whose publish failed
 *      partway through.
 *   2. If anything is missing, `buildPackages()` builds the packages and each
 *      missing one is published in dependency order.
 *   3. `tagRelease()` runs `changeset tag` — whatever step 1 and 2 concluded.
 *
 * Step 3 is not decoration: changesets/action pushes the tags this script
 * reports and creates a GitHub Release for each, and release-mobile.yml is
 * triggered by the `@quiltt/core@*` tag push. A version can be on npm without
 * its tags ever reaching origin, so tagging has to happen even when publishing
 * did not.
 *
 * Usage:
 *   node scripts/publish-packages.ts   # publish if needed, then tag
 *
 * Exit codes:
 *   0 — every package is on npm (published now, already published, or both)
 *   1 — the release could not be completed
 */

import { execFile, spawnSync } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(SCRIPT_DIR, '..')
const PACKAGES_DIR = join(ROOT, 'packages')
const CONFIG_PATH = join(ROOT, '.changeset', 'config.json')
const CHECK_SCRIPT = join(SCRIPT_DIR, 'check-published-versions.ts')
const REGISTRY = process.env.REGISTRY_URL ?? 'https://registry.npmjs.org'

// check-published-versions.ts' verdict, restated here because the two files are
// one contract. "Nothing to do" has its own code so it can never be confused
// with a registry failure.
const EXIT_PUBLISH = 0
const EXIT_NOTHING_TO_DO = 1

const TIMEOUT_MS = 10_000
// A genuine first release is "not found" on every package, so the pre-publish
// lookup only tolerates a short replication delay. The longer window is used
// to confirm a publish that the registry rejected as already present.
const LOOKUP_ATTEMPTS = 2
const CONFIRM_ATTEMPTS = 6
const RETRY_DELAY_MS = 5_000

// A publish rejected because the version is already live is a converged state,
// not an incident: it means an earlier run got there first (or the registry
// replicated late).
const ALREADY_PUBLISHED =
  /EPUBLISHCONFLICT|previously staged version|cannot publish over|409 Conflict/i

interface PackageInfo {
  dir: string
  name: string
  version: string
  private: boolean
  /** Names of other workspace packages this one depends on. */
  workspaceDeps: string[]
}

interface ChangesetConfig {
  ignore?: string[]
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function readPackages(): Promise<PackageInfo[]> {
  const entries = await readdir(PACKAGES_DIR, { withFileTypes: true })
  const packages: PackageInfo[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    try {
      const raw = await readFile(join(PACKAGES_DIR, entry.name, 'package.json'), 'utf8')
      const manifest = JSON.parse(raw) as {
        name?: string
        version?: string
        private?: boolean
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
        peerDependencies?: Record<string, string>
        optionalDependencies?: Record<string, string>
      }
      if (!manifest.name || !manifest.version) continue

      const deps = {
        ...manifest.dependencies,
        ...manifest.peerDependencies,
        ...manifest.optionalDependencies,
      }
      packages.push({
        dir: entry.name,
        name: manifest.name,
        version: manifest.version,
        private: manifest.private === true,
        // Only `workspace:` ranges can never resolve on the registry, so only
        // those order the publish. A plain version range needs no workspace
        // package published first.
        workspaceDeps: Object.entries(deps)
          .filter(([, range]) => range.startsWith('workspace:'))
          .map(([name]) => name),
      })
    } catch {
      // Not a package directory — nothing to do.
    }
  }

  return packages
}

async function readConfig(): Promise<ChangesetConfig> {
  try {
    return JSON.parse(await readFile(CONFIG_PATH, 'utf8')) as ChangesetConfig
  } catch {
    return {}
  }
}

/**
 * Order packages so every `workspace:` dependency is published before the
 * package that imports it. npm rejects nothing here, but a consumer that
 * installs mid-publish resolves a range that does not yet exist, and pnpm's
 * resolver can hold back a package whose dependency range is unresolved.
 */
function sortByDependency(packages: PackageInfo[]): PackageInfo[] {
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]))
  const ordered: PackageInfo[] = []
  const visited = new Set<string>()

  const visit = (pkg: PackageInfo): void => {
    if (visited.has(pkg.name)) return
    visited.add(pkg.name)
    for (const dep of pkg.workspaceDeps) {
      const dependency = byName.get(dep)
      if (dependency) visit(dependency)
    }
    ordered.push(pkg)
  }

  for (const pkg of [...packages].sort((a, b) => a.name.localeCompare(b.name))) visit(pkg)
  return ordered
}

async function isPublished(
  name: string,
  version: string,
  attempts = LOOKUP_ATTEMPTS
): Promise<boolean> {
  const url = `${REGISTRY}/${name.replace('/', '%2F')}/${version}`
  // Only the npm token ever leaves this process. The release job runs this with
  // GITHUB_TOKEN set to RELEASE_GITHUB_TOKEN (a repo + workflow PAT), so a
  // fallback would hand that credential to a third-party registry the moment
  // NODE_AUTH_TOKEN is dropped in favour of trusted publishing. Reading a public
  // version needs no credential at all, so the header is sent only when the npm
  // token is present (a private mirror may require it).
  const headers: Record<string, string> = {
    'user-agent': 'quiltt-sdks-publish/1.0',
    accept: 'application/json',
  }
  if (process.env.NODE_AUTH_TOKEN) {
    headers.authorization = `Bearer ${process.env.NODE_AUTH_TOKEN}`
  }

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let status: number | null = null
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'follow',
      })
      status = response.status
    } catch {
      status = null
    }

    if (status === 200) return true
    if (status === 404) {
      // A version can be live and still 404 while the registry replicates.
      if (attempt === attempts) return false
      await sleep(RETRY_DELAY_MS)
      continue
    }
    if (status === 429 || (status !== null && status >= 500)) {
      await sleep(500 * 2 ** (attempt - 1))
      continue
    }

    throw new Error(
      `Unexpected HTTP ${status ?? 'transport error'} probing ${name}@${version} (${url})`
    )
  }

  throw new Error(`Registry did not answer after ${attempts} attempts for ${name}@${version}`)
}

/**
 * The packages whose version is not on npm yet.
 *
 * `needsPublish()` answers for the release as a whole by probing one package,
 * which is only sound when the release is all-or-nothing. A publish that fails
 * midway breaks that assumption: `react-native` is published last, so if it
 * fails the other four are already live, the single-package probe reports
 * "nothing to publish", and tagging would create a GitHub Release for a version
 * that cannot be installed. Confirming each candidate first keeps the tag step
 * attached to packages that actually reached the registry.
 */
async function unpublishedOnly(packages: PackageInfo[]): Promise<PackageInfo[]> {
  const missing: PackageInfo[] = []

  for (const pkg of packages) {
    if (await isPublished(pkg.name, pkg.version)) {
      console.log(`${pkg.name}@${pkg.version} is already on npm — skipping.`)
    } else {
      missing.push(pkg)
    }
  }

  return missing
}

/** npm provenance needs the OIDC token endpoint, i.e. `id-token: write`. */
function provenanceEnabled(): boolean {
  return Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
}

async function publishPackage(pkg: PackageInfo): Promise<void> {
  const args = ['publish', '--no-git-checks', '--access', 'public']
  if (provenanceEnabled()) args.push('--provenance')
  await run('pnpm', args, {
    cwd: join(PACKAGES_DIR, pkg.dir),
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  })
}

/**
 * Ask check-published-versions.ts whether this version is still missing from
 * npm. Its stdout is inherited rather than captured: it can wait fifteen
 * seconds at a time for the registry to replicate, and the release log is the
 * only place that wait is visible.
 */
function needsPublish(): boolean {
  const check = spawnSync('node', [CHECK_SCRIPT], { cwd: ROOT, stdio: 'inherit' })

  if (check.status === EXIT_PUBLISH) return true
  if (check.status === EXIT_NOTHING_TO_DO) return false

  const detail = check.error?.message ?? `exit ${check.status ?? check.signal}`
  throw new Error(`check-published-versions.ts could not determine the registry state (${detail})`)
}

/**
 * Build the workspace packages that are about to be published. Inherited stdio
 * keeps a multi-minute build streaming into the release log instead of
 * appearing as a silent stall.
 */
function buildPackages(): void {
  const result = spawnSync('pnpm', ['run', 'build:packages'], { cwd: ROOT, stdio: 'inherit' })
  if (result.status !== 0) {
    const detail = result.error?.message ?? `exit ${result.status}`
    throw new Error(`pnpm run build:packages failed (${detail})`)
  }
}

/**
 * Run `changeset tag` and forward its output.
 *
 * changesets/action only pushes tags — and creates the GitHub Releases that
 * release-mobile.yml and release-flutter.yml hang off — for the packages whose
 * `New tag: <name>@<version>` lines appear on this script's stdout. Running
 * `changeset tag` through execFile captured that output and dropped it, so the
 * 6.3.2 release published to npm and silently skipped both SDK releases.
 *
 * This runs whether or not anything was published: a version can be on npm
 * without its tags ever reaching origin, and only tagging repairs that.
 * `changeset tag` skips tags that already exist on origin, so a release that is
 * fully published and tagged stays a no-op.
 */
async function tagRelease(): Promise<void> {
  const tagged = await run('pnpm', ['exec', 'changeset', 'tag'], {
    cwd: ROOT,
    env: process.env,
  })
  process.stdout.write(tagged.stdout)
}

async function main(): Promise<number> {
  const [packages, config] = await Promise.all([readPackages(), readConfig()])
  const ignored = new Set(config.ignore ?? [])
  const candidates = packages.filter((pkg) => !pkg.private && !ignored.has(pkg.name))

  if (candidates.length === 0) {
    console.error('No publishable packages found under packages/')
    return 1
  }

  const versions = new Set(candidates.map((pkg) => pkg.version))
  if (versions.size !== 1) {
    console.error(
      `Expected every package on one version (see check-version-drift), found: ${[...versions].join(', ')}`
    )
    return 1
  }

  const version = [...versions][0]
  const ordered = sortByDependency(candidates)
  let published = 0

  // "Nothing to publish" is only trusted for the whole release once every
  // package has been confirmed, so a failed run is completed rather than tagged.
  const publishNeeded = needsPublish()
  const pending = publishNeeded ? ordered : await unpublishedOnly(ordered)

  if (!publishNeeded && pending.length > 0) {
    console.log(
      `${pending.length} package(s) are still missing from npm — publishing them instead of only tagging.`
    )
  }

  if (pending.length === 0) {
    // check-published-versions.ts has already explained the verdict.
    console.log('Skipping build and publish; reconciling release tags only.')
  } else {
    buildPackages()

    for (const pkg of pending) {
      if (await isPublished(pkg.name, pkg.version)) {
        console.log(`${pkg.name}@${pkg.version} is already on npm — skipping.`)
        continue
      }

      try {
        await publishPackage(pkg)
        published += 1
        console.log(`Published ${pkg.name}@${pkg.version}`)
      } catch (error) {
        const failure = error as { message?: string; stderr?: string; stdout?: string }
        const output = [failure.message, failure.stderr, failure.stdout].filter(Boolean).join('\n')
        if (
          ALREADY_PUBLISHED.test(output) &&
          (await isPublished(pkg.name, pkg.version, CONFIRM_ATTEMPTS))
        ) {
          console.log(`${pkg.name}@${pkg.version} was published concurrently — skipping.`)
          continue
        }
        console.error(`Failed to publish ${pkg.name}@${pkg.version}`)
        console.error(output)
        return 1
      }
    }
  }

  await tagRelease()

  console.log(`Release ${version} complete (${published} newly published).`)
  return 0
}

main()
  .then((code) => {
    process.exitCode = code
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
