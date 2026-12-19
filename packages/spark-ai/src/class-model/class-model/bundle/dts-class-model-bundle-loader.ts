/**
 * @module @spark-appworks/spark-ai:class-model/class-model/bundle/dts-class-model-bundle-loader
 * 职责：根据清单定位并校验分片，按模型引用加载所需声明。
 * 边界：从当前清单解析相对地址，不把内部声明放入公开索引。
 * AI用途：排查模型查找、分片摘要或递归引用加载失败。
 */
import {parseModelJsonSchemaRef} from '../schema/model-json-schema-ref'
import type { JsonSchema } from '@spark-appworks/spark-json-document'
import type {
  DtsTypeDeclarationModel,
  DtsTypeMeta,
  ComponentClassModelLayer,
  ComponentClassModelLevel,
} from '../types'
import { resolveMethodReturnType, visitDtsTypeMeta } from '../declaration/dts-type-meta-ops'
import {
  containsTypeReference,
  declarationAttributes,
  declarationConstructor,
  declarationMethods,
} from '../../declaration-model-shared'
import type {
  DtsClassModelBundleComponentEntry,
  DtsClassModelBundleManifest,
  DtsFileProjectionDocument,
} from './dts-bundle-types'
import type { DtsClassModelSurfaceDocument } from '../dts-surface-types'
import { CLASS_MODEL_EMIT_SOURCE } from './class-model-emit-path'
import { resolveDtsBundleRelativeUrl } from './dts-bundle-url'
import {
  readDtsClassModelBundleManifest,
  readDtsFileProjectionDocument,
} from './read-dts-class-model-bundle-json'
import { createRuntimeApiMetadataFromSurface } from '../dts-surface-to-runtime-api'
import type { AiRuntimeApiMetadataJson } from '../../metadata'

/** 从清单地址解析模型分片，可注入 JSON 读取函数。 */
export type DtsClassModelBundleLoaderOptions = Readonly<{
  /** bundle manifest.json 的 URL，loader 从此文件发现所有 shard 路径。 */
  manifestUrl: string
  /** 自定义 JSON 获取函数；默认使用 fetch + JSON.parse，Node 环境需注入 fs-based 实现。 */
  fetchJson?: (url: string) => Promise<unknown>
}>

/** Component index query；所有字段是 AND 条件，单字段命中走 manifest 倒排索引。 */
export type DtsClassModelComponentQuery = Readonly<{
  /** 精确匹配 component.name，如 RendererTable。 */
  name?: string
  /** 精确匹配 component.type，如 r-table。 */
  type?: string
  /** 精确匹配 component.level，如 table-level / row-level / field-level。 */
  level?: ComponentClassModelLevel
  /** 精确匹配 component.layer，如 data-view-container / row-scope / data-field。 */
  layer?: ComponentClassModelLayer
  /** 精确匹配 component.directory，如 containers/data-views。 */
  directory?: string
}>

/** 按清单加载模型分片和可达引用，管理重载代次与缓存，防止旧请求替换新目录。 */
export class DtsClassModelBundleLoader {
  private generation = 0
  private manifestPromise: Promise<DtsClassModelBundleManifest> | undefined
  private readonly filePromises = new Map<string, Promise<DtsFileProjectionDocument>>()
  private readonly loadedModels = new Map<string, DtsTypeDeclarationModel>()
  /** 同分片私有声明不会出现在清单索引，只能沿该分片的本地引用继续查找。 */
  private readonly shardModels = new WeakMap<DtsTypeDeclarationModel, DtsFileProjectionDocument['models']>()
  private readonly loadedFilePaths = new Set<string>()
  private readonly fetchJson: (url: string) => Promise<unknown>
  private readonly manifestUrl: string
  /** 保存清单 URL 和可选的 JSON 读取函数。初始化或首次查询时才加载清单，分片地址相对该清单解析。 */
  public constructor(options: DtsClassModelBundleLoaderOptions) {
    this.manifestUrl = options.manifestUrl
    this.fetchJson = options.fetchJson ?? defaultFetchJson
  }

    /** 读取或复用模型清单，具体声明分片在后续查询时装载。 */
public async init(): Promise<DtsClassModelBundleManifest> {
    return await this.loadManifest()
  }

    /** 清空已加载 manifest/shard/model 缓存，下次查询重新读取 bundle。 */
public clearCache(): void {
    this.generation++
    this.manifestPromise = undefined
    this.filePromises.clear()
    this.loadedModels.clear()
    this.loadedFilePaths.clear()
  }

    /** 重新读取 manifest，用于编译器更新 generated bundle 后刷新知识。 */
public async reload(): Promise<DtsClassModelBundleManifest> {
    this.clearCache()
    return await this.loadManifest()
  }

    /** 按公开模型名定位清单分片并返回声明，名称缺失或分片不含该模型时抛错。 */
public async ensureClassName(className: string): Promise<DtsTypeDeclarationModel> {
    const generation = this.generation
    const cached = this.loadedModels.get(className)
    if (cached !== undefined) return cached

    const manifest = await this.loadManifest()
    this.assertCurrent(generation)
    const entry = manifest.classIndex[className]
    if (entry === undefined) {
      throw new Error(`DTS class-model bundle has no className "${className}".`)
    }
    await this.ensureSourcePath(entry.sourcePath)
    this.assertCurrent(generation)
    const model = this.loadedModels.get(className)
    if (model === undefined) throw new Error(`DTS file did not provide className "${className}".`)
    return model
  }

    /** 按清单中的源码路径装载分片，合并并发读取，失败后允许重试。 */
public async ensureSourcePath(sourcePath: string): Promise<DtsFileProjectionDocument> {
    const existing = this.filePromises.get(sourcePath)
    if (existing !== undefined) return await existing

    // 在等待清单之前登记整次装配，所有并发读取共用同一份已核验结果。
    const pending = this.loadSourcePath(sourcePath, this.generation)
    this.filePromises.set(sourcePath, pending)
    try {
      return await pending
    } catch (error) {
      if (this.filePromises.get(sourcePath) === pending) this.filePromises.delete(sourcePath)
      throw error
    }
  }

  private assertCurrent(generation: number): void {
    if (generation !== this.generation) throw new Error('Stale DTS bundle request after refresh')
  }

  private async loadSourcePath(sourcePath: string, generation: number): Promise<DtsFileProjectionDocument> {
    const manifest = await this.loadManifest()
    this.assertCurrent(generation)
    const entry = manifest.files[sourcePath]
    if (entry === undefined) {
      throw new Error(`DTS class-model bundle has no sourcePath "${sourcePath}".`)
    }
    const raw = await this.fetchJson(resolveDtsBundleRelativeUrl(this.manifestUrl, entry.file))
    this.assertCurrent(generation)
    const projection = readDtsFileProjectionDocument(raw)
    this.assertCurrent(generation)
    if (projection.sourcePath !== sourcePath) throw new Error(`DTS shard sourcePath mismatch for ${sourcePath}`)
    await this.verifyShard(raw, entry.sha256, sourcePath)
    this.assertCurrent(generation)
    verifyComponentProfiles(manifest, projection)
    this.loadedFilePaths.add(sourcePath)
    for (const [className, model] of Object.entries(projection.models)) {
      // 已登记模型只取清单指定的分片。保留未登记的私有声明供运行时解析局部引用。
      const owner = manifest.classIndex[className]
      if (owner && (owner.sourcePath !== sourcePath || owner.file !== entry.file)) continue
      this.shardModels.set(model, projection.models)
      if (!this.loadedModels.has(className)) this.loadedModels.set(className, model)
    }
    return projection
  }

    /** 从根模型广度优先装载可达声明并按首次访问顺序返回名称，刷新后拒收旧请求。 */
  public async ensureReachableClosure(rootClassName: string): Promise<readonly string[]> {
    const generation = this.generation
    await this.ensureClassName(rootClassName)
    this.assertCurrent(generation)
    const manifest = await this.loadManifest()
    // 本次遍历使用同一版公开索引，保持清单中的原始匹配顺序。
    const classNames = Object.keys(manifest.classIndex)
    const visited = new Set<string>()
    const reachable: string[] = []
    const queue = [rootClassName]
    while (queue.length > 0) {
      const className = queue.shift()
      if (className === undefined || visited.has(className)) continue
      visited.add(className)
      reachable.push(className)
      const model = await this.ensureClassName(className)
      this.assertCurrent(generation)
      for (const linked of listLinkedClassNames({ manifest, classNames, local: this.shardModels.get(model) }, model)) {
        if (!visited.has(linked)) queue.push(linked)
      }
    }
    return reachable
  }

    /** 按 manifest componentIndex 查询组件模型，不扫全量 shard。 */
  public async listComponentIndexEntries(
    query: DtsClassModelComponentQuery = {},
  ): Promise<readonly DtsClassModelBundleComponentEntry[]> {
    const manifest = await this.loadManifest()
    return listManifestComponentEntries(manifest, query)
  }

    /** 按 componentIndex 命中结果加载对应 shard，并返回 className 列表。 */
  public async ensureComponentQuery(
    query: DtsClassModelComponentQuery,
  ): Promise<readonly string[]> {
    const generation = this.generation
    const entries = await this.listComponentIndexEntries(query)
    this.assertCurrent(generation)
    const sourcePaths = new Set(entries.map(entry => entry.sourcePath))
    for (const sourcePath of sourcePaths) {
      await this.ensureSourcePath(sourcePath)
      this.assertCurrent(generation)
    }
    return entries.map(entry => entry.className)
  }

    /**
     * 从已加载的 guide manifest 闭包构建 script 用 runtime API metadata。
     * guide 与 script 共用同一 shard 中的 paramsSchema / returnSchema。
     */
  public async buildRuntimeApiMetadata(rootClassName: string): Promise<AiRuntimeApiMetadataJson> {
    await this.ensureReachableClosure(rootClassName)
    return createRuntimeApiMetadataFromSurface(this.buildLoadedSurface(), rootClassName)
  }

    /** 用当前已装载的模型和源码索引构造投影文档，不发起分片读取。 */
public buildLoadedSurface(configPath = ''): DtsClassModelSurfaceDocument {
    const models: Record<string, DtsTypeDeclarationModel> = {}
    for (const [className, model] of this.loadedModels.entries()) models[className] = model
    const fileIndex: Record<string, readonly string[]> = {}
    for (const sourcePath of this.loadedFilePaths) fileIndex[sourcePath] = []
    return {
      schemaVersion: 1,
      source: CLASS_MODEL_EMIT_SOURCE,
      configPath,
      models,
      fileIndex,
    }
  }

  private async loadManifest(): Promise<DtsClassModelBundleManifest> {
    this.manifestPromise ??= this.fetchJson(this.manifestUrl)
      .then(readDtsClassModelBundleManifest)
      .then(manifest => verifyComponentIndex(manifest, this.manifestUrl))
    const pending = this.manifestPromise
    try {
      const manifest = await pending
      if (this.manifestPromise !== pending) throw new Error('Stale DTS manifest after refresh')
      return manifest
    } catch (error) {
      if (this.manifestPromise === pending) this.manifestPromise = undefined
      throw error
    }
  }

  /** 同路径的分片也可能来自旧发布。整份内容匹配后才能向模型和局部引用缓存交付。 */
  private async verifyShard(raw: unknown, expected: string, sourcePath: string): Promise<void> {
    if (!('subtle' in globalThis.crypto)) throw new Error('ClassModel 分片核验需要支持 Web Crypto 的安全上下文')
    const bytes = new TextEncoder().encode(JSON.stringify(raw))
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
    const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    if (actual !== expected) throw new Error(`DTS shard sha256 mismatch for ${sourcePath}`)
  }
}

type SchemaSource = Readonly<{
  manifest: DtsClassModelBundleManifest
  classNames: readonly string[]
  local: DtsFileProjectionDocument['models'] | undefined
}>

function listLinkedClassNames(source: SchemaSource, model: DtsTypeDeclarationModel): readonly string[] {
  const linked = new Set<string>()
  collectFromSchema(source, linked, model.jsonSchema)
  const constructorMeta = declarationConstructor(model)
  if (constructorMeta !== undefined) {
    collectFromTypeText(source.classNames, linked, constructorMeta.signatureText)
    for (const parameter of constructorMeta.parameters ?? []) {
      collectFromDtsType(source, linked, parameter.type)
    }
    if (constructorMeta.paramsSchema !== undefined) {
      for (const schema of Object.values(constructorMeta.paramsSchema.properties ?? {})) {
        collectFromSchema(source, linked, schema)
      }
    }
  }
  for (const attribute of declarationAttributes(model)) collectFromSchema(source, linked, attribute.schema ?? true)
  for (const method of declarationMethods(model)) {
    collectFromTypeText(source.classNames, linked, method.signatureText)
    for (const parameter of method.parameters ?? []) {
      collectFromDtsType(source, linked, parameter.type)
    }
    collectFromDtsType(source, linked, resolveMethodReturnType(method))
    collectFromSchema(source, linked, method.returnSchema)
    if (method.paramsSchema !== undefined) {
      for (const schema of Object.values(method.paramsSchema.properties ?? {})) {
        collectFromSchema(source, linked, schema)
      }
    }
  }
  return [...linked]
}

const componentBuckets = [
  ['name', 'byName'], ['type', 'byType'], ['level', 'byLevel'], ['layer', 'byLayer'], ['directory', 'byDirectory'],
] as const

/** 清单只验一次。倒排索引既不能漏掉登记项，也不能把另一组件列为候选。 */
function verifyComponentIndex(manifest: DtsClassModelBundleManifest, manifestUrl: string): DtsClassModelBundleManifest {
  const index = manifest.componentIndex
  if (!index) return manifest
  for (const [name, entry] of Object.entries(index.entries)) {
    const owner = manifest.classIndex[name]
    const file = manifest.files[entry.sourcePath]
    if (file) resolveDtsBundleRelativeUrl(manifestUrl, file.file)
    if (entry.className !== name || owner?.sourcePath !== entry.sourcePath || owner.file !== entry.file
      || file?.file !== entry.file || file.module.sourcePath !== entry.sourcePath || !file.module.symbols.includes(name)) {
      throw new Error(`DTS component index owner mismatch: ${name}`)
    }
  }
  for (const [field, bucket] of componentBuckets) {
    const buckets = index[bucket]
    const seen = new Set<string>()
    for (const [value, names] of Object.entries(buckets)) {
      for (const name of names) {
        if (seen.has(name) || !Object.hasOwn(index.entries, name) || index.entries[name]?.component[field] !== value) {
          throw new Error(`DTS component index mismatch: ${field}.${value} / ${name}`)
        }
        seen.add(name)
      }
    }
    for (const entry of Object.values(index.entries)) {
      if (entry.component[field] && !seen.has(entry.className)) {
        throw new Error(`DTS component index missing ${field} / ${entry.className}`)
      }
    }
  }
  return manifest
}

/** 分片摘要只证明内容未变，装载前还要对照同一来源登记的组件身份。 */
function verifyComponentProfiles(manifest: DtsClassModelBundleManifest, projection: DtsFileProjectionDocument): void {
  const index = manifest.componentIndex
  if (!index) return
  const source = projection.sourcePath
  for (const name of manifest.files[source]?.module.symbols ?? []) {
    if (manifest.classIndex[name]?.sourcePath !== source) continue
    const expected = index.entries[name]?.component
    const actual = projection.models[name]?.component
    if ((expected !== undefined && !actual) || componentBuckets.some(([field]) => expected?.[field] !== actual?.[field])) {
      throw new Error(`DTS component profile mismatch: ${source} / ${name}`)
    }
  }
}

function listManifestComponentEntries(
  manifest: DtsClassModelBundleManifest,
  query: DtsClassModelComponentQuery,
): readonly DtsClassModelBundleComponentEntry[] {
  const componentIndex = manifest.componentIndex
  if (componentIndex === undefined) return []
  const classNames = candidateComponentClassNames(componentIndex, query)
  return classNames
    .map(className => componentIndex.entries[className])
    .filter((entry): entry is DtsClassModelBundleComponentEntry =>
      entry !== undefined && componentEntryMatchesQuery(entry, query)
    )
}

function candidateComponentClassNames(
  componentIndex: NonNullable<DtsClassModelBundleManifest['componentIndex']>,
  query: DtsClassModelComponentQuery,
): readonly string[] {
  const buckets: Array<readonly string[]> = []
  for (const [field, bucket] of componentBuckets) {
    const key = query[field]
    if (key !== undefined) buckets.push(componentIndex[bucket][key] ?? [])
  }
  if (buckets.length === 0) return Object.keys(componentIndex.entries)
  return intersectClassNameBuckets(buckets)
}

function intersectClassNameBuckets(buckets: ReadonlyArray<readonly string[]>): readonly string[] {
  const [first, ...rest] = [...buckets].sort((left, right) => left.length - right.length)
  if (first === undefined) return []
  const remaining = rest.map(bucket => new Set(bucket))
  return first.filter(className => remaining.every(bucket => bucket.has(className)))
}

function componentEntryMatchesQuery(
  entry: DtsClassModelBundleComponentEntry,
  query: DtsClassModelComponentQuery,
): boolean {
  return componentBuckets.every(([field]) => query[field] === undefined || entry.component[field] === query[field])
}

function collectFromDtsType(
  source: SchemaSource,
  linked: Set<string>,
  typeMeta: DtsTypeMeta | undefined,
): void {
  visitDtsTypeMeta(typeMeta, (node) => {
    if (node.type !== 'reference' || node.refersToTypeParameter === true) return
    if (source.manifest.classIndex[node.name] !== undefined) {
      linked.add(node.name)
      return
    }
    collectFromTypeText(source.classNames, linked, node.name)
  })
}

function collectFromTypeText(
  classNames: readonly string[],
  linked: Set<string>,
  typeText: string | undefined,
): void {
  if (typeText === undefined) return
  for (const className of classNames) {
    if (containsTypeReference(typeText, className)) linked.add(className)
  }
}

function collectFromSchema(
  source: SchemaSource,
  linked: Set<string>,
  schema: JsonSchema | undefined,
): void {
  if (schema === undefined || schema === true || schema === false || typeof schema !== 'object') return
  if (typeof schema.$ref === 'string') {
    const name = parseModelJsonSchemaRef(schema.$ref)
    if (name && (Object.hasOwn(source.manifest.classIndex, name)
      || (schema.$ref.startsWith('#') && source.local && Object.hasOwn(source.local, name)))) linked.add(name)
  }
  if (typeof schema.title === 'string') collectFromTypeText(source.classNames, linked, schema.title)
  if (schema.items !== undefined) collectFromSchema(source, linked, schema.items)
  if (schema.additionalProperties !== undefined) collectFromSchema(source, linked, schema.additionalProperties)
  for (const child of schema.prefixItems ?? []) collectFromSchema(source, linked, child)
  for (const child of Object.values(schema.properties ?? {})) collectFromSchema(source, linked, child)
  for (const child of schema.anyOf ?? []) collectFromSchema(source, linked, child)
  for (const child of schema.oneOf ?? []) collectFromSchema(source, linked, child)
  for (const child of schema.allOf ?? []) collectFromSchema(source, linked, child)
}

async function defaultFetchJson(url: string): Promise<unknown> {
  // 清单和分片可以原址发布，重新读取时要求浏览器先验证缓存版本。
  const response = await fetch(url, {cache: 'no-cache'})
  if (!response.ok) {
    throw new Error(`Failed to load DTS class-model JSON: ${url} ${String(response.status)}`)
  }
  return await response.json()
}
