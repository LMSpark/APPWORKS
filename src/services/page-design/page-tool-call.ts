import { parseDataViewKey } from '@spark-appworks/spark-data'
import { parseConfigToolPageId, type PageTool } from '@spark-appworks/spark-project-model'
import { readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'

/** 校验原节点的工具和场景声明，供 AI 候选交付、预览和正式发布共用。 */
export function resolvePageToolCall(tool: PageTool, target: string, mainScenarioId?: string) {
  if (parseConfigToolPageId(target) !== tool.pageId) throw new Error('配置工具调用目标与页面身份不符')
  const call = readConfigPageScenarioCall(target, mainScenarioId)
  for (const binding of tool.getNodeTree().collectDataViewKeys()) {
    const descriptor = parseDataViewKey(binding)
    const scenarioId = descriptor?.scope ?? mainScenarioId
    if (!descriptor || !scenarioId || !call.scenarioIds.includes(scenarioId)) {
      throw new Error(`页面绑定 ${binding} 引用了未声明的数据空间，请先配置导航地址`)
    }
  }
  return call
}
