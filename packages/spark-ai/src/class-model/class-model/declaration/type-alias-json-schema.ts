/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/type-alias-json-schema
 * 职责：从类型别名 JSON Schema 体生成正式 Draft 2020 文档。
 * 边界：只组装 schema 文档，不注册 ClassModelDeclarationSchema 索引。
 * AI用途：类型别名 jsonSchema 附着缺失或低信息过滤时，用本模块核对生成条件。
 */
import {
  buildStandaloneTypeSchema,
  finalizeDraft2020SchemaDocument,
  modelDescription,
} from '../schema/json-schema-emit'
import type { typeNodeToJsonSchema } from './dts-type-schema'

export function typeAliasJsonSchema(command: Readonly<{
  className: string
  jsdoc: string
  schema: ReturnType<typeof typeNodeToJsonSchema>
}>): ReturnType<typeof finalizeDraft2020SchemaDocument> | undefined {
  if (isLowInformationTypeAliasSchema(command.schema)) return undefined
  const description = modelDescription(command.jsdoc)
  return finalizeDraft2020SchemaDocument(
    buildStandaloneTypeSchema({
      title: command.className,
      ...(description === undefined ? {} : { description }),
      body: command.schema,
    }),
    command.className,
  )
}

export function isLowInformationTypeAliasSchema(schema: ReturnType<typeof typeNodeToJsonSchema>): boolean {
  if (typeof schema === 'boolean') return true
  if (typeof schema !== 'object' || Array.isArray(schema)) return false
  return schema.type === 'object'
    && schema.properties === undefined
    && schema.required === undefined
    && schema.additionalProperties === undefined
    && schema.items === undefined
    && schema.prefixItems === undefined
    && schema.anyOf === undefined
    && schema.oneOf === undefined
    && schema.allOf === undefined
    && schema.not === undefined
    && schema.$ref === undefined
}