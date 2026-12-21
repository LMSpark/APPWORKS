/**
 * @module @spark-appworks/spark-ai:class-model/knowledge/dts-bundle-class-model-knowledge-service
 * 职责：维护 DTS DtsTypeDeclarationModel 知识链路中的 dts-bundle-class-model-knowledge-service 能力，围绕 DtsBundleClassModelKnowledgeServiceOptions、DtsBundleClassModelKnowledgeService 提供声明投影、协议读取、知识查询或运行时适配。
 * 边界：只服务 .d.ts => JSON => guide 的知识索引链路，不直接执行业务页面逻辑。
 * AI用途：当需要判断 DtsTypeDeclarationModel 在 class-model/knowledge/dts-bundle-class-model-knowledge-service 这一段如何生成、加载或投影时，用本模块定位职责。
 */
import type { DtsClassModelSurfaceDocument } from '../class-model/dts-surface-types'
import type { DtsTypeDeclarationModel } from '../class-model/types'
import { declarationAttributes, declarationMethods } from '../declaration-model-shared'
import type { JsonValue } from '@spark-appworks/spark-json-document'
import { DtsClassModelBundleLoader, type DtsClassModelComponentQuery } from '../class-model/bundle/dts-class-model-bundle-loader'
import {
  ClassModelKnowledgeService,
  knowledgeDeclarationRelations,
  querySurfaceKnowledge,
  type ClassModelAttributeGuideInput,
  type ClassModelKnowledgeProvider,
  type ClassModelKnowledgeQueryInput,
  type ClassModelMethodGuideInput,
  type ClassModelModelGuideInput,
} from './class-model-knowledge-service'

/** 刷新知识包时给出根模型，并可指定本次请求触发刷新的目标模型。 */
export type DtsBundleClassModelKnowledgeRefreshInput = Readonly<{
  /** 知识闭包的根 className，决定可达模型范围。 */
  rootClassName: string
  /** 触发刷新的目标 className；按需增量编译时使用。 */
  requestedClassName?: string
}>

/** 决定是否刷新知识包，可停用刷新、仅首次装载前刷新或每次刷新。 */
export type DtsBundleClassModelKnowledgeRefreshPolicy =
  | 'never'
  | 'before-first-load'
  | 'always'

/** 按根模型和可选的目标模型异步更新知识包，调用方等待刷新完成。 */
export type DtsBundleClassModelKnowledgeRefreshFunction = (
  input: DtsBundleClassModelKnowledgeRefreshInput,
) => Promise<void>

/** 指定分片加载器和知识查询的根模型，可配置刷新回调及其触发时机。 */
export type DtsBundleClassModelKnowledgeServiceOptions = Readonly<{
  /** bundle shard 加载器，负责 manifest 与按需拉取。 */
  loader: DtsClassModelBundleLoader
  /** 知识闭包的根 className。 */
  rootClassName: string
  /** 外部 bundle 刷新钩子，在 reload 前触发重新编译。 */
  refreshBundle?: DtsBundleClassModelKnowledgeRefreshFunction
  /** bundle 刷新策略：never / before-first-load / always。 */
  refreshPolicy?: DtsBundleClassModelKnowledgeRefreshPolicy
}>

/** 按清单地址和根模型创建知识提供方，可定制 JSON 读取与刷新策略。 */
export type CreateDtsBundleClassModelKnowledgeProviderOptions = Readonly<{
  /** manifest.json 的 URL，loader 入口。 */
  dtsClassModelManifestUrl: string
  /** 知识闭包的根 className。 */
  rootClassName: string
  /** 自定义 JSON fetch；默认使用 fetch。 */
  fetchJson?: (url: string) => Promise<unknown>
  /** 外部 bundle 刷新钩子，在 reload 前触发重新编译。 */
  refreshBundle?: DtsBundleClassModelKnowledgeRefreshFunction
  /** bundle 刷新策略：never / before-first-load / always。 */
  refreshPolicy?: DtsBundleClassModelKnowledgeRefreshPolicy
}>

export function createDtsBundleClassModelKnowledgeProvider(
  options: CreateDtsBundleClassModelKnowledgeProviderOptions,
): DtsBundleClassModelKnowledgeService {
  const dtsClassModelManifestUrl = normalizeRequiredText(
    options.dtsClassModelManifestUrl,
    'dtsClassModelManifestUrl',
  )
  const rootClassName = normalizeRequiredText(options.rootClassName, 'rootClassName')
  const loader = new DtsClassModelBundleLoader({
    manifestUrl: dtsClassModelManifestUrl,
    ...(options.fetchJson === undefined ? {} : { fetchJson: options.fetchJson }),
  })
  return new DtsBundleClassModelKnowledgeService({
    loader,
    rootClassName,
    ...(options.refreshBundle === undefined ? {} : { refreshBundle: options.refreshBundle }),
    ...(options.refreshPolicy === undefined ? {} : { refreshPolicy: options.refreshPolicy }),
  })
}

/** 根据请求的模型名装载声明包及其引用，合并并发刷新后委托知识服务生成指南。 */
export class DtsBundleClassModelKnowledgeService implements ClassModelKnowledgeProvider {
  private refreshPromise?: Promise<void>

    /** 保留清单装载选项，按后续知识查询的目标加载声明。 */
public constructor(private readonly options: DtsBundleClassModelKnowledgeServiceOptions) {}

    /** 初始化 manifest，保持动态加载入口 fail-fast。 */
public async init(): Promise<void> {
    await this.refreshForInput(undefined)
    await this.options.loader.init()
  }

    /** 触发外部编译/刷新钩子，并重新读取 manifest/shard。 */
public async refresh(requestedClassName?: string): Promise<void> {
    const refreshBundle = this.options.refreshBundle
    if (refreshBundle !== undefined) {
      await refreshBundle({
        rootClassName: this.options.rootClassName,
        ...(requestedClassName === undefined ? {} : { requestedClassName }),
      })
    }
    await this.options.loader.reload()
  }

  /** 按原始声明确定可达模型，成员列表和关键词检索使用同一组公开组件成员。 */
  public async query(input: ClassModelKnowledgeQueryInput): Promise<JsonValue> {
    const reachable = await this.loadForInput(input.kind)
    const componentQuery = componentQueryFromKnowledgeInput(input)
    const matches = componentQuery === undefined ? reachable : await this.options.loader.ensureComponentQuery(componentQuery)
    const kinds = input.kind === undefined ? matches : [input.kind]
    const surface = await this.projectSurface(input.includeMembers || input.keyword !== undefined ? kinds : [])
    return querySurfaceKnowledge({ surface, rootClassName: this.options.rootClassName }, input, reachable)
  }

    /** 加载目标模型对应的分片后，返回该模型的用途和成员指南。 */
public async modelGuide(input: ClassModelModelGuideInput): Promise<string> {
    await this.loadForInput(input.kind)
    return (await this.delegate([input.kind])).modelGuide(input)
  }

    /** 按模型标识加载声明，再查指定属性的类型和约束。 */
public async attributeGuide(input: ClassModelAttributeGuideInput): Promise<string> {
    await this.loadForInput(input.kind)
    return (await this.delegate([input.kind])).attributeGuide(input)
  }

    /** 按模型标识加载声明，再查指定方法的签名和调用说明。 */
public async methodGuide(input: ClassModelMethodGuideInput): Promise<string> {
    await this.loadForInput(input.kind)
    return (await this.delegate([input.kind])).methodGuide(input)
  }

  private async loadForInput(className: string | undefined): Promise<readonly string[]> {
    await this.refreshForInput(className)
    const reachable = await this.options.loader.ensureReachableClosure(this.options.rootClassName)
    if (className !== undefined) await this.options.loader.ensureClassName(className)
    return reachable
  }

  private async refreshForInput(className: string | undefined): Promise<void> {
    const policy = this.options.refreshPolicy ?? 'never'
    if (policy === 'never') return
    if (policy === 'before-first-load') {
      this.refreshPromise ??= this.refresh(className)
      await this.refreshPromise
      return
    }
    await this.refresh(className)
  }

  private async delegate(kinds: readonly string[]): Promise<ClassModelKnowledgeService> {
    return new ClassModelKnowledgeService({
      surface: await this.projectSurface(kinds),
      rootClassName: this.options.rootClassName,
    })
  }

  /** 仅为本次选中的组件合成指南，避免把组合结果写回原始声明或脚本 API。 */
  private async projectSurface(kinds: readonly string[]): Promise<DtsClassModelSurfaceDocument> {
    const { loader } = this.options
    const manifest = await loader.init()
    const duplicates = new Set(manifest.duplicates?.map(item => item.className))
    const projected: Record<string, DtsTypeDeclarationModel> = {}
    for (const kind of kinds) {
      if (manifest.componentIndex?.entries[kind] === undefined) continue
      const model = await loader.ensureClassName(kind)
      if (model.declarationKind !== 'typeAlias') continue
      const sources = new Set<DtsTypeDeclarationModel>()
      const visited = new Set([kind])
      for (const current of visited) {
        const source = current === kind ? model : await loader.ensureClassName(current)
        const edges = knowledgeDeclarationRelations(source)
        // 纯命名组合的 members 是从它的来源推导出的缓存。再计一次会把同一声明误判成重名，
        // 还会把已投影为方法的回调再次作为属性公开。含自身声明的类型仍提供自己的成员。
        let derived = source.declarationKind === 'typeAlias' && edges.length > 0
        for (const edge of edges) {
          const name = edge.targetName
          if (name === undefined || duplicates.has(name) || !Object.hasOwn(manifest.classIndex, name)
            || (edge.kind !== 'intersection' && edge.kind !== 'alias' && edge.kind !== 'extends')
            || (edge.typeText !== name && !(edge.typeText.startsWith(`${name}<`) && edge.typeText.endsWith('>')))) {
            derived = false
            continue
          }
          visited.add(name)
        }
        if (!derived) sources.add(source)
      }
      const attributes = componentMembers(model, sources, declarationAttributes)
      const methods = componentMembers(model, sources, declarationMethods)
      projected[kind] = { ...model, typeAlias: { ...model.typeAlias, members: { attributes, methods } } }
    }
    const surface = loader.buildLoadedSurface()
    return { ...surface, models: { ...surface.models, ...projected } }
  }
}

function normalizeRequiredText(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`DTS DtsTypeDeclarationModel knowledge requires ${field}.`)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    throw new Error(`DTS DtsTypeDeclarationModel knowledge requires ${field}.`)
  }
  return trimmed
}

/** 当前声明优先，多个基类同名且未显式覆盖时不推断可用成员。 */
function componentMembers<T extends { name: string; jsdoc: string }>(
  direct: DtsTypeDeclarationModel,
  sources: ReadonlySet<DtsTypeDeclarationModel>,
  read: (source: DtsTypeDeclarationModel) => readonly T[],
): readonly T[] {
  const own = sources.has(direct) ? read(direct).filter(member => !member.jsdoc.includes('@internal')) : []
  const names = new Set(own.map(member => member.name))
  const inherited = new Map<string, T | undefined>()
  for (const source of sources) {
    if (source === direct) continue
    for (const member of read(source)) {
      if (!names.has(member.name) && !member.jsdoc.includes('@internal')) inherited.set(member.name, inherited.has(member.name) ? undefined : member)
    }
  }
  return [...own, ...Array.from(inherited.values()).filter((member): member is T => member !== undefined)]
}

function componentQueryFromKnowledgeInput(
  input: ClassModelKnowledgeQueryInput,
): DtsClassModelComponentQuery | undefined {
  const query: DtsClassModelComponentQuery = {
    ...(input.componentName === undefined ? {} : { name: input.componentName }),
    ...(input.componentType === undefined ? {} : { type: input.componentType }),
    ...(input.componentLevel === undefined ? {} : { level: input.componentLevel }),
    ...(input.componentLayer === undefined ? {} : { layer: input.componentLayer }),
    ...(input.componentDirectory === undefined ? {} : { directory: input.componentDirectory }),
  }
  return Object.keys(query).length === 0 ? undefined : query
}
