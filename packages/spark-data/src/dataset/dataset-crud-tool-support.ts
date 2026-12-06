/**
 * @module @spark-appworks/spark-data:dataset-crud-tool-support
 * DataSetCrudTool 模块级纯辅助函数。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type { CrudResult } from '../types'

export function DataSetCrudToolIsCrudResult(value: unknown): value is CrudResult {
  return isRecord(value) && typeof value['success'] === 'boolean'
}