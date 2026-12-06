/**
 * @module app:lowcode/resources/system/project-blueprint/model-rules
 * 职责：应用蓝图的正式导航模型约束可提交的原生页面作用域。
 * 边界：只校验本次新增或改变的导航地址。个人授权、原请求回执和当前查询归原 DataView。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import {readVuePageTargetScope} from '@/registries/vue-page-registry'

const NAVIGATION_MODEL = 'Base_NavigationInfo'
const NAVIGATION_MODEL_ID = '7AB874097A1E8711A42FD845939A6E05p000'

/** 目录及公共页面仅从自身的登记作用域交付。 */
export function assertBlueprintNavigationTargetScope(target: unknown): void {
  if (typeof target !== 'string') return
  const scope = readVuePageTargetScope(target)
  if (scope !== undefined && scope !== 'app') throw Error('蓝图导航地址不属于应用作用域')
}

/** 在正式蓝图场景的导航模型上安装共享保存规则，所有命名视图沿同一 DataTable 执行。 */
export function registerBlueprintNavigationModelRules(dataSet: DataSet): void {
  if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY) return
  const matches = Object.values(dataSet.tables).filter(table => table.modelBinding?.modelName === NAVIGATION_MODEL
    && table.modelBinding.modelId === NAVIGATION_MODEL_ID)
  if (matches.length > 1) throw Error('蓝图场景的正式导航模型不唯一')
  const table = matches[0]
  if (!table) return
  table.setQuerySaveRule({groups: [...(table.querySaveRule?.groups ?? []), {fields: ['NavigationUrl'], validate: ({values}) => {
    assertBlueprintNavigationTargetScope(values['NavigationUrl'])
    return undefined
  }}]})
}
