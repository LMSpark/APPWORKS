import {DataSet} from '@spark-appworks/spark-data'
import {binding,businessPage,makeBusinessData,menuGrant,orderRegistration,permitted,publishedBusinessButton} from '../../runtime/business-file.fixture'
import {captureExcelImportHistory} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {defineComponent,h} from 'vue'
import ElementPlus from 'element-plus'
import {DataViewEntityPickerDialog, RendererTable, RendererDialog, RendererButton, RendererForm, RendererFilter, RendererFilterExpression, FieldText, FieldSelect, FieldRadio, FieldCheckboxGroup, Spark, SparkPageRenderer, registerAllRenderers,PAGE_SERVICE,useSparkComponent,type PageServiceCapability} from '@spark-appworks/spark-component'
import {DataViewFilter,DataViewFilterCodec} from '@spark-appworks/spark-data'
import {AiTurnDraftRunner} from '@spark-appworks/spark-ai/agent'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import Workflow from '@/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue'
import WorkflowTrigger from '@/views/features/data-platform/structured-config/workflow-definition/ui/workflow-trigger-table-dialog.vue'
import {LowcodeWorkflowDefinition} from '@/platform-adapters/resources/structured-config/workflow-definition/resource'
vi.mock('@/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-design-page.vue',()=>({default:{name:'WorkflowEditorStub',props:['rowid'],data:()=>({hasPending:false,busy:false,unconfirmed:false}),methods:{discardChanges(this:{hasPending:boolean}){this.hasPending=false;return true}},template:'<div>workflow-editor</div>'}}))
import Excel from '@/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue'
import {LowcodeExcelImport} from '@/platform-adapters/resources/semi-structured/excel-import/resource'
import Pdf from '@/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue'
import {buildFormalModels} from './structured-config-catalog.fixture'
import {WORKFLOW, EXCEL, PDF, topicModels, topicTexts,workflowOrderDefinition,workflowEventRecords} from './formal-topic.fixture'
import workflowCatalog from '../../../../../config/pages/structured-config/workflow-catalog/pagedata.json'
import {createTestPageService,withTestPageService} from '../../../../support/helpers/page-service-host'
import type {HttpResponse,RequestConfig} from '@spark-appworks/spark-utils'
vi.mock('@/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue', () => ({default: {name:'ExcelEditorStub',props:['schemeRowid'],template:'<div data-excel-editor>{{schemeRowid}}</div>'}}))
vi.mock('@spark-appworks/spark-app', async () => {
  const {NativePageRuntimeSession} = await import('../../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession, useSystemPageDirtySource: () => {}}
})
const state = vi.hoisted(() => ({logColumn:'lingma_sys_task_id',instanceSource:{sourceId:'DB',sourceTableId:'RUNS'},statusFieldId:'status',http: undefined as unknown as ApiBackend, runtime: undefined as unknown as DataSpaceRuntimeApi,appId:'D99A1DCE9894698799101EFD70F8FC76'}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readText: async (id: string) => topicTexts[id] ?? null}}),
}))
vi.mock('@/platform-adapters/lowcode-http', () => {
 const module = {
  lowcodeDesignFileUpload: async () => {throw new Error('unexpected upload')},
  lowcodeApi: {session:{get:()=>({identity:{userId:'U'},enterprise:{id:'tenant',shortName:'enterprise'}})},application:{get:()=>null},readAuthenticatedRequestScope:()=>({token:'catalog',headers:{'tenant-id':'tenant'}}),readRequestScope: () => ({token: `scope:${state.appId}`, headers: {'X-AppId': state.appId,'tenant-id':'tenant'}}), dataSpace: {
    get runtime() {return state.runtime}, design: {
      readSpaceDefinition: async ({dataSpaceId}: {dataSpaceId: string}) => ({dataSpaceId, name: 'formal topic'}),
      readModel:async()=>{
        const model=orderRegistration()
        model.fields[1]!.name=state.logColumn
        return model
      },
      readTableModel:async({sourceName}:{sourceName:string})=>{
        if (sourceName==='Base_AppAndSource_Relation') {
          const fields=['rowid','sysid','conid','conName']
          return {...buildFormalModels({[sourceName]:fields})[0]!,sourceTableId:'Relations'}
        }
        if (sourceName==='Orders') return {id:'M1',name:'Order',sourceName,sourceTableId:'T1',sourceId:'D1',primaryKey:'orderId',
          fields:[{id:'F',modelId:'M1',primaryKey:true,output:true,canonicalName:'orderId',name:'order_id'},
            {id:'F2',modelId:'M1',primaryKey:false,output:true,canonicalName:'sourceLog',name:'source_log'},
            {id:'F5',modelId:'M1',primaryKey:false,output:true,canonicalName:'receipt',name:'start_execution'}]}
        if(sourceName==='Base_WorkflowDefinition'){
          const model=topicModels(WORKFLOW).find(entry=>entry.name===sourceName)!
          return {...model,sourceTableId:'WF',fields:model.fields.map(field=>field.primaryKey?{...field,name:'row_id'}:field)}
        }
        if(sourceName==='Base_CodeDesign'){
          const fields=['rowid','AppID','BusTableRowid','BusTableName','KeyFields','SaveCodeField']
          return {...buildFormalModels({[sourceName]:fields})[0]!,sourceTableId:'RULES'}
        }
        if(sourceName==='Base_CodeAndBusInfo'){
          const model=buildFormalModels({[sourceName]:['rowid','CodeDesignId','BusRowid','Creator','UesCode']})[0]!
          return {...model,sourceTableId:'CODES',fields:model.fields.map(field=>field.primaryKey?{...field,name:'row_id'}:field)}
        }
        if(sourceName==='Base_ImportData_log'||sourceName==='Base_ImportData_log_table'){
          const fields=sourceName==='Base_ImportData_log'
            ? ['rowid','batch_id','type','import_status','uploadFileName']
            : ['rowid','log_id','db_name','table_name','row_count']
          return {...buildFormalModels({[sourceName]:fields})[0]!,sourceTableId:`${sourceName}-register`}
        }
        if(sourceName==='Base_WorkflowNodeDefinition'){
          return {...buildFormalModels({[sourceName]:['rowid','workflow_id','position_type']})[0]!,sourceTableId:'NODES'}
        }
        const fields=sourceName==='Base_Workflow_Instance'?['rowid','workflow_id','status']:['rowid','workflow_instance_id','node_id','status','error_message','retry_count','output_params','input_params']
        const model = buildFormalModels({[sourceName]:fields})[0]!
        if(sourceName==='Base_Workflow_Instance'){
          return {...model,...state.instanceSource,fields:model.fields.map(field=>field.name==='status'?{...field,id:state.statusFieldId}:field)}
        }
        return {...model,sourceId:'NODE-DB',sourceTableId:'STEPS'}
      },
      readModelBatch: async ({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) => topicModels(dataSpaceId).filter(model => metaNames.includes(model.metaName)),
      readRelations: async () => [],
    },
  }},
 }
 return {...module,get lowcodeHttp(){return state.http},
 readLowcodeCatalogRuntimeRequestScope: module.lowcodeApi.readAuthenticatedRequestScope,
 get lowcodeCatalogRuntimeDataSpace(){return {
  runtime:new DataSpaceRuntimeApi({http:state.http,readScope:module.lowcodeApi.readAuthenticatedRequestScope}),
  design:module.lowcodeApi.dataSpace.design,
 }}}
})
const original = {...config.global.stubs}, wrappers: VueWrapper[] = []
const originalWorkflowText = topicTexts[WORKFLOW]!
const workflowRule='E06753D019382D5E479264B70258ADE0'
class TopicBackend extends ApiBackend{
 workflowMode=''
 allocations=0
 templateRequests:RequestConfig[]=[]
 allocationBody:unknown={Code:200,Result:'EXCEL-NEW'}
 conflictCode=false
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(request.url==='/api/File/UploadFile'){this.templateRequests.push(request);return{data:{Code:200,Result:[{state:'success',filePath:'/tenant/xlsxtemp/actual.xlsx'}]},status:200,statusText:'OK',headers:{}}}
  if(request.url==='/api/File/DownFile'){this.templateRequests.push(request);return{data:new Uint8Array([0,255]).buffer,status:200,statusText:'OK',headers:{}}}
  if(request.url.startsWith('/api/Codeing/GetCodeString/')&&request.url.endsWith(`/${workflowRule}`)){
    this.allocations++
    const id=request.url.split('/').at(-2)
    const row=this.records['Base_WorkflowDefinition']?.find(row=>row['rowid']===id)
    if(!row||row['workflow_key']!==''||row['status']!=='2'||request.headers?.['X-FormKey']!==WORKFLOW)throw Error('invalid original workflow')
    if(this.workflowMode==='lost-write')this.failAfterWrite=true
    if(this.workflowMode==='collision')row['workflow_key']='OTHER'
    this.records['Base_CodeAndBusInfo']!.push({rowid:'RECEIPT',CodeDesignId:workflowRule,BusRowid:id,Creator:this.workflowMode==='wrong-actor'?'OTHER':'U',UesCode:'WF-007'})
    return {data:this.workflowMode==='lost'?{Code:500}:{Code:200,Message:'WF-007'},status:200,statusText:'OK',headers:{}}
  }
  if(request.url.startsWith('/api/Codeing/GetCodeString/')){this.allocations++;if(this.conflictCode){const id=request.url.split('/').at(-2),row=this.records['Base_Import_solution']?.find(row=>row['rowid']===id);if(row)row['coding']='EXTERNAL'}return{data:this.allocationBody,status:200,statusText:'OK',headers:{}}}
  return super.executeRequest(request)
 }
}
beforeEach(() => {
  state.statusFieldId='status'
  state.logColumn='lingma_sys_task_id'
  state.instanceSource = {sourceId:'DB',sourceTableId:'RUNS'}
  state.appId='D99A1DCE9894698799101EFD70F8FC76'
  state.http = new TopicBackend(); state.http.primaryKeys['Base_FileInspectConfig'] = 'id'
  state.http.primaryKeys['_base_dbInfo']='Id'
  state.http.records = {
    Base_WorkflowDefinition: [{rowid: 'W1', name: '入库流程', workflow_key: 'INBOUND', description: '正式流程', status: '1'}],
    workflowStatus: [{rowid: 'STATUS1', val: '1', txt: '已启用', ordIdx: 1}],
    Base_Import_solution: [{rowid: 'E1', coding: 'EXCEL1', solutionName: '订单导入', description: '正式方案', dataSetId: 'S1', createuser: 'U1'}],
    Base_DataSet: [{rowid: 'S1', Name: '订单空间'}], Base_UserInfo: [{ID: 'USER1', rowid: 'U1', UserName: '张三'}],
    Base_FileInspectConfig: [{id: 'P1', name: '发票规则', description: '正式PDF规则', enabled: 1}],
  }
  state.runtime = new DataSpaceRuntimeApi({http: state.http, readScope: () => ({token: `scope:${state.appId}`, headers: {'X-AppId': state.appId,'tenant-id':'tenant'}})})
  registerAllRenderers()
  const stubs = {...original}; for (const key of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  config.global.stubs = original
  topicTexts[WORKFLOW] = originalWorkflowText
})
describe('formal topic catalog pages', () => {
  it.each(['returned','lost','conflict','declined','revoked','version','wrong-return','verify','wrong-event',
    'tracked','tracked-again','tracked-late','tracked-running','tracked-text','tracked-lost','tracked-changed','tracked-delayed','tracked-existing','tracked-revoked','tracked-duplicate','tracked-mixed',
    'event','event-text','event-truncated','event-duplicate','event-moved','event-other-row','event-other-field','event-revoked','event-mixed','event-hidden','event-source','event-output','event-gone','event-two-starts'])('runs the published workflow command with %s',async mode=>{
    const definition=workflowOrderDefinition(state.http.records,state.appId,'1')
    state.http.records['Base_Workflow_Instance']=[{rowid:'I1',workflow_id:'W1',status:'SUCCESS'}]
    const byEvent=mode.startsWith('event'),tracked=mode.startsWith('tracked')
    const {original,entry,executions,duplicate}=workflowEventRecords(mode)
    state.http.records['Base_Workflow_NodeInstance']=executions
    if (mode==='event-two-starts') state.http.records['Base_WorkflowNodeDefinition']!.push({rowid:'N3',workflow_id:'W1',position_type:0})
    let event='L2'
    if (mode==='event-output') {
      let calls=0
      state.http.beforeDefinitionRead=async table=>{
        if (table==='Base_Workflow_NodeInstance'&&++calls===2) entry.output_params=JSON.stringify([{...original,note:'changed'}])
      }
    }
    if (mode==='event-moved') state.http.beforeDefinitionRead=async table=>{if (table==='Base_Workflow_Instance'&&executions.length===3) duplicate()}
    if (mode==='event-hidden') state.http.hiddenFields['Base_Workflow_NodeInstance']=['input_params']
    const request=state.http.request.bind(state.http)
    const writes:unknown[]=[]
    let grants=0
    const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
      if (config.url===`/api/FormDesign/menus/withPermissions/${state.appId}/U`) {
        if (mode==='tracked-revoked'&&writes.length) return menuGrant({rowid:'TAG',hasPermission:false,status:1})
        return ++grants>1&&(mode==='revoked'||mode==='event-revoked')?menuGrant({rowid:'TAG',hasPermission:false,status:1}):menuGrant()
      }
      if (config.url!=='/api/Workflow/Run/W1') return request(config)
      config.onTransportAttempt?.(true)
      writes.push(config.data)
      if(writes.length===2){
        const next={...original,source_log:event}
        state.http.records['Base_Workflow_Instance']!.push({workflow_id:'W1',rowid:'I2',status:'SUCCESS'})
        executions.push({...entry,rowid:'NEXT',workflow_instance_id:'I2',input_params:JSON.stringify({N2:[next]}),output_params:JSON.stringify([next])})
        return {Code:200,Type:'success',Result:[next]}
      }
      if(tracked&&mode!=='tracked-delayed'&&mode!=='tracked-late') {
        executions.push(entry,{...entry,rowid:'S3',node_id:'N3',status:mode==='tracked-running'?'RUNNING':'SUCCESS'})
      }
      if(mode==='tracked-duplicate')duplicate()
      if(mode==='tracked-lost')throw Error('运行已派发，回包丢失')
      if(tracked)return {Code:200,Type:'success',Result:[{...original,source_log:mode==='tracked-changed'?'L3':'L2',internal:'private'}]}
      if (mode==='lost') throw Error('失联')
      return {Code:200,Type:mode==='conflict'?'error':'success',Result:[{internal:'private',order_id:mode==='wrong-return'?'O2':'O1'}]}
    })
    const showConfirm=vi.fn(async()=>{
      if (mode==='version') definition['version']='2'
      return mode!=='declined'
    })
    const verify=byEvent||mode==='verify'||mode==='wrong-event'
    const lookup:Record<string,string>=byEvent?{lookup:'event'}:{executionField:'receipt'}
    if (mode==='event-mixed') lookup['executionField']='receipt'
    let reads=0
    const f=await businessPage({projectId:state.appId,command:verify?'business.verifyWorkflow':'business.runWorkflow',
      input:verify?{...binding,definitionId:'W1',eventField:'sourceLog',...lookup}:{...binding,definitionId:'W1',version:'1',
        ...(tracked?{eventField:'sourceLog'}:{}),...(mode==='tracked-mixed'?{executionField:'receipt'}:{})},
      evidence:byEvent?'':'S2',targetLog:()=>mode==='wrong-event'||(mode==='event-source'&&++reads===3)?'other':event,ui:{browseFiles:vi.fn(),showConfirm,downloadFile:vi.fn()}})
    try {
      if (tracked) {
        if(mode==='tracked-existing'||mode==='tracked-mixed'){
          await expect(f.run()).rejects.toThrow(mode==='tracked-mixed'?'运行':'已有')
          expect(writes).toHaveLength(0)
          return
        }
        const result=await f.run()
        const match=mode==='tracked'||mode==='tracked-again'||mode==='tracked-running'||mode==='tracked-text'||mode==='tracked-lost'
        expect(result).toMatchObject({receipt:['tracked-lost','tracked-changed'].includes(mode)?'unknown':'returned',
          requestedVersion:'1',instanceId:match?'I1':null,eventState:match?'matched':'pending',replayAllowed:false})
        if(match){
          expect(result).toMatchObject({executionId:'S2',eventMatch:'input-and-output',status:'SUCCESS',steps:expect.arrayContaining([
            expect.objectContaining({id:'S3',instanceId:'I1',input:'shared',eventOutput:mode==='tracked-running'?'unverified':'same-pair'}),
          ])})
        }else expect(result).toMatchObject({steps:[],executionId:null})
        expect(JSON.stringify(result)).not.toMatch(/private|source_log|L2|L3/)
        await expect(f.run()).rejects.toThrow('禁止重发')
        if (['tracked-again','tracked-late','tracked-running','tracked-lost','tracked-changed','tracked-duplicate'].includes(mode)) {
          const select=async(value:string)=>{
            event=value
            await f.view.refresh()
            f.view.setCurrentRow(f.view.rows[0]!)
          }
          await select('L3')
          // 曾出现过冲突，后续即使只见唯一一条也不再视为普通迟写。
          if(mode==='tracked-duplicate') executions.pop()
          if(mode==='tracked-lost'||mode==='tracked-changed'||mode==='tracked-duplicate') {
            await expect(f.run()).rejects.toThrow('禁止重发')
            expect(showConfirm).toHaveBeenCalledTimes(1)
          } else {
            if (mode==='tracked-late'||mode==='tracked-running') {
              await expect(f.run()).rejects.toThrow('禁止重发')
              if(mode==='tracked-late') {
                executions.push(entry,{...entry,rowid:'S3',node_id:'N3'})
                definition['workflow_key']='RENAMED'
                await expect(f.run()).rejects.toThrow('禁止重发')
                definition['workflow_key']='INBOUND'
                const later=executions.pop()!
                executions.push({...later,status:'RUNNING'})
                await expect(f.run()).rejects.toThrow('禁止重发')
                executions.pop()
                await expect(f.run()).rejects.toThrow('禁止重发')
                executions.push(later)
                entry.rowid='OTHER'
                await expect(f.run()).rejects.toThrow('禁止重发')
                entry.rowid='S2'
              } else {
                expect(result).toMatchObject({unsettled:true})
                const known=executions.pop()!
                await expect(f.run()).rejects.toThrow('禁止重发')
                executions.push({...known,status:'SUCCESS'})
                entry.rowid='OTHER'
                await expect(f.run()).rejects.toThrow('禁止重发')
                entry.rowid='S2'
              }
              expect(writes).toHaveLength(1)
              expect(showConfirm).toHaveBeenCalledTimes(1)
            }
            expect(await f.run()).toMatchObject({receipt:'returned',eventState:'matched',instanceId:'I2',executionId:'NEXT'})
            if(mode!=='tracked-again')expect(showConfirm).toHaveBeenLastCalledWith(expect.stringContaining('本次仅运行新事件'),'正式运行')
            await select('L2')
            await expect(f.run()).rejects.toThrow('禁止重发')
            expect(writes).toEqual([[{order_id:'O1'}],[{order_id:'O1'}]])
            expect(showConfirm).toHaveBeenCalledTimes(2)
            return
          }
        }
        if (mode==='tracked-delayed') {
          f.runtime.dispose()
          executions.push(entry,{...entry,rowid:'S3',node_id:'N3'})
          const reopened=await businessPage({projectId:state.appId,command:'business.verifyWorkflow',
            input:{...binding,definitionId:'W1',lookup:'event',eventField:'sourceLog'},evidence:'',targetLog:()=> 'L2',
            ui:{browseFiles:vi.fn(),showConfirm,downloadFile:vi.fn()}})
          try {
            expect(await reopened.run()).toMatchObject({receipt:'reviewed',eventState:'matched',instanceId:'I1',executionId:'S2',
              steps:expect.arrayContaining([expect.objectContaining({id:'S3',eventOutput:'same-pair'})]),replayAllowed:false})
            expect(showConfirm).toHaveBeenCalledTimes(1)
          } finally {reopened.runtime.dispose()}
        }
        expect(writes).toEqual([[{order_id:'O1'}]])
        return
      }
      if (verify) {
        if (mode==='wrong-event') await expect(f.run()).rejects.toThrow('未命中原事件')
        else if (mode==='event'||mode==='event-text'||mode==='verify') {
          const reviewed=await f.run()
          expect(reviewed).toMatchObject({receipt:'reviewed',executionId:'S2',instanceId:'I1',nodeId:'N2',status:'SUCCESS',
            eventMatch:'input-and-output',transfer:{observed:['S3'],unavailable:[]},unsettled:false,replayAllowed:false})
          expect(reviewed).toMatchObject({steps:expect.arrayContaining([expect.objectContaining({id:'S2',nodeId:'N2',status:'SUCCESS',input:'start'}),expect.objectContaining({id:'S3',nodeId:'N3',status:'SUCCESS',input:'shared'})])})
          expect(JSON.stringify(reviewed)).not.toContain('L2')
        } else {
          const failures:Record<string,string>={
            'event-revoked':'功能标签','event-other-row':'业务行','event-other-field':'未命中原事件','event-output':'起始执行已变化',
            'event-duplicate':'多个起始执行','event-moved':'多个起始执行','event-gone':'未命中原事件',
            'event-mixed':'唯一定位方式','event-source':'事件已变化','event-hidden':'原正式字段不可读',
          }
          await expect(f.run()).rejects.toThrow(failures[mode]??'完整原记录')
        }
        expect(showConfirm).not.toHaveBeenCalled()
      } else if (mode==='declined'||mode==='revoked'||mode==='version') {
        await expect(f.run()).rejects.toThrow(mode==='declined'?'已取消':mode==='revoked'?'功能标签':'版本')
      } else {
        const result=await f.run()
        expect(result).toMatchObject({receipt:mode==='returned'?'returned':'unknown',instanceId:null,
          outputCount:mode==='returned'?1:null,requestedVersion:'1',replayAllowed:false})
        expect(JSON.stringify(result)).not.toContain('private')
        await expect(f.run()).rejects.toThrow('禁止重发')
        expect(writes).toEqual([[{order_id:'O1'}]])
        return
      }
      expect(writes).toEqual([])
    } finally {spy.mockRestore();f.runtime.dispose()}
  })
  it.each(['instance','instance-button','instance-mixed','instance-duplicate','instance-missing','instance-revoked','instance-changed','instance-wrong','history','button','step','step-button','step-missing','step-duplicate','step-wrong','step-start','step-moved','step-hidden','changed','other-row','multiple','hidden','revoked','no-key','wrong-node','invalid-output','rebound','current-only'])(
    '按原行保存的起始执行号重开同一行的历史事件 %s',async mode=>{
      workflowOrderDefinition(state.http.records,state.appId,'2')
      state.http.records['Base_Workflow_Instance']=['I1','I2'].map(rowid=>({rowid,workflow_id:'W1',status:'SUCCESS'}))
      const old={order_id:mode==='other-row'?'O8':'O1',source_log:'EARLY',note:'private'}
      const current={order_id:'O1',source_log:'L2'}
      const first=mode==='multiple'?[old,current]:[old]
      const start={rowid:'START1',workflow_instance_id:'I1',node_id:'N2',status:'SUCCESS',
        input_params:JSON.stringify({N2:first}),output_params:JSON.stringify(mode==='invalid-output'?[current]:first)}
      state.http.records['Base_Workflow_NodeInstance']=[
        {...start,rowid:'START2',workflow_instance_id:'I2',input_params:JSON.stringify({N2:[current]}),output_params:JSON.stringify([current])},
        start,{...start,rowid:'STEP1',node_id:'N3'}]
      const byStep=mode.startsWith('step'),byInstance=mode.startsWith('instance')
      const records=state.http.records['Base_Workflow_NodeInstance']
      if (byStep) records.push({...start,rowid:'OTHER',node_id:'N3'})
      if (mode==='step-missing') records[2]!['input_params']=null
      if (mode==='step-duplicate'||mode==='instance-duplicate') records.push({...start,rowid:'ALSO'})
      if (mode==='instance-wrong') start.input_params=JSON.stringify({N2:[{...old,order_id:'O8'}]})
      if (mode==='step-wrong') records[2]!['input_params']=JSON.stringify({N2:[current]})
      if (mode==='step-hidden') state.http.hiddenFields['Base_Workflow_NodeInstance']=['workflow_instance_id']
      if (mode==='step-moved') state.http.beforeDefinitionRead=async table=>{
        if (table==='Base_Workflow_Instance') records[2]!['workflow_instance_id']='I2'
      }
      if (mode==='hidden') state.http.hiddenFields['Base_Workflow_NodeInstance']=['input_params']
      const request=state.http.request.bind(state.http)
      let grants=0,reads=0
      const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
        if (config.url===`/api/FormDesign/menus/withPermissions/${state.appId}/U`) {
          return (mode==='revoked'||mode==='instance-revoked')&&++grants>1?menuGrant({...permitted,hasPermission:false}):menuGrant()
        }
        return request(config)
      })
      const options={projectId:state.appId,command:'business.verifyWorkflow',
        input:{...binding,definitionId:'W1',eventField:'sourceLog',...(byInstance?
          {instanceField:'receipt',lookup:'instance',...(mode==='instance-mixed'?{executionField:'receipt'}:{})}:
          {executionField:'receipt',...(mode==='current-only'?{}:{lookup:byStep?'step':'history'})})},
        evidence:()=>byInstance?(mode==='instance-missing'?'I3':mode==='instance-changed'&&++reads>2?'I2':'I1'):
          byStep&&mode!=='step-start'?'STEP1':mode==='no-key'?'':mode==='wrong-node'?'STEP1':mode==='changed'&&++reads>2?'START2':'START1',
        ui:{browseFiles:vi.fn(),showConfirm:vi.fn(),downloadFile:vi.fn()}}
      if (mode==='button'||mode==='step-button'||mode==='instance-button') {
        const page=await publishedBusinessButton({...options,label:'核对历史步骤',resultDataViewKey:'D1@WorkflowSteps@default',resultPath:'steps'})
        try {
          const view=page.ds.getView('WorkflowSteps')!
          await vi.waitFor(()=>expect(view.rows).toHaveLength(byStep?1:2),{timeout:3000})
          expect(view.rows.map(row=>row['id']).sort()).toEqual(byStep?['STEP1']:['START1','STEP1'])
          for (const row of view.rows) expect(row).toMatchObject({startExecutionId:'START1',instanceId:'I1',eventState:'historical',eventOutput:'same-pair'})
          expect(JSON.stringify(view.rows)).not.toMatch(/EARLY|L2|private|START2|source_log/)
          expect(page.view.currentRow?.['sourceLog']).toBe('L2')
          expect(options.ui.showConfirm).not.toHaveBeenCalled()
          expect(spy.mock.calls.some(([request])=>request.url.startsWith('/api/Workflow/'))).toBe(false)
        } finally {page.dispose();spy.mockRestore()}
        return
      }
      const f=await businessPage(options)
      try {
        if (mode==='rebound') f.view.fieldProjection=f.view.fieldProjection.map(col=>
          col.viewField==='receipt'?{...col,resourceFieldId:'replaced'}:col)
        if (mode==='history'||mode==='step'||mode==='instance') {
          const result=await f.run()
          expect(result).toMatchObject({receipt:'reviewed',executionId:'START1',instanceId:'I1',eventState:'historical',
            eventMatch:'input-and-output',transfer:{observed:['STEP1']},replayAllowed:false,
            steps:expect.arrayContaining([expect.objectContaining({id:'STEP1',instanceId:'I1',eventOutput:'same-pair'})])})
          expect(JSON.stringify(result)).not.toMatch(/EARLY|L2|private|START2|source_log/)
          expect(f.view.currentRow?.['sourceLog']).toBe('L2')
        } else {
          const reasons:Record<string,string>={'instance-duplicate':'完整原记录','instance-missing':'完整原记录',
            'instance-revoked':'功能标签','instance-changed':'实例引用已变化','instance-mixed':'唯一定位方式','instance-wrong':'原业务行',
            'step-missing':'后继','step-duplicate':'完整原记录','step-wrong':'原事件',
            'step-start':'后继','step-moved':'后继','step-hidden':'不可读','current-only':'未命中原事件','other-row':'原业务行',multiple:'原业务行',hidden:'不可读',
            revoked:'功能标签',changed:'执行引用已变化','no-key':'缺少原查询','wrong-node':'完整原记录','invalid-output':'未命中原事件',rebound:'物理登记'}
          await expect(f.run()).rejects.toThrow(reasons[mode])
        }
        expect(spy.mock.calls.some(([request])=>request.url.startsWith('/api/Workflow/'))).toBe(false)
      } finally {spy.mockRestore();f.runtime.dispose()}
    })

  it('binds the workflow catalog to the routed application and drops the prior clean definition',async()=>{
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/apps/:projectId/workflows',component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    state.appId='app-a'
    Object.assign(state.http.records['Base_WorkflowDefinition']![0]!,{version:'1'})
    await router.push('/apps/app-a/workflows')
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click')
    wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='编辑定义')!.vm.$emit('click')
    await vi.waitFor(()=>expect(wrapper.findComponent(RendererForm).exists()).toBe(true))

    state.appId='app-b'
    state.http.records['Base_WorkflowDefinition']=[{rowid:'W1',name:'应用乙同键定义',version:'1',status:'1'}]
    await router.push('/apps/app-b/workflows')
    await vi.waitFor(()=>expect(wrapper.text()).toContain('应用乙同键定义'))
    expect(wrapper.text()).not.toContain('入库流程')
    expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
    expect(wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='编辑定义')?.props('disabled')).toBe(true)

    const reads=state.http.reads.length
    await router.push('/apps/app-c/workflows')
    await vi.waitFor(()=>expect(wrapper.text()).toContain('工作流目录导航与当前执行应用不一致'))
    expect(state.http.reads).toHaveLength(reads)
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    expect(state.http.saves).toHaveLength(0)
  })
  it('destroys a late workflow catalog assembled for the previous application',async()=>{
    const load=LowcodeWorkflowDefinition.loadCatalog.bind(LowcodeWorkflowDefinition)
    let release=()=>{}
    const hold=new Promise<void>(resolve=>{release=resolve})
    const catalog=vi.spyOn(LowcodeWorkflowDefinition,'loadCatalog').mockImplementationOnce(async id=>{
      const result=await load(id)
      await hold
      return result
    })
    try{
      const router=createRouter({history:createMemoryHistory(),routes:[{path:'/apps/:projectId/workflows',component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
      state.appId='app-a'
      await router.push('/apps/app-a/workflows')
      const wrapper=mount(withTestPageService(RouterView,router),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
      wrappers.push(wrapper)
      await vi.waitFor(()=>expect(catalog).toHaveBeenCalledTimes(1))
      await flushPromises()

      state.appId='app-b'
      state.http.records['Base_WorkflowDefinition']=[{rowid:'W2',name:'当前应用工作流',version:'1',status:'1'}]
      await router.push('/apps/app-b/workflows')
      await vi.waitFor(()=>expect(wrapper.text()).toContain('当前应用工作流'))
      const before=state.http.reads.length
      release()
      const previous=await catalog.mock.results[0]?.value
      await vi.waitFor(()=>expect(previous?.destroyed).toBe(true))
      expect(state.http.reads).toHaveLength(before)
      expect(wrapper.text()).toContain('当前应用工作流')
    }finally{release();catalog.mockRestore()}
  })

  it.each(['ok','second-page','out-of-range','cancel-page','revoked-page','revoked','same-value','other-db','projection-changed','stale','replaced','wrong-table'])('原业务行复读真实导入来源及分表，禁止重发 %s',async mode=>{
    const revoked=mode==='revoked'
    const paged=['second-page','out-of-range','cancel-page','revoked-page'].includes(mode)
    const targetKeys=Array.from({length:23},(_,i)=>`O${101+i}`)
    targetKeys[0]='O1'
    if(mode==='same-value')state.logColumn='reference_number'
    let reads=0
    const targetLog=mode==='replaced'||mode==='stale'?()=>++reads> (mode==='stale'?1:2)?'L9':'L2':undefined
    state.http.records['Base_AppAndSource_Relation']=[{rowid:'R1',sysid:state.appId,conid:'D1',conName:mode==='other-db'?'other':'db'}]
    state.http.records['Base_ImportData_log']=['L1','L2'].map(id=>({rowid:id,batch_id:id,type:'excel',import_status:'success',uploadFileName:'同名.xlsx'}))
    state.http.records['Base_ImportData_log_table']=[
      {rowid:'D1',log_id:'L1',db_name:'db',table_name:'other',row_count:9},
      {rowid:'D2',log_id:'L2',db_name:'db',table_name:mode==='wrong-table'?'other':'orders',row_count:paged?31:17},
    ]
    let grants=0
    const request = state.http.request.bind(state.http)
    const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
      if(config.url===`/api/FormDesign/menus/withPermissions/${state.appId}/U`)return (++grants>1&&revoked || mode==='revoked-page'&&grants===3)?menuGrant({rowid:'TAG',hasPermission:false,status:1}):menuGrant()
      return request(config)
    })
    const f=await businessPage({projectId:state.appId,command:'business.readExcelImport',...(targetLog?{targetLog}:{}),
      ...(paged?{targetKeys,...(mode==='cancel-page'?{}:{sourcePage:mode==='out-of-range'?'3':'2'})}:{}),input:{...binding,logField:'sourceLog'},
      ui:{browseFiles:vi.fn(),showConfirm:vi.fn(),downloadFile:vi.fn()}})
    try {
      if (mode==='projection-changed') f.view.fieldProjection=f.view.fieldProjection.map(field=>
        field.viewField==='sourceLog'?{...field,resourceFieldId:'unrelated'}:field)
      if (paged) {
        if (mode==='second-page') await expect(f.run()).resolves.toMatchObject({target:{key:'O1'},targetScope:'page',
          targetPage:{page:2,visibleTotal:23,hasNextPage:false},targets:targetKeys.slice(20).map(key=>({key,logId:'L2',detailKey:'D2'}))})
        else await expect(f.run()).rejects.toThrow(mode==='cancel-page'?'取消':mode==='revoked-page'?'功能标签':'页码')
        expect(f.view.page).toBe(1)
        expect(f.view.currentRow?.['orderId']).toBe('O1')
      } else if(mode!=='ok')await expect(f.run()).rejects.toThrow(revoked?'功能标签':mode==='same-value'||mode==='projection-changed'?'日志引用':mode==='stale'||mode==='replaced'?'原目标':'分表')
      else await expect(f.run()).resolves.toMatchObject({id:'L2',message:expect.stringContaining('db.orders 17 行'),
      target:{key:'O1',model:'Order',logId:'L2',detailKey:'D2',db:'db',table:'orders',rowOutcome:'unknown'},
      targets:[{model:'Order',key:'O1',logId:'L2',replayAllowed:false},{model:'Order',key:'O2',logId:'L2',replayAllowed:false}],
        records:[{logId:'L2',key:'D2',table:'orders',written:17,status:'success',rowOutcome:'unknown',replayAllowed:false}]})
      if (!paged) expect(grants).toBe(mode==='ok'||revoked?2:1)
      expect(spy.mock.calls.every(([config])=>config.url!=='/api/File/importExcel')).toBe(true)
    }finally{spy.mockRestore();f.runtime.dispose()}
  })

  it('从原业务视图的已读正式键反查同名工作簿，切行后原查询失效',async()=>{
    const {ds,view:business}=makeBusinessData()
    state.http.records['Base_AppAndSource_Relation']=[{rowid:'R1',sysid:state.appId,conid:'D1',conName:'db'}]
    try {
      await business.refresh()
      business.setCurrentRow(business.rows[0]!)
      state.http.records['Base_ImportData_log']=['L1','L2'].map(id=>({rowid:id,batch_id:id,type:'excel',import_status:'success',uploadFileName:'同名.xlsx'}))
      const origin={view:business,logField:'sourceLog',assertCurrent:()=>undefined,choosePage:async()=>1}
      expect(()=>captureExcelImportHistory(EXCEL,()=>undefined,{...origin,logField:'lingma_sys_task_id'})).toThrow()
      const history=captureExcelImportHistory(EXCEL,()=>undefined,origin)
      const logs=await history.load()
      try {
        const view=logs.getView('original')!
        await view.refresh()
        expect(view.rows.map(row=>row['rowid'])).toEqual(['L2'])
        business.setCurrentRow(business.rows[1]!)
        expect(()=>history.assertCurrent()).toThrow('原业务行')
      } finally {logs.destroy()}
    } finally {ds.destroy()}
  })

  it.each(['read','voided','changed','masked','switched','missing','more','detail-change','missing-count','invalid-count'])('reads an independent Excel batch from the paged history without touching the scheme (%s)',async mode=>{
    const head='Base_ImportData_log', detail='Base_ImportData_log_table'
    const first={rowid:'L1',batch_id:'L1',type:'excel',import_status:mode==='voided'?'voided':'success',uploadFileName:'同名.xlsx'}
    state.http.records[head]=[first,{...first,rowid:'L2',batch_id:'L2'},{...first,rowid:'L3',batch_id:'L3',type:'pdf'}]
    state.http.paginatedTables.add(head)
    state.http.records[detail]=[{rowid:'D2',log_id:'L2',db_name:'db',table_name:'foreign',row_count:9}]
    if(mode!=='missing')state.http.records[detail].push({rowid:'D1',log_id:'L1',db_name:'db',table_name:'orders',row_count:17})
  if(mode==='missing-count')delete state.http.records[detail][1]!['row_count']
  if(mode==='invalid-count')state.http.records[detail][1]!['row_count']='1e3'
    if(mode==='more'){
      state.http.paginatedTables.add(detail)
      for(let n=3;n<=21;n++){
        const id=`H${n}`
        state.http.records[head].push({...first,rowid:id,batch_id:id})
      }
      state.http.records[head].push({...first,rowid:'Z9',batch_id:'Z9'},{...first,rowid:'X9',batch_id:'Z9',type:'pdf'})
      state.http.records[detail].push(...Array.from({length:101},(_,n)=>({
        rowid:`Z${n}`,log_id:'Z9',db_name:'north',table_name:`annual${n}`,row_count:n,
      })))
    }
    if(mode==='masked')state.http.maskedFields[detail]=['row_count']
    let detailReads=0
    state.http.beforeDefinitionRead=async table=>{
      if(table!==detail)return
      if(mode==='detail-change'&&++detailReads===2)state.http.records[detail]![1]!['row_count']=18
      if(mode==='changed')first.import_status='voided'
      if(mode==='switched')state.appId='app-b'
    }
    const path=`/apps/${state.appId}/excel`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Excel,meta:{blueprintScenarioId:EXCEL}}]})
    await router.push(path);await router.isReady()
    const wrapper=mount(withTestPageService(Excel,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
    const open=()=>wrapper.findAllComponents(RendererButton).find(b=>b.props('label')==='导入批次')
    expect(open()).toBeDefined()
    expect(state.http.reads.some(request=>request.table===head)).toBe(false)
    open()?.vm.$emit('click')
    await vi.waitFor(()=>expect(wrapper.findComponent(DataViewEntityPickerDialog).exists()).toBe(true))
    const dialog=wrapper.getComponent(DataViewEntityPickerDialog)
    const actions=()=>dialog.findAllComponents(RendererButton).filter(b=>b.props('label')==='核对批次')
    await vi.waitFor(()=>expect(actions()).toHaveLength(mode==='more'?20:2))
    if(mode==='more'){
      const filters=dialog.getComponent(RendererFilter)
      filters.vm.filterModel['batch_id']='Z9'
      await filters.vm.search()
      await vi.waitFor(()=>expect(actions()).toHaveLength(1))
    }
    expect(state.http.reads.find(item=>item.table===head)?.data).toMatchObject({PageParam:{index:1,size:20}})
    expect(state.http.reads.some(request=>request.table===detail)).toBe(false)
    const selected=actions()[0]
    if(!selected)throw Error('缺少原批次操作')
    await selected.trigger('click')
    await flushPromises()
    await vi.waitFor(()=>expect(state.http.reads.some(request=>request.table===detail)).toBe(true))
    if(mode==='more'){
      await vi.waitFor(()=>expect(wrapper.text()).toContain('批次 Z9'))
      expect(wrapper.text()).toContain('north.annual0 0 行')
      expect(wrapper.text()).toContain('north.annual100 100 行')
      for(const request of state.http.reads.filter(item=>item.table===head)){
        expect(JSON.stringify(request.data)).toContain('"excel"')
      }
      expect(wrapper.text()).not.toContain('db.orders')
      expect(state.http.reads.filter(request=>request.table===detail).length).toBeGreaterThan(1)
    }else if(['changed','masked','switched','detail-change','missing-count','invalid-count'].includes(mode)){
      await vi.waitFor(()=>expect(dialog.props('issue')).toContain('批次核对失败'))
      expect(wrapper.text()).not.toContain('db.orders')
    }else{
      await vi.waitFor(()=>expect(wrapper.text()).toContain('批次 L1'))
      expect(wrapper.text()).toContain(mode==='voided'?'整文件已作废':mode==='missing'?'无可见分表记录':'db.orders 17 行')
      expect(wrapper.text()).not.toContain('foreign')
      expect(state.http.reads.filter(request=>request.table===head)).toHaveLength(3)
      expect(wrapper.findComponent(DataViewEntityPickerDialog).exists()).toBe(false)
    }
    expect(wrapper.text()).toContain('订单导入')
    expect(state.http.saves).toEqual([])
    expect(state.http.invocations).toEqual([])
  })

  it('releases the Excel catalog when the application changes on the same route',async()=>{
    const route={path:'/apps/:project/excel',component:Excel,meta:{blueprintScenarioId:EXCEL}}
    const router=createRouter({history:createMemoryHistory(),routes:[route]})
    const load=vi.spyOn(LowcodeExcelImport,'loadCatalog')
    try{
      state.appId='first'
      await router.push('/apps/first/excel')
      const wrapper=mount(withTestPageService(RouterView),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
      wrappers.push(wrapper)
      await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
      const first=await load.mock.results[0]?.value
      state.appId='second'
      state.http.records['Base_Import_solution']=[{rowid:'E2',coding:'EXCEL2',solutionName:'新应用导入'}]
      await router.push('/apps/second/excel')
      await vi.waitFor(()=>expect(wrapper.text()).toContain('新应用导入'))
      expect(first?.destroyed).toBe(true)
      expect(load).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).not.toContain('订单导入')
      const reads=state.http.reads.length
      await router.push('/apps/third/excel')
      await vi.waitFor(()=>expect(wrapper.text()).toContain('Excel目录导航与当前执行应用不一致'))
      expect(state.http.reads).toHaveLength(reads)
      expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    }finally{load.mockRestore()}
  })
  it('renders the enterprise Excel catalog through four files with only the catalog query',async()=>{
    const text=topicTexts[EXCEL]!
    const resourceId=`repository:scenario-view:${EXCEL}`
    const fetchScenario=vi.spyOn(globalThis,'fetch').mockImplementation(async()=>Response.json({
      resourceId,scenarioId:EXCEL,text,sourceRevision:createHash('sha256').update(text).digest('hex'),
    }))
    try{
      const path='/apps/homepage/excel'
      const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Excel,meta:{blueprintScenarioId:EXCEL}}]})
      await router.push(path)
      const wrapper=mount(withTestPageService(RouterView),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
      wrappers.push(wrapper)
      await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
      expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
      expect(wrapper.getComponent(RendererTable).props('dataViewKey')).toBe(`${EXCEL}@Base_Import_solution@default`)
      expect(new Set(state.http.reads.map(read=>read.table))).toEqual(new Set(['Base_Import_solution']))
      expect(wrapper.text()).not.toMatch(/新增方案|选择模板|编辑方案|导入批次/)
      expect(state.http.saves).toEqual([])
    }finally{fetchScenario.mockRestore()}
  })
  it('does not open Excel design from a selected scheme with a hidden formal identity',async()=>{
    state.http.hiddenFields['Base_Import_solution']=['rowid']
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/catalog',component:Excel,meta:{blueprintScenarioId:EXCEL}}]})
    await router.push('/catalog');await router.isReady()
    const wrapper=mount(withTestPageService(Excel,router),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises()
    const open=wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='打开设计')!
    expect(open.props('disabled')).toBe(true)
    const rowActions=wrapper.findAllComponents(RendererButton).filter(button=>button.props('label')==='设计')
    expect(rowActions.length).toBeGreaterThan(0)
    expect(rowActions.every(button=>button.props('disabled')===true)).toBe(true)
    open.vm.$emit('click');await flushPromises()
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='Excel 导入方案设计'&&dialog.props('modelValue'))).toBe(false)
    expect(state.http.saves).toEqual([])
  })
  it.each(['copy','failure','hidden','stale'] as const)('copies the clicked formal Excel row key through the page service: %s',async mode=>{
    state.http.records['Base_Import_solution']!.push({rowid:'E2',coding:'OTHER-CODE',solutionName:'另一个方案'})
    if(mode==='hidden')state.http.hiddenFields['Base_Import_solution']=['rowid']
    const copy=vi.fn(async(_value:string)=>{if(mode==='failure')throw Error('clipboard rejected')}),message=vi.fn()
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/catalog',component:Excel,meta:{blueprintScenarioId:EXCEL}}]});await router.push('/catalog');await router.isReady()
    const wrapper=mount(defineComponent({setup(){const {sparkProvide}=useSparkComponent({type:'excel-key-host'});const service:PageServiceCapability={copyText:copy,showMessage:message,showConfirm:async()=>true,showPrompt:async()=>null,showAlert:async()=>{},showDialog:async()=>'cancel',selectEntities:async()=>[],browseFiles:async()=>[],downloadFile:async()=>{},openUrl:async()=>{},assignUrl:async()=>{},replaceUrl:async()=>{},toggleFullscreen:async()=>{},readDesktopNotificationPermission:()=>'unsupported',requestDesktopNotificationPermission:async()=>'unsupported',showDesktopNotification:async()=>{},uploadFiles:async()=>{throw Error('unexpected upload')},showLoading:()=>{},navigate:()=>{}};sparkProvide(PAGE_SERVICE,service);return()=>h(RouterView)}}),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('另一个方案'));const table=wrapper.getComponent(RendererTable),rows=table.findAll('tbody tr');await rows[0]!.trigger('click');await flushPromises()
    const reads=state.http.reads.length,button=rows[1]!.findAll('button').find(item=>item.text()==='复制KEY');expect(button).toBeDefined();if(mode==='stale')state.appId='SWITCHED';await button!.trigger('click');await flushPromises()
    if(mode==='hidden'){expect(copy).not.toHaveBeenCalled();expect(wrapper.text()).toContain('方案KEY不可读')}
    else if(mode==='stale'){expect(copy).not.toHaveBeenCalled();expect(message).not.toHaveBeenCalled();expect(wrapper.findAll('[data-view-error]')).toHaveLength(2);expect(wrapper.findAll('[data-aggregate-error]')).toHaveLength(0)}
    else{expect(copy).toHaveBeenCalledWith('E2');if(mode==='failure'){expect(wrapper.text()).toContain('复制失败');expect(message).not.toHaveBeenCalled()}else expect(message).toHaveBeenCalledWith('已复制 KEY：E2','success')}
    expect(state.http.saves).toEqual([]);expect(state.http.reads).toHaveLength(reads);expect((state.http as TopicBackend).templateRequests).toEqual([])
  })
  it.each(['cancel','upload','multiple','stale','allocation','detach','keep'] as const)('uses standard Excel catalog buttons through %s',async mode=>{
    const confirm=vi.fn(async()=>mode!=='keep')
    if(mode==='allocation'){
      state.http.records['Base_Import_solution']![0]!['coding']=''
      state.http.records['Base_CodeAndBusInfo']=[{rowid:'LOG',Creator:'U',BusRowid:'E1',CodeDesignId:'A3A38857F7584319844A826EF9AAA881',UesCode:'X-041'}]
    }
    if(mode==='detach'||mode==='keep')state.http.records['Base_Import_solution']![0]!['templatePath']='/tenant/xlsxtemp/old.xlsx'
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/catalog',component:Excel,meta:{blueprintScenarioId:EXCEL}}]});await router.push('/catalog');await router.isReady()
    const file=new File([new Uint8Array([0,255])],'chosen.xlsx')
    const selected={name:file.name,size:file.size,type:file.type,lastModified:file.lastModified,file}
    let refreshCatalog:()=>Promise<unknown>=async()=>{}
    const browse=vi.fn(async()=>{
      if(mode==='stale')await refreshCatalog()
      return mode==='multiple'?[selected,selected]:[selected]
    }),upload=vi.fn(async()=>{throw Error('page upload forbidden')})
    const wrapper=mount(defineComponent({setup(){const {sparkProvide}=useSparkComponent({type:'excel-template-host'});const service:PageServiceCapability={copyText:async()=>{},showMessage:()=>{},showConfirm:confirm,showPrompt:async()=>null,showAlert:async()=>{},showDialog:async()=>'cancel',selectEntities:async()=>[],browseFiles:browse,downloadFile:async()=>{},openUrl:async()=>{},assignUrl:async()=>{},replaceUrl:async()=>{},toggleFullscreen:async()=>{},readDesktopNotificationPermission:()=>'unsupported',requestDesktopNotificationPermission:async()=>'unsupported',showDesktopNotification:async()=>{},uploadFiles:upload,showLoading:()=>{},navigate:()=>{}};sparkProvide(PAGE_SERVICE,service);return()=>h(RouterView)}}),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper);await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
    const click=async(label:string)=>{const button=wrapper.findAll('button').find(item=>item.text()===label);expect(button,label).toBeDefined();await button!.trigger('click');await flushPromises()}
    const catalog=wrapper.getComponent(SparkPageRenderer).props('pageRuntime').getDataSet(EXCEL)?.getView('Base_Import_solution')
    refreshCatalog=async()=>await catalog?.refresh()
    if(mode==='allocation'||mode==='detach'||mode==='keep'){
      await click(mode==='allocation'?'核对领码':'模板关联')
      await vi.waitFor(()=>expect(confirm,wrapper.text()).toHaveBeenCalledOnce())
      if(mode==='keep'){expect(state.http.saves).toEqual([]);return}
      await vi.waitFor(()=>expect(state.http.saves,wrapper.text()).toHaveLength(1))
      expect(state.http.saves[0]?.changed).toEqual([mode==='allocation'?{rowid:'E1',coding:'X-041'}:{rowid:'E1',templatePath:null}])
      expect((state.http as TopicBackend).allocations).toBe(0)
      if(mode==='allocation')await vi.waitFor(()=>expect(wrapper.text()).toContain('X-041'))
      else await vi.waitFor(()=>expect((state.http as TopicBackend).templateRequests.map(req=>req.url)).toEqual(Array(3).fill('/api/File/DownFile')))
      return
    }
    await click('编辑');await click('选择模板');expect(browse).toHaveBeenCalledWith({title:'选择Excel模板',accept:'.xls,.xlsx',multiple:false});expect(upload).not.toHaveBeenCalled();expect(state.http.saves).toEqual([])
    if(mode==='multiple'){
      expect(wrapper.getComponent(RendererDialog).text()).toContain('每次只能选择一个 Excel 模板')
      expect(wrapper.text()).not.toContain('确认上传模板')
      expect((state.http as TopicBackend).templateRequests).toEqual([])
      return
    }
    if(mode==='stale'){
      expect(wrapper.getComponent(RendererDialog).text()).toContain('原查询身份或行已变化')
      expect(wrapper.text()).not.toContain('确认上传模板')
      expect((state.http as TopicBackend).templateRequests).toEqual([])
      return
    }
    expect(wrapper.text()).toContain('chosen.xlsx')
    if(mode==='cancel'){await click('取消选择');expect(wrapper.text()).not.toContain('chosen.xlsx');expect(state.http.saves).toEqual([]);await click('取消修改');expect((state.http as TopicBackend).templateRequests).toEqual([])}
    else{await click('确认上传模板');await vi.waitFor(()=>expect(wrapper.text()).toContain('已保存'));expect(state.http.saves).toHaveLength(1);expect(state.http.saves[0]).toMatchObject({changed:[{rowid:'E1',templatePath:'/tenant/xlsxtemp/actual.xlsx'}]});await click('关闭');expect((state.http as TopicBackend).templateRequests.map(request=>request.url)).toEqual(['/api/File/UploadFile','/api/File/DownFile','/api/File/DownFile','/api/File/DownFile'])}
    expect(wrapper.findComponent(RendererForm).exists()).toBe(false);await click('编辑');expect(wrapper.getComponent(RendererForm).props('contextRowId')).toBe('E1');expect(wrapper.text()).not.toContain('chosen.xlsx')
  })
  it.each(['cancel','save','unknown-code','conflict-end','read-failure-end','written-end','directory-failure'] as const)('creates an Excel scheme through the standard pinned form with %s',async outcome=>{
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/catalog',component:Excel,meta:{blueprintScenarioId:EXCEL}},{path:'/other',component:{template:'<div>other</div>'}}]});await router.push('/catalog');await router.isReady()
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper);await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
    const click=async(label:string)=>{const button=wrapper.findAll('button').find(item=>item.text()===label);expect(button,label).toBeDefined();await button!.trigger('click');await flushPromises()}
    await click('新增方案');const form=wrapper.getComponent(RendererForm),id=form.props('contextRowId');expect(id).toBeTruthy();expect(id).not.toBe('E1')
    const name=form.findAllComponents(FieldText).find(field=>field.props('field')==='solutionName')!;await name.get('input').setValue('新增目录方案');await flushPromises()
    if(outcome==='cancel'){await click('取消修改');expect(state.http.saves).toHaveLength(0);expect((state.http as TopicBackend).allocations).toBe(0);expect(wrapper.findComponent(RendererForm).exists()).toBe(false)}
    else{
      if(outcome==='written-end'||outcome==='directory-failure')state.http.beforeDefinitionRead=async table=>{
        if(table==='Base_Import_solution'&&state.http.saves.length===2)throw Error('offline after writeback')
      }
      if(outcome==='unknown-code')(state.http as TopicBackend).allocationBody={Code:500,Message:'unknown'};if(outcome==='conflict-end')(state.http as TopicBackend).conflictCode=true;if(outcome==='read-failure-end')state.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&state.http.saves.length)throw Error('offline')};await click('保存方案')
      if(outcome==='unknown-code'){expect(wrapper.findComponent(RendererForm).exists()).toBe(true);expect(wrapper.findAll('button').find(button=>button.text()==='取消修改')?.attributes('disabled')).toBeDefined();await click('核验保存结果');expect(state.http.saves).toHaveLength(1);await router.push('/other');expect(router.currentRoute.value.path).toBe('/catalog')}
      else if(outcome==='written-end'||outcome==='directory-failure'){
        expect(wrapper.text()).toContain('编码写回已确认')
        delete state.http.beforeDefinitionRead
        let reads=0
        if(outcome==='directory-failure')state.http.beforeDefinitionRead=async table=>{
          if(table==='Base_Import_solution'&&++reads===2)throw Error('directory offline')
        }
        await click('保留方案并结束')
        if(outcome==='directory-failure'){
          expect(wrapper.text()).toContain('Excel方案已保留，但目录回读失败')
          expect(wrapper.text()).toContain('编码回写已确认')
          delete state.http.beforeDefinitionRead
          await click('刷新')
          expect(wrapper.text()).not.toContain('目录回读失败')
        }
        const row=wrapper.getComponent(RendererTable).findAll('tbody tr').find(item=>item.text().includes('新增目录方案'))
        expect(row?.text()).toContain('EXCEL-NEW')
        expect(row?.text()).not.toContain('EXCEL1')
        const design=row?.findAll('button').find(button=>button.text()==='设计')
        expect(design).toBeDefined()
        await design!.trigger('click')
        await flushPromises()
        expect(wrapper.getComponent({name:'ExcelEditorStub'}).props('schemeRowid')).toBe(id)
        expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
        expect(wrapper.text()).toContain('编码回写已确认')
        expect(wrapper.text()).not.toContain('未确认回写')
        expect(state.http.saves).toHaveLength(2)
        expect(state.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)?.['coding']).toBe('EXCEL-NEW')
      }
      else if(outcome==='conflict-end'){expect(wrapper.text()).toContain('冲突');await click('保留方案并结束');expect(wrapper.text()).toContain('已领码，未确认回写')
        const row=wrapper.getComponent(RendererTable).findAll('tbody tr').find(item=>item.text().includes('新增目录方案'))
        expect(row?.text()).toContain('EXTERNAL')
        expect(row?.text()).not.toContain('EXCEL-NEW')
        expect(wrapper.text()).toContain('方案已保留；编码处理未标记完成');expect(wrapper.findComponent(RendererForm).exists()).toBe(false);expect(state.http.saves).toHaveLength(1);expect(state.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)?.['coding']).toBe('EXTERNAL');await router.push('/other');expect(router.currentRoute.value.path).toBe('/other')}
      else if(outcome==='read-failure-end'){const reads=state.http.reads.length;await click('保留方案并结束');expect(wrapper.text()).toContain('本次未派发领码请求');expect(wrapper.text()).toContain('方案已保留；编码处理未标记完成');expect(wrapper.findComponent(RendererForm).exists()).toBe(false);expect(state.http.reads).toHaveLength(reads);expect(state.http.saves).toHaveLength(1);expect((state.http as TopicBackend).allocations).toBe(0);await router.push('/other');expect(router.currentRoute.value.path).toBe('/other')}
      else{expect(wrapper.findComponent(RendererForm).exists()).toBe(false);expect(state.http.saves).toHaveLength(2);expect(state.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)).toMatchObject({solutionName:'新增目录方案',coding:'EXCEL-NEW'})}
      expect((state.http as TopicBackend).allocations).toBe(outcome==='read-failure-end'?0:1)
    }
  })
  it('keeps a confirmed Excel scheme distinct from a directory read blocked by a later draft',async()=>{
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/catalog',component:Excel,meta:{blueprintScenarioId:EXCEL}}]})
    await router.push('/catalog')
    await router.isReady()
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'))
    const click=async(label:string)=>{
      const button=wrapper.findAll('button').find(item=>item.text()===label)
      expect(button,label).toBeDefined()
      await button!.trigger('click')
      await flushPromises()
    }
    const list=wrapper.getComponent(SparkPageRenderer).props('pageRuntime').getDataSet(EXCEL)!.getView('Base_Import_solution')!
    await click('新增方案')
    const form=wrapper.getComponent(RendererForm)
    const name=form.findAllComponents(FieldText).find(field=>field.props('field')==='solutionName')!
    await name.get('input').setValue('原方案已确认')
    await flushPromises()
    state.http.beforeDefinitionRead=async table=>{
      if(table==='Base_Import_solution'&&state.http.saves.length===2){
        delete state.http.beforeDefinitionRead
        list.updateEditingValue('E1','solutionName','后到目录草稿')
      }
    }
    await click('保存方案')
    expect(state.http.saves).toHaveLength(2)
    expect(state.http).toHaveProperty('allocations',1)
    expect(list.getEditingRow('E1')?.['solutionName']).toBe('后到目录草稿')
    expect(wrapper.text()).toContain('Excel方案和编码已确认，但目录回读失败')
    expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
    list.discardPendingChanges(['E1'])
    await flushPromises()
    await click('刷新')
    expect(wrapper.text()).not.toContain('目录回读失败')
    expect(state.http.saves).toHaveLength(2)
    expect(state.http).toHaveProperty('allocations',1)
  })
  it.each(['cancel','save','unknown','withdrawn'] as const)('edits the original Excel scheme through its native row with %s',async outcome=>{
    state.http.records['Base_Import_solution']!.push({rowid:'E2',coding:'KEEP2',solutionName:'另一个方案',description:'keep',dataSetId:'S1'})
    state.http.records['Base_Import_solution']![0]!['templatePath']='keep-template.xlsx'
    const loading=vi.spyOn(LowcodeExcelImport,'loadCatalog'),router=createRouter({history:createMemoryHistory(),routes:[{path:'/catalog',component:Excel,meta:{blueprintScenarioId:EXCEL}},{path:'/other',component:{template:'<div>other</div>'}}]});await router.push('/catalog');await router.isReady()
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper);await vi.waitFor(()=>expect(wrapper.text()).toContain('订单导入'));const loaded=loading.mock.results[0];loading.mockRestore();if(loaded?.type!=='return')throw Error('Catalog load missing');const ds=await loaded.value
    const row=wrapper.getComponent(RendererTable).findAll('tbody tr')[0]!;const edit=row.findAll('button').find(button=>button.text()==='编辑');expect(edit,'row edit action').toBeDefined();await edit!.trigger('click');await flushPromises()
    const form=wrapper.getComponent(RendererForm);expect(form.props('contextRowId')).toBe('E1');ds.getView('Base_Import_solution')!.setCurrentRowById('E2');await flushPromises()
    const name=form.findAllComponents(FieldText).find(field=>field.props('field')==='solutionName')!;await name.get('input').setValue('  修改后的方案  ');await flushPromises();await router.push('/other');expect(router.currentRoute.value.path).toBe('/catalog')
    const click=async(label:string)=>{const button=wrapper.findAll('button').find(item=>item.text()===label);expect(button,label).toBeDefined();await button!.trigger('click');await flushPromises()}
    if(outcome==='cancel'){await click('取消修改');expect(state.http.saves).toEqual([]);expect(state.http.records['Base_Import_solution']![0]?.['solutionName']).toBe('订单导入')}
    else if(outcome==='withdrawn'){
      const save=ds.saveChanges.bind(ds)
      vi.spyOn(ds,'saveChanges').mockImplementationOnce(options=>{
        ds.getView('Base_Import_solution')!.discardPendingChanges(['E1'])
        return save(options)
      })
      await click('保存方案')
      expect(state.http.saves).toEqual([])
      expect(wrapper.findComponent(RendererForm).exists()).toBe(true)
      expect(wrapper.text()).toContain('原记录没有已确认的保存回执')
      return
    }else{
      if(outcome==='unknown')state.http.failAfterWrite=true
      await click('保存方案');expect(state.http.saves).toHaveLength(1)
      if(outcome==='unknown'){
        expect(wrapper.findAll('button').find(button=>button.text()==='取消修改')?.attributes('disabled')).toBeDefined()
        const save=vi.spyOn(ds,'saveChanges'),verify=vi.spyOn(ds,'verifySaveJournalAndRead')
        await click('核验保存结果')
        expect(save).not.toHaveBeenCalled();expect(verify).toHaveBeenCalledOnce();expect(state.http.saves).toHaveLength(1)
      }
      expect(state.http.records['Base_Import_solution']![0]).toMatchObject({rowid:'E1',solutionName:'修改后的方案',coding:'EXCEL1',templatePath:'keep-template.xlsx'})
      expect(state.http.records['Base_Import_solution']![1]?.['solutionName']).toBe('另一个方案')
    }
    expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
  })
  it.each(['cancel','save'])('binds trigger conditions to the original definition and guards unapplied input before %s',async outcome=>{
    const originalFilter=DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'Count',operator:'eq',value:0}))
    Object.assign(state.http.records['Base_WorkflowDefinition']![0]!,{version:'1',tblid:'T1',tblName:'Orders',filter:originalFilter})
    state.http.records['Base_TblField']=[{rowid:'F1',tblid:'T1',enname:'Count',cnname:'数量',DataType:'INT'},{rowid:'OTHER',tblid:'T2',enname:'HiddenOther',cnname:'其他表',DataType:'VARCHAR'}]
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    const click=async(label:string)=>{const b=wrapper.findAllComponents(RendererButton).find(b=>b.props('label')===label)!;b.vm.$emit('click');await flushPromises()}
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises();await click('编辑定义')
    await vi.waitFor(()=>expect(wrapper.findComponent(RendererFilterExpression).exists()).toBe(true))
    const filter=wrapper.getComponent(RendererFilterExpression)
    await vi.waitFor(()=>expect(filter.props('readonly')).toBe(false))
    expect(filter.props('dataViewKey')).toBe(`${WORKFLOW}@Base_WorkflowDefinition@edit`)
    expect(filter.props('columns')).toEqual([{name:'Count',label:'数量',type:'int'}])
    const editor=filter.getComponent({name:'FilterExpressionEditor'})
    editor.props('onEditingChange')(true);await flushPromises()
    expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(true)
    expect(wrapper.findAllComponents(RendererButton).find(b=>b.props('label')==='选择触发表')!.props('disabled')).toBe(true)
    await click('保存定义');expect(state.http.saves).toEqual([]);expect(wrapper.text()).toContain('请先应用或取消触发条件编辑')
    await click('取消定义修改');expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(false)
    filter.getComponent({name:'FilterExpressionEditor'}).vm.$emit('update:modelValue',{field:'Count',operator:'eq',value:2});await flushPromises()
    if(outcome==='cancel'){await click('取消定义修改');expect(state.http.saves).toEqual([]);expect(state.http.records['Base_WorkflowDefinition']![0]!['filter']).toBe(originalFilter)}
    else{
      await click('保存定义');expect(state.http.saves).toHaveLength(1)
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
      const stored=state.http.records['Base_WorkflowDefinition']![0]!['filter'];expect(typeof stored).toBe('string')
      expect(DataViewFilterCodec.parseStored(typeof stored==='string'?stored:undefined)?.toJSON()).toEqual({field:'Count',operator:'eq',value:2})
      expect(state.http.saves[0]?.table).toBe('Base_WorkflowDefinition')
    }
  })
  it.each(['start-event','start-event-conflict','start-event-other','start-event-hidden','start','start-moved','start-hidden','start-trial','start-changed','browse','read','changed-node','changed-output','other-definition','hidden','changed','database','registration','field-registration','missing-registration'])('checks one run from the selected workflow through both registered models (%s)',async mode=>{
    const run={rowid:'I1',workflow_id:mode==='other-definition'?'W2':'W1',status:'RUNNING'}
    state.http.records['Base_Workflow_Instance']=[run,{...run,rowid:'I2'},{...run,rowid:'I3',workflow_id:'W3'}]
    state.http.records['Base_Workflow_NodeInstance']=[
      {rowid:'S1',workflow_instance_id:'I1',node_id:'N1',status:'SUCCESS',retry_count:0,output_params:'[{"value":"private"}]'},
      {rowid:'S3',workflow_instance_id:'I1',node_id:'N1',status:'FAILED',retry_count:2,error_message:'条目失效'},
      {rowid:'S2',workflow_instance_id:'I2',node_id:'N2',status:'FAILED'},
    ]
    const fromStart=mode.startsWith('start')
    const event=mode.startsWith('start-event')
    const answers=event?['S2','eventId','sensitive']:[fromStart?'S2':'I1']
    if(fromStart){
      state.http.records['Base_WorkflowNodeDefinition']=[{rowid:'N2',workflow_id:'W1',position_type:mode==='start-moved'?1:0}]
      const entry=state.http.records['Base_Workflow_NodeInstance']![2]!
      entry['input_params']=JSON.stringify({N2:[{business:'sensitive'}],other:[{}]})
      if (event) {
        entry['status']='SUCCESS'
        entry['input_params']=JSON.stringify({N2:[{eventId:mode==='start-event-other'?'other':'sensitive'}]})
        entry['output_params']=JSON.stringify([{eventId:'sensitive'}])
        state.http.records['Base_Workflow_NodeInstance']!.push({rowid:'S4',workflow_instance_id:'I2',node_id:'N4',status:'RUNNING',
          input_params:JSON.stringify({N2:[{eventId:mode==='start-event-conflict'?'other':'sensitive'}]})})
        if (mode==='start-event-hidden') state.http.hiddenFields['Base_Workflow_NodeInstance']=['output_params']
      }
      if(mode==='start-trial')entry['workflow_instance_id']='virtual'
      if(mode==='start-hidden')state.http.hiddenFields['Base_Workflow_NodeInstance']=['input_params']
      let reads=0
      if(mode==='start-changed')state.http.beforeDefinitionRead=async table=>{
        if(table==='Base_Workflow_NodeInstance' && ++reads===5) entry['input_params']=JSON.stringify({N2:[{business:'other'}]})
      }
    }
    if(mode==='hidden')state.http.hiddenFields['Base_Workflow_NodeInstance']=['status']
    if(mode==='missing-registration')state.instanceSource.sourceTableId=''
    if(mode==='database'||mode==='registration'||mode==='field-registration')state.http.beforeDefinitionRead=async table=>{
      if(table!=='Base_Workflow_NodeInstance')return
      if(mode==='database')state.instanceSource.sourceId='NEW-DB'
      else if(mode==='field-registration')state.statusFieldId='OTHER-FIELD'
      else state.instanceSource.sourceTableId='OTHER'
    }
    if(mode==='changed')state.http.beforeDefinitionRead=async table=>{if(table==='Base_Workflow_NodeInstance')run.status='FAILED'}
    let detailReads=0
    if(mode==='read'||mode==='changed-node'||mode==='changed-output')state.http.beforeDefinitionRead=async table=>{
      if(table!=='Base_Workflow_NodeInstance'||++detailReads!==2)return
      const rows=state.http.records['Base_Workflow_NodeInstance']!
      if(mode==='changed-node')rows[1]!['retry_count']=3
      if(mode==='changed-output')rows[0]!['output_params']='[{"value":"other"}]'
      rows.reverse()
    }
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const host=defineComponent({setup(){
      useSparkComponent({type:'instance-host'}).sparkProvide(PAGE_SERVICE,{...createTestPageService(router),showPrompt:async()=>answers.shift()??null})
      return ()=>h(RouterView)
    }})
    const wrapper=mount(host,{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises()
    if(fromStart){
      wrapper.findAllComponents(RendererButton).find(button=>button.props('label')===(event?'核对原事件':'按起始执行查实例'))?.vm.$emit('click')
      await vi.waitFor(()=>expect(wrapper.text()).toContain(mode==='start-event'?'原事件在起始输入和输出中均唯一命中。起始执行 S2':mode==='start'?'起始执行 S2，节点 N2，输入 1 行。实例 I2 执行中':'未能核对运行实例'))
      if (mode==='start-event') expect(wrapper.text()).toContain('共享输入命中原事件的执行记录：S4')
      expect(wrapper.text()).not.toContain('sensitive')
      expect(wrapper.text()).not.toContain('实例 I1')
      expect(state.http.saves).toHaveLength(0)
      return
    }
    if (mode==='browse') {
      wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='运行记录')?.vm.$emit('click')
      await vi.waitFor(()=>expect(wrapper.findComponent(DataViewEntityPickerDialog).exists()).toBe(true))
      const dialog=wrapper.getComponent(DataViewEntityPickerDialog)
      const actions=()=>dialog.findAllComponents(RendererButton).filter(button=>button.props('label')==='查看步骤')
      await vi.waitFor(()=>expect(actions()).toHaveLength(2))
      expect(state.http.reads.find(request=>request.table==='Base_Workflow_Instance')?.data).toMatchObject({PageParam:{index:1,size:20}})
      expect(dialog.text()).not.toContain('I3')
      await actions()[1]?.trigger('click')
      await vi.waitFor(()=>expect(wrapper.text()).toContain('实例 I2 执行中'))
      expect(wrapper.text()).toContain('节点 N2 失败')
      expect(wrapper.text()).not.toContain('节点 N1')
      expect(state.http.saves).toHaveLength(0)
      return
    }
    const action=wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='核对运行实例')
    expect(action).toBeDefined()
    action?.vm.$emit('click')
    await vi.waitFor(()=>expect(wrapper.text()).toContain(mode==='read'?'实例 I1 执行中':'未能核对运行实例'))
    expect(wrapper.text().includes('节点 N1 成功')).toBe(mode==='read')
    if (mode==='read') {
      expect(detailReads).toBe(2)
      expect(wrapper.text()).toContain('输出定位 S1/output_params')
      expect(wrapper.text()).not.toContain('private')
      expect(wrapper.text()).toContain('记录 S3），重试 2 次，失败原因 条目失效')
    }
    expect(wrapper.text()).not.toContain('节点 N2')
    expect(state.http.saves).toHaveLength(0)
  })

  it.each(['adopt','decline','manual-edit','close','invalid','denied','resume','resume-edited','tool-check'])('settles a Cron candidate with %s against the original definition',async outcome=>{
    Object.assign(state.http.records['Base_WorkflowDefinition']![0]!,{version:'1',activeType:'time',timeExp:'0 0 8 * * ?'})
    if(outcome==='denied')state.http.readonlyFields['Base_WorkflowDefinition']=['timeExp']
    vi.stubEnv('VITE_AI_DATA_ENTRY_AGENTS','{"tenant":"AGENT1"}')
    let finish:((candidate:string)=>void)|undefined
    const run=vi.spyOn(AiTurnDraftRunner.prototype,'run').mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
  const interrupted=outcome==='resume'||outcome==='resume-edited'
  const pending=vi.spyOn(AiTurnDraftRunner.prototype,'pendingRead','get')
  const resume=vi.spyOn(AiTurnDraftRunner.prototype,'resume')
  const pointer={turnId:'TURN',agentId:'AGENT1',conversationId:'C1'}
  if(interrupted){
    run.mockRejectedValueOnce(Error('读取中断'))
    pending.mockReturnValue(pointer)
    resume.mockResolvedValueOnce({...pointer,status:'COMPLETED',draft:'0 0 9 * * ?'})
  }
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const confirm=vi.fn(async()=>outcome!=='decline')
    const showPrompt=vi.fn(async()=>'每天九点')
    const host=defineComponent({setup(){
      useSparkComponent({type:'cron-test-host'}).sparkProvide(PAGE_SERVICE,{
        ...createTestPageService(router),showPrompt,showConfirm:confirm,
      })
      return ()=>h(RouterView)
    }})
    try{
      const wrapper=mount(host,{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
      await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
      const click=async(label:string)=>{const b=wrapper.findAllComponents(RendererButton).find(b=>b.props('label')===label);expect(b?.props('label')).toBe(label);b?.vm.$emit('click');await flushPromises()}
      await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises();await click('编辑定义')
      await vi.waitFor(()=>expect(wrapper.findComponent(RendererForm).exists()).toBe(true))
      const cron=wrapper.getComponent(RendererForm).findAllComponents(FieldText).find(f=>f.props('field')==='timeExp')!
      if (outcome==='tool-check') {
        const inspect=vi.spyOn(AiTurnDraftRunner.prototype,'inspectTools').mockResolvedValueOnce({...pointer,
          status:'WAITING_APPROVAL',replayAllowed:false,items:[{toolCallId:'K1',toolName:'read',state:'WAITING_APPROVAL',pending:true}]})
        try {
          showPrompt.mockResolvedValueOnce('C1').mockResolvedValueOnce('TURN')
          await click('核对原 AI 工具')
          expect(inspect).toHaveBeenCalledWith({conversationId:'C1',turnId:'TURN'},expect.any(AbortSignal))
          await vi.waitFor(()=>expect(document.body.textContent).toContain('read（K1）等待审批'))
          expect(run).not.toHaveBeenCalled()
          expect(state.http.saves).toEqual([])
        } finally {inspect.mockRestore()}
        return
      }
      await click('AI 生成时间表达式')
      if(outcome==='denied'){
        expect(showPrompt).not.toHaveBeenCalled()
        expect(run).not.toHaveBeenCalled()
        expect(state.http.saves).toEqual([])
        return
      }
      expect(run).toHaveBeenCalledWith(expect.stringContaining('每天九点'),expect.any(AbortSignal))
    if(interrupted){
      if(outcome==='resume-edited')await cron.get('input').setValue('0 0 10 * * ?')
      await click('复查原时间表达式')
      expect(showPrompt).toHaveBeenCalledTimes(1)
      expect(run).toHaveBeenCalledTimes(1)
      if(outcome==='resume-edited'){
        expect(resume).not.toHaveBeenCalled()
        expect(confirm).not.toHaveBeenCalled()
        expect(cron.get('input').element.value).toBe('0 0 10 * * ?')
        return
      }
      expect(resume).toHaveBeenCalledWith(pointer,expect.any(AbortSignal))
      expect(cron.get('input').element.value).toBe('0 0 9 * * ?')
      expect(state.http.saves).toEqual([])
      return
    }
      if(outcome==='manual-edit')await cron.get('input').setValue('0 0 10 * * ?')
      if(outcome==='close'){
        expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
        await click('关闭定义')
        expect(run.mock.calls[0]?.[1]?.aborted).toBe(true)
      }
      finish?.(outcome==='invalid'?'0 0 99 * * ?':'0 0 9 * * ?');await flushPromises()
      expect(state.http.saves).toEqual([])
      if(outcome==='close')expect(confirm).not.toHaveBeenCalled()
      else if(outcome==='invalid'){
        expect(confirm).not.toHaveBeenCalled()
        expect(cron.get('input').element.value).toBe('0 0 8 * * ?')
      }else if(outcome==='manual-edit'){
        expect(confirm).not.toHaveBeenCalled()
        expect(cron.get('input').element.value).toBe('0 0 10 * * ?')
      }else{
        expect(confirm).toHaveBeenCalledWith(expect.stringContaining('0 0 9 * * ?'),expect.any(String))
        expect(cron.get('input').element.value).toBe(outcome==='adopt'?'0 0 9 * * ?':'0 0 8 * * ?')
      }
      if(outcome==='adopt'){
        await click('保存定义')
        expect(state.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid:'W1',timeExp:'0 0 9 * * ?'})])
        expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
        await click('关闭定义')
        await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises()
        await click('编辑定义')
        await vi.waitFor(()=>expect(wrapper.findComponent(RendererForm).exists()).toBe(true))
        expect(wrapper.getComponent(RendererForm).findAllComponents(FieldText).find(f=>f.props('field')==='timeExp')?.get('input').element.value).toBe('0 0 9 * * ?')
      }
    }finally{resume.mockRestore();pending.mockRestore();run.mockRestore();vi.unstubAllEnvs()}
  })
  it.each(['save','cancel','wrong-key','wrong-version','wrong-cron','hidden-cron','wrong-filter'])('edits trigger type and Cron through standard bound fields and %s',async outcome=>{
    Object.assign(state.http.records['Base_WorkflowDefinition']![0]!,{version:'1',activeType:'table',timeExp:'original-expression',tblid:'KEEP_TABLE',filter:'keep-filter',tableOperate:'add,edit'})
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const wrapper=mount(withTestPageService(Workflow,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    const click=async(label:string)=>{const b=wrapper.findAllComponents(RendererButton).find(b=>b.props('label')===label)!;expect(b.props('disabled')).not.toBe(true);b.vm.$emit('click');await flushPromises()}
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises();await click('编辑定义')
    await vi.waitFor(()=>expect(wrapper.findComponent(RendererForm).exists()).toBe(true))
    const form=wrapper.getComponent(RendererForm),radio=form.getComponent(FieldRadio)
    expect(radio.props('field')).toBe('activeType')
    await radio.findAllComponents({name:'ElRadio'}).find(r=>r.props('value')==='time')!.get('input').setValue(true)
    const cron=form.findAllComponents(FieldText).find(f=>f.props('field')==='timeExp')!
    await cron.get('input').setValue('0 0 9 * * ?');await flushPromises()
    const operations=form.getComponent(FieldCheckboxGroup)
    expect(operations.props('field')).toBe('tableOperate');expect(operations.props('valueMode')).toBe('separated-string')
    const checkboxes=operations.findAllComponents({name:'ElCheckbox'})
    expect(checkboxes.find(c=>c.props('label')==='add')!.get('input').element.checked).toBe(true)
    expect(checkboxes.find(c=>c.props('label')==='edit')!.get('input').element.checked).toBe(true)
    await checkboxes.find(c=>c.props('label')==='delete')!.get('input').setValue(true);await flushPromises()
    expect(state.http.saves).toEqual([])
    if(outcome==='cancel'){
      await click('取消定义修改');expect(cron.get('input').element.value).toBe('original-expression');expect(state.http.saves).toEqual([])
      expect(operations.findAllComponents({name:'ElCheckbox'}).find(c=>c.props('label')==='delete')!.get('input').element.checked).toBe(false)
    }else{
      const table='Base_WorkflowDefinition',original=state.http.records[table]![0]!
      if(outcome!=='save')state.http.beforeSave=async()=>{
        state.http.beforeDefinitionRead=async name=>{
          if(name!==table)return
          if(outcome==='hidden-cron')state.http.hiddenFields[table]=['timeExp']
          const overrides=outcome==='wrong-key'?{rowid:'W2'}:outcome==='wrong-version'?{version:'2'}:
            outcome==='wrong-cron'?{timeExp:'0 0 10 * * ?'}:outcome==='wrong-filter'?{filter:''}:{}
          state.http.records[table]=[{...original,...overrides}]
        }
      }
      await click('保存定义');expect(state.http.saves).toHaveLength(1)
      if(outcome!=='save'){
        expect(wrapper.text()).toContain('定义保存已确认，目录刷新失败')
        state.http.beforeDefinitionRead=async()=>{}
        state.http.hiddenFields[table]=[]
        state.http.records[table]=[original]
        await cron.get('input').setValue('0 0 11 * * ?');await flushPromises()
        await click('重读定义目录')
        expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
        expect(cron.get('input').element.value).toBe('0 0 11 * * ?')
        expect(state.http.saves).toHaveLength(1)
      }
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
      expect(wrapper.findAllComponents(RendererButton).some(item=>item.props('label')==='重读定义目录')).toBe(false)
      expect(state.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid:'W1',activeType:'time',timeExp:'0 0 9 * * ?',tableOperate:'add,edit,delete'})])
    }
    expect(state.http.records['Base_WorkflowDefinition']![0]).toMatchObject({tblid:'KEEP_TABLE',filter:'keep-filter',tableOperate:outcome==='cancel'?'add,edit':'add,edit,delete'})
  })
  it.each(['cancel-picker','confirm-cancel','confirm-save','search-empty','separate-table-keys'])('uses the real trigger selector with %s through the original definition view',async outcome=>{
    if(outcome==='separate-table-keys'){
      const {Base_WorkflowDefinition:definition,_base_dbInfo:databaseRows,_Base_TblList:tableRows,Base_TblField:fieldRows,workflowStatus:statusRows}=workflowCatalog.tables
      const definitionRows={...definition,columns:definition.columns.map(column=>column.optionsView
        ? {...column,optionsView:{...column.optionsView,tableName:'statusRows'}} : column)}
      topicTexts[WORKFLOW]=JSON.stringify({...workflowCatalog,tables:{definitionRows,databaseRows,tableRows,fieldRows,statusRows},
        viewCascades:workflowCatalog.viewCascades.map(cascade=>({...cascade,parentTable:'databaseRows',childTable:'tableRows'}))})
      state.http.records['Base_TblField']=[
        {rowid:'F1',tblid:'T1',enname:'Count',cnname:'数量',DataType:'INT'},
        {rowid:'F2',tblid:'T2',enname:'Other',cnname:'另一张表',DataType:'VARCHAR'},
      ]
    }
    Object.assign(state.http.records['Base_WorkflowDefinition']![0]!,{version:'1',dbName:'old_db',tblName:'OldTable',tblid:'OLD',filter:'old-filter'})
    state.http.records['_base_dbInfo']=[{Id:'D1',Name:'physical_db',Remark:'显示备注'},{Id:'D2',Name:'other_db'}]
    state.http.records['_Base_TblList']=[{rowid:'T1',dbid:'D1',tblname:'Orders',tbldesc:'订单'},{rowid:'T2',dbid:'D2',tblname:'Other',tbldesc:'其他'}]
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.getComponent(RendererTable).text()).toContain('入库流程'))
    const click=async(label:string)=>{const b=wrapper.findAllComponents(RendererButton).find(b=>b.props('label')===label)!;expect(b,label).toBeDefined();expect(b.props('disabled')).not.toBe(true);b.vm.$emit('click');await flushPromises()}
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises();await click('触发表…')
    await vi.waitFor(()=>expect(wrapper.findComponent(WorkflowTrigger).exists()).toBe(true))
    const picker=wrapper.getComponent(WorkflowTrigger)
    await vi.waitFor(()=>expect(picker.findComponent(FieldSelect).exists()).toBe(true))
    const database=picker.getComponent(FieldSelect)
    expect(database.props('dataMember')).toBe('value');expect(database.props('dataViewKey')).toBe(`${WORKFLOW}@_base_dbInfo@default`)
    await database.get('.el-select__wrapper').trigger('click');await flushPromises()
    await database.findAllComponents({name:'ElOption'}).find(option=>option.props('label')==='physical_db')!.trigger('click');await flushPromises()
    const table=picker.getComponent(RendererTable)
    await vi.waitFor(()=>expect(table.text()).toContain('Orders'));expect(table.text()).not.toContain('Other')
    await table.get('tbody tr').trigger('click');await flushPromises()
    if(outcome==='search-empty'){
      const filters=picker.getComponent(RendererFilter);filters.vm.filterModel['tblname']='Other';await filters.vm.search();await flushPromises()
      expect(table.text()).not.toContain('Orders');expect(table.text()).not.toContain('Other')
      expect(picker.findAllComponents(RendererButton).find(b=>b.props('label')==='确认触发表')!.props('disabled')).toBe(true)
    }
    const cancelled=outcome==='cancel-picker'||outcome==='search-empty'
    if(cancelled)await click('取消选择');else await click('确认触发表')
    expect(wrapper.findComponent(WorkflowTrigger).exists()).toBe(false);expect(state.http.saves).toEqual([])
    const form=wrapper.getComponent(RendererForm),targetName=()=>form.findAllComponents(FieldText).find(field=>field.props('field')==='tblName')!.get('input').element.value
    expect(targetName()).toBe(cancelled?'OldTable':'Orders')
    if(outcome==='separate-table-keys'){
      await vi.waitFor(()=>expect(form.getComponent(RendererFilterExpression).props('columns')).toEqual([{name:'Count',label:'数量',type:'int'}]))
      expect(form.getComponent(RendererFilterExpression).props('readonly')).toBe(false)
    }
    if(outcome==='confirm-save'||outcome==='separate-table-keys'){
      await click('保存定义');expect(state.http.saves.map(save=>save.table)).toEqual(['Base_WorkflowDefinition'])
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
      expect(state.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid:'W1',dbName:'physical_db',tblName:'Orders',tblid:'T1',filter:''})])
    }else{await click('取消定义修改');expect(targetName()).toBe('OldTable');expect(state.http.saves).toEqual([])}
  })
  it.each(['confirmed','lost-receipt','invalid-name','scope-changed','catalog-refresh-failed','catalog-cancel','catalog-mutated','catalog-exit','sequential','status-selection','status-version','status-original','status-trigger','status-label','status-duplicate','status-replaced','status-hidden','status-finished','status-paged','status-replaced-run','status-late','status-source','status-busy','status-ready','version-only'])('edits and cancels an existing definition with %s without touching other definitions',async outcome=>{
    state.http.records['Base_WorkflowDefinition']![0]!['version']='1'
    state.http.records['Base_WorkflowDefinition']![0]!['status']=2
    state.http.records['workflowStatus']=[{rowid:'STATUS1',val:1,txt:'已启用',ordIdx:1},{rowid:'STATUS2',val:2,txt:'停用',ordIdx:2}]
    state.http.records['Base_WorkflowDefinition']!.push({rowid:'W2',name:'另一个流程',workflow_key:'KEEP',status:'1',version:'1'})
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}},{path:'/other',component:{template:'<div>other</div>'}}]})
    await router.push(path);await router.isReady()
    const wrapper=mount(withTestPageService(RouterView,router),{attachTo:document.body,global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    const click=async(label:string)=>{const button=wrapper.findAllComponents(RendererButton).find(button=>button.props('label')===label);expect(button,label).toBeDefined();expect(button!.props('disabled')).not.toBe(true);button!.vm.$emit('click');await flushPromises()}
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises();await click('编辑定义')
    await vi.waitFor(()=>expect(wrapper.getComponent(RendererDialog).props('title')).toBe('映射信息设置'))
    await vi.waitFor(()=>expect(wrapper.findComponent(RendererForm).exists()).toBe(true))
    const field=()=>wrapper.getComponent(RendererForm).findAllComponents(FieldText).find(item=>item.props('field')==='name')!
    await field().get('input').setValue('待取消');await flushPromises()
    await router.push('/other');expect(router.currentRoute.value.path).toBe(path)
    await click('取消定义修改')
    expect(field().get('input').element.value).toBe('入库流程');expect(state.http.saves).toEqual([])
    await field().get('input').setValue(outcome==='invalid-name'?'   ':'正式修改');await flushPromises()
    if(outcome.startsWith('status-')){
      const status=wrapper.getComponent(RendererForm).getComponent(FieldSelect)
      await status.get('.el-select__wrapper').trigger('click');await flushPromises()
      const option=status.findAllComponents({name:'ElOption'}).find(item=>item.props('label')==='已启用')!
      expect(option).toBeDefined();await option.trigger('click');await flushPromises()
    }
    if(outcome==='version-only'){
      const version=wrapper.getComponent(RendererForm).findAllComponents(FieldText).find(item=>item.props('field')==='version')!
      await version.get('input').setValue('2');await flushPromises()
    }
    if(['status-finished','status-paged','status-replaced-run'].includes(outcome)){
      const rows=Array.from({length:outcome==='status-paged'?24:1},(_,i)=>({rowid:`I${i}`,workflow_id:'W1',status:'SUCCESS'}))
      state.http.paginatedTables.add('Base_Workflow_Instance')
      state.http.records['Base_Workflow_Instance']=rows
      state.http.beforeSave=async()=>{
        if(outcome==='status-replaced-run')rows.shift()
        rows.push({rowid:'Z',workflow_id:'W1',status:'FAILED'})
      }
      await click('保存定义')
      expect(wrapper.text()).toContain('可见运行记录已变化')
      await click('重读定义目录')
      expect(wrapper.text()).not.toContain('目录刷新失败')
      expect(state.http.saves).toHaveLength(1)
      return
    }
    if(outcome==='status-late'||outcome==='status-source'){
      const source=state.statusFieldId
      state.http.beforeSave=async()=>{
        if(outcome==='status-late')state.http.records['Base_Workflow_Instance']=[{rowid:'NEW',workflow_id:'W1',status:'RUNNING'}]
        else state.statusFieldId='MOVED'
      }
      await click('保存定义')
      expect(wrapper.text()).toContain(outcome==='status-late'?'保存后查到待执行':'定义保存已确认，目录刷新失败')
      state.statusFieldId=source
      if(outcome==='status-late')state.http.records['Base_Workflow_Instance']=[{rowid:'NEW',workflow_id:'W1',status:'SUCCESS'}]
      await click('重读定义目录')
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
      expect(state.http.saves).toHaveLength(1)
      return
    }
    if(outcome==='version-only'||outcome.startsWith('status-')&&outcome!=='status-selection'){
      const definition=state.http.records['Base_WorkflowDefinition']![0]!, options=state.http.records['workflowStatus']!
      if(outcome==='status-version'||outcome==='version-only')definition['version']='3'
      if(outcome==='status-original')definition['status']=1
      if(outcome==='status-trigger')definition['timeExp']='0 0 8 * * ?'
      if(outcome==='status-busy'||outcome==='status-ready')state.http.records['Base_Workflow_Instance']=[
        {rowid:'I1',workflow_id:'W1',status:outcome==='status-busy'?'RUNNING':'READY'},
      ]
      if(outcome==='status-label')options[0]!['txt']='停用'
      if(outcome==='status-duplicate')options.push({rowid:'OTHER',val:'1',txt:'其他状态'})
      if(outcome==='status-replaced')options[0]!['rowid']='OTHER'
      if(outcome==='status-hidden')state.http.hiddenFields['workflowStatus']=['txt']
      await click('保存定义')
      expect(state.http.saves).toHaveLength(0)
      expect(field().get('input').element.value).toBe('正式修改')
      expect(wrapper.text()).toContain('定义保存前核对失败')
      if(outcome==='status-busy'||outcome==='status-ready')expect(wrapper.text()).toContain('不能变更状态或版本')
      if(['status-version','status-original','status-trigger','version-only'].includes(outcome))
        expect(wrapper.text()).toContain('原定义版本、状态或配置已变化')
      if(outcome==='status-version'||outcome==='version-only'){
        definition['version']='1'
        await click('保存定义')
        expect(state.http.saves).toHaveLength(1)
        expect(state.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid:'W1',name:'正式修改',...(outcome==='version-only'?{version:'2'}:{status:'1'})})])
      }
      return
    }
    if(outcome==='lost-receipt')state.http.failAfterWrite=true
    if(outcome==='scope-changed')state.appId='OTHER_APP'
    if(outcome.startsWith('catalog-'))state.http.beforeSave=async()=>{delete state.http.beforeSave;vi.spyOn(state.runtime,'executeQuery').mockRejectedValueOnce(Error('目录读取失败'))}
    const capture=vi.spyOn(LowcodeWorkflowDefinition,'prepareLifecycle')
    await click('保存定义')
    const originalView=capture.mock.calls[0]?.[0]
    capture.mockRestore()
    if(outcome==='status-selection')expect(wrapper.text()).not.toContain('定义保存前核对失败')
    if(outcome==='scope-changed'){expect(state.http.saves).toEqual([]);return}
    if(outcome==='invalid-name'){
      expect(state.http.saves).toEqual([]);await click('取消定义修改');expect(field().get('input').element.value).toBe('入库流程');return
    }
    if(outcome==='catalog-exit'){
      expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(true)
      await router.push('/other');expect(router.currentRoute.value.path).toBe(path)
      await click('结束核对并关闭')
      expect(wrapper.text()).toContain('定义已保存，目录尚未核实')
      expect(state.http.saves).toHaveLength(1)
      await router.push('/other');expect(router.currentRoute.value.path).toBe('/other')
      return
    }
    if(outcome==='catalog-mutated'){
      const row=originalView?.rows[0]
      if(!row)throw Error('缺少原定义')
      const remote=state.http.records['Base_WorkflowDefinition']![0]!
      row['version']='3';remote['version']='3'
      await click('重读定义目录')
      expect(wrapper.text()).toContain('定义保存已确认，目录刷新失败')
      row['version']='1';remote['version']='1'
      await click('重读定义目录')
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
    }
    if(outcome==='catalog-cancel'){
      await field().get('input').setValue('后续暂存');await flushPromises()
      const finish=wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='结束核对并关闭')!
      expect(finish.props('disabled')).toBe(true)
      finish.vm.$emit('click');await flushPromises()
      expect(field().get('input').element.value).toBe('后续暂存')
      await click('取消定义修改')
      expect(field().get('input').element.value).toBe('正式修改')
      await click('重读定义目录')
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
    }
    if(outcome==='sequential'||outcome==='catalog-cancel'){
      expect(state.http.saves).toHaveLength(1)
      const version=wrapper.getComponent(RendererForm).findAllComponents(FieldText).find(item=>item.props('field')==='version')!
      await version.get('input').setValue('2');await flushPromises()
      await click('保存定义')
      expect(state.http.saves,wrapper.text()).toHaveLength(2)
      expect(state.http.saves[1]?.changed).toEqual([expect.objectContaining({rowid:'W1',version:'2'})])
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
      expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(false)
      return
    }
    if(outcome==='catalog-refresh-failed'){
      expect(wrapper.text()).toContain('定义保存已确认，目录刷新失败')
      expect(state.http.saves).toHaveLength(1)
      await field().get('input').setValue('稍后提交的新草稿');await flushPromises()
      await click('重读定义目录');expect(state.http.saves).toHaveLength(1)
      expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
      expect(field().get('input').element.value).toBe('稍后提交的新草稿')
    }
    if(outcome==='lost-receipt'){
      expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(true)
      expect(wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消定义修改')!.props('disabled')).toBe(true)
      await router.push('/other');expect(router.currentRoute.value.path).toBe(path)
      const ordinarySave=vi.spyOn(DataSet.prototype,'saveChanges')
      try{await click('核验定义保存结果');expect(ordinarySave).not.toHaveBeenCalled()}
      finally{ordinarySave.mockRestore()}
      expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(false)
      expect(wrapper.text()).not.toContain('服务未提供原请求的权威终态')
    }
    expect(state.http.saves).toHaveLength(1)
    expect(state.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid:'W1',name:'正式修改'})])
    expect(state.http.records['Base_WorkflowDefinition']!.find(row=>row['rowid']==='W2')?.['name']).toBe('另一个流程')
    expect(state.http.records['Base_WorkflowDefinition']!.find(row=>row['rowid']==='W1')?.['status']).toBe(outcome==='status-selection'?'1':2)
    expect(wrapper.text()).not.toContain('定义保存已确认，目录刷新失败')
    expect(wrapper.getComponent(RendererTable).text()).toContain('正式修改')
  })
  async function mountWorkflowCatalog(name:string|null='出库流程'){
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const host=defineComponent({setup(){
      useSparkComponent({type:'creation-host'}).sparkProvide(PAGE_SERVICE,{...createTestPageService(router),showPrompt:async()=>name,showConfirm:async()=>true})
      return ()=>h(RouterView)
    }})
    const wrapper=mount(host,{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    const click=async(label:string)=>{
      const button=wrapper.findAll('button').find(entry=>entry.text()===label)
      if(!button)throw Error(wrapper.text())
      await button.trigger('click');await flushPromises()
    }
    return {wrapper,click}
  }
  it.each(['confirmed','lost','wrong-rule','wrong-actor','cancel','collision','lost-insert','lost-write'])('creates the disabled workflow using its original assignment with %s',async mode=>{
    const http=state.http
    if(!(http instanceof TopicBackend))throw Error('fixture missing')
    http.workflowMode=mode
    if(mode==='lost-insert')http.failAfterWrite=true
    http.records['workflowStatus']!.push({rowid:'STATUS2',val:2,txt:'停用',ordIdx:0})
    http.records['Base_CodeDesign']=[{rowid:workflowRule,AppID:state.appId,BusTableName:'Base_WorkflowDefinition',
      BusTableRowid:mode==='wrong-rule'?'OTHER':'WF',KeyFields:'row_id',SaveCodeField:'workflow_key'}]
    http.records['Base_CodeAndBusInfo']=[]
    const {wrapper,click}=await mountWorkflowCatalog(mode==='cancel'?null:' 出库流程 ')
    await click('新增工作流')
    if(mode==='wrong-rule'||mode==='cancel'){
      if(mode==='wrong-rule')await vi.waitFor(()=>expect(wrapper.text()).toContain('领码规则与执行应用'))
      expect(http.saves).toHaveLength(0);expect(http.allocations).toBe(0)
      return
    }
    await vi.waitFor(()=>expect(wrapper.text()).toContain(mode==='confirmed'?'已完成工作流赋码':mode==='collision'?'原工作流初版':'核验原操作'))
    const original=http.records['Base_WorkflowDefinition']!.find(row=>row['name']==='出库流程')!
    expect(original).toMatchObject({status:'2',version:'1',activeType:'table',sysid:state.appId})
    if(mode==='lost-insert'||mode==='lost-write'){
      const inserted=mode==='lost-insert'
      expect(original['workflow_key']).toBe(inserted?'':'WF-007')
      await click('核验原操作')
      expect(http.saves).toHaveLength(inserted?1:2)
      expect(http.allocations).toBe(inserted?0:1)
      expect(wrapper.text()).not.toContain('已完成工作流赋码')
      expect(wrapper.text()).toContain('核验原操作')
      return
    }
    expect(http.allocations).toBe(1)
    if(mode!=='confirmed'){
      expect(http.saves).toHaveLength(1)
      if(mode==='collision'){
        expect(original['workflow_key']).toBe('OTHER')
        return
      }
      expect(original['workflow_key']).toBe('')
      await click('核验原操作')
      if(mode==='wrong-actor'){
        await vi.waitFor(()=>expect(wrapper.text()).toContain('核验原操作'))
        expect(http.saves).toHaveLength(1);expect(http.allocations).toBe(1)
        return
      }
      await vi.waitFor(()=>expect(wrapper.text()).toContain('继续处理原定义'))
      expect(http.saves).toHaveLength(1)
      await click('继续处理原定义')
      await vi.waitFor(()=>expect(wrapper.text()).toContain('已完成工作流赋码'))
    }
    expect(http.allocations).toBe(1)
    expect(http.saves).toHaveLength(2)
    expect(original['rowid']).toMatch(/^[\da-f]{32}$/i)
    expect(http.saves[1]?.changed).toEqual([{rowid:original['rowid'],workflow_key:'WF-007'}])
    const next=await mountWorkflowCatalog()
    await vi.waitFor(()=>expect(next.wrapper.getComponent(RendererTable).text()).toContain('WF-007'))
    const row=next.wrapper.getComponent(RendererTable).findAll('tbody tr').find(entry=>entry.text().includes('WF-007'))!
    await row.trigger('click');await flushPromises()
    await next.click('打开设计')
    await vi.waitFor(()=>expect(next.wrapper.findComponent({name:'WorkflowEditorStub'}).exists()).toBe(true))
    expect(http.saves).toHaveLength(2)
  })
  it.each(['assigned','missing','other-actor','other-app','enabled','null-code','switched'])('reopens a disabled definition without another allocation with %s',async mode=>{
    const http=state.http
    if(!(http instanceof TopicBackend))throw Error('fixture missing')
    http.records['Base_CodeDesign']=[{rowid:workflowRule,AppID:state.appId,BusTableName:'Base_WorkflowDefinition',
      BusTableRowid:'WF',KeyFields:'row_id',SaveCodeField:null}]
    http.records['Base_CodeAndBusInfo']=mode==='missing'?[]:[{rowid:'PROOF',CodeDesignId:workflowRule,BusRowid:'W1',
      Creator:mode==='other-actor'?'OTHER':'U',UesCode:'RETAINED'}]
    Object.assign(http.records['Base_WorkflowDefinition']![0]!,{workflow_key:mode==='null-code'?null:'',status:mode==='enabled'?1:2,
      sysid:mode==='other-app'?'OTHER':state.appId,version:'1',activeType:'table'})
    const {wrapper,click}=await mountWorkflowCatalog()
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises()
    await click('打开设计')
    expect(wrapper.findComponent({name:'WorkflowEditorStub'}).exists()).toBe(false)
    if(mode==='switched')state.appId='new'
    await click('补写工作流编码')
    if(mode==='assigned'){
      await vi.waitFor(()=>expect(wrapper.text()).toContain('已完成工作流赋码'))
      expect(http.saves).toHaveLength(1)
      expect(http.saves[0]?.changed).toEqual([{rowid:'W1',workflow_key:'RETAINED'}])
    }else{
      await vi.waitFor(()=>expect(wrapper.find('[role="alert"]').exists()).toBe(true))
      expect(http.saves).toHaveLength(0)
    }
    expect(http.allocations).toBe(0)
  })
  it('rejects creation when the initial disabled status is unavailable',async()=>{
    const {wrapper,click}=await mountWorkflowCatalog()
    await click('新增工作流')
    expect(wrapper.findComponent({name:'WorkflowEditorStub'}).exists()).toBe(false)
    expect(wrapper.text()).toContain('状态选项不存在或不唯一')
    expect(state.http.saves).toEqual([])
  })
  it.each(['dirty','busy','unknown'])('guards the workflow dialog while %s and permits only a safe explicit discard',async kind=>{
    const path=`/apps/${state.appId}/catalog`
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Workflow,meta:{blueprintScenarioId:WORKFLOW}}]})
    await router.push(path);await router.isReady()
    const wrapper=mount(withTestPageService(Workflow,router),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.text()).toContain('入库流程'))
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click');await flushPromises()
    await wrapper.findAll('button').find(button=>button.text()==='打开设计')!.trigger('click');await flushPromises()
    const editor=wrapper.getComponent({name:'WorkflowEditorStub'})
    await editor.setData({hasPending:kind!=='busy',busy:kind==='busy',unconfirmed:kind==='unknown'})
    expect(wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(true)
    wrapper.getComponent(RendererDialog).vm.$emit('update:modelValue',false);await flushPromises()
    expect(wrapper.findComponent({name:'WorkflowEditorStub'}).exists()).toBe(true)
    const discard=wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='放弃修改并关闭')
    if(kind==='dirty'){
      expect(discard?.props('disabled')).toBe(false);discard!.vm.$emit('click');await flushPromises()
      expect(wrapper.findComponent({name:'WorkflowEditorStub'}).exists()).toBe(false)
    }else if(kind==='unknown')expect(discard?.props('disabled')).toBe(true)
    expect(state.http.saves).toEqual([])
  })
  it.each([
    [Workflow, WORKFLOW, '入库流程', 'workflowId', 'W1', 'Base_WorkflowDefinition'],
    [Excel, EXCEL, '订单导入', 'importConfigId', 'E1', 'Base_Import_solution'],
    [Pdf, PDF, '发票规则', 'ruleId', 'P1', 'Base_FileInspectConfig'],
  ] as const)('renders formal records and passes the original identity downstream for %s', async (page, scenarioId, title, parameter, identity, metaName) => {
    const path = scenarioId === WORKFLOW ? `/apps/${state.appId}/catalog` : '/catalog'
    const router = createRouter({history: createMemoryHistory(), routes: [{path, component: page, meta: {blueprintScenarioId: scenarioId}}]})
    await router.push(path); await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mount(withTestPageService(page, router), {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}}); wrappers.push(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain(title))
    if (scenarioId === EXCEL) await vi.waitFor(() => expect(wrapper.text()).toContain('订单空间'))
    if (scenarioId === WORKFLOW) await vi.waitFor(() => expect(wrapper.text()).toContain('已启用'))
    const open = () => wrapper.findAll('button').find(button => button.text() === '打开设计')!
    expect(open().attributes('disabled')).toBeDefined()
    await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click'); await flushPromises()
    await open().trigger('click'); await flushPromises()
    if (scenarioId === EXCEL || scenarioId === WORKFLOW) {
      expect(push).not.toHaveBeenCalled()
      if(scenarioId===EXCEL)expect(wrapper.getComponent({name:'ExcelEditorStub'}).props('schemeRowid')).toBe(identity)
      else expect(wrapper.getComponent({name:'WorkflowEditorStub'}).props('rowid')).toBe(identity)
      expect(router.currentRoute.value.path).toBe(path)
    } else expect(push).toHaveBeenCalledWith(expect.objectContaining({query: {[parameter]: identity}}))
    expect(state.http.reads.some(read => read.table === metaName)).toBe(true)
    if (scenarioId !== EXCEL) expect(state.http.reads.some(read => read.table === 'Base_UserInfo')).toBe(false)
    expect(state.http.saves).toEqual([])
  })
})
