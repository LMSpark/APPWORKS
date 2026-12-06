import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {DataSet, type DataView} from '@spark-appworks/spark-data'
import {ProjectWorkspace, ScenarioDefinitionResource} from '@spark-appworks/spark-project-model'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import blueprintConfig from '../../../../config/pages/application/project-blueprint/pagedata.json'
import definitionConfig from '../../../../config/pages/data-platform/data-space-design/pagedata.json'
import {lowcodeApi, lowcodeHttp} from '@/platform-adapters/lowcode-http'
import {createPageFileResourceView, createPagePublicationManifestFileView} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {PageToolPublication} from '@/platform-adapters/page-delivery/page-tool-publication'
import {createLowcodeProjectGateways} from '@/platform-adapters/project/project-gateways'

type SnapshotTransportFixture = {
  working: Map<string, string>
  versions: Map<string, string>
  uploads: string[]
  fallback: boolean
  result: 'success' | 'lost response' | 'server returned 500' | 'readback denied'
  onStored(): void
}
const fixture = vi.hoisted((): SnapshotTransportFixture => ({
  working: new Map(), versions: new Map(), uploads: [],
  fallback: false, result: 'success',
  onStored: () => {},
}))

vi.mock('@/platform-adapters/lowcode-http', async importOriginal => {
  const original = await importOriginal<typeof import('@/platform-adapters/lowcode-http')>()
  const {HttpClientBase, isRecord} = await import('@spark-appworks/spark-utils')
  const {LowcodeDesignFileUpload} = await import('@/platform-adapters/api')
  const http = new class extends HttpClientBase {
    protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
      let data: unknown
      if (config.url.endsWith('/UploadFile') && config.data instanceof FormData) {
        const path = String(config.data.get('customPath')), fileName = String(config.data.get('newName'))
        fixture.uploads.push(config.url)
        if (config.url.includes('/v2/') && fixture.fallback) data = {Code: 404, Message: 'endpoint unavailable'}
        else {
          const working = fixture.working.get(`${path}/${fileName.replace(/^\d+__/, '')}`)
          if (working === undefined) throw Error('Missing fixture working file')
          fixture.versions.set(`${path}/${fileName}`, working)
          fixture.onStored()
          if (fixture.result === 'lost response') throw Error('fixture lost upload response')
          data = fixture.result === 'server returned 500' ? {Code:500, Message:'fixture upload result error'}
            : {Code:200, Result:[{state:'success', filePath:`/DesignFilePaths_tenant/${path}/${fileName}`}]}
        }
      } else if (config.url === '/api/File/DownFile' && isRecord(config.data)) {
        if (fixture.result === 'readback denied') throw Error('fixture readback denied')
        const text = fixture.versions.get(`${String(config.data['customPath'])}/${String(config.data['fileName'])}`)
        if (text === undefined) throw Error('Missing fixture snapshot')
        data = new TextEncoder().encode(text)
      } else throw Error(`Unexpected fixture transport ${config.url}`)
      return {data, status:200, statusText:'OK', headers:{}}
    }
  }()
  return {...original, lowcodeHttp:http, lowcodeDesignFileUpload:new LowcodeDesignFileUpload({http,
    readScope:() => original.lowcodeApi.readRequestScope()})}
})

const projectId = 'APP', pageId = 'TOOL', scenarioId = 'DISPATCH-TARGET'
const scenarioText = JSON.stringify({scenarioId, tables:{}})
const snapshotFiles = ['rule.json', 'script.js', 'style.css', 'publication-manifest.json', 'pagedata.json'] as const
type SnapshotFile = typeof snapshotFiles[number]

beforeEach(() => {
  fixture.working.clear(); fixture.versions.clear(); fixture.uploads.length = 0
  fixture.fallback = false; fixture.result = 'success'; fixture.onStored = () => {}
  sessionStorage.clear()
  lowcodeApi.session.save({accessToken:'fixture', refreshToken:'fixture', accessExpiresAt:Date.now()+60_000, refreshExpiresAt:Date.now()+120_000,
    identity:{userId:'USER', account:'fixture', displayName:'Fixture', enterpriseId:'TENANT', enterpriseShortName:'tenant', role:null, raw:{}},
    enterprise:{id:'TENANT', name:'Tenant', code:'TENANT', shortName:'tenant', shortCode:'tenant', raw:{}}})
  lowcodeApi.application.save({application:{id:projectId, code:projectId, name:projectId, description:'',
    enterpriseId:'TENANT', enterpriseShortName:'tenant', isDefault:false}, navigationRootId:'ROOT'})
  vi.spyOn(lowcodeApi.design, 'readTextFile').mockImplementation(async locator => {
    const text = fixture.working.get(`${locator.customPath}/${locator.fileName}`)
    if (text === undefined) throw Error('Missing fixture working file')
    return text
  })
  vi.spyOn(lowcodeApi.design, 'listFileVersions').mockImplementation(async locator => [...fixture.versions.keys()].flatMap(path => {
    const fileName = path.slice(locator.customPath.length + 1)
    return path.startsWith(`${locator.customPath}/`) && fileName.endsWith(`__${locator.fileName}`)
      ? [{version:Number(fileName.split('__')[0]), fileName, lastModified:null}] : []
  }))
  vi.spyOn(lowcodeApi.design, 'readFileBytes').mockImplementation(async locator => {
    const text = fixture.versions.get(`${locator.customPath}/${locator.fileName}`)
    if (text === undefined) throw Error('Missing fixture snapshot')
    return new TextEncoder().encode(text)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  lowcodeApi.application.clear(); lowcodeApi.session.clear()
})

async function openSource(fileName: SnapshotFile) {
  const text = fileName === 'pagedata.json' ? scenarioText : fileName === 'rule.json' ? '[]' : ''
  const path = fileName === 'pagedata.json' ? `${projectId}/SysForm/${scenarioId}` : `${projectId}/${pageId}`
  fixture.working.set(`${path}/${fileName}`, text)
  let view: DataView, dataSet: DataSet
  if (fileName === 'pagedata.json') {
    dataSet = DataSet.fromJson({scenarioId:definitionConfig.scenarioId, tables:{DataViewDefinition:definitionConfig.tables.DataViewDefinition}})
    const workspace = new ProjectWorkspace({projectId, ...createLowcodeProjectGateways(projectId)})
    const resource = new ScenarioDefinitionResource({workspace, metadataScenarioId:definitionConfig.scenarioId,
      targetScenarioId:scenarioId, assertCurrent:() => undefined, validate:async() => undefined})
    view = dataSet.getView('DataViewDefinition')!
    view.queryContext = {...view.queryContext, dataSpaceId:scenarioId}
    view.bindQueryExecutor(resource, {resource:{resourceType:'file', resourceId:definitionConfig.tables.DataViewDefinition.resourceId}})
  } else {
    dataSet = DataSet.fromJson({scenarioId:blueprintConfig.scenarioId, tables:{ProjectToolFile:blueprintConfig.tables.ProjectToolFile}})
    const options = {dataSet, appId:projectId, pageId, assertCurrent:() => undefined}
    view = fileName === 'publication-manifest.json' ? createPagePublicationManifestFileView(options) : createPageFileResourceView({...options,fileName})
  }
  await view.refresh()
  const journal = new PageToolPublication(sessionStorage, 'dispatch-test')
  const intent = journal.open('a'.repeat(64), 'b'.repeat(64), '')
  return {view, dataSet, journal, intent, path, snapshot(assertTarget: () => void) {
    const input = {intent, fileView:view, text, assertTarget, onAttempt: () => undefined}
    return fileName === 'pagedata.json' ? journal.scenarioSnapshot({...input,scenarioId,sourceRevision:'working'})
      : journal.snapshot({...input,fileName})
  }}
}

describe('publication snapshot transport', () => {
  it.each(snapshotFiles.flatMap(fileName => [false,true].map(fallback => ({fileName,fallback}))))(
    'stops $fileName after the attempt was logged and before actual dispatch (fallback: $fallback)', async ({fileName,fallback}) => {
      fixture.fallback = fallback
      const source = await openSource(fileName)
      let current = true
      const removeInterceptor = lowcodeHttp.interceptors.request.use({onRequest:async config => {
        await Promise.resolve()
        if (config.url === (fallback ? '/api/File/UploadFile' : '/api/File/v2/UploadFile')) current = false
        return config
      }})
      try {
        await expect(source.snapshot(() => {if (!current) throw Error('publication target released')})).rejects.toThrow('publication target released')
        expect(fixture.uploads).toEqual(fallback ? ['/api/File/v2/UploadFile'] : [])
        expect(fixture.versions.size).toBe(0)
        expect(source.view.getSourceHistoryStatus()).toMatchObject({state:'not-applied',version:1})
        expect(source.intent.snapshots).toEqual({})
        expect(source.intent.scenarioSnapshots).toEqual({})
      } finally {removeInterceptor(); source.dataSet.destroy()}
    },
  )

  it.each((['rule.json', 'pagedata.json'] as const).flatMap(fileName => (['lost response', 'server returned 500', 'readback denied'] as const)
    .map(result => ({fileName,result}))))('only reads the original $fileName after $result', async ({fileName,result}) => {
    const source = await openSource(fileName)
    fixture.result = result
    try {
      await expect(source.snapshot(() => undefined)).rejects.toThrow('fixture')
      expect(source.view.getSourceHistoryStatus()).toMatchObject({state:'unknown',version:1})
      expect(fixture.versions.size).toBe(1)
      fixture.result = 'success'
      await expect(source.journal.verifyPendingSnapshots({call:source.intent.call, assertTarget:() => undefined,
        resolveFileView:() => source.view, resolveScenarioView:async() => source.view,
      })).resolves.toEqual(fileName === 'pagedata.json' ? {files:0,scenarios:1} : {files:1,scenarios:0})
      expect(fixture.uploads).toEqual(['/api/File/v2/UploadFile'])
    } finally {source.dataSet.destroy()}
  })

  it.each(['rule.json','pagedata.json'] as const)('retains the original %s readback when the panel closes after dispatch', async fileName => {
    const source = await openSource(fileName)
    let current = true
    fixture.onStored = () => {current = false}
    try {
      await expect(source.snapshot(() => {if (!current) throw Error('publication panel closed')})).rejects.toThrow('publication panel closed')
      expect(source.view.getSourceHistoryStatus()).toMatchObject({state:'confirmed',version:1})
      expect(fixture.versions.size).toBe(1)
      expect(fixture.uploads).toEqual(['/api/File/v2/UploadFile'])
    } finally {source.dataSet.destroy()}
  })
})
