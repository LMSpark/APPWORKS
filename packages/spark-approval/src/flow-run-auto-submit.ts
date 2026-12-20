/**
 * @module @spark-appworks/spark-approval:flow-run-auto-submit
 * 职责：区分办理查询的正式布尔结果和仅供历史展示的后继标志。
 * 边界：仅兼容已有返回格式，解析本身不执行后继命令。
 * AI用途：读取后继判断时按已知返回字段识别显式允许值。
 */
import {isRecord} from '@spark-appworks/spark-utils'

/** 正式查询只接受布尔值，未知时由原查询报错。兼容读取的标志不得驱动后继命令。 */
export function readCanAutoSubmitAfter(result: unknown, source: 'formal' | 'legacy'): boolean {
  if (typeof result === 'boolean') return result
  if (source !== 'legacy') throw Error('自动后继判断未返回正式布尔结果')
  if (typeof result === 'string') {
    const text = result.trim().toLowerCase()
    if (text === 'true' || text === '1') return true
    if (text === 'false' || text === '0') return false
  }
  if (!isRecord(result)) return false
  // 兼容字段同时出现时必须一致，不能由字段顺序决定是否继续。
  const flags = ['canAutoSubmit', 'CanAutoSubmit', 'autoSubmit', 'AutoSubmit', 'Result', 'result']
    .filter(key => Object.hasOwn(result, key))
  return flags.length > 0 && flags.every(key => result[key] === true)
}
