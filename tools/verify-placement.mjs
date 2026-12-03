import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {
  collectModuleReferences,
  forEachParsedSource,
  isCliEntrypoint,
  parseCliArgs,
  printViolations,
  relativePath,
  toPosixPath,
  walkFiles,
} from './verifier-common.mjs'

/**
 * 代码归属门禁。归属地图见 docs/architecture/code-placement.md。
 *
 * 零容忍规则（无基线）：
 * - `src/views` 顶层目录必须 kebab-case，参考仓遗留目录登记在 VIEWS_ROOT_EXEMPTIONS；
 * - `src/services` 不得导入 `src/views`；
 * - 业务域领域层（DOMAIN_LAYER_DIRECTORIES）不得导入 `src/platform-adapters` 与本域以外的 views；
 * - 已迁出目录（RETIRED_DIRECTORIES）不得重新出现。
 *
 * 棘轮规则（存量登记在 tools/placement-baseline.json，只允许缩小）：
 * - 目录深度（相对各自的 src 根）不得超过 DIRECTORY_DEPTH_LIMIT；
 * - 单目录直接源文件数不得超过 DIRECTORY_FILE_LIMIT；
 * - `src/views` 不得直接导入 `src/platform-adapters/api`，应经 `resources` 层或 `services`；
 * - 包内测试必须位于 `packages/<包>/src/tests/**`。
 */
export const PLACEMENT_BASELINE_PATH = 'tools/placement-baseline.json'
export const DIRECTORY_DEPTH_LIMIT = 8
export const DIRECTORY_FILE_LIMIT = 20
export const VIEWS_ROOT_EXEMPTIONS = new Set(['DataBaseManage', 'FileDataManager'])
/** 业务域领域层：只依赖 `services` 与包，不得导入 `platform-adapters` 或本域以外的 views。 */
export const DOMAIN_LAYER_DIRECTORIES = ['src/views/features/application/smart-bid/domain']
/** 已迁出的目录：不得重新出现。 */
export const RETIRED_DIRECTORIES = [
  { path: 'src/services/smart-bid', message: 'smart-bid domain logic lives in src/views/features/application/smart-bid/domain; do not recreate src/services/smart-bid' },
]

const RATCHET_RULES = ['directoryDepth', 'directoryFiles', 'viewsApiImports', 'packageTestLocation']
const SKIPPED_DIRECTORIES = new Set(['node_modules', 'dist', 'generated', '.git'])
const SOURCE_FILE = /\.(?:ts|vue|js|mjs)$/u
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]s$/u
const DECLARATION_FILE = /\.d\.ts$/u
const KEBAB_CASE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u

function isExcluded(filePath) {
  return filePath.split(path.sep).some(segment => SKIPPED_DIRECTORIES.has(segment))
}

function sourceRoots(root) {
  const roots = [{ owner: 'src', directory: path.join(root, 'src') }]
  const packagesDir = path.join(root, 'packages')
  if (fs.existsSync(packagesDir)) {
    for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) roots.push({ owner: `packages/${entry.name}`, directory: path.join(packagesDir, entry.name, 'src') })
    }
  }
  return roots.filter(item => fs.existsSync(item.directory))
}

function sortedObject(source) {
  return Object.fromEntries(Object.entries(source).sort(([left], [right]) => left.localeCompare(right)))
}

/** 目录深度与单目录源文件数；key 为相对仓根的目录路径。 */
function measureDirectories(root) {
  const depth = {}
  const files = {}
  for (const { directory } of sourceRoots(root)) {
    const visit = (current) => {
      let sourceFileCount = 0
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (!SKIPPED_DIRECTORIES.has(entry.name)) visit(path.join(current, entry.name))
        } else if (entry.isFile() && SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name) && !DECLARATION_FILE.test(entry.name)) {
          sourceFileCount += 1
        }
      }
      const rel = relativePath(root, current)
      const segments = toPosixPath(path.relative(directory, current)).split('/').filter(Boolean).length
      if (segments > DIRECTORY_DEPTH_LIMIT) depth[rel] = segments
      if (sourceFileCount > DIRECTORY_FILE_LIMIT) files[rel] = sourceFileCount
    }
    visit(directory)
  }
  return { depth: sortedObject(depth), files: sortedObject(files) }
}

function resolveImportTarget(root, importerPath, specifier) {
  if (specifier.startsWith('@/')) return toPosixPath(path.join('src', specifier.slice(2)))
  if (specifier.startsWith('.')) return relativePath(root, path.resolve(path.dirname(importerPath), specifier))
  return null
}

function isWithin(target, directory) {
  return target === directory || target.startsWith(`${directory}/`)
}

/** 扫描 `src` 下的导入边：views 直连 api（棘轮）、services 导入 views（零容忍）。 */
function measureImportEdges(root) {
  const viewsApiImports = {}
  const hardImportViolations = []
  const srcDir = path.join(root, 'src')
  for (const filePath of walkFiles(srcDir, { exclude: isExcluded })) {
    const rel = relativePath(root, filePath)
    const inViews = isWithin(rel, 'src/views')
    const inServices = isWithin(rel, 'src/services')
    if (!inViews && !inServices) continue
    forEachParsedSource(filePath, root, ({ file, sourceFile, lineOffset }) => {
      for (const { specifier, node } of collectModuleReferences(sourceFile)) {
        const target = resolveImportTarget(root, filePath, specifier)
        if (target === null) continue
        if (inViews && isWithin(target, 'src/platform-adapters/api')) {
          viewsApiImports[file] = (viewsApiImports[file] ?? 0) + 1
        }
        const line = () => sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1 + lineOffset
        if (inServices && isWithin(target, 'src/views')) {
          hardImportViolations.push({ file, line: line(), message: `src/services must not import src/views: ${target}` })
        }
        const domain = DOMAIN_LAYER_DIRECTORIES.find(directory => isWithin(rel, directory))
        if (domain !== undefined) {
          if (isWithin(target, 'src/platform-adapters')) {
            hardImportViolations.push({ file, line: line(), message: `${domain} must not import src/platform-adapters: ${target}` })
          } else if (isWithin(target, 'src/views') && !isWithin(target, domain)) {
            hardImportViolations.push({ file, line: line(), message: `${domain} must not import views outside the domain layer: ${target}` })
          }
        }
      }
    })
  }
  return { viewsApiImports: sortedObject(viewsApiImports), hardImportViolations }
}

function measureRetiredDirectories(root) {
  return RETIRED_DIRECTORIES
    .filter(({ path: retired }) => fs.existsSync(path.join(root, retired)))
    .map(({ path: retired, message }) => ({ file: retired, line: 1, message }))
}

function measureViewsRoots(root) {
  const viewsDir = path.join(root, 'src', 'views')
  if (!fs.existsSync(viewsDir)) return []
  const violations = []
  for (const entry of fs.readdirSync(viewsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || VIEWS_ROOT_EXEMPTIONS.has(entry.name) || KEBAB_CASE.test(entry.name)) continue
    violations.push({
      file: `src/views/${entry.name}`,
      line: 1,
      message: 'src/views top-level directory must be kebab-case; reference-repo legacy roots are registered in VIEWS_ROOT_EXEMPTIONS',
    })
  }
  return violations
}

/** 包内测试位置：不在 `packages/<包>/src/tests/**` 的 `*.test.*` 文件。 */
function measurePackageTests(root) {
  const misplaced = {}
  const packagesDir = path.join(root, 'packages')
  if (!fs.existsSync(packagesDir)) return misplaced
  for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const packageDir = path.join(packagesDir, entry.name)
    const testRoot = `packages/${entry.name}/src/tests`
    const visit = (current) => {
      for (const child of fs.readdirSync(current, { withFileTypes: true })) {
        const childPath = path.join(current, child.name)
        if (child.isDirectory()) {
          if (!SKIPPED_DIRECTORIES.has(child.name)) visit(childPath)
        } else if (child.isFile() && TEST_FILE.test(child.name)) {
          const rel = relativePath(root, childPath)
          if (!isWithin(rel, testRoot)) misplaced[rel] = 1
        }
      }
    }
    visit(packageDir)
  }
  return sortedObject(misplaced)
}

/** 当前测量；棘轮规则按规则名分组，零容忍违规单独返回。 */
export function measurePlacement(root) {
  const directories = measureDirectories(root)
  const edges = measureImportEdges(root)
  return {
    ratchet: {
      directoryDepth: directories.depth,
      directoryFiles: directories.files,
      viewsApiImports: edges.viewsApiImports,
      packageTestLocation: measurePackageTests(root),
    },
    hard: [...measureViewsRoots(root), ...edges.hardImportViolations, ...measureRetiredDirectories(root)],
  }
}

const RULE_MESSAGES = {
  directoryDepth: (file, value) => `directory depth ${value} exceeds ${DIRECTORY_DEPTH_LIMIT}; flatten ${file} instead of adding it to the baseline`,
  directoryFiles: (file, value) => `${value} source files in one directory exceeds ${DIRECTORY_FILE_LIMIT}; group ${file} by responsibility instead of adding it to the baseline`,
  viewsApiImports: (file, value) => `${file} imports src/platform-adapters/api directly ${value} time(s); go through the resources layer or services`,
  packageTestLocation: file => `${file} must live under packages/<package>/src/tests`,
}

export function readPlacementBaseline(root) {
  const file = path.join(root, PLACEMENT_BASELINE_PATH)
  if (!fs.existsSync(file)) return Object.fromEntries(RATCHET_RULES.map(rule => [rule, {}]))
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  return Object.fromEntries(RATCHET_RULES.map(rule => [rule, parsed.rules?.[rule] ?? {}]))
}

/** 比对：新增、增长、已缩小或已消除但基线未收紧，均为违规。 */
export function comparePlacement(current, baseline) {
  const violations = []
  for (const rule of RATCHET_RULES) {
    for (const [file, value] of Object.entries(current[rule])) {
      const allowed = baseline[rule][file]
      if (allowed === undefined) {
        violations.push({ file, line: 1, message: `[${rule}] ${RULE_MESSAGES[rule](file, value)}` })
      } else if (value > allowed) {
        violations.push({ file, line: 1, message: `[${rule}] grew from baseline ${allowed} to ${value}; placement debt may only shrink` })
      } else if (value < allowed) {
        violations.push({ file: PLACEMENT_BASELINE_PATH, line: 1, message: `[${rule}] ${file} shrank to ${value} (baseline ${allowed}); run node tools/verify-placement.mjs --update to tighten` })
      }
    }
    for (const file of Object.keys(baseline[rule])) {
      if (current[rule][file] === undefined) {
        violations.push({ file: PLACEMENT_BASELINE_PATH, line: 1, message: `[${rule}] ${file} is resolved or gone; run node tools/verify-placement.mjs --update to remove it` })
      }
    }
  }
  return violations
}

export function scanPlacement(options = {}) {
  const root = options.root ?? process.cwd()
  const { ratchet, hard } = measurePlacement(root)
  return { current: ratchet, violations: [...hard, ...comparePlacement(ratchet, readPlacementBaseline(root))] }
}

function writeBaseline(root, current, { allowGrowth }) {
  const baseline = readPlacementBaseline(root)
  if (!allowGrowth) {
    for (const rule of RATCHET_RULES) {
      for (const [file, value] of Object.entries(current[rule])) {
        if (baseline[rule][file] === undefined || value > baseline[rule][file]) {
          throw new Error(`--update can only tighten the baseline: [${rule}] ${file} is ${value} (baseline ${baseline[rule][file] ?? 'none'})`)
        }
      }
    }
  }
  const payload = {
    description: `代码归属存量，只允许缩小；规则见 docs/architecture/code-placement.md。目录深度上限 ${DIRECTORY_DEPTH_LIMIT}，单目录源文件上限 ${DIRECTORY_FILE_LIMIT}。整理完成后用 node tools/verify-placement.mjs --update 收紧。`,
    rules: Object.fromEntries(RATCHET_RULES.map(rule => [rule, current[rule]])),
  }
  fs.writeFileSync(path.join(root, PLACEMENT_BASELINE_PATH), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

export function runPlacementCli(argv = process.argv.slice(2)) {
  const update = argv.includes('--update')
  const init = argv.includes('--init')
  const args = parseCliArgs(argv.filter(arg => arg !== '--update' && arg !== '--init'), { root: process.cwd() })
  if (args.help) {
    console.info('Usage: node tools/verify-placement.mjs [--root DIR] [--update|--init]')
    return 0
  }

  if (init) {
    const { ratchet, hard } = measurePlacement(args.root)
    if (hard.length > 0) {
      printViolations('Placement verification failed', hard)
      return 1
    }
    writeBaseline(args.root, ratchet, { allowGrowth: true })
    console.info('placement baseline initialized')
    return 0
  }

  const { current, violations } = scanPlacement({ root: args.root })
  if (update) {
    writeBaseline(args.root, current, { allowGrowth: false })
    console.info('placement baseline updated')
    return 0
  }
  if (violations.length > 0) {
    printViolations('Placement verification failed', violations)
    return 1
  }
  console.info('Placement verification passed.')
  return 0
}

if (isCliEntrypoint(import.meta.url)) {
  process.exitCode = runPlacementCli()
}
