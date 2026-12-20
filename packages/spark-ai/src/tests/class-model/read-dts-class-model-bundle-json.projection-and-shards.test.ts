import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {JsonSchemaValidator} from '@spark-appworks/spark-json-document'
import { DTS_CLASS_MODEL_BUNDLE_PROTOCOL, DTS_CLASS_MODEL_BUNDLE_VERSION, DTS_FILE_PROJECTION_VERSION } from '../../class-model/class-model/bundle/dts-bundle-types'
import { buildDtsClassModelBundle } from '../../class-model/class-model/bundle/build-dts-class-model-bundle'
import { DtsClassModelBundleLoader } from '../../class-model/class-model/bundle/dts-class-model-bundle-loader'
import { projectDtsFileProjection } from '../../class-model/class-model/declaration/project-from-declarations'
import { createDtsBundleClassModelKnowledgeProvider } from '../../class-model/knowledge'
import { readDtsClassModelBundleManifest, readDtsFileProjectionDocument } from '../../class-model/class-model/bundle/read-dts-class-model-bundle-json'
import {ClassModelRuntimeSchema} from '../../class-model/class-model/schema/class-model-runtime-schema'
import { removedReturnTypeField, removedReturnTypeRefsField, removedReturnTextField, bundleSourcePath, expectClassModel, expectTypeAliasModel } from './read-dts-class-model-bundle-json.fixtures'
import type { DtsTypeDeclarationModel } from '../../class-model/class-model/types'

const removedParamsTextField = ['params', 'Type', 'Text'].join('')

function expectInterfaceModel(model: DtsTypeDeclarationModel | undefined, name: string): Extract<DtsTypeDeclarationModel, { declarationKind: 'interface' }> {
  if (model?.declarationKind !== 'interface') throw new Error(`Expected interface model: ${name}`)
  return model
}

describe('readDtsClassModelBundleJson', () => {
  it('excludes private class members from an exported instance alias', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-alias-${String(process.pid)}-${String(Date.now())}`)
    const absolutePath = resolve(tempRoot, 'class-model-emit/class-alias.d.ts')
    try {
      mkdirSync(dirname(absolutePath), {recursive: true})
      writeFileSync(absolutePath, `
        declare class Base {
          private _receipt
          private reset
          #private
          public _rowKey: string
          get status(): string
        }
        export declare class DataSet extends Base {
          private _saveCompletion
          public saveRecord(): Promise<void>
        }
        export type DataSetAlias = DataSet
        export type RecordAlias = { _saveCompletion: string }
        type BaseProps = {
          /** Exact component version. */
          requiredComponentVersion?: string
          /** First source. */
          shared?: string
        }
        type OtherProps = {
          /** Other source. */
          shared?: string
        }
        export type JoinedProps = BaseProps & OtherProps
      `)
      const {models} = projectDtsFileProjection({repoRoot: tempRoot, absolutePath})
      const alias = expectTypeAliasModel(models['DataSetAlias'], 'DataSetAlias')
      const members = expectTypeAliasModel(models['JoinedProps'], 'JoinedProps').typeAlias.members.attributes
      expect(members.find(item => item.name === 'requiredComponentVersion')?.jsdoc).toBe('Exact component version.')
      expect(members.find(item => item.name === 'shared')?.jsdoc).toBe('')
      const publicNames = ['_rowKey', 'saveRecord', 'status']
      expect.soft(Object.keys(alias.jsonSchema?.properties ?? {}).sort()).toEqual(publicNames)
      expect.soft([...(alias.jsonSchema?.required ?? [])].sort()).toEqual(publicNames)
      expect.soft(alias.typeAlias.members.attributes.map(member => member.name).sort()).toEqual(publicNames)
      const record = expectTypeAliasModel(models['RecordAlias'], 'RecordAlias')
      expect(record.jsonSchema).toMatchObject({
        properties: {_saveCompletion: {type: 'string'}}, required: ['_saveCompletion'],
      })
    } finally {
      rmSync(tempRoot, {recursive: true, force: true})
    }
  })

  it('keeps common readonly union members and branch correlations through bundle knowledge', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-union-guide-${String(process.pid)}-${String(Date.now())}`)
    const absolutePath = resolve(tempRoot, 'class-model-emit/union-guide.d.ts')
    const outputDir = resolve(tempRoot, 'bundle')
    try {
      mkdirSync(dirname(absolutePath), {recursive: true})
      writeFileSync(absolutePath, `
        type Kind = 'route' | 'phase' | 'sequence' | 'parallel' | 'choice' | 'call' | 'task'
        type Control = Readonly<{when?: string; required?: boolean}>
        export type PartialMembers = Readonly<{kind: 'a'; shared: string; onlyA?: string}>
          | Readonly<{kind: 'b'; shared: string}>
        export type Candidate = Readonly<{
          id: string; parentId: string | null; index: number; class: readonly string[]; value: string
        }> & (
          | Readonly<{type: 'route'; data: Readonly<Record<string, never>>}>
          | Readonly<{type: Exclude<Kind, 'route' | 'call' | 'task'>; data: Control}>
          | Readonly<{type: 'call'; data: Control & Readonly<{routeRef: string}>}>
          | Readonly<{type: 'task'; data: Control & Readonly<{stationRef: string; maxTimes?: string}>}>
        )
      `)
      const projection = projectDtsFileProjection({repoRoot: tempRoot, absolutePath})
      const projected = expectTypeAliasModel(projection.models['Candidate'], 'Candidate')
      expect.soft(projected.typeAlias.members.attributes.map(item => item.name)).toEqual(['id', 'parentId', 'index', 'class', 'value', 'type', 'data'])
      expect.soft(projected.typeAlias.members.attributes.every(item => !item.writable)).toBe(true)
      expect(expectTypeAliasModel(projection.models['PartialMembers'], 'PartialMembers').typeAlias.members.attributes.map(item => item.name))
        .toEqual(['kind', 'shared'])
      const result = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles: [absolutePath], outputDir})
      const entry = Object.values(result.manifest.files)[0]
      if (!entry) throw new Error('missing union shard')
      const raw: unknown = JSON.parse(readFileSync(resolve(outputDir, entry.file), 'utf8'))
      for (const index of projected.typeAlias.members.attributes.keys()) {
        expect(raw).not.toHaveProperty(`models.Candidate.typeAlias.members.attributes.${String(index)}.schema`)
        expect(raw).not.toHaveProperty(`models.Candidate.typeAlias.members.attributes.${String(index)}.typeText`)
      }
      const rootSchema = readDtsFileProjectionDocument(raw).models['Candidate']?.jsonSchema
      if (rootSchema === undefined) throw new Error('missing candidate root schema')
      expect(rootSchema.anyOf).toHaveLength(4)
      const fetchJson = async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))
      const loader = new DtsClassModelBundleLoader({manifestUrl: pathToFileURL(result.manifestPath).href,
        fetchJson})
      await loader.ensureReachableClosure('Candidate')
      const schema = new ClassModelRuntimeSchema(loader.buildLoadedSurface()).bind(rootSchema)
      const common = {id: 'N', parentId: null, index: 0, class: [], value: ''}
      for (const branch of [{type: 'route', data: {}}, {type: 'phase', data: {}},
        {type: 'call', data: {routeRef: 'R'}}, {type: 'task', data: {stationRef: 'S'}}]) {
        expect(JsonSchemaValidator.validateJsonValue({...common, ...branch}, schema)).toMatchObject({ok: true})
      }
      for (const branch of [{type: 'route', data: {stationRef: 'S'}}, {type: 'task', data: {routeRef: 'R'}}, {type: 'call', data: {}}]) {
        expect(JsonSchemaValidator.validateJsonValue({...common, ...branch}, schema).ok).toBe(false)
      }
      const provider = createDtsBundleClassModelKnowledgeProvider({dtsClassModelManifestUrl: pathToFileURL(result.manifestPath).href,
        rootClassName: 'Candidate', fetchJson})
      await provider.init()
      const query = await provider.query({kind: 'Candidate', includeMembers: true})
      for (const [name, typeText] of Object.entries({id: 'string', index: 'number', class: 'string[]', value: 'string'})) {
        expect.soft(query).toHaveProperty('models.0.attributes', expect.arrayContaining([expect.objectContaining({name, typeText})]))
      }
      expect.soft(query).toHaveProperty('models.0.attributes', expect.arrayContaining([
        expect.objectContaining({name: 'parentId', typeText: expect.stringMatching(/^(?:null \| string|string \| null)$/u)}),
        expect.objectContaining({name: 'type', typeText: expect.stringContaining('"route"')}),
      ]))
      expect.soft(query).toHaveProperty('models.0.declarationTypeText', expect.stringContaining("type: 'task'"))
      const guide = await provider.modelGuide({kind: 'Candidate'})
      expect.soft(guide).toContain('type Candidate = Readonly<')
      expect.soft(guide).not.toContain('type Candidate {')
      expect.soft(guide).not.toContain(': unknown')
      for (const attributeName of ['id', 'parentId', 'index', 'class', 'value', 'type', 'data']) {
        const memberGuide = await provider.attributeGuide({kind: 'Candidate', attributeName})
        expect(memberGuide).not.toContain(': unknown')
        if (attributeName === 'type' || attributeName === 'data') {
          expect(memberGuide).toContain('type Candidate = Readonly<')
          expect(memberGuide).toContain("type: 'task'; data: Control & Readonly<{stationRef: string; maxTimes?: string}>")
          expect(memberGuide).toContain("type: 'call'; data: Control & Readonly<{routeRef: string}>")
        }
      }
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive: true, force: true})
    }
  })

  it('parses generated manifest with structural validation', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-manifest-${String(process.pid)}-${String(Date.now())}`)
    try {
      const sourcePath = 'class-model-emit/packages/spark-utils/src/ai-model.d.ts'
      const absolutePath = resolve(tempRoot, sourcePath)
      const outputDir = resolve(tempRoot, 'generated/dts-class-model')
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** AI editable model base. */',
        'export abstract class SparkAIModel {',
        '  /** Converts model state to JSON. */',
        '  abstract toJson(): Record<string, unknown>',
        '  /** Removes a model by module id. */',
        '  abstract remove(moduleId: string): boolean',
        '  /** Attaches another model. */',
        '  abstract attach(model: SparkAIModel): SparkAIModel',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const raw: unknown = JSON.parse(readFileSync(result.manifestPath, 'utf8'))
      const manifest = readDtsClassModelBundleManifest(raw)
      expect(manifest.schemaVersion).toBe(DTS_CLASS_MODEL_BUNDLE_VERSION)
      expect(manifest.protocol).toBe(DTS_CLASS_MODEL_BUNDLE_PROTOCOL)
      expect(Object.keys(manifest.classIndex)).toContain('SparkAIModel')
      expect(Object.keys(manifest.files)).toContain(bundleSourcePath(sourcePath))
      expect(manifest.files[bundleSourcePath(sourcePath)]?.module).toMatchObject({
        name: '@spark-appworks/spark-utils:ai-model',
        sourceFile: 'packages/spark-utils/src/ai-model.ts',
        jsdocSource: 'inferred',
      })
      expect(manifest.files[bundleSourcePath(sourcePath)]?.module.symbols).toContain('SparkAIModel')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('does not emit $ref to type aliases without persisted schema', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-ref-${String(process.pid)}-${String(Date.now())}`)
    try {
      const sourcePath = 'class-model-emit/packages/demo/src/adapter.d.ts'
      const absolutePath = resolve(tempRoot, sourcePath)
      const outputDir = resolve(tempRoot, 'generated/dts-class-model')
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** @module demo:adapter',
        ' * 职责：验证 schema ref 只指向实际存在的 $defs。',
        ' * 边界：只覆盖构造函数别名这种不可 JSON Schema 化的声明。',
        ' * AI用途：防止生成器把不可验证声明写成悬空 $ref。',
        ' */',
        '/** 构造函数别名，不应生成 JSON Schema $defs。 */',
        'export type Ctor = new (...args: never[]) => object',
        '/** 引用构造函数别名的可序列化命令。 */',
        'export type Command = Readonly<{',
        '  moduleClass: Ctor',
        '  name: string',
        '}>',
      ].join('\n'), 'utf8')

      buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const shardPath = resolve(outputDir, 'files', `${bundleSourcePath(sourcePath)}.json`)
      const shard = JSON.parse(readFileSync(shardPath, 'utf8')) as {
        $defs: Record<string, { properties?: Record<string, unknown> }>
      }

      expect(shard.$defs['Ctor']).toBeUndefined()
      expect(shard.$defs['Command']?.properties?.['moduleClass']).toEqual({
        type: 'object',
        title: 'Ctor',
      })
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('writes sorted manifest files and class index keys', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-sorted-${String(process.pid)}-${String(Date.now())}`)
    try {
      const alphaSourcePath = 'class-model-emit/packages/demo/src/alpha.d.ts'
      const zetaSourcePath = 'class-model-emit/packages/demo/src/zeta.d.ts'
      const alphaPath = resolve(tempRoot, alphaSourcePath)
      const zetaPath = resolve(tempRoot, zetaSourcePath)
      const outputDir = resolve(tempRoot, 'generated/dts-class-model')
      mkdirSync(dirname(alphaPath), { recursive: true })
      mkdirSync(dirname(zetaPath), { recursive: true })
      writeFileSync(alphaPath, [
        '/** Alpha model. */',
        'export class Alpha {',
        '  /** Creates Alpha. */',
        '  constructor()',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(zetaPath, [
        '/** Zeta model. */',
        'export class Zeta {',
        '  /** Creates Zeta. */',
        '  constructor()',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [zetaPath, alphaPath],
        outputDir,
      })
      const manifest = JSON.parse(readFileSync(result.manifestPath, 'utf8')) as {
        files: Record<string, unknown>
        classIndex: Record<string, unknown>
      }

      expect(Object.keys(manifest.files)).toEqual([bundleSourcePath(alphaSourcePath), bundleSourcePath(zetaSourcePath)])
      expect(Object.keys(manifest.classIndex)).toEqual(['Alpha', 'Zeta'])
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('keeps private declarations local before and after loading a shard or refreshing the index', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-private-${String(process.pid)}-${String(Date.now())}`)
    try {
      const firstSourcePath = 'class-model-emit/packages/demo/src/first.d.ts'
      const secondSourcePath = 'class-model-emit/packages/demo/src/second.d.ts'
      const firstPath = resolve(tempRoot, firstSourcePath)
      const secondPath = resolve(tempRoot, secondSourcePath)
      const outputDir = resolve(tempRoot, 'generated/dts-class-model')
      mkdirSync(dirname(firstPath), { recursive: true })
      writeFileSync(firstPath, 'type Props = { first: string }\nexport type FirstApi = { props: Props }\n', 'utf8')
      writeFileSync(secondPath, 'type Props = { second: string }\nexport type SecondApi = { props: Props }\n', 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [firstPath, secondPath],
        outputDir,
      })

      expect(result.manifest.duplicates).toBeUndefined()
      expect(Object.keys(result.manifest.classIndex)).toEqual(['FirstApi', 'SecondApi'])
      const firstEntry = result.manifest.files[bundleSourcePath(firstSourcePath)]
      if (firstEntry === undefined) throw new Error('Missing first private-symbol shard.')
      const firstProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, firstEntry.file), 'utf8')),
      )
      expect(firstProjection.symbols).toEqual(['FirstApi'])
      expect(firstProjection.models['Props']).toBeDefined()
      expect(firstProjection.models['FirstApi']).toBeDefined()
      const manifestUrl = pathToFileURL(result.manifestPath).href
      const fetchJson = async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))
      const loader = new DtsClassModelBundleLoader({manifestUrl, fetchJson})
      await expect(loader.ensureClassName('Props')).rejects.toThrow('no className')
      expect(await loader.ensureReachableClosure('FirstApi')).toEqual(['FirstApi'])
      await expect(loader.ensureClassName('Props')).rejects.toThrow('no className')
      await loader.reload()
      await loader.ensureSourcePath(bundleSourcePath(secondSourcePath))
      await expect(loader.ensureClassName('Props')).rejects.toThrow('no className')
      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: manifestUrl, rootClassName: 'FirstApi', fetchJson,
      })
      await provider.init()
      expect(await provider.modelGuide({kind: 'FirstApi'})).toContain('Props')
      await expect(provider.modelGuide({kind: 'Props'})).rejects.toThrow('no className')
      expect(await provider.query({includeMembers: false})).toHaveProperty('models', [expect.objectContaining({kind: 'FirstApi'})])
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('parses a generated per-file projection shard', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-shard-${String(process.pid)}-${String(Date.now())}`)
    try {
      const sourcePath = 'class-model-emit/packages/spark-utils/src/ai-model.d.ts'
      const absolutePath = resolve(tempRoot, sourcePath)
      const sourceTsPath = resolve(tempRoot, 'packages/spark-utils/src/ai-model.ts')
      const outputDir = resolve(tempRoot, 'generated/dts-class-model')
      mkdirSync(dirname(sourceTsPath), { recursive: true })
      writeFileSync(sourceTsPath, '/** AI editable model base. */\n', 'utf8')
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** AI editable model base. */',
        'export abstract class SparkAIModel {',
        '  /** Converts model state to JSON. */',
        '  abstract toJson(): Record<string, unknown>',
        '  /** Removes a model by module id. */',
        '  abstract remove(moduleId: string): boolean',
        '  /** Attaches another model. */',
        '  abstract attach(model: SparkAIModel): SparkAIModel',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const entry = result.manifest.files[bundleSourcePath(sourcePath)]
      if (entry === undefined) throw new Error(`Missing test shard entry: ${sourcePath}`)
      const raw: unknown = JSON.parse(readFileSync(resolve(outputDir, entry.file), 'utf8'))
      const projection = readDtsFileProjectionDocument(raw)
      const rawRecord = raw as {
        models?: Record<string, {
          classDecl?: {
            constructorMeta?: Record<string, unknown>
            members?: {
              methods?: Array<Record<string, unknown>>
            }
          }
        }>
      }
      const sparkModel = expectClassModel(projection.models['SparkAIModel'], 'SparkAIModel')
      expect(projection.schemaVersion).toBe(DTS_FILE_PROJECTION_VERSION)
      expect(projection.module).toMatchObject({
        name: '@spark-appworks/spark-utils:ai-model',
        sourceFile: 'packages/spark-utils/src/ai-model.ts',
        modulePath: 'ai-model',
        jsdocSource: 'source-file-jsdoc',
      })
      expect(projection.symbols).toContain('SparkAIModel')
      expect(projection.generatedAt).toBe(statSync(sourceTsPath).mtime.toISOString())
      expect(projection.models['SparkAIModel']?.jsonSchema).toMatchObject({
        type: 'object',
        title: 'SparkAIModel',
      })
      expect(Object.keys(projection.models)).toContain('SparkAIModel')
      expect(rawRecord.models?.['SparkAIModel']?.classDecl?.constructorMeta).not.toHaveProperty('paramsSchema')
      expect(rawRecord.models?.['SparkAIModel']?.classDecl?.constructorMeta).toHaveProperty('parameters', [])
      expect(sparkModel.classDecl.constructorMeta.signatureText).toBe('constructor()')
      expect(sparkModel.classDecl.constructorMeta.paramsSchema).toMatchObject({
        type: 'object',
        properties: {},
        additionalProperties: false,
      })
      const rawToJsonMethod = rawRecord.models?.['SparkAIModel']?.classDecl?.members?.methods
        ?.find(method => method['name'] === 'toJson')
      expect(rawToJsonMethod).toHaveProperty('parameters', [])
      const removeMethod = sparkModel.classDecl.members.methods.find(method => method.name === 'remove')
      const rawRemoveMethod = rawRecord.models?.['SparkAIModel']?.classDecl?.members?.methods
        ?.find(method => method['name'] === 'remove')
      expect(Object.keys(rawRemoveMethod ?? {})).toEqual([
        'name',
        'jsdoc',
        'parameters',
        'type',
      ])
      expect(rawRemoveMethod).not.toHaveProperty('paramsSchema')
      expect(rawRemoveMethod).not.toHaveProperty('returnSchema')
      expect(rawRemoveMethod).not.toHaveProperty(removedReturnTypeField)
      expect(rawRemoveMethod).not.toHaveProperty('signatureText')
      expect(removeMethod?.signatureText).toContain('remove(moduleId: string): boolean')
      expect(removeMethod?.parameterStyle).toBe('positional')
      expect(removeMethod?.parameters).toEqual([{
        name: 'moduleId',
        type: { type: 'intrinsic', name: 'string' },
      }])
      expect(removeMethod?.type).toEqual({ type: 'intrinsic', name: 'boolean' })
      expect(removeMethod).not.toHaveProperty(removedReturnTypeField)
      expect(removeMethod).not.toHaveProperty(removedReturnTypeRefsField)
      expect(removeMethod).not.toHaveProperty(removedReturnTextField)
      expect(removeMethod?.paramsSchema).toMatchObject({
        type: 'object',
        properties: {
          moduleId: { type: 'string' },
        },
      })
      expect(removeMethod?.returnSchema).toEqual({ type: 'boolean' })
      expect(removeMethod).not.toHaveProperty(removedParamsTextField)
      expect(removeMethod).not.toHaveProperty('provenance')
      const attachMethod = sparkModel.classDecl.members.methods.find(method => method.name === 'attach')
      expect(attachMethod?.signatureText).toContain('attach(model: SparkAIModel): SparkAIModel')
      expect(attachMethod?.parameterStyle).toBe('positional')
      expect(attachMethod?.parameters).toEqual([{
        name: 'model',
        type: {
          type: 'reference',
          name: 'SparkAIModel',
          sourcePath: bundleSourcePath(sourcePath),
        },
      }])
      expect(attachMethod).not.toHaveProperty(removedReturnTextField)
      expect(attachMethod?.type).toEqual({
        type: 'reference',
        name: 'SparkAIModel',
        sourcePath: bundleSourcePath(sourcePath),
      })
      expect(attachMethod).not.toHaveProperty(removedReturnTypeField)
      expect(attachMethod).not.toHaveProperty(removedReturnTypeRefsField)
      expect(attachMethod?.paramsSchema).toMatchObject({
        type: 'object',
        properties: {
          model: { $ref: '#/$defs/SparkAIModel' },
        },
      })
      expect(attachMethod?.returnSchema).toEqual({ $ref: '#/$defs/SparkAIModel' })
      expect(attachMethod).not.toHaveProperty(removedParamsTextField)
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('classifies spark component declarations from dts paths', () => {
    const cases = [
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.props.d.ts',
        declaration: 'export type RTableProps = { dataViewKey?: string }',
        className: 'RTableProps',
        expected: {
          componentName: 'RendererTable',
          componentType: 'r-table',
          componentLevel: 'table-level',
          componentLayer: 'data-view-container',
          componentDirectory: 'containers/data-views',
        },
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/containers/layout/RendererSection/RendererSection.props.d.ts',
        declaration: 'export type RSectionProps = { title?: string }',
        className: 'RSectionProps',
        expected: {
          componentName: 'RendererSection',
          componentType: 'r-section',
          componentLevel: 'container',
          componentLayer: 'layout-container',
          componentDirectory: 'containers/layout',
        },
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts',
        declaration: 'export type RTextProps = { field?: string }',
        className: 'RTextProps',
        expected: {
          componentName: 'FieldText',
          componentType: 'r-text',
          componentLevel: 'field-level',
          componentLayer: 'data-field',
          componentDirectory: 'fields/data-components',
        },
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/containers/filter/expression/RendererFilterExpression/RendererFilterExpression.props.d.ts',
        declaration: 'export type RFilterExpressionProps = { dataField: string }',
        className: 'RFilterExpressionProps',
        expected: {componentName: 'RendererFilterExpression', componentType: 'r-filter-expression',
          componentLevel: 'field-level', componentLayer: 'data-field', componentDirectory: 'containers/filter'},
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/ai/components/SparkAiDataEntry/SparkAiDataEntry.props.d.ts',
        declaration: 'export type SparkAiDataEntryProps = { dataViewKey: string }',
        className: 'SparkAiDataEntryProps',
        expected: {componentName: 'SparkAiDataEntry', componentType: 'ai-data-entry',
          componentLevel: 'table-level', componentLayer: 'data-view-container', componentDirectory: 'ai/components'},
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/display/data-components/value/DisplayTag/DisplayTag.props.d.ts',
        declaration: "export type TagType = 'info' | 'danger'",
        className: 'TagType',
        expected: {componentName: 'DisplayTag', componentType: 'r-tag',
          componentLevel: 'display', componentLayer: 'data-display', componentDirectory: 'display/data-components'},
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/containers/support/scope/RendererFieldScope.vue.d.ts',
        declaration: 'export type RendererFieldScopeProps = { row?: unknown }',
        className: 'RendererFieldScopeProps',
        expected: {
          componentName: 'RendererFieldScope',
          componentType: 'r-field-scope',
          componentLevel: 'row-level',
          componentLayer: 'row-scope',
          componentDirectory: 'containers/support',
        },
      },
      {
        sourcePath: 'class-model-emit/packages/spark-component/src/components/containers/support/scope/RendererFieldScope.props.d.ts',
        declaration: 'export type RendererFieldScopeProps = { row?: unknown }',
        className: 'RendererFieldScopeProps',
        expected: {
          componentName: 'RendererFieldScope',
          componentType: 'r-field-scope',
          componentLevel: 'row-level',
          componentLayer: 'row-scope',
          componentDirectory: 'containers/support',
        },
      },
    ]
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-${String(process.pid)}-${String(Date.now())}`)
    try {
      for (const item of cases) {
        const absolutePath = resolve(tempRoot, item.sourcePath)
        mkdirSync(dirname(absolutePath), { recursive: true })
        writeFileSync(absolutePath, `${item.declaration}\n`, 'utf8')
        const projection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath })
        expect(projection.models[item.className]?.provenance).toMatchObject(item.expected)
        expect(projection.module).toMatchObject(item.expected)
        expect(projection.module.jsdoc).toContain(String(item.expected.componentLayer))
      }
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('resolves named component members across shards without leaking union branches or unrelated kinds', async () => {
    const tempRoot = resolve(tmpdir(), `spark-component-members-${String(process.pid)}-${String(Date.now())}`)
    const dir = resolve(tempRoot, 'class-model-emit/packages/spark-component/src/components')
    const sources = [
      ['root', 'export type PageRoot = { title: string }'],
      ['page', "import type { RUserPickerProps } from './fields/data-components/FieldUserPicker.props'; export type PickerPage = { picker(): RUserPickerProps }"],
      ['shared', 'export type SharedOptions<T> = { optionDataViewKey: string; choose(key: string): void;\n/** @internal runtime */\n dataSource?: T }'],
      ['branches', 'export type OnlyLeft = { left: number }; export type Either = OnlyLeft | { right: string }'],
      ['fields/data-components/FieldUserPicker.props', 'export type RUserPickerProps = SharedOptions<string> & Either & { name: string }'],
    ] as const
    try {
      const rootFiles = sources.map(([file, declaration]) => {
        const path = resolve(dir, `${file}.d.ts`)
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, declaration, 'utf8')
        return path
      })
      const result = buildDtsClassModelBundle({ repoRoot: tempRoot, rootFiles, outputDir: resolve(tempRoot, 'bundle') })
      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: pathToFileURL(result.manifestPath).href,
        rootClassName: 'PageRoot',
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')),
      })
      const kind = 'RUserPickerProps'
      await expect(provider.query({ kind, includeMembers: true })).resolves.toMatchObject({
        models: [{ kind, attributes: expect.arrayContaining([expect.objectContaining({ name: 'optionDataViewKey' })]) }],
      })
      await expect(provider.query({ componentType: 'r-user-picker', keyword: 'choose', includeMembers: true }))
        .resolves.toMatchObject({ models: [{ kind, methods: [{ name: 'choose' }] }] })
      await expect(provider.modelGuide({ kind })).resolves.toContain('optionDataViewKey')
      await expect(provider.query({ kind, componentType: 'r-other', includeMembers: true })).resolves.toMatchObject({ models: [] })
      await expect(provider.attributeGuide({ kind, attributeName: 'optionDataViewKey' })).resolves.toContain('optionDataViewKey')
      await expect(provider.methodGuide({ kind, methodName: 'choose' })).resolves.toContain('choose')
      await expect(provider.attributeGuide({ kind, attributeName: 'left' })).rejects.toThrow('attribute not found')
      await expect(provider.attributeGuide({ kind, attributeName: 'dataSource' })).rejects.toThrow('attribute not found')
      await expect(provider.query({ includeMembers: false })).resolves.toMatchObject({ models: [{ kind: 'PageRoot' }] })
      const manifestUrl = pathToFileURL(result.manifestPath).href
      const shared = result.manifest.classIndex['SharedOptions']
      if (!shared) throw new Error('Missing shared declaration')
      let unavailable = true
      const nested = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: manifestUrl,
        rootClassName: 'PickerPage',
        fetchJson: async url => {
          if (unavailable && url === new URL(shared.file, manifestUrl).href) throw new Error('Unavailable shared shard')
          return JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))
        },
      })
      const members = () => nested.query({ includeMembers: true })
      await expect(members()).rejects.toThrow('Unavailable shared shard')
      unavailable = false
      const cold = await members()
      expect(cold).toMatchObject({
        models: [{ kind: 'PickerPage' }, {
          kind, attributes: [{ name: 'name' }, { name: 'optionDataViewKey' }], methods: [{ name: 'choose' }],
        }],
      })
      await nested.methodGuide({ kind, methodName: 'choose' })
      await expect(members()).resolves.toEqual(cold)
      await nested.refresh()
      await expect(nested.query({ keyword: 'choose', includeMembers: false })).resolves.toMatchObject({
        models: [{ kind }],
      })
      await expect(members()).resolves.toEqual(cold)
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('persists component profile without provenance while keeping query consumption', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-component-profile-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    const expectedComponent = {
      name: 'FieldText',
      type: 'r-text',
      level: 'field-level',
      layer: 'data-field',
      directory: 'fields/data-components',
    }
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** FieldText component props. */',
        'export type RTextProps = {',
        '  /** Bound field name. */',
        '  readonly field?: string',
        '  /** Replaces the displayed text. */',
        '  replace(text: string): void',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const entry = result.manifest.files[bundleSourcePath(sourcePath)]
      if (entry === undefined) throw new Error(`Missing component shard entry: ${sourcePath}`)
      expect(result.manifest.componentIndex?.entries['RTextProps']).toEqual({
        className: 'RTextProps',
        sourcePath: bundleSourcePath(sourcePath),
        file: entry.file,
        component: expectedComponent,
      })
      expect(result.manifest.componentIndex?.byLevel['field-level']).toEqual(['RTextProps'])
      expect(result.manifest.componentIndex?.byLayer['data-field']).toEqual(['RTextProps'])
      expect(result.manifest.componentIndex?.byType['r-text']).toEqual(['RTextProps'])
      const raw: unknown = JSON.parse(readFileSync(resolve(outputDir, entry.file), 'utf8'))
      const rawRecord = raw as {
        models?: Record<string, {
          component?: unknown
          typeAlias?: {
            members?: {
              attributes?: Array<Record<string, unknown>>
            }
          }
        }>
      }
      const rawModel = rawRecord.models?.['RTextProps']
      expect(JSON.stringify(raw)).not.toContain('"provenance"')
      expect(rawModel?.component).toEqual(expectedComponent)
      expect(rawModel).not.toHaveProperty('provenance')
      expect(rawModel?.typeAlias?.members?.attributes?.[0]).not.toHaveProperty('provenance')

      const projection = readDtsFileProjectionDocument(raw)
      expect(projection.models['RTextProps']?.component).toEqual(expectedComponent)
      expect(projection.models['RTextProps']).not.toHaveProperty('provenance')

      const fetchedFiles: string[] = []
      const loader = new DtsClassModelBundleLoader({
        manifestUrl: pathToFileURL(result.manifestPath).href,
        fetchJson: async (url) => {
          const filePath = fileURLToPath(url)
          fetchedFiles.push(relative(outputDir, filePath).replace(/\\/gu, '/'))
          return JSON.parse(readFileSync(filePath, 'utf8')) as unknown
        },
      })
      const componentEntries = await loader.listComponentIndexEntries({ level: 'field-level' })
      expect(componentEntries.map(componentEntry => componentEntry.className)).toEqual(['RTextProps'])
      expect(fetchedFiles).toEqual([
        relative(outputDir, result.manifestPath).replace(/\\/gu, '/'),
      ])
      await expect(loader.ensureComponentQuery({ type: 'r-text' })).resolves.toEqual(['RTextProps'])
      expect(fetchedFiles).toEqual([
        relative(outputDir, result.manifestPath).replace(/\\/gu, '/'),
        entry.file,
      ])

      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: pathToFileURL(result.manifestPath).href,
        rootClassName: 'RTextProps',
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
      })
      await provider.init()
      const query = await provider.query({ keyword: 'r-text', includeMembers: false })
      const payload = query as {
        models?: Array<{
          kind?: string
          component?: unknown
        }>
      }
      const queryModel = payload.models?.find(item => item.kind === 'RTextProps')
      expect(queryModel?.component).toEqual(expectedComponent)
      const indexedQuery = await provider.query({ componentLevel: 'field-level', includeMembers: false })
      const indexedPayload = indexedQuery as {
        models?: Array<{
          kind?: string
          component?: unknown
        }>
      }
      const indexedModel = indexedPayload.models?.find(item => item.kind === 'RTextProps')
      expect(indexedModel?.component).toEqual(expectedComponent)
      const guide = await provider.modelGuide({ kind: 'RTextProps' })
      for (const text of ['SPARK component type=r-text', 'FieldText component props.', 'type RTextProps = {',
        'Bound field name.', 'readonly field: string', 'Replaces the displayed text.', 'replace(text: string): void']) {
        expect(guide).toContain(text)
      }
      const fieldGuide = await provider.attributeGuide({kind: 'RTextProps', attributeName: 'field'})
      for (const text of ['SPARK component type=r-text', 'FieldText component props.', 'type RTextProps = {',
        'Bound field name.', 'readonly field: string']) expect(fieldGuide).toContain(text)
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('captures module-level leading jsdoc before imports', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-module-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-project-model/src/project/project-workspace.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/**',
        ' * ProjectWorkspace module boundary.',
        ' * Owns project editing IO and delegates state to ProjectModel.',
        ' */',
        "import type { HttpClientBase } from '@spark-appworks/spark-utils'",
        '/** Workspace options. */',
        'export type ProjectWorkspaceOptions = { http: HttpClientBase }',
      ].join('\n'), 'utf8')

      const projection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath })
      expect(projection.module).toMatchObject({
        name: '@spark-appworks/spark-project-model:project/project-workspace',
        sourceFile: 'packages/spark-project-model/src/project/project-workspace.ts',
        modulePath: 'project/project-workspace',
        jsdocSource: 'leading-jsdoc',
      })
      expect(projection.module.jsdoc).toContain('ProjectWorkspace module boundary')
      expect(projection.models['ProjectWorkspaceOptions']?.jsdoc).toContain('Workspace options')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('normalizes class member jsdoc without raw comment delimiters', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-member-jsdoc-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/demo-registry.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** Registry model used by the host. */',
        'export class DemoRegistry {',
        '  /**',
        '   * Registers a business entry.',
        '   *',
        '   * @param moduleId stable business module id.',
        '   * @returns true when the entry is accepted.',
        '   */',
        '  register(moduleId: string): boolean',
        '}',
      ].join('\n'), 'utf8')

      const projection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath })
      const model = projection.models['DemoRegistry']
      const demoRegistry = expectClassModel(model, 'DemoRegistry')
      const method = demoRegistry.classDecl.members.methods.find(item => item.name === 'register')

      expect(model?.jsdoc).toBe('Registry model used by the host.')
      expect(method?.jsdoc).toContain('Registers a business entry.')
      expect(method?.jsdoc).toContain('@param moduleId')
      expect(method?.jsdoc).toContain('@returns true when the entry is accepted.')
      expect(method?.jsdoc).not.toContain('/**')
      expect(method?.jsdoc).not.toContain('*/')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('captures module-level source file comments when dts cannot carry them', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-source-module-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-component/src/components/containers/layout/RendererButton.vue.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const vueSourcePath = resolve(tempRoot, 'packages/spark-component/src/components/containers/layout/RendererButton.vue')
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      mkdirSync(dirname(vueSourcePath), { recursive: true })
      writeFileSync(vueSourcePath, [
        '<!--',
        '@module RendererButton',
        'RendererButton 模块封装按钮容器的显示、动作触发和禁用态语义。',
        '-->',
        '<template><button /></template>',
      ].join('\n'), 'utf8')
      writeFileSync(absolutePath, [
        '/** Button props. */',
        'export type RButtonProps = { text?: string }',
      ].join('\n'), 'utf8')

      const projection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath })
      expect(projection.module).toMatchObject({
        sourceFile: 'packages/spark-component/src/components/containers/layout/RendererButton.vue',
        jsdocSource: 'source-file-jsdoc',
        componentName: 'RendererButton',
      })
      expect(projection.module.jsdoc).toContain('按钮容器')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('preserves raw declaration relations from dts syntax', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-relations-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        'export type SparkNodeProps = { id?: string }',
        'export type SparkFieldSemanticProps<T> = { value?: T }',
        'export interface RBaseProps { base?: string }',
        'export interface RDerivedProps extends RBaseProps { label?: string }',
        'export type RTextProps = SparkNodeProps & SparkFieldSemanticProps<string>',
      ].join('\n'), 'utf8')

      const projection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath })
      const derivedProps = expectInterfaceModel(projection.models['RDerivedProps'], 'RDerivedProps')
      const textProps = expectTypeAliasModel(projection.models['RTextProps'], 'RTextProps')
      expect(derivedProps.interfaceDecl.declarationRelations).toEqual([
        {
          kind: 'extends',
          typeText: 'RBaseProps',
          targetName: 'RBaseProps',
        },
      ])
      expect(textProps.typeAlias.declarationTypeText)
        .toBe('SparkNodeProps & SparkFieldSemanticProps<string>')
      expect(textProps.typeAlias.declarationRelations).toEqual([
        {
          kind: 'intersection',
          typeText: 'SparkNodeProps',
          targetName: 'SparkNodeProps',
        },
        {
          kind: 'intersection',
          typeText: 'SparkFieldSemanticProps<string>',
          targetName: 'SparkFieldSemanticProps',
        },
      ])
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('rejects stale component indexes before caching models and recovers on refresh', async () => {
    const tempRoot = resolve(tmpdir(), `spark-index-${process.pid}-${Date.now()}`)
    const source = resolve(tempRoot, 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts')
    const outputDir = resolve(tempRoot, 'bundle')
    try {
      mkdirSync(dirname(source), {recursive:true})
      writeFileSync(source, 'export type RTextProps = { field?: string }')
      const {manifest} = buildDtsClassModelBundle({repoRoot:tempRoot, rootFiles:[source], outputDir})
      const index = manifest.componentIndex
      const entry = index?.entries['RTextProps']
      if (!index || !entry) throw new Error('Missing field index')
      const manifestUrl = 'https://example.test/v2/manifest.json'
      let active = index
      const requests: string[] = []
      const loader = new DtsClassModelBundleLoader({manifestUrl, fetchJson:async url => {
        requests.push(url)
        if (url === manifestUrl) return {...manifest, componentIndex:active}
        return JSON.parse(readFileSync(resolve(outputDir, entry.file), 'utf8'))
      }})
      for (const invalid of [
        {...index, entries:{RTextProps:{...entry, file:'files/old.json'}}},
        {...index, entries:{RTextProps:{...entry, className:'Other'}}},
        {...index, entries:{RTextProps:{...entry, sourcePath:'other.ts'}}},
        {...index, byName:{}},
        {...index, byType:{'r-text':['RTextProps','RTextProps']}},
        {...index, byDirectory:{...index.byDirectory, old:['RTextProps']}},
        {...index, byLayer:{...index.byLayer, old:['Missing']}},
        {...index, byLevel:{}},
      ]) {
        active = invalid
        await expect(loader.reload()).rejects.toThrow(/component index/i)
      }
      expect(requests.every(url => url === manifestUrl)).toBe(true)
      active = {...index, byType:{'r-old':['RTextProps']},
        entries:{RTextProps:{...entry, component:{...entry.component, type:'r-old'}}}}
      await loader.reload()
      await expect(loader.ensureComponentQuery({type:'r-old'})).rejects.toThrow(/component profile/i)
      expect(loader.buildLoadedSurface().fileIndex).toEqual({})
      expect(Object.keys(loader.buildLoadedSurface().models)).toEqual([])
      active = index
      await loader.reload()
      await expect(loader.ensureComponentQuery({type:'r-text'})).resolves.toEqual(['RTextProps'])
      expect(requests.at(-1)).toBe(new URL(entry.file, manifestUrl).href)
    } finally {
      rmSync(tempRoot, {recursive:true, force:true})
    }
  })
})
