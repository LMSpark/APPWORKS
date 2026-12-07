import fs from 'fs'
import path from 'path'
import { execFileSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'

// Fail if any file outside packages/spark-component imports the singletons `componentManager` or `componentRegistry` from the core package.
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git', 'artifacts'])

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error
    && 'code' in error
    && error.code === 'ENOENT'
}

function walk(dir: string, files: string[] = []) {
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    if (isMissingFileError(error)) return files
    throw error
  }
  for (const entry of entries) {
    if (entry.isDirectory() && SKIPPED_DIRS.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, files)
    else if (entry.isFile()) files.push(full)
  }
  return files
}

/** Use versioned and unignored source files, with a directory scan for source archives. */
function repositoryFiles(root: string): string[] {
  if (!fs.existsSync(path.join(root, '.git'))) {
    return walk(root).map(file => path.relative(root, file).split(path.sep).join('/'))
  }
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root, encoding: 'utf8', timeout: 10_000,
  })
  return [...new Set(listed.split('\0'))]
}

describe('forbidden singletons imports', () => {
  it('no external file should import core singletons', () => {
    const root = path.resolve(__dirname, '../../../../..')
    const files = repositoryFiles(root).filter(file => /\.(ts|js|tsx|jsx|vue)$/.test(file))
    const violations: Array<{ file: string; line: number; match: string }> = []
    const importPattern = /import\s+\{[^}]*\b(componentManager|componentRegistry)\b[^}]*\}\s+from\s+['"]@spark-appworks\/spark-component['"]/g

    for (const file of files) {
      if (file.startsWith('packages/spark-component/')) continue
      const fullPath = path.join(root, file)
      if (!fs.lstatSync(fullPath, { throwIfNoEntry: false })?.isFile()) continue
      const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)
      for (let i = 0; i < lines.length; i++) {
        const found = lines[i]?.match(importPattern)?.[0]
        if (found) violations.push({ file, line: i + 1, match: found })
      }
    }

    if (violations.length > 0) {
      const msg = violations.map(v => `${v.file}:${v.line} -> ${v.match}`).join('\n')
      throw new Error(`Found forbidden singleton imports:\n${msg}`)
    }
    expect(violations.length).toBe(0)
  })
})
