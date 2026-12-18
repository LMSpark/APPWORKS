/**
 * @module app:lowcode/resources/system/project-blueprint/model-rules
 * 职责：应用蓝图的正式导航模型校验配置工具调用和原生页面作用域。
 * AI用途：在批量预检和模型派发前分别核对桌面、移动地址的登记作用域。
 * 边界：仅校验新增、变化的地址或主场景变化所影响的配置调用。个人授权、原请求回执和当前查询归原 DataView。
 */
import type {DataSet, DataTableQuerySaveRuleGroup} from '@spark-appworks/spark-data'
import {parseConfigToolPageId} from '@spark-appworks/spark-project-model'
import {readConfigPageScenarioCall} from '@/platform-adapters/application-access/application-scope'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import {hasVueNavigationIdentity, readVuePageTargetScope} from '@/registries/vue-page-registry'

const NAVIGATION_MODEL = 'Base_NavigationInfo'
const NAVIGATION_MODEL_ID = '7AB874097A1E8711A42FD845939A6E05p000'

/** 目录及公共页面仅从自身的登记作用域交付。 */
function assertBlueprintNavigationTargetScope(target: unknown, main: unknown): void {
  if (typeof target !== 'string') return
  if (target.startsWith('cfg:')) {
    if (!parseConfigToolPageId(target)) throw Error('配置工具导航地址不符合调用合同')
    readConfigPageScenarioCall(target, String(main ?? '').trim())
    return
  }
  if (target.startsWith('vue:') && hasVueNavigationIdentity(target)) throw Error('蓝图导航地址不能包含宿主保留身份参数')
  const scope = readVuePageTargetScope(target)
  if (scope !== undefined && scope !== 'app') throw Error('蓝图导航地址不属于应用作用域')
}
const navigationFields = ['NavigationUrl', 'MobileUrl'] as const

/** 子节点整批预检和模型保存使用同一组导航字段。 */
export function assertBlueprintNavigationTargets(values: Readonly<Record<string, unknown>>): void {
  for (const field of navigationFields) assertBlueprintNavigationTargetScope(values[field], values['conid'])
}

/** 在正式蓝图场景的导航模型上安装共享保存规则，所有命名视图沿同一 DataTable 执行。 */
export function registerBlueprintNavigationModelRules(dataSet: DataSet): void {
  if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY) return
  const matches = Object.values(dataSet.tables).filter(table => table.modelBinding?.modelName === NAVIGATION_MODEL
    && table.modelBinding.modelId === NAVIGATION_MODEL_ID)
  if (matches.length > 1) throw Error('蓝图场景的正式导航模型不唯一')
  const table = matches[0]
  if (!table) return
  const groups: DataTableQuerySaveRuleGroup[] = [...(table.querySaveRule?.groups ?? [])]
  for (const field of navigationFields) {
    // 部分正式模型未提供移动地址。两个地址分组，避免改动一端时读取另一端的历史值。
    if (field === 'MobileUrl' && !table.columns.some(column => column.name === field)) continue
    const fields = table.columns.some(column => column.name === 'conid') ? [field, 'conid'] : [field]
    groups.push({fields, validate: ({values, changedFields, created}) => {
      const target = values[field]
      if (created || changedFields.includes(field) || typeof target === 'string' && target.startsWith('cfg:')) {
        assertBlueprintNavigationTargetScope(target, values['conid'])
      }
      return undefined
    }})
  }
  table.setQuerySaveRule({groups})
}
