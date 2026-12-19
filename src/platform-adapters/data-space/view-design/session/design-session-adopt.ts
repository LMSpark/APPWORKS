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
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive(): void
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 本次设计操作使用的工作区与装配选项。 */
  options: ViewDesignOptions
  /** 将会话与当前模型和视图关联。 */
  attach(file: ScenarioViewFile | null): void
  /** 使旧读取或旧编辑状态失效，防止切换后继续使用。 */
  invalidate(options?: {preserveModelInputs?: boolean}): void
  /** 用于读取并维护命名视图声明的元数据视图。 */
  viewMetadata: LowcodeDataSpaceViewMetadata
  /** 用于维护模型间显式关系的元数据视图。 */
  relationMetadata: LowcodeDataSpaceRelationMetadata
  /** 用于维护视图间级联声明的元数据视图。 */
  cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  /** 读入关系图所需的正式资源关系。 */
  loadGraphRelations(): Promise<void>
  /** 读取场景定义所用的来源视图。 */
  definitionSourceView(): SparkData.DataView
  /** 取得当前选择的视图状态。 */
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