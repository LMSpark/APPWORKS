/**
 * 部门排序使用正式 Base_DepartInfo 的 DepCode。
 * 整数文本可保留数据库 bigint 精度。实际提交复核原部门查询和调用方作用域。
 */
import type {DataView} from '@spark-appworks/spark-data'

export const DEPARTMENT_ORDER_FIELD = {name: 'DepCode', label: '部门排序', actionLabel: '调整部门排序'} as const

/** 参考表单允许 16 字符。比较和提交采用规范十进制文本。 */
export function normalizeDepartmentOrder(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : ''
  if (text.length > 16 || !/^[+-]?\d+$/u.test(text)) return undefined
  return BigInt(text).toString()
}

const activeSaves = new WeakMap<DataView, () => void>()

function captureOrderDispatch(view: DataView): () => void {
  const check = activeSaves.get(view)
  if (!check) throw Error('缺少原部门排序的提交范围')
  const assertCurrent = () => {
    if (activeSaves.get(view) !== check) throw Error('原部门排序的提交范围已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/** 原详情的标准单行提交持有本次实际派发校验。 */
export async function saveDepartmentOrder(
  view: DataView, assertScope: () => void, save: () => Promise<void>,
): Promise<void> {
  const table = view.dataTable
  if (table?.modelBinding?.modelName !== 'Base_DepartInfo' || view.primaryKey !== 'rowid') {
    throw Error('排序未接入正式部门模型')
  }
  if (activeSaves.has(view)) throw Error('原部门排序正在保存')
  assertScope()
  const assertQuery = view.captureReadResult()
  table.bindFormalSaveGuard(captureOrderDispatch)
  activeSaves.set(view, () => {assertScope(); assertQuery()})
  try {
    await save()
  } finally {
    activeSaves.delete(view)
  }
}
