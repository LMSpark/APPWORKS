/**
 * @module @spark-appworks/spark-data:dataset-page-data-tables
 * 职责：把 pagedata.json 原始对象的每个顶层 key 归一化为一张本地数据表定义（数组为多行表，对象为单行表，基础值为单列单行表）。
 * 边界：纯函数，只读入参并产出表元数据；不创建 DataSet、不绑定 owner、不读取或写入业务数据。
 * AI用途：确认 DataSet.fromJson 对非 canonical pagedata 的表推断规则时阅读本模块。
 */
import { isRecord } from '@spark-appworks/spark-utils'

import type { DataColumn, DataRow, TableMetadata } from '../types'
import {
  dataSetAsRecord,
  inferColumnType,
  inferColumnsFromRecord,
} from './dataset-config-from-json'
import { dataRowFromRecord, dataRowFromValue } from './dataset-save-journal-support'

/** pagedata 推断出的表定义集合，key 与 tableName 一致。 */
export type DataSetPageDataTables = Record<string, Omit<TableMetadata, 'tableName'> & { tableName: string }>

/** 将整个 pagedata 的每个 key 归一化为一张表。 */
export function buildTablesFromPageData(rawPageData: Record<string, unknown>): DataSetPageDataTables {
  const tables: DataSetPageDataTables = {}

  for (const [key, val] of Object.entries(rawPageData)) {
    // 数组 → 表格行
    if (Array.isArray(val)) {
      const rows: DataRow[] = []
      let columns: DataColumn[] = []

      if (val.length === 0) {
        columns = []
      } else if (isRecord(val[0])) {
        // 对象数组：以第一个元素的键推断列
        const sample = dataRowFromRecord(val[0])
        columns = inferColumnsFromRecord(sample)
        for (const r of val) {
          if (isRecord(r)) rows.push(dataRowFromRecord(r))
        }
      } else {
        // 基础类型数组：单列 value
        columns = [{ name: 'value', type: inferColumnType(val[0]), label: 'value' }]
        for (const r of val) rows.push(dataRowFromValue(r))
      }

      tables[key] = { tableName: key, columns, views: { default: { rows } } }
      continue
    }

    // 对象 → 单行表
    const obj = dataSetAsRecord(val)
    if (obj !== null) {
      const columns = inferColumnsFromRecord(obj)
      const row = dataRowFromRecord(obj)
      tables[key] = { tableName: key, columns, views: { default: { rows: [row] } } }
      continue
    }

    // 基础类型 → 单列单行表
    tables[key] = {
      tableName: key,
      columns: [{ name: 'value', type: inferColumnType(val), label: 'value' }],
      views: { default: { rows: [dataRowFromValue(val)] } },
    }
  }

  return tables
}
