/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/dts-model-links
 * 职责：按声明所在的分片解析局部引用，向清单和已装载目录提供相同的声明依赖。
 * 边界：只保留还原后的对象与原分片的关联，不按名称跨分片缓存，也不发起读取。
 * AI用途：排查内部别名、同名参数和跨文件模型的可达性。
 */
import type {JsonSchema} from '@spark-appworks/spark-json-document'
import type {DtsTypeDeclarationModel, DtsTypeMeta, ClassModelDeclarationRelation} from '../types'
import {modelJsonSchemaRefForBundleFile, parseModelJsonSchemaRef} from '../schema/model-json-schema-ref'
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

/** 按文件保留已核验的限定引用，键包含原相对路径及定义名。 */
type ShardReferences = Readonly<{
  /** 引用所在文件在同版清单中的相对路径。 */
  file: string
  /** 只登记从此文件实际到达的声明，不向公开目录增加名称。 */
  targets: Map<string, DtsTypeDeclarationModel>
}>
const verifiedFiles = new WeakMap<Declarations, ShardReferences>()

/** 仅在分片身份和内容都通过清单核对后启用跨文件定位。 */
export function registerVerifiedFile(models: Declarations, file: string): void {
  verifiedFiles.set(models, {file, targets: new Map()})
}

/** 读取原声明表的引用关系，独立构造的模型沿用其 surface。 */
export function shardReferences(models: Declarations | undefined): ShardReferences | undefined {
  return models && verifiedFiles.get(models)
}

/** 公开模型即使已单独装入 surface，也须与引用指定的文件一致。 */
export function resolveQualifiedDeclaration(
  source: ShardReferences | undefined,
  ref: string,
  candidate: DtsTypeDeclarationModel | undefined,
): DtsTypeDeclarationModel | undefined {
  if (!source) return candidate
  const target = source.targets.get(ref)
  if (target || !candidate) return target
  const file = shardReferences(shardDeclarations(candidate))
  return file && modelJsonSchemaRefForBundleFile(source.file, file.file, candidate.name) === ref ? candidate : undefined
}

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

/** 同文件引用交付原对象，尚未装载的跨文件引用保留完整的相对指针。 */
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
    else if (name) {
      const file = shardReferences(source.local)
      if (file) linked.add(file.targets.get(schema.$ref) ?? schema.$ref)
      else if (source.classNames.has(name)) linked.add(name)
    }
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
