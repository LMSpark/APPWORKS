/**
 * @module @spark-appworks/spark-data:data-view/data-view-rows
 * 职责：将外部记录转换为视图行并移除内部权限字段。
 * 边界：公开行不携带原查询凭据，不能从界面数据重建授权。
 * AI用途：定位服务行集形状与消费行字段不一致的问题。
 */
import { isRecord } from '@spark-appworks/spark-utils'

import type { DataRow } from '../types'

import type { DataViewServerRowsPayload } from './data-view-public-types'

// 仅识别曾由正式查询交付的行对象。归属仍以视图的原行映射为准，不保存凭据或业务键。
const queryRows = new WeakSet<DataRow>()

/** 初次读取与追加读取共用，编辑投影和本地草稿不登记。 */
export function cloneQueryRow(row: Readonly<DataRow>): DataRow {
  const clone = structuredClone(row)
  queryRows.add(clone)
  return clone
}

/** 查询行不能凭同键借用另一视图的授权。 */
export function isQueryRow(row: DataRow): boolean {
  return queryRows.has(row)
}

export function dataViewRowFromRecord(record: Record<string, unknown>): DataRow {
  return { ...record }
}

export function dataRowFromPartial(record: Partial<DataRow>): DataRow {
  return { ...record }
}

/** 行权限线协议字段属于单次查询的运行态，不得进入配置序列化。 */
export function withoutPermissionWireFields(record: Partial<DataRow>): Partial<DataRow> {
  const { lingma_sys_params: _permissionSets, lingma_sys_key: _permissionToken, ...rest } = record
  return rest
}

export function dataRowsFromUnknown(value: unknown, context: string): DataRow[] {
  if (!Array.isArray(value)) {
    throw new Error(`${context}: rows 必须是数组`)
  }
  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`${context}: rows[${index}] 必须是对象`)
    }
    return dataViewRowFromRecord(item)
  })
}

export function normalizeServerRowsData(
  data: unknown,
  context: string,
): DataViewServerRowsPayload | DataRow[] {
  if (Array.isArray(data)) return dataRowsFromUnknown(data, context)
  const record = isRecord(data) ? data : null
  if (record === null) {
    throw new Error(`${context}: 服务端响应必须是数组或对象`)
  }

  const normalized: DataViewServerRowsPayload = {}
  if (record['rows'] !== undefined) normalized.rows = dataRowsFromUnknown(record['rows'], context)
  if (typeof record['total'] === 'number') normalized.total = record['total']
  if (typeof record['page'] === 'number') normalized.page = record['page']
  if (typeof record['pageSize'] === 'number') normalized.pageSize = record['pageSize']
  return normalized
}