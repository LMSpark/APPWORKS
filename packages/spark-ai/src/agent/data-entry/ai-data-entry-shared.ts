/**
 * @module @spark-appworks/spark-ai:agent/data-entry/ai-data-entry-shared
 * 职责：提供 AI 批量录入字段校验与会话共用的普通 JSON 对象守卫，确保候选行与业务上下文只接受原型为 Object 或 null 的对象。
 * 边界：只做纯类型判定，不读取 DataView、不校验字段约束，也不复制或改写候选值。
 * AI用途：排查 AI 候选行或业务上下文为何被判定为“不是普通对象”时，用本模块确认唯一判定规则。
 */
import type {DataRow} from '@spark-appworks/spark-data'

/** 判定值为普通 JSON 对象行（排除 null、数组及非 Object/null 原型的实例）。 */
export function isRecord(value: unknown): value is DataRow {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype = Reflect.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
