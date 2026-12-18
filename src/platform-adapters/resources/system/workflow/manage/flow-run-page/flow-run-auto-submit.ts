/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/flow-run-auto-submit
 * 职责：解析 CanAutoSubmitAfter 响应，决定是否链式提交。
 * 边界：仅兼容已有返回格式，解析本身不执行后继命令。
 * AI用途：读取后继判断时按已知返回字段识别显式允许值。
 */
import {isRecord} from '@spark-appworks/spark-utils'

export function readCanAutoSubmitAfter(result: unknown): boolean {
  if (result === true) return true
  if (result === false) return false
  if (typeof result === 'string') {
    const text = result.trim().toLowerCase()
    if (text === 'true' || text === '1') return true
    if (text === 'false' || text === '0') return false
  }
  if (!isRecord(result)) return false
  for (const key of ['canAutoSubmit', 'CanAutoSubmit', 'autoSubmit', 'AutoSubmit', 'Result', 'result']) {
    const value = result[key]
    if (value === true) return true
    if (value === false) return false
  }
  return false
}