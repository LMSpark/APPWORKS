/**
 * @module app:lowcode/resources/structured-config/dimension-source/ledger-guard
 * 职责：按原来源绑定读取未删除或状态异常的正式结果，供受保护字段变更前核对。
 * 边界：只使用同一 PageRuntime 中已经装配的 07D2 正式查询 owner，读取结果不能替代服务端写入裁决。
 * AI用途：调整维度台账引用判定时核对原场景筛选、正式键、删除标志和查询权限。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {readDimensionReference} from './source-readback'
import {assertReadable, formalBit, requireView} from './view-support'

const MODEL = 'Bil_Dimension_Set'
const IDENTITY_FIELDS = ['rowid', 'source_binding_id'] as const
const DELETE_FIELD = 'lingma_sys_is_delete'

/** 原绑定存在当前登录人可核对的有效结果时返回 true；结果不完整或不可读时抛错。 */
export async function hasDimensionLedgerRecords(ledger: DataSet, bindingId: string, assertCurrent: () => void): Promise<boolean> {
  if (bindingId.length === 0 || bindingId.trim() !== bindingId) throw Error('维度台账核验缺少有效的原来源绑定 id')
  const template = requireView(ledger, MODEL, 'bySourceBinding')
  if (template.dataTable?.modelBinding?.modelName !== MODEL || template.primaryKey !== 'rowid') {
    throw Error('维度台账模型或正式行键与场景登记不一致')
  }
  return readDimensionReference({template, queryContext: {bindingId}, assertCurrent, failure: '维度台账记录未能完整核验'}, view => {
    const [row, duplicate] = view.rows
    if (duplicate || view.countReported !== true) throw Error('维度台账记录未能完整核验')
    if (!row) {
      if (view.total !== 0 || view.nextPageAvailable === true) throw Error('维度台账记录未能完整核验')
      return false
    }
    assertReadable(view, row, [...IDENTITY_FIELDS, DELETE_FIELD])
    view.captureReadRow(row, IDENTITY_FIELDS)()
    if (typeof row['rowid'] !== 'string' || !row['rowid'].trim() || view.getPkKey(row) !== row['rowid']) {
      throw Error('维度台账返回了无效的正式行键')
    }
    if (row['source_binding_id'] !== bindingId) throw Error('维度台账查询返回了其他来源绑定的记录')
    const deleted = formalBit(row[DELETE_FIELD])
    if (deleted === undefined) throw Error('维度台账删除状态无法确认')
    if (deleted === 1) throw Error('维度台账查询返回了已确认删除的记录')
    return true
  })
}
