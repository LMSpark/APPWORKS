/**
 * @module app:lowcode/project/blueprint-saved-data-set
 * 职责：从已登记的目录场景装配已保存蓝图模型，读取完成后释放临时 DataSet。
 * 边界：不复用编辑工作区的待保存行，不向外保留已释放的视图。
 * AI用途：查询已保存定义时使用临时场景，读取结束前取出所需结果。
 */
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import {resolveSystemScenarioResource} from '@/registries/system-scenario-registry'
import type {DataSet} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {loadScenarioDataSet} from '../data-space/runtime'
import {readRepositoryScenarioText} from '../resources/repository/scenarios/resource'

/** 只装配读取正式蓝图所需的模型，沿原调用的执行域，不为目标项目切换会话。 */
export async function withSavedBlueprintDataSet<T>(
  assertCurrent: () => void, load: typeof loadScenarioDataSet, read: (dataSet: DataSet) => Promise<T>,
): Promise<T> {
  assertCurrent()
  const scenarioId = LOWCODE_APPLICATION_CATALOG_FORM_KEY
  const resource = resolveSystemScenarioResource(scenarioId)
  if (!resource) throw Error('正式蓝图查询缺少已登记的应用目录场景')
  const text = await readRepositoryScenarioText(resource, assertCurrent)
  const config = new ScenarioViewConfig(scenarioId, text)
  const {dataSet} = await load({scenarioId, config, modelScope: 'Base_NavigationInfo', assertCurrent})
  try {return await read(dataSet)} finally {dataSet.destroy()}
}
