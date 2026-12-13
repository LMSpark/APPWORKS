/**
 * @module scripts/component-consumers
 * 职责：按组件类型定位源码配置页中的候选引用，供组件变更和停用前复核。
 * 边界：只读工作区与生成清单，动态生成和线上发布需另验。
 * AI用途：用文件摘要和 JSON Pointer 回到原配置核对成员，不输出业务参数值。
 */
import { componentSourceReferences } from './lib/component-source-references'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DtsClassModelBundleLoader } from '@spark-appworks/spark-ai/class-model'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 位置以原文根为基准，保留同名节点的每一次出现。 */
type Reference = {
  pointer: string
  props: string[]
  listeners: string[]
}

/** 自定义面板可在任意属性内嵌节点，匹配结果需结合位置复核。 */
function references(rule: unknown, type: string): Reference[] {
  const found: Reference[] = []
  function visit(value: unknown, pointer: string): void {
    if (value === null || typeof value !== 'object') return
    if (record(value) && value['type'] === type) {
      const props = record(value['props']) ? value['props'] : {}
      const listeners = new Set<string>()
      for (const source of [value, props]) {
        if (record(source['on'])) {
          for (const name of Object.keys(source['on'])) listeners.add(name)
        }
        for (const key of Object.keys(source)) {
          if (/^on[A-Z]/u.test(key)) listeners.add(key)
        }
      }
      found.push({ pointer, props: Object.keys(props).sort(), listeners: [...listeners].sort() })
    }
    for (const [key, child] of Object.entries(value)) {
      visit(child, `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`)
    }
  }
  visit(rule, '')
  return found
}

/** 目录中已移除的类型仍需查引用，扫描出错不能返回零影响。 */
export async function inspectComponentConsumers(root: string, type: string) {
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
    const matches = references(rule, type)
    if (matches.length) pages.push({
      file: file.replaceAll('\\', '/'),
      sha256: createHash('sha256').update(bytes).digest('hex'),
      matches,
    })
  }
  const names = [...new Set(entries.map(entry => entry.component.name).filter(name => name !== undefined))]
  const sources = globSync('src/**/*.{vue,js,ts}', { cwd: root }).filter(file => !file.endsWith('.d.ts')).sort()
  const sourceReferences = []
  const unresolved = []
  for (const file of sources) {
    const bytes = readFileSync(resolve(root, file))
    const locations = componentSourceReferences(file, bytes.toString('utf8'), { type, names })
    if (!locations.length) continue
    const info = { file: file.replaceAll('\\', '/'), sha256: createHash('sha256').update(bytes).digest('hex') }
    const hits = locations.filter(item => item.kind !== 'dynamic')
    const review = locations.filter(item => item.kind === 'dynamic')
    if (hits.length) sourceReferences.push({ ...info, hits })
    if (review.length) unresolved.push({ ...info, review })
  }
  return {
    scope: 'src/**/rule.json + Vue/JS/TS',
    scannedSources: sources.length,
    sourceReferences,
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
  if (process.argv.length !== 3) throw Error('用法：pnpm run inspect:component-consumers <组件类型>')
  const report = await inspectComponentConsumers(process.cwd(), process.argv[2] ?? '')
  console.info(JSON.stringify(report, null, 2))
  if (!report.catalogued) process.exitCode = 1
}
