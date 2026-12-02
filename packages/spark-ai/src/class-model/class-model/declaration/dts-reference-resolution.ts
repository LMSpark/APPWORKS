/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/dts-reference-resolution
 * 职责：在 .d.ts 源文件中解析类型引用的 targetName 与 sourcePath。
 * 边界：只读 import 与顶层声明，不调用 TypeScript checker。
 * AI用途：reference 类型断链或跨包路径错误时，用本模块核对 import 解析规则。
 */
import { existsSync } from 'node:fs'
import { posix, resolve } from 'node:path'

import ts from 'typescript'

import { normalizeRepoPath, sourceFileFromEmitPath } from './dts-ast-utils'

type DtsImportLookupCommand = Readonly<{
  repoRoot: string
  sourceFile: ts.SourceFile
  currentEmitSourcePath: string
}>

type DtsImportLocalNameLookupCommand = DtsImportLookupCommand & Readonly<{
  localName: string
}>

type DtsImportNamespaceLookupCommand = DtsImportLookupCommand & Readonly<{
  namespaceName: string
}>

export function dtsReferenceSourceTarget(
  repoRoot: string,
  sourceFile: ts.SourceFile,
  typeName: ts.EntityName,
): { targetName: string; sourcePath: string } | undefined {
  const currentEmitSourcePath = normalizeRepoPath(sourceFile.fileName, repoRoot)
  const currentSourcePath = sourceFileFromEmitPath(currentEmitSourcePath)
  if (ts.isIdentifier(typeName)) {
    const localName = typeName.text
    const imported = dtsImportTargetForLocalName({
      repoRoot,
      sourceFile,
      currentEmitSourcePath,
      localName,
    })
    if (imported !== undefined) return imported
    return sourceFileHasTopLevelDeclaration(sourceFile, localName)
      ? { targetName: localName, sourcePath: currentSourcePath }
      : undefined
  }

  const namespaceName = typeName.left.getText(sourceFile)
  const memberName = typeName.right.text
  const namespaceSourcePath = dtsImportSourcePathForNamespace({
    repoRoot,
    sourceFile,
    currentEmitSourcePath,
    namespaceName,
  })
  return namespaceSourcePath === undefined
    ? undefined
    : { targetName: memberName, sourcePath: namespaceSourcePath }
}

function dtsImportTargetForLocalName(
  command: DtsImportLocalNameLookupCommand,
): { targetName: string; sourcePath: string } | undefined {
  const { repoRoot, sourceFile, currentEmitSourcePath, localName } = command
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue
    if (!ts.isStringLiteral(statement.moduleSpecifier)) continue
    const emitSourcePath = resolveDtsModuleSpecifierSourcePath(repoRoot, currentEmitSourcePath, statement.moduleSpecifier.text)
    if (emitSourcePath === undefined) continue
    const sourcePath = sourceFileFromEmitPath(emitSourcePath)
    const importClause = statement.importClause
    if (importClause?.name?.text === localName) return { targetName: localName, sourcePath }
    const namedBindings = importClause?.namedBindings
    if (namedBindings === undefined || !ts.isNamedImports(namedBindings)) continue
    for (const element of namedBindings.elements) {
      if (element.name.text !== localName) continue
      return {
        targetName: element.propertyName?.text ?? element.name.text,
        sourcePath,
      }
    }
  }
  return undefined
}

function dtsImportSourcePathForNamespace(command: DtsImportNamespaceLookupCommand): string | undefined {
  const { repoRoot, sourceFile, currentEmitSourcePath, namespaceName } = command
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue
    if (!ts.isStringLiteral(statement.moduleSpecifier)) continue
    const namedBindings = statement.importClause?.namedBindings
    if (namedBindings === undefined || !ts.isNamespaceImport(namedBindings)) continue
    if (namedBindings.name.text !== namespaceName) continue
    const emitSourcePath = resolveDtsModuleSpecifierSourcePath(repoRoot, currentEmitSourcePath, statement.moduleSpecifier.text)
    return emitSourcePath === undefined ? undefined : sourceFileFromEmitPath(emitSourcePath)
  }
  return undefined
}

function resolveDtsModuleSpecifierSourcePath(
  repoRoot: string,
  currentEmitSourcePath: string,
  moduleSpecifier: string,
): string | undefined {
  if (!moduleSpecifier.startsWith('.')) return undefined
  const base = posix.normalize(posix.join(posix.dirname(currentEmitSourcePath), moduleSpecifier.replace(/\\/g, '/')))
  for (const candidate of dtsModuleSourcePathCandidates(base)) {
    if (existsSync(resolve(repoRoot, candidate))) return candidate
  }
  return dtsModuleSourcePathCandidates(base)[0]
}

function dtsModuleSourcePathCandidates(base: string): readonly string[] {
  if (/\.d\.[cm]?ts$/u.test(base)) return [base]
  if (base.endsWith(".vue")) return [`${base}.d.ts`]
  if (/\.[cm]?js$/u.test(base)) return [base.replace(/\.[cm]?js$/u, '.d.ts')]
  if (/\.[cm]?ts$/u.test(base)) return [base.replace(/\.[cm]?ts$/u, '.d.ts')]
  return [`${base}.d.ts`, `${base}/index.d.ts`]
}

function sourceFileHasTopLevelDeclaration(sourceFile: ts.SourceFile, className: string): boolean {
  return sourceFile.statements.some(statement => {
    if (
      ts.isClassDeclaration(statement)
      || ts.isInterfaceDeclaration(statement)
      || ts.isTypeAliasDeclaration(statement)
      || ts.isEnumDeclaration(statement)
    ) {
      return statement.name?.text === className
    }
    return false
  })
}