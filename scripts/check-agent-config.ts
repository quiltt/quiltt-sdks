import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const RULES_DIR = '.github/instructions'
const RULE_SUFFIX = '.instructions.md'
const CLAUDE_RULES_DIR = '.claude/rules'
const SKILLS_DIR = '.agents/skills'
const AGENTS_BUDGET_BYTES = 28 * 1024

const REQUIRED_LINKS: Record<string, string> = {
  '.claude/skills': '../.agents/skills',
}

const problems: string[] = []

const absolute = (relativePath: string): string => resolve(ROOT, relativePath)

const unquote = (value: string): string => {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

type Frontmatter = Record<string, string | string[]>

const parseFrontmatter = (text: string): Frontmatter | null => {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  if (!match) return null

  const data: Frontmatter = {}
  let currentKey: string | null = null
  let currentList: string[] | null = null

  for (const line of match[1].split(/\r?\n/)) {
    const listMatch = line.match(/^\s+-\s*(.+)$/)
    if (listMatch && currentKey) {
      if (!currentList) {
        currentList = []
        data[currentKey] = currentList
      }
      currentList.push(unquote(listMatch[1]))
      continue
    }

    const indentedMatch = line.match(/^\s+(\S.*)$/)
    if (indentedMatch && currentKey && !Array.isArray(data[currentKey])) {
      const existing = String(data[currentKey] ?? '').trim()
      const addition = indentedMatch[1].trim()
      data[currentKey] = existing ? `${existing} ${addition}` : addition
      continue
    }

    const keyMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!keyMatch) continue

    const [, key, raw] = keyMatch
    currentKey = key
    currentList = null
    data[key] = raw.trim() === '' ? '' : unquote(raw)
  }

  return data
}

const globs = (value: string | string[] | undefined): string[] | null => {
  if (value === undefined) return null
  if (Array.isArray(value)) return value.map((item) => item.trim()).filter(Boolean)
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

const readText = (relativePath: string): string => readFileSync(absolute(relativePath), 'utf8')

const isSymlink = (relativePath: string): boolean => {
  try {
    return lstatSync(absolute(relativePath)).isSymbolicLink()
  } catch {
    return false
  }
}

const isRealDirectory = (relativePath: string): boolean => {
  try {
    const stats = lstatSync(absolute(relativePath))
    return stats.isDirectory() && !stats.isSymbolicLink()
  } catch {
    return false
  }
}

const walk = (relativeDir: string, visit: (relativePath: string) => void): void => {
  if (!existsSync(absolute(relativeDir))) return

  for (const entry of readdirSync(absolute(relativeDir), { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue
    const relativePath = join(relativeDir, entry.name)
    if (entry.isSymbolicLink()) continue
    if (entry.isDirectory()) {
      walk(relativePath, visit)
    } else {
      visit(relativePath)
    }
  }
}

// Required links exist, are symlinks, point at the expected target, and resolve.
for (const [link, expected] of Object.entries(REQUIRED_LINKS)) {
  if (!isSymlink(link)) {
    problems.push(`${link}: expected a symlink to ${expected}`)
    continue
  }
  const actual = readlinkSync(absolute(link))
  if (actual !== expected) problems.push(`${link}: points at ${actual}, expected ${expected}`)
  if (!existsSync(absolute(link))) problems.push(`${link}: does not resolve`)
}

// Rules: frontmatter, glob parity, and the Claude symlink.
const ruleFiles = readdirSync(absolute(RULES_DIR))
  .filter((name) => name.endsWith(RULE_SUFFIX))
  .sort()

if (ruleFiles.length === 0) problems.push(`${RULES_DIR}: no instruction files found`)

const ruleNames = ruleFiles.map((name) => name.slice(0, -RULE_SUFFIX.length))

for (const [index, file] of ruleFiles.entries()) {
  const relativePath = `${RULES_DIR}/${file}`
  const name = ruleNames[index]
  const frontmatter = parseFrontmatter(readText(relativePath))

  if (!frontmatter) {
    problems.push(`${relativePath}: no YAML frontmatter`)
    continue
  }
  if (!String(frontmatter.description ?? '').trim()) {
    problems.push(`${relativePath}: missing description`)
  }

  const applyTo = globs(frontmatter.applyTo)
  const paths = globs(frontmatter.paths)
  if ((applyTo === null) !== (paths === null)) {
    problems.push(`${relativePath}: has ${applyTo ? 'applyTo' : 'paths'} but not the other`)
  } else if (applyTo && paths) {
    const left = [...applyTo].sort().join('\n')
    const right = [...paths].sort().join('\n')
    if (left !== right) {
      problems.push(`${relativePath}: applyTo and paths globs differ`)
    }
  }

  const link = `${CLAUDE_RULES_DIR}/${name}.md`
  const expected = `../../${RULES_DIR}/${name}${RULE_SUFFIX}`
  if (!isSymlink(link)) {
    problems.push(`${link}: expected a symlink to ${expected}`)
  } else {
    const actual = readlinkSync(absolute(link))
    if (actual !== expected) problems.push(`${link}: points at ${actual}, expected ${expected}`)
    if (!existsSync(absolute(link))) problems.push(`${link}: does not resolve`)
  }
}

if (!existsSync(absolute(CLAUDE_RULES_DIR))) {
  problems.push(`${CLAUDE_RULES_DIR}: missing`)
} else {
  const expectedLinks = ruleNames.map((name) => `${name}.md`).sort()
  const actualLinks = readdirSync(absolute(CLAUDE_RULES_DIR)).sort()
  for (const missing of expectedLinks.filter((name) => !actualLinks.includes(name))) {
    problems.push(`${CLAUDE_RULES_DIR}/${missing}: missing`)
  }
  for (const extra of actualLinks.filter((name) => !expectedLinks.includes(name))) {
    problems.push(`${CLAUDE_RULES_DIR}/${extra}: has no matching rule in ${RULES_DIR}`)
  }
}

walk('.claude/rules', (relativePath) => {
  if (relativePath.endsWith(RULE_SUFFIX)) {
    problems.push(`${relativePath}: rule copies belong in ${RULES_DIR}, not under .claude`)
  }
})

// Skills: one real directory per skill, `name:` matching it, and tracked by git.
const skillNames = readdirSync(absolute(SKILLS_DIR))
  .filter((name) => isRealDirectory(`${SKILLS_DIR}/${name}`))
  .sort()

if (skillNames.length === 0) problems.push(`${SKILLS_DIR}: no skills found`)

for (const name of skillNames) {
  const relativePath = `${SKILLS_DIR}/${name}/SKILL.md`
  if (!existsSync(absolute(relativePath))) {
    problems.push(`${relativePath}: missing`)
    continue
  }

  const frontmatter = parseFrontmatter(readText(relativePath))
  if (!frontmatter) {
    problems.push(`${relativePath}: no YAML frontmatter`)
    continue
  }

  const declared = String(frontmatter.name ?? '')
  if (declared !== name) {
    problems.push(
      `${relativePath}: name ${JSON.stringify(declared)} does not match directory ${JSON.stringify(name)}`
    )
  }
  if (!String(frontmatter.description ?? '').trim()) {
    problems.push(`${relativePath}: missing description`)
  }
}

let trackedSkills = new Set<string>()
try {
  const output = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--', SKILLS_DIR], {
    encoding: 'utf8',
  })
  trackedSkills = new Set(
    output
      .split('\0')
      .map((path) => path.split('/')[2])
      .filter((name): name is string => Boolean(name))
  )

  for (const name of skillNames) {
    if (!trackedSkills.has(name)) {
      problems.push(
        `${SKILLS_DIR}/${name}: not tracked by git — remove the local install or commit it deliberately`
      )
    }
  }
} catch {
  console.warn('check-agent-config: not a git checkout, skipping the tracked-skill check')
}

// Skill copies must not appear outside the canonical directory.
for (const dir of ['.github', '.claude']) {
  walk(dir, (relativePath) => {
    if (relativePath.endsWith('/SKILL.md')) {
      problems.push(`${relativePath}: skills belong in ${SKILLS_DIR}; this is a copy`)
    }
  })
}

// An instruction file inside the skills tree is a second instruction surface.
walk(SKILLS_DIR, (relativePath) => {
  if (relativePath.endsWith(RULE_SUFFIX)) {
    problems.push(`${relativePath}: instruction files do not belong in ${SKILLS_DIR}`)
  }
})

// AGENTS.md is loaded into every session; keep it a routing document.
const agentsSize = statSync(absolute('AGENTS.md')).size
if (agentsSize > AGENTS_BUDGET_BYTES) {
  problems.push(`AGENTS.md: ${agentsSize} bytes, over the ${AGENTS_BUDGET_BYTES}-byte budget`)
}

// Every rule is routed from AGENTS.md.
const agentsText = readText('AGENTS.md')
for (const file of ruleFiles) {
  if (!agentsText.includes(`${RULES_DIR}/${file}`)) {
    problems.push(`AGENTS.md: does not link ${RULES_DIR}/${file}`)
  }
}

// Relative Markdown links resolve from the file that contains them.
const linkSources = [
  'AGENTS.md',
  'CLAUDE.md',
  '.github/copilot-instructions.md',
  'docs/agent-tooling.md',
  ...ruleFiles.map((file) => `${RULES_DIR}/${file}`),
  ...skillNames.map((name) => `${SKILLS_DIR}/${name}/SKILL.md`),
].filter((path) => existsSync(absolute(path)))

for (const source of linkSources) {
  const body = readText(source).replace(/^```[\s\S]*?^```/gm, '')
  const targets = [...body.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1])

  for (const target of new Set(targets)) {
    if (
      target.startsWith('http://') ||
      target.startsWith('https://') ||
      target.startsWith('mailto:')
    ) {
      continue
    }
    if (target.startsWith('#')) continue

    const path = target.split('#')[0]
    if (!path.endsWith('.md')) continue

    const decoded = path.replaceAll('%20', ' ')
    const resolved = resolve(dirname(absolute(source)), decoded)
    if (!existsSync(resolved)) {
      problems.push(`${source}: link ${target} does not resolve (${relative(ROOT, resolved)})`)
    }
  }
}

if (problems.length > 0) {
  console.error('Agent config invariants failed:\n')
  for (const problem of problems) console.error(`- ${problem}`)
  process.exit(1)
}

console.log(
  `Agent config is consistent (${ruleFiles.length} rules, ${skillNames.length} skills, AGENTS.md ${agentsSize} bytes).`
)
