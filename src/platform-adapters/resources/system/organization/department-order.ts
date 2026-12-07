/**
 * 部门排序使用正式 Base_DepartInfo 的 DepCode。
 * 整数文本可保留数据库 bigint 精度。实际提交复核原部门查询和调用方作用域。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {saveOrganizationRecord} from './organization-record-save'

export const DEPARTMENT_ORDER_FIELD = {name: 'DepCode', label: '部门排序', actionLabel: '调整部门排序'} as const

/** 参考表单允许 16 字符。比较和提交采用规范十进制文本。 */
export function normalizeDepartmentOrder(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : ''
  if (text.length > 16 || !/^[+-]?\d+$/u.test(text)) return undefined
  return BigInt(text).toString()
}

/** 原详情的标准单行提交持有本次实际派发校验。 */
export async function saveDepartmentOrder(
  view: DataView, assertScope: () => void, save: () => Promise<void>,
): Promise<void> {
  const table = view.dataTable
  if (table?.modelBinding?.modelName !== 'Base_DepartInfo' || view.primaryKey !== 'rowid') {
    throw Error('排序未接入正式部门模型')
  }
  await saveOrganizationRecord(view, assertScope, save)
}
