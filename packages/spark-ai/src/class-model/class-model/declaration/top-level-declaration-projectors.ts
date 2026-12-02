/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/top-level-declaration-projectors
 * 职责：投影顶层 class、interface、typeAlias 与 enum 声明为 DtsTypeDeclarationModel。
 * 边界：通过 registerModel 写入 context，不构建 fileIndex 或全仓 surface。
 * AI用途：某一声明种类整类缺失或 duplicate 抛错时，用本模块核对顶层投影入口。
 */
import ts from 'typescript'

import {
  normalizeRepoPath,
  sourceFileFromEmitPath,
  hasExportModifier,
  isPrivateMember,
  readMemberName,
} from './dts-ast-utils'
import { readJsDoc } from './dts-jsdoc-reader'
import { enumMemberConstSchema } from './dts-enum-schema'
import { createProvenance, readComponentNameFromPropsFile } from './component-provenance'
import { classLikeDeclarationRelations, typeAliasDeclarationRelations } from './declaration-relations'
import {
  isFunctionPropertySignature,
  projectAccessorMember,
  projectConstructor,
  projectDefaultConstructor,
  projectFunctionPropertySignature,
  projectMethodMember,
  projectMethodSignature,
  projectPropertyMember,
  projectPropertySignature,
} from './declaration-member-projectors'
import {
  attributesFromObjectSchema,
  methodsFromTypeNode,
} from './type-alias-member-projection'
import { typeAliasJsonSchema } from './type-alias-json-schema'
import type {
  ClassDeclarationProjectionCommand,
  InterfaceDeclarationProjectionCommand,
  ProjectionContext,
  ProjectionSite,
} from './declaration-projection-types'
import type {
  AttributeMeta,
  ConstructorMeta,
  DtsTypeDeclarationModel,
  MethodMeta,
} from '../types'

export function projectClassDeclaration(command: ClassDeclarationProjectionCommand): string | undefined {
  const { site, node } = command
  const { context, sourceFile } = site
  const name = readDeclarationName(node)
  if (name === undefined) return undefined
  const className = name
  const siteWithName = projectionSite(context, sourceFile, className)
  if (context.exportedOnly && !hasExportModifier(node)) return undefined
  const file = sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot))
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  const propsComponentName = readComponentNameFromPropsFile(file)
  const provenance = createProvenance({
    file,
    line,
    className,
    declarationKind: 'class',
    ...(propsComponentName === undefined ? {} : { componentName: propsComponentName }),
  })
  const declarationRelations = classLikeDeclarationRelations(node, sourceFile)
  const attributes: AttributeMeta[] = []
  const methods: MethodMeta[] = []
  let constructorMeta: ConstructorMeta | undefined

  for (const member of node.members) {
    if (ts.isConstructorDeclaration(member)) {
      constructorMeta = projectConstructor({ site: siteWithName, member })
      continue
    }
    if (isPrivateMember(member)) continue
    if (ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
      const memberName = readMemberName(member.name)
      if (memberName !== undefined && !attributes.some(attribute => attribute.name === memberName)) {
        attributes.push(projectAccessorMember({site: siteWithName, memberName, members: node.members}))
      }
      continue
    }
    if (ts.isPropertyDeclaration(member)) {
      const memberName = readMemberName(member.name)
      if (memberName === undefined) continue
      attributes.push(projectPropertyMember({
        site: siteWithName,
        memberName,
        member,
      }))
      continue
    }
    if (ts.isMethodDeclaration(member)) {
      const memberName = readMemberName(member.name)
      if (memberName === undefined) continue
      methods.push(projectMethodMember({
        site: siteWithName,
        memberName,
        member,
      }))
    }
  }

  registerModel(context, className, {
    name: className,
    jsdoc: readJsDoc(node, sourceFile),
    declarationKind: 'class',
    provenance,
    classDecl: {
      ...(declarationRelations.length === 0 ? {} : { declarationRelations }),
      constructorMeta: constructorMeta ?? projectDefaultConstructor({ site: siteWithName, node }),
      members: {
        attributes,
        methods,
      },
    },
  })
  return className
}

export function projectInterfaceDeclaration(command: InterfaceDeclarationProjectionCommand): string | undefined {
  const { site, node } = command
  const { context, sourceFile } = site
  const name = readDeclarationName(node)
  if (name === undefined) return undefined
  const className = name
  const siteWithName = projectionSite(context, sourceFile, className)
  if (context.exportedOnly && !hasExportModifier(node)) return undefined
  const file = sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot))
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  const propsComponentName = readComponentNameFromPropsFile(file)
  const provenance = createProvenance({
    file,
    line,
    className,
    declarationKind: 'interface',
    ...(propsComponentName === undefined ? {} : { componentName: propsComponentName }),
  })
  const declarationRelations = classLikeDeclarationRelations(node, sourceFile)
  const attributes: AttributeMeta[] = []
  const methods: MethodMeta[] = []

  for (const member of node.members) {
    if (ts.isPropertySignature(member)) {
      const memberName = readMemberName(member.name)
      if (memberName === undefined) continue
      if (isFunctionPropertySignature(member)) {
        methods.push(projectFunctionPropertySignature({
          site: siteWithName,
          memberName,
          member,
          typeNode: member.type,
        }))
        continue
      }
      attributes.push(projectPropertySignature({
        site: siteWithName,
        memberName,
        member,
      }))
      continue
    }
    if (ts.isMethodSignature(member)) {
      const memberName = readMemberName(member.name)
      if (memberName === undefined) continue
      methods.push(projectMethodSignature({
        site: siteWithName,
        memberName,
        member,
      }))
    }
  }

  registerModel(context, className, {
    name: className,
    jsdoc: readJsDoc(node, sourceFile),
    declarationKind: 'interface',
    provenance,
    interfaceDecl: {
      ...(declarationRelations.length === 0 ? {} : { declarationRelations }),
      members: {
        attributes,
        methods,
      },
    },
  })
  return className
}

export function projectTypeAliasDeclaration(
  context: ProjectionContext,
  sourceFile: ts.SourceFile,
  node: ts.TypeAliasDeclaration,
): string | undefined {
  const name = node.name.text
  if (context.exportedOnly && !hasExportModifier(node)) return undefined

  const file = sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot))
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  const propsComponentName = readComponentNameFromPropsFile(file)
  const typeText = node.type.getText(sourceFile)
  const declarationRelations = typeAliasDeclarationRelations(node.type, sourceFile)
  const objectSchema = context.declarationSchema.project(node)
  const site = projectionSite(context, sourceFile, name)
  const attributes = attributesFromObjectSchema({
    site,
    schema: objectSchema,
    typeNode: node.type,
  })
  const methods = methodsFromTypeNode({
    site,
    typeNode: node.type,
  })
  const jsdoc = readJsDoc(node, sourceFile)
  const jsonSchema = methods.length === 0
    ? typeAliasJsonSchema({
        className: name,
        jsdoc,
        schema: objectSchema,
      })
    : undefined

  if (jsonSchema !== undefined) context.declarationSchema.registerTypeAliasBody(jsonSchema, objectSchema)
  registerModel(context, name, {
    name,
    jsdoc,
    declarationKind: 'typeAlias',
    ...(jsonSchema === undefined ? {} : { jsonSchema }),
    provenance: createProvenance({
      file,
      line,
      className: name,
      declarationKind: 'typeAlias',
      ...(propsComponentName === undefined ? {} : { componentName: propsComponentName }),
    }),
    typeAlias: {
      declarationTypeText: typeText,
      ...(declarationRelations.length === 0 ? {} : { declarationRelations }),
      members: {
        attributes,
        methods,
      },
    },
  })
  return name
}

export function projectEnumDeclaration(
  context: ProjectionContext,
  sourceFile: ts.SourceFile,
  node: ts.EnumDeclaration,
): string | undefined {
  const name = node.name.text
  if (context.exportedOnly && !hasExportModifier(node)) return undefined

  const file = sourceFileFromEmitPath(normalizeRepoPath(sourceFile.fileName, context.repoRoot))
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  const attributes: AttributeMeta[] = []
  let autoIndex = 0

  for (const member of node.members) {
    if (!ts.isEnumMember(member)) continue
    const memberName = readMemberName(member.name)
    if (memberName === undefined) continue
    const memberLine = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile)).line + 1
    const { schema, nextAutoIndex } = enumMemberConstSchema(member, autoIndex)
    autoIndex = nextAutoIndex
    attributes.push({
      name: memberName,
      schema,
      readable: true,
      writable: false,
      jsdoc: readJsDoc(member, sourceFile),
      provenance: createProvenance({
        file,
        line: memberLine,
        className: name,
        memberName,
        declarationKind: 'enum',
      }),
    })
  }

  registerModel(context, name, {
    name,
    jsdoc: readJsDoc(node, sourceFile),
    declarationKind: 'enum',
    provenance: createProvenance({
      file,
      line,
      className: name,
      declarationKind: 'enum',
    }),
    enumDecl: {
      members: attributes,
    },
  })
  return name
}

function readDeclarationName(node: ts.ClassDeclaration | ts.InterfaceDeclaration): string | undefined {
  return node.name?.text
}

function projectionSite(
  context: ProjectionContext,
  sourceFile: ts.SourceFile,
  className: string,
): ProjectionSite {
  return { context, sourceFile, className }
}

function registerModel(context: ProjectionContext, className: string, model: DtsTypeDeclarationModel): void {
  if (context.failOnDuplicate && context.models[className] !== undefined) {
    throw new Error(
      `Duplicate DtsTypeDeclarationModel className "${className}" from ${model.provenance?.file ?? 'unknown file'}`,
    )
  }
  context.models[className] = model
}