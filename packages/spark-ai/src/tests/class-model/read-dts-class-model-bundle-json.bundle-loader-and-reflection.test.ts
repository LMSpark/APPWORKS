import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { DTS_CLASS_MODEL_BUNDLE_VERSION, DTS_FILE_PROJECTION_VERSION } from '../../class-model/class-model/bundle/dts-bundle-types'
import { buildDtsClassModelBundle } from '../../class-model/class-model/bundle/build-dts-class-model-bundle'
import { DtsClassModelBundleLoader } from '../../class-model/class-model/bundle/dts-class-model-bundle-loader'
import { projectDtsFileProjection } from '../../class-model/class-model/declaration/project-from-declarations'
import { createDtsBundleClassModelKnowledgeProvider, createClassModelKnowledgeWorkerApi } from '../../class-model/knowledge'
import { readDtsClassModelBundleManifest, readDtsFileProjectionDocument } from '../../class-model/class-model/bundle/read-dts-class-model-bundle-json'
import { removedReturnTypeField, removedReturnTypeRefsField, removedReturnTextField, bundleSourcePath, expectClassModel, expectTypeAliasModel } from './read-dts-class-model-bundle-json.fixtures'

describe('readDtsClassModelBundleJson', () => {
  it('resolves cross-file dts refs through the bundle loader', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-cross-ref-${String(process.pid)}-${String(Date.now())}`)
    const registrationSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/registration-types.d.ts'
    const registrySourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/business-registry.d.ts'
    const registrationPath = resolve(tempRoot, registrationSourcePath)
    const registryPath = resolve(tempRoot, registrySourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(registrationPath), { recursive: true })
      writeFileSync(registrationPath, [
        '/** Business registration passed into the host registry. */',
        'export type AiAgentRegistration<TInput = unknown> = {',
        '  /** Stable business module id. */',
        '  moduleId: string',
        '  /** Business input contract carried by the registration. */',
        '  input?: TInput',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(registryPath, [
        "import type { AiAgentRegistration } from './registration-types'",
        '/** Host registry for AI business registrations. */',
        'export class AiAgentRegistry<TInput = unknown> {',
        '  /** Stores a registration for later session resolution. */',
        '  register(registration: AiAgentRegistration<TInput>): void',
        '  /** Resolves a registration by module id. */',
        '  get(moduleId: string): AiAgentRegistration<TInput>',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [registrationPath, registryPath],
        outputDir,
      })
      const registryEntry = result.manifest.files[bundleSourcePath(registrySourcePath)]
      if (registryEntry === undefined) throw new Error(`Missing registry shard entry: ${registrySourcePath}`)
      const registryProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, registryEntry.file), 'utf8')) as unknown,
      )
      const registryModel = expectClassModel(registryProjection.models['AiAgentRegistry'], 'AiAgentRegistry')
      const registerMethod = registryModel.classDecl.members.methods.find(method => method.name === 'register')

      expect(registerMethod?.signatureText).toBe('register(registration: AiAgentRegistration<TInput>): void')
      expect(registerMethod?.parameterStyle).toBe('positional')
      expect(registerMethod?.parameters).toEqual([{
        name: 'registration',
        type: {
          type: 'reference',
          name: 'AiAgentRegistration',
          sourcePath: bundleSourcePath(registrationSourcePath),
          typeArguments: [{
            type: 'reference',
            name: 'TInput',
            refersToTypeParameter: true,
          }],
        },
      }])
      expect(registerMethod).not.toHaveProperty(removedReturnTextField)
      expect(registerMethod?.type).toEqual({ type: 'intrinsic', name: 'void' })
      expect(registerMethod).not.toHaveProperty(removedReturnTypeField)
      expect(registerMethod).not.toHaveProperty(removedReturnTypeRefsField)
      expect(registerMethod?.paramsSchema).toMatchObject({
        type: 'object',
        properties: {
          registration: {
            $ref: 'registration-types.ts.json#/$defs/AiAgentRegistration',
          },
        },
      })
      expect(registerMethod?.returnSchema).toBe(true)

      const fetchedFiles: string[] = []
      const loader = new DtsClassModelBundleLoader({
        manifestUrl: pathToFileURL(result.manifestPath).href,
        fetchJson: async (url) => {
          const filePath = fileURLToPath(url)
          fetchedFiles.push(relative(outputDir, filePath).replace(/\\/gu, '/'))
          return JSON.parse(readFileSync(filePath, 'utf8')) as unknown
        },
      })
      const reachable = await loader.ensureReachableClosure('AiAgentRegistry')
      const surface = loader.buildLoadedSurface()

      expect(reachable).toContain('AiAgentRegistry')
      expect(reachable).toContain('AiAgentRegistration')
      expect(Object.keys(surface.models)).toEqual(expect.arrayContaining([
        'AiAgentRegistry',
        'AiAgentRegistration',
      ]))
      expect(fetchedFiles).toEqual([
        relative(outputDir, result.manifestPath).replace(/\\/gu, '/'),
        registryEntry.file,
        result.manifest.files[bundleSourcePath(registrationSourcePath)]?.file,
      ])
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('projects constructor into guide shard and knowledge surface', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-constructor-${String(process.pid)}-${String(Date.now())}`)
    const optionsSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/widget-options.d.ts'
    const widgetSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/widget.d.ts'
    const optionsPath = resolve(tempRoot, optionsSourcePath)
    const widgetPath = resolve(tempRoot, widgetSourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(optionsPath), { recursive: true })
      writeFileSync(optionsPath, [
        '/** Options used to create a widget. */',
        'export type WidgetOptions = {',
        '  /** Stable widget id. */',
        '  id: string',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(widgetPath, [
        "import type { WidgetOptions } from './widget-options'",
        '/** Runtime widget created from typed options. */',
        'export class Widget {',
        '  /** Creates a widget from typed options. */',
        '  constructor(options: WidgetOptions, label?: string)',
        '  /** Stable widget id. */',
        '  readonly id: string',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [optionsPath, widgetPath],
        outputDir,
      })
      const widgetEntry = result.manifest.files[bundleSourcePath(widgetSourcePath)]
      if (widgetEntry === undefined) throw new Error(`Missing widget shard entry: ${widgetSourcePath}`)
      const widgetProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, widgetEntry.file), 'utf8')) as unknown,
      )
      const widgetModel = expectClassModel(widgetProjection.models['Widget'], 'Widget')
      expect(widgetModel.classDecl.constructorMeta.signatureText).toContain('constructor(options: WidgetOptions, label?: string)')
      expect(widgetModel.classDecl.constructorMeta.parameters?.map(parameter => parameter.name)).toEqual(['options', 'label'])

      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: pathToFileURL(result.manifestPath).href,
        rootClassName: 'Widget',
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
      })
      await provider.init()
      const query = await provider.query({ includeMembers: true })
      const payload = query as {
        models?: Array<{
          kind?: string
          constructorSignature?: { jsdoc?: string; signature?: string }
        }>
      }
      const queryWidget = payload.models?.find(item => item.kind === 'Widget')
      expect(queryWidget?.constructorSignature?.signature).toContain('constructor(options: WidgetOptions, label?: string)')
      expect(queryWidget?.constructorSignature?.jsdoc).toContain('Creates a widget')
      expect(payload.models?.map(model => model.kind)).toContain('WidgetOptions')
      await expect(provider.modelGuide({ kind: 'Widget' })).resolves.toContain(
        'constructor(options: WidgetOptions, label?: string)',
      )
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('preserves private constructor metadata from DTS classes', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-private-constructor-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/private-host.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** Host with factory-only construction. */',
        'export class PrivateHost {',
        '  private constructor()',
        '  /** Static factory. */',
        '  static create(): PrivateHost',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const entry = result.manifest.files[bundleSourcePath(sourcePath)]
      if (entry === undefined) throw new Error(`Missing private host shard entry: ${sourcePath}`)
      const projection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, entry.file), 'utf8')) as unknown,
      )

      const privateHost = expectClassModel(projection.models['PrivateHost'], 'PrivateHost')
      expect(privateHost.classDecl.constructorMeta.signatureText).toBe('private constructor()')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('resolves named import aliases to the original dts symbol', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-import-alias-${String(process.pid)}-${String(Date.now())}`)
    const registrationSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/registration-types.d.ts'
    const registrySourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/business-registry.d.ts'
    const registrationPath = resolve(tempRoot, registrationSourcePath)
    const registryPath = resolve(tempRoot, registrySourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(registrationPath), { recursive: true })
      writeFileSync(registrationPath, [
        '/** Business registration passed into the host registry. */',
        'export type AiAgentRegistration = {',
        '  moduleId: string',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(registryPath, [
        "import type { AiAgentRegistration as RegistrationSpec } from './registration-types'",
        '/** Host registry for AI business registrations. */',
        'export class AiAgentRegistry {',
        '  /** Stores a registration for later session resolution. */',
        '  register(registration: RegistrationSpec): void',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [registrationPath, registryPath],
        outputDir,
      })
      const registryEntry = result.manifest.files[bundleSourcePath(registrySourcePath)]
      if (registryEntry === undefined) throw new Error(`Missing registry shard entry: ${registrySourcePath}`)
      const registryProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, registryEntry.file), 'utf8')) as unknown,
      )
      const registryModel = expectClassModel(registryProjection.models['AiAgentRegistry'], 'AiAgentRegistry')
      const registerMethod = registryModel.classDecl.members.methods.find(method => method.name === 'register')

      expect(registerMethod?.parameters?.[0]?.type).toEqual({
        type: 'reference',
        name: 'AiAgentRegistration',
        sourcePath: bundleSourcePath(registrationSourcePath),
      })
      expect(registerMethod?.paramsSchema).toMatchObject({
        type: 'object',
        properties: {
          registration: {
            $ref: 'registration-types.ts.json#/$defs/AiAgentRegistration',
          },
        },
      })
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('projects readonly host ensure commands with create return links', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-host-ensure-${String(process.pid)}-${String(Date.now())}`)
    const registrationSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/registration-types.d.ts'
    const hostSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/ai-host.d.ts'
    const registrationPath = resolve(tempRoot, registrationSourcePath)
    const hostPath = resolve(tempRoot, hostSourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(registrationPath), { recursive: true })
      writeFileSync(registrationPath, [
        '/** Business registration created by a host factory. */',
        'export type AiAgentRegistration = {',
        '  /** Unique business module id. */',
        '  moduleId: string',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(hostPath, [
        "import type { AiAgentRegistration } from './registration-types'",
        '/** ensure 命令：延迟创建 registration 的工厂指令。 */',
        'export type AiAgentHostEnsureCommand = Readonly<{',
        '  /** Expected module id. */',
        '  moduleId: string',
        '  /** Factory that creates the business registration. */',
        '  create: () => AiAgentRegistration',
        '}>',
        '/** Host that accepts business factories. */',
        'export class AiAgentHost {',
        '  /** Ensures a business registration exists. */',
        '  ensure(alias: string, command: AiAgentHostEnsureCommand): AiAgentHost',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [registrationPath, hostPath],
        outputDir,
      })
      const hostEntry = result.manifest.files[bundleSourcePath(hostSourcePath)]
      if (hostEntry === undefined) throw new Error(`Missing host shard entry: ${hostSourcePath}`)
      const hostProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, hostEntry.file), 'utf8')) as unknown,
      )
      const commandModel = hostProjection.models['AiAgentHostEnsureCommand']
      if (commandModel === undefined) throw new Error('Missing AiAgentHostEnsureCommand model.')
      const commandType = expectTypeAliasModel(commandModel, 'AiAgentHostEnsureCommand')
      expect(commandType.typeAlias.members.attributes.map(attribute => attribute.name)).toEqual(['moduleId'])
      expect(commandType.typeAlias.members.methods.map(method => method.name)).toEqual(['create'])
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('creates a DTS bundle knowledge provider from manifest/root/fetchJson', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-knowledge-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/business-registry.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** Host registry for AI business registrations. */',
        'export class AiAgentRegistry {',
        '  /** Stable registry status. */',
        '  status: string',
        '  /** Stores a registration for later session resolution. */',
        '  register(moduleId: string): boolean',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: pathToFileURL(result.manifestPath).href,
        rootClassName: 'AiAgentRegistry',
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
      })
      await provider.init()

      const query = await provider.query({ keyword: 'registry', includeMembers: true })
      const payload = query as {
        rootKind?: string
        models?: Array<{
          kind?: string
          jsdoc?: string
          attributes?: Array<{ name?: string; jsdoc?: string }>
          methods?: Array<{ name?: string; jsdoc?: string }>
        }>
      }
      const model = payload.models?.find(item => item.kind === 'AiAgentRegistry')

      expect(payload.rootKind).toBe('AiAgentRegistry')
      expect(model?.jsdoc).toContain('Host registry for AI business registrations.')
      expect(model?.attributes?.map(attribute => attribute.name)).toContain('status')
      expect(model?.attributes?.find(attribute => attribute.name === 'status')?.jsdoc).toContain('Stable registry status.')
      expect(model?.methods?.map(method => method.name)).toContain('register')
      expect(model?.methods?.find(method => method.name === 'register')?.jsdoc).toContain('Stores a registration')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it.each(['manifest', 'shard', 'late', 'wrong-source', 'retry', 'manifest-retry', 'version-directory', 'browser-cache', 'mixed-content', 'missing-digest'])('isolates refreshed component consumers across %s', async mode => {
    const tempRoot = resolve(tmpdir(), `spark-component-refresh-${String(process.pid)}-${mode}`)
    const path = resolve(tempRoot, 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts')
    const build = (version: string) => {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, `/** ${version} */ export type RTextProps = { ${version}: string }`, 'utf8')
      const result = buildDtsClassModelBundle({ repoRoot: tempRoot, rootFiles: [path], outputDir: resolve(tempRoot, version) })
      const entry = result.manifest.classIndex['RTextProps']
      if (!entry) throw Error('missing field')
      const shard: unknown = JSON.parse(readFileSync(resolve(tempRoot, version, entry.file), 'utf8'))
      const projection = readDtsFileProjectionDocument(shard)
      if (!shard || typeof shard !== 'object') throw Error('invalid shard')
      const wrong = { ...shard, module: { ...projection.module, sourcePath: 'another.ts' } }
      return { manifest: result.manifest, shard, wrong }
    }
    try {
      const old = build('previous')
      const current = build('current')
      if (mode === 'mixed-content' || mode === 'missing-digest') {
        const kind = 'RTextProps'
        const entry = current.manifest.classIndex[kind]
        if (!entry) throw Error('missing field')
        const source = current.manifest.files[entry.sourcePath]
        const missing = {...current.manifest, files: {[entry.sourcePath]: {...source, sha256: undefined}}}
        let restored = false
        const manifestUrl = 'https://example.test/catalog/manifest.json'
        const fetchJson = async (url: string) => {
          if (url === manifestUrl) return mode === 'missing-digest' && !restored ? missing : current.manifest
          return restored ? current.shard : old.shard
        }
        const loader = new DtsClassModelBundleLoader({manifestUrl, fetchJson})
        await expect(loader.ensureClassName(kind)).rejects.toThrow(/sha256/i)
        expect(loader.buildLoadedSurface().models).toEqual({})
        const worker = createClassModelKnowledgeWorkerApi({fetchJson})
        const initialized = worker.init({dtsClassModelManifestUrl: manifestUrl, rootClassName: kind})
        if (mode === 'missing-digest') await expect(initialized).rejects.toThrow(/sha256/i)
        else {
          await initialized
          await expect(worker.query({kind, includeMembers: true})).rejects.toThrow(/sha256/i)
          await expect(worker.modelGuide({kind})).rejects.toThrow(/sha256/i)
        }
        restored = true
        expect((await loader.ensureClassName(kind)).jsdoc).toContain('current')
        if (mode === 'missing-digest') await worker.init({dtsClassModelManifestUrl: manifestUrl, rootClassName: kind})
        expect(await worker.modelGuide({kind})).toContain('current')
        return
      }
      if (mode === 'version-directory') {
        const manifestUrl = 'https://example.test/catalog/current/manifest.json?check=1'
        const entry = current.manifest.classIndex['RTextProps']
        if (!entry) throw Error('missing field')
        const file = `../previous/${entry.file}`
        const mixed = {...current.manifest,
          classIndex:{RTextProps:{...entry, file}},
          files:{[entry.sourcePath]:{...current.manifest.files[entry.sourcePath], file}}}
        const requests: string[] = []
        let published: unknown = mixed
        const options = {manifestUrl, fetchJson: async (url: string) => {
          requests.push(url)
          if (url === manifestUrl) return published
          return url.includes('/previous/') ? old.shard : current.shard
        }}
        const loader = new DtsClassModelBundleLoader(options)
        await expect(loader.ensureClassName('RTextProps')).rejects.toThrow(/directory/i)
        expect(requests).toEqual([manifestUrl])
        published = current.manifest
        options.manifestUrl = 'https://example.test/catalog/previous/manifest.json'
        expect(loader.buildLoadedSurface().models).toEqual({})
        await loader.reload()
        expect((await loader.ensureClassName('RTextProps')).jsdoc).toContain('current')
        expect(requests).toEqual([manifestUrl, manifestUrl, new URL(entry.file, manifestUrl).href])
        return
      }
      if (mode === 'browser-cache') {
        const manifestUrl = 'https://example.test/catalog/manifest.json'
        const worker = createClassModelKnowledgeWorkerApi()
        const loader = new DtsClassModelBundleLoader({manifestUrl})
        let published = old
        const fetchJson = vi.fn(async (url: string, options?: RequestInit) => {
          const bundle = options?.cache === 'no-cache' ? published : old
          const document = url === manifestUrl ? bundle.manifest : bundle.shard
          return {ok: true, json: async () => document}
        })
        vi.stubGlobal('fetch', fetchJson)
        try {
          const kind = 'RTextProps'
          await worker.init({dtsClassModelManifestUrl: manifestUrl, rootClassName: kind})
          expect(await worker.modelGuide({kind})).toContain('previous')
          expect((await loader.ensureClassName(kind)).jsdoc).toContain('previous')
          published = current
          await worker.refresh()
          await loader.reload()
          expect(await worker.modelGuide({kind})).toContain('current')
          expect((await loader.ensureClassName(kind)).jsdoc).toContain('current')
          expect(fetchJson).toHaveBeenCalledTimes(8)
          expect(fetchJson.mock.calls.every(([, options]) => options?.cache === 'no-cache')).toBe(true)
        } finally {vi.unstubAllGlobals()}
        return
      }
      let release = () => {}
      let started = () => {}
      const pending = new Promise<void>(resolve => { release = resolve })
      const requested = new Promise<void>(resolve => { started = resolve })
      let first = true
      let reads = 0
      const loader = new DtsClassModelBundleLoader({
        manifestUrl: 'https://example.test/catalog/manifest.json',
        fetchJson: async url => {
          const manifest = url.endsWith('/manifest.json')
          if (!manifest) reads++
          if (first && manifest === mode.startsWith('manifest')) {
            first = false
            if (mode === 'wrong-source') return old.wrong
            if (mode.endsWith('retry')) throw Error('offline')
            started()
            await pending
            return manifest ? old.manifest : old.shard
          }
          return manifest ? current.manifest : current.shard
        },
      })
      const load = () => loader.ensureClassName('RTextProps')
      const original = load()
      if (mode === 'manifest' || mode === 'shard' || mode === 'late') {
        await requested
        await loader.reload()
        if (mode === 'late') expect((await load()).jsdoc).toContain('current')
        release()
        await expect(original).rejects.toThrow(/stale/i)
      } else {
        await expect(original).rejects.toThrow(mode.endsWith('retry') ? /offline/ : /sourcePath/)
      }
      if (mode !== 'late') expect(loader.buildLoadedSurface().models).toEqual({})
      const [one, two] = await Promise.all([load(), load()])
      expect(one).toBe(two)
      expect(one.jsdoc).toContain('current')
      expect(reads).toBe(mode.startsWith('manifest') ? 1 : 2)
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('reloads DTS bundle knowledge after host refresh rebuilds the bundle', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-refresh-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-ai/src/refresh/refresh-model.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** Refreshable model v1. */',
        'export class RefreshModel {',
        '  /** Reads old knowledge. */',
        '  readOld(): string',
        '}',
      ].join('\n'), 'utf8')

      const first = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: pathToFileURL(first.manifestPath).href,
        rootClassName: 'RefreshModel',
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
        refreshBundle: async () => {
          writeFileSync(absolutePath, [
            '/** Refreshable model v2. */',
            'export class RefreshModel {',
            '  /** Reads new knowledge. */',
            '  readNew(): string',
            '}',
          ].join('\n'), 'utf8')
          buildDtsClassModelBundle({
            repoRoot: tempRoot,
            rootFiles: [absolutePath],
            outputDir,
          })
        },
      })
      await provider.init()

      const before = await provider.query({ kind: 'RefreshModel', includeMembers: true })
      expect(JSON.stringify(before)).toContain('readOld')

      await provider.refresh('RefreshModel')
      const after = await provider.query({ kind: 'RefreshModel', includeMembers: true })
      expect(JSON.stringify(after)).toContain('readNew')
      expect(JSON.stringify(after)).not.toContain('readOld')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('resolves recursive dts ref closures without looping', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-recursive-ref-${String(process.pid)}-${String(Date.now())}`)
    const nodeSourcePath = 'class-model-emit/packages/spark-data/src/node-tree/tree-node.d.ts'
    const edgeSourcePath = 'class-model-emit/packages/spark-data/src/node-tree/tree-edge.d.ts'
    const nodePath = resolve(tempRoot, nodeSourcePath)
    const edgePath = resolve(tempRoot, edgeSourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(nodePath), { recursive: true })
      writeFileSync(nodePath, [
        "import type { TreeEdge } from './tree-edge'",
        '/** Tree node whose children are expressed through recursive edges. */',
        'export type TreeNode = {',
        '  /** Stable node id. */',
        '  id: string',
        '  /** Edges from this node to child nodes. */',
        '  edges: TreeEdge[]',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(edgePath, [
        "import type { TreeNode } from './tree-node'",
        '/** Directed edge that points back to a tree node. */',
        'export type TreeEdge = {',
        '  /** Edge label shown to users. */',
        '  label: string',
        '  /** Child node reached by this edge. */',
        '  child: TreeNode',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [nodePath, edgePath],
        outputDir,
      })
      const nodeEntry = result.manifest.files[bundleSourcePath(nodeSourcePath)]
      const edgeEntry = result.manifest.files[bundleSourcePath(edgeSourcePath)]
      if (nodeEntry === undefined) throw new Error(`Missing node shard entry: ${nodeSourcePath}`)
      if (edgeEntry === undefined) throw new Error(`Missing edge shard entry: ${edgeSourcePath}`)
      const nodeProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, nodeEntry.file), 'utf8')) as unknown,
      )
      const edgeProjection = readDtsFileProjectionDocument(
        JSON.parse(readFileSync(resolve(outputDir, edgeEntry.file), 'utf8')) as unknown,
      )
      const nodeModel = expectTypeAliasModel(nodeProjection.models['TreeNode'], 'TreeNode')
      const edgeModel = expectTypeAliasModel(edgeProjection.models['TreeEdge'], 'TreeEdge')
      expect(nodeModel.jsonSchema?.['$schema']).toBe('https://json-schema.org/draft/2020-12/schema')
      expect(edgeModel.jsonSchema?.['$schema']).toBe('https://json-schema.org/draft/2020-12/schema')

      const nodeEdgesAttr = nodeModel.typeAlias.members.attributes.find(attribute => attribute.name === 'edges')
      expect(nodeEdgesAttr?.schema).toEqual({
        type: 'array',
        items: {
          $ref: 'tree-edge.ts.json#/$defs/TreeEdge',
        },
      })
      const edgeChildAttr = edgeModel.typeAlias.members.attributes.find(attribute => attribute.name === 'child')
      expect(edgeChildAttr?.schema).toEqual({
        $ref: 'tree-node.ts.json#/$defs/TreeNode',
      })

      const fetchedFiles: string[] = []
      const loader = new DtsClassModelBundleLoader({
        manifestUrl: pathToFileURL(result.manifestPath).href,
        fetchJson: async (url) => {
          const filePath = fileURLToPath(url)
          fetchedFiles.push(relative(outputDir, filePath).replace(/\\/gu, '/'))
          return JSON.parse(readFileSync(filePath, 'utf8')) as unknown
        },
      })
      const reachable = await loader.ensureReachableClosure('TreeNode')

      expect(reachable).toEqual(['TreeNode', 'TreeEdge'])
      expect(fetchedFiles).toEqual([
        relative(outputDir, result.manifestPath).replace(/\\/gu, '/'),
        nodeEntry.file,
        edgeEntry.file,
      ])
      expect(loader.buildLoadedSurface().models).toMatchObject({
        TreeNode: { name: 'TreeNode' },
        TreeEdge: { name: 'TreeEdge' },
      })

      const provider = createDtsBundleClassModelKnowledgeProvider({
        dtsClassModelManifestUrl: pathToFileURL(result.manifestPath).href,
        rootClassName: 'TreeNode',
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
      })
      await provider.init()
      const query = await provider.query({ kind: 'TreeNode', includeMembers: true })
      const payload = query as {
        models?: Array<{
          kind?: string
          attributes?: Array<{ name?: string; typeText?: string }>
        }>
      }
      const queryNode = payload.models?.find(model => model.kind === 'TreeNode')
      expect(queryNode?.attributes?.find(attribute => attribute.name === 'edges')?.typeText).toBe('TreeEdge[]')
      await expect(provider.attributeGuide({ kind: 'TreeNode', attributeName: 'edges' })).resolves.toContain('edges: TreeEdge[]')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('writes semantic gap logs for declarations missing jsdoc', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-log-${String(process.pid)}-${String(Date.now())}`)
    const sourcePath = 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts'
    const absolutePath = resolve(tempRoot, sourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(absolutePath), { recursive: true })
      writeFileSync(absolutePath, [
        '/** @module demo:field',
        ' * 职责：维护 @spark-appworks/spark-component 中 old/field 的模块能力，围绕 Field 提供稳定的公开契约。',
        ' * 边界：只覆盖当前模块职责，不把相邻包、运行时副作用或业务配置混入同一语义入口。',
        ' * AI用途：需要定位 old/field 的声明、导出和使用边界时，从本模块开始。 */',
        'export type RTextProps = {',
        '  /** Bound data field name. */',
        '  field?: string',
        '  missingLabel?: string',
        '}',
        'export class DemoModel {',
        '  /** Display name. */',
        '  name: string',
        '  missingCount: number',
        '  /** Saves the current model. */',
        '  save(): void',
        '  reset(): void',
        '}',
        '/** Query Scope 的语义模型。 */',
        'export type QueryScope = string',
        '/** Editor Options 的调用配置。 */',
        'export type RefreshInput = string',
        '/** Result Props 的属性契约。 */',
        'export type ResultProps = string',
        '/** Page Limits 的语义模型。',
        ' * @property total 可见记录数。 */',
        'export type PageLimits = {total: number}',
        '/** 供调用方核对每页最多可读取的记录数。 */',
        'export type PageSize = number',
        '/** Demo API */ export type DemoApi = string',
        '/** Query Filter 的语义模型。按字段条件过滤可见记录。 */',
        'export type QueryFilter = string',
        '/** 当前工作区的页面选择和本地历史。 */',
        'export class DraftHistory {',
        '  /** 创建 Draft History 实例。 */',
        '  constructor()',
        '  /** 是否 is Loaded。 */',
        '  isLoaded: boolean',
        '  /** navigation Dirty 字段。 */',
        '  blueprintDirty: boolean',
        '  /** currentRowChanged 事件回调。 */',
        '  onCurrentRowChanged: () => void',
        '  /** 执行 restore Snapshot 操作。 */',
        '  restoreSnapshot(): void',
        '  /** 读取 Child Nodes。 */',
        '  getChildNodes(): string[]',
        '  /** 读取 Child Nodes。省略父节点标识时返回顶层节点。 */',
        '  getRootNodes(): string[]',
        '  /** 企业 ID。 */',
        '  tenantId: string',
        '  /** IP 地址。 */',
        '  ipAddress: string',
        '}',
        '/** 区分视图中可绑定的数据。 */',
        'export enum Member {',
        '  /** Request State 状态。 */',
        "  RequestState = 'requestState',",
        '  /** 本次查询已装载的数据行。 */',
        "  Rows = 'rows',",
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [absolutePath],
        outputDir,
      })
      const report = JSON.parse(readFileSync(result.semanticLogJsonPath, 'utf8')) as {
        gapCount: number
        notes: string[]
        gaps: Array<{
          className: string
          kind: string
          memberName?: string
          reason: string
          chainBreak: string
          fixHint: string
          sourceFile: string
        }>
      }
      const gapIds = report.gaps.map(gap => `${gap.kind}:${gap.className}.${gap.memberName ?? '<model>'}`)

      expect(report.gapCount).toBe(result.semanticGapCount)
      expect(report.gaps.find(gap => gap.kind === 'module')?.reason).toBe('weak-module-jsdoc')
      expect(gapIds).toContain('model:RTextProps.<model>')
      expect(gapIds).toContain('model:DemoModel.<model>')
      expect(gapIds).toContain('attribute:RTextProps.missingLabel')
      expect(gapIds).toContain('attribute:DemoModel.missingCount')
      expect(gapIds).toContain('method:DemoModel.reset')
      for (const name of ['QueryScope','PageLimits','RefreshInput','ResultProps','DemoApi']) {
        expect(report.gaps.find(gap => gap.kind === 'model' && gap.className === name)).toMatchObject({
          reason: 'weak-model-jsdoc', sourceFile: 'packages/spark-component/src/components/fields/data-components/FieldText.props.ts',
        })
      }
      expect(gapIds).not.toContain('model:PageSize.<model>')
      expect(gapIds).not.toContain('model:QueryFilter.<model>')
      expect(report.gaps.filter(gap => gap.className === 'Member')).toMatchObject([
        {kind:'attribute',memberName:'RequestState',reason:'weak-member-jsdoc'},
      ])
      const weak = report.gaps.filter(gap => gap.className === 'DraftHistory')
      expect(weak.map(gap => gap.memberName).sort()).toEqual([
        'blueprintDirty','constructor','getChildNodes','isLoaded','onCurrentRowChanged','restoreSnapshot',
      ])
      for (const gap of weak) {
        expect(gap.reason).toBe('weak-member-jsdoc')
        expect(gap.chainBreak).toContain('模板')
        expect(gap.chainBreak).toContain(`DraftHistory.${gap.memberName}`)
      }
      expect(report.gaps.find(gap => gap.className === 'RTextProps' && gap.kind === 'model')).toMatchObject({
        reason: 'missing-jsdoc',
      })
      expect(report.gaps.find(gap => gap.className === 'DemoModel' && gap.kind === 'method' && gap.memberName === 'reset'))
        .toMatchObject({
          reason: 'missing-jsdoc',
          sourceFile: 'packages/spark-component/src/components/fields/data-components/FieldText.props.ts',
        })
      expect(report.gaps.find(gap => gap.className === 'RTextProps' && gap.kind === 'model')?.chainBreak)
        .toContain('RTextProps')
      expect(report.gaps.find(gap => gap.className === 'RTextProps' && gap.kind === 'model')?.fixHint)
        .toContain('FieldText.props.ts')
      expect(report.notes.join('\n')).toContain('.d.ts')
      expect(report.notes.join('\n')).toContain('attribute、method')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('rejects manifest with wrong protocol', () => {
    expect(() => readDtsClassModelBundleManifest({
      schemaVersion: DTS_CLASS_MODEL_BUNDLE_VERSION,
      protocol: 'unsupported-protocol',
      generatedAt: '2026-01-01T00:00:00.000Z',
      scannedFileCount: 0,
      files: {},
      classIndex: {},
    })).toThrow(/protocol/)
  })

  it('rejects projection missing required class model fields', () => {
    expect(() => readDtsFileProjectionDocument({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      schemaVersion: DTS_FILE_PROJECTION_VERSION,
      module: {
        name: 'workspace:x',
        sourcePath: 'x.ts',
        sourceFile: 'x.ts',
        modulePath: 'x',
        jsdoc: 'Test module.',
        jsdocSource: 'leading-jsdoc',
        symbols: ['Broken'],
      },
      $defs: {},
      models: {
        Broken: {
        },
      },
    })).toThrow(/name/)
  })

  it('projects optional return types and reflection callback parameters (PR-2)', () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-pr2-${String(process.pid)}-${String(Date.now())}`)
    const registrationSourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/registration-types.d.ts'
    const registrySourcePath = 'class-model-emit/packages/spark-ai/src/agent/business/business-registry.d.ts'
    const toolSourcePath = 'class-model-emit/packages/spark-ai/src/tools/data-set-crud-tool.d.ts'
    const configPageSourcePath = 'class-model-emit/packages/spark-project-model/src/page/config-page.d.ts'
    const registrationPath = resolve(tempRoot, registrationSourcePath)
    const registryPath = resolve(tempRoot, registrySourcePath)
    const toolPath = resolve(tempRoot, toolSourcePath)
    const configPagePath = resolve(tempRoot, configPageSourcePath)
    try {
      mkdirSync(dirname(registrationPath), { recursive: true })
      mkdirSync(dirname(toolPath), { recursive: true })
      mkdirSync(dirname(configPagePath), { recursive: true })
      writeFileSync(registrationPath, [
        'export type AiAgentRegistration<TInput = unknown> = {',
        '  moduleId: string',
        '  input?: TInput',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(registryPath, [
        "import type { AiAgentRegistration } from './registration-types'",
        'export class AiAgentRegistry<TInput = unknown> {',
        '  get(moduleId: string): AiAgentRegistration<TInput> | undefined',
        '}',
      ].join('\n'), 'utf8')
      writeFileSync(toolPath, [
        'export class DataSetCrudTool {}',
      ].join('\n'), 'utf8')
      writeFileSync(configPagePath, [
        "import type { DataSetCrudTool } from '../../../spark-ai/src/tools/data-set-crud-tool'",
        'export class ConfigPage {',
        '  editDataSet(run: (tool: DataSetCrudTool) => void | Promise<void>): void',
        '}',
      ].join('\n'), 'utf8')

      const registryProjection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath: registryPath })
      const configPageProjection = projectDtsFileProjection({ repoRoot: tempRoot, absolutePath: configPagePath })

      const registryModel = expectClassModel(registryProjection.models['AiAgentRegistry'], 'AiAgentRegistry')
      const getMethod = registryModel.classDecl.members.methods.find(method => method.name === 'get')
      expect(getMethod?.type).toEqual({
        type: 'optional',
        elementType: {
          type: 'reference',
          name: 'AiAgentRegistration',
          sourcePath: bundleSourcePath(registrationSourcePath),
          typeArguments: [{
            type: 'reference',
            name: 'TInput',
            refersToTypeParameter: true,
          }],
        },
      })
      expect(getMethod).not.toHaveProperty(removedReturnTypeField)

      const configPageModel = expectClassModel(configPageProjection.models['ConfigPage'], 'ConfigPage')
      const editMethod = configPageModel.classDecl.members.methods.find(method => method.name === 'editDataSet')
      expect(editMethod?.parameters?.[0]?.type).toEqual({
        type: 'reflection',
        declaration: {
          signatures: [{
            parameters: [{
              name: 'tool',
              type: {
                type: 'reference',
                name: 'DataSetCrudTool',
                sourcePath: bundleSourcePath(toolSourcePath),
              },
            }],
            type: {
              type: 'union',
              types: [
                { type: 'intrinsic', name: 'void' },
                {
                  type: 'reference',
                  name: 'Promise',
                  typeArguments: [{ type: 'intrinsic', name: 'void' }],
                },
              ],
            },
          }],
        },
      })
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })

  it('follows reflection callback refs in bundle loader closure (PR-3)', async () => {
    const tempRoot = resolve(tmpdir(), `spark-dts-class-model-pr3-${String(process.pid)}-${String(Date.now())}`)
    const toolSourcePath = 'class-model-emit/packages/spark-ai/src/tools/data-set-crud-tool.d.ts'
    const configPageSourcePath = 'class-model-emit/packages/spark-project-model/src/page/config-page.d.ts'
    const toolPath = resolve(tempRoot, toolSourcePath)
    const configPagePath = resolve(tempRoot, configPageSourcePath)
    const outputDir = resolve(tempRoot, 'generated/dts-class-model')
    try {
      mkdirSync(dirname(toolPath), { recursive: true })
      mkdirSync(dirname(configPagePath), { recursive: true })
      writeFileSync(toolPath, [
        '/** Dataset CRUD tool passed into page mutators. */',
        'export class DataSetCrudTool {}',
      ].join('\n'), 'utf8')
      writeFileSync(configPagePath, [
        "import type { DataSetCrudTool } from '../../../spark-ai/src/tools/data-set-crud-tool'",
        'export class ConfigPage {',
        '  editDataSet(run: (tool: DataSetCrudTool) => void | Promise<void>): Promise<void>',
        '}',
      ].join('\n'), 'utf8')

      const result = buildDtsClassModelBundle({
        repoRoot: tempRoot,
        rootFiles: [toolPath, configPagePath],
        outputDir,
      })
      const loader = new DtsClassModelBundleLoader({
        manifestUrl: pathToFileURL(result.manifestPath).href,
        fetchJson: async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as unknown,
      })
      const reachable = await loader.ensureReachableClosure('ConfigPage')

      expect(reachable).toContain('ConfigPage')
      expect(reachable).toContain('DataSetCrudTool')
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })
})

it('follows a private local alias to its external schema without loading unrelated files', async () => {
    const root = resolve(tmpdir(), `spark-private-ref-${process.pid}-${Date.now()}`)
    const dir = resolve(root, 'class-model-emit/packages/spark-ai/src/agent')
    const outputDir = resolve(root, 'generated/dts-class-model')
    const entry = resolve(dir,'entry.d.ts'), remote = resolve(dir,'journal.d.ts'), other = resolve(dir,'other.d.ts')
    try {
      mkdirSync(dir,{recursive:true})
      writeFileSync(entry,[
        "import type { Journal } from './journal'",
        'type Gateway = Readonly<{journal?: Journal}>',
        'export type Options = Readonly<{gateway?: Gateway}>',
        'export class Editor { constructor(options: Options) }',
      ].join('\n'))
      writeFileSync(remote,'export type Journal = Readonly<{key: string}>')
      writeFileSync(other,'export type Unused = {text: string}')
      const result = buildDtsClassModelBundle({repoRoot:root,rootFiles:[entry,remote,other],outputDir})
      expect(result.manifest.classIndex['Gateway']).toBeUndefined()
      const files:string[]=[]
      const loader=new DtsClassModelBundleLoader({
        manifestUrl:pathToFileURL(result.manifestPath).href,
        fetchJson:async url=>{
          files.push(url)
          return JSON.parse(readFileSync(fileURLToPath(url),'utf8')) as unknown
        },
      })
      const reachable=await loader.ensureReachableClosure('Editor')
      expect(reachable).toContain('Journal')
      await loader.buildRuntimeApiMetadata('Editor')
      expect(files.filter(file=>file.endsWith('/journal.ts.json'))).toHaveLength(1)
      expect(files.some(file=>file.endsWith('/other.ts.json'))).toBe(false)
    }finally{rmSync(root,{recursive:true,force:true})}
  })
