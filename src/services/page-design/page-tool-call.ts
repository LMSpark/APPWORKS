import { parseDataViewKey, visitSparkNodeDataViewBindings } from '@spark-appworks/spark-data'
import { parseConfigToolPageId, type PageRuntime, type PageTool, type ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import { readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'

import { isRecord } from '@spark-appworks/spark-utils'

/** 只读本次设计工作区已有的场景文件，不触发业务查询。 */
export type ScenarioConfigReader = (scenarioId: string) => ScenarioViewConfig | undefined

type PageCallOptions = Readonly<{
  mainScenarioId: string | undefined
  readScenarioConfig?: ScenarioConfigReader | undefined
}>

/** 按配置中的正式模型名称定位，只有本地资源使用表键。 */
type ViewReference = Readonly<{tableName: string; viewId: string}>
function hasNamedView(config: ScenarioViewConfig, reference: ViewReference, fields: Set<string>): boolean {
  const {tableName: modelName, viewId} = reference
  const tables = config.toJSON()['tables']
  if (!isRecord(tables)) return false
  let found = false
  for (const [key, table] of Object.entries(tables)) {
    if (!isRecord(table)) continue
    const model = table['modelBinding']
    if ((isRecord(model) ? model['modelName'] : key) !== modelName) continue
    const views = table['views']
    if (found || !isRecord(views) || !Object.hasOwn(views, viewId)) return false
    checkRowFields(table, views[viewId], {fields, modelName, viewId})
    found = true
  }
  return found
}

type RowBinding = Readonly<{fields: ReadonlySet<string>; modelName: string; viewId: string}>

/** 显式投影以输出别名为准。正式表未投影时字段随模型装配，不能拿本地补充列作完整清单。 */
function checkRowFields(table: Record<string, unknown>, view: unknown, binding: RowBinding): void {
  const {fields, modelName, viewId} = binding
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
    if (!names.has(field.split('.')[0] ?? '')) throw new Error(`${modelName}@${viewId} 找不到视图输出字段 ${field}`)
  }
}

/** 本地静态引用规则的修订号。目标、绑定或视图判定语义变化时同步升级，独立于业务发布版本。 */
export const PAGE_TOOL_REFERENCE_CHECK_VERSION = 'page-tool-reference/v1'

/** 校验原节点的工具和场景声明，供 AI 候选交付、预览和正式发布共用。 */
export function resolvePageToolCall(tool: PageTool, target: string, options: PageCallOptions) {
  const {mainScenarioId, readScenarioConfig} = options
  const configs = new Map<string, ScenarioViewConfig | undefined>()
  if (parseConfigToolPageId(target) !== tool.pageId) throw new Error('配置工具调用目标与页面身份不符')
  const call = readConfigPageScenarioCall(target, mainScenarioId)
  const bindings = new Map<string, Set<string>>()
  const collect = (key: string, field?: string): void => {
    const fields = bindings.get(key) ?? new Set<string>()
    if (field) fields.add(field)
    bindings.set(key, fields)
  }
  visitSparkNodeDataViewBindings([tool.getNodeTree().root], (key, _replace, field) => collect(key, field), collect)
  for (const [binding, fields] of bindings) {
    const descriptor = parseDataViewKey(binding)
    const scenarioId = descriptor?.scope ?? mainScenarioId
    if (!descriptor || !scenarioId || !call.scenarioIds.includes(scenarioId)) {
      throw new Error(`页面绑定 ${binding} 引用了未声明的数据空间，请先配置导航地址`)
    }
    if (!readScenarioConfig) continue
    if (!configs.has(scenarioId)) configs.set(scenarioId, readScenarioConfig(scenarioId))
    const config = configs.get(scenarioId)
    if (config && (config.scenarioId !== scenarioId || !hasNamedView(config, descriptor, fields))) {
      throw new Error(`页面绑定 ${binding} 在场景 ${scenarioId} 中找不到唯一的模型或命名视图`)
    }
  }
  return call
}

/** 在预览和发布共用的装配结果上检查输出列。无静态列的动态视图留给实际查询。 */
export function validateAssembledPageBindings(runtime: PageRuntime): void {
  const {rule} = runtime.materialize()
  const outputs = new Map<string, Set<string>>()
  const check = (key: string, field?: string): void => {
    if (!field) return
    let names = outputs.get(key)
    if (!names) {
      names = new Set(runtime.resolveView(key)?.columns.map(column => column.name))
      outputs.set(key, names)
    }
    if (names.size && !names.has(field.split('.')[0] ?? '')) throw new Error(`${key} 找不到视图输出字段 ${field}`)
  }
  visitSparkNodeDataViewBindings(rule, (key, _replace, field) => check(key, field), check)
}
