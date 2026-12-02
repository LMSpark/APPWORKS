import {ScenarioDefinitionRecords} from '@spark-appworks/spark-project-model'
import type * as SparkData from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import type { PageDataSpaceViewState, SessionBindingRemoval, ViewDesignOptions } from './lowcode-data-space-view-design-types'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceViewMetadata } from './lowcode-data-space-view-metadata'
import type { LowcodeDataSpaceRelationMetadata } from './lowcode-data-space-relation-metadata'
import type { LowcodeDataSpaceCascadeMetadata } from './lowcode-data-space-cascade-metadata'
import type { LowcodeDataSpaceAssembly } from '../lowcode-data-space-assembler'

export type DesignSessionBindingRemovalHost = Readonly<{
  assertOwner(): void
  targetId: string
  metadataDataSet: SparkData.DataSet
  getFile(): ScenarioViewFile | null
  getGeneration(): number
  viewMetadata: LowcodeDataSpaceViewMetadata
  relationMetadata: LowcodeDataSpaceRelationMetadata
  cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  options: ViewDesignOptions
  requireViewState(): PageDataSpaceViewState
  assemble(config: Parameters<ViewDesignOptions['assemble']>[0]): Promise<LowcodeDataSpaceAssembly>
}>

export async function designSessionRemoveModelBinding(host: DesignSessionBindingRemovalHost, input: SessionBindingRemoval): Promise<PageDataSpaceViewState> {
  host.assertOwner()
  host.viewMetadata.assertViewsClean()
  host.relationMetadata.assertClean()
  host.cascadeMetadata.assertClean()
  const file = host.getFile()
  if (!file) throw new Error('SCENARIO_VIEW_FILE_MISSING: 请先加载视图配置')
  if (file.saveStatus !== 'idle') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 请先核验原提交')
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
  const generation = host.getGeneration()
  const snapshot = JSON.stringify(view.rows)
  const next = ScenarioDefinitionRecords.write({config: file.value, resource: ScenarioDefinitionRecords.resources.DataTableBindingDefinition,
    rows: ScenarioDefinitionRecords.read(file.value, ScenarioDefinitionRecords.resources.DataTableBindingDefinition).filter(item => item['tableName'] !== tableName)})
  const scope = next.selectTableValidationScope(file.value)
  const candidate = scope ? await host.assemble({scenarioId: host.targetId, config: scope}) : null
  try {
    host.assertOwner()
    if (file.getText() !== expectedText || host.getGeneration() !== generation || JSON.stringify(view.rows) !== snapshot || view.hasEditingChanges(key) || view.dirtyTracking.hasPendingChanges(key)) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 解除期间配置已改变')
    if (candidate?.diagnostics.length) throw new Error(`SCENARIO_VIEW_MODEL_REFERENCES: ${candidate.diagnostics.join('；')}`)
    if (await view.removeRow(key) !== true) throw new Error('SCENARIO_VIEW_MODEL_DELETE: 原生视图未接受删除')
  } finally {candidate?.dataSet.destroy()}
  return host.requireViewState()
}