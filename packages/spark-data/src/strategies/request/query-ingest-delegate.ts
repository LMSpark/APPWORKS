/**
 * @module @spark-appworks/spark-data:strategies/request/query-ingest-delegate
 * 职责：校验并接纳 owner 返回的查询结果：登记结果、刷新身份、原行并替换视图行，失败时原样恢复。
 * 边界：无状态；结果与登记归 DataView，只经 QueryRequestHost 的三个窄写入方法接纳、恢复与结束摄取。
 * AI用途：检查查询结果、原行登记和刷新身份如何一同接纳。
 */

import { cloneQueryRow } from '../../data-view/data-view-rows'
import type { DataView } from '../../data-view/data-view'
import type { DataViewQueryResult, DataViewQueryRow } from '../../data-view/data-view-query-save-types'
import type { DataRow } from '../../types'
import type { MixedQueryDraftRecovery } from './mixed-query-draft-recovery'
import type { QueryRequestHost } from './query-request-host'

/** 查询结果摄取委托；不含状态。 */
export class QueryIngestDelegate {
  /** 接入当前视图的结果登记和行替换入口。 */
  constructor(private readonly host: QueryRequestHost) {}

  private get view(): DataView { return this.host.getView() }

  /** 核对请求有效性后将查询结果装入视图。 */
  ingestQueryResult(context: DataViewQueryResult, refreshIdentity: string, recovery?: MixedQueryDraftRecovery): void {
    const view = this.view
    context.assertIdentity(this.host.queryIdentity())
    if (!recovery) view.assertResultReplacementAllowed()
    if (context.nextPageAvailable !== undefined && typeof context.nextPageAvailable !== 'boolean') throw new Error('DATA_VIEW_NEXT_PAGE: 下一页状态必须是布尔值或未确认')
    if (context.resultKind === 'join' && context.resultPrimaryKey !== '') throw new Error('DATA_VIEW_JOIN_IDENTITY: 连接投影不能声明可写实体键')
    if (context.columns !== undefined) {
      const names = new Set<string>()
      for (const column of context.columns) {
        if (typeof column.name !== 'string' || !column.name.trim() || column.name === '_pk' || names.has(column.name)) throw new Error('DATA_VIEW_RESULT_COLUMNS: 结果列名无效或重复')
        names.add(column.name)
      }
    }
    const originalRows = new WeakMap<DataRow, DataViewQueryRow>()
    const rows = context.rows.map(row => {
      const clone = cloneQueryRow(row)
      originalRows.set(clone, row)
      return clone
    })
    const publication = recovery?.preparePublication(context, rows)
    const total = context.total
    const baseline = this.host.captureQueryResultBaseline()
    const previousRows = view.rows
    const previousTotal = view.total
    const previousIndex = view.rowIndexMap
    const previousCurrent = view.currentRow
    const previousSelected = view.selectedRows.slice()
    const currentExplicit = view.currentRowExplicit
    const selectionExplicit = view.selectionExplicit
    try {
      this.host.installQueryResult({context, refreshIdentity, originalRows})
      if (publication) {
        publication.apply()
        this.host.publishRebasedServerRows({rows: publication.rows, total})
      } else view.updateFromServer({rows, total})
    } catch (error) {
      if (view.destroyed) throw error
      this.host.restoreQueryResult(baseline)
      view.rows = previousRows
      view.total = previousTotal
      view.rowIndexMap = previousIndex
      if (currentExplicit) view.setCurrentRow(previousCurrent)
      if (selectionExplicit) view.setSelectedRows(previousSelected)
      if (!currentExplicit || !selectionExplicit) view.initAutoSelection()
      publication?.restore()
      throw error
    } finally {
      this.host.finishQueryResultIngest()
    }
  }
}
