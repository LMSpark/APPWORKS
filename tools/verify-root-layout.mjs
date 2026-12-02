import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { spawnSync } from 'node:child_process'
import {
  isCliEntrypoint,
  parseCliArgs,
  printViolations,
} from './verifier-common.mjs'

/**
 * 仓根允许出现的条目（受跟踪或未被忽略的未跟踪项）。新增顶层目录或文件必须先在这里登记，
 * 并在根 README 的目录说明里给出职责；临时产物、测试结果、本地缓存应放在已忽略的位置。
 */
export const ALLOWED_ROOT_ENTRIES = new Set([
  '.codex',
  '.cursor',
  '.env.example',
  '.env.local.example',
  '.gitattributes',
  '.gitignore',
  '.vscode',
  'AGENTS.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'README.md',
  'ai-coding-kit',
  'backend-api-contracts',
  'config',
  'docs',
  'eslint.config.js',
  'generated',
  'index.html',
  'knowledge',
  'notes',
  'package.json',
  'packages',
  'patches',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'public',
  'scripts',
  'src',
  'tests',
  'tools',
  'tsconfig.catalog.json',
  'tsconfig.class-model-emit.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.typecheck.json',
  'vite.config.ts',
  'vitest.config.ts',
  'vitest.spark-ai.config.ts',
])

/** 逐个顶层条目核对；返回违规列表，不读文件系统。 */
export function findRootLayoutViolations(entries) {
  const violations = []
  for (const entry of [...new Set(entries)].sort()) {
    if (ALLOWED_ROOT_ENTRIES.has(entry)) continue
    violations.push({
      file: entry,
      line: 1,
      message: 'repo root entry is not registered in tools/verify-root-layout.mjs ALLOWED_ROOT_ENTRIES; move it under an owned directory, ignore it, or register it with a documented owner',
    })
  }
  return violations
}

/** 收集仓根条目：git 工作区取“受跟踪或未忽略”的顶层名（跳过已从磁盘删除的），否则取磁盘顶层。 */
export function collectRootEntries(root) {
  const probe = spawnSync('git', ['-C', root, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' })
  if (probe.status !== 0 || probe.stdout.trim() !== 'true') return fs.readdirSync(root)

  const listed = spawnSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (listed.status !== 0) throw new Error(`git ls-files failed: ${listed.stderr}`)
  const names = new Set()
  for (const file of listed.stdout.split(/\r?\n/u).filter(Boolean)) {
    const top = file.split('/')[0]
    if (fs.existsSync(path.join(root, top))) names.add(top)
  }
  return [...names]
}

export function scanRootLayout(options = {}) {
  const root = options.root ?? process.cwd()
  return { violations: findRootLayoutViolations(collectRootEntries(root)) }
}

export function runRootLayoutCli(argv = process.argv.slice(2)) {
  const args = parseCliArgs(argv, { root: process.cwd() })
  if (args.help) {
    console.info('Usage: node tools/verify-root-layout.mjs [--root DIR]')
    return 0
  }

  const { violations } = scanRootLayout({ root: args.root })
  if (violations.length > 0) {
    printViolations('Root layout verification failed', violations)
    return 1
  }

  console.info('Root layout verification passed.')
  return 0
}

if (isCliEntrypoint(import.meta.url)) {
  process.exitCode = runRootLayoutCli()
}
