import type { HttpResponse, RequestConfig } from '@spark-appworks/spark-utils'
import { HttpClientBase, Request } from '@spark-appworks/spark-utils'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import { DataSet, DataViewFilter, RequestState } from '@spark-appworks/spark-data'
import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from 'vitest'
import {readFileSync} from 'node:fs'
import { ProjectWorkspace } from '@spark-appworks/spark-project-model'
import { getAppProjectBlueprintWorkspace, getAppProjectWorkspace, resetAppProjectWorkspace } from '@/platform-adapters/project/project-shell'

const transport = { request: vi.fn() }
const originalTransport = Object.getOwnPropertyDescriptor(Request.prototype, 'executeRequest')
let runtime: typeof import('../../../../src/platform-adapters/lowcode-http') & typeof import('../../../../src/platform-adapters/project/project-gateways') & typeof import('../../../../src/platform-adapters/page-delivery/file-transport')

import { ScenarioViewConfig } from '../../../../packages/spark-project-model/src/scenario/scenario-view-config'
import { LowcodeDataSpaceAssembler, type LowcodeDataSpaceAssemblerInput } from '../../../../src/platform-adapters/data-space/lowcode-data-space-assembler'
import { LowcodeDataSpaceViewFields } from '../../../../src/platform-adapters/data-space/view-design/lowcode-data-space-view-fields'
import {getSystemScenarioResource} from '../../../../src/registries/system-scenario-registry'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function selectSceneApplication(applicationId: string): void {
  runtime.lowcodeApi.application.save({application:{id:applicationId, code:'APP-CODE', name:'fixture', description:'',
    enterpriseId:'OWNER-1', enterpriseShortName:'owner', isDefault:false}, navigationRootId:'NAV-ROOT'})
}

function sceneWorkspace(applicationId = 'APP-1', owner: Readonly<{userId?:string; tenantId?:string}> = {}): ProjectWorkspace {
  const { lowcodeApi, createLowcodeProjectGateways } = runtime
  const {userId = 'USER-1', tenantId = 'TENANT-1'} = owner
  const tenantName = tenantId === 'TENANT-1' ? 'fixture-tenant' : tenantId
  lowcodeApi.session.save({ accessToken: 'fixture-access', refreshToken: 'fixture-refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: { userId, account: 'fixture', displayName: 'fixture', enterpriseId: tenantId,
      enterpriseShortName: tenantName, role: null, raw: {} },
    enterprise: { id: tenantId, name: 'fixture', code: 'fixture', shortName: tenantName, shortCode: 'fixture', raw: {} },
  })
  selectSceneApplication(applicationId)
  return new ProjectWorkspace({ projectId: applicationId, ...createLowcodeProjectGateways(applicationId) })
}

async function stubRepositoryScenarioHost(resource: Readonly<{resourceId: string; scenarioId: string}>, text: string) {
  vi.stubEnv('DEV', true)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const sourceRevision = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
  const versions = new Map<number, string>()
  const revision = async (value: string) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  }
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const post = init?.method === 'POST'
    let payload: unknown, status = 200
    if (post) {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>
      if (body['operation'] === 'create-version') {
        const version = body['version'] as number
        if (versions.has(version)) {
          payload = {resourceId: resource.resourceId, version, outcome: 'not-applied', code: 'REPOSITORY_SCENARIO_VERSION_CONFLICT', message: 'fixture collision'}
          status = 409
        } else {
          const snapshot = body['text'] as string
          versions.set(version, snapshot)
          payload = {resourceId: resource.resourceId, scenarioId: resource.scenarioId, version,
            fileName: `${version}__pagedata.json`, text: snapshot, sourceRevision: await revision(snapshot)}
        }
      } else {
        payload = {resourceId: resource.resourceId, outcome: 'not-applied', code: 'REPOSITORY_SCENARIO_CONFLICT', message: 'fixture rejection'}
        status = 409
      }
    } else if (url.searchParams.get('history') === 'list') {
      payload = {resourceId: resource.resourceId, scenarioId: resource.scenarioId,
        versions: [...versions.keys()].sort((a, b) => a - b).map(version => ({version, fileName: `${version}__pagedata.json`, lastModified: null}))}
    } else if (url.searchParams.has('version')) {
      const version = Number(url.searchParams.get('version')), snapshot = versions.get(version)
      payload = snapshot === undefined ? {resourceId: resource.resourceId, outcome: 'not-applied', code: 'MISSING', message: 'missing'}
        : {resourceId: resource.resourceId, scenarioId: resource.scenarioId, version, fileName: `${version}__pagedata.json`,
          text: snapshot, sourceRevision: await revision(snapshot)}
      if (snapshot === undefined) status = 404
    } else {
      payload = {resourceId: resource.resourceId, scenarioId: resource.scenarioId, text, sourceRevision}
    }
    return new Response(JSON.stringify(payload), {status, headers: {'Content-Type': 'application/json'}})
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('host scenario file request wiring', () => {
  beforeAll(async () => {
    if (!originalTransport) throw new Error('missing Request transport')
    Object.defineProperty(Request.prototype, 'executeRequest', {
      ...originalTransport,
      value: async (config: RequestConfig) => {
        const response: unknown = await transport.request(config)
        return response
      },
    })
    runtime = {...await import('../../../../src/platform-adapters/lowcode-http'), ...await import('../../../../src/platform-adapters/project/project-gateways'), ...await import('../../../../src/platform-adapters/page-delivery/file-transport')}
  })

  it('reads tool snapshot text with fatal UTF-8 decoding while preserving a BOM', async () => {
    sceneWorkspace()
    const io=runtime.createPageToolFilesIo('APP-1'),source='\uFEFFconst value = "历史";\r\n'
    const encoded=new TextEncoder().encode(source),buffer=new ArrayBuffer(encoded.length);new Uint8Array(buffer).set(encoded)
    transport.request.mockResolvedValue({data:buffer,status:200,statusText:'OK',headers:{}})
    await expect(io.readVersion({appId:'APP-1',customPath:'APP-1/orders',fileName:'script.js',version:0})).resolves.toBe(source)
    expect(transport.request).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      url:'/api/File/DownFile',data:expect.objectContaining({customPath:'APP-1/orders',fileName:'0__script.js'}),responseType:'arraybuffer',
    }))
  })

  it('rejects a tool snapshot with invalid UTF-8 bytes', async () => {
    sceneWorkspace()
    const io=runtime.createPageToolFilesIo('APP-1'),buffer=new Uint8Array([0xc3,0x28]).buffer
    transport.request.mockResolvedValue({data:buffer,status:200,statusText:'OK',headers:{}})
    await expect(io.readVersion({appId:'APP-1',customPath:'APP-1/orders',fileName:'script.js',version:1})).rejects.toThrow()
  })

  it('replaces an existing tool working file on restore while keeping version uploads non-replacing', async () => {
    sceneWorkspace()
    const io=runtime.createPageToolFilesIo('APP-1') as ReturnType<typeof runtime.createPageToolFilesIo> & {
      restoreWorkingFile:(command:{appId:string;pageId:string;fileName:'script.js';text:string})=>Promise<void>
    }
    const contents=new Map([['script.js','existing working text']])
    const toBuffer=(text:string):ArrayBuffer=>{const bytes=new TextEncoder().encode(text),buffer=new ArrayBuffer(bytes.length);new Uint8Array(buffer).set(bytes);return buffer}
    transport.request.mockImplementation(async(config:RequestConfig)=>{
      if(config.url==='/api/File/v2/UploadFile'){
        const form=config.data as FormData,fileName=String(form.get('newName')),file=form.get('file')
        if(!(file instanceof Blob))throw new Error('expected multipart file')
        const text=new TextDecoder().decode(await file.arrayBuffer()),replace=form.get('isReplace')==='true'
        if(contents.has(fileName)&&!replace)return {data:{Code:200,Result:[{state:'success',filePath:`/DesignFilePaths_publisher/APP-1/orders/${fileName} (1)`}]},status:200,statusText:'OK',headers:{}}
        contents.set(fileName,text)
        return {data:{Code:200,Result:[{state:'success',filePath:`/DesignFilePaths_publisher/APP-1/orders/${fileName}`}]},status:200,statusText:'OK',headers:{}}
      }
      if(config.url==='/api/File/DownFile'){
        const fileName=String((config.data as Record<string,unknown>)['fileName'])
        return {data:toBuffer(contents.get(fileName)??''),status:200,statusText:'OK',headers:{}}
      }
      throw new Error(`unexpected request: ${config.url}`)
    })

    await io.restoreWorkingFile({appId:'APP-1',pageId:'orders',fileName:'script.js',text:'restored text'})
    const restoreUpload=transport.request.mock.calls[0]?.[0]
    const restoreForm=restoreUpload?.data as FormData
    expect(restoreUpload?.url).toBe('/api/File/v2/UploadFile')
    expect(restoreForm.get('customPath')).toBe('APP-1/orders')
    expect(restoreForm.get('newName')).toBe('script.js')
    expect(restoreForm.get('isReplace')).toBe('true')
    expect(transport.request.mock.calls[1]?.[0].url).toBe('/api/File/DownFile')
    expect(contents.get('script.js')).toBe('restored text')

    await io.uploadVersion({appId:'APP-1',customPath:'APP-1/orders',fileName:'script.js',version:5,text:'snapshot text'})
    const versionForm=transport.request.mock.calls[2]?.[0].data as FormData
    expect(versionForm.get('customPath')).toBe('APP-1/orders')
    expect(versionForm.get('newName')).toBe('5__script.js')
    expect(versionForm.get('isReplace')).toBe('false')
  })
  afterAll(() => {
    if (originalTransport) Object.defineProperty(Request.prototype, 'executeRequest', originalTransport)
  })
  afterEach(() => {
    resetAppProjectWorkspace()
    transport.request.mockReset()
    runtime.lowcodeApi.application.clear()
    runtime.lowcodeApi.session.clear()
    vi.unstubAllEnvs(); vi.unstubAllGlobals()
  })

  it('reports only an actual backend 404 as a missing shared scene file', async () => {
    sceneWorkspace()
    const gateway = runtime.createLowcodeProjectGateways('APP-1').scenarioViews
    transport.request.mockResolvedValue({ data: { Code: 404, Msg: '文件不存在', Result: null }, status: 200, statusText: 'OK', headers: {} })
    await expect(gateway.readText('SCENE-1')).resolves.toBeNull()
    for (const code of [403, 500]) {
      transport.request.mockResolvedValue({ data: { Code: code, Msg: '读取失败', Result: null }, status: 200, statusText: 'OK', headers: {} })
      await expect(gateway.readText('SCENE-1')).rejects.toMatchObject({ code })
    }
  })

  it.each(['', '.', '..', 'parent/scene', 'parent\\scene'])('rejects invalid scene paths %j before transport', async scenarioId => {
    const workspace = sceneWorkspace()
    await expect(workspace.loadScenarioViews({ scenarioId })).rejects.toThrow()
    expect(transport.request).not.toHaveBeenCalled()
  })

  it('requires an explicitly selected application before reading scene files', async () => {
    const workspace = sceneWorkspace()
    runtime.lowcodeApi.application.clear()
    await expect(workspace.loadScenarioViews({ scenarioId: 'SCENE-1' })).rejects.toThrow('明确选中应用')
    expect(transport.request).not.toHaveBeenCalled()
  })

  it('does not expose raw blueprint loading while retaining project-reference projection', () => {
    sceneWorkspace()
    const gateways = runtime.createLowcodeProjectGateways('APP-1')
    expect('loadRoot' in gateways.blueprint).toBe(false)
    expect(gateways.projectReferences.loadProjectBlueprint).toBeTypeOf('function')
    expect(transport.request).not.toHaveBeenCalled()
  })

  it('rejects scene reads and writes from a workspace belonging to another application', async () => {
    sceneWorkspace('APP-2')
    const gateway = runtime.createLowcodeProjectGateways('APP-1').scenarioViews
    await expect(gateway.readText('SCENE-1')).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    if (!gateway.writeText) throw new Error('missing scene write gateway')
    await expect(gateway.writeText('SCENE-1', '{}')).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(transport.request).not.toHaveBeenCalled()
  })

  it('loads the same scenario from separate application folders', async () => {
    const source = { scenarioId: 'SCENE-1', tables: {}, viewCascades: [] }
    const texts = new Map([
      ['APP-1/SysForm/SCENE-1', JSON.stringify(source)],
      ['APP-2/SysForm/SCENE-1', JSON.stringify(source, null, 2)],
    ])
    transport.request.mockImplementation(async (config: RequestConfig) => {
      if (!isRecord(config.data) || typeof config.data['customPath'] !== 'string') throw new Error('missing path')
      const text = texts.get(config.data['customPath'])
      if (text === undefined) throw new Error('unexpected application folder')
      const result=config.url==='/api/File/lastModifiedTime'?'2026-11-19 15:00:00 000':text
      return { data: { Code: 200, Result: result }, status: 200, statusText: 'OK', headers: {} }
    })
    const first = await sceneWorkspace('APP-1').loadScenarioViews({ scenarioId: 'SCENE-1' })
    const second = await sceneWorkspace('APP-2').loadScenarioViews({ scenarioId: 'SCENE-1' })
    expect(first.getText()).toBe(texts.get('APP-1/SysForm/SCENE-1'))
    expect(second.getText()).toBe(texts.get('APP-2/SysForm/SCENE-1'))
    expect(first).not.toBe(second)
  })

  it.each([200, 404])('rejects a late scene response %i after switching applications', async code => {
    const workspace = sceneWorkspace()
    let release: (() => void) | undefined
    let started: (() => void) | undefined
    const gate = new Promise<void>(resolve => { release = resolve })
    const dispatched = new Promise<void>(resolve => { started = resolve })
    transport.request.mockImplementation(async () => {
      started?.()
      await gate
      return { data: { Code: code, Msg: code === 404 ? '文件不存在' : '', Result: JSON.stringify({ scenarioId: 'SCENE-1', tables: {}, viewCascades: [] }) },
        status: 200, statusText: 'OK', headers: {} }
    })
    const pending = workspace.loadScenarioViews({ scenarioId: 'SCENE-1' })
    const rejected = expect(pending).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    await dispatched
    const context = runtime.lowcodeApi.application.get()
    if (!context) throw new Error('missing fixture application')
    runtime.lowcodeApi.application.save({ ...context, application: { ...context.application, id: 'APP-2' } })
    release?.()
    await rejected
    expect(workspace.getScenarioViews('SCENE-1')).toBeNull()
  })

  it('loads and saves the scene file with the selected appId through the existing request layer', async () => {
    const workspace = sceneWorkspace()
    const scenarioId='SCENE-SAVE-CHECK'
    let text = JSON.stringify({ scenarioId, tables: {}, viewCascades: [] })
    const requests: RequestConfig[] = []
    transport.request.mockImplementation(async (config: RequestConfig) => {
      requests.push(config)
      let data: unknown = { Code: 200, Result: text }
      if (config.url === '/api/File/v2/UploadFile') {
        if (!(config.data instanceof FormData)) throw new Error('expected multipart')
        const file = config.data.get('file')
        if (!(file instanceof Blob)) throw new Error('expected file')
        text = new TextDecoder().decode(await file.arrayBuffer())
        data = { Code: 200, Result: [{ state: 'success', filePath: `/DesignFilePaths_publisher/APP-1/SysForm/${scenarioId}/pagedata.json` }] }
      } else if (config.url === '/api/File/DownFile') {
        const bytes = new TextEncoder().encode(text)
        const buffer = new ArrayBuffer(bytes.length)
        new Uint8Array(buffer).set(bytes)
        data = buffer
      }
      return { data, status: 200, statusText: 'OK', headers: {} }
    })
    const file = await workspace.loadScenarioViews({ scenarioId })
    file.setText(JSON.stringify({ scenarioId, tables: {}, viewCascades: [] }, null, 2))
    await workspace.saveScenarioViews({ scenarioId })
    expect(file.isDirty).toBe(false)
    expect(requests.map(config => config.url)).toEqual([
      '/api/File/content/text', '/api/File/content/text',
      '/api/File/v2/UploadFile', '/api/File/DownFile', '/api/File/content/text',
    ])
    for (const config of requests) {
      expect(config.headers).toMatchObject({ 'X-AppId': 'APP-1', 'tenant-id': 'fixture-tenant', Authorization: 'Bearer fixture-access' })
      if (config.data instanceof FormData) {
        expect(config.data.get('customPath')).toBe(`APP-1/SysForm/${scenarioId}`)
        expect(config.data.get('newName')).toBe('pagedata.json')
        expect(config.data.has('applicationId')).toBe(false)
      } else {
        expect(config.data).toMatchObject({ appType: 'designfile', customPath: `APP-1/SysForm/${scenarioId}`, fileName: 'pagedata.json' })
        expect(config.data).not.toHaveProperty('applicationId')
      }
    }
  })

  it('does not expose workspace file save and an unbound PageTool cannot retain edits', async () => {
    const workspace = sceneWorkspace()
    const page = workspace.project.openPageDesign('orders')
    workspace.project.setActivePage('orders')
    expect('savePageFile' in workspace).toBe(false)
    expect(() => page.setFileText('script.js', 'submitted')).toThrow('PAGE_TOOL_FILE_VIEW_REQUIRED')
    expect(page.script.isDirty).toBe(false)
    expect(page.script.text).toBe('')
  })

  it('snapshots and previews shared scene files with a fresh definition guard before upload', async () => {
    sceneWorkspace()
    const current = JSON.stringify({ scenarioId: 'SCENE-1', tables: {} })
    const previous = JSON.stringify({ scenarioId: 'SCENE-1', tables: {}, viewCascades: [] }, null, 2)
    const files = new Map([['pagedata.json', current], ['0__pagedata.json', previous], ['8__script.js', 'unrelated']])
    const gateway = runtime.createLowcodeProjectGateways('APP-1').scenarioViews
    if (!gateway.listVersions || !gateway.createVersion || !gateway.readVersion) throw new Error('missing scene version gateway')
    transport.request.mockImplementation(async (config: RequestConfig) => {
      let data: unknown
      if (config.url === '/api/File/list') {
        expect(config.data).toMatchObject({folderPath:'APP-1/SysForm/SCENE-1'})
        data = {Code:200,Result:[...files.keys()].map(name=>({name,lastModified:100}))}
      } else if (config.data instanceof FormData) {
        const name=config.data.get('newName'), file=config.data.get('file')
        if(typeof name !== 'string' || !(file instanceof Blob))throw new Error('invalid multipart')
        expect(config.data.get('customPath')).toBe('APP-1/SysForm/SCENE-1')
        expect(config.data.get('isReplace')).toBe(name === 'pagedata.json' ? 'true' : 'false')
        files.set(name,new TextDecoder('utf-8',{ignoreBOM:true}).decode(await file.arrayBuffer()))
        data={Code:200,Result:[{state:'success',filePath:`/DesignFilePaths_publisher/APP-1/SysForm/SCENE-1/${name}`}]}
      } else {
        if(!isRecord(config.data)||typeof config.data['fileName'] !== 'string')throw new Error('invalid file read')
        expect(config.data['customPath']).toBe('APP-1/SysForm/SCENE-1')
        const text=files.get(config.data['fileName']);if(text===undefined)throw new Error('missing file')
        if(config.url === '/api/File/DownFile'){const bytes=new TextEncoder().encode(text);const buffer=new ArrayBuffer(bytes.length);new Uint8Array(buffer).set(bytes);data=buffer}else data={Code:200,Result:text}
      }
      return {data,status:200,statusText:'OK',headers:{}}
    })
    expect(await gateway.listVersions('SCENE-1')).toEqual([{version:0,fileName:'0__pagedata.json',lastModified:100}])
    let attempt: unknown
    expect(await gateway.createVersion({scenarioId:'SCENE-1',version:1,text:current,onAttempt:value => {attempt = value}})).toEqual({version:1,fileName:'1__pagedata.json',lastModified:100})
    expect(attempt).toMatchObject({scenarioId:'SCENE-1',resourceId:'scenario:SCENE-1',version:1,text:current})
    expect(await gateway.readVersion('SCENE-1',0)).toBe(previous)
    expect('restoreVersion' in gateway).toBe(false)
    expect(files.get('pagedata.json')).toBe(current)
    expect(files.get('0__pagedata.json')).toBe(previous)
    expect(files.get('1__pagedata.json')).toBe(current)
    expect(transport.request.mock.calls.every(([config])=>config.url.startsWith('/api/File/'))).toBe(true)
    let guards = 0
    await expect(gateway.createVersion({scenarioId:'SCENE-1',version:2,text:current,onAttempt:()=>{},assertCurrent:()=>{if (++guards > 1) throw new Error('DEFINITION_CHANGED')}})).rejects.toThrow('DEFINITION_CHANGED')
    expect(files.has('2__pagedata.json')).toBe(false)
  })

  it('rejects unsafe scene versions and foreign application history before transport', async () => {
    sceneWorkspace()
    const gateway = runtime.createLowcodeProjectGateways('APP-1').scenarioViews
    if(!gateway.readVersion || !gateway.listVersions)throw new Error('missing scene version gateway')
    for(const version of [-1, 1.2, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(gateway.readVersion('SCENE-1',version)).rejects.toThrow('非负安全整数')
    }
    sceneWorkspace('APP-2')
    await expect(gateway.listVersions('SCENE-1')).rejects.toThrow('SCOPE_STALE')
    expect(transport.request).not.toHaveBeenCalled()
  })

  it.each(['list', 'read'] as const)('rejects a history %s response after the active application changes during IO', async operation => {
    sceneWorkspace('APP-1')
    const gateway = runtime.createLowcodeProjectGateways('APP-1').scenarioViews
    if (!gateway.listVersions || !gateway.readVersion) throw new Error('missing scene history gateway')
    let resolveRequest!: (value: {data: unknown; status: number; statusText: string; headers: Record<string, string>}) => void
    transport.request.mockImplementation(() => new Promise(resolve => { resolveRequest = resolve }))
    const pending = operation === 'list' ? gateway.listVersions('SCENE-1') : gateway.readVersion('SCENE-1', 0)
    await vi.waitFor(() => expect(resolveRequest).toBeTypeOf('function'))

    sceneWorkspace('APP-2')
    resolveRequest({data: operation === 'list' ? {Code: 200, Result: []} : new Uint8Array([123]).buffer,
      status: 200, statusText: 'OK', headers: {}})
    await expect(pending).rejects.toThrow('SCOPE_STALE')
  })


  it('rejects conflicting scene working content before snapshot upload', async () => {
    sceneWorkspace()
    const gateway=runtime.createLowcodeProjectGateways('APP-1').scenarioViews
    if(!gateway.createVersion)throw new Error('missing scene snapshot')
    transport.request.mockImplementation(async(config:RequestConfig)=>({data:{Code:200,Result:config.url === '/api/File/list'?[]:'changed remotely'},status:200,statusText:'OK',headers:{}}))
    await expect(gateway.createVersion({scenarioId:'SCENE-1',version:1,text:JSON.stringify({scenarioId:'SCENE-1',tables:{}}),onAttempt:()=>{}})).rejects.toThrow('CONFLICT')
    expect(transport.request.mock.calls.some(([config])=>config.url === '/api/File/UploadFile')).toBe(false)
  })

  it('routes registered scenario history through the development host and other scenarios through app file storage', async () => {
    const applicationId = 'APP-1'
    sceneWorkspace(applicationId)
    const gateway = runtime.createLowcodeProjectGateways(applicationId).scenarioViews
    const programSceneId = getSystemScenarioResource('dataSpaceCatalog').scenarioId
    if (!gateway.writeText || !gateway.listVersions || !gateway.readVersion || !gateway.createVersion) {
      throw new Error('missing scenario write/history gateway')
    }
    const resource = getSystemScenarioResource('dataSpaceCatalog'), baseline = readFileSync(resource.path, 'utf8')
    const host = await stubRepositoryScenarioHost(resource, baseline)
    await expect(gateway.writeText(programSceneId, '{}', baseline)).rejects.toMatchObject({
      name: 'ScenarioViewWriteNotAppliedError', resourceId: resource.resourceId,
    })
    await expect(gateway.listVersions(programSceneId)).resolves.toEqual([])
    await expect(gateway.readVersion(programSceneId, 0)).rejects.toThrow('REPOSITORY_SCENARIO_HISTORY_READ_FAILED')
    let attempt: unknown
    await expect(gateway.createVersion({scenarioId:programSceneId,version:0,text:baseline,onAttempt:value => {attempt = value}})).resolves.toEqual({
      version: 0, fileName: '0__pagedata.json', lastModified: null,
    })
    expect(attempt).toMatchObject({resourceId: resource.resourceId, scenarioId: programSceneId, version: 0, text: baseline})
    await expect(gateway.readVersion(programSceneId, 0)).resolves.toBe(baseline)
    expect(transport.request).not.toHaveBeenCalled()
    expect(host).toHaveBeenCalledTimes(6)

    const targetScenarioId = 'A'.repeat(32)
    const targetPath = `${applicationId}/SysForm/${targetScenarioId}`
    const targetText = JSON.stringify({scenarioId:targetScenarioId, tables:{}})
    transport.request.mockImplementation(async (config:RequestConfig) => {
      let data:unknown = {Code:200, Result:[]}
      if (config.data instanceof FormData) {
        expect(config.data.get('customPath')).toBe(targetPath)
        expect(config.data.get('newName')).toBe('pagedata.json')
        data = {Code:200, Result:[{state:'success', filePath:`/DesignFilePaths_publisher/${targetPath}/pagedata.json`}]}
      } else if (config.url === '/api/File/DownFile') {
        const bytes = new TextEncoder().encode(targetText)
        const buffer = new ArrayBuffer(bytes.length)
        new Uint8Array(buffer).set(bytes)
        data = buffer
      }
      return {data,status:200,statusText:'OK',headers:{}}
    })
    await gateway.writeText(targetScenarioId, targetText)
    await expect(gateway.listVersions(targetScenarioId)).resolves.toEqual([])
    expect(transport.request.mock.calls.map(([config]) => config.url)).toEqual([
      '/api/File/v2/UploadFile', '/api/File/DownFile', '/api/File/list',
    ])
  })

  it('keeps registered system scenes on their repository source when a dynamic app executes them', async () => {
    const resource = getSystemScenarioResource('dataSpaceCatalog')
    sceneWorkspace('DYNAMIC-APP')
    const gateway = runtime.createLowcodeProjectGateways('DYNAMIC-APP').scenarioViews
    if (!gateway.writeText || !gateway.listVersions || !gateway.readVersion || !gateway.createVersion) {
      throw new Error('missing scenario write/history gateway')
    }

    const text = readFileSync(resource.path, 'utf8')
    const host = await stubRepositoryScenarioHost(resource, text)
    await expect(gateway.readText(resource.scenarioId)).resolves.toBe(text)
    if (text === null) throw new Error('registered system scenario unexpectedly missing')
    const parsedText: unknown = JSON.parse(text)
    expect(isRecord(parsedText) ? parsedText['scenarioId'] : undefined).toBe(resource.scenarioId)
    expect(transport.request).not.toHaveBeenCalled()
    await expect(gateway.writeText(resource.scenarioId, text, text)).rejects.toMatchObject({
      name: 'ScenarioViewWriteNotAppliedError', resourceId: resource.resourceId,
    })
    await expect(gateway.listVersions(resource.scenarioId)).resolves.toEqual([])
    await expect(gateway.readVersion(resource.scenarioId, 0)).rejects.toThrow('REPOSITORY_SCENARIO_HISTORY_READ_FAILED')
    await expect(gateway.createVersion({scenarioId:resource.scenarioId,version:0,text,onAttempt:()=>{}})).resolves.toMatchObject({version: 0})
    await expect(gateway.readVersion(resource.scenarioId, 0)).resolves.toBe(text)

    const paddedScenarioId = ` ${resource.scenarioId} `
    await expect(gateway.readText(paddedScenarioId)).resolves.toBe(text)
    await expect(gateway.writeText(paddedScenarioId, text, text)).rejects.toMatchObject({
      name: 'ScenarioViewWriteNotAppliedError', resourceId: resource.resourceId,
    })
    await expect(gateway.listVersions(paddedScenarioId)).resolves.toMatchObject([{version: 0, fileName: '0__pagedata.json'}])
    await expect(gateway.readVersion(paddedScenarioId, 0)).resolves.toBe(text)
    await expect(gateway.createVersion({scenarioId:paddedScenarioId,version:1,text,onAttempt:()=>{}})).resolves.toMatchObject({version: 1})
    expect(transport.request).not.toHaveBeenCalled()
    expect(host).toHaveBeenCalled()
    const post = host.mock.calls.find(([, init]) => init?.method === 'POST')
    if (!post?.[1]?.body || typeof post[1].body !== 'string') throw new Error('missing repository POST body')
    expect(JSON.parse(post[1].body)).toEqual(expect.objectContaining({resourceId: resource.resourceId, text, expectedText: text}))
  })

  it.each(['switch', 'logout'] as const)('rejects a stale registered-scene gateway before POST after %s', async transition => {
    const applicationId = 'APP-1'
    sceneWorkspace(applicationId)
    const gateway = runtime.createLowcodeProjectGateways(applicationId).scenarioViews
    const resource = getSystemScenarioResource('dataSpaceCatalog')
    const text = readFileSync(resource.path, 'utf8')
    const host = await stubRepositoryScenarioHost(resource, text)
    if (!gateway.writeText) throw new Error('missing scenario write gateway')
    if (transition === 'switch') sceneWorkspace('APP-2')
    else runtime.lowcodeApi.application.clear()

    await expect(gateway.writeText(resource.scenarioId, text, text)).rejects.toThrow(/SPARK_EXECUTION_SCOPE_(STALE|REQUIRED)/u)

    expect(host).not.toHaveBeenCalled()
    expect(transport.request).not.toHaveBeenCalled()
  })

  it('does not create a history snapshot through an old gateway after the same app opens a new request scope', async () => {
    const applicationId = 'APP-1'
    const resource = getSystemScenarioResource('dataSpaceCatalog'), text = readFileSync(resource.path, 'utf8')
    const host = await stubRepositoryScenarioHost(resource, text)
    const workspace = sceneWorkspace(applicationId)
    await workspace.loadScenarioViews({scenarioId: resource.scenarioId})
    const firstScope = runtime.lowcodeApi.readRequestScope().token

    sceneWorkspace(applicationId)
    expect(runtime.lowcodeApi.readRequestScope().token).not.toBe(firstScope)
    await expect(workspace.loadScenarioViews({scenarioId: resource.scenarioId})).rejects.toThrow('SCOPE_STALE')
    await expect(workspace.createScenarioVersion({scenarioId: resource.scenarioId})).rejects.toThrow('SCOPE_STALE')
    expect(host.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })
  it.each([
    {userId:'USER-2'}, {tenantId:'TENANT-2'}, {},
  ])('retires both workspace caches and guards an old gateway on a new session %j', async owner => {
    const id = 'APP-1', scenarioId = 'SCENE-ORIGINAL-OWNER', text = JSON.stringify({scenarioId, tables:{}})
    sceneWorkspace(id)
    const original = getAppProjectWorkspace(id), editor = getAppProjectBlueprintWorkspace(id)
    editor.project.replaceBlueprintTree({nodeId:'previous-owner-root', projectId:id, parentNodeId:'', kind:'module',
      capability:{name:'Original owner draft'}, source:{}, children:[]})
    const gateway = runtime.createLowcodeProjectGateways(id)
    const journal = gateway.scenarioViews.submissionJournal
    if (!journal) throw new Error('missing scenario submission journal')
    const capture = journal.begin(scenarioId, text, null)
    try {
      sceneWorkspace(id, owner)
      expect(getAppProjectWorkspace(id)).not.toBe(original)
      const replacement = getAppProjectBlueprintWorkspace(id)
      expect(replacement).not.toBe(editor)
      expect(replacement.project.hasLoadedBlueprint).toBe(false)
      await expect(editor.loadScenarioViews({scenarioId})).rejects.toThrow('WORKSPACE_DISPOSED')
      await expect(gateway.scenarioViews.readText(scenarioId)).rejects.toThrow('SCOPE_STALE')
      await expect(gateway.scenarioViews.writeText?.(scenarioId, text)).rejects.toThrow('SCOPE_STALE')
      await expect(gateway.scenarioViews.listVersions?.(scenarioId)).rejects.toThrow('SCOPE_STALE')
      await expect(gateway.projectReferences.loadProjectBlueprint('APP-REF')).rejects.toThrow('SCOPE_STALE')
      expect(() => journal.read(scenarioId)).toThrow('SCOPE_STALE')
      expect(() => journal.settle(capture, 'not-applied')).toThrow('SCOPE_STALE')
      expect(transport.request).not.toHaveBeenCalled()
      const newOwner = owner.userId !== undefined || owner.tenantId !== undefined
      const currentText = JSON.stringify({scenarioId, tables:{}, viewCascades:[]})
      transport.request.mockResolvedValue({data:{Code:200, Result:currentText}, status:200, statusText:'OK', headers:{}})
      const visible = await replacement.loadScenarioViews({scenarioId})
      expect(visible.getText()).toBe(newOwner ? currentText : text)
      expect(replacement.isScenarioSubmissionRecovered(scenarioId)).toBe(!newOwner)
      expect(transport.request).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        url:'/api/File/content/text', headers:expect.objectContaining({'X-AppId':id, 'tenant-id':owner.tenantId ?? 'fixture-tenant'}),
      }))
    } finally {
      sceneWorkspace(id)
      runtime.createLowcodeProjectGateways(id).scenarioViews.submissionJournal?.settle(capture, 'not-applied')
    }
  })

  it('reuses the same project workspace after refresh and application round-trip and creates one current snapshot', async () => {
    const id = 'APP-1'
    sceneWorkspace(id)
    const workspace = getAppProjectBlueprintWorkspace(id)
    const resource = getSystemScenarioResource('dataSpaceCatalog'), text = readFileSync(resource.path, 'utf8')
    const host = await stubRepositoryScenarioHost(resource, text)
    const before = runtime.lowcodeApi.readRequestScope().token
    await workspace.loadScenarioViews({scenarioId:resource.scenarioId})
    const session = runtime.lowcodeApi.session.get()
    if (!session) throw new Error('missing original session')
    runtime.lowcodeApi.session.save({...session, accessToken:'fixture-renewed'})
    expect(runtime.lowcodeApi.readRequestScope().token).toBe(before)
    expect(getAppProjectBlueprintWorkspace(id)).toBe(workspace)
    selectSceneApplication('APP-2')
    expect(getAppProjectBlueprintWorkspace('APP-2')).not.toBe(workspace)
    selectSceneApplication(id)
    expect(runtime.lowcodeApi.readRequestScope().token).not.toBe(before)
    expect(getAppProjectBlueprintWorkspace(id)).toBe(workspace)
    await workspace.loadScenarioViews({scenarioId:resource.scenarioId})
    await workspace.createScenarioVersion({scenarioId:resource.scenarioId})
    expect(workspace.getScenarioVersionStatus({scenarioId:resource.scenarioId})).toMatchObject({state:'confirmed', version:1})
    expect(host.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  })

  it('does not dispatch an old working file upload after returning to the same application', async () => {
    sceneWorkspace('APP-1')
    const {scenarioViews} = runtime.createLowcodeProjectGateways('APP-1')
    if (!scenarioViews.writeText) throw new Error('missing working file gateway')
    let release = () => {}
    const waiting = new Promise<void>(resolve => {release = resolve})
    const preparation = vi.fn()
    const removeInterceptor = runtime.lowcodeHttp.interceptors.request.use({
      async onRequest(config) {
        preparation()
        await waiting
        return config
      },
    })
    try {
      const saving = scenarioViews.writeText('SCENE-1', '{"scenarioId":"SCENE-1","tables":{}}')
      const rejected = expect(saving).rejects.toMatchObject({
        name:'FileMutationNotDispatchedError',
      })
      await vi.waitFor(() => expect(preparation).toHaveBeenCalledOnce())
      selectSceneApplication('APP-2')
      selectSceneApplication('APP-1')
      release()
      await rejected
      expect(transport.request).not.toHaveBeenCalled()
    } finally {
      release()
      removeInterceptor()
    }
  })

  it.each(['read', 'write'] as const)('rejects the late %s of a superseded authentication attempt, then allows a fresh read', async operation => {
    sceneWorkspace()
    const workspace = getAppProjectBlueprintWorkspace('APP-1')
    const {scenarioViews:gateway} = runtime.createLowcodeProjectGateways('APP-1')
    const text = '{"scenarioId":"SCENE-1","tables":{}}'
    let finishFile: ((response:HttpResponse<unknown>)=>void) | undefined
    let finishLogin: ((response:HttpResponse<unknown>)=>void) | undefined
    transport.request.mockImplementation((config: RequestConfig) => new Promise<HttpResponse<unknown>>(resolve => {
      if (config.url === '/api/LoginAuthority/UserLoginByEnt') finishLogin = resolve
      else finishFile = resolve
    }))
    const response = (data:unknown) => ({data, status:200, statusText:'OK', headers:{}})
    const pending = operation === 'read' ? gateway.readText('SCENE-1') : gateway.writeText?.('SCENE-1', text)
    const rejected = operation === 'read'
      ? expect(pending).rejects.toThrow('SCOPE_STALE')
      : expect(pending).rejects.toMatchObject({message:expect.stringContaining('SCOPE_STALE'), fileResourceMutationMayHaveApplied:true})
    await vi.waitFor(() => expect(finishFile).toBeTypeOf('function'))
    const login = runtime.lowcodeApi.platform.login({account:'fixture', password:'fixture', enterpriseName:'fixture-tenant'})
    const rejectedLogin = expect(login).rejects.toMatchObject({code:403})
    await vi.waitFor(() => expect(finishLogin).toBeTypeOf('function'))
    await expect(gateway.readText('SCENE-1')).rejects.toThrow('SCOPE_STALE')
    expect(getAppProjectBlueprintWorkspace('APP-1')).toBe(workspace)
    finishLogin?.(response({Code:403, Message:'fixture login denied', Result:null}))
    await rejectedLogin
    const late = operation === 'read' ? text : [{state:'success',filePath:'/DesignFilePaths_publisher/APP-1/SysForm/SCENE-1/pagedata.json'}]
    finishFile?.(response({Code:200, Result:late}))
    await rejected
    expect(transport.request).toHaveBeenCalledTimes(2)
    transport.request.mockResolvedValue(response({Code:200, Result:text}))
    expect(await gateway.readText('SCENE-1')).toBe(text)
    expect(getAppProjectBlueprintWorkspace('APP-1')).toBe(workspace)
  })
})

function model(input: Readonly<{
  modelId: string
  name: string
  resourceName: string
  fields: readonly Readonly<{ id: string; name: string; alias?: string; primaryKey?: boolean }>[]
}>): LowcodeDataSpaceAssemblerInput['models'][number] {
  return {
    id: input.modelId, name: input.name, metaName: input.name,
    sourceName: input.resourceName, sourceId: 'DATABASE-1', sourceType: 'table',
    primaryKey: input.fields.find(item => item.primaryKey)?.name ?? 'id', businessMain: true, raw: {},
    fields: input.fields.map(item => ({id: item.id, modelId: input.modelId, name: item.name,
      canonicalName: item.alias || item.name, type: 'integer', primaryKey: item.primaryKey === true,
      description: '', output: true, computed: false, order: 0, orderType: '', raw: {}})),
  }
}

function design() {
  const models = [
    model({modelId: 'MODEL-PARENT', name: '部门模型', resourceName: 'Department',
      fields: [{id: 'FIELD-P-ID', name: 'id', primaryKey: true}]}),
    model({modelId: 'MODEL-CHILD', name: '员工模型', resourceName: 'Employee', fields: [
      {id: 'FIELD-C-ID', name: 'id', primaryKey: true}, {id: 'FIELD-C-PARENT', name: 'departmentId'},
    ]}),
  ]
  const relations: LowcodeDataSpaceAssemblerInput['relations'] = [{
    sourceRelationId: 'RELATION-1', dataSpaceId: 'SPACE-1', parentModelId: 'MODEL-PARENT', childModelId: 'MODEL-CHILD',
    parentResourceName: 'Department', childResourceName: 'Employee', dependencyType: 'allRows', cascadeDelete: false,
    filterExpression: DataViewFilter.group({logic: 'and', filters: [
      {field: 'departmentId', operator: 'eq', value: {Type: 'GetTableField', Field: 'id'}},
    ]}),
  }]
  return {name: '组织场景', models, relations}
}

class RuntimeFixtureHttpClient extends HttpClientBase {
  public constructor(private readonly parentIds: readonly number[] = [7]) { super() }
  public readonly requests: RequestConfig[] = []

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requests.push(config)
    const request = isRecord(config.data) ? config.data : {}
    const tables = Array.isArray(request['Table']) ? request['Table'] : []
    const table = isRecord(tables[0]) ? tables[0] : {}
    const modelName = typeof table['Name'] === 'string' ? table['Name'] : ''
    const rows = modelName === '部门模型'
      ? this.parentIds.map(id => ({ id, lingma_sys_key: `P-${id}`, lingma_sys_params: { r: [], e: [], h: [], m: [], d: false } }))
      : modelName === 'AI记录'
        ? [{rowid: 'AI-ROW-1', titleAlias: '业务标题', noteAlias: '业务备注', lingma_sys_key: 'AI-ROW-1',
          lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}}]
        : [{ id: 70, departmentId: 7, lingma_sys_key: 'C-70', lingma_sys_params: { r: [], e: ['departmentId'], h: [], m: [], d: false } }]
    return {
      data: {
        Code: 200,
        Result: {
          primaryKeyField: modelName === 'AI记录' ? 'rowid' : 'id',
          allowAdd: true,
          lingma_sys_key: modelName === '部门模型' ? 'PARENT' : 'CHILD',
          data: { Items: rows, Count: rows.length },
        },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
    }
  }
}

function formalAssemblyInput(snapshot: ReturnType<typeof design>, scenarioId: string,
  options: Readonly<{viewCascades?: readonly unknown[]; namedViews?: readonly string[]}> = {}): LowcodeDataSpaceAssemblerInput {
  const tables = Object.fromEntries(snapshot.models.map(model => [model.id, {modelBinding: {modelId: model.id, modelName: model.metaName}, views: Object.fromEntries(['default', ...(options.namedViews ?? [])].map(viewId => [viewId, {}]))}]))
  const config = new ScenarioViewConfig(scenarioId, JSON.stringify({scenarioId, tables, ...(options.viewCascades === undefined ? {} : {viewCascades: options.viewCascades})}))
  return {config, space: {dataSpaceId: scenarioId, name: snapshot.name}, models: snapshot.models, relations: snapshot.relations}
}

describe('lowcode data-space DataView runtime', () => {
  it('assembles one column from equivalent repeated formal output records', () => {
    const input = formalAssemblyInput(design(), 'FORM-1')
    const child = input.models.find(candidate => candidate.id === 'MODEL-CHILD')
    const parentField = child?.fields.find(candidate => candidate.name === 'departmentId')
    if (!child || !parentField) throw new Error('missing child output fixture')
    const models = input.models.map(candidate => candidate.id === child.id
      ? { ...candidate, fields: [...candidate.fields, { ...parentField, id: 'FIELD-C-PARENT-DUP' }] }
      : candidate)
    const http = new RuntimeFixtureHttpClient()
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http)
      .assemble({ ...input, models })

    expect(assembly.dataSet.getTable('MODEL-CHILD')?.columns.filter(column => column.name === 'departmentId'))
      .toHaveLength(1)
    assembly.dataSet.destroy()
  })

  it('sends explicit view cascade constraints through the sole API wire codec', async () => {
    const http = new RuntimeFixtureHttpClient()
    const explicitCascade = [{cascadeId:'SCENE-CASCADE', parentTable:'MODEL-PARENT', parentViewId:'default', childTable:'MODEL-CHILD', childViewId:'default', filterBindings:[{sourceField:'id',targetField:'departmentId'}], autoLoad:true}]
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http).assemble({
      ...formalAssemblyInput(design(), 'FORM-1', {viewCascades: explicitCascade}),
    })
    const child = assembly.dataSet.getView('MODEL-CHILD', 'default')
    if (!child) throw new Error('Missing child DataView')
    const input = { field: 'id', operator: 'gte' as const,
      value: { Type: 'GetSysParam', Param: 'CURRENT_USER', Extra: [false, 0, ''] } }
    child.configure({ filterExpression: { logic: 'or', filters: [
      input, { field: 'departmentId', operator: 'is-not-empty' },
    ] } })
    input.value.Extra.push('changed')
    await child.requestData()
    expect(child.requestState).toBe(RequestState.Loaded)
    expect(http.requests).toHaveLength(2)
    expect(http.requests[1]?.data).toMatchObject({ Table: [{
      Name: '员工模型',
      Filter: { Type: 'and', Filters: [
        { Type: 'cond', Field: 'departmentId', Operator: 'equal', Value: null,
          ValueFun: { Type: 'GetConstValue', Value: 7 } },
        { Type: 'or', Filters: [
          { Type: 'cond', Field: 'id', Operator: 'greaterthanorequal', Value: null,
            ValueFun: { Type: 'GetSysParam', Param: 'CURRENT_USER', Extra: [false, 0, ''] } },
          { Type: 'cond', Field: 'departmentId', Operator: 'isnotempty', Value: null,
            ValueFun: { Type: 'GetConstValue', Value: null } },
        ] },
      ] },
    }] })
    assembly.dataSet.destroy()
  })

  it('does not query a parent or add a filter when the scenario has no view cascade', async () => {
    const http = new RuntimeFixtureHttpClient()
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http).assemble({
      ...formalAssemblyInput(design(), 'FORM-1'),
    })
    const child = assembly.dataSet.getView('MODEL-CHILD', 'default')
    if (!child) throw new Error('Missing child DataView')
    expect(assembly.dataSet.viewCascades).toEqual([])
    await child.requestData()
    expect(http.requests).toHaveLength(1)
    const request = isRecord(http.requests[0]?.data) ? http.requests[0].data : {}
    const tables = Array.isArray(request['Table']) ? request['Table'] : []
    expect(tables[0]).toMatchObject({Name:'员工模型'})
    expect(tables[0]).toHaveProperty('Filter', null)
    assembly.dataSet.destroy()
  })

  it('applies an explicit named-view query filter without touching sibling views', async () => {
    const http = new RuntimeFixtureHttpClient([7, 8])
    const explicitCascade = [{cascadeId:'NAMED-CASCADE', parentTable:'MODEL-PARENT', parentViewId:'selection', childTable:'MODEL-CHILD', childViewId:'detail', filterBindings:[{sourceField:'id',targetField:'departmentId'}], autoLoad:true}]
    const input = formalAssemblyInput(design(), 'FORM-1', {viewCascades: explicitCascade, namedViews: ['selection', 'detail', 'summary']})
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http).assemble(input)
    const parentDefault = assembly.dataSet.getView('MODEL-PARENT', 'default')
    const parentSelection = assembly.dataSet.getView('MODEL-PARENT', 'selection')
    const childDefault = assembly.dataSet.getView('MODEL-CHILD', 'default')
    const childDetail = assembly.dataSet.getView('MODEL-CHILD', 'detail')
    const childSummary = assembly.dataSet.getView('MODEL-CHILD', 'summary')
    if (!parentDefault || !parentSelection || !childDefault || !childDetail || !childSummary) throw new Error('Missing named DataView')
    parentSelection.autoCurrentFirst = false
    expect(parentDefault).not.toBe(parentSelection)
    expect(assembly.dataSet.viewCascades).toMatchObject([{parentViewId:'selection',childViewId:'detail'}])
    const structuralRelations = structuredClone(assembly.dataSet.resourceRelations)
    const inputRelations = input.relations.map(relation => ({...relation, filter: relation.filterExpression.toJSON()}))
    await childDefault.requestData()
    expect(http.requests).toHaveLength(1)
    expect(parentDefault.rows).toEqual([])
    await parentSelection.requestData()
    expect(http.requests).toHaveLength(2)
    expect(parentSelection.setCurrentRowById(7)).toBe(true)
    expect(parentSelection.setCurrentRowById(8)).toBe(true)
    expect(parentSelection.currentRow).toMatchObject({id:8})
    await childDetail.refresh()
    expect(http.requests).toHaveLength(3)
    expect(http.requests[2]?.data).toMatchObject({Table:[{Name:'员工模型',Filter:{Type:'cond',Field:'departmentId',ValueFun:{Type:'GetConstValue',Value:8}}}]})
    expect(childDefault.requestState).toBe(RequestState.Loaded)
    expect(childSummary.requestState).toBe(RequestState.Idle)
    expect(assembly.dataSet.resourceRelations).toEqual(structuralRelations)
    expect(input.relations.map(relation => ({...relation, filter: relation.filterExpression.toJSON()}))).toEqual(inputRelations)
    assembly.dataSet.destroy()
  })

  it('keeps an explicit view cascade when no model relationship exists', () => {
    const input = formalAssemblyInput(design(), 'FORM-1', {viewCascades: [
      {cascadeId:'SCENE-ONLY', parentTable:'MODEL-PARENT', parentViewId:'default', childTable:'MODEL-CHILD', childViewId:'default', filterBindings:[{sourceField:'id',targetField:'departmentId'}], autoLoad:false},
    ]})
    const http = new RuntimeFixtureHttpClient()
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http)
      .assemble({...input, relations: []})
    expect(assembly.dataSet.viewCascades).toMatchObject([{cascadeId:'SCENE-ONLY', filterBindings:[{sourceField:'id',targetField:'departmentId'}]}])
    expect(assembly.dataSet.resourceRelations).toEqual([])
    assembly.dataSet.destroy()
  })

  it('assembles model-bound views with original private permissions and no CRUD query transforms', async () => {
    const http = new RuntimeFixtureHttpClient()
    const assembler = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http)
    const assembly = assembler.assemble({
      ...formalAssemblyInput(design(), 'FORM-1'),
    })

    expect(assembly.diagnostics).toEqual([])
    expect(assembly.dataSet.scenarioId).toBe('FORM-1')
    expect(assembly.dataSet.getTable('MODEL-CHILD')?.modelBinding).toEqual({
      modelId: 'MODEL-CHILD',
      modelName: '员工模型',
    })
    expect(assembly.dataSet.getTable('RESOURCE-CHILD')).toBeUndefined()
    expect(assembly.dataSet.resourceRelations?.[0]).toMatchObject({
      sourceRelationId: 'RELATION-1',
      parentTable: 'MODEL-PARENT',
      childTable: 'MODEL-CHILD',
      filterExpression: {logic: 'and', filters: [{field: 'departmentId', operator: 'eq', value: {Type: 'GetTableField', Field: 'id'}}]},
    })
    expect(assembly.dataSet.viewCascades).toEqual([])

    const childView = assembly.dataSet.getView('MODEL-CHILD', 'default')
    expect(childView).toBeDefined()
    await childView?.requestData()

    expect(http.requests).toHaveLength(1)
    expect(http.requests.every(request => request.headers?.['x-FormKey'] === 'FORM-1')).toBe(true)
    expect(childView?.requestState).toBe(RequestState.Loaded)
    expect(childView?.rows).toMatchObject([{ id: 70, departmentId: 7 }])
    expect(childView).not.toHaveProperty('permissionSnapshot')
    expect(childView?.fieldAccess(childView.rows[0] ?? null, 'departmentId').write).toBe('allowed')
    expect(childView?.fieldAccess(childView.rows[0] ?? null, 'id').write).toBe('denied')
    expect(childView?.rows[0]).not.toHaveProperty('lingma_sys_params')
    expect(childView?.page).toBe(1)
    expect(assembly.dataSet.getTable('MODEL-CHILD')?.toJson().api).toBeUndefined()
    expect(http.requests[0]?.data).toMatchObject({ PageParam: { index: 1, size: 20 }, Table: [{ Name: '员工模型', Filter: null }] })
    const request = isRecord(http.requests[0]?.data) ? http.requests[0].data : {}
    const tables = Array.isArray(request['Table']) ? request['Table'] : []
    expect(tables[0]).not.toHaveProperty('MetaName')
    expect(tables[0]).not.toHaveProperty('PrimaryKeyFields')
    expect(tables[0]).not.toHaveProperty('Type')
    assembly.dataSet.destroy()
  })

  it('assembles two independent read-only views for one keyless formal model', async () => {
    const http = new RuntimeFixtureHttpClient()
    const input = formalAssemblyInput(design(), 'FORM-1', { namedViews: ['selection'] })
    const model = input.models.find(item => item.id === 'MODEL-CHILD')
    if (!model) throw new Error('missing child model')
    const keyless = { ...model, sourceType: '字典', primaryKey: '',
      fields: model.fields.map(field => ({ ...field, primaryKey: false })) }
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http).assemble({
      ...input, models: input.models.map(item => item.id === model.id ? keyless : item), relations: [],
    })
    const first = assembly.dataSet.getView('MODEL-CHILD', 'default')
    const second = assembly.dataSet.getView('MODEL-CHILD', 'selection')
    if (!first || !second) throw new Error('missing keyless views')
    expect(first.primaryKey).toBe('')
    expect(second.primaryKey).toBe('')
    await first.requestData()
    expect(second.rows).toEqual([])
    await second.requestData()
    const firstRow = first.rows[0]
    const secondRow = second.rows[0]
    if (!firstRow || !secondRow) throw new Error('missing keyless rows')
    expect(first.getPkKey(firstRow)).toBeUndefined()
    expect(first.fieldAccess(firstRow, 'departmentId')).toMatchObject({ read: 'visible', write: 'denied' })
    expect(second.fieldAccess(secondRow, 'departmentId')).toMatchObject({ read: 'visible', write: 'denied' })
    expect(first.fieldAccess(secondRow, 'departmentId').read).toBe('invisible')
    expect(second.fieldAccess(firstRow, 'departmentId').read).toBe('invisible')
    expect(http.requests).toHaveLength(2)
    assembly.dataSet.destroy()
  })

  it('builds independent tables for two models over the same resource', async () => {
    const http = new RuntimeFixtureHttpClient()
    const sharedFields = [{ id: 'FIELD-ID', name: 'id', primaryKey: true }]
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({ http,
      readScope: () => ({ token: 'fixture-request-scope', headers: {} }) }), http).assemble({
      ...formalAssemblyInput({
        name: '组织场景',
        models: [
          model({ modelId: 'MODEL-A', name: '部门模型', resourceName: 'Department', fields: sharedFields }),
          model({ modelId: 'MODEL-B', name: '员工模型', resourceName: 'Department', fields: sharedFields }),
        ],
        relations: [],
      }, 'FORM-1'),
    })

    expect(assembly.diagnostics).toEqual([])
    expect(assembly.dataSet.getTable('RESOURCE-SHARED')).toBeUndefined()
    expect(assembly.dataSet.getTable('MODEL-A')?.modelBinding).toEqual({ modelId: 'MODEL-A', modelName: '部门模型' })
    expect(assembly.dataSet.getTable('MODEL-B')?.modelBinding).toEqual({ modelId: 'MODEL-B', modelName: '员工模型' })
    expect(assembly.dataSet.getView('MODEL-A', 'default')).not.toBe(assembly.dataSet.getView('MODEL-B', 'default'))

    await assembly.dataSet.getView('MODEL-B', 'default')?.requestData()
    expect(http.requests).toHaveLength(1)
    const sent = isRecord(http.requests[0]?.data) ? http.requests[0].data : {}
    const tables = Array.isArray(sent['Table']) ? sent['Table'] : []
    expect(isRecord(tables[0]) ? tables[0]['Name'] : undefined).toBe('员工模型')
  })

  it('keeps allowAIAdd on formal DataTable columns while every native DataView inherits its output columns', async () => {
    const model = DataSpaceDesignApi.projectModel({rowid: 'MODEL-AI', dataSetId: 'FORM-AI', Name: 'AI记录',
      Type: '数据库表', MetaName: 'AI_RECORDS', DbId: 'DATABASE-AI', PrimaryKeyFields: 'rowid', IsBusinessMain: 1}, [
      {rowid: 'FIELD-PK', dataSetId: 'FORM-AI', dataModelId: 'MODEL-AI', type: 'dataModel',
        Name: 'rowid', FieldType: '字符串', IsPKey: 1, IsOutput: 1},
      {rowid: 'FIELD-ON', dataSetId: 'FORM-AI', dataModelId: 'MODEL-AI', type: 'dataModel',
        Name: 'title_source', AsName: 'titleAlias', FieldType: '字符串', IsPKey: 0, IsOutput: 1, allowAIAdd: 1},
      {rowid: 'FIELD-OFF', dataSetId: 'FORM-AI', dataModelId: 'MODEL-AI', type: 'dataModel',
        Name: 'note_source', AsName: 'noteAlias', FieldType: '字符串', IsPKey: 0, IsOutput: 1, allowAIAdd: '0'},
      {rowid: 'FIELD-HIDDEN', dataSetId: 'FORM-AI', dataModelId: 'MODEL-AI', type: 'dataModel',
        Name: 'internal_source', AsName: 'internalAlias', FieldType: '字符串', IsPKey: 0, IsOutput: 0, allowAIAdd: 1},
    ], 'rowid')
    const directColumns = LowcodeDataSpaceViewFields.columns(model, [
      {name: 'titleAlias', allowAIAdd: false}, {name: 'noteAlias', allowAIAdd: true},
    ], 'MODEL-AI')
    expect(directColumns.find(column => column.name === 'titleAlias')).toMatchObject({allowAIAdd: true})
    expect(directColumns.find(column => column.name === 'noteAlias')).toMatchObject({allowAIAdd: false})
    const config = new ScenarioViewConfig('FORM-AI', JSON.stringify({scenarioId: 'FORM-AI', tables: {
      'MODEL-AI': {
        modelBinding: {modelId: 'MODEL-AI', modelName: 'AI记录'},
        views: {default: {}, selection: {}},
      },
    }}))
    expect(() => new ScenarioViewConfig('FORM-AI', JSON.stringify({scenarioId: 'FORM-AI', tables: {
      'MODEL-AI': {modelBinding: {modelId: 'MODEL-AI', modelName: 'AI记录'},
        columns: [{name: 'titleAlias', allowAIAdd: false}]},
    }}))).toThrow(/allowAIAdd/)
    expect(() => new ScenarioViewConfig('FORM-AI', JSON.stringify({scenarioId: 'FORM-AI', tables: {
      'MODEL-AI': {modelBinding: {modelId: 'MODEL-AI', modelName: 'AI记录'}, views: {default: {}, selection: {
        fieldProjection: [{fieldId: 'FIELD-ON', source: 'resource', resourceFieldId: 'FIELD-ON',
          resourceField: 'title_source', viewField: 'titleAlias', type: '字符串', label: '标题',
          output: true, sortOrder: 0, sortDirection: null, group: 0, distinct: false, primaryKey: false,
          value: '', valueFunction: '', expression: '', allowAIAdd: false}],
      }}},
    }}))).toThrow(/allowAIAdd/)
    const http = new RuntimeFixtureHttpClient()
    const assembly = new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({http,
      readScope: () => ({token: 'fixture-request-scope', headers: {}})}), http).assemble({
      config, space: {dataSpaceId: 'FORM-AI', name: 'AI字段元数据'}, models: [model], relations: [],
    })
    const table = assembly.dataSet.getTable('MODEL-AI')
    const defaultView = assembly.dataSet.getView('MODEL-AI', 'default')
    const selectionView = assembly.dataSet.getView('MODEL-AI', 'selection')
    if (!table || !defaultView || !selectionView) throw new Error('Missing assembled AI DataTable/DataView')

    expect(table.columns.find(column => column.name === 'titleAlias')).toMatchObject({allowAIAdd: true})
    expect(table.columns.find(column => column.name === 'noteAlias')).toMatchObject({allowAIAdd: false})
    expect(table.columns.find(column => column.name === 'internalAlias')).toMatchObject({allowAIAdd: true})
    expect(defaultView.columns).toEqual(expect.arrayContaining([
      expect.objectContaining({name: 'titleAlias', allowAIAdd: true}),
      expect.objectContaining({name: 'noteAlias', allowAIAdd: false}),
    ]))
    expect(defaultView.columns.map(column => column.name)).not.toContain('internalAlias')
    expect(selectionView.columns).toEqual(defaultView.columns)
    expect(selectionView.dataTable).toBe(table)
    expect(defaultView.dataTable).toBe(table)

    // DataSet's native snapshot carries the formal column boolean and restores it without a pagedata copy.
    const snapshot = assembly.dataSet.toJson()
    const snapshotTable = snapshot.tables['MODEL-AI']
    expect(snapshotTable?.columns).toEqual(expect.arrayContaining([
      expect.objectContaining({name: 'titleAlias', allowAIAdd: true}),
      expect.objectContaining({name: 'noteAlias', allowAIAdd: false}),
    ]))
    const restored = DataSet.fromJson(snapshot)
    expect(restored.getTable('MODEL-AI')?.columns.find(column => column.name === 'titleAlias'))
      .toMatchObject({allowAIAdd: true})
    expect(restored.getView('MODEL-AI', 'selection')?.columns)
      .toEqual(restored.getView('MODEL-AI', 'default')?.columns)

    await defaultView.requestData()
    expect(defaultView.rows.length).toBeGreaterThan(0)
    expect(defaultView.rows.every(row => !Object.prototype.hasOwnProperty.call(row, 'allowAIAdd'))).toBe(true)
    restored.destroy()
    assembly.dataSet.destroy()
  })
})
