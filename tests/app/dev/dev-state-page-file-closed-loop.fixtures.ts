import {vi} from 'vitest'
import type {AiRunBeforeFunctionCall, AiRunTraceSink} from '@spark-appworks/spark-app'
import {DataSet, DataViewSaveNotAppliedError, type DataRow} from '@spark-appworks/spark-data'
import type {ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData} from '@spark-appworks/spark-project-model'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import applicationPageData from '../../../config/pages/application/project-blueprint/pagedata.json'
import { registerAllRenderers } from '@spark-appworks/spark-component'
registerAllRenderers()

// Shared fixture for the DevState workspace suites. Each test file registers its own hoisted mocks.
type ImportOriginal = <T = unknown>() => Promise<T>

export const httpFns = {
  request: vi.fn(),
  get: vi.fn(),
  requestFull: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
  clearCache: vi.fn(),
  scopeToken: 'fixture-token',
  fileTenant: '',
  executionProjectId: 'APP-A',
  interceptors: {
    request: { use: vi.fn() },
    response: { use: vi.fn() },
  },
}

type PageFileKey = {pageId: string; fileName: string}
type PageFileWrite = PageFileKey & {text: string}
const legacyReads: PageFileKey[] = []

export const pageFiles = {
  files: new Map<string, string>(),
  readFailures: 0,
  legacyReads,
  upload: vi.fn(async (command: PageFileWrite) => {
    pageFiles.files.set(`${command.pageId}/${command.fileName}`, command.text)
  }),
  restoreWorkingFile: vi.fn(async (command: PageFileWrite) => {
    pageFiles.files.set(`${command.pageId}/${command.fileName}`, command.text)
  }),
  remove: vi.fn(async (_app: string, page: string, name: string) => {
    pageFiles.files.delete(`${page}/${name}`)
  }),
}

export const fileTransportHooks: {
  leaseRead: ((page: string, name: string) => Promise<string | null> | undefined) | undefined
  archiveUpload: ((pageId: string, basename: string) => void | Promise<void>) | undefined
} = {leaseRead: undefined, archiveUpload: undefined}

export const pageDesignAiRun={run:vi.fn(async(_command: {trace: AiRunTraceSink; beforeFunctionCall?: AiRunBeforeFunctionCall; onAbort?: (reason: string) => void}): Promise<'completed' | 'aborted'> => 'completed')}

export const navTreeState: {tree: ProjectBlueprintTreeData | null} = {
  tree: null,
}
export const blueprintRuntime = {load:vi.fn()}
export const blueprintRuntimeTrees = new Map<string,ProjectBlueprintTreeData>()
export const DATA_SPACE_CATALOG_SCENARIO_ID='90A82E287930A234FEC3E687C94A93EA'
export function createDataSpaceCatalogRuntimeDataSet(candidates?: readonly DataRow[]){
  const dataSet = DataSet.fromJson({scenarioId:DATA_SPACE_CATALOG_SCENARIO_ID,tables:{Base_DataSet:{
    modelBinding:{modelId:`${DATA_SPACE_CATALOG_SCENARIO_ID}catalog`,modelName:'Base_DataSet'},
    columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'Name',type:'string'}],
    views:{default:{},catalog:{autoLoad:false,page:1,pageSize:10}},
  }}})
  if (candidates) dataSet.getView('Base_DataSet','catalog')?.bindQueryExecutor({executeQuery: async (_target, params) => {
    const filter = params.filter
    const keys: readonly unknown[] | undefined = filter && 'field' in filter && filter.field === 'rowid' && filter.operator === 'in' && Array.isArray(filter.value)
      ? filter.value : undefined
    const selected = keys ? candidates.filter(row => keys.includes(row['rowid'])) : [...candidates]
    return {rows: selected, total: selected.length, countReported: true, resultPrimaryKey: 'rowid',
      assertIdentity: () => undefined, rowKey: row => row['rowid'], readFieldAccess: () => 'visible',
      fieldAccess: () => ({read: 'visible', write: 'denied', required: false, component: 'readonly', writeMode: 'readonly'}),
      addActionState: () => 'disabled', editActionState: () => 'disabled', deleteActionState: () => 'disabled',
      createChildActionState: () => 'disabled', viewActionState: () => 'enabled'}
  }})
  return dataSet
}
function createDictionaryRuntimeDataSet(scenarioId: string){
  return DataSet.fromJson({scenarioId,tables:{_Base_DictType:{
    modelBinding:{modelId:`${scenarioId}dictionary`,modelName:'_Base_DictType'},
    columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'Name',type:'string'}],views:{default:{}},
  }}})
}
export function mockBlueprintScenarioFixture(dataSet:DataSet,reopenedDataSet?:()=>DataSet):void{
  let firstBlueprintLoad=true
  blueprintRuntime.load.mockImplementation(async ({scenarioId}:{scenarioId:string})=>{
    if(scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID)return createDataSpaceCatalogRuntimeDataSet()
    if(firstBlueprintLoad){firstBlueprintLoad=false;return dataSet}
    return reopenedDataSet?.()??dataSet
  })
}

export const pageDesignWorkflow={activate:vi.fn(async(options:{host:unknown})=>options.host)}

export const createDataSpaceRuntimeMock = async (importOriginal: ImportOriginal) => ({
  ...await importOriginal<typeof import('@/platform-adapters/data-space/runtime')>(),
  loadLowcodeRuntimeScenario:blueprintRuntime.load,
})

export const createPageDesignWorkflowMock = async (importOriginal: ImportOriginal) => ({
  ...await importOriginal<typeof import('@/services/ai/agent-workflow-bindings')>(),
  activatePageDesignAgentWorkflow:async (options: {host: unknown}) => ({
    host: await pageDesignWorkflow.activate(options), source: {directoryKey: 'pages', workflowId: 'page', designId: 'page', designSchema: 1, sha256: 'page-original'},
  }),
})

export const createSparkAppMock = async () => {
  const {NativePageRuntimeSession} = await import('../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession,
  useNav: vi.fn(() => undefined),
  noopTraceSink: {
    appendUserMessage:vi.fn(),appendEvent:vi.fn(),appendDelta:vi.fn(),appendReasoning:vi.fn(),appendToolCall:vi.fn(),
    appendError:vi.fn(),markAborted:vi.fn(),finish:vi.fn(),reset:vi.fn(),
  },
  getNavTree: vi.fn(() => navTreeState.tree),
  refreshRoutes: vi.fn(async () => {
    if (navTreeState.tree) return navTreeState.tree
    throw new Error('refreshRoutes: no nav tree')
  }),
  createAiRunAdapter: vi.fn(() => ({
    isRunning: vi.fn(() => false),
    abort: vi.fn(),
    run: pageDesignAiRun.run,
    subscribe: vi.fn(() => () => {}),
    snapshot: vi.fn(() => ({
      trace: { messages: [], entries: [], toolCalls: [] },
      agUiEvents: [],
      timeline: [],
    })),
  })),
  createAiToolApprovalBridge: (await vi.importActual<typeof import('@spark-appworks/spark-app')>('@spark-appworks/spark-app')).createAiToolApprovalBridge,
  }
}

export const createLowcodeHttpMock = () => ({
  lowcodeHttp: httpFns,
  lowcodeRequestHeaders: () => ({}),
  readLowcodePrincipal: () => null,
  lowcodeApi: {
    session: {get: () => null},
    readRequestScope: () => ({token:httpFns.scopeToken,headers:{'X-AppId':httpFns.executionProjectId,...(httpFns.fileTenant?{'tenant-id':httpFns.fileTenant}:{})}}),
    readAuthenticatedRequestScope: () => ({token: httpFns.scopeToken, headers: {'X-AppId': httpFns.executionProjectId}}),
    platform: {captureAuthenticationScope: () => {
      const token = httpFns.scopeToken
      return () => token === httpFns.scopeToken
    }},
  },
})

export const createProjectGatewaysMock = () => ({
  createLowcodeProjectGateways: (projectId: string) => {
    const pageFileKey = `designfile:${projectId}`
    return {
      pageFiles: {
        readPageFile: async (command: { pageId: string; fileName: string }) => {
          pageFiles.legacyReads.push(command)
          const stored=pageFiles.files.get(`${command.pageId}/${command.fileName}`)
          if(stored!==undefined)return stored
          const response = await httpFns.get(`${pageFileKey}/${command.pageId}/${command.fileName}`)
          return String(response?.content ?? '')
        },
        saveFileContent: async (pageId: string, fileName: string, content: string) => {
          await httpFns.put(`${pageFileKey}/${pageId}/${fileName}`, { content })
        },
        listVersions: async (pageId: string, fileName: string) => {
          const rows = await httpFns.get(`${pageFileKey}/${pageId}/${fileName}/versions`)
          return Array.isArray(rows) ? rows : []
        },
      },
      blueprint: {},
      projectReferences: {
        listProjects: async () => [],
        loadProjectBlueprint: async () => ({ children: [] }),
      },
    }
  },
})

export const createFileTransportMock = () => ({
  createPageToolFilesIo: (_projectId: string) => ({
    list:async(_app:string,page:string)=>[...pageFiles.files.keys()].filter(key=>key.startsWith(`${page}/`)).map(key=>key.slice(page.length+1)),
    read: async (_app: string, page: string, name: string) => {
      const pending = fileTransportHooks.leaseRead?.(page, name)
      if (pending) return pending
      if (pageFiles.readFailures > 0) {
        pageFiles.readFailures--
        throw Object.assign(new Error('accepted upload readback unavailable'), {status: 503, response: {status: 503}})
      }
      return pageFiles.files.get(`${page}/${name}`) ?? null
    },
    upload:pageFiles.upload,restoreWorkingFile:pageFiles.restoreWorkingFile,remove:pageFiles.remove,
    listVersions:async({customPath,fileName}:{customPath:string;fileName:string})=>{
      const page=customPath.split('/').at(-1)??''
      return [...pageFiles.files.keys()].flatMap(key=>{
        const name=key.slice(page.length+1)
        const separator=name.indexOf('__'),versionText=name.slice(0,separator)
        return key.startsWith(`${page}/`)&&separator>0&&name.slice(separator+2)===fileName&&/^\d+$/.test(versionText)
          ?[{version:Number(versionText),fileName:name,lastModified:null}]:[]
      })
    },
    uploadVersion:async({customPath,fileName,version,text}:{customPath:string;fileName:string;version:number;text:string})=>{
      const page=customPath.split('/').at(-1)??'',basename=`${version}__${fileName}`
      pageFiles.files.set(`${page}/${basename}`,text)
      await fileTransportHooks.archiveUpload?.(page,basename)
    },
    readVersion:async({customPath,fileName,version}:{customPath:string;fileName:string;version:number})=>{
      const page=customPath.split('/').at(-1)??'';return pageFiles.files.get(`${page}/${version}__${fileName}`)??null
    },
  }),
})

export function node(nodeId:string,title:string,target:string,projectId='homepage',description=''):ProjectBlueprintTreeNodeData { return {nodeId,parentNodeId:`${projectId}_root`,projectId,kind:'page',capability:{name:title,description},navigation:{title,target,icon:'Document',order:0,publishInMenu:true,showChildren:true,beginGroup:false},source:{}} }
export function blueprintRoot(children:ProjectBlueprintTreeNodeData[],projectId='homepage'):ProjectBlueprintTreeData { return {nodeId:`${projectId}_root`,parentNodeId:'',projectId,kind:'module',capability:{name:projectId},navigation:{title:projectId,order:0,publishInMenu:true,showChildren:true,beginGroup:false},source:{},children} }

export function createBlueprintRuntimeDataSet(projectId:string,root:ProjectBlueprintTreeData={...blueprintRoot([
  {...node('CHILD-A','Child','',projectId),capability:{name:'Child',code:'CHILD-CODE'}},
],projectId),nodeId:'ROOT-A'},access:{sharedRows?:DataRow[];initialRows?:readonly DataRow[];hiddenFields?:string[];readonlyFields?:string[];requiredFields?:string[];addAllowed?:boolean;childAllowed?:boolean;deleteAllowed?:boolean;explicitIdentity?:boolean;identityField?:'rowid'|'alternateKey'}={},unknownSave=false,knownSaveFailure=false,additionalUnknownReceipts=0,applyUnknownReceipt:boolean|number=true){
  const identityField=access.identityField??'rowid'
  const fields=['rowid','SysId','prowid','FunOrderValue','name','FunName','funCode','NavigationUrl','NavigationImageWxz','MobileUrl',
    'NavigationType','ChildItemLocation','NavigationShowType','HorizontalAlignment','IsShowAtNav','IsShowChildItem','BeginGroup',
    'conid','conType','memo','htmlDesc','VersionId','DifficultyFactor','Manhour','Number','Sum','Total','personCharge','status',
    ...(identityField==='alternateKey'?['alternateKey']:[])]
  const rows:Array<Record<string,unknown>>=access.sharedRows??[]
  const collect=(item:ProjectBlueprintTreeNodeData,parentId:string,order:number):void=>{
    rows.push({rowid:item.nodeId,...(identityField==='alternateKey'?{alternateKey:item.nodeId}:{}),SysId:projectId,prowid:parentId,FunOrderValue:item.navigation?.order??order,
      name:item.capability.name,FunName:item.navigation?.title??'',funCode:item.capability.code??'',conType:item.kind,
      NavigationUrl:item.navigation?.target??'',NavigationImageWxz:item.navigation?.icon??'',MobileUrl:item.navigation?.mobileTarget??'',
      NavigationType:item.navigation?.openMode??'',ChildItemLocation:item.navigation?.placement??'',NavigationShowType:item.navigation?.displayMode??'',
      HorizontalAlignment:item.navigation?.horizontalAlignment??'',IsShowAtNav:item.navigation?.publishInMenu?1:0,
      IsShowChildItem:item.navigation?.showChildren?1:0,BeginGroup:item.navigation?.beginGroup?1:0,
      conid:item.dataSpace?.scenarioId??'',memo:item.capability.description??'',htmlDesc:item.prototype?.htmlDescription??'',VersionId:'',
      DifficultyFactor:0,Manhour:0,Number:0,Sum:0,Total:0,personCharge:item.capability.ownerId??'',status:item.capability.deliveryStatus??''})
    item.children?.forEach((child,index)=>collect(child,item.nodeId,index))
  }
  if (access.initialRows) rows.push(...access.initialRows.map(row => ({...row})))
  else if(!access.sharedRows)collect(root,'000000',0)
  const tables:Record<string,unknown>={ProjectToolFile:applicationPageData.tables.ProjectToolFile,Base_NavigationInfo:{
    modelBinding:{modelId:`${LOWCODE_APPLICATION_CATALOG_FORM_KEY}p000`,modelName:'Base_NavigationInfo'},
    columns:fields.map(name=>({name,type:'string',isPrimaryKey:name===identityField,...(access.requiredFields?.includes(name)?{required:true}:{})})),views:{default:{autoLoad:false}},
  }}
  const dataSet=DataSet.fromJson({scenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY,tables})
  let allPagesRequested=false
  let queryCount=0
  const hiddenFields=new Set(access.hiddenFields??[]),readonlyFields=new Set(access.readonlyFields??[])
  const view=dataSet.getView('Base_NavigationInfo')!
  const result=(selected:Record<string,unknown>[])=>({
    rows:access.sharedRows?selected.map(row=>({...row})):selected,total:selected.length,countReported:true,resultPrimaryKey:identityField,
    assertIdentity(identity:{scenarioId:string;metaName:string}){if(identity.scenarioId!==LOWCODE_APPLICATION_CATALOG_FORM_KEY||identity.metaName!=='Base_NavigationInfo')throw new Error('blueprint identity mismatch')},
    rowKey:(row:Readonly<Record<string,unknown>>)=>row[identityField],
    prepareNewRow:(row:Readonly<Record<string,unknown>>)=>({...row,rowid:crypto.randomUUID()}),
    ...(access.explicitIdentity===false?{}:{prepareNewRowWithIdentity:(row:Readonly<Record<string,unknown>>,identity:{field:string;value:string|number})=>({...row,[identity.field]:identity.value})}),
    isFieldReadOnly:(field:string)=>readonlyFields.has(field),
    fieldAccess:(key:unknown,field:string)=>selected.some(row=>row[identityField]===key&&Object.hasOwn(row,field))&&!hiddenFields.has(field)
      ? {read:'visible' as const,write:readonlyFields.has(field)?'denied' as const:'allowed' as const,component:readonlyFields.has(field)?'readonly' as const:'editable' as const,required:false,writeMode:readonlyFields.has(field)?'readonly' as const:'editable' as const}
      : {read:'invisible' as const,write:'denied' as const,component:'hidden' as const,required:false,writeMode:'readonly' as const},
    readFieldAccess:(row:Readonly<Record<string,unknown>>,field:string)=>Object.hasOwn(row,field)&&!hiddenFields.has(field)?'visible' as const:'invisible' as const,
    addActionState:()=>(access.addAllowed?'enabled':'disabled') as 'enabled'|'disabled',editActionState:()=>'enabled' as const,deleteActionState:()=>(access.deleteAllowed?'enabled':'disabled') as 'enabled'|'disabled',
    createChildActionState:()=>(access.childAllowed?'enabled':'disabled') as 'enabled'|'disabled',viewActionState:()=>'enabled' as const,
  })
  type SaveCommand=Parameters<NonNullable<Parameters<typeof view.bindQueryExecutor>[0]['save']>>[0]
  let writeCount = 0
  let unknownReceipt=false
  let unknownReceiptsRemaining=(unknownSave?1:0)+additionalUnknownReceipts
  let knownFailurePending=knownSaveFailure
  const save=vi.fn(async(command:SaveCommand)=>{
    const verifying = unknownReceipt
    if(unknownReceipt){
      const requested=command.changes.flatMap(change=>[
        ...(change.changes.added??[]).map(row=>({kind:'added' as const,row})),
        ...(change.changes.changed??[]).map(row=>({kind:'changed' as const,row})),
        ...(change.changes.deleted??[]).map(row=>({kind:'deleted' as const,row})),
      ])
      const outcomes=requested.map(item=>{
        const existing=rows.find(row=>row['rowid']===item.row['rowid']&&row['SysId']===projectId)
        if(item.kind==='deleted')return existing===undefined?'applied':'absent'
        if(existing===undefined)return 'absent'
        return Object.entries(item.row).every(([field,value])=>existing[field]===value)?'applied':'unknown'
      })
      if(outcomes.every(outcome=>outcome==='applied'))unknownReceipt=false
      else if(outcomes.every(outcome=>outcome==='absent')){unknownReceipt=false;throw new DataViewSaveNotAppliedError(command.changes,'SPARK_SAVE_NOT_APPLIED: verified absent')}
      else throw new Error('SPARK_SAVE_UNVERIFIABLE: partial save remains unknown')
    }
    if(knownFailurePending){knownFailurePending=false;throw new Error('explicit save rejection')}
    const loseReceipt=!verifying && unknownReceiptsRemaining>0
    if(loseReceipt)unknownReceiptsRemaining--
    const receipts=command.changes.map(change=>{
    const added=[...(change.changes.added??[])]
    const changed=[...(change.changes.changed??[])]
    const deleted=[...(change.changes.deleted??[])]
    if(!verifying && (!loseReceipt||applyUnknownReceipt)){
      writeCount++
      const acceptedAdds=loseReceipt&&typeof applyUnknownReceipt==='number'?added.slice(0,applyUnknownReceipt):added
      for(const row of acceptedAdds)if(!rows.some(existing=>existing['rowid']===row['rowid']))rows.push({...row})
      for(const patch of changed){const current=rows.find(row=>row['rowid']===patch['rowid']);if(current)Object.assign(current,patch)}
      for(const removed of deleted){const index=rows.findIndex(row=>row['rowid']===removed['rowid']&&row['SysId']===projectId);if(index>=0)rows.splice(index,1)}
    }
    if(access.sharedRows)changed.reverse()
    return {metaName:change.identity.metaName,added,changed,deleted,changedFields:changed.map(row=>Object.keys(row)),context:result(rows.filter(row=>row['SysId']===projectId))}
    })
    if(loseReceipt){unknownReceipt=true;throw new Error('transport timeout')}
    unknownReceipt=false
    return receipts
  })
  view.bindQueryExecutor({
    queryColumns:current=>current.columns,
    executeQuery:async(current,params)=>{
      queryCount++
      allPagesRequested=params.allPages===true
      const matches=(row:Record<string,unknown>,filter:unknown):boolean=>{
        if(filter===null||typeof filter!=='object')return true
        const condition=filter as Record<string,unknown>
        if(Array.isArray(condition['filters']))return condition['filters'].every(item=>matches(row,item))
        const field=condition['field'],value=condition['value']
        if(typeof field!=='string')return true
        if(condition['operator']==='eq')return String(row[field]??'')===String(value??'')
        if(condition['operator']==='in')return Array.isArray(value)&&value.some(item=>String(item??'')===String(row[field]??''))
        return true
      }
      const selected=rows.filter(row=>row['SysId']===projectId&&matches(row,params.filter))
      return result(selected)
    },
    save,hasUnconfirmedSave:()=>unknownReceipt,
  })
  return {dataSet, readWriteCount: () => writeCount, snapshotRows: () => rows.map(row => ({...row})), readAllPages:()=>allPagesRequested,readQueryCount:()=>queryCount,save,
    attachNode:(item:ProjectBlueprintTreeNodeData)=>collect(item,item.parentNodeId,0)}
}

async function requestFullFromGet(config: { url: string }): Promise<Record<string, unknown>> {
  try {
    const data = await httpFns.get(config.url)
    const content = data !== null && typeof data === 'object'
      ? Object.getOwnPropertyDescriptor(data, 'content')?.value
      : ''
    return {
      data: {
        protocolVersion: 4,
        ok: true,
        data: {
          content: String(content ?? ''),
          timestamp: '1',
        },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
    }
  } catch (error) {
    if (
      isErrorLike(error) &&
      error.status === undefined &&
      typeof error.response?.status === 'number'
    ) {
      error.status = error.response.status
    }
    throw error
  }
}

function isErrorLike(value: unknown): value is { status?: unknown; response?: { status?: unknown } } {
  return value !== null && typeof value === 'object'
}

export async function resetDevStatePageFileFixture() {
  const [{isolateAppProjectWorkspaceForTest}, {LowcodeDictionary}] = await Promise.all([
    import('./dev-state-test-fixture'),
    import('@/platform-adapters/resources/structured-config/dictionary/resource'),
  ])
  isolateAppProjectWorkspaceForTest()
  vi.clearAllMocks()
  pageDesignAiRun.run.mockReset()
  pageDesignAiRun.run.mockImplementation(async ()=>'completed')
  pageDesignWorkflow.activate.mockReset()
  pageDesignWorkflow.activate.mockImplementation(async options=>options.host)
  httpFns.scopeToken='fixture-token'
  httpFns.fileTenant=''
  httpFns.executionProjectId='APP-A'
  pageFiles.files.clear()
  pageFiles.readFailures=0
  pageFiles.legacyReads.length=0
  httpFns.request.mockReset()
  httpFns.requestFull.mockImplementation(requestFullFromGet)
  httpFns.clearCache.mockImplementation(() => undefined)
  httpFns.interceptors.request.use.mockImplementation(() => () => undefined)
  httpFns.interceptors.response.use.mockImplementation(() => () => undefined)
  blueprintRuntime.load.mockReset()
  blueprintRuntimeTrees.clear()
  blueprintRuntime.load.mockImplementation(async ({projectId,scenarioId}:{projectId:string;scenarioId:string})=>
    scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID?createDataSpaceCatalogRuntimeDataSet():createBlueprintRuntimeDataSet(projectId,blueprintRuntimeTrees.get(projectId)).dataSet)
  vi.spyOn(LowcodeDictionary,'loadEditor').mockImplementation(async()=>({dataSet:createDictionaryRuntimeDataSet(LowcodeDictionary.editorScenarioId)}))
}

/** 蓝图重开时按正式页面文件名返回初始正文。 */
export function pageFileResponse(url: string): Record<string, unknown> {
  if (url.endsWith('/rule.json')) return { content: '[]' }
  if (url.endsWith('/pagedata.json')) return { content: '{"dataSetName":"TestDS","tables":{}}' }
  if (url.endsWith('/script.js')) return { content: 'console.log("restored")' }
  if (url.endsWith('/style.css')) return { content: '.restored { color: red; }' }
  return { content: '' }
}

/** 建立可反复装配的单页 AI 工作区，每次重开使用独立数据集。 */
export function createAiPageBlueprint() {
  const pageNode=node('demo-node','Demo','cfg:demo','APP-A','AI planning')
  pageNode.source={implGate:'open',upstreamContractsSatisfied:true}
  const root=blueprintRoot([pageNode],'APP-A')
  blueprintRuntimeTrees.set('APP-A',root)
  const fixture=createBlueprintRuntimeDataSet('APP-A',root)
  mockBlueprintScenarioFixture(fixture.dataSet,()=>createBlueprintRuntimeDataSet('APP-A',root).dataSet)
  return root
}
