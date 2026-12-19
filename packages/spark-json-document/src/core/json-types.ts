/**
 * @module @spark-appworks/spark-json-document:core/json-types
 * 职责：提供 JSON Document/schema 处理中的 json types 能力，支撑 schema 标准化、审计和元数据保留。
 * 边界：只处理 JSON schema/document 结构，不耦合应用页面、Vue 组件或 AI 会话状态。
 * AI用途：校验或标准化配置 schema 时，用本模块确认 JSON 文档层的规则来源。
 */

import { isRecord } from '@spark-appworks/spark-utils'

// ═══════════════════════════════════════════════════════════════
// 第 1 节 · JSON 值类型
// ═══════════════════════════════════════════════════════════════

/** JSON 原始值 */
type JsonPrimitive = string | number | boolean | null

/** 递归 JSON 值：原始值 | 对象 | 数组 */
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[]

/** JSON 对象：key → JsonValue 映射 */
export type JsonObject = {
  [key: string]: JsonValue
}

/** 文档顶层：对象或数组 */
export type JsonDocument = JsonObject | JsonValue[]

/** 函数/业务参数对象：运行时宽形态，key → JsonValue */
export type JsonParams = Readonly<Record<string, JsonValue>>

/**
 * 参数对象的具名字段形态。
 *
 * 与 JsonParams 不同，本类型不引入 string 索引签名，避免 keyof 退化为 string。
 * 具体业务输入应使用它，以保留字段级约束。
 */
export type JsonParamShape<TShape extends object> = Readonly<TShape>

// ═══════════════════════════════════════════════════════════════
// 第 2 节 · 运行时守卫与收窄
// ═══════════════════════════════════════════════════════════════

/** 判断值是否为 JsonObject */
export function isJsonObject(value: unknown): value is JsonObject {
  return isRecord(value)
}

/** JSON 对象的键一律作为自身可枚举数据字段写入，包括与内置属性同名的历史字段。 */
export function defineJsonField(target: JsonObject, key: string, value: JsonValue): void {
  Object.defineProperty(target, key, {value, enumerable:true, configurable:true, writable:true})
}

/** 将未知值安全收窄为 JsonValue；不符合时返回 null */
export function asJsonValue(value: unknown): JsonValue | null {
  return readJsonValue(value) ?? null
}

/** 读取一次原值并生成独立副本。undefined 表示读取失败，仅在失败回溯时记录首个无效位置。 */
export function readJsonValue(value: unknown, invalidPath?: Array<string | number>): JsonValue | undefined {
  if (typeof value === 'string' || typeof value === 'boolean' || value === null) return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (Array.isArray(value)) {
    const items: JsonValue[] = []
    for (let index = 0; index < value.length; index++) {
      const next = Object.hasOwn(value, index) ? readJsonValue(value[index], invalidPath) : undefined
      if (next === undefined) {
        invalidPath?.unshift(index)
        return undefined
      }
      items.push(next)
    }
    return items
  }
  // Date、Map 等原生容器没有可往返的 JSON 成员，不能按空记录写回。
  if (isRecord(value) && Object.prototype.toString.call(value) === '[object Object]') {
    const obj: JsonObject = {}
    for (const [key, item] of Object.entries(value)) {
      const next = readJsonValue(item, invalidPath)
      if (next === undefined) {
        invalidPath?.unshift(key)
        return undefined
      }
      defineJsonField(obj, key, next)
    }
    return obj
  }
  return undefined
}

/** 已知非容器值收窄为原始类型 */
export function toPrimitive(value: JsonValue): JsonPrimitive {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  return null
}
