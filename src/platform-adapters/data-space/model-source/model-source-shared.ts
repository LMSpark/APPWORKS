/**
 * @module app:lowcode/data-space/model-source/model-source-shared
 * 职责：统一模型来源字段取值，声明模型配置接续状态。
 * 边界：只消费调用方传入的正式 DataView 与原始行，不查询、不缓存候选，也不放宽字段读取权限。
 * AI用途：排查来源字段为何报“不可读”或“不是标量值”时，用本模块确认唯一读取规则。
 */
import type {DataRow, DataSetCommandStatus, DataView} from '@spark-appworks/spark-data'

/** 按本次查询权限读取一个来源字段的输入。 */
export type VisibleField = Readonly<{
  /** 持有本次查询及权限的视图。 */
  context: DataView
  /** 本次查询中的原始候选行。 */
  row: DataRow
  /** 正式输出字段名。 */
  fieldName: string
  /** 仅展示字段不可读时返回空文本，必要身份不可使用此选项。 */
  optionalPresentation?: boolean
}>

/** 把来源字段值归一化为去空白文本；null/undefined 为空文本，非标量值直接报错。 */
export function scalar(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    throw new Error('模型来源字段不是标量值')
  }
  return String(value).trim()
}

/** 按本次查询字段权限读取来源字段文本；不可读时仅展示字段返回空文本，其余报错。 */
export function visible({context, row, fieldName, optionalPresentation}: VisibleField): string {
  if (context.fieldAccess(row, fieldName).read !== 'visible') {
    if (!optionalPresentation) throw new Error(`模型来源字段 ${fieldName} 不可读`)
    return ''
  }
  return scalar(row[fieldName])
}

/** 模型命令完成数据保存后仍可按原候选继续办理配置。 */
export type ModelChangeStatus = DataSetCommandStatus | 'configuration'
