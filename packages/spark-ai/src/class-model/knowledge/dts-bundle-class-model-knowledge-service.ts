/**
 * @module @spark-appworks/spark-ai:class-model/knowledge/dts-bundle-class-model-knowledge-service
 * 职责：维护 DTS DtsTypeDeclarationModel 知识链路中的 dts-bundle-class-model-knowledge-service 能力，围绕 DtsBundleClassModelKnowledgeServiceOptions、DtsBundleClassModelKnowledgeService 提供声明投影、协议读取、知识查询或运行时适配。
 * 边界：只服务 .d.ts => JSON => guide 的知识索引链路，不直接执行业务页面逻辑。
 * AI用途：当需要判断 DtsTypeDeclarationModel 在 class-model/knowledge/dts-bundle-class-model-knowledge-service 这一段如何生成、加载或投影时，用本模块定位职责。
 */
import type { DtsTypeDeclarationModel } from '../class-model/types'
import { declarationAttributes, declarationMethods } from '../declaration-model-shared'
import type { JsonValue } from '@spark-appworks/spark-json-document'
import { DtsClassModelBundleLoader, type DtsClassModelComponentQuery } from '../class-model/bundle/dts-class-model-bundle-loader'
import {
  ClassModelKnowledgeService,
  knowledgeDeclarationRelations,
  type ClassModelAttributeGuideInput,
  type ClassModelKnowledgeProvider,
  type ClassModelKnowledgeQueryInput,
  type ClassModelMethodGuideInput,
  type ClassModelModelGuideInput,
} from './class-model-knowledge-service'

/** Dts Bundle Class Model Knowledge Service Options 的调用配置。 */
export type DtsBundleClassModelKnowledgeRefreshInput = Readonly<{
  /** 知识闭包的根 className，决定可达模型范围。 */
  rootClassName: string
  /** 触发刷新的目标 className；按需增量编译时使用。 */
  requestedClassName?: string
}>

/** Dts Bundle Class Model Knowledge Refresh Policy 的刷新策略。 */
export type DtsBundleClassModelKnowledgeRefreshPolicy =
  | 'never'
  | 'before-first-load'
  | 'always'

/** Dts Bundle Class Model Knowledge Refresh Function 的刷新函数。 */
export type DtsBundleClassModelKnowledgeRefreshFunction = (
  input: DtsBundleClassModelKnowledgeRefreshInput,
) => Promise<void>

/** Dts Bundle Class Model Knowledge Service Options 的调用配置。 */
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

/** Create Dts Bundle Class Model Knowledge Provider Options 的调用配置。 */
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

/** Dts Bundle Class Model Knowledge Service 的语义模型。 */
export class DtsBundleClassModelKnowledgeService implements ClassModelKnowledgeProvider {
  private refreshPromise?: Promise<void>

    /** 创建 Dts Bundle Class Model Knowledge Service 实例。 */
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

    /** 查询参数。 */
public async query(input: ClassModelKnowledgeQueryInput): Promise<JsonValue> {
    await this.loadForInput(input.kind)
    const componentQuery = componentQueryFromKnowledgeInput(input)
    const matches = componentQuery === undefined ? [] : await this.options.loader.ensureComponentQuery(componentQuery)
    const kinds = input.kind === undefined
      ? input.includeMembers || input.keyword !== undefined ? matches : []
      : [input.kind]
    return (await this.delegate(kinds)).query(input)
  }

    /** 执行 model Guide 操作。 */
public async modelGuide(input: ClassModelModelGuideInput): Promise<string> {
    await this.loadForInput(input.kind)
    return (await this.delegate([input.kind])).modelGuide(input)
  }

    /** 执行 attribute Guide 操作。 */
public async attributeGuide(input: ClassModelAttributeGuideInput): Promise<string> {
    await this.loadForInput(input.kind)
    return (await this.delegate([input.kind])).attributeGuide(input)
  }

    /** 执行 method Guide 操作。 */
public async methodGuide(input: ClassModelMethodGuideInput): Promise<string> {
    await this.loadForInput(input.kind)
    return (await this.delegate([input.kind])).methodGuide(input)
  }

  private async loadForInput(className: string | undefined): Promise<void> {
    await this.refreshForInput(className)
    await this.options.loader.ensureReachableClosure(this.options.rootClassName)
    if (className !== undefined) await this.options.loader.ensureClassName(className)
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

  /** 仅为本次选中的组件合成指南，避免把组合结果写回原始声明或脚本 API。 */
  private async delegate(kinds: readonly string[]): Promise<ClassModelKnowledgeService> {
    const { loader } = this.options
    const manifest = await loader.init()
    const duplicates = new Set(manifest.duplicates?.map(item => item.className))
    const projected: Record<string, DtsTypeDeclarationModel> = {}
    for (const kind of kinds) {
      if (manifest.componentIndex?.entries[kind] === undefined) continue
      const model = await loader.ensureClassName(kind)
      if (model.declarationKind !== 'typeAlias') continue
      const sources: DtsTypeDeclarationModel[] = [model]
      const visited = new Set([kind])
      for (const source of sources) {
        for (const edge of knowledgeDeclarationRelations(source)) {
          const name = edge.targetName
          if (name === undefined || visited.has(name)) continue
          // 仅展开直接命名的声明，泛型实参保留在原声明中，不解析映射或索引表达式。
          if (edge.typeText !== name && !(edge.typeText.startsWith(`${name}<`) && edge.typeText.endsWith('>'))) continue
          if (edge.kind !== 'intersection' && edge.kind !== 'alias' && edge.kind !== 'extends') continue
          if (duplicates.has(name) || !Object.hasOwn(manifest.classIndex, name)) continue
          visited.add(name)
          sources.push(await loader.ensureClassName(name))
        }
      }
      const attributes = componentMembers(sources, declarationAttributes)
      const methods = componentMembers(sources, declarationMethods)
      projected[kind] = { ...model, typeAlias: { ...model.typeAlias, members: { attributes, methods } } }
    }
    const surface = loader.buildLoadedSurface()
    return new ClassModelKnowledgeService({
      surface: { ...surface, models: { ...surface.models, ...projected } },
      rootClassName: this.options.rootClassName,
    })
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
  sources: readonly DtsTypeDeclarationModel[],
  read: (source: DtsTypeDeclarationModel) => readonly T[],
): readonly T[] {
  const direct = sources[0]
  if (direct === undefined) return []
  const own = read(direct).filter(member => !member.jsdoc.includes('@internal'))
  const names = new Set(own.map(member => member.name))
  const inherited = new Map<string, T | undefined>()
  for (const source of sources.slice(1)) {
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
