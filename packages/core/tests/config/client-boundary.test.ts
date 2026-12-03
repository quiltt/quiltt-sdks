import { describe, expect, it } from 'vitest'

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Guards the emitted output, not the source tree.
 *
 * 6.3.0 shipped `dist/config/index.js` as a re-export of a chunk whose first
 * line was `'use client'` (bunchee grouped the config module into the
 * SubscriptionLink chunk). React Server Components treat that directive as a
 * boundary for the whole chunk, so a server component importing `apiBase` got a
 * client-reference function instead of a string. Types stayed `string`, so
 * nothing failed until a server bundle built a URL from it.
 *
 * CI builds the packages before running the tests. Locally, run
 * `pnpm build:packages` first; without `dist` the assertions have nothing to
 * inspect and are skipped.
 */
const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../dist')
const ORIGINS = ['https://api.quiltt.io', 'https://auth.quiltt.io', 'https://cdn.quiltt.io']

/**
 * A React client boundary is the `use client` directive in a module's directive
 * prologue — the statement list before any import or other code. Checking the
 * prologue rather than a substring keeps the assertion meaningful, while the
 * whole-file check below mirrors the `grep -rl "use client" dist` acceptance
 * criterion, which does not care where the text appears.
 */
const DIRECTIVE = /^(['"])use client\1\s*;?/

function hasClientDirective(source: string): boolean {
  // Drop leading comments so a minified `'use client';import …` still matches.
  const prologue = source.replace(/^\s*(?:(?:\/\/[^\n]*\n)|(?:\/\*[\s\S]*?\*\/)\s*)*/, '')
  return DIRECTIVE.test(prologue)
}

/** Follow relative imports so a facade cannot hide the chunk that defines the code. */
function moduleGraph(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry) || !existsSync(entry)) return seen
  seen.add(entry)

  const source = readFileSync(entry, 'utf8')
  for (const match of source.matchAll(/(?:from|require\()\s*['"](\.[^'"]+)['"]/g)) {
    moduleGraph(resolve(dirname(entry), match[1]), seen)
  }
  return seen
}

function emittedFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return emittedFiles(path)
    return /\.c?js$/.test(name) ? [path] : []
  })
}

describe.skipIf(!existsSync(DIST))('@quiltt/core emitted config', () => {
  it.each(['index.js', 'index.cjs'])('defines the origins in %s', (file) => {
    const source = readFileSync(join(DIST, 'config', file), 'utf8')
    for (const origin of ORIGINS) expect(source).toContain(origin)
  })

  it.each(['index.js', 'index.cjs'])('has no client boundary in the %s module graph', (file) => {
    const entry = join(DIST, 'config', file)
    const boundary = [...moduleGraph(entry)].filter((module) =>
      hasClientDirective(readFileSync(module, 'utf8'))
    )

    expect(boundary.map((module) => module.slice(DIST.length))).toEqual([])
  })

  it('emits the client marker only for files that are client code', () => {
    const markerFiles = emittedFiles(DIST)
      .filter((file) => readFileSync(file, 'utf8').includes('use client'))
      .map((file) => file.slice(DIST.length))

    // @quiltt/core has no React components. If one ever needs the boundary, add
    // its chunk here — and verify what else got bundled beside it first, since
    // the marker covers the whole chunk.
    expect(markerFiles).toEqual([])
  })
})
