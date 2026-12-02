/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/module-semantic-meta
 * 职责：为单文件 DTS 投影构造 module 语义块（路径、JSDoc、组件溯源与 symbols）。
 * 边界：只读源文件与顶层注释，不写入 bundle 或校验发布 proof。
 * AI用途：@module 说明缺失或 Vue 顶栏注释未摄入时，用本模块核对 module 投影。
 */
import { resolve } from 'node:path'

import ts from 'typescript'

import { sourceFileFromEmitPath } from './dts-ast-utils'
import { cleanJsDocBlock, cleanVueModuleComment } from './dts-jsdoc-reader'
import { createComponentProvenance } from './component-provenance'
import type { DtsFileModuleSemanticMeta } from '../bundle/dts-bundle-types'
import type { ComponentProvenanceMeta, DtsFileModuleSemanticCommand } from './declaration-projection-types'

export function createDtsFileModuleSemanticMeta(command: DtsFileModuleSemanticCommand): DtsFileModuleSemanticMeta {
  const { repoRoot, sourceFile, sourcePath, symbols } = command
  const sourceFilePath = sourceFileFromEmitPath(sourcePath)
  const modulePath = inferModulePath(sourceFilePath)
  const packageName = inferPackageName(sourceFilePath)
  const name = packageName === undefined ? modulePath : `${packageName}:${modulePath}`
  const component = createModuleComponentProvenance(sourcePath, symbols)
  const leadingJsDoc = readLeadingModuleJsDoc(sourceFile)
  const sourceFileJsDoc = leadingJsDoc.length === 0
    ? readSourceFileModuleJsDoc(repoRoot, sourceFilePath)
    : ''
  const jsdocSource = leadingJsDoc.length > 0
    ? 'leading-jsdoc'
    : sourceFileJsDoc.length > 0 ? 'source-file-jsdoc' : 'inferred'
  return {
    name,
    sourcePath,
    sourceFile: sourceFilePath,
    ...(packageName === undefined ? {} : { packageName }),
    modulePath,
    jsdoc: leadingJsDoc.length > 0
      ? leadingJsDoc
      : sourceFileJsDoc.length > 0
        ? sourceFileJsDoc
        : inferModuleJsDoc({ name, packageName, modulePath, symbols, component }),
    jsdocSource,
    symbols,
    ...(component?.componentName === undefined ? {} : { componentName: component.componentName }),
    ...(component?.componentType === undefined ? {} : { componentType: component.componentType }),
    ...(component?.componentLevel === undefined ? {} : { componentLevel: component.componentLevel }),
    ...(component?.componentLayer === undefined ? {} : { componentLayer: component.componentLayer }),
    ...(component?.componentDirectory === undefined ? {} : { componentDirectory: component.componentDirectory }),
  }
}

function inferPackageName(sourceFile: string): string | undefined {
  const packageMatch = /^packages\/([^/]+)\/src\//u.exec(sourceFile)
  if (packageMatch?.[1] !== undefined) return `@spark-appworks/${packageMatch[1]}`
  return sourceFile.startsWith('src/') ? 'app' : undefined
}

function inferModulePath(sourceFile: string): string {
  const withoutSourceRoot = sourceFile
    .replace(/^packages\/[^/]+\/src\//u, '')
    .replace(/^src\//u, '')
  return withoutSourceRoot
    .replace(/\.vue$/u, '')
    .replace(/\.ts$/u, '')
}

function createModuleComponentProvenance(
  sourcePath: string,
  symbols: readonly string[],
): ComponentProvenanceMeta | undefined {
  return createComponentProvenance(sourcePath, symbols[0] ?? '', undefined)
}

function readLeadingModuleJsDoc(sourceFile: ts.SourceFile): string {
  const firstStatement = sourceFile.statements[0]
  if (firstStatement === undefined) return ''
  const comments = (ts.getLeadingCommentRanges(sourceFile.text, 0) ?? [])
    .filter(comment => comment.kind === ts.SyntaxKind.MultiLineCommentTrivia)
    .map(comment => ({
      pos: comment.pos,
      end: comment.end,
      text: sourceFile.text.slice(comment.pos, comment.end),
    }))
    .filter(comment => comment.text.startsWith('/**'))
  if (comments.length === 0) return ''

  if (isModuleHeaderAnchor(firstStatement)) {
    return comments.map(comment => cleanJsDocBlock(comment.text)).join('\n\n').trim()
  }

  if (comments.length >= 2) {
    return cleanJsDocBlock(comments[0]?.text ?? '')
  }

  const only = comments[0]
  if (only === undefined) return ''
  const text = cleanJsDocBlock(only.text)
  return /(^|\s)@module\b|模块/u.test(text) ? text : ''
}

function isModuleHeaderAnchor(statement: ts.Statement): boolean {
  return ts.isImportDeclaration(statement)
    || ts.isImportEqualsDeclaration(statement)
    || ts.isExportDeclaration(statement)
}

function readSourceFileModuleJsDoc(repoRoot: string, sourceFilePath: string): string {
  const text = ts.sys.readFile(resolve(repoRoot, sourceFilePath))
  if (text === undefined) return ''
  const normalized = text.replace(/^\uFEFF/u, '').trimStart()
  if (normalized.startsWith('/**')) {
    const end = normalized.indexOf('*/')
    if (end < 0) return ''
    return cleanJsDocBlock(normalized.slice(0, end + 2))
  }
  if (sourceFilePath.endsWith('.vue') && normalized.startsWith('<!--')) {
    const end = normalized.indexOf('-->')
    if (end < 0) return ''
    return cleanVueModuleComment(normalized.slice(0, end + 3))
  }
  return ''
}

function inferModuleJsDoc(input: {
  name: string
  packageName: string | undefined
  modulePath: string
  symbols: readonly string[]
  component: ComponentProvenanceMeta | undefined
}): string {
  const symbolsText = summarizeModuleSymbols(input.symbols)
  if (input.component !== undefined) {
    return [
      `${input.component.componentName ?? input.name} 模块，属于 SPARK component ${input.component.componentLevel}/${input.component.componentLayer}。`,
      `组件目录: ${input.component.componentDirectory ?? '<unknown>'}。`,
      symbolsText,
    ].join('\n')
  }
  return [
    `${input.packageName ?? 'workspace'} 的 ${input.modulePath} 模块。`,
    symbolsText,
  ].join('\n')
}

function summarizeModuleSymbols(symbols: readonly string[]): string {
  if (symbols.length === 0) return '该 DTS shard 当前不导出 DtsTypeDeclarationModel symbol。'
  const preview = symbols.length > 8
    ? `${symbols.slice(0, 8).join(', ')} 等`
    : symbols.join(', ')
  return `导出 DtsTypeDeclarationModel symbol: ${preview}（共 ${String(symbols.length)} 个 symbol）。`
}