import { DataSpaceReferenceLayoutResource } from '@spark-appworks/spark-project-model'
import * as SparkData from '@spark-appworks/spark-data'
import type { DesignSessionState } from './design-session-state'

export type DesignSessionReferenceLayoutHost = Readonly<{
  assertOwner(): void
  targetId: string
  metadataDataSet: SparkData.DataSet
  state: DesignSessionState
}>

/** 通过元空间正式只读视图查询参考布局；未加载与缺文件不同，读取期间定义变化则拒绝使用结果。 */
export async function designSessionReadReferenceLayout(host: DesignSessionReferenceLayoutHost): Promise<string | null> {
  host.assertOwner()
  const generation = host.state.generation
  const view = host.metadataDataSet.getView(DataSpaceReferenceLayoutResource.tableName, 'default')
  if (!view || view.dataTable?.resourceId !== DataSpaceReferenceLayoutResource.resourceId) throw new Error('DATA_SPACE_LAYOUT_UNAVAILABLE: 元空间缺少参考布局资源声明')
  await view.refresh()
  host.assertOwner()
  if (generation !== host.state.generation) throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 布局读取期间定义已变化')
  if (view.loadingError) throw view.loadingError
  const row = view.rows[0]
  if (view.requestState !== SparkData.RequestState.Loaded || view.rows.length !== 1 || row?.['dataSetId'] !== host.targetId
    || view.fieldAccess(row, 'content').read !== 'visible' || (row['content'] !== null && typeof row['content'] !== 'string')) {
    throw new Error('DATA_SPACE_REFERENCE_RESULT: 参考布局查询没有返回当前目标的完整结果')
  }
  return row['content']
}