/**
 * @module @spark-appworks/spark-data:dataset-crud-tool-support
 * 职责：提供数据集维护工具共用的输入处理和引用定位。
 * 边界：辅助函数不替代视图的实际查询和保存。
 * AI用途：排查结构修改涉及的名称、字段和依赖引用。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type { CrudResult } from '../types'

export function DataSetCrudToolIsCrudResult(value: unknown): value is CrudResult {
  return isRecord(value) && typeof value['success'] === 'boolean'
}