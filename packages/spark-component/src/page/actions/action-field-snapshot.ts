/**
 * @module @spark-appworks/spark-component:page/actions/action-field-snapshot
 * 职责：保存动作确认时的字段快照，比较实际值与待写草稿。
 * 边界：不推导权限、不派发保存，字段可见性来自原行。
 * AI用途：核查确认期间同一目标的值或草稿是否发生变化。
 */
import {toRaw} from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {deepClone, isRecord} from '@spark-appworks/spark-utils'

/** 递归比较确认前后的字段、数组和日期，保留缺失属性与显式空值的区别。 */
export function sameFormValue(original: unknown, current: unknown): boolean {
  if (Object.is(original,current)) return true
  if (original instanceof Date) return current instanceof Date && original.getTime() === current.getTime()
  if (Array.isArray(original)) return Array.isArray(current) && original.length === current.length
    && original.every((value,index) => sameFormValue(value,current[index]))
  if (!isRecord(original) || !isRecord(current) || Object.getPrototypeOf(original) !== Object.prototype
    || Object.getPrototypeOf(current) !== Object.prototype) return false
  return Object.keys(original).length === Object.keys(current).length
    && Object.entries(original).every(([key,value]) => Object.hasOwn(current,key) && sameFormValue(value,current[key]))
}

/** 仅核对本次写入字段。不可读的原值不进入快照，其他字段的本地编辑不阻断当前动作。 */
export function capturePatchFields(view: DataView, row: DataRow, fields: string[]) {
  if (!fields.length) return () => true
  const key = view.getPkKey(row)
  if (key === undefined) return () => false
  const snapshot = () => {
    const draft = view.getEditingPatch(key)
    return fields.map(field => {
      const read = view.fieldAccess(row, field).read
      return {
        read,
        ...(read === 'visible' && Object.hasOwn(row, field) ? {value: toRaw(row[field])} : {}),
        ...(draft && Object.hasOwn(draft, field) ? {draft: toRaw(draft[field])} : {}),
      }
    })
  }
  const original = deepClone(snapshot())
  return () => sameFormValue(original, snapshot())
}
