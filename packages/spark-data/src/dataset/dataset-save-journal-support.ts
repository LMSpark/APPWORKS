/**
 * @module @spark-appworks/spark-data:dataset-save-journal-support
 * 职责：合并视图保存结果并整理记录与历史范围。
 * 边界：汇总结果保留来源差异，不补造原次提交证明。
 * AI用途：检查分项保存结果与历史范围之间的对应关系。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type {
  DataSetSaveChangesResult,
  DataSetSaveChangesViewResult,
  DataRow,
} from '../types'
import type { DataSetHistoryListOptions, DataSetHistoryScope } from './dataset-history'
import type { DataView } from '../data-view/data-view'

/** 用于确定历史记录归属范围的数据来源信息。 */
export type DataSetHistoryScopeSource = {
  /** 区分历史记录所属的数据空间。 */
  dataSetName: string
  /** 限定历史记录所属的页面工具。 */
  pageId?: string | undefined
}

export function emptyDataSetSaveChangesResult(viewCount: number): DataSetSaveChangesResult {
  return {
    viewCount,
    appliedEditingRows: 0,
    failedEditingRows: 0,
    createdCount: 0,
    savedCount: 0,
    deletedCount: 0,
    failedCount: 0,
    failedViews: [],
    viewResults: [],
  }
}

/** 统计真实回执中的成功行，准备的选择范围及无回执的操作不计入。 */
export function confirmedSaveRowCount(receipt?: Pick<DataSetSaveChangesViewResult, 'createdCount' | 'savedCount' | 'deletedCount'>): number {
  return receipt ? receipt.createdCount + receipt.savedCount + receipt.deletedCount : 0
}

export function hasEditingChanges(view: DataView, ids?: Array<string | number>): boolean {
  return ids === undefined
    ? view.hasEditingChanges()
    : ids.some(id => view.hasEditingChanges(id))
}

export function hasPendingChanges(view: DataView, ids?: Array<string | number>): boolean {
  if (ids === undefined) return view.dirtyTracking.hasPendingChanges()
  return ids.some(id =>
    view.dirtyTracking.isDirty(id)
    || view.dirtyTracking.isPendingCreate(id)
    || view.dirtyTracking.isPendingDelete(id)
  )
}

export function toUploadRecord(data: Partial<DataRow>): Record<string, unknown> {
  return { ...data }
}

export function dataRowFromRecord(record: Record<string, unknown>): DataRow {
  return { ...record }
}

export function dataRowFromValue(value: unknown): DataRow {
  return { value }
}

export function toFilterScalar(value: unknown, fieldName: string): string | number | boolean | null {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  throw new Error(`远端关系过滤字段 "${fieldName}" 只支持 string/number/boolean/null 值`)
}

export function mergeViewResult(target: DataSetSaveChangesResult, viewResult: DataSetSaveChangesViewResult): void {
  target.appliedEditingRows += viewResult.appliedEditingRows
  target.failedEditingRows += viewResult.failedEditingRows
  target.createdCount += viewResult.createdCount
  target.savedCount += viewResult.savedCount
  target.deletedCount += viewResult.deletedCount
  target.failedCount += viewResult.failedCount
  if (viewResult.failedCount > 0 || viewResult.failedEditingRows > 0) {
    target.failedViews.push({ tableName: viewResult.tableName, viewId: viewResult.viewId })
  }
  target.viewResults.push(viewResult)
}

export function buildDataSetHistoryScope(
  dataSet: DataSetHistoryScopeSource,
  options?: Pick<DataSetHistoryListOptions, 'scopeId' | 'namespace'>,
): DataSetHistoryScope {
  return {
    dataSetName: dataSet.dataSetName,
    ...(dataSet.pageId !== undefined ? { pageId: dataSet.pageId } : {}),
    ...(options?.scopeId !== undefined ? { scopeId: options.scopeId } : {}),
    ...(options?.namespace !== undefined ? { namespace: options.namespace } : {}),
  }
}

const saveCounts = ['createdCount', 'savedCount', 'deletedCount', 'appliedEditingRows'] as const

/** 核对无失败的批次与分项计数。未编辑视图可无分项，调用方仍须核对原目标和预期动作。 */
export function hasConsistentSaveTotals(batch: DataSetSaveChangesResult): boolean {
  return indexSuccessfulSave(batch) !== undefined
}

function indexSuccessfulSave(batch: DataSetSaveChangesResult): Map<string, DataSetSaveChangesViewResult> | undefined {
  if (!Array.isArray(batch.viewResults) || !Number.isSafeInteger(batch.viewCount)
    || batch.viewCount < batch.viewResults.length || !Array.isArray(batch.failedViews)
    || batch.failedViews.length !== 0 || batch.failedCount !== 0 || batch.failedEditingRows !== 0) return undefined
  const totals = {createdCount: 0, savedCount: 0, deletedCount: 0, appliedEditingRows: 0}
  const receipts = new Map<string, DataSetSaveChangesViewResult>()
  for (const item of batch.viewResults) {
    if (!isRecord(item) || typeof item.tableName !== 'string' || typeof item.viewId !== 'string'
      || item.failedCount !== 0 || item.failedEditingRows !== 0
      || !Array.isArray(item.failedIds) || item.failedIds.length !== 0
      || !isRecord(item.failedErrors) || Object.keys(item.failedErrors).length !== 0) return undefined
    const identity = JSON.stringify([item.tableName, item.viewId])
    if (receipts.has(identity)) return undefined
    receipts.set(identity, item)
    for (const key of saveCounts) {
      if (!Number.isSafeInteger(item[key]) || item[key] < 0) return undefined
      totals[key] += item[key]
    }
  }
  return saveCounts.every(key => Number.isSafeInteger(batch[key]) && batch[key] === totals[key]) ? receipts : undefined
}

/** 日志保留显式选择的所有行。未指定时取暂存与编辑行的并集。 */
export function saveJournalIds(view: DataView, selected?: ReadonlyArray<string | number>): Array<string | number> {
  if (selected !== undefined) return [...new Set(selected)]
  const ids = new Set<string | number>([
    ...view.dirtyTracking.pendingCreateIds,
    ...view.dirtyTracking.dirtyRowIds,
    ...view.dirtyTracking.pendingDeleteIds,
    ...view.editingRows.map(row => view.getPkKey(row)).filter((id): id is string | number => id !== undefined),
  ])
  return [...ids]
}

/** 固定本次会提交的行键，未选中的编辑以及无改动的行不计入回执。 */
export function pendingSaveIds(view: DataView, ids?: ReadonlyArray<string | number>, editing = true): Array<string | number> {
  return saveJournalIds(view, ids).filter(id => view.dirtyTracking.hasPendingChanges(id) || (editing && view.hasEditingChanges(id)))
}

/** 首次保存前的原始选择。省略行键与显式空选择对应不同的提交范围。 */
type SaveSelection = Readonly<{
  /** 仅用于捕获提交前的新增、修改和删除，不保留行或查询凭据。 */
  view: DataView
  /** 缺省取当前全部变更，空数组不提交任何行。 */
  ids?: ReadonlyArray<string | number> | undefined
}>

/** 首次普通保存前固定逐视图动作数，允许无变更的选择器省略分项。恢复须核原日志，不能从当前草稿重建。 */
export function captureSaveReceiptCheck(selections: readonly SaveSelection[]): (batch: DataSetSaveChangesResult | undefined) => boolean {
  const seen = new Set<string>()
  const targets = selections.map(({view, ids}) => {
    const {tableName, viewId, dirtyTracking} = view
    const key = JSON.stringify([tableName, viewId])
    if (seen.has(key) || (ids && new Set(ids).size !== ids.length)) throw Error('保存选择包含重复视图或行键')
    seen.add(key)
    const counts = {tableName, viewId, createdCount: 0, savedCount: 0, deletedCount: 0}
    for (const id of pendingSaveIds(view, ids)) {
      if (dirtyTracking.isPendingDelete(id)) counts.deletedCount++
      else if (dirtyTracking.isPendingCreate(id)) counts.createdCount++
      else counts.savedCount++
    }
    return counts
  })
  return batch => !!batch && compareTargets(batch, targets, true).status === 'matched'
}

/** 每个承诺写入的命名视图及其原始动作数。由业务在提交前按实际变更固定。 */
type SaveTargetCounts = Readonly<Pick<DataSetSaveChangesViewResult,
  'tableName' | 'viewId' | 'createdCount' | 'savedCount' | 'deletedCount'>>

/** 区分零写入、批次矛盾和可定位的目标偏差，避免将分项缺失当作成功。 */
type SaveTargetComparison = Readonly<{
  /** matched 只确认目标计数，不证明行值或后续回读。 */
  status: 'matched' | 'empty' | 'invalid'
}> | Readonly<{
  /** 定位首个缺项、重复或动作数不符的原目标。 */
  status: 'mismatch'
  /** 本次提交中的原表。 */
  tableName: string
  /** 原表中提交的命名视图。 */
  viewId: string
}>

/** 全部目标都应有写入时，按表和视图逐一核对动作数。外层成功标志、原批次及行键仍由调用方核对。 */
export function compareSaveTargets(batch: DataSetSaveChangesResult, targets: readonly SaveTargetCounts[]): SaveTargetComparison {
  return compareTargets(batch, targets, false)
}

function compareTargets(batch: DataSetSaveChangesResult, targets: readonly SaveTargetCounts[], allowClean: boolean): SaveTargetComparison {
  const receipts = indexSuccessfulSave(batch)
  if (!receipts) return {status: 'invalid'}
  if (!allowClean && confirmedSaveRowCount(batch) === 0) return {status: 'empty'}
  for (const {tableName, viewId, createdCount, savedCount, deletedCount} of targets) {
    const key = JSON.stringify([tableName, viewId])
    const item = receipts.get(key)
    if (allowClean && createdCount + savedCount + deletedCount === 0 && !item) continue
    if (!item || confirmedSaveRowCount(item) === 0 || item.createdCount !== createdCount
      || item.savedCount !== savedCount || item.deletedCount !== deletedCount) {
      return {status: 'mismatch', tableName, viewId}
    }
    receipts.delete(key)
  }
  return {status: receipts.size === 0 && batch.viewCount === targets.length ? 'matched' : 'invalid'}
}

/** 单视图提交只接纳原表及命名视图的唯一分项。零动作供恢复流程判定，不能据此认定有写入。 */
export function readSingleViewSaveReceipt(
  batch: DataSetSaveChangesResult | undefined, target: Pick<DataView, 'tableName' | 'viewId'>,
): DataSetSaveChangesViewResult | undefined {
  if (batch?.viewCount !== 1 || !hasConsistentSaveTotals(batch)) return undefined
  const item = batch.viewResults[0]
  return item?.tableName === target.tableName && item.viewId === target.viewId ? item : undefined
}

/** 单记录只允许应用零或一行编辑。提供新增映射时必须恰好覆盖原提交，不能补猜正式键。 */
export function matchesSingleRecordReceipt(
  receipt: DataSetSaveChangesViewResult, id: string | number,
): boolean {
  if (receipt.appliedEditingRows > 1) return false
  const mappings = receipt.createdIdentities
  if (mappings === undefined) return true
  if (!Array.isArray(receipt.createdIdentities) || mappings.length !== receipt.createdCount) return false
  if (mappings.length === 0) return true
  const mapping = mappings[0]
  if (mappings.length !== 1 || mapping?.submittedId !== id) return false
  const key = mapping.savedId
  return typeof key === 'string' ? key.trim() !== '' : typeof key === 'number' && Number.isFinite(key)
}
