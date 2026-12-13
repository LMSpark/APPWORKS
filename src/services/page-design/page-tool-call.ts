import { parseDataViewKey } from '@spark-appworks/spark-data'
import { parseConfigToolPageId, type PageTool, type ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import { readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'

import { isRecord } from '@spark-appworks/spark-utils'

/** 只读本次设计工作区已有的场景文件，不触发业务查询。 */
export type ScenarioConfigReader = (scenarioId: string) => ScenarioViewConfig | undefined

type PageCallOptions = Readonly<{
  mainScenarioId: string | undefined
  readScenarioConfig?: ScenarioConfigReader | undefined
}>

/** 按配置中的正式模型名称定位，只有本地资源使用表键。 */
function hasNamedView(config: ScenarioViewConfig, modelName: string, viewId: string): boolean {
  const tables = config.toJSON()['tables']
  if (!isRecord(tables)) return false
  let found = false
  for (const [key, table] of Object.entries(tables)) {
    if (!isRecord(table)) continue
    const model = table['modelBinding']
    if ((isRecord(model) ? model['modelName'] : key) !== modelName) continue
    const views = table['views']
    if (found || !isRecord(views) || !Object.hasOwn(views, viewId)) return false
    found = true
  }
  return found
}

/** 校验原节点的工具和场景声明，供 AI 候选交付、预览和正式发布共用。 */
export function resolvePageToolCall(tool: PageTool, target: string, options: PageCallOptions) {
  const {mainScenarioId, readScenarioConfig} = options
  const configs = new Map<string, ScenarioViewConfig | undefined>()
  if (parseConfigToolPageId(target) !== tool.pageId) throw new Error('配置工具调用目标与页面身份不符')
  const call = readConfigPageScenarioCall(target, mainScenarioId)
  for (const binding of tool.getNodeTree().collectDataViewKeys()) {
    const descriptor = parseDataViewKey(binding)
    const scenarioId = descriptor?.scope ?? mainScenarioId
    if (!descriptor || !scenarioId || !call.scenarioIds.includes(scenarioId)) {
      throw new Error(`页面绑定 ${binding} 引用了未声明的数据空间，请先配置导航地址`)
    }
    if (!readScenarioConfig) continue
    if (!configs.has(scenarioId)) configs.set(scenarioId, readScenarioConfig(scenarioId))
    const config = configs.get(scenarioId)
    if (config && (config.scenarioId !== scenarioId || !hasNamedView(config, descriptor.tableName, descriptor.viewId))) {
      throw new Error(`页面绑定 ${binding} 在场景 ${scenarioId} 中找不到唯一的模型或命名视图`)
    }
  }
  return call
}
