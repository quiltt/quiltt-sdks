import { describe, expect, it } from 'vitest'

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Guards the dependency boundaries between the JavaScript packages.
 *
 * A package that silently acquires a UI framework it does not support breaks consumers at import
 * time. Re-exporting `@apollo/client/react` from `@quiltt/core` did exactly that: `import
 * '@quiltt/vue'` failed with `Cannot find package 'react'` for every Vue app.
 *
 * Type imports count too: they surface in the published `.d.ts` files.
 */

const REACT_MODULES = [
  'react',
  'react-dom',
  'react-native',
  '@apollo/client/react',
  '@apollo/client/testing/react',
]

const VUE_MODULES = ['vue', '@vue/apollo-composable', '@vue/reactivity', '@vue/runtime-core']

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const packagesDir = join(repoRoot, 'packages')

/**
 * `@quiltt/capacitor` is excluded: it intentionally ships framework-specific entry points
 * (`src/react.ts`, `src/vue.ts`) next to a framework-agnostic root.
 */
const JS_PACKAGES = [
  { name: '@quiltt/core', dir: 'core', forbidden: [...REACT_MODULES, ...VUE_MODULES] },
  { name: '@quiltt/react', dir: 'react', forbidden: [...VUE_MODULES, 'react-native'] },
  { name: '@quiltt/react-native', dir: 'react-native', forbidden: VUE_MODULES },
  { name: '@quiltt/vue', dir: 'vue', forbidden: REACT_MODULES },
]

const isForbidden = (specifier: string, forbidden: string[]) =>
  forbidden.some((module) => specifier === module || specifier.startsWith(`${module}/`))

/** Bare module specifiers only: relative and `@/` alias imports resolve inside the package. */
const isExternalSpecifier = (specifier: string) =>
  !specifier.startsWith('.') && !specifier.startsWith('@/')

/**
 * Import clauses are matched at the start of a line so examples in comments — prefixed with `*` or
 * `//` — are ignored. Multi-line imports are caught by the continuation `from '...'` pattern.
 */
const IMPORT_PATTERNS = [
  /^\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]/gm,
  /^\s*import\s*['"]([^'"]+)['"]/gm,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
]

const sourceFiles = (dir: string): string[] => {
  const files: string[] = []

  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        walk(path)
      } else if (/\.(?:ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
        files.push(path)
      }
    }
  }

  walk(join(packagesDir, dir, 'src'))
  return files
}

const importsIn = (source: string): Set<string> => {
  const specifiers = new Set<string>()

  for (const pattern of IMPORT_PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      specifiers.add(match[1])
    }
  }

  return specifiers
}

/** `@apollo/client/cache` -> `@apollo/client`, `rxjs` -> `rxjs`. */
const packageNameOf = (specifier: string) => {
  const [first, second] = specifier.split('/')
  return specifier.startsWith('@') ? `${first}/${second}` : first
}

const externalImports = (dir: string) =>
  sourceFiles(dir).flatMap((file) => {
    const imports = [...importsIn(readFileSync(file, 'utf8'))].filter(isExternalSpecifier)
    return imports.map((specifier) => ({
      specifier,
      file: relative(repoRoot, file),
    }))
  })

describe.each(JS_PACKAGES)('$name dependency boundaries', ({ dir, forbidden }) => {
  it('does not import a UI framework it does not support', () => {
    const offenders = externalImports(dir)
      .filter(({ specifier }) => isForbidden(specifier, forbidden))
      .map(({ specifier, file }) => `${file} imports '${specifier}'`)

    expect(offenders).toEqual([])
  })

  it('declares every package its src imports', () => {
    const manifest = JSON.parse(readFileSync(join(packagesDir, dir, 'package.json'), 'utf8'))

    const declared = new Set([
      manifest.name,
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
      ...Object.keys(manifest.devDependencies ?? {}),
    ])

    const undeclared = [
      ...new Set(
        externalImports(dir)
          .map(({ specifier }) => packageNameOf(specifier))
          .filter((name) => !declared.has(name))
      ),
    ]

    expect(undeclared).toEqual([])
  })
})

/**
 * `devDependencies` do not reach consumers, but a React types package is how core's React coupling
 * accumulated in the first place: `@types/react` remained after the last type import was removed.
 * Core's toolchain should stay framework-free so nothing invites the coupling back.
 */
describe('@quiltt/core toolchain', () => {
  it('does not declare a UI framework or its types as a devDependency', () => {
    const manifest = JSON.parse(readFileSync(join(packagesDir, 'core', 'package.json'), 'utf8'))

    const forbidden = [
      ...REACT_MODULES,
      ...VUE_MODULES,
      '@types/react',
      '@types/react-dom',
      '@types/react-native',
      '@types/vue',
    ]

    const declared = Object.keys(manifest.devDependencies ?? {})

    expect(declared.filter((name) => isForbidden(name, forbidden))).toEqual([])
  })
})
