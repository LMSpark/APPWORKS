import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

import { buildDtsClassModelBundle } from '../../class-model/class-model/bundle/build-dts-class-model-bundle'
import { ClassModelKnowledgeService } from '../../class-model/knowledge/class-model-knowledge-service'
import { DtsClassModelBundleLoader } from '../../class-model/class-model/bundle/dts-class-model-bundle-loader'
import { createRuntimeApiMetadataFromSurface } from '../../class-model/class-model/dts-surface-to-runtime-api'
import { readDtsFileProjectionDocument } from '../../class-model/class-model/bundle/read-dts-class-model-bundle-json'
import { executeDtsNativeScript } from '../../agent/native-runtime/dts-native-script-runner'
import { ClassModelRuntimeSchema } from '../../class-model/class-model/schema/class-model-runtime-schema'
import { JsonSchemaValidator } from '@spark-appworks/spark-json-document'

describe('dts-surface-to-runtime-api', () => {
  it('preserves optional models, array order and element contracts in generated scripts', async () => {
    const tempRoot = resolve(tmpdir(), `spark-model-results-${process.pid}-${Date.now()}`)
    const sourcePath = resolve(tempRoot, 'class-model-emit/src/results.d.ts')
    try {
      mkdirSync(dirname(sourcePath), {recursive:true})
      writeFileSync(sourcePath, `
        export class Item { id: string; read(prefix: string): string }
        export class Catalog {
          active: Item | null
          missing?: Item
          rows: Item[]
          index: Record<string, Item>
          byId(): Record<string, Item>
          find(): Item | undefined
          load(): Promise<Item | null>
          list(): ReadonlyArray<Item>
          query(): Promise<Item[]>
        }
      `)
      const bundle = buildDtsClassModelBundle({repoRoot:tempRoot, rootFiles:[sourcePath], outputDir:resolve(tempRoot,'bundle')})
      const reads: string[] = []
      const rows = ['b','a'].map(id => ({id, read(prefix: string) { reads.push(id); return prefix + this.id }}))
      const index = {b:rows[0],a:rows[1]}
      const instance = {active:null, index, byId:() => index, rows, list:() => rows, query:async () => rows, find:() => undefined, load:async () => null}
      const command = {instance, rootClassName:'Catalog', manifestUrl:pathToFileURL(bundle.manifestPath).href,
        fetchJson:async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url),'utf8'))}
      const run = (script: string) => executeDtsNativeScript({...command,script})
      expect.soft(await run(`
        return [this.active === null, this.missing === undefined, this.find() === undefined,
          (await this.find()) === undefined, (await this.load()) === null, this.find()?.id ?? 'absent']
      `)).toMatchObject({ok:true, data:[true,true,true,true,true,'absent']})
      expect.soft(await run(`
        const local = this.rows
        local.reverse()
        const list = this.list()
        const loaded = await this.query()
        return [Array.isArray(list), local[0].id, list.length, list[0].read('first-'), loaded.map(row => row.id)]
      `)).toMatchObject({ok:true, data:[true,'a',2,'first-b',['b','a']]})
      for (const path of ['this.rows', 'this.list()', '(await this.query())']) {
        expect.soft(await run(`return ${path}[0].read(2)`)).toMatchObject({ok:false,
          checks:expect.arrayContaining([expect.objectContaining({code:'SCHEMA_VALIDATION_FAILED'})])})
      }
      expect.soft(await run(`
        const map = this.byId()
        delete map.a
        return [Object.keys(this.index), Object.keys(map), this.index.a.read('second-')]
      `)).toMatchObject({ok:true, data:[['b','a'],['b'],'second-a']})
      for (const path of ['this.index','this.byId()']) {
        expect.soft(await run(`return ${path}.b.read(2)`)).toMatchObject({ok:false,
          checks:expect.arrayContaining([expect.objectContaining({code:'SCHEMA_VALIDATION_FAILED'})])})
      }
      expect(reads).toEqual(['b','a'])
      expect(Object.keys(index)).toEqual(['b','a'])
      expect(rows.map(row => row.id)).toEqual(['b','a'])
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive:true, force:true})
    }
  })

  it('delivers optional, destructured and rest inputs by their declared calling convention', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-arguments-${process.pid}-${Date.now()}`)
    const sourcePath = resolve(tempRoot, 'class-model-emit/src/arguments.d.ts')
    try {
      mkdirSync(dirname(sourcePath), {recursive: true})
      writeFileSync(sourcePath, `
        export class Draft {
          read(file: string, page?: string): string
          change(row: {id: number}, notify?: boolean): number
          refresh({defer}?: {defer?: boolean}): boolean
          rename({id, text}: {id: number; text: string}): string
          collect(group: string, ...ids: number[]): string
          write(options: {enabled?: boolean}): boolean
          done(): void
        }
      `)
      const bundle = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles: [sourcePath], outputDir: resolve(tempRoot, 'bundle')})
      let called = 0
      const instance = {
        read(file: string, page = 'active') { called++; return `${page}/${file}` },
        change(row: {id: number}, notify = false) { called++; return notify ? -row.id : row.id },
        refresh({defer = true} = {}) { called++; return defer },
        rename({id, text}: {id: number; text: string}) { called++; return `${id}-${text}` },
        collect(group: string, ...ids: number[]) { called++; return `${group}${ids.join(',')}` },
        write(options: {enabled?: boolean}) { called++; return options.enabled ?? true },
        done() { called++ },
      }
      const command = {instance, rootClassName: 'Draft', manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))}
      const cases = [
        ['read("rule")','active/rule'], ['read({file:"r",page:"orders"})','orders/r'],
        ['read("r",undefined)','active/r'], ['change({id:4})',4], ['change({row:{id:3},notify:true})',-3],
        ['refresh({defer:false})',false], ['refresh()',true], ['rename({id:1,text:"new"})','1-new'],
        ['collect("a")','a'], ['collect("b",0,2)','b0,2'], ['collect({group:"c",ids:[3,4]})','c3,4'],
        ['write({})',true], ['write({enabled:false})',false],
      ] as const
      for (const [call, data] of cases) {
        expect.soft(await executeDtsNativeScript({...command, script:`return this.${call}`}),call).toMatchObject({ok:true, data})
      }
      const count = called
      for (const call of ['read("a","b",false)', 'write()', 'done(0)', 'refresh(false)', 'rename(1,"old")',
        'collect("d","bad")', 'collect({group:"d",ids:0})', 'change({row:{id:3},extra:true})']) {
        expect.soft(await executeDtsNativeScript({...command, script:`this.${call}; return true`}),call)
          .toMatchObject({ok:false, checks: expect.arrayContaining([expect.objectContaining({code:'SCHEMA_VALIDATION_FAILED'})])})
      }
      expect(called).toBe(count)
      expect(count).toBe(cases.length)
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive:true, force:true})
    }
  })

  it('uses the declared callback signature without converting JSON named run into a mutator', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-callback-${process.pid}-${Date.now()}`)
    const sourcePath = resolve(tempRoot, 'class-model-emit/src/edit.d.ts')
    try {
      mkdirSync(dirname(sourcePath), {recursive: true})
      writeFileSync(sourcePath, `
        export class Tree { append(id: string): void }
        export class Editor {
          edit(run: (tree: Tree) => void | Promise<void>): Promise<void>
          select(run: { id: string }): string
          label(run: string, suffix: string): string
          value(run: unknown): unknown
          finish(): void
        }
      `)
      const bundle = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles: [sourcePath], outputDir: resolve(tempRoot, 'bundle')})
      const appended: string[] = []
      let edits = 0
      const instance = {
        async edit(run: (tree: {append: (id: string) => void}) => void | Promise<void>) {
          edits++
          await run({append: id => appended.push(id)})
        },
        select: (run: {id: string}) => run.id,
        label: (run: string, suffix: string) => run + suffix,
        value: (run: unknown) => run,
        finish: () => edits++,
      }
      const command = {instance, rootClassName: 'Editor', manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))}
      const loader = new DtsClassModelBundleLoader(command)
      const metadata = await loader.buildRuntimeApiMetadata(command.rootClassName)
      const action = metadata.rootApi.actions.find(item => item.name === 'edit')
      const model = loader.buildLoadedSurface().models['Editor']
      if (model?.declarationKind !== 'class') throw Error('missing Editor')
      expect(action?.paramsSchema).toEqual(model.classDecl.members.methods.find(method => method.name === 'edit')?.paramsSchema)
      expect(await executeDtsNativeScript({...command, script: `
        await this.edit(tree => tree.append('a'))
        await this.edit({run: async tree => {await Promise.resolve(); tree.append('b')}})
        return [this.select({id: 'c'}), this.label('d', 'e'), this.value(0)]
      `})).toMatchObject({ok: true, data: ['c', 'de', 0]})
      expect(appended).toEqual(['a', 'b'])
      for (const call of ['edit()', 'edit({run: {}})', 'edit({run: false})', 'edit({run: () => {}, extra: 1})',
        'edit(() => {}, 1)', 'select(() => {})', 'select({run: () => {}})', 'value(() => {})', 'finish(() => {})']) {
        expect(await executeDtsNativeScript({...command, script: `await this.${call}; return true`}), call)
          .toMatchObject({ok: false, checks: expect.arrayContaining([expect.objectContaining({code: 'SCHEMA_VALIDATION_FAILED'})])})
      }
      expect(edits).toBe(2)
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive: true, force: true})
    }
  })

  it('returns declared data as data while keeping callable child objects controlled', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-data-results-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = resolve(tempRoot, 'class-model-emit/packages/spark-ai/src/tests/data-results.d.ts')
    try {
      mkdirSync(dirname(sourcePath), {recursive: true})
      writeFileSync(sourcePath, `
        export type Definition = Readonly<{kind: 'field'; value: string; parents: Parent[]}> | Readonly<{kind: 'query'; filter: string}>
        export interface Parent {parameter: string; next?: Parent}
        export class Child { read(input: {prefix: string}): Definition }
        export interface Holder { child: Child; definition: Definition }
        export class Owner {
          state: Definition;
          read(): Definition;
          load(): Promise<Definition>;
          list(): ReadonlyArray<Definition>;
          open(): Holder;
        }
      `)
      const bundle = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles: [sourcePath], outputDir: resolve(tempRoot, 'bundle')})
      const definition = {kind: 'field', value: '01|0', parents: [{parameter: 'country', next: {parameter: 'region'}}]}
      const childCalls: unknown[] = []
      const child = {read: (input: unknown) => {childCalls.push(input); return definition}}
      const command = {instance: {state: definition, read: () => definition, load: async () => definition,
        list: () => [definition], open: () => ({child, definition})}, rootClassName: 'Owner',
        manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))}
      for (const script of ['return await this.read()', 'return await this.load()', 'return this.state',
        'const holder = await this.open(); return holder.definition',
        'const holder = await this.open(); return await holder.child.read({prefix:"ok"})']) {
        expect(await executeDtsNativeScript({...command, script}), script).toMatchObject({ok: true, data: definition})
      }
      expect(await executeDtsNativeScript({...command, script: 'return await this.list()'}))
        .toMatchObject({ok: true, data: [definition]})
      expect(await executeDtsNativeScript({...command, script: 'return {definition: await this.read(), list: await this.list()}'}))
        .toMatchObject({ok: true, data: {definition, list: [definition]}})
      expect(await executeDtsNativeScript({...command,
        script: 'const holder = await this.open(); return await holder.child.read({prefix: 1})'}))
        .toMatchObject({ok: false, checks: expect.arrayContaining([expect.objectContaining({code: 'SCHEMA_VALIDATION_FAILED'})])})
      expect(childCalls).toEqual([{prefix: 'ok'}])
      for (const expression of ['await this.read()', 'await this.load()', '(await this.list())[0]',
        '(await this.open()).definition']) {
        expect(await executeDtsNativeScript({...command, script: `
          const copy = ${expression}; copy.value = 'local'; copy.parents[0].parameter = 'local-parent'; return copy
        `}), expression).toMatchObject({ok: true, data: {value: 'local', parents: [{parameter: 'local-parent'}]}})
        expect(definition.value).toBe('01|0')
        expect(definition.parents[0]?.parameter).toBe('country')
      }
      expect(await executeDtsNativeScript({...command, script: `
        this.state.value = 'local-state'; return this.state
      `})).toMatchObject({ok: true, data: {value: 'local-state'}})
      expect(definition.value).toBe('01|0')
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive: true, force: true})
    }
  })

  it.each(['disk', 'memory'])('validates intersected selectors and partial readonly unions through generated scripts (%s)', async mode => {
    const tempRoot = resolve(tmpdir(), `spark-dts-alias-runtime-${String(process.pid)}-${String(Date.now())}`)
    const sourceDir = resolve(tempRoot, 'class-model-emit/packages/spark-ai/src/tests')
    try {
      if (mode === 'disk') mkdirSync(sourceDir, {recursive: true})
      const sources = {
        'selector.d.ts': `export type Selector = Readonly<
          {id: string; parent?: never; child?: never} | {parent: string; child: string; id?: string}>`,
        'policy.d.ts': `export type Policy = Readonly<{mode: 'retain'} | {mode: 'clear'; clearValue: string}>`,
        'config.d.ts': `import type {Policy} from './policy'
          export type FieldConfig = Readonly<{kind: 'field'; valueFormat: 'native' | 'selection-string';
            value: string; policy: Policy; next?: FieldConfig;
            extra?: {steps: ReadonlyArray<string>; pair: readonly [string, number?]; metadata: Record<string, Policy>; element?: HTMLElement}}>
          export type QueryConfig = Readonly<{kind: 'query'; filter: string}>
          export type Config = FieldConfig | QueryConfig`,
        'owner.d.ts': `import type {Selector} from './selector'
          import type {Config} from './config'
          export type Update = Selector & {updates: Partial<Config>}
          export class ConfigOwner { update(params: Update): string; create(params: Config): string }`,
      }
      const rootFiles = Object.entries(sources).map(([name, source]) => {
        const path = resolve(sourceDir, name)
        if (mode === 'disk') writeFileSync(path, source)
        return path
      })
      const compilerHost = ts.createCompilerHost({target: ts.ScriptTarget.ES2022}, true)
      const sourceByPath = new Map(Object.entries(sources).map(([name, source]) => [resolve(sourceDir, name), source]))
      const originalReadFile = compilerHost.readFile.bind(compilerHost)
      const originalFileExists = compilerHost.fileExists.bind(compilerHost)
      const originalGetSourceFile = compilerHost.getSourceFile.bind(compilerHost)
      compilerHost.readFile = path => sourceByPath.get(resolve(path)) ?? originalReadFile(path)
      compilerHost.fileExists = path => sourceByPath.has(resolve(path)) || originalFileExists(path)
      compilerHost.getSourceFile = (path, version, onError) => {
        const source = sourceByPath.get(resolve(path))
        return source === undefined ? originalGetSourceFile(path, version, onError) : ts.createSourceFile(path, source, version, true)
      }
      const bundle = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles, outputDir: resolve(tempRoot, 'bundle'),
        ...(mode === 'memory' ? {compilerHost} : {})})
      const calls: unknown[] = []
      const save = (params: unknown) => { calls.push(params); return 'saved' }
      const command = {instance: {update: save, create: save}, rootClassName: 'ConfigOwner',
        manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))}
      const config = {kind: 'field', valueFormat: 'selection-string', value: '01|0', policy: {mode: 'retain'},
        extra: {steps: ['first'], pair: ['key', 0], metadata: {first: {mode: 'clear', clearValue: ''}}}}
      const validUpdates = [{id: 'city', updates: {policy: {mode: 'clear', clearValue: ''}}},
        {parent: 'country', child: 'city', updates: {value: '01|0'}}, {id: 'city', updates: {}}]
      for (const input of validUpdates) {
        const result = await executeDtsNativeScript({...command, script: `return await this.update(${JSON.stringify(input)})`})
        expect(result).toMatchObject({ok: true, data: 'saved'})
      }
      expect(await executeDtsNativeScript({...command, script: `return await this.create(${JSON.stringify(config)})`}))
        .toMatchObject({ok: true, data: 'saved'})
      for (const input of [{updates: {}}, {id: 'city', parent: 'country', updates: {}},
        {id: 'city', updates: {policy: {mode: 'unknown'}}}, {id: 'city', updates: {policy: {mode: 'clear'}}},
        {id: 'city', updates: {value: 0}}, {id: 'city', updates: {unknown: 'x'}}]) {
        expect(await executeDtsNativeScript({...command, script: `return await this.update(${JSON.stringify(input)})`}))
          .toMatchObject({ok: false, checks: expect.arrayContaining([expect.objectContaining({code: 'SCHEMA_VALIDATION_FAILED'})])})
      }
      for (const input of [{kind: 'field'}, {...config, next: {kind: 'field'}}, {...config, valueFormat: 'guess'},
        {...config, extra: {...config.extra, pair: [0, 'key']}}, {...config, extra: {...config.extra, steps: [0]}}]) {
        expect(await executeDtsNativeScript({...command, script: `return await this.create(${JSON.stringify(input)})`}))
          .toMatchObject({ok: false, checks: expect.arrayContaining([expect.objectContaining({code: 'SCHEMA_VALIDATION_FAILED'})])})
      }
      expect(calls).toEqual([...validUpdates, config])
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive: true, force: true})
    }
  })

  it('preserves local definition scopes and literal data while collecting schema references', () => {
    const binder = new ClassModelRuntimeSchema({schemaVersion: 1, source: 'class-model-emit', configPath: '', models: {}, fileIndex: {}})
    const schema = binder.bind({type: 'object', properties: {child: {$ref: '#/$defs/Child'}}, $defs: {
      Shared: {type: 'string'},
      Parent: {type: 'object', properties: {value: {$ref: '#/$defs/Shared'}}},
      Child: {type: 'object', $defs: {Shared: {type: 'number'}}, properties: {
        own: {$ref: '#/$defs/Shared'}, inherited: {$ref: '#/$defs/Parent'},
      }},
    }, default: {$ref: 'literal data'}})
    expect(JsonSchemaValidator.validateDeserializedParams({child: {own: 1, inherited: {value: 'a'}}}, schema).ok).toBe(true)
    expect(JsonSchemaValidator.validateDeserializedParams({child: {own: '1', inherited: {value: 'a'}}}, schema).ok).toBe(false)
    expect(schema.default).toEqual({$ref: 'literal data'})
    expect(() => binder.bind({type: 'object', properties: {missing: {$ref: 'unknown.json#/$defs/Missing'}}})).toThrow('Missing ClassModel schema definition')
  })

  it('executes and validates an object argument across shards, including recursive values', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-object-runtime-${String(process.pid)}-${String(Date.now())}`)
    const sourceDir = resolve(tempRoot, 'class-model-emit/packages/spark-ai/src/tests')
    const inputPath = resolve(sourceDir, 'selection-input.d.ts')
    const rootPath = resolve(sourceDir, 'selection-owner.d.ts')
    try {
      mkdirSync(sourceDir, {recursive: true})
      writeFileSync(inputPath, [
        'export interface SelectionInput {',
        "  valueFormat: 'native' | 'selection-string'",
        '  value: string',
        '  next?: SelectionInput',
        '}',
      ].join('\n'))
      writeFileSync(rootPath, [
        "import type {SelectionInput} from './selection-input'",
        'export class SelectionOwner { save(params: SelectionInput): string }',
      ].join('\n'))
      const bundle = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles: [rootPath, inputPath],
        outputDir: resolve(tempRoot, 'generated/dts-class-model')})
      const calls: unknown[] = []
      const instance = {save: (params: unknown) => {calls.push(params); return 'saved'}}
      const command = {instance, rootClassName: 'SelectionOwner', manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))}
      const input = {valueFormat: 'selection-string', value: '01|0', next: {valueFormat: 'native', value: 'A,B'}}
      const valid = await executeDtsNativeScript({...command, script: `return await this.save(${JSON.stringify(input)})`})
      expect(valid.checks ?? []).toEqual([])
      expect(valid).toMatchObject({ok: true, data: 'saved'})
      expect(calls).toEqual([input])
      for (const invalid of [
        {valueFormat: 'guess', value: '01|0'},
        {valueFormat: 'selection-string'},
        {...input, next: {valueFormat: 'native', value: 9}},
      ]) {
        const rejected = await executeDtsNativeScript({...command, script: `return await this.save(${JSON.stringify(invalid)})`})
        expect(rejected).toMatchObject({ok: false, checks: expect.arrayContaining([
          expect.objectContaining({code: 'SCHEMA_VALIDATION_FAILED'}),
        ])})
      }
      expect(calls).toHaveLength(1)
    } finally {
      if (dirname(tempRoot) !== resolve(tmpdir())) throw new Error('unsafe test cleanup path')
      rmSync(tempRoot, {recursive: true, force: true})
    }
  })

  it('maps guide bundle shard paramsSchema into script runtime API metadata', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-surface-runtime-api-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-ai/src/tests/script-contract.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** Script contract root. */',
        'export class ScriptContractRoot {',
        '  /** Opens a child by id. */',
        '  openChild(childId: string): ScriptContractChild',
        '}',
        '/** Script contract child. */',
        'export class ScriptContractChild {',
        '  /** Reads the child label. */',
        '  readLabel(prefix: string): string',
        '}',
      ].join('\n'), 'utf8')

      const bundle = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const manifestEntry = bundle.manifest.classIndex['ScriptContractRoot']
      expect(manifestEntry).toBeDefined()
      const shard = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, manifestEntry!.file), 'utf8')) as unknown,
      )
      const scriptContractRoot = shard.models['ScriptContractRoot']
      if (scriptContractRoot?.declarationKind !== 'class') throw new Error('expected class model')
      const openChild = scriptContractRoot.classDecl.members.methods.find(method => method.name === 'openChild')
      expect(openChild?.paramsSchema).toMatchObject({
        type: 'object',
        properties: {
          childId: { type: 'string' },
        },
      })

      const loader = new DtsClassModelBundleLoader({
        manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
      })
      const fromLoader = await loader.buildRuntimeApiMetadata('ScriptContractRoot')
      const fromSurface = createRuntimeApiMetadataFromSurface(loader.buildLoadedSurface(), 'ScriptContractRoot')

      const openChildAction = fromLoader.rootApi.actions.find(action => action.name === 'openChild')
      const surfaceOpenChildAction = fromSurface.rootApi.actions.find(action => action.name === 'openChild')
      expect(openChildAction?.paramsSchema).toEqual(openChild?.paramsSchema)
      expect(surfaceOpenChildAction?.paramsSchema).toEqual(openChild?.paramsSchema)
      expect(fromLoader.apiRegistry?.['ScriptContractChild']).toBeDefined()
      expect(loader.buildLoadedSurface().models['ScriptContractChild']).toBeDefined()
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('documents both overloads without dispatching a name-only script action', async () => {
    const tempRoot = resolve(tmpdir(), `spark-overloads-${process.pid}-${Date.now()}`)
    const sourcePath = resolve(tempRoot, 'class-model-emit/src/dispatch.d.ts')
    try {
      mkdirSync(dirname(sourcePath), {recursive: true})
      writeFileSync(sourcePath, 'export class Dispatch { assign(code: string): number; assign(id: number): string; read(): number }')
      const bundle = buildDtsClassModelBundle({repoRoot: tempRoot, rootFiles: [sourcePath], outputDir: resolve(tempRoot, 'bundle')})
      const options = {manifestUrl: pathToFileURL(bundle.manifestPath).href,
        fetchJson: async (url: string): Promise<unknown> => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))}
      const loader = new DtsClassModelBundleLoader(options)
      const rootClassName = 'Dispatch'
      const {rootApi} = await loader.buildRuntimeApiMetadata(rootClassName)
      expect(rootApi.actions.map(action => action.name)).toEqual(['read'])
      const service = new ClassModelKnowledgeService({surface: loader.buildLoadedSurface(), rootClassName})
      const guide = service.methodGuide({kind: rootClassName, methodName: 'assign'})
      expect(guide).toMatch(/assign.*code[\s\S]*assign.*id/u)
      let calls = 0
      const instance = {assign: () => ++calls, read: () => 7}
      const command = {...options, rootClassName, instance}
      expect(await executeDtsNativeScript({...command, script: 'return await this.assign("a")'})).toMatchObject({ok:false})
      expect(calls).toBe(0)
      expect(await executeDtsNativeScript({...command, script: 'return await this.read()'})).toMatchObject({ok:true, data:7})
    } finally {
      rmSync(tempRoot, {recursive:true, force:true})
    }
  })
})
