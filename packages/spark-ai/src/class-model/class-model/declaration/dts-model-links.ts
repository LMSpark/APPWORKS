/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/dts-model-links
 * 职责：按声明所在的分片解析局部引用，向清单和已装载目录提供相同的声明依赖。
 * 边界：只保留还原后的对象与原分片的关联，不按名称跨分片缓存，也不发起读取。
 * AI用途：排查内部别名、同名参数和跨文件模型的可达性。
 */
import type {JsonSchema} from '@spark-appworks/spark-json-document'
import type {DtsTypeDeclarationModel, DtsTypeMeta, ClassModelDeclarationRelation} from '../types'
import {parseModelJsonSchemaRef} from '../schema/model-json-schema-ref'
import {resolveMethodReturnType, visitDtsTypeMeta} from './dts-type-meta-ops'
import {
  containsTypeReference,
  declarationAttributes,
  declarationConstructor,
  declarationMethods,
} from '../../declaration-model-shared'

/** 已还原的单个分片内可被同文件引用的全部声明。 */
type Declarations = Readonly<Record<string, DtsTypeDeclarationModel>>
const shardOwners = new WeakMap<object, Declarations>()

/** 只关联还原后的声明和可单独消费的 schema。旧分片随其最后一个消费者释放。 */
export function registerShardDeclarations(models: Declarations): void {
  function register(value: object | boolean | undefined): void {
    if (typeof value === 'object') shardOwners.set(value, models)
  }
  for (const model of Object.values(models)) {
    register(model)
    register(model.jsonSchema)
    register(declarationConstructor(model)?.paramsSchema)
    for (const attribute of declarationAttributes(model)) register(attribute.schema)
    for (const method of declarationMethods(model)) {
      register(method.paramsSchema)
      register(method.returnSchema)
    }
  }
}

/** 手工构造的独立 surface 没有分片上下文，沿用其自身的模型表。 */
export function shardDeclarations(owner: object): Declarations | undefined {
  return shardOwners.get(owner)
}

/** 解析类型依赖时区分按清单读取的名称与按对象关联的本地声明。 */
type SchemaSource = Readonly<{
  /** 当前清单或可见目录中的公开模型名。 */
  classNames: ReadonlySet<string>
  /** 引用方所在分片的声明，仅用于本地指针和未限定的类型名。 */
  local: Declarations | undefined
}>

/** 同文件引用直接指向声明对象，跨文件引用交给当前清单按名称装载。 */
export function linkedDeclarations(
  model: DtsTypeDeclarationModel,
  classNames: ReadonlySet<string>,
  relations?: readonly ClassModelDeclarationRelation[],
): ReadonlySet<string | DtsTypeDeclarationModel> {
  const source = {classNames, local: shardDeclarations(model)}
  const linked = new Set<string | DtsTypeDeclarationModel>()
  for (const relation of relations ?? []) collectFromTypeText(source, linked, relation.targetName ?? relation.typeText)
  collectFromSchema(source, linked, model.jsonSchema)
  const constructorMeta = declarationConstructor(model)
  if (constructorMeta !== undefined) {
    collectFromTypeText(source, linked, constructorMeta.signatureText)
    for (const parameter of constructorMeta.parameters ?? []) {
      collectFromDtsType(source, linked, parameter.type)
    }
    if (constructorMeta.paramsSchema !== undefined) {
      for (const schema of Object.values(constructorMeta.paramsSchema.properties ?? {})) {
        collectFromSchema(source, linked, schema)
      }
    }
  }
  for (const attribute of declarationAttributes(model)) collectFromSchema(source, linked, attribute.schema ?? true)
  for (const method of declarationMethods(model)) {
    collectFromTypeText(source, linked, method.signatureText)
    for (const parameter of method.parameters ?? []) {
      collectFromDtsType(source, linked, parameter.type)
    }
    collectFromDtsType(source, linked, resolveMethodReturnType(method))
    collectFromSchema(source, linked, method.returnSchema)
    if (method.paramsSchema !== undefined) {
      for (const schema of Object.values(method.paramsSchema.properties ?? {})) {
        collectFromSchema(source, linked, schema)
      }
    }
  }
  return linked
}

function addReference(
  source: SchemaSource,
  linked: Set<string | DtsTypeDeclarationModel>,
  name: string,
): void {
  const local = source.local && Object.hasOwn(source.local, name) ? source.local[name] : undefined
  if (local) linked.add(local)
  else if (source.classNames.has(name)) linked.add(name)
}

function collectFromDtsType(
  source: SchemaSource,
  linked: Set<string | DtsTypeDeclarationModel>,
  typeMeta: DtsTypeMeta | undefined,
): void {
  visitDtsTypeMeta(typeMeta, (node) => {
    if (node.type !== 'reference' || node.refersToTypeParameter === true) return
    if (source.classNames.has(node.name) || (source.local && Object.hasOwn(source.local, node.name))) {
      addReference(source, linked, node.name)
      return
    }
    collectFromTypeText(source, linked, node.name)
  })
}

function collectFromTypeText(
  source: SchemaSource,
  linked: Set<string | DtsTypeDeclarationModel>,
  typeText: string | undefined,
): void {
  if (typeText === undefined) return
  for (const name of source.classNames) {
    if (containsTypeReference(typeText, name)) addReference(source, linked, name)
  }
}

function collectFromSchema(
  source: SchemaSource,
  linked: Set<string | DtsTypeDeclarationModel>,
  schema: JsonSchema | undefined,
): void {
  if (schema === undefined || schema === true || schema === false || typeof schema !== 'object') return
  if (typeof schema.$ref === 'string') {
    const name = parseModelJsonSchemaRef(schema.$ref)
    if (name && schema.$ref.startsWith('#')) addReference(source, linked, name)
    else if (name && source.classNames.has(name)) linked.add(name)
  }
  if (typeof schema.title === 'string') collectFromTypeText(source, linked, schema.title)
  if (schema.items !== undefined) collectFromSchema(source, linked, schema.items)
  if (schema.additionalProperties !== undefined) collectFromSchema(source, linked, schema.additionalProperties)
  for (const child of schema.prefixItems ?? []) collectFromSchema(source, linked, child)
  for (const child of Object.values(schema.properties ?? {})) collectFromSchema(source, linked, child)
  for (const child of schema.anyOf ?? []) collectFromSchema(source, linked, child)
  for (const child of schema.oneOf ?? []) collectFromSchema(source, linked, child)
  for (const child of schema.allOf ?? []) collectFromSchema(source, linked, child)
}
