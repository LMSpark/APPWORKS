/**
 * @module @spark-appworks/spark-json-document:core/parse
 * 职责：提供 JSON Document/schema 处理中的 parse 能力，支撑 schema 标准化、审计和元数据保留。
 * 边界：只处理 JSON schema/document 结构，不耦合应用页面、Vue 组件或 AI 会话状态。
 * AI用途：校验或标准化配置 schema 时，用本模块确认 JSON 文档层的规则来源。
 */
/**
 * ═══════════════════════════════════════════════════════════════
 * core/parse.ts — JSON 文档解析与序列化
 * ═══════════════════════════════════════════════════════════════
 */

import type { JsonDocument, JsonValue } from './json-types'
import { isJsonObject, readJsonValue } from './json-types'
import { formatJsonPath } from './json-path'

/** 解析 JSON 字符串为 JsonDocument */
export function parseJsonDocument(rawText: string): JsonDocument {
  const parsed: unknown = JSON.parse(rawText)
  const document = normalizeJsonDocument(parsed)
  checkTextRoundTrip(rawText)
  return document
}

/** 格式化经校验的文档副本，避免非有限数字和数组空位被序列化为 null。 */
export function serializeJsonDocument(value: JsonDocument): string {
  return `${JSON.stringify(normalizeJsonDocument(value), null, 2)}\n`
}

/** 只有需要保留整数标识的接口明确选择原文模式。 */
type JsonIntegerOptions = Readonly<{
  /** 有限数值中，超出安全整数范围的十进制整数按原文返回字符串，其余数值仍核精度。 */
  unsafeInteger: 'string'
}>

/** 解析任意 JSON 值。默认拒绝数值舍入，空文本和非法文本抛出。 */
export function parseJsonValue(rawText: string, options?: JsonIntegerOptions): JsonValue {
  const value = requireJsonValue(JSON.parse(rawText))
  const preserved = checkTextRoundTrip(rawText, options)
  return preserved === undefined ? value : requireJsonValue(JSON.parse(preserved))
}

/** 将十进制字面量化成有效数字和十次幂，允许等价的指数记法与末尾零。 */
function decimalIdentity(token: string): string {
  const [mantissa = '', exponent] = token.split(/[eE]/u)
  const fraction = mantissa.split('.')[1]?.length ?? 0
  const digits = mantissa.replace('-', '').replace('.', '').replace(/^0+/u, '')
  if (!digits) return '0'
  let end = digits.length
  while (digits[end - 1] === '0') end--
  const power = Number(exponent ?? 0) - fraction + (digits.length - end)
  return `${token.startsWith('-') ? '-' : ''}${digits.slice(0, end)}e${power}`
}

/** 语法已由 JSON.parse 校验。原文仍须核对解析后不可见的同级重名和数值舍入。 */
function checkTextRoundTrip(text: string, options?: JsonIntegerOptions): string | undefined {
  const parts: string[] = []
  let start = 0
  const objects: Array<Set<string>> = []
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/gu)) {
    const token = match[0]
    if (token === '{') {
      objects.push(new Set())
      continue
    }
    if (token === '}') {
      objects.pop()
      continue
    }
    if (token.startsWith('"')) {
      // 只有跟冒号的字符串是字段名。解码转义后比较，不向报错方回显原文。
      const suffix = match[1]
      if (!suffix) continue
      const fields = objects.at(-1)
      const name = token.slice(0, -suffix.length)
      const key: unknown = name.includes('\\') ? JSON.parse(name) : name.slice(1, -1)
      if (!fields || typeof key !== 'string') throw new Error(`JSON 字段位置无效，字符偏移 ${match.index}`)
      if (fields.has(key)) throw new Error(`JSON 字段重复，字符偏移 ${match.index}`)
      fields.add(key)
      continue
    }
    const numeric = Number(token)
    if (options?.unsafeInteger === 'string' && !Number.isSafeInteger(numeric) && /^-?\d+$/u.test(token)) {
      parts.push(text.slice(start,match.index), JSON.stringify(token))
      start = match.index + token.length
      continue
    }
    const encoded = String(numeric)
    if (encoded !== token && decimalIdentity(encoded) !== decimalIdentity(token)) {
      throw new Error(`JSON 数值精度丢失，字符偏移 ${match.index}`)
    }
  }
  if (parts.length) return parts.join('') + text.slice(start)
  return undefined
}

/** 归一化文档并保留成员的原始类型，顶层仅允许对象或数组。 */
export function normalizeJsonDocument(value: unknown): JsonDocument {
  const narrowed = requireJsonValue(value)
  if (Array.isArray(narrowed) || isJsonObject(narrowed)) return narrowed
  throw new Error('JSON 顶层必须是对象或数组')
}

/** 文档和标量入口均按原字段与下标报告首个无效成员。 */
function requireJsonValue(value: unknown): JsonValue {
  const result = readJsonValue(value, path => {
    throw new Error(`JSON 值无效，位置 ${formatJsonPath(path)}`)
  })
  if (result === undefined) throw new Error('JSON 值无效，位置 $')
  return result
}
