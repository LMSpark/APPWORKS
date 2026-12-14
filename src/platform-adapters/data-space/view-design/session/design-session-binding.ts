/**
 * @module lowcode/data-space/view-design/session/design-session-binding
 * 职责：解除场景中的指定模型或文件资源绑定。
 * 边界：解除引用不删除来源数据。
 * AI用途：以确认时的文件原文和表身份核对解绑请求。
 */
import {ScenarioDefinitionRecords} from '@spark-appworks/spark-project-model'
import type * as SparkData from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import type { PageDataSpaceViewState, SessionBindingRemoval, ViewDesignOptions } from '../view-design-types'
import type { DesignSessionState } from './design-session-state'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { LowcodeDataSpaceRelationMetadata } from '../relation-metadata'
import type { LowcodeDataSpaceCascadeMetadata } from '../cascade-metadata'
import type { LowcodeDataSpaceAssembly } from '../../assembler'
import { LowcodeDataSpaceModelRenameTools } from '../../model-source/rename/model-rename-tools'

/** 核对原场景及绑定目标，提供解除引用后的重新装配能力。 */
export type DesignSessionBindingRemovalHost = Readonly<{
  assertOwner(): void
  targetId: string
  metadataDataSet: SparkData.DataSet
  state: DesignSessionState
  viewMetadata: LowcodeDataSpaceViewMetadata
  relationMetadata: LowcodeDataSpaceRelationMetadata
  cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  options: ViewDesignOptions
  requireViewState(): PageDataSpaceViewState
  assemble(config: Parameters<ViewDesignOptions['assemble']>[0]): Promise<LowcodeDataSpaceAssembly>
}>

export async function designSessionRemoveModelBinding(host: DesignSessionBindingRemovalHost, input: SessionBindingRemoval): Promise<PageDataSpaceViewState> {
  const assertDependenciesClean = () => {
    host.assertOwner()
    host.viewMetadata.assertViewsClean()
    host.relationMetadata.assertClean()
    host.cascadeMetadata.assertClean()
  }
  assertDependenciesClean()
  const file = host.state.file
  if (!file) throw new Error('SCENARIO_VIEW_FILE_MISSING: 请先加载视图配置')
  const assertIdle = () => {
    if (file.saveStatus !== 'idle') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 请先核验原提交')
  }
  assertIdle()
  const {expectedText, tableName} = input
  if (file.getText() !== expectedText) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 配置已改变，请重新确认绑定')
  const config = structuredClone(file.value.toJSON())
  const tables = config['tables']
  const table = isRecord(tables) && Object.hasOwn(tables, tableName) ? tables[tableName] : undefined
  if (!isRecord(tables) || !isRecord(table) || ('resourceId' in input
    ? table['resourceType'] !== 'file' || table['resourceId'] !== input.resourceId || table['modelBinding'] !== undefined
    : !isRecord(table['modelBinding']) || table['modelBinding']['modelId'] !== input.modelId || table['modelBinding']['modelName'] !== input.modelName)) {
    throw new Error('SCENARIO_VIEW_MODEL_IDENTITY: 待解除的模型绑定已改变或不存在')
  }
  const view = host.metadataDataSet.getView('DataTableBindingDefinition', 'default')
  const row = view?.rows.find(item => item['tableName'] === tableName)
  const key = row && view?.getPkKey(row)
  if (!view || key === undefined || row?.['dataSetId'] !== host.targetId) throw new Error('SCENARIO_VIEW_MODEL_IDENTITY: 当前绑定查询缺少目标')
  if (view.commitMode !== 'staged') throw new Error('SCENARIO_VIEW_MODEL_DELETE: 绑定删除须使用待提交模式')
  if (view.hasEditingChanges(key) || view.dirtyTracking.hasPendingChanges(key)) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 请先处理当前模型配置修改')
  const generation = host.state.generation
  const assertBindingQuery = view.captureReadResult()
  const snapshot = JSON.stringify(view.rows)
  const next = ScenarioDefinitionRecords.write({config: file.value, resource: ScenarioDefinitionRecords.resources.DataTableBindingDefinition,
    rows: ScenarioDefinitionRecords.read(file.value, ScenarioDefinitionRecords.resources.DataTableBindingDefinition).filter(item => item['tableName'] !== tableName)})
  const scope = next.selectTableValidationScope(file.value)
  const candidate = scope ? await host.assemble({scenarioId: host.targetId, config: scope}) : null
  try {
    await LowcodeDataSpaceModelRenameTools.assertUnreferenced({
      dataSet: host.metadataDataSet, targetId: host.targetId,
      before: 'modelName' in input ? input.modelName : tableName, assertLive: () => host.assertOwner(),
    })
    assertDependenciesClean()
    assertIdle()
    if (host.state.file !== file || file.getText() !== expectedText
      || host.state.generation !== generation || view.hasEditingChanges(key) || view.dirtyTracking.hasPendingChanges(key)) {
      throw new Error('SCENARIO_VIEW_DRAFT_STALE: 解除期间配置已改变')
    }
    assertBindingQuery()
    if (JSON.stringify(view.rows) !== snapshot) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 解除期间绑定集已改变')
    if (candidate?.diagnostics.length) throw new Error(`SCENARIO_VIEW_MODEL_REFERENCES: ${candidate.diagnostics.join('；')}`)
    if (await view.removeRow(key) !== true) throw new Error('SCENARIO_VIEW_MODEL_DELETE: 原生视图未接受删除')
  } finally {candidate?.dataSet.destroy()}
  return host.requireViewState()
}