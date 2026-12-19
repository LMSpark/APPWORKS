import {vi} from 'vitest'
import {buildRuntimeDataSetPlanText, DataSet, DataSpaceApiError} from '@spark-appworks/spark-data'
import {ScenarioDefinitionResource, type ProjectBlueprintTreeNodeData, type ProjectWorkspace} from '@spark-appworks/spark-project-model'
import type {createDevStateWithConfigPages} from './dev-state-test-fixture'
import metadataConfig from '../../../config/pages/data-platform/data-space-design/pagedata.json'
import appConfig from '../../../config/pages/application/project-blueprint/pagedata.json'

// Shared mock state and mock factories for the use-dev-state-page-data-history suites. Each test file registers its own
// vi.mock calls (hoisting does not cross modules) and delegates the factory bodies here; the host adapters are imported
// lazily so this module never loads a mocked module while a mock factory is still resolving.
type ImportOriginal = <T = unknown>() => Promise<T>

export const httpGet = vi.fn()
export const readModels = vi.fn()
export const previewLoad = vi.fn()
export const readPlan = vi.fn()
export const assemblePlan = vi.fn()
export const planModelBindings = new Map<string, string>()
export const previewCalls = new Map<string, {target: string; main: string; publish?: boolean; failReadback?: boolean; loseReceipt?: boolean; rejectPointer?: boolean}>()
export const savedVersions = new Map<string,string>()
export const scenarioVersions = new Map<string,Map<number,string>>()
export const scenarioCreateCalls = new Array<string>()
export const loseScenarioReceipt = new Set<string>()
export const designVersions = new Map<string,string>()
export const designWorking = new Map<string,string>()
export const beforePublicationSnapshot = vi.fn<(fileName:string)=>Promise<void>>()
export const beforePublicationVersionRead = vi.fn<(fileName:string)=>Promise<void>>()
export const httpPost = vi.fn()
export const httpPut = vi.fn()
export const httpRequestFull = vi.fn()
export const httpClearCache = vi.fn()
export const httpInterceptors = {
  request: { use: vi.fn() },
  response: { use: vi.fn() },
}

export const createSseEventsMock = async (importOriginal: ImportOriginal) => ({
  ...await importOriginal<typeof import('@/services/sse-events')>(),
  onPageConfigChange: () => () => {},
})

// This consumer fixture supplies C; the metadata chain suite verifies the production loader against formal records.
export const createRuntimeMock = async (importOriginal: ImportOriginal) => ({
  ...(await importOriginal<typeof import('@/platform-adapters/data-space/runtime')>()),
  loadScenarioDataSet: previewLoad,
  assembleLowcodeRuntimeScenario: async (input: {scenarioId: string}) => {
    const result = await previewLoad(input) as {dataSet: DataSet}
    return result.dataSet
  },
  assembleLowcodeRuntimeDataSetPlan: async (input: Parameters<typeof import('@/platform-adapters/data-space/runtime').assembleLowcodeRuntimeDataSetPlan>[0]) => {
    const sha256 = planModelBindings.get(input.scenarioId) ?? 'a'.repeat(64)
    if (input.modelBinding?.expectedSha256 !== undefined && input.modelBinding.expectedSha256 !== sha256) {
      const {RuntimeDataSetPlanModelBindingChangedError} = await importOriginal<typeof import('@/platform-adapters/data-space/runtime')>()
      throw new RuntimeDataSetPlanModelBindingChangedError(input.scenarioId)
    }
    const dataSet: DataSet = await assemblePlan(input)
    input.modelBinding?.capture?.(sha256)
    return dataSet
  },
  loadLowcodeRuntimeScenario: async ({ projectId, scenarioId }: { projectId: string; scenarioId: string }) => {
    const {LOWCODE_APPLICATION_CATALOG_FORM_KEY} = await import('@/platform-adapters/api')
    const {LowcodeDictionary} = await import('@/platform-adapters/resources/structured-config/dictionary/resource')
    if(scenarioId==='90A82E287930A234FEC3E687C94A93EA')return DataSet.fromJson({scenarioId,tables:{Base_DataSet:{
      modelBinding:{modelId:`${scenarioId}catalog`,modelName:'Base_DataSet'},
      columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'Name',type:'string'}],
      views:{default:{},catalog:{autoLoad:false,page:1,pageSize:10}},
    }}})
    if(scenarioId===LowcodeDictionary.editorScenarioId)return DataSet.fromJson({scenarioId,tables:{_Base_DictType:{
      modelBinding:{modelId:`${scenarioId}dictionary`,modelName:'_Base_DictType'},
      columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'Name',type:'string'}],views:{default:{}},
    }}})
    const fields = ['rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'FunName', 'funCode', 'NavigationUrl', 'NavigationImageWxz',
      'MobileUrl', 'NavigationType', 'ChildItemLocation', 'NavigationShowType', 'HorizontalAlignment', 'IsShowAtNav', 'IsShowChildItem',
      'BeginGroup', 'conid', 'conType', 'memo', 'htmlDesc', 'VersionId', 'DifficultyFactor', 'Manhour', 'Number', 'Sum', 'Total',
      'personCharge', 'status']
    const dataSet = DataSet.fromJson({scenarioId, tables: {ProjectToolFile: appConfig.tables.ProjectToolFile, Base_NavigationInfo: {
      modelBinding: {modelId: `${LOWCODE_APPLICATION_CATALOG_FORM_KEY}p000`, modelName: 'Base_NavigationInfo'},
      columns: fields.map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
      views: {default: {autoLoad: false}},
    }}})
    const view = dataSet.getView('Base_NavigationInfo')!
    const rows = ['orders-page-node', 'orders-page-v2-node', 'demo-node'].map(rowid => ({rowid, SysId: projectId,
      prowid: '000000', FunOrderValue: '0', name: rowid, FunName: rowid, conType: 'Navitem',conid:rowid==='orders-page-node'?'scene':''}))
    let failReadback = false
    const result = (matching: typeof rows) => ({
      rows: matching.map(row => {
        const call = previewCalls.get(row.rowid)
        return {...row, NavigationUrl: call?.target ?? `cfg:${row.rowid.replace(/-node$/, '')}`,
          conid: call?.main ?? row.conid, VersionId:savedVersions.get(row.rowid) ?? ''}
      }), total: matching.length,
      assertIdentity: (identity: {scenarioId: string; metaName: string}) => {
        if (identity.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || identity.metaName !== 'Base_NavigationInfo') throw new Error('blueprint identity mismatch')
      },
      rowKey: (row: Readonly<Record<string, unknown>>) => row['rowid'],
      prepareNewRow: (row: Readonly<Record<string, unknown>>) => ({...row, rowid: `new-${Date.now()}`}),
      fieldAccess: (row: unknown, field: string) => {
        const key = typeof row === 'object' && row !== null && 'rowid' in row ? row.rowid : row
        const writable = field === 'VersionId' && previewCalls.get(String(key))?.publish === true
        return {read:'visible' as const,write:writable?'allowed' as const:'denied' as const,
          component:writable?'editable' as const:'readonly' as const,required:false,writeMode:writable?'editable' as const:'readonly' as const}
      },
      readFieldAccess: (_row: Readonly<Record<string, unknown>>, _field: string) => 'visible' as const,
      addActionState: () => 'disabled' as const,
      editActionState: (rowKey: unknown) => previewCalls.get(String(rowKey))?.publish ? 'enabled' as const : 'disabled' as const,
      deleteActionState: () => 'disabled' as const,
      createChildActionState: () => 'disabled' as const,
      viewActionState: () => 'enabled' as const,
    })
    view.bindQueryExecutor({
      queryColumns: current => current.columns,
      executeQuery: async (_current, params) => {
        if (failReadback) {
          failReadback = false
          throw new Error('publication readback interrupted')
        }
        const filter = params.filter as {filters?: Array<{field?: string; value?: unknown}>} | undefined
        const matching = rows.filter(row => row.SysId === projectId && (filter?.filters ?? []).every(condition =>
          condition.field === undefined || String(row[condition.field as keyof typeof row] ?? '') === String(condition.value ?? '')))
        return result(matching)
      },
      save: async command => command.changes.map(change => {
        const changed = change.changes.changed ?? []
        for (const row of changed) {
          const id = String(row['rowid'])
          if (!previewCalls.get(id)?.publish || typeof row['VersionId'] !== 'string') throw new Error('unexpected pointer save')
          if (previewCalls.get(id)?.rejectPointer) throw new DataSpaceApiError(409, 'fixture formal pointer rejection')
          savedVersions.set(id, row['VersionId'])
          if (previewCalls.get(id)?.loseReceipt) throw new Error('publication receipt lost')
          if (previewCalls.get(id)?.failReadback) failReadback = true
        }
        return {metaName:change.identity.metaName, added:[], deleted:[], changed,
          changedFields:changed.map(row=>Object.keys(row)), context:result(rows)}
      }),
    })
    return dataSet
  },
  loadLowcodeScenarioDefinitions: async (workspace: ProjectWorkspace, scenarioId: string, assertCurrent: () => void) => {
    const models = await readModels() ?? [{id: 'orders-model', metaName: 'Orders'}]
    const definitions = Object.fromEntries(Object.entries(metadataConfig.tables).filter(([, table]) => 'resourceId' in table && table.resourceId.startsWith('pagedata:')))
    const dataSet = DataSet.fromJson({scenarioId: metadataConfig.scenarioId, tables: {...definitions, Base_DataModel: {
      modelBinding: {modelId: 'models', modelName: 'Base_DataModel'},
      columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'Name', type: 'string'}, {name: 'dataSetId', type: 'string'}],
      views: {default: {autoLoad: false}},
    }}})
    const catalog = dataSet.getView('Base_DataModel')!
    catalog.queryContext = {dataSpaceId: scenarioId}
    catalog.bindQueryExecutor({
      queryColumns: view => view.columns,
      executeQuery: async () => ({
        rows: models.map((model: {id: string; metaName: string}) => ({rowid: model.id, Name: model.metaName, dataSetId: scenarioId})),
        total: models.length, countReported: true, resultPrimaryKey: 'rowid',
        assertIdentity: () => undefined, rowKey: row => row['rowid'], readFieldAccess: () => 'visible',
        fieldAccess: () => ({read: 'visible', write: 'denied', required: false, component: 'readonly', writeMode: 'readonly'}),
        addActionState: () => 'disabled', editActionState: () => 'disabled', deleteActionState: () => 'disabled',
        createChildActionState: () => 'disabled', viewActionState: () => 'enabled',
      }),
    })
    await catalog.refresh()
    const resource = new ScenarioDefinitionResource({workspace, metadataScenarioId: metadataConfig.scenarioId,
      targetScenarioId: scenarioId, assertCurrent, validate: async () => {}})
    // 关系图只读，另用同一文件资源上的命名编辑视图验证跨视图草稿保护。
    dataSet.getTable('DataResourceRelationDefinition')!.addView('relationEditor').commitMode = 'staged'
    for (const name of Object.keys(definitions)) {
      const table = dataSet.getTable(name)!
      for (const view of table.viewList) {
        view.queryContext = {...view.queryContext, dataSpaceId: scenarioId}
        view.bindQueryExecutor(resource, {resource: {resourceType: 'file', resourceId: table.resourceId!}})
      }
    }
    return dataSet
  },
})

export const createLowcodeHttpMock = () => ({
  lowcodeHttp: {
    get: httpGet,
    post: httpPost,
    put: httpPut,
    requestFull: httpRequestFull,
    clearCache: httpClearCache,
    interceptors: httpInterceptors,
  },
  lowcodeRequestHeaders: () => ({}),
  readLowcodePrincipal: () => null,
  lowcodeApi: {
    session:{get:()=>({enterprise:{id:'ent',shortName:'tenant'},identity:{userId:'user'}})},
    readRequestScope:()=>({token:'scope',headers:{'X-AppId':'homepage'}}),
    readAuthenticatedRequestScope:()=>({token:'fixture-authentication',headers:{}}),
    dataSpace:{design:{readModels}},
    design:{readTextFile: ({fileName}: {fileName: string}) => readPlan(fileName)},
    platform: {captureAuthenticationScope: () => () => true},
  },
})

export const createLowcodePageFilesMock = () => ({
  createLowcodeProjectGateways: () => ({
    pageFiles: {
      saveFileContent: async (pageId: string, fileName: string, content: string) => {await httpPut(`designfile:homepage/${pageId}/${fileName}`, {content})},
      readPageFile: async (command: { pageId: string; fileName: string }) => {
        const response = await httpGet(`designfile:homepage/${command.pageId}/${command.fileName}`)
        return String(response?.content ?? '')
      },
    },
    blueprint: {},
    scenarioViews: {
      readScope:()=> 'scope',
      readText:async(scenarioId:string)=>{const content=(await httpGet(`scenario:${scenarioId}`)).content;return content === null ? null : String(content)},
      writeText:async(scenarioId:string,text:string)=>{await httpPut(`scenario:${scenarioId}`,{content:text})},
      listVersions:async(scenarioId:string)=>[...(scenarioVersions.get(scenarioId)?.keys()??[])].map(version=>({
        version,fileName:`${version}__pagedata.json`,lastModified:null,
      })),
      readVersion:async(scenarioId:string,version:number)=>{
        const text=scenarioVersions.get(scenarioId)?.get(version)
        if(text===undefined)throw new Error('scenario version missing')
        return text
      },
      createVersion:async(command: {scenarioId:string;version:number;text:string;
        onAttempt(attempt: {scenarioId:string;scope:string;version:number;fileName:string;text:string;resourceId:string}):void})=>{
        await beforePublicationSnapshot('pagedata.json')
        command.onAttempt({scenarioId:command.scenarioId,scope:'scope',version:command.version,
          fileName:`${command.version}__pagedata.json`,text:command.text,resourceId:`scenario:${command.scenarioId}`})
        const versions=scenarioVersions.get(command.scenarioId)??new Map<number,string>()
        scenarioCreateCalls.push(`${command.scenarioId}/${command.version}`)
        versions.set(command.version,command.text);scenarioVersions.set(command.scenarioId,versions)
        if (loseScenarioReceipt.delete(command.scenarioId)) throw new Error('scenario snapshot receipt lost')
        return {version:command.version,fileName:`${command.version}__pagedata.json`,lastModified:null}
      },
    },
    projectReferences: {
      listProjects: async () => [],
      loadProjectBlueprint: async () => ({ title: 'Test Project', children: [] }),
    },
  }),
  createPageToolFilesIo: () => ({
    list:async()=>['rule.json','script.js','style.css'],
    read:async(appId:string,pageId:string,fileName:string)=>{
      if(fileName==='publication-manifest.json')return designWorking.get(`${appId}/${pageId}/${fileName}`)??null
      const result=await httpGet(`designfile:${appId}/${pageId}/${fileName}`)
      return result?.content===undefined?null:String(result.content)
    },
    upload:async(command:{appId:string;pageId:string;fileName:string;text:string})=>{
      if(command.fileName==='publication-manifest.json'){
        designWorking.set(`${command.appId}/${command.pageId}/${command.fileName}`,command.text)
        return
      }
      try {await httpPut(`designfile:${command.appId}/${command.pageId}/${command.fileName}`,{content:command.text})}
      catch(error) {
        if(error instanceof Error) {error.name='RequestError';Object.assign(error,{config:{url:`/api/File/UploadFile`}})}
        throw error
      }
    },
    restoreWorkingFile:async(command:{appId:string;pageId:string;fileName:string;text:string})=>
      httpPut(`designfile:${command.appId}/${command.pageId}/${command.fileName}`,{content:command.text}),
    listVersions:async({appId,pageId,customPath,fileName}:{appId:string;pageId?:string;customPath:string;fileName:string})=>{
      await beforePublicationSnapshot(fileName)
      return [...designVersions.entries()].filter(([key])=>key.startsWith(`${appId}/${pageId??customPath}/versions/${fileName}/`)).map(([key])=>({
        version:Number(key.split('/').at(-1)),fileName:`${key.split('/').at(-1)}__${fileName}`,lastModified:null,
      }))},
    uploadVersion:async({appId,customPath,fileName,version,text}:{appId:string;customPath:string;fileName:string;version:number;text:string})=>{
      designVersions.set(`${appId}/${customPath}/versions/${fileName}/${version}`,text)
    },
    readVersion:async({appId,customPath,fileName,version}:{appId:string;customPath:string;fileName:string;version:number})=>{
      await beforePublicationVersionRead(fileName)
      return designVersions.get(`${appId}/${customPath}/versions/${fileName}/${version}`)??null
    },
    remove:async()=>{},
  }),
})

export const fixtureText=(pageSize:number)=>JSON.stringify({scenarioId:'scene',tables:{Orders:{modelBinding:{modelId:'orders-model',modelName:'Orders'},views:{default:{pageSize},detail:{}}}}})
export function sceneNode():ProjectBlueprintTreeNodeData{return {nodeId:'orders-page-node',parentNodeId:'homepage_root',projectId:'homepage',kind:'page',capability:{name:'Orders'},navigation:{title:'Orders',target:'cfg:orders-page',order:0,publishInMenu:true,showChildren:true,beginGroup:false},dataSpace:{scenarioId:'scene',models:[{metaName:'Orders'}]},source:{}}}
export async function selectPreviewNode(state:ReturnType<typeof createDevStateWithConfigPages>,target?:string,publish=false):Promise<void>{
 const node=sceneNode();delete node.dataSpace
 if(target)node.navigation!.target=target
 previewCalls.set(node.nodeId, {target:node.navigation!.target!,main:'',publish})
 state.project.replaceBlueprintChildren([node]);await state.selectNode(node)
}

export function scenario(scenarioId: string) {
 return DataSet.fromJson({scenarioId, tables:{Internal:{
  modelBinding:{modelId:'orders-model', modelName:'Orders'},
  columns:[{name:'id', type:'string', isPrimaryKey:true}], views:{default:{}},
 }}})
}

export function configurePagedataAssembly() {
 const assembled: DataSet[] = []
 previewLoad.mockImplementation(async ({scenarioId}: {scenarioId: string}) => {
  const dataSet = scenario(scenarioId)
  assembled.push(dataSet)
  return {dataSet}
 })
 return assembled
}

export function configurePublicationSources(kind: string) {
 const createPlan = (scenarioId: string) => buildRuntimeDataSetPlanText({
  scenarioId, space:{rowid:scenarioId, Name:scenarioId, Type:'数据源'},
  models:[{rowid:'orders-model', Name:'Orders', Type:'数据库表', OutputType:'Table', IsBusiness:1, IsBusinessMain:1}],
  fields:[{rowid:'orders-id', dataModelId:'orders-model', type:'dataModel', Name:'id', FieldType:'varchar', IsOutput:1, IsPKey:1}],
  relations:[], scenarioConfig:{scenarioId, tables:{Orders:{
   modelBinding:{modelId:'orders-model', modelName:'Orders'}, views:{default:{}},
  }}},
 })
 const sources = new Map([['scene', createPlan('scene')], ['extra', createPlan('extra')]])
 if (kind === 'Dataset Plan') readPlan.mockImplementation(async (fileName: string) => sources.get(fileName.replace('.dataset.json', '')))
 const assembled = configurePagedataAssembly()
 assemblePlan.mockImplementation(async ({scenarioId}: {scenarioId: string}) => {
  const dataSet = scenario(scenarioId)
  assembled.push(dataSet)
  return dataSet
 })
 return {assembled, sources}
}

/** 仅发布套件模拟运行入口的会话和已保存蓝图，不从设计工作稿推断版本。 */
export const createPublicationRuntimeMock = async (importOriginal: ImportOriginal) => ({
  ...await createRuntimeMock(importOriginal),
  readLowcodeExecutionProject: () => ({projectId:'homepage',assertCurrent:()=>{}}),
  readLowcodeSavedBlueprintNode: async ({nodeId}:{nodeId:string}) => {
    const node = sceneNode()
    if (node.nodeId !== nodeId) return undefined
    node.navigation!.target = 'cfg:orders-page?additionalScenarioIds=extra'
    node.source = {VersionId:savedVersions.get(nodeId)}
    return node
  },
})

export function createPublicationHttpMock() {
  const http = createLowcodeHttpMock()
  return {...http, lowcodeApi:{
    ...http.lowcodeApi,session:{...http.lowcodeApi.session,isAuthenticated:()=>true},
    application:{get:()=>({application:{id:'homepage'},navigationRootId:'homepage_root'})},
  }}
}
