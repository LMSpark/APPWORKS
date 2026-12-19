/**
 * @module @spark-appworks/spark-data:dataset-snapshot-commit
 * 职责：为 DataSet.commitSnapshot 计算下一个快照版本、写回 DataSet.version，并在历史存储未落盘时回退为内存快照记录。
 * 边界：版本只用于快照历史，不是后端数据写入的乐观锁；只经 DataSet 公开成员读写，不触碰业务数据保存。
 * AI用途：确认 commitSnapshot 的版本递增、bumpVersion 和回退快照语义时阅读本模块。
 */
import { deepClone } from '@spark-appworks/spark-utils'

import type { DataSet } from './dataset'
import { commitDataSetSnapshot } from './dataset-history'
import type { DataSetCommitSnapshotOptions, DataSetHistorySnapshot } from './dataset-history'

/** 提交快照入参；commitOptions 与 DataSet.commitSnapshot 的 options 一致。 */
export type DataSetVersionedSnapshotCommand = Readonly<{
  /** 持有目标数据表及其命名视图的空间实例。 */
  dataSet: DataSet
  /** 提交版本化快照时使用的选项。 */
  commitOptions: DataSetCommitSnapshotOptions | undefined
}>

/** 以 DataSet 当前状态提交一个版本化快照；历史存储未返回记录时返回等价内存记录。 */
export function commitDataSetVersionedSnapshot(params: DataSetVersionedSnapshotCommand): DataSetHistorySnapshot {
  const { dataSet, commitOptions: options } = params
  const latestHistoryVersion = dataSet.listSnapshots(options)[0]?.version ?? 0
  const timestamp = options?.timestamp ?? Date.now()
  const nextVersion = options?.bumpVersion === false
    ? Math.max(dataSet.version ?? 0, latestHistoryVersion)
    : Math.max(dataSet.version ?? 0, latestHistoryVersion) + 1

  dataSet.version = nextVersion

  const committed = commitDataSetSnapshot(dataSet, {
    ...options,
    dataSetName: dataSet.dataSetName,
    ...(options?.pageId !== undefined
      ? { pageId: options.pageId }
      : dataSet.pageId !== undefined
        ? { pageId: dataSet.pageId }
        : {}),
    version: nextVersion,
    timestamp,
  })

  if (committed) {
    return committed
  }

  return {
    id: `${nextVersion}-${timestamp}`,
    version: nextVersion,
    timestamp,
    dataSetName: dataSet.dataSetName,
    ...(dataSet.pageId !== undefined ? { pageId: dataSet.pageId } : {}),
    ...(options?.label ? { label: options.label } : {}),
    ...(options?.summary ? { summary: options.summary } : {}),
    snapshot: dataSet.toJson(),
    ...(options?.sourceData ? { sourceData: deepClone(options.sourceData) } : {}),
  }
}
