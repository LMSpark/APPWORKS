/**
 * @module @spark-appworks/spark-ai:class-model/knowledge/projection/dts-renderer
 * 职责：将模型、属性和方法声明渲染为含签名与说明的知识指南。
 * 边界：以模型文档的签名和注释为准，不执行所描述的方法。
 * AI用途：核对查询返回的正文与原声明是否一致。
 */
import type { AttributeMeta, DtsTypeDeclarationModel, ClassModelDocument, JsDocMeta, MethodMeta } from '../../class-model/types'
import { projectClassModelForGuide } from '../../class-model/model-projection'
import {
  renderAttributeDeclarationLine,
  renderConstructorSignature,
  renderMethodDeclarationLine,
} from '../../class-model/signature-renderer'
import {
  declarationAttributes,
  declarationConstructor,
  declarationMethods,
  modelDeclarationHeader,
} from '../../declaration-model-shared'

/** 从指定知识文档中选取一个模型，生成该模型的指南正文。 */
export type ModelGuideRenderInput = Readonly<{
  /** 完整 ClassModelDocument，供类型解析与签名渲染。 */
  document: ClassModelDocument
  /** 目标模型的 kind（className）。 */
  kind: string
}>

/** 模型指南的返回内容，包含种类、声明和供人及 AI 阅读的说明文本。 */
export type ModelGuide = Readonly<{
  /** 模型 kind 标识。 */
  kind: string
  /** 模型声明头行（class/interface/type 前缀）。 */
  declaration: string
  /** 含 JSDoc 与成员的完整 guide 文本。 */
  text: string
}>

/** 按模型及属性名从知识文档渲染单个属性的说明。 */
export type AttributeGuideRenderInput = Readonly<{
  /** 完整 ClassModelDocument，供类型解析与签名渲染。 */
  document: ClassModelDocument
  /** 属性所属模型的 kind。 */
  kind: string
  /** 目标属性名。 */
  attributeName: string
}>

/** 针对指定属性返回的指南，保留属性名、声明和使用说明。 */
export type AttributeGuide = Readonly<{
  /** 属性所属模型的 kind。 */
  kind: string
  /** 目标属性名。 */
  attributeName: string
  /** 属性单行声明（含 readonly 与类型）。 */
  declaration: string
  /** 含模型 JSDoc 与属性声明的 guide 文本。 */
  text: string
}>

/** 按模型及方法名从知识文档渲染调用指南。 */
export type MethodGuideRenderInput = Readonly<{
  /** 完整 ClassModelDocument，供类型解析与签名渲染。 */
  document: ClassModelDocument
  /** 方法所属模型的 kind。 */
  kind: string
  /** 目标方法名。 */
  methodName: string
}>

/** 针对指定方法返回的指南，保留方法名、调用声明和使用说明。 */
export type MethodGuide = Readonly<{
  /** 方法所属模型的 kind。 */
  kind: string
  /** 目标方法名。 */
  methodName: string
  /** 方法单行签名声明。 */
  declaration: string
  /** 含模型 JSDoc 与方法声明的 guide 文本。 */
  text: string
}>

export function renderClassModelDeclaration(
  document: ClassModelDocument,
  model: DtsTypeDeclarationModel,
): string {
  const parts: string[] = []
  parts.push(renderJsDocMeta(model.jsdoc))
  parts.push(`${modelDeclarationHeader(model)} {`)
  const constructorMeta = declarationConstructor(model)
  if (constructorMeta !== undefined) {
    parts.push(indent(renderJsDocMeta(constructorMeta.jsdoc)))
    parts.push(indent(renderConstructorSignature(constructorMeta)))
  }
  for (const attribute of declarationAttributes(model)) {
    parts.push(indent(renderAttributeDeclaration(document, model.name, attribute)))
  }
  for (const method of declarationMethods(model)) {
    parts.push(indent(renderMethodDeclaration(document, model.name, method)))
  }
  parts.push('}')
  return parts.filter(part => part.length > 0).join('\n')
}

export function renderModelGuide(input: ModelGuideRenderInput): ModelGuide {
  const model = projectClassModelForGuide(input.document, input.kind)
  const text = renderClassModelDeclaration(input.document, model)
  return {
    kind: input.kind,
    declaration: modelDeclarationHeader(model),
    text,
  }
}

export function renderAttributeGuide(input: AttributeGuideRenderInput): AttributeGuide {
  const model = projectClassModelForGuide(input.document, input.kind)
  const attribute = declarationAttributes(model).find(candidate => candidate.name === input.attributeName)
  if (attribute === undefined) throw new Error(`DtsTypeDeclarationModel attribute not found: ${input.kind}.${input.attributeName}`)

  const declarationLine = renderAttributeDeclarationLine(input.document, input.kind, attribute)
  const text = [
    renderJsDocMeta(model.jsdoc),
    `${modelDeclarationHeader(model)} {`,
    indent(renderAttributeDeclaration(input.document, input.kind, attribute)),
    '}',
  ].join('\n')

  return {
    kind: input.kind,
    attributeName: input.attributeName,
    declaration: declarationLine,
    text,
  }
}

export function renderMethodGuide(input: MethodGuideRenderInput): MethodGuide {
  const model = projectClassModelForGuide(input.document, input.kind)
  const methods = declarationMethods(model).filter(candidate => candidate.name === input.methodName)
  if (methods.length === 0) throw new Error(`DtsTypeDeclarationModel method not found: ${input.kind}.${input.methodName}`)

  const declarationLine = methods.map(method => renderMethodDeclarationLine(input.document, input.kind, method)).join('\n')
  const text = [
    renderJsDocMeta(model.jsdoc),
    `${modelDeclarationHeader(model)} {`,
    ...methods.map(method => indent(renderMethodDeclaration(input.document, input.kind, method))),
    '}',
  ].join('\n')
  return {
    kind: input.kind,
    methodName: input.methodName,
    declaration: declarationLine,
    text,
  }
}

export function renderMethodDeclaration(
  document: ClassModelDocument,
  ownerKind: string,
  method: MethodMeta,
): string {
  return [
    renderJsDocMeta(method.jsdoc),
    renderMethodDeclarationLine(document, ownerKind, method),
  ].filter(part => part.length > 0).join('\n')
}

export function renderAttributeDeclaration(
  document: ClassModelDocument,
  ownerKind: string,
  attribute: AttributeMeta,
): string {
  return [
    renderJsDocMeta(attribute.jsdoc),
    renderAttributeDeclarationLine(document, ownerKind, attribute),
  ].filter(part => part.length > 0).join('\n')
}

function renderJsDocMeta(jsdoc: JsDocMeta): string {
  return jsdoc.trim()
}

function indent(value: string): string {
  return value.split('\n').map(line => (line.length === 0 ? line : `  ${line}`)).join('\n')
}
