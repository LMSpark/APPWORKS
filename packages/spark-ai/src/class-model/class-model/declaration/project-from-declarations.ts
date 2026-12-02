/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/project-from-declarations
 * 职责：从 TypeScript DTS AST 和声明文本投影 DtsTypeDeclarationModel，抽取类、接口、类型别名、枚举、成员、声明关系和模块语义。
 * 边界：只读取声明结构和 JSDoc，不生成业务代码、不执行脚本，也不引入额外知识链路。
 * AI用途：排查 .d.ts 到 JSON 的字段丢失、关系断链或组件分层识别时，用本模块定位投影逻辑。
 */
import { resolve } from 'node:path'

import ts from 'typescript'

import {
  normalizeRepoPath,
  sourceFileFromEmitPath,
  hasExportModifier,
  isClassModelEmitPath,
} from './dts-ast-utils'
import { readSourceModifiedAtIso } from '../bundle/class-model-emit-fs'
import { CLASS_MODEL_EMIT_SOURCE } from '../bundle/class-model-emit-path'
import { ClassModelDeclarationSchema } from '../schema/class-model-declaration-schema'
import {
  DTS_CLASS_MODEL_SURFACE_VERSION,
  type DtsClassModelSurfaceDocument,
  type ProjectDtsClassModelSurfaceOptions,
} from '../dts-surface-types'
import {
  DTS_FILE_PROJECTION_VERSION,
  type DtsFileProjectionDocument,
  type ProjectDtsFileProjectionOptions,
} from '../bundle/dts-bundle-types'
import { createDtsFileModuleSemanticMeta } from './module-semantic-meta'
import {
  projectClassDeclaration,
  projectEnumDeclaration,
  projectInterfaceDeclaration,
  projectTypeAliasDeclaration,
} from './top-level-declaration-projectors'
import type { ProjectionContext } from './declaration-projection-types'
import type { ProjectDtsSourceFileProjectionOptions } from './declaration-projection-types'
import type { DtsTypeDeclarationModel } from '../types'

export { typeAliasJsonSchema } from './type-alias-json-schema'

/** 单个 `.d.ts` → 单个 JSON 投影。 */
export function projectDtsFileProjection(
  options: ProjectDtsFileProjectionOptions,
): DtsFileProjectionDocument {
  const repoRoot = resolve(options.repoRoot)
  const absolutePath = resolve(options.absolutePath)
  const program = ClassModelDeclarationSchema.createProgram([absolutePath])
  const sourceFile = program.getSourceFile(absolutePath)
  if (sourceFile === undefined) throw new Error(`Missing DTS source: ${absolutePath}`)

  return projectDtsSourceFileProjection({
    repoRoot,
    absolutePath,
    sourceFile,
    declarationSchema: new ClassModelDeclarationSchema(program),
    ...(options.exportedOnly === undefined ? {} : { exportedOnly: options.exportedOnly }),
  })
}

/** 单个 `.d.ts` → 单个 JSON 投影。 */
export function projectDtsSourceFileProjection(
  options: ProjectDtsSourceFileProjectionOptions,
): DtsFileProjectionDocument {
  const repoRoot = resolve(options.repoRoot)
  const absolutePath = resolve(options.absolutePath)
  const context: ProjectionContext = {
    declarationSchema: options.declarationSchema,
    repoRoot,
    exportedOnly: options.exportedOnly ?? false,
    failOnDuplicate: false,
    models: {},
    fileIndex: {},
  }
  const symbols: string[] = []
  ts.forEachChild(options.sourceFile, node => {
    const className = projectTopLevelDeclaration(context, options.sourceFile, node)
    if (className !== undefined && hasExportModifier(node)) symbols.push(className)
  })
  const emitSourcePath = normalizeRepoPath(absolutePath, repoRoot)
  const sourcePath = sourceFileFromEmitPath(emitSourcePath)
  const sourceModifiedAt = readSourceModifiedAtIso({
    repoRoot,
    emitSourcePath,
    sourceFile: sourcePath,
  })

  return {
    schemaVersion: DTS_FILE_PROJECTION_VERSION,
    sourcePath,
    module: createDtsFileModuleSemanticMeta({
      repoRoot,
      sourceFile: options.sourceFile,
      sourcePath,
      symbols,
    }),
    symbols,
    models: context.models,
    ...(sourceModifiedAt === undefined ? {} : { generatedAt: sourceModifiedAt }),
  }
}

/** 从 class-model-emit tsconfig 投影全仓内存 `.d.ts` → DtsTypeDeclarationModel 索引。 */
export function projectDtsClassModelSurface(
  options: ProjectDtsClassModelSurfaceOptions,
): DtsClassModelSurfaceDocument {
  const configPath = resolve(options.configPath)
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile)
  if (configFile.error !== undefined) {
    throw new Error(ts.formatDiagnostic(configFile.error, formatHost))
  }

  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    resolve(configPath, '..'),
    undefined,
    configPath,
  )
  if (parsed.errors.length > 0) {
    throw new Error(parsed.errors.map(error => ts.formatDiagnostic(error, formatHost)).join('\n'))
  }

  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: parsed.options,
    ...(parsed.projectReferences === undefined ? {} : { projectReferences: parsed.projectReferences }),
  })
  const repoRoot = resolve(configPath, '../..')
  const skipVueComponentDts = options.skipVueComponentDts ?? true
  const exportedOnly = options.exportedOnly ?? true
  const failOnDuplicate = options.failOnDuplicate ?? true

  const context: ProjectionContext = {
    declarationSchema: new ClassModelDeclarationSchema(program),
    repoRoot,
    exportedOnly,
    failOnDuplicate,
    models: {},
    fileIndex: {},
  }

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile === false) continue
    const normalized = normalizeRepoPath(sourceFile.fileName, repoRoot)
    if (skipVueComponentDts && normalized.endsWith('.vue.d.ts')) continue
    if (!isClassModelEmitPath(normalized)) continue

    const contributed: string[] = []
    ts.forEachChild(sourceFile, node => {
      const className = projectTopLevelDeclaration(context, sourceFile, node)
      if (className !== undefined) {
        contributed.push(className)
      }
    })

    if (contributed.length > 0) {
      fileIndexMerge(context.fileIndex, sourceFileFromEmitPath(normalized), contributed)
    }
  }

  return {
    schemaVersion: DTS_CLASS_MODEL_SURFACE_VERSION,
    source: CLASS_MODEL_EMIT_SOURCE,
    configPath,
    models: context.models,
    fileIndex: context.fileIndex,
  }
}

export function resolveDtsClassModel(
  surface: DtsClassModelSurfaceDocument,
  className: string,
): DtsTypeDeclarationModel | undefined {
  return surface.models[className]
}

function projectTopLevelDeclaration(
  context: ProjectionContext,
  sourceFile: ts.SourceFile,
  node: ts.Node,
): string | undefined {
  if (ts.isClassDeclaration(node)) {
    const name = readDeclarationName(node)
    if (name === undefined) return undefined
    if (isSyntheticDeclarationName(name)) return undefined
    return projectClassDeclaration({
      site: { context, sourceFile, className: name },
      node,
    })
  }
  if (ts.isInterfaceDeclaration(node)) {
    const name = readDeclarationName(node)
    if (name === undefined) return undefined
    if (isSyntheticDeclarationName(name)) return undefined
    return projectInterfaceDeclaration({
      site: { context, sourceFile, className: name },
      node,
    })
  }
  if (ts.isTypeAliasDeclaration(node)) {
    if (isSyntheticDeclarationName(node.name.text)) return undefined
    return projectTypeAliasDeclaration(context, sourceFile, node)
  }
  if (ts.isEnumDeclaration(node)) {
    if (isSyntheticDeclarationName(node.name.text)) return undefined
    return projectEnumDeclaration(context, sourceFile, node)
  }
  return undefined
}

function readDeclarationName(node: ts.ClassDeclaration | ts.InterfaceDeclaration): string | undefined {
  return node.name?.text
}

function isSyntheticDeclarationName(name: string): boolean {
  return name.startsWith('__VLS_')
}

function fileIndexMerge(
  fileIndex: Record<string, string[]>,
  file: string,
  classNames: readonly string[],
): void {
  const existing = fileIndex[file] ?? []
  fileIndex[file] = [...existing, ...classNames]
}

const formatHost: ts.FormatDiagnosticsHost = {
  getCurrentDirectory: () => process.cwd(),
  getCanonicalFileName: fileName => fileName,
  getNewLine: () => '\n',
}