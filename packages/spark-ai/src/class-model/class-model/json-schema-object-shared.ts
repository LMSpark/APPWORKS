/**
 * @module @spark-appworks/spark-ai:class-model/class-model/json-schema-object-shared
 * 职责：提供 DTS 知识链路中判定 JSON Schema 对象形态的共享守卫，供 bundle 分片压缩与 schema 投影共用。
 * 边界：只做纯类型判定，不改写 schema，也不读写 bundle 文件。
 * AI用途：当需要确认 bundle 或 schema 投影如何区分对象 schema 与布尔/缺省 schema 时，用本模块定位唯一实现。
 */
import type { JsonSchema, JsonSchemaObject } from '@spark-appworks/spark-json-document'

/** 判定 schema 为对象形态（排除 undefined、布尔 schema 与数组）。 */
export function isJsonSchemaObject(schema: JsonSchema | undefined): schema is JsonSchemaObject {
  return schema !== undefined && schema !== true && schema !== false && typeof schema === 'object' && !Array.isArray(schema)
}
