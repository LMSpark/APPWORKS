/**
 * @module app:services/page-design/page-tool-call
 * 职责：核对节点目标、页面身份和声明场景，按工作区配置检查命名视图及绑定字段。
 * 边界：只读本地场景，缺失配置由调用者记录待核。引用检查不查询业务数据，也不证明发布或授权。
 * AI用途：检查候选规则时保留原节点主场景，使用标准组件登记并在交付前复核组件版本。
 */
import { parseDataViewKey, visitSparkNodeDataViewBindings, type DataViewKey } from '@spark-appworks/spark-data'
import { parseConfigToolPageId, type PageTool, type ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import { readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'
import { captureComponentVersionCheck, type ComponentRegistry } from '@spark-appworks/spark-component'
import { isRecord } from '@spark-appworks/spark-utils'

/** 只读本次设计工作区已有的场景文件，不触发业务查询。 */
export type ScenarioConfigReader = (scenarioId: string) => ScenarioViewConfig | undefined

/** 提供原节点显式指定的主场景及可选的工作区场景读取器，未指定主场景时绑定须带场景标识。 */
type PageCallOptions = Readonly<{
  /** 本次页面可省略场景前缀的主场景。 */
  mainScenarioId: string | undefined
  /** 按场景身份读取共享视图配置。 */
  readScenarioConfig?: ScenarioConfigReader | undefined
}>

/** 按配置中的正式模型名称定位，只有本地资源使用表键。 */
type ViewReference = Readonly<{tableName: string; viewId: string}>
function findNamedView(config: ScenarioViewConfig, reference: ViewReference) {
  const {tableName: modelName, viewId} = reference
  const tables = config.toJSON()['tables']
  if (!isRecord(tables)) return undefined
  let found: {table: Record<string, unknown>; view: unknown} | undefined
  for (const [key, table] of Object.entries(tables)) {
    if (!isRecord(table)) continue
    const model = table['modelBinding']
    if ((isRecord(model) ? model['modelName'] : key) !== modelName) continue
    const views = table['views']
    if (found || !isRecord(views) || !Object.hasOwn(views, viewId)) return undefined
    found = {table, view: views[viewId]}
  }
  return found
}

/** 按完整绑定键报告字段冲突，避免不同场景下的同名模型混淆。 */
type RowBinding = Readonly<{fields: ReadonlySet<string>; key: string; conflicts: string[]}>

/** 显式投影以输出别名为准。正式表未投影时字段随模型装配，不能拿本地补充列作完整清单。 */
function checkRowFields(table: Record<string, unknown>, view: unknown, binding: RowBinding): void {
  const {fields, key, conflicts} = binding
  if (!fields.size || !isRecord(view)) return
  const projection = view['fieldProjection']
  const projected = Array.isArray(projection) && projection.length > 0
  if (!projected && isRecord(table['modelBinding'])) return
  const names = new Set<string>()
  if (projected) for (const field of projection) {
    if (isRecord(field) && field['output'] === true && typeof field['viewField'] === 'string') names.add(field['viewField'])
  }
  const columns = table['columns']
  if (Array.isArray(columns)) for (const column of columns) {
    if (!isRecord(column) || typeof column['name'] !== 'string') continue
    if (!projected || typeof column['computeExpression'] === 'string' || column['name'] === '_pk') names.add(column['name'])
  }
  for (const field of fields) {
    if (!names.has(field.split('.')[0] ?? '')) conflicts.push(`${key} 找不到视图输出字段 ${field}`)
  }
}

/** 本地静态引用规则的修订号。目标、绑定或视图判定语义变化时同步升级，独立于业务发布版本。 */
export const PAGE_TOOL_REFERENCE_CHECK_VERSION = 'page-tool-reference/v4'

/** 校验原节点的工具和场景声明，供 AI 候选交付、预览和正式发布共用。 */
export function resolvePageToolCall(tool: PageTool, target: string, options: PageCallOptions) {
  const {mainScenarioId, readScenarioConfig} = options
  const configs = new Map<string, ScenarioViewConfig | undefined>()
  if (parseConfigToolPageId(target) !== tool.pageId) throw new Error('配置工具调用目标与页面身份不符')
  const call = readConfigPageScenarioCall(target, mainScenarioId)
  const bindings = new Map<DataViewKey, Set<string>>()
  const collect = (key: DataViewKey, field?: string): void => {
    const fields = bindings.get(key) ?? new Set<string>()
    if (field) fields.add(field)
    bindings.set(key, fields)
  }
  visitSparkNodeDataViewBindings([tool.getNodeTree().root], (key, _replace, field) => collect(key, field), collect)
  const conflicts: string[] = []
  for (const [binding, fields] of bindings) {
    const descriptor = parseDataViewKey(binding)
    const scenarioId = descriptor?.scope ?? mainScenarioId
    if (!descriptor || !scenarioId || !call.scenarioIds.includes(scenarioId)) {
      conflicts.push(`页面绑定 ${binding} 引用了未声明的数据空间，请先配置导航地址`)
      continue
    }
    if (!readScenarioConfig) continue
    if (!configs.has(scenarioId)) configs.set(scenarioId, readScenarioConfig(scenarioId))
    const config = configs.get(scenarioId)
    if (!config) continue
    const match = config.scenarioId === scenarioId ? findNamedView(config, descriptor) : undefined
    if (match) {
      checkRowFields(match.table, match.view, {fields, key: binding, conflicts})
    } else {
      conflicts.push(`页面绑定 ${binding} 在场景 ${scenarioId} 中找不到唯一的模型或命名视图`)
    }
  }
  if (conflicts.length) throw new PageBindingConflictError(conflicts)
  return call
}

/** 工作台显式传入原宿主登记表。null 表示宿主缺登记，未指定仅供无 Vue 宿主的调用。 */
export type PageCandidateRegistry = Readonly<{
  /** 本次设计宿主提供的组件登记，只留在前端检查，不发给模型。 */
  componentRegistry?: ComponentRegistry | null | undefined
}>

/** 生成、交付前复核和人工决定按同一宿主当时的实际登记校验。 */
export function resolvePageCandidateCall(tool: PageTool, target: string, options: PageCallOptions & PageCandidateRegistry) {
  const check = captureComponentVersionCheck(tool.rule.children, options.componentRegistry, 'standard')
  check()
  return {...resolvePageToolCall(tool, target, options), assertComponents: check}
}

/** 仅传递本地绑定检查产生的冲突，不将其他异常正文作为候选证据。 */
export class PageBindingConflictError extends Error {
  /** 按绑定位置列出的不一致项。 */
  readonly conflicts: readonly string[]

  /** 复制并冻结本次检查发现的绑定冲突，供候选审查逐项展示，避免后续编辑改写原结论。 */
  constructor(conflicts: readonly string[]) {
    super(conflicts.join('\n'))
    this.conflicts = Object.freeze([...conflicts])
  }
}
