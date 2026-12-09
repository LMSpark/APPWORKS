/**
 * @module @spark-appworks/spark-data:runtime-data-set-plan/plan-wire-shared
 * 职责：提供 Dataset Plan 解析与编译共用的 wire 对象校验原语，统一“必须是对象”的 fail-fast 报错格式。
 * 边界：只校验单个 wire 值的对象形态并抛带路径的错误，不理解 Plan 字段语义，也不复制或冻结输入。
 * AI用途：排查 `RUNTIME_DATA_SET_PLAN.<path>: 必须是对象` 报错来源时，用本模块确认唯一校验规则。
 */
import { isRecord } from '@spark-appworks/spark-utils'

/** 断言 Plan wire 值为普通对象（排除 null 与数组），否则按路径抛错。 */
export function object(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 必须是对象`)
  return value
}
