import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {
  isCliEntrypoint,
  parseCliArgs,
  printViolations,
} from './verifier-common.mjs'

/** 单个生产源文件的行数上限。超限的存量文件登记在基线 `files`，只允许缩小，不允许增长。 */
export const FILE_SIZE_LIMIT = 1000
/** 单个测试文件的行数上限。超限的存量登记在基线 `testFiles`，只允许缩小，不允许增长。 */
export const TEST_FILE_SIZE_LIMIT = 1500
export const FILE_SIZE_BASELINE_PATH = 'tools/file-size-baseline.json'

const SKIPPED_DIRECTORIES = new Set(['node_modules', 'dist', 'generated', '.git'])
const SOURCE_EXTENSION = /\.(?:ts|vue|js|mjs)$/u
const DECLARATION_FILE = /\.d\.ts$/u
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]s$/u

function countLines(filePath) {
  const text = fs.readFileSync(filePath, 'utf8')
  if (text.length === 0) return 0
  const lines = text.split(/\r?\n/u)
  return text.endsWith('\n') ? lines.length - 1 : lines.length
}

function walk(directory, onFile) {
  if (!fs.existsSync(directory)) return
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) walk(path.join(directory, entry.name), onFile)
    } else if (entry.isFile()) {
      onFile(path.join(directory, entry.name))
    }
  }
}

function sourceRoots(root) {
  const roots = [path.join(root, 'src')]
  const packagesDir = path.join(root, 'packages')
  if (fs.existsSync(packagesDir)) {
    for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) roots.push(path.join(packagesDir, entry.name, 'src'))
    }
  }
  return roots
}

function collectOversized(root, roots, limit, accept) {
  const found = {}
  for (const sourceRoot of roots) {
    walk(sourceRoot, (filePath) => {
      if (!accept(filePath)) return
      const lines = countLines(filePath)
      if (lines > limit) found[path.relative(root, filePath).split(path.sep).join('/')] = lines
    })
  }
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)))
}

/** 返回 `{ 相对路径: 行数 }`，只含超过上限的生产源文件（测试与声明文件除外）。 */
export function measureOversizedFiles(root, limit = FILE_SIZE_LIMIT) {
  return collectOversized(root, sourceRoots(root), limit, filePath =>
    SOURCE_EXTENSION.test(filePath) && !DECLARATION_FILE.test(filePath) && !TEST_FILE.test(filePath))
}

/** 返回 `{ 相对路径: 行数 }`，只含超过上限的测试文件；扫描根目录 `tests/` 与各 `src`。 */
export function measureOversizedTestFiles(root, limit = TEST_FILE_SIZE_LIMIT) {
  return collectOversized(root, [path.join(root, 'tests'), ...sourceRoots(root)], limit, filePath =>
    TEST_FILE.test(filePath))
}

function readBaseline(root) {
  const file = path.join(root, FILE_SIZE_BASELINE_PATH)
  if (!fs.existsSync(file)) return { files: {}, testFiles: {} }
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  return { files: parsed.files ?? {}, testFiles: parsed.testFiles ?? {} }
}

/** 比对当前测量与基线：新增超限、超限文件增长、已缩小或已消除但基线未收紧，均为违规。 */
export function compareFileSize(current, baseline, limit = FILE_SIZE_LIMIT, section = 'files') {
  const violations = []
  const baselineLabel = `${FILE_SIZE_BASELINE_PATH}#${section}`
  for (const [file, lines] of Object.entries(current)) {
    const allowed = baseline[file]
    if (allowed === undefined) {
      violations.push({ file, line: 1, message: `${lines} lines exceeds ${limit}; split the file by responsibility instead of adding it to the baseline` })
    } else if (lines > allowed) {
      violations.push({ file, line: 1, message: `grew from baseline ${allowed} to ${lines} lines; oversized files may only shrink` })
    } else if (lines < allowed) {
      violations.push({ file: baselineLabel, line: 1, message: `${file} shrank to ${lines} (baseline ${allowed}); run node tools/verify-file-size.mjs --update to tighten` })
    }
  }
  for (const file of Object.keys(baseline)) {
    if (current[file] === undefined) {
      violations.push({ file: baselineLabel, line: 1, message: `${file} is no longer oversized or no longer exists; run node tools/verify-file-size.mjs --update to remove it` })
    }
  }
  return violations
}

function measureAll(root) {
  return {
    files: measureOversizedFiles(root),
    testFiles: measureOversizedTestFiles(root),
  }
}

export function scanFileSize(options = {}) {
  const root = options.root ?? process.cwd()
  const current = measureAll(root)
  const baseline = readBaseline(root)
  return {
    current,
    violations: [
      ...compareFileSize(current.files, baseline.files, FILE_SIZE_LIMIT, 'files'),
      ...compareFileSize(current.testFiles, baseline.testFiles, TEST_FILE_SIZE_LIMIT, 'testFiles'),
    ],
  }
}

function baselinePayload(current) {
  return {
    description: `源文件行数超过 ${FILE_SIZE_LIMIT}、测试文件行数超过 ${TEST_FILE_SIZE_LIMIT} 的存量，只允许缩小；拆分完成后用 node tools/verify-file-size.mjs --update 收紧。`,
    limit: FILE_SIZE_LIMIT,
    files: current.files,
    testLimit: TEST_FILE_SIZE_LIMIT,
    testFiles: current.testFiles,
  }
}

function writeBaselineFile(root, payload) {
  fs.writeFileSync(path.join(root, FILE_SIZE_BASELINE_PATH), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

function writeBaseline(root, current) {
  const baseline = readBaseline(root)
  for (const section of ['files', 'testFiles']) {
    for (const [file, lines] of Object.entries(current[section])) {
      if (baseline[section][file] === undefined || lines > baseline[section][file]) {
        throw new Error(`--update can only tighten the baseline: ${file} has ${lines} lines (baseline ${baseline[section][file] ?? 'none'})`)
      }
    }
  }
  writeBaselineFile(root, baselinePayload(current))
}

export function runFileSizeCli(argv = process.argv.slice(2)) {
  const update = argv.includes('--update')
  const init = argv.includes('--init')
  const args = parseCliArgs(argv.filter(arg => arg !== '--update' && arg !== '--init'), { root: process.cwd() })
  if (args.help) {
    console.info('Usage: node tools/verify-file-size.mjs [--root DIR] [--update|--init]')
    return 0
  }

  if (init) {
    const current = measureAll(args.root)
    writeBaselineFile(args.root, baselinePayload(current))
    console.info(`file size baseline initialized: ${Object.keys(current.files).length} source files, ${Object.keys(current.testFiles).length} test files`)
    return 0
  }

  const { current, violations } = scanFileSize({ root: args.root })
  if (update) {
    writeBaseline(args.root, current)
    console.info(`file size baseline updated: ${Object.keys(current.files).length} source files, ${Object.keys(current.testFiles).length} test files`)
    return 0
  }
  if (violations.length > 0) {
    printViolations('File size verification failed', violations)
    return 1
  }

  console.info('File size verification passed.')
  return 0
}

if (isCliEntrypoint(import.meta.url)) {
  process.exitCode = runFileSizeCli()
}
