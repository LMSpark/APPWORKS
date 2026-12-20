import {JsonSchemaValidator} from '@spark-appworks/spark-json-document'
import {readDtsFileProjectionDocument} from '../../../packages/spark-ai/src/class-model/class-model/bundle/read-dts-class-model-bundle-json'
import type {DtsFileProjectionBundleJson} from '../../../packages/spark-ai/src/class-model/class-model/bundle/dts-bundle-types'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {afterEach, beforeEach, describe, expect, it} from 'vitest'
import {buildDtsClassModelBundle} from '../../../packages/spark-ai/src/class-model/class-model/bundle/build-dts-class-model-bundle'
import {createInMemoryDeclarationCompilerHost} from '../../../scripts/lib/class-model/declaration-host'

const entry = 'src/entry.ts'
const provider = 'packages/domain/provider.ts'
const barrel = 'packages/domain/index.ts'
const external = 'src/foreign.ts'
const emitName = (file: string) => file.replace(/\.ts$/u, '.d.ts')

describe('schema model links follow the declaration visible at the type use', () => {
  let root: string
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'class-model-reference-')) })
  afterEach(() => { rmSync(root, {recursive: true, force: true}) })

  function project(sources: ReadonlyMap<string, string>): DtsFileProjectionBundleJson {
    const emit = join(root, 'class-model-emit')
    const outputDir = join(root, 'bundle')
    const files = new Map([...sources].map(([file, source]) => [join(emit, emitName(file)), source]))
    const host = createInMemoryDeclarationCompilerHost({
      files, sourceOptions: {rootDir: root, baseUrl: root, outDir: emit, paths: {'@domain/api': [barrel]}},
    })
    const result = buildDtsClassModelBundle({repoRoot: root, rootFiles: [...files.keys()], outputDir, compilerHost: host})
    const shard = result.manifest.files[entry]
    if (shard === undefined) throw new Error(`Missing source shard for ${entry}`)
    return JSON.parse(readFileSync(join(outputDir, shard.file), 'utf8'))
  }

  it('uses only the unique declaration or an explicit local property description for projected members', () => {
    const shard = project(new Map([[entry, [
      'export type Policy = {',
      '  /** Check the parent before adding a child. */',
      '  add?(): boolean;',
      '};',
      'export type RequiredPolicy = Required<Policy>;',
      '/** Key for a typed service.',
      ' * @property name Registry key.',
      ' */',
      'export declare class Key {',
      '  readonly name: string;',
      '  /** Check the candidate value. */',
      '  read(value: unknown): boolean;',
      '  /** Current key length. */',
      '  get length(): number;',
      '}',
      'export type Alias = Key;',
      'export type Session = {',
      '  /** Confirmed revision. */',
      '  get revision(): number;',
      '  set revision(value: number);',
      '};',
      '/** Only the listed counters are exposed.',
      ' * @property active Count of live instances.',
      ' * @property pending One.',
      ' * @property pending Two.',
      ' */',
      'export type Counts = Record<"active" | "pending" | "other", number>;',
      'export type Conflict = Required<Policy & {',
      '  /** Second signature. */',
      '  add(): boolean;',
      '}>;',
      'export type External = Pick<ReadonlyMap<string, string>, "get">;',
    ].join('\n')]]))
    const {models} = readDtsFileProjectionDocument(shard)
    const description = (owner: string, key: string) => {
      const model = models[owner]
      const members = model?.declarationKind === 'typeAlias' ? model.typeAlias.members
        : model?.declarationKind === 'class' ? model.classDecl.members : undefined
      const attribute = members?.attributes.find(item => item.name === key)
      if (!attribute) throw new Error(`Missing ${owner}.${key}`)
      return attribute.jsdoc
    }
    expect(description('RequiredPolicy', 'add')).toBe('Check the parent before adding a child.')
    expect(description('Key', 'name')).toBe('Registry key.')
    expect(description('Alias', 'name')).toBe('Registry key.')
    expect(description('Alias', 'read')).toBe('Check the candidate value.')
    expect(description('Alias', 'length')).toBe('Current key length.')
    expect(description('Session', 'revision')).toBe('Confirmed revision.')
    expect(description('Counts', 'active')).toBe('Count of live instances.')
    expect(description('Counts', 'pending')).toBe('')
    expect(description('Counts', 'other')).toBe('')
    expect(description('Conflict', 'add')).toBe('')
    expect(description('External', 'get')).toBe('')
  })

  it('preserves the builtin Record and DOM File when an unrelated module declares both names', () => {
    const shard = project(new Map([
      [external, 'type File = { fileHash: string }; type Record = { scope: string }; type ForeignObject = object; export declare const install: string;'],
      [entry, 'export declare class Api { get(): Record<string, unknown>; upload(file: File): void }; export type Options = { style: object };'],
    ]))
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.get.return'], {type: 'object', title: 'Record<string, unknown>'})
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.upload.params', 'properties', 'file'], {type: 'object', title: 'File'})
    expect(shard).toHaveProperty(['$defs', 'Options', 'properties', 'style'], true)
  })

  it('resolves imported aliases and namespace members through the package barrel and respects a method type parameter', () => {
    const shard = project(new Map([
      [provider, 'export type Record = { owned: string }; export type File = { ownedFile: string };'],
      [barrel, 'export { Record, File } from "./provider.js";'],
      [external, 'type Record = { unrelated: number }; type File = { unrelated: number }; export declare const install: string;'],
      [entry, [
        'import type { Record as Owned, File as Uploaded } from "@domain/api";',
        'import type * as Domain from "@domain/api";',
        'export declare class Api { named(input: Owned): Uploaded; qualified(input: Domain.File): Domain.Record; generic<Owned>(input: Owned): Owned }',
      ].join('\n')],
    ]))
    const record = expect.objectContaining({$ref: '../packages/domain/provider.ts.json#/$defs/Record'})
    const file = expect.objectContaining({$ref: '../packages/domain/provider.ts.json#/$defs/File'})
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.named.params', 'properties', 'input'], record)
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.named.return'], file)
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.qualified.params', 'properties', 'input'], file)
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.qualified.return'], record)
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.generic.params', 'properties', 'input'], true)
    expect(shard).toHaveProperty(['$defs', 'Api', '$defs', 'method.generic.return'], true)
  })

  it('retains both sides of a recursive Readonly declaration through the declaring module', () => {
    const shard = project(new Map([
      [entry, [
        'export type Node = Readonly<{ attributes?: readonly Attribute[] }>;',
        'export type Attribute = Readonly<{ owner?: Node }>;',
        'export type Command = Readonly<{ original?: Node }>;',
      ].join('\n')],
    ]))
    expect(shard).toHaveProperty(['$defs', 'Command', 'properties', 'original'], {$ref: '#/$defs/Node'})
    expect(shard).toHaveProperty(['$defs', 'Node', 'properties', 'attributes', 'items'], {$ref: '#/$defs/Attribute'})
    expect(shard).toHaveProperty(['$defs', 'Attribute', 'properties', 'owner'], {$ref: '#/$defs/Node'})
  })


  it('keeps the declaration of each inherited property when two unrelated modules use the same type name', () => {
    const shard = project(new Map([
      ['packages/left/child.ts', 'export type Children = Array<string | number>;'],
      ['packages/right/child.ts', 'export type Children = { selected: boolean };'],
      ['packages/left/props.ts', 'import type {Children} from "./child"; export type Left = { children?: Children };'],
      ['packages/right/props.ts', 'import type {Children} from "./child"; export type Right = { selection?: Children };'],
      [entry, [
        'import type {Left} from "../packages/left/props";',
        'import type {Right} from "../packages/right/props";',
        'export type ComponentProps = Left & Right;',
      ].join('\n')],
    ]))
    expect(shard).toHaveProperty(['$defs', 'ComponentProps', 'properties', 'children'], {
      $ref: '../packages/left/child.ts.json#/$defs/Children',
    })
    expect(shard).toHaveProperty(['$defs', 'ComponentProps', 'properties', 'selection'], {
      $ref: '../packages/right/child.ts.json#/$defs/Children',
    })
  })

  it('keeps shared fields and exclusive branches in an inline work order command', () => {
    const shard = project(new Map([[entry, [
      'export declare class Orders {',
      '  handle(input: {id: string} & ({kind: "assign"; worker: string} | {kind: "close"; reason: string})): void;',
      '}',
    ].join('\n')]]))
    const orders = readDtsFileProjectionDocument(shard).models['Orders']
    if (orders?.declarationKind !== 'class') throw Error('缺少工单类')
    const schema = orders.classDecl.members.methods.find(method => method.name === 'handle')?.paramsSchema
    if (!schema) throw Error('缺少工单参数')
    const check = (input: Record<string, string>) => JsonSchemaValidator.validateJsonValue({input}, schema).ok
    const assign = {id: 'K', kind: 'assign', worker: 'W'}
    expect(check(assign)).toBe(true)
    expect(check({id: 'K', kind: 'close', reason: '完成'})).toBe(true)
    expect(check({...assign, reason: '串入关闭字段'})).toBe(false)
    expect(check({kind: 'assign', worker: 'W'})).toBe(false)
    expect(check({id: 'K', kind: 'close'})).toBe(false)
    expect(check({...assign, other: '未声明'})).toBe(false)
  })

  it('validates each recursive work order against its own branch after shard hydration', () => {
    const shard = project(new Map([[entry, [
      'export type Worker = { code: string };',
      'export type WorkOrder = { id: string; children?: WorkOrder[] } & (',
      '  { kind: "open"; note: string } | { kind: "assigned"; worker: Worker });',
    ].join('\n')], [external, 'export type Worker = { code: number };']]))
    const model = readDtsFileProjectionDocument(shard).models['WorkOrder']
    if (!model || model.declarationKind !== 'typeAlias' || !model.jsonSchema) throw Error('Missing WorkOrder schema')
    expect(model.jsonSchema).toEqual(shard.$defs['WorkOrder'])
    const schema = {$defs: shard.$defs, $ref: '#/$defs/WorkOrder'}
    const check = (value: unknown) => JsonSchemaValidator.validateJsonValue(value, schema).ok
    const assigned = {id:'2', kind:'assigned', worker:{code:'A'}}
    const open = {id:'1', kind:'open', note:'check', children:[assigned]}
    expect(check(open)).toBe(true)
    expect(check({...open, worker:assigned.worker})).toBe(false)
    expect(check({...open, children:[{...assigned, worker:{code:42}}]})).toBe(false)
    expect(check({kind:'assigned', worker:{code:'A'}})).toBe(false)
    expect(check({...open, children:[{id:'2', kind:'assigned'}]})).toBe(false)
    expect(check({...open, children:[{...assigned, kind:'open'}]})).toBe(false)
    expect(model.typeAlias.members.attributes.map(item => item.name).sort()).toEqual(['children','id','kind'])
  })

  it('keeps local and imported Worker identities distinct in the same hydrated class', () => {
    const shard = project(new Map([
      [provider, 'export type Worker = { externalId: number };'],
      [barrel, 'export { Worker } from "./provider.js";'],
      [entry, [
        'import type { Worker as External } from "@domain/api";',
        'export type Worker = { code: string };',
        'export declare class Dispatch { local: Worker; remote: External; assign(input: Worker): External; receive(input: External): Worker }',
      ].join('\n')],
    ]))
    const model = readDtsFileProjectionDocument(shard).models['Dispatch']
    if (model?.declarationKind !== 'class') throw Error('Missing Dispatch declaration')
    const {attributes, methods} = model.classDecl.members
    const local = expect.objectContaining({$ref:'#/$defs/Worker'})
    const remote = expect.objectContaining({$ref:'../packages/domain/provider.ts.json#/$defs/Worker'})
    expect(attributes.find(item => item.name === 'local')?.schema).toEqual(local)
    expect(attributes.find(item => item.name === 'remote')?.schema).toEqual(remote)
    expect(methods.find(item => item.name === 'assign')).toMatchObject({
      paramsSchema:{properties:{input:local}}, returnSchema:remote,
    })
    expect(methods.find(item => item.name === 'receive')).toMatchObject({
      paramsSchema:{properties:{input:remote}}, returnSchema:local,
    })
  })

  async function createLoader(onRead?: (url: string) => void) {
    const {DtsClassModelBundleLoader} = await import('../../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader')
    const {fileURLToPath, pathToFileURL} = await import('node:url')
    return new DtsClassModelBundleLoader({
      manifestUrl: pathToFileURL(join(root, 'bundle', 'manifest.json')).href,
      fetchJson: async url => {
        onRead?.(url)
        return JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))
      },
    })
  }

  it.each([false, true])('binds projected private fields to the original shard with a public namesake %s', async collision => {
    const shard = project(new Map([
      [provider, 'type Rule = { key: string; next?: Rule }; export type Source = { rule: Rule; tag: string };'],
      [barrel, 'export { Source } from "./provider.js";'],
      [external, collision ? 'export declare class Rule { unrelated: number; run(): void }' : 'export type Other = string;'],
      [entry, [
        'import type { Source } from "@domain/api";',
        'export type Projected = Omit<Source, "tag">;',
        'export declare class Editor { save(input: Projected): string; current: Projected }',
      ].join('\n')],
    ]))
    expect(shard).toHaveProperty(['$defs', 'Projected', 'properties', 'rule', '$ref'], '../packages/domain/provider.ts.json#/$defs/Rule')
    let reads = 0
    const loader = await createLoader(url => {
      if (url.endsWith('/packages/domain/provider.ts.json') && ++reads === 1) throw new Error('provider unavailable')
    })
    if (collision) {
      await loader.ensureClassName('Rule')
      await loader.ensureClassName('Editor')
      const {createRuntimeApiMetadataFromSurface} = await import('../../../packages/spark-ai/src/class-model/class-model/dts-surface-to-runtime-api')
      expect(() => createRuntimeApiMetadataFromSurface(loader.buildLoadedSurface(), 'Editor')).toThrow('Missing ClassModel schema definition')
    }
    await expect(loader.buildRuntimeApiMetadata('Editor')).rejects.toThrow('provider unavailable')
    expect(loader.buildLoadedSurface().models['Source']).toBeUndefined()
    const {rootApi} = await loader.buildRuntimeApiMetadata('Editor')
    expect(reads).toBe(2)
    const schema = rootApi.actions.find(action => action.name === 'save')?.paramsSchema
    if (!schema) throw new Error('Missing Editor.save')
    const accepts = (rule: unknown) => JsonSchemaValidator.validateDeserializedParams({input: {rule}}, schema).ok
    expect(accepts({key: 'A', next: {key: 'B'}})).toBe(true)
    expect(accepts({key: 'A', next: {unrelated: 1}})).toBe(false)
    expect(accepts({unrelated: 1})).toBe(false)
    expect(rootApi.attributes?.find(item => item.name === 'current')?.api).toBeUndefined()
    expect(await loader.ensureReachableClosure('Editor')).not.toContain('Rule')
    if (!collision) await expect(loader.ensureClassName('Rule')).rejects.toThrow('no className')
    await loader.reload()
    const again = await loader.buildRuntimeApiMetadata('Editor')
    expect(again.rootApi.actions[0]?.paramsSchema).toEqual(schema)
    expect(reads).toBe(3)
    const {executeDtsNativeScript} = await import('../../../packages/spark-ai/src/agent/native-runtime/dts-native-script-runner')
    const {fileURLToPath, pathToFileURL} = await import('node:url')
    const calls: unknown[] = []
    const command = {
      instance: {save(input: unknown) { calls.push(input); return 'saved' }},
      manifestUrl: pathToFileURL(join(root, 'bundle', 'manifest.json')).href, rootClassName: 'Editor',
      fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')),
    }
    const valid = await executeDtsNativeScript({...command, script: 'return await this.save({rule:{key:"A"}})'})
    expect(valid).toMatchObject({ok: true, data: 'saved'})
    const wrong = await executeDtsNativeScript({...command, script: 'return await this.save({rule:{unrelated:1}})'})
    expect(wrong).toMatchObject({ok: false, checks: expect.arrayContaining([expect.objectContaining({code: 'SCHEMA_VALIDATION_FAILED'})])})
    expect(calls).toEqual([{rule: {key: 'A'}}])
  })

  it('keeps the imported API callable without attaching it to a same-named local value', async () => {
    project(new Map([
      [provider, 'export declare class Worker { externalId: number; run(): void }'],
      [barrel, 'export { Worker } from "./provider.js";'],
      [entry, [
        'import type { Worker as External } from "@domain/api";',
        'type Worker = { ticket: string };',
        'export declare class Dispatch { local: Worker; remote: External; assign(value: Worker): Worker; receive(value: External): External }',
      ].join('\n')],
    ]))
    const loader = await createLoader()
    await loader.ensureClassName('Worker')
    const {rootApi} = await loader.buildRuntimeApiMetadata('Dispatch')
    const assign = rootApi.actions.find(action => action.name === 'assign')
    const receive = rootApi.actions.find(action => action.name === 'receive')
    if (!assign || !receive) throw new Error('Missing Dispatch operations')
    expect(JsonSchemaValidator.validateDeserializedParams({value: {ticket: 'A'}}, assign.paramsSchema).ok).toBe(true)
    expect(JsonSchemaValidator.validateDeserializedParams({value: {externalId: 1}}, assign.paramsSchema).ok).toBe(false)
    expect(JsonSchemaValidator.validateDeserializedParams({value: {externalId: 1}}, receive.paramsSchema).ok).toBe(true)
    expect(receive.resultApis?.[0]?.api?.kind).toBe('Worker')
    expect(rootApi.attributes?.find(item => item.name === 'remote')?.api?.kind).toBe('Worker')
    expect(assign.resultApis).toBeUndefined()
    expect(rootApi.attributes?.find(item => item.name === 'local')?.api).toBeUndefined()
  })

  it.each(['first', 'second', 'parallel'])('keeps recursive parameter types in their declaring shard when loading %s', async order => {
    project(new Map([
      [entry, 'type Input = { ticket: string; next?: Input }; export declare class Editor { create(value: Input): void }'],
      [external, 'type Input = { tenant: number }; export declare class Resolver { create(value: Input): void }'],
    ]))
    const loader = await createLoader()
    if (order !== 'parallel') await loader.ensureClassName(order === 'first' ? 'Editor' : 'Resolver')
    const [editor, resolver] = await Promise.all(['Editor', 'Resolver'].map(async name => {
      const metadata = await loader.buildRuntimeApiMetadata(name)
      const schema = metadata.rootApi.actions.find(action => action.name === 'create')?.paramsSchema
      if (!schema) throw new Error(`Missing ${name}.create schema`)
      return (value: unknown) => JsonSchemaValidator.validateDeserializedParams({value}, schema).ok
    }))
    const ticket = {ticket: 'A', next: {ticket: 'B'}}
    const tenant = {tenant: 2}
    expect([editor?.(ticket), editor?.(tenant), editor?.({...ticket, next: tenant})]).toEqual([true, false, false])
    expect([resolver?.(ticket), resolver?.(tenant)]).toEqual([false, true])
    expect(Object.keys(loader.buildLoadedSurface().models).sort()).toEqual(['Editor', 'Resolver'])
  })

  it.each(['reverse', 'declared', 'parallel'])('uses the manifest owner for duplicate names in %s loading order', async order => {
    project(new Map([
      [entry, 'export type Worker = { local: string }; export type Order = { id: string };'],
      [external, 'export type Worker = { remote: number }; export type Ticket = { key: string };'],
    ]))
    const loader = await createLoader()
    const manifest = await loader.init()
    const owner = manifest.classIndex['Worker']?.sourcePath
    if (owner !== entry && owner !== external) throw Error('Missing Worker owner')
    const other = owner === entry ? external : entry
    if (order === 'reverse') {
      const original = await loader.ensureSourcePath(other)
      expect(original.models['Worker']).toBeDefined()
      expect(loader.buildLoadedSurface().models['Worker']).toBeUndefined()
    } else if (order === 'declared') await loader.ensureClassName('Worker')
    const [, selected] = await Promise.all([loader.ensureSourcePath(other), loader.ensureClassName('Worker')])
    const expected = (await loader.ensureSourcePath(owner)).models['Worker']
    expect(selected).toBe(expected)
    expect(loader.buildLoadedSurface().models['Worker']).toBe(expected)
    expect(await loader.ensureClassName('Ticket')).toBeDefined()
    expect(await loader.ensureClassName('Order')).toBeDefined()
  })

  it.each(['type', 'interface'])('retains grouped callable members and their original Worker sources in %s', async kind => {
    const body = [
      'local: Worker;',
      'assign(input: Worker): External;',
      'receive: (((input: External) => Worker));',
      'fallback: ((() => Worker) | string);',
    ].join('\n')
    const shard = project(new Map([
      [provider, 'export type Worker = { externalId: number };'],
      [barrel, 'export { Worker } from "./provider.js";'],
      [entry, [
        'import type { Worker as External } from "@domain/api";',
        'export type Worker = { code: string };',
        kind === 'type' ? `export type Dispatch = Readonly<(({ ${body} }))>;` : `export interface Dispatch { ${body} }`,
      ].join('\n')],
    ]))
    const model = readDtsFileProjectionDocument(shard).models['Dispatch']
    const members = model?.declarationKind === 'typeAlias' ? model.typeAlias.members
      : model?.declarationKind === 'interface' ? model.interfaceDecl.members : undefined
    expect(members?.methods.map(item => item.name)).toEqual(['assign','receive'])
    expect(members?.attributes.map(item => item.name)).toEqual(['local','fallback'])
    const {projectDtsFileProjection} = await import('../../../packages/spark-ai/src/class-model/class-model/declaration/project-from-declarations')
    const absolutePath = join(root, 'dispatch.d.ts')
    writeFileSync(absolutePath, [
      'type Worker = { code: string }; type External = { externalId: number };',
      kind === 'type' ? `export type Dispatch = Readonly<(({ ${body} }))>;` : `export interface Dispatch { ${body} }`,
    ].join('\n'))
    const original = projectDtsFileProjection({repoRoot:root, absolutePath}).models['Dispatch']
    const source = original?.declarationKind === 'typeAlias' ? original.typeAlias.members
      : original?.declarationKind === 'interface' ? original.interfaceDecl.members : undefined
    if (!source) throw Error('Missing original Dispatch')
    for (const member of [...source.attributes, ...source.methods]) {
      expect(member.provenance).toMatchObject({file:'dispatch.ts', className:'Dispatch', memberName:member.name,
        declarationKind:kind === 'type' ? 'typeAlias' : 'interface'})
    }
    const local = expect.objectContaining({$ref:'#/$defs/Worker'})
    const remote = expect.objectContaining({$ref:'../packages/domain/provider.ts.json#/$defs/Worker'})
    expect(members?.methods[0]).toMatchObject({paramsSchema:{properties:{input:local}}, returnSchema:remote})
    expect(members?.methods[1]).toMatchObject({paramsSchema:{properties:{input:remote}}, returnSchema:local})
  })

  it.each([
    'export declare class Dispatch { assign(input: Worker): External; assign(input: External): Worker }',
    'export type Dispatch = { assign(input: Worker): External } & { assign(input: External): Worker }',
  ])('preserves the owner of every overload in %s', declaration => {
    const shard = project(new Map([
      [provider, 'export type Worker = { externalId: number };'],
      [barrel, 'export { Worker } from "./provider.js";'],
      [entry, ['import type { Worker as External } from "@domain/api";',
        'export type Worker = { code: string };', declaration].join('\n')],
    ]))
    const model = readDtsFileProjectionDocument(shard).models['Dispatch']
    const methods = model?.declarationKind === 'class' ? model.classDecl.members.methods
      : model?.declarationKind === 'typeAlias' ? model.typeAlias.members?.methods : undefined
    const local = expect.objectContaining({$ref:'#/$defs/Worker'})
    const remote = expect.objectContaining({$ref:'../packages/domain/provider.ts.json#/$defs/Worker'})
    expect(methods).toMatchObject([
      {paramsSchema:{properties:{input:local}}, returnSchema:remote},
      {paramsSchema:{properties:{input:remote}}, returnSchema:local},
    ])
  })
})
