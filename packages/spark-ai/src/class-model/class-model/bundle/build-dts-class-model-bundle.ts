/**
 * @module @spark-appworks/spark-ai:class-model/class-model/bundle/build-dts-class-model-bundle
 * 职责：把内存 emit 的 DTS 文件投影成 DtsTypeDeclarationModel JSON bundle，生成 manifest、per-file shard 和 semantic-gaps 日志。
 * 边界：只负责编译期索引生成和语义缺口报告，不在运行时解析业务数据，也不替代源文件 JSDoc。
 * AI用途：需要重建知识索引、定位 JSDoc 断链或验证模块/成员语义闭环时，用本模块作为编译入口。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import ts from 'typescript'

import {
  DTS_CLASS_MODEL_BUNDLE_PROTOCOL,
  DTS_CLASS_MODEL_BUNDLE_VERSION,
  type DtsFileModuleSemanticMeta,
  type DtsClassModelSemanticGap,
  type DtsClassModelSemanticGapKind,
  type DtsClassModelSemanticGapReport,
  type DtsClassModelBundleManifest,
  type DtsClassModelBundleComponentEntry,
  type DtsClassModelBundleComponentIndex,
  type DtsFileProjectionDocument,
} from './dts-bundle-types'
import type { AttributeMeta, DtsTypeDeclarationModel, MethodMeta, SourceProvenanceMeta, ComponentProfileMeta } from '../types'
import {
  compactDtsFileProjectionForBundle,
  componentProfileFromModel,
  type TypeReferenceTarget,
} from './dts-bundle-shard-compaction'
import {
  isClassModelEmitPath,
  sourceFileFromEmitPath,
} from './class-model-emit-path'
import { normalizeRepoPath } from '../declaration/dts-ast-utils'
import { projectDtsSourceFileProjection } from '../declaration/project-from-declarations'
import { attachModelJsonSchemas } from '../schema/class-model-to-json-schema'
import { ClassModelDeclarationSchema } from '../schema/class-model-declaration-schema'

/** Build Dts Class Model Bundle Progress Phase 的语义模型。 */
export type BuildDtsClassModelBundleProgressPhase =
  | 'read-files'
  | 'project-file'
  | 'write-semantic-gaps'
  | 'write-manifest'
  | 'done'

/** Build Dts Class Model Bundle Progress 的语义模型。 */
export type BuildDtsClassModelBundleProgress = Readonly<{
  /** 当前 bundle 构建阶段。 */
  phase: BuildDtsClassModelBundleProgressPhase
  /** 当前已处理文件序号（1-based）。 */
  current?: number
  /** 待处理文件总数。 */
  total?: number
  /** 当前正在投影的 emit 源路径。 */
  sourcePath?: string
}>

/** Build Dts Class Model Bundle Options 的调用配置。 */
export type BuildDtsClassModelBundleOptions = Readonly<{
  /** 仓库根目录，用于规范化相对路径。 */
  repoRoot: string
  /** 参与 bundle 闭包的 root .d.ts 绝对路径列表。 */
  rootFiles: readonly string[]
  /** bundle 输出目录（manifest、shard、semantic-gaps）。 */
  outputDir: string
  /** 可选 TypeScript CompilerHost，供测试或自定义读文件。 */
  compilerHost?: ts.CompilerHost
  /** true 时只投影 export 可见 symbol。 */
  exportedOnly?: boolean
  /** 进度回调，按 phase 与文件序号推送事件。 */
  onProgress?: (event: BuildDtsClassModelBundleProgress) => void
  /** 文件投影进度报告间隔（按文件数取模）；默认 50。 */
  progressInterval?: number
  /** 仅投影并落盘这些 emit 源路径；rootFiles 仍可包含依赖闭包供 import 正则寻址。 */
  projectOnlySourcePaths?: ReadonlySet<string>
  /** 未重投影 shard 的 className 索引，供 $ref 解析跨文件类型引用。 */
  knownProjectedClassNamesBySourcePath?: ReadonlyMap<string, ReadonlySet<string>>
}>

/** Build Dts Class Model Bundle Result 的返回结果。 */
export type BuildDtsClassModelBundleResult = Readonly<{
  /** 生成的 manifest 对象（未落盘前的内存快照）。 */
  manifest: DtsClassModelBundleManifest
  /** manifest.json 的绝对输出路径。 */
  manifestPath: string
  /** semantic-gaps.json 的绝对输出路径。 */
  semanticLogJsonPath: string
  /** 检测到的 JSDoc 语义缺口总数。 */
  semanticGapCount: number
  /** 实际写入的 shard 文件数。 */
  fileCount: number
  /** 投影出的 DtsTypeDeclarationModel 总数。 */
  modelCount: number
}>

type CreateSemanticGapCommand = Readonly<{
  kind: Exclude<DtsClassModelSemanticGapKind, 'module'>
  model: DtsTypeDeclarationModel
  provenance: SourceProvenanceMeta | undefined
  memberName?: string
}>

type ProjectedBundleFile = Readonly<{
  sourcePath: string
  projection: DtsFileProjectionDocument
  bundleFile: string
  outputPath: string
}>

import { dtsSourcePathToBundleRelativeJson } from './dts-bundle-url'

export function buildDtsClassModelBundle(
  options: BuildDtsClassModelBundleOptions,
): BuildDtsClassModelBundleResult {
  const repoRoot = resolve(options.repoRoot)
  const outputDir = resolve(options.outputDir)
  const rootFiles = options.rootFiles.filter(absolutePath => {
    const emitSourcePath = normalizeRepoPath(absolutePath, repoRoot)
    return isClassModelEmitPath(emitSourcePath)
  })
  const projectOnlySourcePaths = options.projectOnlySourcePaths === undefined
    ? undefined
    : new Set([...options.projectOnlySourcePaths].map(sourceFileFromEmitPath))
  const knownSourcePaths = new Set(rootFiles.map(absolutePath => sourceFileFromEmitPath(normalizeRepoPath(absolutePath, repoRoot))))
  const knownProjectedClassNamesBySourcePath = normalizeKnownProjectedClassNamesBySourcePath(
    options.knownProjectedClassNamesBySourcePath,
  )
  for (const sourcePath of knownProjectedClassNamesBySourcePath.keys()) {
    knownSourcePaths.add(sourcePath)
  }
  const total = rootFiles.length
  const progressInterval = options.progressInterval ?? 50
  reportProgress(options, { phase: 'read-files', total })
  const files: Record<string, DtsClassModelBundleManifest['files'][string]> = {}
  const classIndex: Record<string, DtsClassModelBundleManifest['classIndex'][string]> = {}
  const componentIndex = createMutableComponentIndex()
  const duplicates: Array<{ className: string; keptFile: string; skippedFile: string }> = []
  const semanticGaps: DtsClassModelSemanticGap[] = []
  const projectedFiles: ProjectedBundleFile[] = []
  const typeReferenceIndex = new Map<string, ReadonlyMap<string, TypeReferenceTarget>>()
  let modelCount = 0
  let projectedCount = 0
  const program = ClassModelDeclarationSchema.createProgram(rootFiles, options.compilerHost)
  const declarationSchema = new ClassModelDeclarationSchema(program)

  for (const [index, absolutePath] of rootFiles.entries()) {
    const emitSourcePath = normalizeRepoPath(absolutePath, repoRoot)
    const sourcePath = sourceFileFromEmitPath(emitSourcePath)
    if (projectOnlySourcePaths !== undefined && !projectOnlySourcePaths.has(sourcePath)) {
      continue
    }
    const sourceFile = program.getSourceFile(absolutePath)
    if (sourceFile === undefined) throw new Error(`Missing DTS source: ${absolutePath}`)
    const typeReferenceTargets = collectDtsTypeReferenceTargets({
      repoRoot,
      sourceFile,
      checker: program.getTypeChecker(),
    })
    if (typeReferenceTargets.size > 0) typeReferenceIndex.set(sourcePath, typeReferenceTargets)

    const projection = projectDtsSourceFileProjection({
      repoRoot,
      absolutePath,
      sourceFile,
      exportedOnly: options.exportedOnly ?? false,
      declarationSchema,
    })
    const bundleFile = dtsSourcePathToBundleRelativeJson(sourcePath)
    const normalizedBundleFile = bundleFile.replace(/\\/g, '/')
    const outputPath = resolve(outputDir, bundleFile)
    projectedFiles.push({
      sourcePath,
      projection,
      bundleFile: normalizedBundleFile,
      outputPath,
    })
    projectedCount += 1

    files[sourcePath] = {
      file: normalizedBundleFile,
      module: projection.module,
    }
    modelCount += Object.keys(projection.models).length
    semanticGaps.push(...collectSemanticGaps(projection))

    for (const className of projection.symbols) {
      const existing = classIndex[className]
      if (existing !== undefined) {
        duplicates.push({
          className,
          keptFile: existing.sourcePath,
          skippedFile: sourcePath,
        })
        continue
      }
      classIndex[className] = {
        sourcePath,
        file: normalizedBundleFile,
      }
      const model = projection.models[className]
      if (model !== undefined) {
        addComponentIndexEntry(componentIndex, {
          className,
          sourcePath,
          file: normalizedBundleFile,
          component: componentProfileFromModel(model),
        })
      }
    }

    const current = index + 1
    if (shouldReportFileProgress(current, total, progressInterval)) {
      reportProgress(options, {
        phase: 'project-file',
        current,
        total,
        sourcePath,
      })
    }
  }

  const projectedClassNamesBySourcePath = new Map<string, ReadonlySet<string>>(
    knownProjectedClassNamesBySourcePath,
  )
  for (const projectedFile of projectedFiles) {
    projectedClassNamesBySourcePath.set(
      projectedFile.sourcePath,
      new Set(Object.keys(projectedFile.projection.models)),
    )
  }
  const schemaClassNamesBySourcePath = buildSchemaClassNamesBySourcePath({
    outputDir,
    projectedFiles,
    knownSourcePaths: knownProjectedClassNamesBySourcePath.keys(),
  })
  for (const projectedFile of projectedFiles) {
    const compactProjection = compactDtsFileProjectionForBundle(projectedFile.projection, {
      repoRoot, declarationSchema,
      currentSourcePath: projectedFile.sourcePath,
      currentBundleFile: projectedFile.bundleFile,
      projectedClassNamesBySourcePath,
      schemaClassNamesBySourcePath,
      typeReferenceIndex,
    })
    mkdirSync(dirname(projectedFile.outputPath), { recursive: true })
    writeFileSync(projectedFile.outputPath, `${JSON.stringify(compactProjection, null, 2)}\n`, 'utf8')
  }

  const semanticReport = createSemanticGapReport(semanticGaps)
  const semanticLogJsonPath = resolve(outputDir, 'semantic-gaps.json')
  reportProgress(options, { phase: 'write-semantic-gaps', total })
  writeFileSync(semanticLogJsonPath, `${JSON.stringify(semanticReport, null, 2)}\n`, 'utf8')

  const manifest: DtsClassModelBundleManifest = {
    schemaVersion: DTS_CLASS_MODEL_BUNDLE_VERSION,
    protocol: DTS_CLASS_MODEL_BUNDLE_PROTOCOL,
    scannedFileCount: Object.keys(files).length,
    files: sortRecord(files),
    classIndex: sortRecord(classIndex),
    ...componentIndexProperty(componentIndex),
    ...(duplicates.length === 0 ? {} : { duplicates: sortDuplicateRecords(duplicates) }),
  }
  const manifestPath = resolve(outputDir, 'manifest.json')
  mkdirSync(outputDir, { recursive: true })
  reportProgress(options, { phase: 'write-manifest', total })
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  reportProgress(options, { phase: 'done', total })

  return {
    manifest,
    manifestPath,
    semanticLogJsonPath,
    semanticGapCount: semanticReport.gapCount,
    fileCount: projectedCount,
    modelCount,
  }
}

export { dtsSourcePathToBundleRelativeJson, resolveDtsBundleRelativeUrl } from './dts-bundle-url'

function normalizeKnownProjectedClassNamesBySourcePath(
  known: ReadonlyMap<string, ReadonlySet<string>> | undefined,
): ReadonlyMap<string, ReadonlySet<string>> {
  const normalized = new Map<string, ReadonlySet<string>>()
  for (const [sourcePath, classNames] of known ?? []) {
    normalized.set(sourceFileFromEmitPath(sourcePath), classNames)
  }
  return normalized
}

/** 以当前声明文件的词法绑定和本次 TS Program 解析出的声明文件登记引用。 */
function collectDtsTypeReferenceTargets(command: Readonly<{
  repoRoot: string
  sourceFile: ts.SourceFile
  checker: ts.TypeChecker
}>): ReadonlyMap<string, TypeReferenceTarget> {
  const {repoRoot, sourceFile, checker} = command
  const targets = new Map<string, TypeReferenceTarget>()
  const ambiguous = new Set<string>()

  function record(spelling: string, symbol: ts.Symbol | undefined): void {
    if (symbol === undefined || ambiguous.has(spelling)) return
    const actual = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
    const declarations = actual.declarations?.filter(node =>
      ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node) ||
      ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) ?? []
    const sources = new Set(declarations.map(node => normalizeRepoPath(node.getSourceFile().fileName, repoRoot)))
    if (sources.size !== 1) return
    const [source] = sources
    if (source === undefined || !isClassModelEmitPath(source)) return
    const target = {targetName: actual.name, targetSourcePath: sourceFileFromEmitPath(source)}
    const previous = targets.get(spelling)
    if (previous !== undefined && (previous.targetName !== target.targetName ||
      previous.targetSourcePath !== target.targetSourcePath)) {
      targets.delete(spelling)
      ambiguous.add(spelling)
      return
    }
    targets.set(spelling, target)
  }

  function visit(node: ts.Node): void {
    if (ts.isImportSpecifier(node) || ts.isImportClause(node) && node.name !== undefined) {
      if (node.name !== undefined) record(node.name.text, checker.getSymbolAtLocation(node.name))
    }
    if (ts.isTypeReferenceNode(node)) {
      record(node.typeName.getText(sourceFile), checker.getSymbolAtLocation(node.typeName))
    }
    if (ts.isImportTypeNode(node) && node.qualifier !== undefined) {
      record(node.getText(sourceFile), checker.getSymbolAtLocation(node.qualifier))
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return targets
}

function shouldReportFileProgress(current: number, total: number, interval: number): boolean {
  if (total === 0) return false
  if (current === total) return true
  if (interval <= 0) return false
  return current % interval === 0
}

function reportProgress(
  options: BuildDtsClassModelBundleOptions,
  event: BuildDtsClassModelBundleProgress,
): void {
  options.onProgress?.(event)
}

type MutableComponentIndex = {
  entries: Record<string, DtsClassModelBundleComponentEntry>
  byName: Record<string, string[]>
  byType: Record<string, string[]>
  byLevel: Record<string, string[]>
  byLayer: Record<string, string[]>
  byDirectory: Record<string, string[]>
}

type ComponentIndexEntryCommand = Readonly<{
  className: string
  sourcePath: string
  file: string
  component: ComponentProfileMeta | undefined
}>

function createMutableComponentIndex(): MutableComponentIndex {
  return {
    entries: {},
    byName: {},
    byType: {},
    byLevel: {},
    byLayer: {},
    byDirectory: {},
  }
}

function addComponentIndexEntry(
  index: MutableComponentIndex,
  command: ComponentIndexEntryCommand,
): void {
  const component = command.component
  if (component === undefined || Object.keys(component).length === 0) return
  index.entries[command.className] = {
    className: command.className,
    sourcePath: command.sourcePath,
    file: command.file,
    component,
  }
  addComponentIndexValue(index.byName, component.name, command.className)
  addComponentIndexValue(index.byType, component.type, command.className)
  addComponentIndexValue(index.byLevel, component.level, command.className)
  addComponentIndexValue(index.byLayer, component.layer, command.className)
  addComponentIndexValue(index.byDirectory, component.directory, command.className)
}

function addComponentIndexValue(
  bucket: Record<string, string[]>,
  key: string | undefined,
  className: string,
): void {
  if (key === undefined || key.length === 0) return
  bucket[key] ??= []
  bucket[key].push(className)
}

function componentIndexProperty(
  index: MutableComponentIndex,
): { componentIndex?: DtsClassModelBundleComponentIndex } {
  if (Object.keys(index.entries).length === 0) return {}
  return {
    componentIndex: {
      entries: sortRecord(index.entries),
      byName: sortComponentIndexBuckets(index.byName),
      byType: sortComponentIndexBuckets(index.byType),
      byLevel: sortComponentIndexBuckets(index.byLevel),
      byLayer: sortComponentIndexBuckets(index.byLayer),
      byDirectory: sortComponentIndexBuckets(index.byDirectory),
    },
  }
}

function sortComponentIndexBuckets(
  buckets: Record<string, string[]>,
): Record<string, readonly string[]> {
  const sorted: Record<string, readonly string[]> = {}
  for (const [key, values] of Object.entries(sortRecord(buckets))) {
    sorted[key] = [...new Set(values)].sort((left, right) => left.localeCompare(right))
  }
  return sorted
}

function sortRecord<T>(record: Readonly<Record<string, T>>): Record<string, T> {
  const sorted: Record<string, T> = {}
  for (const [key, value] of Object.entries(record).sort(([left], [right]) => left.localeCompare(right))) {
    sorted[key] = value
  }
  return sorted
}

function sortDuplicateRecords(
  duplicates: ReadonlyArray<{ className: string; keptFile: string; skippedFile: string }>,
): Array<{ className: string; keptFile: string; skippedFile: string }> {
  return [...duplicates].sort((left, right) => left.className.localeCompare(right.className)
    || left.keptFile.localeCompare(right.keptFile)
    || left.skippedFile.localeCompare(right.skippedFile))
}

function buildSchemaClassNamesBySourcePath(command: Readonly<{
  outputDir: string
  projectedFiles: readonly ProjectedBundleFile[]
  knownSourcePaths: Iterable<string>
}>): ReadonlyMap<string, ReadonlySet<string>> {
  const index = new Map<string, ReadonlySet<string>>()
  for (const sourcePath of command.knownSourcePaths) {
    const existing = readExistingShardSchemaClassNames(command.outputDir, sourcePath)
    if (existing.size > 0) index.set(sourcePath, existing)
  }
  for (const projectedFile of command.projectedFiles) {
    index.set(projectedFile.sourcePath, collectSchemaClassNames(projectedFile.projection.models))
  }
  return index
}

function collectSchemaClassNames(models: Readonly<Record<string, DtsTypeDeclarationModel>>): ReadonlySet<string> {
  const names = new Set<string>()
  const modelsWithSchema = attachModelJsonSchemas(models)
  for (const [className, model] of Object.entries(modelsWithSchema)) {
    if (model.jsonSchema !== undefined) names.add(className)
  }
  return names
}

function readExistingShardSchemaClassNames(outputDir: string, sourcePath: string): ReadonlySet<string> {
  const shardPath = resolve(outputDir, dtsSourcePathToBundleRelativeJson(sourcePath))
  try {
    const shard: unknown = JSON.parse(readFileSync(shardPath, 'utf8'))
    if (!isUnknownRecord(shard)) return new Set()
    const defs = shard['$defs']
    if (defs === null || typeof defs !== 'object' || Array.isArray(defs)) return new Set()
    return new Set(Object.keys(defs))
  } catch {
    return new Set()
  }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function collectSemanticGaps(projection: DtsFileProjectionDocument): readonly DtsClassModelSemanticGap[] {
  const gaps: DtsClassModelSemanticGap[] = []
  if (
    isMissingJsDoc(projection.module.jsdoc)
    || projection.module.jsdocSource === 'inferred'
    || isWeakModuleJsDoc(projection.module.jsdoc)
  ) {
    gaps.push(createModuleSemanticGap(projection.module))
  }
  for (const model of Object.values(projection.models)) {
    if (isMissingJsDoc(model.jsdoc)) {
      gaps.push(createSemanticGap({ kind: 'model', model, provenance: model.provenance }))
    }
    const constructorMeta = model.declarationKind === 'class' ? model.classDecl.constructorMeta : undefined
    if (constructorMeta !== undefined && isMissingJsDoc(constructorMeta.jsdoc)) {
      gaps.push(createSemanticGap({
        kind: 'constructor',
        model,
        provenance: constructorMeta.provenance,
        memberName: 'constructor',
      }))
    }
    for (const attribute of semanticGapAttributes(model)) {
      if (isMissingJsDoc(attribute.jsdoc)) {
        gaps.push(createSemanticGap({
          kind: 'attribute',
          model,
          provenance: attribute.provenance,
          memberName: attribute.name,
        }))
      }
    }
    for (const method of semanticGapMethods(model)) {
      if (isMissingJsDoc(method.jsdoc)) {
        gaps.push(createSemanticGap({
          kind: 'method',
          model,
          provenance: method.provenance,
          memberName: method.name,
        }))
      }
    }
  }
  return gaps
}

function semanticGapAttributes(model: DtsTypeDeclarationModel): readonly AttributeMeta[] {
  if (model.declarationKind === 'class') return model.classDecl.members.attributes
  if (model.declarationKind === 'interface') return model.interfaceDecl.members.attributes
  if (model.declarationKind === 'typeAlias') return model.typeAlias.members.attributes
  return model.enumDecl.members
}

function semanticGapMethods(model: DtsTypeDeclarationModel): readonly MethodMeta[] {
  if (model.declarationKind === 'class') return model.classDecl.members.methods
  if (model.declarationKind === 'interface') return model.interfaceDecl.members.methods
  if (model.declarationKind === 'typeAlias') return model.typeAlias.members.methods
  return []
}

function createModuleSemanticGap(module: DtsFileModuleSemanticMeta): DtsClassModelSemanticGap {
  return {
    kind: 'module',
    className: module.name,
    moduleName: module.name,
    reason: moduleSemanticGapReason(module),
    chainBreak: describeModuleSemanticGapChainBreak(module),
    fixHint: `在 ${module.sourceFile} 文件顶部补高质量模块级 JSDoc：说明职责、边界和 AI 选择该模块的用途，然后重新运行 generate:class-model-surface。`,
    declarationFile: module.sourcePath,
    declarationLine: 1,
    sourceFile: module.sourceFile,
    ...(module.componentName === undefined ? {} : { componentName: module.componentName }),
    ...(module.componentType === undefined ? {} : { componentType: module.componentType }),
    ...(module.componentLevel === undefined ? {} : { componentLevel: module.componentLevel }),
    ...(module.componentLayer === undefined ? {} : { componentLayer: module.componentLayer }),
    ...(module.componentDirectory === undefined ? {} : { componentDirectory: module.componentDirectory }),
  }
}

function createSemanticGap(command: CreateSemanticGapCommand): DtsClassModelSemanticGap {
  const { kind, model, provenance, memberName } = command
  const declarationFile = provenance?.file ?? ''
  const declarationLine = provenance?.line ?? 1
  const sourceFile = sourceFileFromEmitPath(declarationFile)
  return {
    kind,
    className: model.name,
    ...(memberName === undefined ? {} : { memberName }),
    reason: 'missing-jsdoc',
    chainBreak: describeSemanticGapChainBreak(kind, model, memberName),
    fixHint: `在 ${sourceFile} 的对应声明前补 JSDoc，然后重新运行 generate:class-model-surface。`,
    declarationFile,
    declarationLine,
    sourceFile,
    ...(provenance?.componentName === undefined ? {} : { componentName: provenance.componentName }),
    ...(provenance?.componentType === undefined ? {} : { componentType: provenance.componentType }),
    ...(provenance?.componentLevel === undefined ? {} : { componentLevel: provenance.componentLevel }),
    ...(provenance?.componentLayer === undefined ? {} : { componentLayer: provenance.componentLayer }),
    ...(provenance?.componentDirectory === undefined ? {} : { componentDirectory: provenance.componentDirectory }),
    ...(provenance?.declarationKind === undefined ? {} : { declarationKind: provenance.declarationKind }),
  }
}

function isMissingJsDoc(jsdoc: string): boolean {
  return jsdoc.trim().length === 0
}

function isWeakModuleJsDoc(jsdoc: string): boolean {
  const normalized = jsdoc.trim()
  if (normalized.length === 0) return false
  if (!hasModuleSemanticSections(normalized)) return true
  return /^@module\s+[^\n]+\n(?:@spark-appworks\/[^\s]+|app|workspace) 的 [^\n]+ 模块。\n导出 DtsTypeDeclarationModel symbol:/u.test(normalized)
    || /^@module\s+[^\n]+\n[^\n]+ 模块，属于 SPARK component [^\n]+。\n组件目录:/u.test(normalized)
    || /^@module\s+[^\n]+\n[^\n]+\n该 DTS shard 当前不导出 DtsTypeDeclarationModel symbol。$/u.test(normalized)
}

function hasModuleSemanticSections(jsdoc: string): boolean {
  return /^@module\s+\S+/u.test(jsdoc.trim())
    && jsdoc.includes('职责：')
    && jsdoc.includes('边界：')
    && jsdoc.includes('AI用途：')
}

function moduleSemanticGapReason(module: DtsFileModuleSemanticMeta): DtsClassModelSemanticGap['reason'] {
  if (module.jsdocSource === 'inferred') return 'inferred-module-jsdoc'
  if (isWeakModuleJsDoc(module.jsdoc)) return 'weak-module-jsdoc'
  return 'missing-jsdoc'
}

function describeModuleSemanticGapChainBreak(module: DtsFileModuleSemanticMeta): string {
  if (module.jsdocSource === 'inferred') {
    return `${module.name} 的模块级语义链断开：文件入口没有 JSDoc；当前只能使用路径、组件目录和导出 symbol 推导。`
  }
  if (isWeakModuleJsDoc(module.jsdoc)) {
    return `${module.name} 的模块级语义链过弱：当前说明只复述包名、路径、组件目录或 symbol 列表，没有表达职责、边界和使用场景。`
  }
  return `${module.name} 的模块级语义链断开：文件入口没有 JSDoc。`
}

function describeSemanticGapChainBreak(
  kind: DtsClassModelSemanticGapKind,
  model: DtsTypeDeclarationModel,
  memberName: string | undefined,
): string {
  if (kind === 'model') {
    return `${model.name} 的模型语义链在首次声明处断开：声明没有 JSDoc。`
  }
  if (kind === 'constructor') {
    return `${model.name}.constructor 的构造语义链断开：构造签名没有 JSDoc。`
  }
  return `${model.name}.${memberName ?? '<unknown>'} 的成员语义链断开：${kind} 声明没有 JSDoc。`
}

function createSemanticGapReport(
  gaps: readonly DtsClassModelSemanticGap[],
): DtsClassModelSemanticGapReport {
  const sorted = [...gaps].sort(compareSemanticGaps)
  return {
    gapCount: sorted.length,
    notes: [
      '.d.ts 是类型关系真源；declarationRelations 保留 extends / alias / intersection / union 等直接声明边。',
      'module 是单个 DTS shard 的入口语义；必须来自源文件头 JSDoc（职责/边界/AI用途），路径推导只作定位日志。',
      'model、constructor、attribute、method 都会记录 JSDoc 缺口；CI 门禁仅阻断 module/model/constructor。',
    ],
    gaps: sorted,
  }
}

function compareSemanticGaps(left: DtsClassModelSemanticGap, right: DtsClassModelSemanticGap): number {
  return left.declarationFile.localeCompare(right.declarationFile)
    || left.declarationLine - right.declarationLine
    || left.className.localeCompare(right.className)
    || left.kind.localeCompare(right.kind)
    || (left.memberName ?? '').localeCompare(right.memberName ?? '')
}
