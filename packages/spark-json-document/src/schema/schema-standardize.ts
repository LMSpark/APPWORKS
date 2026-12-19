/**
 * @module @spark-appworks/spark-json-document:schema/schema-standardize
 * 职责：提供 JSON 文档和 schema 处理中的 schema-standardize 能力，围绕 StandardJsonSchema、StandardJsonSchemaObject 管理 schema 标准化、解析、校验或树策略。
 * 边界：只处理 JSON/schema/tree 抽象，不依赖 SPARK 页面运行时，也不直接操作业务 DataSet。
 * AI用途：生成或校验 JSON 配置结构时，用本模块确认 schema/schema-standardize 的 schema 语义。
 */
/**
 * Canonicalize JSON Schema fragments to Draft 2020-12 shapes used by spark-json-document.
 *
 * Every schema node — primitives, pooled $defs, arrays, objects — must pass this pass.
 */

import { isRecord } from '@spark-appworks/spark-utils'
import type { JsonSchemaType } from './schema-types'
import { isJsonLiteralValue } from './schema-helpers'

export const JSON_SCHEMA_DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema'

/** JSON Schema enum/const 可承载的 JSON 标量值。 */
type JsonLiteralValue = string | number | boolean | null

const VALID_SCHEMA_TYPES = new Set([
  'null',
  'boolean',
  'object',
  'array',
  'number',
  'integer',
  'string',
])

const SCHEMA_KEY_ORDER = [
  '$schema',
  '$ref',
  'type',
  'title',
  'description',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'prefixItems',
  'enum',
  'const',
  'anyOf',
  'oneOf',
  'allOf',
  'not',
  '$defs',
] as const

/** 标准化后的完整约束，保留布尔模式和对象模式，false 表示不允许任何值。 */
export type StandardJsonSchema = boolean | StandardJsonSchemaObject

/** 按关键字组织的对象模式，可声明引用、类型和组合约束，保留未专门建模的扩展关键字。 */
export type StandardJsonSchemaObject = {
  [keyword: string]: unknown
    /** 标明当前文档采用的 JSON Schema 方言。 */
$schema?: string
    /** 指向复用约束的引用地址，按当前文档作用域解析。 */
$ref?: string
    /** 类型标识。 */
type?: JsonSchemaType | readonly JsonSchemaType[]
    /** 按对象成员名组织约束，是否必填另由 required 指定。 */
properties?: Readonly<Record<string, StandardJsonSchema>>
    /** 是否必填。 */
required?: readonly string[]
    /** 约束数组中不由前缀位置规则覆盖的其余元素。 */
items?: StandardJsonSchema
    /** 按索引约束数组开头各位置的元素。 */
prefixItems?: readonly StandardJsonSchema[]
    /** 决定如何校验未被已声明属性规则覆盖的对象成员。 */
additionalProperties?: StandardJsonSchema
    /** 可接受的值集合，匹配时保留原始 JSON 类型。 */
enum?: readonly JsonLiteralValue[]
    /** 限制输入必须与指定的单个 JSON 值相等。 */
const?: JsonLiteralValue
    /** 至少满足一个候选约束即可通过。 */
anyOf?: readonly StandardJsonSchema[]
    /** 必须恰好满足一个候选约束。 */
oneOf?: readonly StandardJsonSchema[]
    /** 输入须同时满足列表中的全部约束。 */
allOf?: readonly StandardJsonSchema[]
    /** 排除满足该子约束的输入。 */
not?: StandardJsonSchema
    /** 显示标题。 */
title?: string
    /** 供使用方阅读的约束用途说明，不参与值的匹配。 */
description?: string
    /** 在当前文档中按名称存放可被引用的子约束。 */
$defs?: Readonly<Record<string, StandardJsonSchema>>
}

export function standardizeJsonSchema(value: unknown): StandardJsonSchema {
  if (typeof value === 'boolean') return value
  if (!isPlainObject(value)) return true

  if (typeof value.$ref === 'string' && value.$ref.trim().length > 0) {
    return sortSchemaKeys({
      $ref: value.$ref.trim(),
      ...pickReferenceSchemaMeta(value),
    })
  }

  const literalOnly = normalizeLiteralOnlySchema(value)
  if (literalOnly !== undefined) return literalOnly

  if (hasLegacyFunctionSchemaType(value)) return true

  const nullableUnion = tryStandardizeNullableUnion(value)
  if (nullableUnion !== undefined) return nullableUnion

  for (const keyword of ['anyOf', 'oneOf', 'allOf'] as const) {
    const branches = value[keyword]
    if (Array.isArray(branches) && branches.length === 1) {
      return mergeSchemaAnnotations(standardizeJsonSchema(branches[0]), value)
    }
  }

  const schemaType = sanitizeSchemaType(value.type)
  const singleConst = readSingleValueConst(value, schemaType)
  if (singleConst !== undefined) {
    return sortSchemaKeys(pickLiteralSchemaMeta(value, { const: singleConst }))
  }

  const output: StandardJsonSchemaObject = {}

  if (typeof value.$schema === 'string' && value.$schema.trim().length > 0) {
    output.$schema = value.$schema.trim()
  }
  if (value.title !== undefined) output.title = value.title
  if (value.description !== undefined) output.description = value.description

  if (schemaType !== undefined) output.type = schemaType

  if (Array.isArray(value.enum) && value.enum.length > 0 && !isRedundantBooleanEnum(schemaType, value.enum)) {
    output.enum = Array.from(value.enum)
  }

  if (value.properties !== undefined) {
    output.properties = mapSchemaRecord(value.properties)
  }

  if (Array.isArray(value.required) && value.required.length > 0) {
    output.required = Array.from(value.required)
  }

  if (value.additionalProperties !== undefined) {
    output.additionalProperties = standardizeJsonSchema(value.additionalProperties)
  }

  if (value.not !== undefined) {
    output.not = standardizeJsonSchema(value.not)
  }

  if (value.$defs !== undefined && isPlainObject(value.$defs)) {
    output.$defs = Object.fromEntries(
      Object.entries(value.$defs).map(([name, definition]) => [name, standardizeJsonSchema(definition)]),
    )
  }

  for (const keyword of ['anyOf', 'oneOf', 'allOf'] as const) {
    const branches = value[keyword]
    if (Array.isArray(branches) && branches.length > 1) {
      const simplified = simplifyCombinatorBranches(keyword, branches)
      if (simplified.length === 1) {
        return standardizeJsonSchema(simplified[0])
      }
      output[keyword] = simplified
    }
  }

  if (isArraySchemaType(output.type) || value.items !== undefined || value.prefixItems !== undefined) {
    return sortSchemaKeys(standardizeArraySchema(output, value))
  }

  if (output.type === 'object' || output.properties !== undefined) {
    output.type ??= 'object'
    const titleOnlyStub = output.properties === undefined
      && output.additionalProperties === undefined
      && typeof output.title === 'string'
    if (!titleOnlyStub && output.properties === undefined && output.additionalProperties === undefined) {
      output.additionalProperties = true
    }
    if (output.properties !== undefined && Object.keys(output.properties).length === 0 && output.additionalProperties === undefined) {
      output.additionalProperties = false
    }
  }

  if (Object.keys(output).length === 0) return true
  return sortSchemaKeys(output)
}

function standardizeArraySchema(
  output: StandardJsonSchemaObject,
  source: StandardJsonSchemaObject,
): StandardJsonSchemaObject {
  const arraySchema: StandardJsonSchemaObject = {
    ...output,
    type: 'array',
  }

  if (Array.isArray(source.prefixItems)) {
    arraySchema.prefixItems = source.prefixItems.map(item => standardizeJsonSchema(item))
  }

  if (source.items !== undefined) {
    arraySchema.items = standardizeJsonSchema(source.items)
  } else if (arraySchema.prefixItems === undefined) {
    arraySchema.items = true
  }

  return arraySchema
}

function tryStandardizeNullableUnion(value: StandardJsonSchemaObject): StandardJsonSchema | undefined {
  if (!Array.isArray(value.anyOf) || value.anyOf.length !== 2) return undefined

  const branches = value.anyOf.map(branch => standardizeJsonSchema(branch))
  const nullBranchIndex = branches.findIndex(branch => isNullOnlySchema(branch))
  if (nullBranchIndex < 0) return undefined

  const otherBranch = branches[nullBranchIndex === 0 ? 1 : 0]
  if (!isPlainObject(otherBranch) || otherBranch.type === undefined) return undefined

  // 仅扩展类型不能使 null 绕过枚举、组合或否定约束。
  if (otherBranch.enum || otherBranch.anyOf || otherBranch.oneOf || otherBranch.allOf || otherBranch.not !== undefined) return undefined
  const otherType = otherBranch.type
  const mergedType = typeof otherType === 'string'
    ? sortUnionTypes([otherType, 'null'])
    : sortUnionTypes([...otherType, 'null'])

  return sortSchemaKeys({
    ...otherBranch,
    type: mergedType,
  })
}

function normalizeLiteralOnlySchema(value: StandardJsonSchemaObject): StandardJsonSchema | undefined {
  if (value.type === 'null' || value.const === null) {
    return sortSchemaKeys(pickLiteralSchemaMeta(value, { type: 'null' }))
  }
  if (value.const !== undefined) {
    return isJsonLiteralValue(value.const)
      ? sortSchemaKeys(pickLiteralSchemaMeta(value, { const: value.const }))
      : undefined
  }
  return undefined
}

function pickLiteralSchemaMeta(
  source: StandardJsonSchemaObject,
  body: StandardJsonSchemaObject,
): StandardJsonSchemaObject {
  return {
    ...(source.$schema !== undefined ? { $schema: source.$schema } : {}),
    ...(source.title !== undefined ? { title: source.title } : {}),
    ...(source.description !== undefined ? { description: source.description } : {}),
    ...body,
  }
}

function pickReferenceSchemaMeta(source: StandardJsonSchemaObject): StandardJsonSchemaObject {
  return {
    ...(source.description !== undefined ? { description: source.description } : {}),
  }
}

function mergeSchemaAnnotations(
  schema: StandardJsonSchema,
  source: StandardJsonSchemaObject,
): StandardJsonSchema {
  const description = typeof source.description === 'string' && source.description.trim().length > 0
    ? source.description
    : undefined
  if (description === undefined) return schema
  // 单分支 allOf/anyOf/oneOf 常用于“命名类型 $ref + 参数语义”包装；
  // 展开时必须保留外层 description，否则 ClassModel 的 @param 语义会在池化前丢失。
  if (schema === true) return { description }
  if (schema === false) return schema
  if (typeof schema.description === 'string' && schema.description.trim().length > 0) return schema
  return sortSchemaKeys({ ...schema, description })
}

function isNullOnlySchema(branch: StandardJsonSchema): boolean {
  if (!isPlainObject(branch)) return false
  if (branch.const === null) return true
  return branch.type === 'null'
    && branch.const === undefined
    && Object.keys(branch).every(key => key === 'type' || key === 'title' || key === 'description')
}

/** 每个候选值按命中的分支数判定。只在并集内允许提前合并互补的布尔分支。 */
function simplifyCombinatorBranches(
  keyword: 'anyOf' | 'oneOf' | 'allOf',
  branches: readonly unknown[],
): readonly StandardJsonSchema[] {
  const normalized = branches.map(branch => standardizeJsonSchema(branch))
  const counts = new Map<JsonLiteralValue, number>()
  for (const branch of normalized) {
    const values = readLiteralBranchValues(branch)
    if (values === undefined) return keyword === 'anyOf' ? collapseBooleanConstBranches(normalized) : normalized
    for (const value of new Set(values)) counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  const uniqueValues = [...counts.keys()].filter(value =>
    keyword === 'anyOf' || counts.get(value) === (keyword === 'oneOf' ? 1 : branches.length))
  if (uniqueValues.length === 0) return [{ not: true }]
  if (uniqueValues.length === 2 && uniqueValues.includes(false) && uniqueValues.includes(true)) {
    return [{ type: 'boolean' }]
  }
  const onlyValue = uniqueValues[0]
  return uniqueValues.length === 1 && onlyValue !== undefined
    ? [{ const: onlyValue }]
    : [{ enum: uniqueValues }]
}

function readLiteralBranchValues(branch: StandardJsonSchema): readonly JsonLiteralValue[] | undefined {
  if (!isPlainObject(branch)) return undefined
  if (!isLiteralOnlyBranch(branch)) return undefined
  if (branch.const !== undefined) {
    return isJsonLiteralValue(branch.const) ? [branch.const] : undefined
  }
  if (branch.type === 'null') return [null]
  if (Array.isArray(branch.enum) && branch.enum.length > 0) {
    return branch.enum.every(isJsonLiteralValue) ? [...branch.enum] : undefined
  }
  return undefined
}

function isLiteralOnlyBranch(branch: StandardJsonSchemaObject): boolean {
  const allowedKeys = new Set(['type', 'enum', 'const', 'title', 'description'])
  return Object.keys(branch).every(key => allowedKeys.has(key))
}


function collapseBooleanConstBranches(branches: readonly StandardJsonSchema[]): readonly StandardJsonSchema[] {
  const hasFalse = branches.some(branch => isPlainObject(branch) && branch.const === false)
  const hasTrue = branches.some(branch => isPlainObject(branch) && branch.const === true)
  if (!hasFalse || !hasTrue) return branches

  const rest = branches.filter(branch =>
    !(isPlainObject(branch) && (branch.const === false || branch.const === true)))
  return [{ type: 'boolean' }, ...rest]
}

function readSingleValueConst(
  value: StandardJsonSchemaObject,
  schemaType: JsonSchemaType | readonly JsonSchemaType[] | undefined,
): string | number | boolean | null | undefined {
  if (value.const !== undefined) {
    const constValue: unknown = value.const
    return isJsonLiteralValue(constValue) ? constValue : undefined
  }
  if (!Array.isArray(value.enum) || value.enum.length !== 1) return undefined
  const onlyValue: unknown = value.enum[0]
  if (schemaType === 'boolean' && typeof onlyValue === 'boolean') return onlyValue
  if (schemaType === 'string' && typeof onlyValue === 'string') return onlyValue
  if ((schemaType === 'number' || schemaType === 'integer') && typeof onlyValue === 'number') return onlyValue
  if (schemaType === 'null' && onlyValue === null) return null
  return undefined
}

function mapSchemaRecord(record: Readonly<Record<string, unknown>>): Record<string, StandardJsonSchema> {
  return Object.fromEntries(
    Object.entries(record).map(([name, schema]) => [name, standardizeJsonSchema(schema)]),
  )
}

function sanitizeSchemaType(typeValue: unknown): JsonSchemaType | readonly JsonSchemaType[] | undefined {
  if (typeof typeValue === 'string') {
    return isJsonSchemaType(typeValue) ? typeValue : undefined
  }
  if (!Array.isArray(typeValue) || typeValue.length === 0) return undefined

  const normalized = [...new Set(
    typeValue.filter((item): item is JsonSchemaType => typeof item === 'string' && isJsonSchemaType(item)),
  )]
  if (normalized.length === 0) return undefined
  const firstType = normalized[0]
  if (normalized.length === 1) return firstType
  return sortUnionTypes(normalized)
}

function isJsonSchemaType(value: string): value is JsonSchemaType {
  return VALID_SCHEMA_TYPES.has(value)
}

function sortUnionTypes(types: readonly JsonSchemaType[]): readonly JsonSchemaType[] {
  const order: readonly JsonSchemaType[] = ['null', 'boolean', 'integer', 'number', 'string', 'array', 'object']
  return [...types].sort((left, right) => order.indexOf(left) - order.indexOf(right))
}

function isArraySchemaType(typeValue: JsonSchemaType | readonly JsonSchemaType[] | undefined): boolean {
  if (typeValue === 'array') return true
  return Array.isArray(typeValue) && typeValue.includes('array')
}

function isRedundantBooleanEnum(
  typeValue: JsonSchemaType | readonly JsonSchemaType[] | undefined,
  enumValues: readonly unknown[],
): boolean {
  if (typeValue !== 'boolean') return false
  if (enumValues.length !== 2) return false
  return enumValues.includes(false) && enumValues.includes(true)
}

function sortSchemaKeys(schema: StandardJsonSchemaObject): StandardJsonSchemaObject {
  const sorted: Record<string, unknown> = {}
  for (const key of SCHEMA_KEY_ORDER) {
    const value = schema[key]
    if (value !== undefined) sorted[key] = value
  }
  for (const [key, value] of Object.entries(schema)) {
    if (sorted[key] === undefined) sorted[key] = value
  }
  return sorted
}

function isPlainObject(value: unknown): value is StandardJsonSchemaObject {
  return isRecord(value)
}

function hasLegacyFunctionSchemaType(value: StandardJsonSchemaObject): boolean {
  const record: Readonly<Record<string, unknown>> = value
  return record['type'] === 'function'
}
