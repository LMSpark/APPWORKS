/**
 * @module @spark-appworks/spark-ai:class-model/class-model/dts-surface-to-runtime-api
 * 职责：把 guide bundle 已加载的 DtsClassModelSurfaceDocument 映射为 AiRuntimeApiMetadataJson，供 model_script 与 guide 共用同一份 JSON shard。
 * 边界：只做 JSON surface → runtime API metadata 的薄映射，不访问语义求值器，也不读取 runtime/manifest.json。
 * AI用途：确认 script 执行契约是否直接来自 guide manifest shard 中的 paramsSchema / returnSchema。
 */
import type { JsonSchema, JsonSchemaObject } from '@spark-appworks/spark-json-document'
import type {
  AiApiActionMetadata,
  AiApiAttributeMetadata,
  AiApiObjectMetadata,
  AiRuntimeApiMetadataJson,
} from '../metadata'
import { resolveMethodReturnType } from './declaration/dts-type-meta-ops'
import { resolveQualifiedDeclaration, shardDeclarations, shardReferences } from './declaration/dts-model-links'
import { parseModelJsonSchemaRef } from './schema/model-json-schema-ref'
import { indexMethodSchemas } from './schema/class-model-json-schema-def-keys'
import { ClassModelRuntimeSchema } from './schema/class-model-runtime-schema'
import type { DtsClassModelSurfaceDocument } from './dts-surface-types'
import type { ConstructorMeta, DtsTypeMeta, MethodMeta } from './types'
import {
  containsTypeReference,
  declarationAttributes,
  declarationConstructor,
  declarationMethods,
  summarizeJsDoc,
} from '../declaration-model-shared'

/** 判断结果或属性可调用的动作时，同时核对公开模型和引用来源。 */
type RuntimeSource = Readonly<{
  /** 当前已装载的公开声明，脚本动作只能来自这里。 */
  models: DtsClassModelSurfaceDocument['models']
  /** 当前模型的同文件声明，阻止内部类型误绑同名的外部类。 */
  local: ReturnType<typeof shardDeclarations>
}>

type MutableAiApiObjectMetadata = {
  className: string
  kind: string
  name: string
  description: string
  jsdoc?: string
  provenance?: NonNullable<AiApiObjectMetadata['provenance']>
  constructorSignature?: NonNullable<AiApiObjectMetadata['constructorSignature']>
  actions: AiApiActionMetadata[]
  attributes?: AiApiAttributeMetadata[]
}

/** 从 guide surface（同一 manifest shard）构建 script 可用的 runtime API metadata。 */
export function createRuntimeApiMetadataFromSurface(
  surface: DtsClassModelSurfaceDocument,
  rootClassName: string,
): AiRuntimeApiMetadataJson {
  const rootApi = createApiObjectMetadataFromSurface(surface, rootClassName)
  return {
    schemaVersion: 2,
    rootApi,
    apiRegistry: collectApiRegistry(rootApi),
  }
}

function createApiObjectMetadataFromSurface(
  surface: DtsClassModelSurfaceDocument,
  rootClassName: string,
): AiApiObjectMetadata {
  const cache = new Map<string, MutableAiApiObjectMetadata>()
  const schemas = new ClassModelRuntimeSchema(surface)
  return toApi(rootClassName)

  function toApi(className: string): AiApiObjectMetadata {
    const cached = cache.get(className)
    if (cached !== undefined) return cached

    const model = surface.models[className]
    if (model === undefined) {
      throw new Error(`DTS DtsTypeDeclarationModel surface missing class "${className}".`)
    }

    const constructorMeta = declarationConstructor(model)
    const api: MutableAiApiObjectMetadata = {
      className: model.name,
      kind: model.name,
      name: model.name,
      description: summarizeJsDoc(model.jsdoc),
      ...(model.jsdoc.trim().length === 0 ? {} : { jsdoc: model.jsdoc }),
      ...(model.provenance === undefined ? {} : { provenance: model.provenance }),
      ...(constructorMeta === undefined
        ? {}
        : {
            constructorSignature: {
              description: summarizeJsDoc(constructorMeta.jsdoc),
              ...(constructorMeta.jsdoc.trim().length === 0 ? {} : { jsdoc: constructorMeta.jsdoc }),
              ...(constructorMeta.provenance === undefined ? {} : { provenance: constructorMeta.provenance }),
              paramsSchema: schemas.bind(requiredConstructorParamsSchema(model.name, constructorMeta)),
            },
          }),
      actions: [],
      attributes: [],
    }
    cache.set(className, api)
    const source = {models: surface.models, local: shardDeclarations(model)}

    api.attributes = declarationAttributes(model).map(attribute => ({
      name: attribute.name,
      description: summarizeJsDoc(attribute.jsdoc),
      ...(attribute.jsdoc.trim().length === 0 ? {} : { jsdoc: attribute.jsdoc }),
      ...(attribute.provenance === undefined ? {} : { provenance: attribute.provenance }),
      schema: attribute.schema ?? true,
      readable: attribute.readable,
      writable: attribute.writable,
      ...apiRefProperty(source, attribute.schema ?? true, toApi),
    }))

    // 脚本仅按名称分派，无法选择重载时不暴露该动作。
    api.actions = indexMethodSchemas(declarationMethods(model))
      .filter(({method, overloaded}) => !overloaded && !method.name.startsWith('static '))
      .map(({method}) => {
        const paramsSchema = schemas.bind(requiredMethodParamsSchema(model.name, method))
        const last = method.parameters?.at(-1)
        // 引用类型未展开时，schema 仍以解构声明为单个参数键，沿用普通单对象传参。
        const named = method.parameterStyle === 'named' && last !== undefined
          && !Object.hasOwn(paramsSchema.properties ?? {}, last.name)
        return {
          name: method.name,
          methodName: method.name,
          ...(method.signatureText === undefined ? {} : { signatureText: method.signatureText }),
          description: summarizeJsDoc(method.jsdoc),
          ...(method.jsdoc.trim().length === 0 ? {} : { jsdoc: method.jsdoc }),
          ...(method.provenance === undefined ? {} : { provenance: method.provenance }),
          paramsSchema,
          ...(Object.hasOwn(paramsSchema.properties ?? {}, 'run') ? {runCallback: declaresRunCallback(method)} : {}),
          ...(named ? {namedArgument: last.flags?.isOptional ? 'optional' as const : 'required' as const} : {}),
          ...(last?.type.type === 'rest' ? {restParameter: last.name} : {}),
          takesContext: false,
          ...(method.returnSchema === undefined ? {} : { resultSchema: method.returnSchema }),
          ...resultApiProperty(source, method, toApi),
        }
      })

    return api
  }
}

/** 仅按结构化声明确定脚本回调。JSON Schema 中函数与普通对象都可能投影为 object。 */
function declaresRunCallback(method: MethodMeta): boolean {
  const parameter = method.parameters?.[0]
  return method.parameterStyle !== 'named' && method.parameters?.length === 1
    && parameter?.name === 'run' && !parameter.flags?.isOptional
    && parameter.type.type === 'reflection' && parameter.type.declaration.signatures.length === 1
}

function collectApiRegistry(rootApi: AiApiObjectMetadata): Readonly<Record<string, AiApiObjectMetadata>> {
  const registry: Record<string, AiApiObjectMetadata> = {}
  const visited = new Set<string>()
  const visit = (api: AiApiObjectMetadata): void => {
    if (visited.has(api.kind)) return
    visited.add(api.kind)
    if (api.kind !== rootApi.kind) registry[api.kind] = api
    for (const attribute of api.attributes ?? []) {
      if (attribute.api !== undefined) visit(attribute.api)
    }
    for (const action of api.actions) {
      for (const resultApi of action.resultApis ?? []) {
        if (resultApi.api !== undefined) visit(resultApi.api)
      }
    }
  }
  visit(rootApi)
  return registry
}

function apiRefProperty(
  surface: RuntimeSource,
  schema: JsonSchema,
  toApi: (className: string) => AiApiObjectMetadata,
): { api?: AiApiObjectMetadata } {
  const className = resolveSchemaClassName(surface, schema)
  return className === undefined || !isRuntimeApiModel(surface, className)
    ? {} : { api: toApi(className) }
}

function resultApiProperty(
  surface: RuntimeSource,
  method: MethodMeta,
  toApi: (className: string) => AiApiObjectMetadata,
): { resultApis?: ReadonlyArray<{ resultPath: readonly string[]; api: AiApiObjectMetadata }> } {
  const className = resolveMethodReturnClassName(surface, method)
  return className === undefined || !isRuntimeApiModel(surface, className)
    ? {}
    : { resultApis: [{ resultPath: [], api: toApi(className) }] }
}

function isRuntimeApiModel(
  surface: RuntimeSource,
  className: string,
  visited = new Set<string>(),
): boolean {
  if (visited.has(className)) return false
  const model = surface.models[className]
  if (model === undefined) return false
  visited.add(className)
  if (model.declarationKind === 'class' || declarationMethods(model).some(method => !method.name.startsWith('static '))) return true
  const relations = model.declarationKind === 'interface' ? model.interfaceDecl.declarationRelations
    : model.declarationKind === 'typeAlias' ? model.typeAlias.declarationRelations : []
  const source = {models: surface.models, local: shardDeclarations(model)}
  return (relations ?? []).some(relation => relation.targetName !== undefined && isPublicReference(source, relation.targetName)
      && isRuntimeApiModel(surface, relation.targetName, visited))
    || declarationAttributes(model).some(attribute => schemaRequiresApi(source, attribute.schema, visited))
    || schemaRequiresApi(source, model.jsonSchema, visited)
}

function schemaRequiresApi(
  surface: RuntimeSource,
  schema: JsonSchema | undefined,
  visited: Set<string>,
): boolean {
  if (schema === undefined || typeof schema === 'boolean') return false
  const reference = schema.$ref ? resolveClassNameFromSchemaRef(surface, schema.$ref)
    : resolveClassNameFromTypeText(surface, schema.title)
  if (reference !== undefined && isRuntimeApiModel(surface, reference, visited)) return true
  return schemaRequiresApi(surface, schema.items, visited)
    || schemaRequiresApi(surface, schema.additionalProperties, visited)
    || Object.values(schema.properties ?? {}).some(child => schemaRequiresApi(surface, child, visited))
    || [...(schema.anyOf ?? []), ...(schema.oneOf ?? []), ...(schema.allOf ?? []), ...(schema.prefixItems ?? [])]
      .some(child => schemaRequiresApi(surface, child, visited))
}

function requiredMethodParamsSchema(className: string, method: MethodMeta): JsonSchemaObject {
  if (method.paramsSchema === undefined) {
    throw new Error(
      `DTS method "${className}.${method.name}" must preserve executable paramsSchema in the guide bundle shard.`,
    )
  }
  return method.paramsSchema
}

function requiredConstructorParamsSchema(
  className: string,
  constructorMeta: ConstructorMeta,
): JsonSchemaObject {
  if (constructorMeta.paramsSchema === undefined) {
    throw new Error(
      `DTS constructor "${className}" must preserve executable paramsSchema in the guide bundle shard.`,
    )
  }
  return constructorMeta.paramsSchema
}

function resolveMethodReturnClassName(
  surface: RuntimeSource,
  method: MethodMeta,
): string | undefined {
  if (typeof method.returnSchema === 'object' && method.returnSchema.$ref) {
    return resolveClassNameFromSchemaRef(surface, method.returnSchema.$ref)
  }
  return resolveClassNameFromDtsType(surface, resolveMethodReturnType(method))
    ?? resolveSchemaClassName(surface, method.returnSchema)
}

function resolveClassNameFromDtsType(
  surface: RuntimeSource,
  typeMeta: DtsTypeMeta | undefined,
): string | undefined {
  if (typeMeta === undefined) return undefined
  if (typeMeta.type === 'reference') {
    return !isPublicReference(surface, typeMeta.name)
      ? firstDefined(typeMeta.typeArguments?.map(typeArgument => resolveClassNameFromDtsType(surface, typeArgument)) ?? [])
      : typeMeta.name
  }
  if (typeMeta.type === 'array' || typeMeta.type === 'optional' || typeMeta.type === 'rest') {
    return resolveClassNameFromDtsType(surface, typeMeta.elementType)
  }
  if (typeMeta.type === 'union' || typeMeta.type === 'intersection') {
    return firstDefined(typeMeta.types.map(item => resolveClassNameFromDtsType(surface, item)))
  }
  return undefined
}

function firstDefined<T>(items: ReadonlyArray<T | undefined>): T | undefined {
  return items.find(item => item !== undefined)
}

function resolveSchemaClassName(
  surface: RuntimeSource,
  schema: JsonSchema | undefined,
): string | undefined {
  if (schema === undefined || schema === true || schema === false || typeof schema !== 'object') return undefined
  if (schema.$ref) return resolveClassNameFromSchemaRef(surface, schema.$ref)
  return resolveClassNameFromTypeText(surface, schema.title)
    ?? resolveSchemaClassName(surface, schema.items)
    ?? firstDefined(Object.values(schema.properties ?? {}).map(child => resolveSchemaClassName(surface, child)))
    ?? firstDefined((schema.anyOf ?? []).map(child => resolveSchemaClassName(surface, child)))
    ?? firstDefined((schema.oneOf ?? []).map(child => resolveSchemaClassName(surface, child)))
    ?? firstDefined((schema.allOf ?? []).map(child => resolveSchemaClassName(surface, child)))
}

/** 本地对象不能从同名的公开类取得脚本动作，显式跨文件引用仍按公开索引定位。 */
function isPublicReference(source: RuntimeSource, name: string): boolean {
  const model = source.models[name]
  return model !== undefined && (!source.local || !Object.hasOwn(source.local, name) || source.local[name] === model)
}

function resolveClassNameFromSchemaRef(source: RuntimeSource, ref: string): string | undefined {
  const name = parseModelJsonSchemaRef(ref)
  if (!name || !Object.hasOwn(source.models, name)) return undefined
  if (ref.startsWith('#')) return isPublicReference(source, name) ? name : undefined
  const file = shardReferences(source.local)
  return resolveQualifiedDeclaration(file, ref, source.models[name]) === source.models[name] ? name : undefined
}

function resolveClassNameFromTypeText(
  surface: RuntimeSource,
  typeText: unknown,
): string | undefined {
  if (typeof typeText !== 'string' || typeText.length === 0) return undefined
  const classNames = Object.keys(surface.models).sort((left, right) => right.length - left.length)
  return classNames.find(className => containsTypeReference(typeText, className) && isPublicReference(surface, className))
}
