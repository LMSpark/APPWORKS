/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/declaration-relations
 * 职责：从类、接口与类型别名 AST 抽取 declarationRelations 直接声明边。
 * 边界：只读取 heritage 与类型节点结构，不派生 attributes 或 methods 缓存。
 * AI用途：排查 extends/implements/union 关系断链时，用本模块核对边构造逻辑。
 */
import ts from 'typescript'

import type { ClassModelDeclarationRelation, ClassModelDeclarationRelationKind } from '../types'
import type { CreateDeclarationRelationCommand } from './declaration-projection-types'

export function classLikeDeclarationRelations(
  node: ts.ClassDeclaration | ts.InterfaceDeclaration,
  sourceFile: ts.SourceFile,
): readonly ClassModelDeclarationRelation[] {
  const relations: ClassModelDeclarationRelation[] = []
  for (const clause of node.heritageClauses ?? []) {
    const relationKind = heritageClauseRelationKind(clause)
    for (const type of clause.types) {
      relations.push(createDeclarationRelation({
        kind: relationKind,
        typeText: type.getText(sourceFile),
        targetName: type.expression.getText(sourceFile),
      }))
    }
  }
  return relations
}

function heritageClauseRelationKind(clause: ts.HeritageClause): ClassModelDeclarationRelationKind {
  return clause.token === ts.SyntaxKind.ImplementsKeyword ? 'implements' : 'extends'
}

export function typeAliasDeclarationRelations(
  typeNode: ts.TypeNode,
  sourceFile: ts.SourceFile,
): readonly ClassModelDeclarationRelation[] {
  if (ts.isIntersectionTypeNode(typeNode)) {
    return typeNode.types.map(child => createTypeNodeDeclarationRelation('intersection', child, sourceFile))
  }
  if (ts.isUnionTypeNode(typeNode)) {
    return typeNode.types.map(child => createTypeNodeDeclarationRelation('union', child, sourceFile))
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    return [createTypeNodeDeclarationRelation('alias', typeNode, sourceFile)]
  }
  return []
}

function createTypeNodeDeclarationRelation(
  kind: ClassModelDeclarationRelationKind,
  typeNode: ts.TypeNode,
  sourceFile: ts.SourceFile,
): ClassModelDeclarationRelation {
  const targetName = readTypeNodeTargetName(typeNode, sourceFile)
  return createDeclarationRelation({
    kind,
    typeText: typeNode.getText(sourceFile),
    ...(targetName === undefined ? {} : { targetName }),
  })
}

export function createDeclarationRelation(input: CreateDeclarationRelationCommand): ClassModelDeclarationRelation {
  return input.targetName === undefined || input.targetName.length === 0
    ? { kind: input.kind, typeText: input.typeText }
    : input
}

function readTypeNodeTargetName(typeNode: ts.TypeNode, sourceFile: ts.SourceFile): string | undefined {
  if (ts.isTypeReferenceNode(typeNode)) return typeNode.typeName.getText(sourceFile)
  if (ts.isExpressionWithTypeArguments(typeNode)) return typeNode.expression.getText(sourceFile)
  return undefined
}