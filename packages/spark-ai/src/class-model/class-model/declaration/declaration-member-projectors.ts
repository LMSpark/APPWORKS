/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/declaration-member-projectors
 * 职责：将类、接口与类型字面量中的成员 AST 投影为 AttributeMeta、MethodMeta 与 ConstructorMeta。
 * 边界：单成员投影，不负责顶层 registerModel 或 fileIndex。
 * AI用途：accessor、方法参数 schema 或构造器缺省时，用本模块定位成员级投影。
 */
import ts from 'typescript'

import {
  normalizeRepoPath,
  sourceFileFromEmitPath,
  hasReadonlyModifier,
  isPrivateMember,
  readMemberName,
} from './dts-ast-utils'
import { readJsDoc, readMemberDoc } from './dts-jsdoc-reader'
import { paramsSchemaFromParameters, typeNodeToJsonSchema } from './dts-type-schema'
import { createProvenance } from './component-provenance'
import {
  constructorSignatureTextFromDeclaration,
  dtsTypeMetaFromTypeNode,
  methodParametersFromDeclaration,
  methodReturnTypeMetaFromDeclaration,
  methodSignatureTextFromDeclaration,
  parameterStyleFromDeclaration,
} from './dts-type-meta-from-ast'
import type {
  AccessorMemberCommand,
  ConstructorProjectionCommand,
  FunctionPropertySignatureCommand,
  MethodMemberCommand,
  MethodSignatureCommand,
  ProjectionSite,
  PropertyMemberCommand,
  PropertySignatureCommand,
} from './declaration-projection-types'
import type { AttributeMeta, ConstructorMeta, MethodMeta } from '../types'

export function projectAccessorMember(command: AccessorMemberCommand): AttributeMeta {
  const {site, memberName, members} = command
  const getter = members.find((member): member is ts.GetAccessorDeclaration =>
    ts.isGetAccessorDeclaration(member) && !isPrivateMember(member) && readMemberName(member.name) === memberName)
  const setter = members.find((member): member is ts.SetAccessorDeclaration =>
    ts.isSetAccessorDeclaration(member) && !isPrivateMember(member) && readMemberName(member.name) === memberName)
  const member = getter ?? setter
  if (!member) throw new Error(`Missing accessor ${memberName}`)
  const {context, sourceFile, className} = site
  return {
    name: memberName,
    schema: typeNodeToJsonSchema(getter?.type ?? setter?.parameters[0]?.type, sourceFile, context.declarationSchema),
    readable: getter !== undefined,
    writable: setter !== undefined,
    jsdoc: readJsDoc(member, sourceFile) || (setter ? readJsDoc(setter, sourceFile) : ''),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line: sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1,
      className, memberName, declarationKind: 'class',
    }),
  }
}

export function projectPropertyMember(command: PropertyMemberCommand): AttributeMeta {
  const { site, memberName, member } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
  return {
    name: memberName,
    schema: typeNodeToJsonSchema(member.type, sourceFile, context.declarationSchema),
    readable: true,
    writable: member.questionToken === undefined && !hasReadonlyModifier(member),
    jsdoc: readMemberDoc(member, memberName),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName,
      declarationKind: 'class',
    }),
  }
}

export function projectPropertySignature(command: PropertySignatureCommand): AttributeMeta {
  const { site, memberName, member } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
  return {
    name: memberName,
    schema: typeNodeToJsonSchema(member.type, sourceFile, context.declarationSchema),
    readable: true,
    writable: member.questionToken === undefined && !hasReadonlyModifier(member),
    jsdoc: readJsDoc(member, sourceFile),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName,
      declarationKind: ts.isInterfaceDeclaration(member.parent) ? 'interface' : 'typeAlias',
    }),
  }
}

export function projectFunctionPropertySignature(command: FunctionPropertySignatureCommand): MethodMeta {
  const { site, memberName, member, typeNode } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
  return {
    name: memberName,
    signatureText: member.getText(sourceFile).replace(/;$/u, '').trim(),
    parameterStyle: parameterStyleFromDeclaration(typeNode),
    parameters: methodParametersFromDeclaration(context.repoRoot, typeNode, sourceFile),
    type: dtsTypeMetaFromTypeNode(context.repoRoot, typeNode.type, sourceFile),
    paramsSchema: paramsSchemaFromParameters(typeNode.parameters, sourceFile, context.declarationSchema),
    returnSchema: typeNodeToJsonSchema(typeNode.type, sourceFile, context.declarationSchema),
    jsdoc: readJsDoc(member, sourceFile),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName,
      declarationKind: ts.isInterfaceDeclaration(member.parent) ? 'interface' : 'typeAlias',
    }),
  }
}

export function projectMethodMember(command: MethodMemberCommand): MethodMeta {
  const { site, memberName, member } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
  const returnTypeMeta = methodReturnTypeMetaFromDeclaration(context.repoRoot, member, sourceFile)
  return {
    name: memberName,
    signatureText: methodSignatureTextFromDeclaration(member, sourceFile),
    parameterStyle: parameterStyleFromDeclaration(member),
    parameters: methodParametersFromDeclaration(context.repoRoot, member, sourceFile),
    type: returnTypeMeta,
    paramsSchema: paramsSchemaFromParameters(member.parameters, sourceFile, context.declarationSchema),
    returnSchema: typeNodeToJsonSchema(member.type, sourceFile, context.declarationSchema),
    jsdoc: readJsDoc(member, sourceFile),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName,
      declarationKind: 'class',
    }),
  }
}

export function projectMethodSignature(command: MethodSignatureCommand): MethodMeta {
  const { site, memberName, member } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
  const returnTypeMeta = methodReturnTypeMetaFromDeclaration(context.repoRoot, member, sourceFile)
  return {
    name: memberName,
    signatureText: methodSignatureTextFromDeclaration(member, sourceFile),
    parameterStyle: parameterStyleFromDeclaration(member),
    parameters: methodParametersFromDeclaration(context.repoRoot, member, sourceFile),
    type: returnTypeMeta,
    paramsSchema: paramsSchemaFromParameters(member.parameters, sourceFile, context.declarationSchema),
    returnSchema: typeNodeToJsonSchema(member.type, sourceFile, context.declarationSchema),
    jsdoc: readJsDoc(member, sourceFile),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName,
      declarationKind: ts.isInterfaceDeclaration(member.parent) ? 'interface' : 'typeAlias',
    }),
  }
}

export function projectConstructor(command: ConstructorProjectionCommand): ConstructorMeta {
  const { site, member } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
  return {
    signatureText: constructorSignatureTextFromDeclaration(member, sourceFile),
    parameterStyle: parameterStyleFromDeclaration(member),
    parameters: methodParametersFromDeclaration(context.repoRoot, member, sourceFile),
    paramsSchema: paramsSchemaFromParameters(member.parameters, sourceFile, context.declarationSchema),
    jsdoc: readJsDoc(member, sourceFile),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName: 'constructor',
      declarationKind: 'class',
    }),
  }
}

export function projectDefaultConstructor(command: Readonly<{
  site: ProjectionSite
  node: ts.ClassDeclaration
}>): ConstructorMeta {
  const { site, node } = command
  const { context, sourceFile, className } = site
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  return {
    signatureText: 'constructor()',
    parameterStyle: 'positional',
    parameters: [],
    paramsSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    jsdoc: readJsDoc(node, sourceFile),
    provenance: createProvenance({
      file: sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot)),
      line,
      className,
      memberName: 'constructor',
      declarationKind: 'class',
    }),
  }
}

/** 只去除类型分组，联合中的函数分支不能把整个字段变成可调用方法。 */
export function functionPropertyType(member: ts.PropertySignature): ts.FunctionTypeNode | undefined {
  let node = member.type
  while (node && ts.isParenthesizedTypeNode(node)) node = node.type
  return node && ts.isFunctionTypeNode(node) ? node : undefined
}