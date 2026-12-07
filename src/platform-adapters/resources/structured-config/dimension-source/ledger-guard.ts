/**
 * @module app:lowcode/resources/structured-config/dimension-source/ledger-guard
 * 职责：按原来源绑定读取未删除或状态异常的正式结果，供受保护字段变更前核对。
 * 边界：只使用同一 PageRuntime 中已经装配的 07D2 正式查询 owner，读取结果不能替代服务端写入裁决。
 * AI用途：调整维度台账引用判定时核对原场景筛选、正式键、删除标志和查询权限。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {readDimensionReference} from './source-readback'
import {assertReadable, formalBit, requireView, text} from './view-support'

const MODEL = 'Bil_Dimension_Set'
const IDENTITY_FIELDS = ['rowid', 'source_binding_id'] as const
const DELETE_FIELD = 'lingma_sys_is_delete'

/** 原绑定存在当前登录人可核对的有效结果时返回 true；结果不完整或不可读时抛错。每次核验使用独立查询视图。 */
export async function hasDimensionLedgerRecords(ledger: DataSet, bindingId: string, assertCurrent: () => void): Promise<boolean> {
  if (!bindingId.trim()) throw new Error('维度台账核验缺少来源绑定 id')
  const template = requireView(ledger, MODEL, 'bySourceBinding')
  return readDimensionReference({template, queryContext: {bindingId}, assertCurrent, failure: '维度台账记录未能完整核验'}, view => {
    let active = false
    for (const row of view.rows) {
      assertReadable(view, row, [...IDENTITY_FIELDS, DELETE_FIELD])
      if (text(row[IDENTITY_FIELDS[1]]) !== bindingId) throw new Error('维度台账查询返回了其他来源绑定的记录')
      const deleted = formalBit(row[DELETE_FIELD])
      if (deleted === undefined) throw new Error('维度台账删除状态无法确认')
      if (deleted === 0) active = true
    }
    if (!active && (!view.countReported || view.total !== view.rows.length || view.nextPageAvailable === true)) {
      throw new Error('维度台账记录未能完整核验')
    }
    return active
  })
}
