/**
 * @module scripts/component-consumers
 * 职责：按组件类型定位源码配置页中的候选引用，供组件变更和停用前复核。
 * 边界：只读工作区与生成清单，动态生成和线上发布需另验。
 * AI用途：用文件摘要和 JSON Pointer 回到原配置核对成员，不输出业务参数值。
 */
import { projectsToolbar } from '@spark-appworks/spark-component/runtime'
import { parseVuePagesConfig } from '../src/registries/vue-pages-config'
import { componentSourceReferences, createComponentImportResolver } from './lib/component-source-references'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DtsClassModelBundleLoader } from '@spark-appworks/spark-ai/class-model'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

type Change = { version: string; retire?: never } | { retire: true; version?: string }
type Impact = 'retirement' | 'other-version' | 'unpinned' | 'invalid-requirement' | 'version-match' | 'version-conflict'

/** 对照发布时的精确版本约束。只返回判断，不导出页面属性值或推断实际宿主版本。 */
function assess(props: Record<string, unknown>, change: Change): Impact {
  if (change.retire && change.version === undefined) return 'retirement'
  if (!Object.hasOwn(props, 'requiredComponentVersion')) return 'unpinned'
  const required = props['requiredComponentVersion']
  if (typeof required !== 'string' || required.length === 0 || required.trim() !== required) return 'invalid-requirement'
  if (change.retire) return required === change.version ? 'retirement' : 'other-version'
  return required === change.version ? 'version-match' : 'version-conflict'
}

/** 位置以原文根为基准，保留同名节点的每一次出现。 */
type Reference = {
  impact?: Impact
  pointer: string
  props: string[]
  listeners: string[]
}

/** 自定义面板可在任意属性内嵌节点，匹配结果需结合位置复核。 */
export function componentRuleReferences(rule: unknown, type: string, change?: Change): Reference[] {
  const found: Reference[] = []
  const projected = new Set<string>()
  function visit(value: unknown, pointer: string): void {
    if (value === null || typeof value !== 'object') return
    if (type === 'r-filter' && record(value) && value['type'] === 'r-table'
      && record(value['props']) && record(value['props']['filter'])) projected.add(`${pointer}/props/filter`)
    if (type === 'r-toolbar' && record(value) && typeof value['type'] === 'string' && record(value['props'])) {
      for (const slot of ['toolbar', 'actions']) {
        const area = value['props'][slot]
        if (record(area) && projectsToolbar({type: value['type'], props: value['props']}, slot, area)) projected.add(`${pointer}/props/${slot}`)
      }
    }
    if (record(value) && (projected.has(pointer) || value['type'] === type)) {
      const props = projected.has(pointer) ? value : record(value['props']) ? value['props'] : {}
      const listeners = new Set<string>()
      for (const source of [value, props]) {
        if (record(source['on'])) {
          for (const name of Object.keys(source['on'])) listeners.add(name)
        }
        for (const key of Object.keys(source)) {
          if (/^on[A-Z]/u.test(key)) listeners.add(key)
        }
      }
      found.push({ pointer, ...(change ? { impact: assess(props, change) } : {}), props: Object.keys(props).sort(), listeners: [...listeners].sort() })
    }
    for (const [key, child] of Object.entries(value)) {
      visit(child, `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`)
    }
  }
  visit(rule, '')
  return found
}

/** 目录中已移除的类型仍需查引用，扫描出错不能返回零影响。 */
export async function inspectComponentConsumers(root: string, type: string, change?: Change) {
  if (change?.version !== undefined && (change.version.length === 0 || change.version.trim() !== change.version)) {
    throw Error('需要准确的候选组件版本')
  }
  if (!type.trim() || type !== type.trim()) throw Error('需要准确的组件注册类型')
  const pkg: unknown = JSON.parse(readFileSync(resolve(root, 'packages/spark-component/package.json'), 'utf8'))
  if (!record(pkg) || typeof pkg['version'] !== 'string' || !pkg['version'].trim()) throw Error('组件包缺少版本')
  const loader = new DtsClassModelBundleLoader({
    manifestUrl: pathToFileURL(resolve(root, 'generated/dts-class-model/manifest.json')).href,
    fetchJson: async url => {
      const json: unknown = JSON.parse(await readFile(fileURLToPath(url), 'utf8'))
      return json
    },
  })
  const entries = await loader.listComponentIndexEntries({ type })
  for (const entry of entries) {
    const projection = await loader.ensureSourcePath(entry.sourcePath)
    if (projection.models[entry.className]?.component?.type !== type) throw Error(entry.sourcePath)
  }
  const files = globSync('src/**/rule.json', { cwd: root }).sort()
  if (!files.length) throw Error('未找到源码配置页')
  const pages = []
  for (const file of files) {
    const bytes = readFileSync(resolve(root, file))
    let rule: unknown
    try {
      rule = JSON.parse(bytes.toString('utf8'))
    } catch {
      throw Error(`无法解析页面配置 ${file}`)
    }
    if (!Array.isArray(rule) && !record(rule)) throw Error(`无效页面配置 ${file}`)
    const matches = componentRuleReferences(rule, type, change)
    if (matches.length) pages.push({
      file: file.replaceAll('\\', '/'),
      sha256: createHash('sha256').update(bytes).digest('hex'),
      matches,
    })
  }
  const names = [...new Set(entries.map(entry => entry.component.name).filter(name => name !== undefined))]
  const sources = globSync('src/**/*.{vue,js,ts}', { cwd: root }).filter(file => !file.endsWith('.d.ts')).sort()
  const paths = sources.map(file=>file.replaceAll('\\','/'))
  const known = new Set(paths)
  const registration = readFileSync(resolve(root,'config/navigation/vue-pages.json'))
  const registered = parseVuePagesConfig(JSON.parse(registration.toString('utf8'))).pages
  for (const entry of registered) {
    if (!known.has(entry.source)) throw Error(`登记页面缺少源码 ${entry.source}`)
  }
  const resolveImport = createComponentImportResolver(paths,file=>readFileSync(resolve(root,file),'utf8'))
  type Parent = { file: string; sha256: string; line: number; via: string }
  const parents = new Map<string, Parent[]>()
  const sourceReferences = []
  const unresolved = []
  for (const file of sources) {
    const bytes = readFileSync(resolve(root, file))
    const info = { file: file.replaceAll('\\', '/'), sha256: createHash('sha256').update(bytes).digest('hex') }
    const locations = componentSourceReferences(info.file, bytes.toString('utf8'), {
      type, names, resolveImport,
      onLocalTag(via, line) {
        const edges = parents.get(via) ?? []
        edges.push({ ...info, line, via })
        parents.set(via, edges)
      },
    })
    if (!locations.length) continue
    const hits = locations.filter(item => item.kind !== 'dynamic')
    const review = locations.filter(item => item.kind === 'dynamic')
    if (hits.length) sourceReferences.push({ ...info, hits })
    if (review.length) unresolved.push({ ...info, review })
  }
  // Breadth first, retaining a shortest path per indirect file even in recursive component graphs.
  function trace(roots: ReadonlyArray<{ file: string }>) {
    const reachable = new Set(roots.map(item=>item.file))
    const indirect = new Map<string,Parent>()
    for (const via of reachable) {
      for (const parent of parents.get(via) ?? []) {
        if (reachable.has(parent.file)) continue
        reachable.add(parent.file)
        indirect.set(parent.file,parent)
      }
    }
    return {reachable,indirect}
  }
  const hits = trace(sourceReferences)
  const review = trace(unresolved)
  const indirectReferences = [...hits.indirect.values()]
  // 一份源码可对应多个入口。待核与命中可并存，不能用动态选择推断组件或页面授权。
  function routeEntries(graph:ReturnType<typeof trace>) {
    return registered.filter(page=>graph.reachable.has(page.source)).map(page=>{
      const edge = graph.indirect.get(page.source)
      return {
        path:page.path, scope:page.scope, source:page.source, hidden:page.hidden === true,
        ...(page.identityHost ? {identityHost:page.identityHost} : {}),
        ...(edge ? {kind:'indirect',via:edge.via,line:edge.line} : {kind:'direct'}),
      }
    })
  }
  const vueRegistration = {
    sha256:createHash('sha256').update(registration).digest('hex'),
    scanned:registered.length, consumers:routeEntries(hits), pending:routeEntries(review),
  }
  return {
    ...(change ? {
      change,
      review: {
        affectedPages: pages.filter(page => page.matches.some(item => item.impact === 'retirement'
          || item.impact === 'invalid-requirement' || item.impact === 'version-conflict')).map(page => page.file),
        unpinnedPages: pages.filter(page => page.matches.some(item => item.impact === 'unpinned')).map(page => page.file),
        ...(change.retire && change.version !== undefined ? {
          retiringPages: pages.filter(page => page.matches.some(item => item.impact === 'retirement')).map(page => page.file),
          otherVersionPages: pages.filter(page => page.matches.some(item => item.impact === 'other-version')).map(page => page.file),
        } : {}),
        sourceFiles: sourceReferences.length,
        indirectFiles: indirectReferences.length,
        dynamicFiles: unresolved.length,
      },
    } : {}),
    vueRegistration,
    scope: 'src/**/rule.json + Vue/JS/TS + config/navigation/vue-pages.json',
    scannedSources: sources.length,
    sourceReferences,
    indirectReferences,
    unresolved,
    type,
    packageVersion: pkg['version'],
    catalogued: entries.length > 0,
    definitions: entries.map(({ className, sourcePath }) => ({ className, sourcePath })),
    scanned: files.length,
    pages,
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [type, flag, version, extra] = process.argv.slice(2)
  let change: Change | undefined
  if (flag === '--retire' && version === undefined) change = { retire: true }
  else if (flag === '--retire-version' && version !== undefined && extra === undefined) change = { retire: true, version }
  else if (flag === '--version' && version !== undefined && extra === undefined) change = { version }
  else if (flag !== undefined || !type) throw Error('用法：pnpm run inspect:component-consumers <组件类型> [--retire | --retire-version <停用版本> | --version <候选版本>]')
  const report = await inspectComponentConsumers(process.cwd(), type ?? '', change)
  console.info(JSON.stringify(report, null, 2))
  if (!report.catalogued) process.exitCode = 1
  else if (report.review && (report.review.affectedPages.length || report.review.unpinnedPages.length
    || report.review.sourceFiles || report.review.dynamicFiles)) process.exitCode = 2
}
