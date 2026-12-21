/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/type-alias-member-projection
 * 职责：从类型别名与类型字面量节点派生 attributes 与 methods 语法缓存。
 * 边界：遵循 declarationRelations 为主链、members 为派生缓存的设计，不写 declarationRelations。
 * AI用途：类型别名 object schema 与 syntax 分叉或 union 合并属性异常时，用本模块核对规则。
 */
import ts from 'typescript'
import { readMemberDoc, readPropertyDoc } from './dts-jsdoc-reader'

import { normalizeRepoPath, sourceFileFromEmitPath, readMemberName } from './dts-ast-utils'
import { projectCommonObjectProperties } from '../schema/class-model-schema-projection'
import { createProvenance, readComponentNameFromPropsFile } from './component-provenance'
import {
  functionPropertyType,
  projectFunctionPropertySignature,
  projectMethodSignature,
  projectPropertySignature,
} from './declaration-member-projectors'
import type {
  ObjectSchemaAttributesCommand,
  TypeLiteralAttributesCommand,
  TypeLiteralMethodsCommand,
  TypeNodeAttributesCommand,
  TypeNodeMethodsCommand,
} from './declaration-projection-types'
import type { AttributeMeta, MethodMeta } from '../types'

/** 函数返回值没有可继续追踪的命名属性声明，沿用类型检查器投影的最终字段范围。 */
function isInferredReturn(node: ts.TypeNode): boolean {
  if (ts.isParenthesizedTypeNode(node)) return isInferredReturn(node.type)
  if (ts.isIndexedAccessTypeNode(node)) return isInferredReturn(node.objectType)
  if (!ts.isTypeReferenceNode(node) || !ts.isIdentifier(node.typeName)) return false
  const name = node.typeName.text
  if (name === 'ReturnType') return true
  const inner = node.typeArguments?.[0]
  return inner !== undefined && ['Awaited', 'Pick', 'Omit'].includes(name) && isInferredReturn(inner)
}

/**
 * 原始 `.d.ts` 链路只记录直接声明边；attributes/methods 是声明语法派生缓存。
 * 如果派生缓存缺属性或缺 JSDoc，先看 declarationRelations 找到链路下一跳，再到 semantic-gaps 看断在哪个源声明。
 */
export function attributesFromObjectSchema(command: ObjectSchemaAttributesCommand): AttributeMeta[] {
  const { site, schema, typeNode } = command
  const { context, sourceFile, className } = site
  const syntaxAttributes = typeNodeAttributes({ site, typeNode })
  const properties = projectCommonObjectProperties(schema)
  const declared = syntaxAttributes.map(attribute => {
    const property = properties[attribute.name]
    return property === undefined ? attribute : {...attribute, schema: property}
  })
  if (declared.length && !(ts.isIntersectionTypeNode(typeNode) && typeNode.types.some(isInferredReturn)
    && typeNode.types.every(part => isInferredReturn(part) || ts.isTypeLiteralNode(part)
      || transparentTypeReferenceArgument(part, sourceFile) !== undefined))) return declared
  if (methodsFromTypeNode({ site, typeNode }).length > 0) return declared

  if (schema === true || schema === false || typeof schema !== 'object' || Array.isArray(schema)) {
    return declared
  }
  if (schema.properties === undefined) {
    return declared
  }

  const required = new Set(
    Array.isArray(schema.required) ? schema.required.map(String) : [],
  )
  const file = sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot))
  const propertyJsDoc = (name: string) => {
    const declaration = context.declarationSchema.propertyDeclaration(typeNode, name)
    return (declaration ? readMemberDoc(declaration, name) : '') || readPropertyDoc(typeNode.parent, name)
  }
  const known = new Set(declared.map(attribute => attribute.name))
  const inferred = Object.entries(schema.properties).filter(([name]) => !known.has(name)).map(([propertyName, propertySchema]) => ({
    name: propertyName,
    schema: propertySchema,
    readable: true,
    writable: required.has(propertyName),
    jsdoc: propertyJsDoc(propertyName),
    provenance: createProvenance({
      file,
      line: sourceFile.getLineAndCharacterOfPosition(typeNode.getStart(sourceFile)).line + 1,
      className,
      memberName: propertyName,
      declarationKind: 'typeAlias',
    }),
  }))
  return [...declared, ...inferred]
}

/**
 * 组件只取公共类型的部分配置时，知识服务不能沿名称展开整个基类。
 * 仅接收静态列出的属性，选取结果和最终交叉类型须指向同一处声明。
 */
function pickedComponentAttributes({site, typeNode}: TypeNodeAttributesCommand): AttributeMeta[] {
  if (!ts.isTypeReferenceNode(typeNode) || !ts.isIdentifier(typeNode.typeName) || typeNode.typeName.text !== 'Pick'
    || !ts.isIntersectionTypeNode(typeNode.parent) || !readComponentNameFromPropsFile(normalizeRepoPath(site.sourceFile.fileName, site.context.repoRoot))) return []
  const keys = typeNode.typeArguments?.[1]
  if (!keys) return []
  const schema = site.context.declarationSchema
  const result: AttributeMeta[] = []
  for (const key of ts.isUnionTypeNode(keys) ? keys.types : [keys]) {
    if (!ts.isLiteralTypeNode(key) || !ts.isStringLiteral(key.literal)) continue
    const memberName = key.literal.text
    const member = schema.propertyDeclaration(typeNode, memberName)
    if (!member || !ts.isPropertySignature(member) || functionPropertyType(member)
      || member !== schema.propertyDeclaration(typeNode.parent, memberName)) continue
    result.push(projectPropertySignature({site:{...site, sourceFile:member.getSourceFile()}, memberName, member}))
  }
  return result
}

export function typeNodeAttributes(command: TypeNodeAttributesCommand): AttributeMeta[] {
  const { site, typeNode } = command
  if (ts.isParenthesizedTypeNode(typeNode)) return typeNodeAttributes({site, typeNode: typeNode.type})
  if (ts.isTypeLiteralNode(typeNode)) {
    return typeLiteralAttributes({ site, typeNode })
  }
  const transparentType = transparentTypeReferenceArgument(typeNode, site.sourceFile)
  if (transparentType !== undefined) {
    return typeNodeAttributes({ site, typeNode: transparentType })
      .map(attribute => (attribute.writable ? { ...attribute, writable: false } : attribute))
  }
  if (ts.isTypeReferenceNode(typeNode)) return pickedComponentAttributes(command)
  if (ts.isIntersectionTypeNode(typeNode)) {
    const attributes: AttributeMeta[] = []
    const seen = new Set<string>()
    for (const child of typeNode.types) {
      for (const attribute of typeNodeAttributes({ site, typeNode: child })) {
        if (seen.has(attribute.name)) continue
        seen.add(attribute.name)
        attributes.push(attribute)
      }
    }
    return attributes
  }
  if (ts.isUnionTypeNode(typeNode)) {
    const branches = typeNode.types.map(child => typeNodeAttributes({site, typeNode: child}))
    return (branches[0] ?? []).flatMap(attribute => {
      const members = branches.map(branch => branch.find(member => member.name === attribute.name))
      if (!members.every((member): member is AttributeMeta => member !== undefined)) return []
      return [{...attribute, readable: members.every(member => member.readable), writable: members.every(member => member.writable),
        schema: {anyOf: members.map(member => member.schema ?? true)}}]
    })
  }
  return []
}

export function methodsFromTypeNode(command: TypeNodeMethodsCommand): MethodMeta[] {
  if (ts.isParenthesizedTypeNode(command.typeNode)) return methodsFromTypeNode({site: command.site, typeNode: command.typeNode.type})
  const { site, typeNode } = command
  if (ts.isTypeLiteralNode(typeNode)) {
    return typeLiteralMethods({ site, typeNode })
  }
  const transparentType = transparentTypeReferenceArgument(typeNode, site.sourceFile)
  if (transparentType !== undefined) {
    return methodsFromTypeNode({ site, typeNode: transparentType })
  }
  if (ts.isIntersectionTypeNode(typeNode)) {
    const methods = typeNode.types.flatMap(child => methodsFromTypeNode({site, typeNode: child}))
    return methods
  }
  return []
}

function typeLiteralAttributes(command: TypeLiteralAttributesCommand): AttributeMeta[] {
  const { site, typeNode } = command
  const attributes: AttributeMeta[] = []
  for (const member of typeNode.members) {
    if (!ts.isPropertySignature(member)) continue
    if (functionPropertyType(member)) continue
    const memberName = readMemberName(member.name)
    if (memberName === undefined) continue
    attributes.push(projectPropertySignature({
      site,
      memberName,
      member,
    }))
  }
  return attributes
}

function typeLiteralMethods(command: TypeLiteralMethodsCommand): MethodMeta[] {
  const { site, typeNode } = command
  const methods: MethodMeta[] = []
  for (const member of typeNode.members) {
    if (ts.isMethodSignature(member)) {
      const memberName = readMemberName(member.name)
      if (memberName === undefined) continue
      methods.push(projectMethodSignature({
        site,
        memberName,
        member,
      }))
      continue
    }
    if (ts.isPropertySignature(member)) {
      const callable = functionPropertyType(member)
      if (!callable) continue
      const memberName = readMemberName(member.name)
      if (memberName === undefined) continue
      methods.push(projectFunctionPropertySignature({
        site,
        memberName,
        member,
        typeNode: callable,
      }))
    }
  }
  return methods
}

function transparentTypeReferenceArgument(typeNode: ts.TypeNode, sourceFile: ts.SourceFile): ts.TypeNode | undefined {
  if (!ts.isTypeReferenceNode(typeNode)) return undefined
  const typeName = typeNode.typeName.getText(sourceFile)
  if (typeName !== 'Readonly') return undefined
  return typeNode.typeArguments?.[0]
}