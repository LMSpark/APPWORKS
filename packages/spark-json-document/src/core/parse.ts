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
import { formatJsonPath, type JsonPath } from './json-path'

/** 解析 JSON 字符串为 JsonDocument */
export function parseJsonDocument(rawText: string): JsonDocument {
  const parsed: unknown = JSON.parse(rawText)
  const document = normalizeJsonDocument(parsed)
  checkNumberRoundTrip(rawText)
  return document
}

/** 格式化经校验的文档副本，避免非有限数字和数组空位被序列化为 null。 */
export function serializeJsonDocument(value: JsonDocument): string {
  return `${JSON.stringify(normalizeJsonDocument(value), null, 2)}\n`
}

/** 解析任意 JSON 值。空文本和非法文本抛出，JSON null 是合法值。 */
export function parseJsonValue(rawText: string): JsonValue {
  const value = requireJsonValue(JSON.parse(rawText))
  checkNumberRoundTrip(rawText)
  return value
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

/** 仅在语法和有限值校验通过后核对原文。跳过字符串，拒绝读写会改变数值的字段。 */
function checkNumberRoundTrip(text: string): void {
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/gu)) {
    const token = match[0]
    if (token.startsWith('"')) continue
    const encoded = String(Number(token))
    if (encoded !== token && decimalIdentity(encoded) !== decimalIdentity(token)) {
      throw new Error(`JSON 数值精度丢失，字符偏移 ${match.index}`)
    }
  }
}

/** 归一化文档并保留成员的原始类型，顶层仅允许对象或数组。 */
export function normalizeJsonDocument(value: unknown): JsonDocument {
  const narrowed = requireJsonValue(value)
  if (Array.isArray(narrowed) || isJsonObject(narrowed)) return narrowed
  throw new Error('JSON 顶层必须是对象或数组')
}

/** 文档和标量入口均按原字段与下标报告首个无效成员。 */
function requireJsonValue(value: unknown): JsonValue {
  const path: JsonPath = []
  const result = readJsonValue(value, path)
  if (result === undefined) throw new Error(`JSON 值无效，位置 ${formatJsonPath(path)}`)
  return result
}
