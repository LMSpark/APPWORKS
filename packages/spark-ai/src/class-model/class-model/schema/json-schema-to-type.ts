/**
 * @module @spark-appworks/spark-ai:class-model/class-model/schema/json-schema-to-type
 * 职责：维护 DTS DtsTypeDeclarationModel 知识链路中的 json-schema-to-type 能力，围绕 模块入口、副作用注册或内部组合逻辑 提供声明投影、协议读取、知识查询或运行时适配。
 * 边界：只服务 .d.ts => JSON => guide 的知识索引链路，不直接执行业务页面逻辑。
 * AI用途：当需要判断 DtsTypeDeclarationModel 在 class-model/class-model/json-schema-to-type 这一段如何生成、加载或投影时，用本模块定位职责。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type { JsonSchema } from '@spark-appworks/spark-json-document'

type JsonRecord = Readonly<Record<string, unknown>>

export function jsonSchemaToTypeText(schema: JsonSchema | undefined): string {
  if (schema === undefined) return 'void'
  if (schema === true) return 'unknown'
  if (schema === false) return 'never'
  if (!isRecord(schema)) return 'unknown'

  const title = schema['title']
  if (typeof title === 'string' && title.length > 0) return title

  // 同级的引用、对象成员和组合关键字同时生效。只显示引用名，避免递归展开。
  const clauses: string[] = []
  if (typeof schema.$ref === 'string') clauses.push(refName(schema.$ref))
  if (Object.hasOwn(schema, 'const')) clauses.push(JSON.stringify(schema.const))
  if (schema.enum?.length) clauses.push(schema.enum.map(value => JSON.stringify(value)).join(' | '))
  for (const item of schema.allOf ?? []) clauses.push(jsonSchemaToTypeText(item))
  for (const alternatives of [schema.anyOf, schema.oneOf]) {
    if (alternatives?.length) clauses.push(unique(alternatives.map(jsonSchemaToTypeText)).join(' | '))
  }
  if (clauses.length > 0) {
    if (isRecord(schema.properties)) clauses.push(objectTypeText(schema))
    const parts = unique(clauses)
    return parts.map(text => parts.length > 1 && text.includes(' | ') ? `(${text})` : text).join(' & ')
  }
  const type = schema['type']
  if (Array.isArray(type)) return type.map(schemaTypeToText).join(' | ')
  if (typeof type === 'string') {
    if (type === 'array') {
      const items = schema['items']
      const element = jsonSchemaToTypeText(items)
      return element.includes(' | ') || element.includes(' & ') ? `(${element})[]` : `${element}[]`
    }
    if (type === 'object') return objectTypeText(schema)
    return schemaTypeToText(type)
  }

  if (isRecord(schema['properties'])) return objectTypeText(schema)
  return 'unknown'
}

function schemaTypeToText(type: string): string {
  if (type === 'integer') return 'number'
  if (type === 'null') return 'null'
  return type
}

function objectTypeText(schema: JsonRecord): string {
  const properties = schema['properties']
  if (!isRecord(properties)) return 'Record<string, unknown>'
  const required = new Set(Array.isArray(schema['required']) ? schema['required'].filter(isString) : [])
  const parts = Object.entries(properties).map(([name, child]) => {
    const optional = required.has(name) ? '' : '?'
    return `${quotePropertyName(name)}${optional}: ${jsonSchemaToTypeText(readJsonSchema(child))}`
  })
  if (parts.length > 0) return `{ ${parts.join('; ')} }`
  const additional = schema['additionalProperties']
  return `Record<string, ${additional === false ? 'never' : jsonSchemaToTypeText(readJsonSchema(additional))}>`
}

function refName(ref: string): string {
  const modelName = modelJsonSchemaRefName(ref)
  if (modelName !== undefined) return modelName
  const value = ref.split('/').at(-1) ?? ref
  return value.replaceAll('~1', '/').replaceAll('~0', '~')
}

function modelJsonSchemaRefName(ref: string): string | undefined {
  const marker = '#/$defs/'
  const markerIndex = ref.indexOf(marker)
  if (markerIndex < 0) return undefined
  const encodedName = ref.slice(markerIndex + marker.length)
  if (encodedName.length === 0) return undefined
  return encodedName.replaceAll('~1', '/').replaceAll('~0', '~')
}

function quotePropertyName(name: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(name) ? name : JSON.stringify(name)
}

function unique(values: readonly string[]): readonly string[] {
  return [...new Set(values)]
}


function readJsonSchema(value: unknown): JsonSchema {
  if (value === true || value === false) return value
  if (isRecord(value)) return value
  return true
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}
