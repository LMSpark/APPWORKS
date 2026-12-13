/**
 * @module lowcode/data-space/view-design/session/design-session-adopt
 * 职责：按修订号接纳场景定义和重建后的视图状态。
 * 边界：旧预览不能覆盖后续修改。
 * AI用途：接纳保存结果前对照预览文本、原修订和当前文件。
 */
import {ScenarioDefinitionRecords, type ScenarioViewFile} from '@spark-appworks/spark-project-model'
import * as SparkData from '@spark-appworks/spark-data'
import type { PageDataSpaceViewState, SessionAdopt, ViewDesignOptions } from '../view-design-types'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { LowcodeDataSpaceRelationMetadata } from '../relation-metadata'
import type { LowcodeDataSpaceCascadeMetadata } from '../cascade-metadata'
import type { DesignSessionState } from './design-session-state'

/** 通过原会话核对文件版本、挂接新定义并刷新关联状态。 */
export type DesignSessionAdoptHost = Readonly<{
  assertOwner(): void
  assertLive(): void
  targetId: string
  metadataDataSet: SparkData.DataSet
  state: DesignSessionState
  options: ViewDesignOptions
  attach(file: ScenarioViewFile | null): void
  invalidate(options?: {preserveModelInputs?: boolean}): void
  viewMetadata: LowcodeDataSpaceViewMetadata
  relationMetadata: LowcodeDataSpaceRelationMetadata
  cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  loadGraphRelations(): Promise<void>
  definitionSourceView(): SparkData.DataView
  getViewState(): PageDataSpaceViewState | null
}>

export async function designSessionAdoptDefinitionViews(host: DesignSessionAdoptHost, input: SessionAdopt, refreshGraph: boolean): Promise<PageDataSpaceViewState | null> {
  host.assertOwner()
  if (!host.state.file) throw new Error('SCENARIO_VIEW_FILE_MISSING: 请先显式创建视图配置')
  const views = Object.entries(ScenarioDefinitionRecords.resources).flatMap(([name, resourceId]) => {
    const table = host.metadataDataSet.getTable(name)
    if (table?.resourceType !== 'file' || table.resourceId !== resourceId) throw new Error('SCENARIO_DEFINITION_IDENTITY: 文件定义资源缺失或已改变')
    return table.viewList
  })
  const discarded = (input.discardViews ?? []).map(selector => {
    const view = host.metadataDataSet.getView(selector.tableName, selector.viewId)
    if (!view || !views.includes(view)) throw new Error('SCENARIO_DEFINITION_IDENTITY: 只能明确取消本次文件定义视图')
    return view
  })
  const loaded = views.filter(view => view.requestState === SparkData.RequestState.Loaded)
  await host.definitionSourceView().adoptSource({version: input.expectedRevision, content: input.previewText}, {discardViews: discarded})
  host.assertLive()
  host.attach(host.options.workspace.getScenarioViews(host.targetId))
  host.invalidate({preserveModelInputs: true})
  await host.viewMetadata.reset()
  await host.relationMetadata.reset(host.state.file)
  await host.cascadeMetadata.reset()
  if (refreshGraph) await host.loadGraphRelations()
  for (const view of loaded) {
    if (view.tableName !== 'DataSpaceLayoutDefinition' && view.viewId === 'default'
      || view.tableName === 'DataResourceRelationDefinition' && view.viewId === 'graph') continue
    await view.refresh()
    if (view.loadingError) throw view.loadingError
  }
  return host.getViewState()
}