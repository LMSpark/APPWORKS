/**
 * @module @spark-appworks/spark-ai:class-model/class-model/bundle/dts-bundle-shard-compaction
 * 职责：把内存投影的 DtsTypeDeclarationModel 压缩成可落盘的 per-file shard JSON，并把跨文件类型引用改写为 $ref。
 * 边界：只做 shard 持久化形态投影与 $ref 目标解析，不读写文件、不生成 manifest，也不检测 JSDoc 语义缺口。
 * AI用途：定位 shard 中 $defs/$ref 缺失、持久化字段裁剪或跨文件引用错误时，用本模块确认压缩与引用改写规则。
 */
import ts from 'typescript'

import { DTS_FILE_PROJECTION_VERSION, type DtsFileProjectionBundleJson, type DtsFileProjectionDocument } from './dts-bundle-types'
import type { AttributeMeta, DtsTypeDeclarationModel, ConstructorMeta, MethodMeta, ComponentProfileMeta } from '../types'
import type { JsonSchema, JsonSchemaObject } from '@spark-appworks/spark-json-document'
import { canRenderMethodSignatureFromTypeTree, resolveMethodReturnType } from '../declaration/dts-type-meta-ops'
import { isClassModelEmitPath, sourceFileFromEmitPath } from './class-model-emit-path'
import { normalizeRepoPath } from '../declaration/dts-ast-utils'
import { typeAliasJsonSchema } from '../declaration/project-from-declarations'
import { attachModelJsonSchemas } from '../schema/class-model-to-json-schema'
import type { ClassModelDeclarationSchema } from '../schema/class-model-declaration-schema'
import { stripRedundantModelSchemas } from '../schema/class-model-schema-projection'
import { modelJsonSchemaRefForBundleFile } from '../schema/model-json-schema-ref'
import { isJsonSchemaObject } from '../json-schema-object-shared'
import { dtsSourcePathToBundleRelativeJson } from './dts-bundle-url'

/** 单个 shard 内可被 $ref 指向的跨文件类型声明目标。 */
export type TypeReferenceTarget = Readonly<{
  /** 引用所指向的原声明名称。 */
  targetName: string
  /** 定位被引用声明的来源文件。 */
  targetSourcePath: string
}>

/** shard 压缩时解析 $ref 所需的构建上下文。 */
type BundleSchemaRefContext = Readonly<{
  /** 将源文件定位转换为仓内相对路径的根目录。 */
  repoRoot: string
  /** 复用当前编译程序进行声明类型解析的服务。 */
  declarationSchema: ClassModelDeclarationSchema
  /** 当前投影所对应的源码路径。 */
  currentSourcePath: string
  /** 构造相对引用时所在的目录分片文件。 */
  currentBundleFile: string
  /** 按来源文件索引已投影的模型名。 */
  projectedClassNamesBySourcePath: ReadonlyMap<string, ReadonlySet<string>>
  /** 按来源文件索引可作结构引用的模型名。 */
  schemaClassNamesBySourcePath: ReadonlyMap<string, ReadonlySet<string>>
  /** 从引用位置追踪到原始类型声明的索引。 */
  typeReferenceIndex: ReadonlyMap<string, ReadonlyMap<string, TypeReferenceTarget>>
}>

/** 把单文件投影压缩为持久化 shard JSON：裁剪冗余字段、抽取 $defs，并把类型引用改写为跨文件 $ref。 */
export function compactDtsFileProjectionForBundle(
  projection: DtsFileProjectionDocument,
  refContext: BundleSchemaRefContext,
): DtsFileProjectionBundleJson {
  const models: Record<string, DtsTypeDeclarationModel> = {}
  for (const [className, model] of Object.entries(projection.models)) {
    models[className] = compactClassModelForBundle(model, refContext)
  }
  const modelsWithJsonSchema = attachModelJsonSchemas(models)
  const persistedModels: Record<string, unknown> = {}
  const schemaDefs: Record<string, JsonSchemaObject> = {}
  for (const [className, model] of Object.entries(modelsWithJsonSchema)) {
    const stripped = stripRedundantModelSchemas(model)
    const jsonSchema = compactPersistedJsonSchemaForBundle(stripped)
    if (jsonSchema !== undefined) schemaDefs[className] = jsonSchema
    persistedModels[className] = compactPersistedClassModelForBundle(stripped)
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    schemaVersion: DTS_FILE_PROJECTION_VERSION,
    module: projection.module,
    $defs: schemaDefs,
    ...(projection.generatedAt === undefined ? {} : { generatedAt: projection.generatedAt }),
    models: persistedModels,
  }
}

function compactPersistedClassModelForBundle(model: DtsTypeDeclarationModel): Record<string, unknown> {
  const component = componentProfileFromModel(model)
  return {
    name: model.name,
    jsdoc: model.jsdoc,
    declarationKind: model.declarationKind,
    ...(component === undefined ? {} : { component }),
    ...compactPersistedShapePayloadForBundle(model),
  }
}

export function componentProfileFromModel(model: DtsTypeDeclarationModel): ComponentProfileMeta | undefined {
  const explicit = model.component
  if (explicit !== undefined && Object.keys(explicit).length > 0) return explicit
  const provenance = model.provenance
  if (provenance === undefined) return undefined
  const component: ComponentProfileMeta = {
    ...(provenance.componentName === undefined ? {} : { name: provenance.componentName }),
    ...(provenance.componentType === undefined ? {} : { type: provenance.componentType }),
    ...(provenance.componentLevel === undefined ? {} : { level: provenance.componentLevel }),
    ...(provenance.componentLayer === undefined ? {} : { layer: provenance.componentLayer }),
    ...(provenance.componentDirectory === undefined ? {} : { directory: provenance.componentDirectory }),
  }
  return Object.keys(component).length === 0 ? undefined : component
}

function compactPersistedShapePayloadForBundle(model: DtsTypeDeclarationModel): Record<string, unknown> {
  if (model.declarationKind === 'class') {
    const payload = model.classDecl
    const attributes = payload.members.attributes.map(compactPersistedAttributeMetaForBundle)
    const methods = payload.members.methods.map(compactPersistedMethodMetaForBundle)
    return {
      classDecl: {
        constructorMeta: compactPersistedConstructorMetaForBundle(payload.constructorMeta),
        ...(payload.declarationRelations === undefined ? {} : { declarationRelations: payload.declarationRelations }),
        members: {
          ...(attributes.length === 0 ? {} : { attributes }),
          ...(methods.length === 0 ? {} : { methods }),
        },
      },
    }
  }
  if (model.declarationKind === 'interface') {
    const payload = model.interfaceDecl
    const attributes = payload.members.attributes.map(compactPersistedAttributeMetaForBundle)
    const methods = payload.members.methods.map(compactPersistedMethodMetaForBundle)
    return {
      interfaceDecl: {
        ...(payload.declarationRelations === undefined ? {} : { declarationRelations: payload.declarationRelations }),
        members: {
          ...(attributes.length === 0 ? {} : { attributes }),
          ...(methods.length === 0 ? {} : { methods }),
        },
      },
    }
  }
  if (model.declarationKind === 'typeAlias') {
    const payload = model.typeAlias
    const attributes = payload.members.attributes.map(compactPersistedAttributeMetaForBundle)
    const methods = payload.members.methods.map(compactPersistedMethodMetaForBundle)
    return {
      typeAlias: {
        declarationTypeText: payload.declarationTypeText,
        ...(payload.declarationRelations === undefined ? {} : { declarationRelations: payload.declarationRelations }),
        members: {
          ...(attributes.length === 0 ? {} : { attributes }),
          ...(methods.length === 0 ? {} : { methods }),
        },
      },
    }
  }
  return {
    enumDecl: {
      members: model.enumDecl.members.map(compactPersistedAttributeMetaForBundle),
    },
  }
}

function compactPersistedJsonSchemaForBundle(model: DtsTypeDeclarationModel): JsonSchemaObject | undefined {
  if (model.jsonSchema === undefined) return undefined
  const jsonSchema: Record<string, unknown> = { ...model.jsonSchema }
  const description = jsonSchema['description']
  const modelDescription = model.jsdoc.trim()
  if (typeof description === 'string' && description === modelDescription) {
    delete jsonSchema['description']
  }
  return jsonSchema
}

function compactPersistedConstructorMetaForBundle(constructorMeta: ConstructorMeta): Record<string, unknown> {
  return {
    ...(constructorMeta.jsdoc.length === 0 ? {} : { jsdoc: constructorMeta.jsdoc }),
    ...(constructorMeta.signatureText === undefined ? {} : { signatureText: constructorMeta.signatureText }),
    ...(constructorMeta.parameterStyle === undefined || constructorMeta.parameterStyle === 'positional'
      ? {}
      : { parameterStyle: constructorMeta.parameterStyle }),
    parameters: constructorMeta.parameters ?? [],
  }
}

function compactPersistedAttributeMetaForBundle(attribute: AttributeMeta): Record<string, unknown> {
  return {
    name: attribute.name,
    ...(attribute.jsdoc.length === 0 ? {} : { jsdoc: attribute.jsdoc }),
    readable: attribute.readable,
    writable: attribute.writable,
  }
}

function compactPersistedMethodMetaForBundle(method: MethodMeta): Record<string, unknown> {
  return {
    name: method.name,
    ...(method.jsdoc.length === 0 ? {} : { jsdoc: method.jsdoc }),
    ...(method.parameterStyle === undefined || method.parameterStyle === 'positional' ? {} : { parameterStyle: method.parameterStyle }),
    parameters: method.parameters ?? [],
    ...(method.type === undefined ? {} : { type: method.type }),
    ...(method.signatureText === undefined ? {} : { signatureText: method.signatureText }),
    ...(method.takesContext === undefined ? {} : { takesContext: method.takesContext }),
  }
}

function compactClassModelForBundle(model: DtsTypeDeclarationModel, refContext: BundleSchemaRefContext): DtsTypeDeclarationModel {
  if (model.declarationKind === 'class') {
    return {
      ...model,
      classDecl: {
        ...model.classDecl,
        constructorMeta: compactConstructorMetaForBundle(model.classDecl.constructorMeta, refContext),
        members: {
          attributes: model.classDecl.members.attributes.map(attribute => compactAttributeMetaForBundle(attribute, refContext)),
          methods: model.classDecl.members.methods.map(method => compactMethodMetaForBundle(method, refContext)),
        },
      },
    }
  }
  if (model.declarationKind === 'interface') {
    return {
      ...model,
      interfaceDecl: {
        ...model.interfaceDecl,
        members: {
          attributes: model.interfaceDecl.members.attributes.map(attribute => compactAttributeMetaForBundle(attribute, refContext)),
          methods: model.interfaceDecl.members.methods.map(method => compactMethodMetaForBundle(method, refContext)),
        },
      },
    }
  }
  if (model.declarationKind === 'typeAlias') {
    const body = model.jsonSchema === undefined ? undefined : refContext.declarationSchema.typeAliasBody(model.jsonSchema)
    const jsonSchema = body === undefined ? (model.jsonSchema === undefined ? undefined : referenceSchemaObjectForBundle(model.jsonSchema, refContext))
      : typeAliasJsonSchema({className: model.name, jsdoc: model.jsdoc, schema: referenceRequiredSchemaForBundle(body, refContext)})
    return {
      ...model,
      ...(jsonSchema === undefined ? {} : {jsonSchema}),
      typeAlias: {
        ...model.typeAlias,
        members: {
          attributes: model.typeAlias.members.attributes.map(attribute => compactAttributeMetaForBundle(attribute, refContext)),
          methods: model.typeAlias.members.methods.map(method => compactMethodMetaForBundle(method, refContext)),
        },
      },
    }
  }
  return {
    ...model,
    enumDecl: {
      members: model.enumDecl.members.map(attribute => compactAttributeMetaForBundle(attribute, refContext)),
    },
  }
}

function compactConstructorMetaForBundle(
  constructorMeta: ConstructorMeta,
  refContext: BundleSchemaRefContext,
): ConstructorMeta {
  const signatureText = constructorMeta.signatureText?.trim()
  if (signatureText === undefined || signatureText.length === 0) {
    throw new Error('DTS constructor is missing signatureText')
  }
  if (constructorMeta.paramsSchema === undefined) {
    throw new Error(
      `DTS constructor is missing paramsSchema; Compiler API projection must emit executable schema before bundle write.`,
    )
  }
  const paramsSchema = referenceSchemaObjectForBundle(constructorMeta.paramsSchema, refContext)
  return {
    jsdoc: constructorMeta.jsdoc,
    signatureText,
    parameterStyle: constructorMeta.parameterStyle ?? 'positional',
    parameters: constructorMeta.parameters ?? [],
    paramsSchema,
  }
}

function compactAttributeMetaForBundle(
  attribute: AttributeMeta,
  refContext: BundleSchemaRefContext,
): AttributeMeta {
  return {
    name: attribute.name,
    jsdoc: attribute.jsdoc,
    schema: referenceRequiredSchemaForBundle(attribute.schema ?? true, refContext),
    readable: attribute.readable,
    writable: attribute.writable,
  }
}

function compactMethodMetaForBundle(method: MethodMeta, refContext: BundleSchemaRefContext): MethodMeta {
  const parameters = method.parameters ?? []
  const typeMeta = resolveMethodReturnType(method)
  if (typeMeta === undefined) {
    throw new Error(`DTS method is missing type: ${method.name}`)
  }
  if (method.paramsSchema === undefined) {
    throw new Error(
      `DTS method "${method.name}" is missing paramsSchema; Compiler API projection must emit executable schema before bundle write.`,
    )
  }
  const paramsSchema = referenceSchemaObjectForBundle(method.paramsSchema, refContext)
  const returnSchema = method.returnSchema === undefined
    ? undefined
    : referenceSchemaForBundle(method.returnSchema, refContext)
  const compact: MethodMeta = {
    name: method.name,
    jsdoc: method.jsdoc,
    parameterStyle: method.parameterStyle ?? 'positional',
    parameters,
    type: typeMeta,
    paramsSchema,
    ...(returnSchema === undefined ? {} : { returnSchema }),
    ...(method.takesContext === undefined ? {} : { takesContext: method.takesContext }),
  }
  if (canRenderMethodSignatureFromTypeTree(compact)) {
    return compact
  }
  const signatureText = method.signatureText?.trim()
  if (signatureText === undefined || signatureText.length === 0) {
    throw new Error(`DTS method is missing signatureText: ${method.name}`)
  }
  return { ...compact, signatureText }
}

function referenceRequiredSchemaForBundle(
  schema: JsonSchema,
  refContext: BundleSchemaRefContext,
): JsonSchema {
  return referenceSchemaForBundle(schema, refContext) ?? true
}

function referenceSchemaObjectForBundle(
  schema: JsonSchemaObject,
  refContext: BundleSchemaRefContext,
): JsonSchemaObject {
  const referenced = referenceSchemaForBundle(schema, refContext)
  return isJsonSchemaObject(referenced) ? referenced : {}
}

function referenceSchemaForBundle(
  schema: JsonSchema | undefined,
  refContext: BundleSchemaRefContext,
): JsonSchema | undefined {
  if (schema === undefined || schema === true || schema === false || typeof schema !== 'object' || Array.isArray(schema)) {
    return schema
  }

  const directRef = directSchemaRefForBundle(schema, refContext)
  if (directRef !== undefined) return directRef

  const next: Record<string, unknown> = { ...schema }
  if (schema['items'] !== undefined) next['items'] = referenceSchemaForBundle(schema['items'], refContext)
  if (schema.additionalProperties !== undefined) next['additionalProperties'] = referenceSchemaForBundle(schema.additionalProperties, refContext)
  if (schema.prefixItems !== undefined) next['prefixItems'] = schema.prefixItems.map(child => referenceRequiredSchemaForBundle(child, refContext))
  if (schema['properties'] !== undefined) {
    const properties: Record<string, JsonSchema> = {}
    for (const [name, child] of Object.entries(schema['properties'])) {
      const referenced = referenceSchemaForBundle(child, refContext)
      if (referenced !== undefined) properties[name] = referenced
    }
    next['properties'] = properties
  }
  if (schema['anyOf'] !== undefined) {
    next['anyOf'] = schema['anyOf'].map(child => referenceSchemaForBundle(child, refContext) ?? true)
  }
  if (schema['oneOf'] !== undefined) {
    next['oneOf'] = schema['oneOf'].map(child => referenceSchemaForBundle(child, refContext) ?? true)
  }
  if (schema['allOf'] !== undefined) {
    next['allOf'] = schema['allOf'].map(child => referenceSchemaForBundle(child, refContext) ?? true)
  }
  if (schema['not'] !== undefined) next['not'] = referenceSchemaForBundle(schema['not'], refContext)
  return next
}

function directSchemaRefForBundle(
  schema: JsonSchemaObject,
  refContext: BundleSchemaRefContext,
): JsonSchemaObject | undefined {
  if (!isTypeReferencePlaceholderSchema(schema)) return undefined
  const title = schema.title
  if (typeof title !== 'string') return undefined
  const declaration = refContext.declarationSchema.referenceDeclaration(schema)
  const dtsTarget = declaration === undefined ? dtsTypeReferenceTargetForBundle(title, refContext)
    : declarationRefTarget(declaration, refContext)
  if (dtsTarget !== undefined) {
    return {
      $ref: modelJsonSchemaRefForBundleFile(
        refContext.currentBundleFile,
        dtsSourcePathToBundleRelativeJson(dtsTarget.targetSourcePath).replace(/\\/g, '/'),
        dtsTarget.targetName,
      ),
      ...(title === dtsTarget.targetName ? {} : { title }),
    }
  }
  return undefined
}

function declarationRefTarget(declaration: ts.Declaration, context: BundleSchemaRefContext): TypeReferenceTarget | undefined {
  const emitPath = normalizeRepoPath(declaration.getSourceFile().fileName, context.repoRoot)
  if (!isClassModelEmitPath(emitPath)) return undefined
  if (!(ts.isTypeAliasDeclaration(declaration) || ts.isClassDeclaration(declaration)
    || ts.isInterfaceDeclaration(declaration) || ts.isEnumDeclaration(declaration)) || declaration.name === undefined) return undefined
  const target = {targetSourcePath: sourceFileFromEmitPath(emitPath), targetName: declaration.name.text}
  return refTargetExists(target, context) ? target : undefined
}

function dtsTypeReferenceTargetForBundle(
  title: string,
  refContext: BundleSchemaRefContext,
): TypeReferenceTarget | undefined {
  const sourceTargets = refContext.typeReferenceIndex.get(refContext.currentSourcePath)
  const direct = sourceTargets?.get(title)
  if (direct !== undefined && refTargetExists(direct, refContext)) return direct

  const parsed = parseDtsReferenceTitle(title)
  if (parsed === undefined) return undefined

  const imported = sourceTargets?.get(parsed.namespaceName === undefined ? parsed.localName : `${parsed.namespaceName}.${parsed.localName}`)
  if (imported !== undefined) {
    const target = {
      targetName: imported.targetName,
      targetSourcePath: imported.targetSourcePath,
    }
    return refTargetExists(target, refContext) ? target : undefined
  }

  if (parsed.namespaceName !== undefined) return undefined

  const currentFileModels = refContext.projectedClassNamesBySourcePath.get(refContext.currentSourcePath)
  if (currentFileModels?.has(parsed.localName) === true) {
    const target = {
      targetName: parsed.localName,
      targetSourcePath: refContext.currentSourcePath,
    }
    return refTargetExists(target, refContext) ? target : undefined
  }

  return undefined
}

function parseDtsReferenceTitle(title: string): { namespaceName?: string; localName: string } | undefined {
  const match = /^(?:(?<namespace>[A-Za-z_$][\w$]*)\.)?(?<local>[A-Za-z_$][\w$]*)/u.exec(title.trim())
  const localName = match?.groups?.['local']
  if (localName === undefined || localName.length === 0) return undefined
  const namespaceName = match?.groups?.['namespace']
  return namespaceName === undefined
    ? { localName }
    : { namespaceName, localName }
}

function refTargetExists(
  target: TypeReferenceTarget,
  refContext: BundleSchemaRefContext,
): boolean {
  return refContext.schemaClassNamesBySourcePath.get(target.targetSourcePath)?.has(target.targetName) ?? false
}

function isTypeReferencePlaceholderSchema(schema: JsonSchemaObject): boolean {
  return schema.type === 'object'
    && typeof schema.title === 'string'
    && schema.properties === undefined
    && schema.items === undefined
    && schema.anyOf === undefined
    && schema.oneOf === undefined
    && schema.allOf === undefined
    && schema.not === undefined
    && schema.$ref === undefined
}
