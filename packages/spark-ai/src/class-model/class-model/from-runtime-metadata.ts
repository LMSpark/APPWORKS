/**
 * @module @spark-appworks/spark-ai:class-model/class-model/from-runtime-metadata
 * 职责：维护 DTS DtsTypeDeclarationModel 知识链路中的 from-runtime-metadata 能力，围绕 runtime API metadata 提供声明投影、协议读取、知识查询或运行时适配。
 * 边界：只服务 .d.ts => JSON => guide 的知识索引链路，不直接执行业务页面逻辑。
 * AI用途：当需要判断 DtsTypeDeclarationModel 在 class-model/class-model/from-runtime-metadata 这一段如何生成、加载或投影时，用本模块定位职责。
 */
import type { JsonSchemaObject } from '@spark-appworks/spark-json-document'
import type { AiRuntimeApiMetadataJson } from '../metadata'
import type { ClassModelDocument } from './types'
import { CLASS_MODEL_DOCUMENT_VERSION } from './types'

export function createClassModelDocumentFromRuntimeApiMetadata(command: Readonly<{
  module: AiRuntimeApiMetadataJson
  schemaDefs?: Readonly<Record<string, JsonSchemaObject>>
}>): ClassModelDocument {
  return {
    schemaVersion: CLASS_MODEL_DOCUMENT_VERSION,
    rootKind: command.module.rootApi.kind,
    module: command.module,
    ...(command.schemaDefs === undefined ? {} : { $defs: command.schemaDefs }),
  }
}
