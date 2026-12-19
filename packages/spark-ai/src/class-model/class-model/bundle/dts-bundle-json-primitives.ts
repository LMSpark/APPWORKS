/**
 * @module @spark-appworks/spark-ai:class-model/class-model/bundle/dts-bundle-json-primitives
 * 职责：提供 DTS bundle JSON 读取用的字段级 fail-fast 原语（必填/可选字符串、数字、布尔、数组、枚举判别、JSON Schema 对象）。
 * 边界：只校验单个字段的 JSON 形态并抛带路径的错误，不理解 manifest、shard 或 model 的业务结构。
 * AI用途：加载 generated/dts-class-model 报 "<path> must be ..." 类错误时，用本模块确认字段级校验规则。
 */
import type { JsonSchema, JsonSchemaObject } from '@spark-appworks/spark-json-document'
import { isRecord } from '@spark-appworks/spark-utils'

/** 按允许的声明类别集合校验指定 JSON 字段并保留错误路径。 */
export type DeclarationKindReadCommand<T extends string> = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Record<string, unknown>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 允许解析的声明类别集合。 */
  allowed: ReadonlySet<T>
}>

/** 逐键解析对象字段并向条目解析器传递定位信息。 */
export type StringKeyedRecordReadCommand<T> = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Record<string, unknown>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 按成员位置逐项解析并校验输入。 */
  parseEntry: (value: unknown, entryPath: string) => T
}>

/** 按数组顺序解析字段中的每个条目并保留索引路径。 */
export type ArrayReadCommand<T> = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Record<string, unknown>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 按成员位置逐项解析并校验输入。 */
  parseEntry: (value: unknown, entryPath: string) => T
}>

export function readRequiredRecord(
  record: Record<string, unknown>,
  field: string,
  path: string,
): Record<string, unknown> {
  if (!Object.hasOwn(record, field)) throw new Error(`${path} is required.`)
  return requireJsonRecord(record[field], path)
}

export function readOptionalJsonSchemaObject(
  record: Record<string, unknown>,
  field: string,
  path: string,
): JsonSchemaObject | undefined {
  if (!Object.hasOwn(record, field)) return undefined
  return parseJsonSchemaObject(record[field], path)
}

export function readOptionalDeclarationKind<T extends string>(
  command: DeclarationKindReadCommand<T>,
): T | undefined {
  const { record, field } = command
  if (!Object.hasOwn(record, field)) return undefined
  return readRequiredDeclarationKind(command)
}

export function readRequiredDeclarationKind<T extends string>(
  command: DeclarationKindReadCommand<T>,
): T {
  const { record, field, path, allowed } = command
  const value = record[field]
  if (typeof value !== 'string') {
    throw new Error(`${path} must be a string.`)
  }
  for (const candidate of allowed) {
    if (candidate === value) return candidate
  }
  throw new Error(`${path} must be one of: ${[...allowed].join(', ')}`)
}

export function readOptionalJsonSchema(
  record: Record<string, unknown>,
  field: string,
  path: string,
): JsonSchema | undefined {
  if (!Object.hasOwn(record, field)) return undefined
  return parseJsonSchema(record[field], path)
}

export function parseJsonSchema(value: unknown, path: string): JsonSchema {
  if (value === true || value === false) return value
  if (isRecord(value)) return value
  throw new Error(`${path} must be a JSON Schema object or boolean.`)
}

export function parseJsonSchemaObject(value: unknown, path: string): JsonSchemaObject {
  if (!isRecord(value)) {
    throw new Error(`${path} must be a JSON Schema object.`)
  }
  return value
}

export function readRequiredStringKeyedRecord<T>(
  command: StringKeyedRecordReadCommand<T>,
): Record<string, T> {
  const { record, field, path, parseEntry } = command
  if (!Object.hasOwn(record, field)) {
    throw new Error(`${path} is required.`)
  }
  const raw = record[field]
  if (!isRecord(raw)) {
    throw new Error(`${path} must be an object.`)
  }
  const result: Record<string, T> = {}
  for (const [key, entry] of Object.entries(raw)) {
    result[key] = parseEntry(entry, `${path}.${key}`)
  }
  return result
}

export function readRequiredArray<T>(command: ArrayReadCommand<T>): readonly T[] {
  const { record, field, path, parseEntry } = command
  if (!Object.hasOwn(record, field)) {
    throw new Error(`${path} is required.`)
  }
  const raw = record[field]
  if (!Array.isArray(raw)) {
    throw new Error(`${path} must be an array.`)
  }
  return raw.map((entry, index) => parseEntry(entry, `${path}[${String(index)}]`))
}

export function readOptionalArray<T>(command: ArrayReadCommand<T>): readonly T[] | undefined {
  const { record, field } = command
  if (!Object.hasOwn(record, field)) return undefined
  return readRequiredArray(command)
}

export function readRequiredStringArray(
  record: Record<string, unknown>,
  field: string,
  path: string,
): readonly string[] {
  if (!Object.hasOwn(record, field)) {
    throw new Error(`${path} is required.`)
  }
  const raw = record[field]
  if (!Array.isArray(raw)) {
    throw new Error(`${path} must be an array.`)
  }
  return raw.map((entry, index) => {
    if (typeof entry !== 'string') {
      throw new Error(`${path}[${String(index)}] must be a string.`)
    }
    return entry
  })
}

export function readRequiredString(
  record: Record<string, unknown>,
  field: string,
  path: string,
): string {
  if (!Object.hasOwn(record, field)) {
    throw new Error(`${path} is required.`)
  }
  const value = record[field]
  if (typeof value !== 'string') {
    throw new Error(`${path} must be a string.`)
  }
  return value
}

export function readOptionalString(
  record: Record<string, unknown>,
  field: string,
  path: string,
): string | undefined {
  if (!Object.hasOwn(record, field)) return undefined
  const value = record[field]
  if (typeof value !== 'string') {
    throw new Error(`${path} must be a string.`)
  }
  return value
}

export function readRequiredNumber(
  record: Record<string, unknown>,
  field: string,
  path: string,
): number {
  if (!Object.hasOwn(record, field)) {
    throw new Error(`${path} is required.`)
  }
  const value = record[field]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number.`)
  }
  return value
}

export function readRequiredBoolean(
  record: Record<string, unknown>,
  field: string,
  path: string,
): boolean {
  if (!Object.hasOwn(record, field)) {
    throw new Error(`${path} is required.`)
  }
  const value = record[field]
  if (typeof value !== 'boolean') {
    throw new Error(`${path} must be a boolean.`)
  }
  return value
}

export function readOptionalBoolean(
  record: Record<string, unknown>,
  field: string,
  path: string,
): boolean | undefined {
  if (!Object.hasOwn(record, field)) return undefined
  return readRequiredBoolean(record, field, path)
}

export function requireJsonRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value
}
