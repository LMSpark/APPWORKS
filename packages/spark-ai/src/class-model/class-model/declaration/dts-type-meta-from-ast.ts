/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/dts-type-meta-from-ast
 * 职责：将 DTS 参数与方法类型节点投影为 DtsTypeMeta 与 MethodParameterMeta。
 * 边界：只做语法层 type 树构造，不写 schema 文件或调用 checker 求值。
 * AI用途：方法签名 reflection/optional/union 投影异常时，用本模块核对 AST 映射规则。
 */
import ts from 'typescript'

import { isLocalTypeParameterName } from './dts-type-schema'
import { dtsReferenceSourceTarget } from './dts-reference-resolution'
import type { DtsReflectionSignature, DtsTypeMeta, MethodParameterMeta, MethodParameterStyle } from '../types'

export function methodSignatureTextFromDeclaration(
  member: ts.MethodDeclaration | ts.MethodSignature,
  sourceFile: ts.SourceFile,
): string {
  return member.getText(sourceFile).replace(/;$/u, '').trim()
}

export function methodParametersFromDeclaration(
  repoRoot: string,
  member: ts.MethodDeclaration | ts.MethodSignature | ts.ConstructorDeclaration | ts.FunctionDeclaration | ts.FunctionTypeNode,
  sourceFile: ts.SourceFile,
): readonly MethodParameterMeta[] {
  return member.parameters.map(parameter => parameterMetaFromDeclaration(repoRoot, parameter, sourceFile))
}

export function parameterMetaFromDeclaration(
  repoRoot: string,
  parameter: ts.ParameterDeclaration,
  sourceFile: ts.SourceFile,
): MethodParameterMeta {
  const flags = parameterFlagsFromDeclaration(parameter)
  const defaultValue = defaultValueFromParameter(parameter, sourceFile)
  return {
    name: parameter.name.getText(sourceFile),
    type: dtsTypeMetaFromParameter(repoRoot, parameter, sourceFile),
    ...(flags === undefined ? {} : { flags }),
    ...(defaultValue === undefined ? {} : { defaultValue }),
  }
}

function parameterFlagsFromDeclaration(
  parameter: ts.ParameterDeclaration,
): MethodParameterMeta['flags'] | undefined {
  if (parameter.questionToken === undefined && parameter.initializer === undefined) return undefined
  return { isOptional: true }
}

function defaultValueFromParameter(
  parameter: ts.ParameterDeclaration,
  sourceFile: ts.SourceFile,
): MethodParameterMeta['defaultValue'] | undefined {
  if (parameter.initializer === undefined) return undefined
  const initializer = parameter.initializer
  if (ts.isStringLiteral(initializer) || ts.isNoSubstitutionTemplateLiteral(initializer)) return initializer.text
  if (ts.isNumericLiteral(initializer)) return Number(initializer.text)
  if (initializer.kind === ts.SyntaxKind.TrueKeyword) return true
  if (initializer.kind === ts.SyntaxKind.FalseKeyword) return false
  if (initializer.kind === ts.SyntaxKind.NullKeyword) return null
  if (ts.isPrefixUnaryExpression(initializer) && initializer.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(initializer.operand)) {
    return Number(`-${initializer.operand.text}`)
  }
  return initializer.getText(sourceFile)
}

export function parameterStyleFromDeclaration(
  member: ts.MethodDeclaration | ts.MethodSignature | ts.ConstructorDeclaration | ts.FunctionDeclaration | ts.FunctionTypeNode,
): MethodParameterStyle {
  const firstParameter = member.parameters[0]
  return firstParameter !== undefined && member.parameters.length === 1 && ts.isObjectBindingPattern(firstParameter.name)
    ? 'named'
    : 'positional'
}

export function methodReturnTypeMetaFromDeclaration(
  repoRoot: string,
  member: ts.MethodDeclaration | ts.MethodSignature,
  sourceFile: ts.SourceFile,
): DtsTypeMeta {
  return dtsTypeMetaFromTypeNode(repoRoot, member.type, sourceFile)
}

function dtsTypeMetaFromParameter(
  repoRoot: string,
  parameter: ts.ParameterDeclaration,
  sourceFile: ts.SourceFile,
): DtsTypeMeta {
  if (ts.isRestParameter(parameter)) {
    const elementType: DtsTypeMeta = parameter.type === undefined
      ? { type: 'unknown', name: parameter.name.getText(sourceFile) }
      : dtsTypeMetaFromTypeNode(repoRoot, parameter.type, sourceFile)
    return normalizeDtsTypeMeta({ type: 'rest', elementType })
  }
  if (parameter.type !== undefined) {
    return dtsTypeMetaFromTypeNode(repoRoot, parameter.type, sourceFile)
  }
  return normalizeDtsTypeMeta({
    type: 'unknown',
    name: parameter.name.getText(sourceFile),
  })
}

export function dtsTypeMetaFromTypeNode(
  repoRoot: string,
  typeNode: ts.TypeNode | undefined,
  sourceFile: ts.SourceFile,
): DtsTypeMeta {
  if (typeNode === undefined) return { type: 'unknown', name: 'unknown' }
  if (ts.isParenthesizedTypeNode(typeNode)) return dtsTypeMetaFromTypeNode(repoRoot, typeNode.type, sourceFile)
  if (ts.isTypeOperatorNode(typeNode) && typeNode.operator === ts.SyntaxKind.ReadonlyKeyword) {
    const target = dtsTypeMetaFromTypeNode(repoRoot, typeNode.type, sourceFile)
    if (target.type === 'array' || target.type === 'tuple') return {...target, isReadonly: true}
  }
  if (ts.isRestTypeNode(typeNode)) {
    return normalizeDtsTypeMeta({
      type: 'rest',
      elementType: dtsTypeMetaFromTypeNode(repoRoot, typeNode.type, sourceFile),
    })
  }
  if (ts.isArrayTypeNode(typeNode)) {
    return normalizeDtsTypeMeta({
      type: 'array',
      elementType: dtsTypeMetaFromTypeNode(repoRoot, typeNode.elementType, sourceFile),
    })
  }
  if (ts.isTupleTypeNode(typeNode)) {
    return normalizeDtsTypeMeta({
      type: 'tuple',
      elements: typeNode.elements.map(element => dtsTypeMetaFromTypeNode(repoRoot, element, sourceFile)),
    })
  }
  if (ts.isTypeLiteralNode(typeNode)) return { type: 'unknown', name: typeNode.getText(sourceFile) }
  if (ts.isFunctionTypeNode(typeNode) || ts.isConstructorTypeNode(typeNode)) {
    return dtsTypeMetaFromFunctionLikeTypeNode(repoRoot, typeNode, sourceFile)
  }
  if (ts.isLiteralTypeNode(typeNode)) return literalDtsTypeMeta(typeNode, sourceFile)
  if (ts.isUnionTypeNode(typeNode)) return dtsTypeMetaFromUnionTypeNode(repoRoot, typeNode, sourceFile)
  if (ts.isIntersectionTypeNode(typeNode)) {
    return normalizeDtsTypeMeta({
      type: 'intersection',
      types: typeNode.types.map(item => dtsTypeMetaFromTypeNode(repoRoot, item, sourceFile)),
    })
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    const typeName = typeNode.typeName.getText(sourceFile)
    if ((typeName === 'Array' || typeName === 'ReadonlyArray') && typeNode.typeArguments?.[0] !== undefined) {
      return normalizeDtsTypeMeta({
        type: 'array',
        ...(typeName === 'ReadonlyArray' ? {isReadonly: true} : {}),
        elementType: dtsTypeMetaFromTypeNode(repoRoot, typeNode.typeArguments[0], sourceFile),
      })
    }
    return dtsReferenceTypeMetaFromTypeReferenceNode(repoRoot, typeNode, sourceFile)
  }
  const intrinsicName = intrinsicNameFromKeywordTypeNode(typeNode)
  if (intrinsicName !== undefined) return { type: 'intrinsic', name: intrinsicName }
  return { type: 'unknown', name: typeNode.getText(sourceFile) }
}

function dtsTypeMetaFromUnionTypeNode(
  repoRoot: string,
  typeNode: ts.UnionTypeNode,
  sourceFile: ts.SourceFile,
): DtsTypeMeta {
  const members = typeNode.types.map(item => dtsTypeMetaFromTypeNode(repoRoot, item, sourceFile))
  const undefinedMembers = typeNode.types.filter(item => isUndefinedOnlyTypeNode(item))
  const nonUndefinedMembers = typeNode.types
    .filter(item => !isUndefinedOnlyTypeNode(item))
    .map(item => dtsTypeMetaFromTypeNode(repoRoot, item, sourceFile))

  if (undefinedMembers.length > 0 && nonUndefinedMembers.length === 1) {
    const onlyMember = nonUndefinedMembers[0]
    if (onlyMember !== undefined) {
      return normalizeDtsTypeMeta({ type: 'optional', elementType: onlyMember })
    }
  }

  if (undefinedMembers.length === 0) {
    return normalizeDtsTypeMeta({ type: 'union', types: members })
  }

  return normalizeDtsTypeMeta({ type: 'union', types: members })
}

function dtsTypeMetaFromFunctionLikeTypeNode(
  repoRoot: string,
  typeNode: ts.FunctionTypeNode | ts.ConstructorTypeNode,
  sourceFile: ts.SourceFile,
): DtsTypeMeta {
  const signature: DtsReflectionSignature = {
    parameters: typeNode.parameters.map(parameter => parameterMetaFromDeclaration(repoRoot, parameter, sourceFile)),
    type: dtsTypeMetaFromTypeNode(repoRoot, typeNode.type, sourceFile),
  }
  return {
    type: 'reflection',
    declaration: { signatures: [signature] },
  }
}

function normalizeDtsTypeMeta(typeMeta: DtsTypeMeta): DtsTypeMeta {
  if (typeMeta.type === 'union' && typeMeta.types.length === 1) {
    const only = typeMeta.types[0]
    return only === undefined ? typeMeta : normalizeDtsTypeMeta(only)
  }
  if (typeMeta.type === 'intersection' && typeMeta.types.length === 1) {
    const only = typeMeta.types[0]
    return only === undefined ? typeMeta : normalizeDtsTypeMeta(only)
  }
  return typeMeta
}

function dtsReferenceTypeMetaFromTypeReferenceNode(
  repoRoot: string,
  node: ts.TypeReferenceNode,
  sourceFile: ts.SourceFile,
): DtsTypeMeta {
  const typeArguments = node.typeArguments?.map(item => dtsTypeMetaFromTypeNode(repoRoot, item, sourceFile))
  const typeName = node.typeName.getText(sourceFile)
  if (isLocalTypeParameterName(node, typeName)) {
    return {
      type: 'reference',
      name: typeName,
      refersToTypeParameter: true,
      ...(typeArguments === undefined || typeArguments.length === 0 ? {} : { typeArguments }),
    }
  }
  const target = dtsReferenceSourceTarget(repoRoot, sourceFile, node.typeName)
  return {
    type: 'reference',
    name: target?.targetName ?? typeName,
    ...(target?.sourcePath === undefined ? {} : { sourcePath: target.sourcePath }),
    ...(typeArguments === undefined || typeArguments.length === 0 ? {} : { typeArguments }),
  }
}

function isUndefinedOnlyTypeNode(typeNode: ts.TypeNode): boolean {
  return typeNode.kind === ts.SyntaxKind.UndefinedKeyword
}

function intrinsicNameFromKeywordTypeNode(typeNode: ts.TypeNode): string | undefined {
  if (typeNode.kind === ts.SyntaxKind.StringKeyword) return 'string'
  if (typeNode.kind === ts.SyntaxKind.NumberKeyword) return 'number'
  if (typeNode.kind === ts.SyntaxKind.BooleanKeyword) return 'boolean'
  if (typeNode.kind === ts.SyntaxKind.NullKeyword) return 'null'
  if (typeNode.kind === ts.SyntaxKind.BigIntKeyword) return 'bigint'
  if (typeNode.kind === ts.SyntaxKind.SymbolKeyword) return 'symbol'
  if (typeNode.kind === ts.SyntaxKind.AnyKeyword) return 'any'
  if (typeNode.kind === ts.SyntaxKind.UnknownKeyword) return 'unknown'
  if (typeNode.kind === ts.SyntaxKind.VoidKeyword) return 'void'
  if (typeNode.kind === ts.SyntaxKind.UndefinedKeyword) return 'undefined'
  if (typeNode.kind === ts.SyntaxKind.NeverKeyword) return 'never'
  if (typeNode.kind === ts.SyntaxKind.ObjectKeyword) return 'object'
  return undefined
}

function literalDtsTypeMeta(typeNode: ts.LiteralTypeNode, sourceFile: ts.SourceFile): DtsTypeMeta {
  const literal = typeNode.literal
  if (ts.isStringLiteral(literal)) return { type: 'literal', value: literal.text }
  if (ts.isNumericLiteral(literal)) return { type: 'literal', value: Number(literal.text) }
  if (literal.kind === ts.SyntaxKind.TrueKeyword) return { type: 'literal', value: true }
  if (literal.kind === ts.SyntaxKind.FalseKeyword) return { type: 'literal', value: false }
  if (literal.kind === ts.SyntaxKind.NullKeyword) return { type: 'literal', value: null }
  return { type: 'unknown', name: typeNode.getText(sourceFile) }
}

export function constructorSignatureTextFromDeclaration(
  member: ts.ConstructorDeclaration,
  sourceFile: ts.SourceFile,
): string {
  return member.getText(sourceFile).replace(/;$/u, '').trim()
}