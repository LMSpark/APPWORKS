import {afterEach,describe,expect,it,vi} from 'vitest'
import {PageRuntime,ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { LowcodeApiError } from '@/platform-adapters/api'
import type {HttpResponse,RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {createWorkflowLayoutExecutor} from '@/platform-adapters/resources/structured-config/workflow-definition/layout/layout-resource'
import {workflowStartParameterAdapter,saveWorkflowStartParameters} from '@/platform-adapters/resources/structured-config/workflow-definition/trigger/start-parameters'
import {ApiBackend} from '../../../api-provider/api-provider.fixture'
import {WORKFLOW_DESIGN,workflowDesignModels,workflowDesignText,workflowDesignCommandBindings} from '../workflow-native-design.fixture'
const pages:PageRuntime[]=[]
afterEach(()=>pages.splice(0).forEach(page=>page.dispose()))
const original={rowid:'P1',Name:'code',Description:'保留说明',FieldType:'string',Value:'0',ValueFun:{kind:'literal',value:false},NodeName:'开始',extra:{keep:0}}
class RestrictedBackend extends ApiBackend{
 constructor(private readonly denied:string|undefined){super()}
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  const response=await super.executeRequest(request)
  if(request.url==='/api/DataOperation/GetData'&&this.denied){
   const body=response.data as {Result:{data:{Items:Array<{lingma_sys_params:{e:string[]}}>}}}
   for(const row of body.Result.data.Items)row.lingma_sys_params.e=row.lingma_sys_params.e.filter(field=>field!==this.denied)
  }
  return response
 }
}
async function fixture(denied?:string){
 const http=new RestrictedBackend(denied)
 http.records={Base_DataSet:[{rowid:'W1',Type:'workflow',inputParams:JSON.stringify([original])},{rowid:'W2',Type:'workflow',inputParams:'[]'}],Base_WorkflowDefinition:[{rowid:'W1'}],Base_WorkflowNodeDefinition:[{rowid:'N1',workflow_id:'W1',position_type:'0',name:'开始',output_mapping:JSON.stringify([{rowid:'P1',Name:'code',keep:false}])},{rowid:'N2',workflow_id:'W2',position_type:'0',name:'其他开始'}]}
 const api=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
 const ds=new LowcodeDataSpaceAssembler(api,http).assemble({config:new ScenarioViewConfig(WORKFLOW_DESIGN,workflowDesignText),...workflowDesignCommandBindings(workflowDesignText,http),space:{dataSpaceId:WORKFLOW_DESIGN,name:'工作流设计'},models:workflowDesignModels(),relations:[],fileExecutors:{WorkflowLayout:createWorkflowLayoutExecutor({api:{removeFile:async()=>{throw Error('unexpected layout delete')},readTextFile:async()=>{throw new LowcodeApiError(404,'missing')}},fileUpload:{uploadWorkingText:async()=>{throw Error('unexpected upload')}},assertCurrent:()=>{}})}}).dataSet
 const page=new PageRuntime({pageId:'workflow-inputs',scenarioIds:[WORKFLOW_DESIGN],scenarioInputs:{[WORKFLOW_DESIGN]:{workflowId:'W1'}},loadScenario:async()=>ds});pages.push(page);await page.load()
 const params=ds.getView('Base_DataSet')!,start=ds.getView('Base_WorkflowNodeDefinition','start')!
 await Promise.all([params.refresh(),start.refresh()]);if(params.loadingError)throw params.loadingError;if(start.loadingError)throw start.loadingError
 return{http,ds,params,start}
}
describe('workflow start parameter contract',()=>{
 it('adapts only the confirmed row without clearing metadata or unknown values',()=>{
  const adapter=workflowStartParameterAdapter('新开始')
  expect(adapter.read(original)).toEqual(original)
  expect(adapter.write({...original,Value:'false'},original)).toEqual({...original,Value:'false'})
  const added=adapter.write({Name:'new',Value:'  '},undefined)
  expect(added).toMatchObject({Name:'new',Value:'  ',Description:'',ValueFun:null,NodeName:'新开始',FieldType:'string'})
  expect(added['rowid']).toEqual(expect.any(String))
 })
 it('loads only the workflow record and saves params plus start output without changing other node drafts',async()=>{
  const f=await fixture();expect(f.params.rows.map(row=>row['rowid'])).toEqual(['W1']);expect(f.start.rows.map(row=>row['rowid'])).toEqual(['N1'])
  const nodes=f.ds.getView('Base_WorkflowNodeDefinition')!;await nodes.refresh();nodes.updateEditingValue('N1','name','另存名称')
  f.params.updateEditingValue('W1','inputParams',JSON.stringify([{...original,Value:'changed'}]))
  expect((await saveWorkflowStartParameters(f.ds,'W1')).success).toBe(true)
  expect(f.http.saves.map(save=>save.table)).toEqual(['Base_DataSet','Base_WorkflowNodeDefinition'])
  expect(f.http.saves[1]?.changed[0]).not.toHaveProperty('name')
  expect(JSON.parse(String(f.http.records['Base_DataSet']![0]!['inputParams']))).toEqual([{...original,Value:'changed'}])
  expect(JSON.parse(String(f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']))).toEqual([{rowid:'P1',pid:null,Name:'code',Description:'保留说明',FieldType:'string',isParent:false,keep:false}])
  expect(f.http.records['Base_DataSet']![1]!['inputParams']).toBe('[]');expect(nodes.hasEditingChanges('N1')).toBe(true)
 })
 it.each(['[{}]','[{"Name":"x","rowid":"a"},{"Name":"x","rowid":"b"}]','{}','[null]','[{"Name":"x","rowid":"a"},{"Name":"y","rowid":"a"}]'])('rejects invalid parameters without submitting %s',async text=>{
  const f=await fixture();f.params.updateEditingValue('W1','inputParams',text)
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow();expect(f.http.saves).toEqual([]);expect(f.start.hasEditingChanges()).toBe(false)
 })
 it.each(['inputParams','output_mapping'])('does not settle a foreign %s receipt on the same workflow',async field=>{
  const f=await fixture(),params=field==='inputParams',view=params?f.params:f.start,key=params?'W1':'N1'
  view.updateEditingValue(key,field,'[]');f.http.failAfterWrite=true
  await expect(f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:[key]}]})).rejects.toThrow()
  const {batchId}=f.ds.saveJournal
  if(!batchId)throw Error('缺少原批次')
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow('原工作流操作')
  expect(view.hasUnconfirmedSave).toBe(true)
  expect(f.ds.saveJournal.batchId).toBe(batchId)
  expect((await f.ds.verifySaveJournalAndRead({batchId,receiptViews:[view],readbackViews:[]})).settlement).toBe('confirmed')
  expect(f.http.saves).toHaveLength(1)
 })
 it('cancels edits and leaves both persisted records unchanged',async()=>{
  const f=await fixture();f.params.updateEditingValue('W1','inputParams','[]');f.params.discardPendingChanges()
  expect(JSON.parse(String(f.params.rows[0]!['inputParams']))).toEqual([original]);expect(f.http.saves).toEqual([])
 })
 it('confirms a lost start-parameter receipt by exact readback without replaying or regenerating mappings',async()=>{
  const f=await fixture();f.params.updateEditingValue('W1','inputParams',JSON.stringify([{...original,Value:'changed'}]));f.http.failAfterWrite=true
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow()
  const count=f.http.saves.length;expect(count).toBeGreaterThan(0)
  const pendingOutput=f.start.hasEditingChanges()
  expect((await saveWorkflowStartParameters(f.ds,'W1')).success).toBe(true)
  expect(f.http.saves).toHaveLength(count)
  expect(f.params.hasUnconfirmedSave).toBe(false)
  expect(f.start.hasEditingChanges()).toBe(pendingOutput)
  expect(f.http.saves.filter(save=>save.table==='Base_DataSet')).toHaveLength(1)
  await Promise.all([f.params.refresh(),f.start.refresh()])
  expect(JSON.parse(String(f.params.rows[0]?.['inputParams']))).toEqual([{...original,Value:'changed'}])
  expect(JSON.parse(String(f.start.rows[0]?.['output_mapping']))[0]).toMatchObject({rowid:'P1',Name:'code'})
 })
 it.each(['inputParams','output_mapping'])('retains the original batch when %s alone fails readback',async field=>{
  const f=await fixture(),row=f.http.records[field==='inputParams'?'Base_DataSet':'Base_WorkflowNodeDefinition']![0]!
  const before=row[field]
  f.params.updateEditingValue('W1','inputParams',JSON.stringify([{...original,Value:0}]))
  f.http.failAfterWrite=true
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow()
  expect(f.http.saves.map(item=>item.table)).toEqual(['Base_DataSet','Base_WorkflowNodeDefinition'])
  const {batchId}=f.ds.saveJournal,after=row[field]
  expect(after).not.toEqual(before)
  row[field]=before
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow()
  expect(f.ds.saveJournal.batchId).toBe(batchId)
  expect(f.ds.saveJournal.views.some(item=>item.state==='unknown')).toBe(true)
  expect(f.http.saves).toHaveLength(2)
  row[field]=after
  expect((await saveWorkflowStartParameters(f.ds,'W1')).success).toBe(true)
  expect(f.params.hasUnconfirmedSave||f.start.hasUnconfirmedSave).toBe(false)
  expect(f.http.saves).toHaveLength(2)
 })
 it('rejects mismatched targets and multiple start nodes without writes',async()=>{
  const f=await fixture();await expect(saveWorkflowStartParameters(f.ds,'W2')).rejects.toThrow();expect(f.http.saves).toEqual([])
  f.http.records['Base_WorkflowNodeDefinition']!.push({rowid:'N3',workflow_id:'W1',position_type:'0'});await f.start.refresh()
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow();expect(f.http.saves).toEqual([])
 })
 it.each(['parameters','start'])('rejects stale %s query identity without staging outputs or writing',async target=>{
  const f=await fixture(),view=target==='parameters'?f.params:f.start
  view.queryContext={...view.queryContext,workflowId:'W2'}
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow()
  expect(f.http.saves).toEqual([]);expect(f.start.hasEditingChanges()).toBe(false)
 })
 it.each(['rename','remove','type','identity','opaque','stale','changed-output'])('guards start output dependencies before either write (%s)',async mode=>{
  const f=await fixture()
  const next=mode==='rename'?{...original,Name:'customer'}:mode==='type'?{...original,FieldType:'int'}:mode==='identity'?{...original,rowid:'P2'}:undefined
  const draft=JSON.stringify(next?[next]:[])
  f.params.updateEditingValue('W1','inputParams',draft)
  if(mode==='stale')f.http.records['Base_DataSet']![0]!['inputParams']=JSON.stringify([{...original,Value:'later'}])
  else if(mode==='changed-output')f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']='[]'
  else f.http.records['Base_DataModel_Field']=[{rowid:'F',dataSetId:'W1',ValueFun:JSON.stringify(mode==='opaque'?{Type:'GetExpData'}:{Type:'GetInputParam',ParamName:'N1.code'})}]
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow(/引用|已变化/)
  expect(f.http.saves).toEqual([])
  expect(f.params.getEditingRow('W1')?.['inputParams']).toBe(draft)
  expect(f.start.hasEditingChanges()).toBe(false)
 })
 it('keeps a referenced start output when only the parameter default changes',async()=>{
  const f=await fixture()
  f.http.records['Base_DataModel_Field']=[{rowid:'F',dataSetId:'W1',ValueFun:JSON.stringify({Type:'GetInputParam',ParamName:'N1.code'})}]
  f.params.updateEditingValue('W1','inputParams',JSON.stringify([{...original,Value:false}]))
  expect((await saveWorkflowStartParameters(f.ds,'W1')).success).toBe(true)
  expect(JSON.parse(String(f.http.records['Base_DataSet']![0]!['inputParams']))[0].Value).toBe(false)
 })
 it('preserves the new draft if the user changes it during reference reads',async()=>{
  const f=await fixture()
  f.params.updateEditingValue('W1','inputParams','[]')
  const saving=saveWorkflowStartParameters(f.ds,'W1')
  const next=JSON.stringify([{...original,Value:0}])
  f.params.updateEditingValue('W1','inputParams',next)
  await expect(saving).rejects.toThrow('草稿已变化')
  expect(f.http.saves).toEqual([])
  expect(f.params.getEditingRow('W1')?.['inputParams']).toBe(next)
  expect(f.start.hasEditingChanges()).toBe(false)
 })
 it('writes only the changed default and independently rereads the same output and field reference',async()=>{
  const f=await fixture()
  const mapping=JSON.stringify([{rowid:'P1',pid:null,Name:'code',Description:'保留说明',FieldType:'string',isParent:false}])
  f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=mapping
  const reference=JSON.stringify({Type:'GetInputParam',ParamName:'N1.code'})
  f.http.records['Base_DataModel_Field']=[{rowid:'F',dataSetId:'W1',ValueFun:reference}]
  await f.start.refresh()
  f.params.updateEditingValue('W1','inputParams',JSON.stringify([{...original,Value:0}]))
  expect((await saveWorkflowStartParameters(f.ds,'W1')).success).toBe(true)
  expect(f.http.saves.map(save=>save.table)).toEqual(['Base_DataSet'])
  const fields=f.ds.getView('Base_DataModel_Field')!.createQueryView('startReferenceReadback')
  fields.filterExpression={field:'dataSetId',operator:'eq',value:'W1'}
  fields.queryConfig={...fields.queryConfig,fields:['rowid','dataSetId','ValueFun'],allPages:true}
  await Promise.all([f.start.refresh(),f.params.refresh(),fields.refresh()])
  expect(JSON.parse(String(f.params.rows[0]?.['inputParams']))[0].Value).toBe(0)
  expect(f.start.rows[0]?.['output_mapping']).toBe(mapping)
  const field=fields.rows.find(row=>row['rowid']==='F')!
  fields.captureReadRow(field,['rowid','dataSetId','ValueFun'])()
  expect(field['ValueFun']).toBe(reference)
 })
 it('removes deleted parameters from downstream output while preserving the remaining identities',async()=>{
  const f=await fixture();f.params.updateEditingValue('W1','inputParams','[]')
  expect((await saveWorkflowStartParameters(f.ds,'W1')).success).toBe(true)
  expect(f.http.records['Base_DataSet']![0]!['inputParams']).toBe('[]')
  expect(f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']).toBe('[]')
 })
 it.each([123,false,{}])('refuses to replace an existing non-string parameter identity %j',async rowid=>{
  const adapter=workflowStartParameterAdapter('开始'),param={...original,rowid}
  expect(()=>adapter.write({...param,Value:'changed'},param)).toThrow()
  const f=await fixture(),before=JSON.stringify(f.http.records)
  const text=JSON.stringify([{...param,Value:'changed'}]);f.params.updateEditingValue('W1','inputParams',text)
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow()
  expect(f.http.saves).toEqual([]);expect(JSON.stringify(f.http.records)).toBe(before)
  expect(f.params.getEditingRow('W1')?.['inputParams']).toBe(text)
 })
 it.each(['inputParams','output_mapping'])('honors formal query field denial for %s before mutating either record',async field=>{
  const f=await fixture(field)
  await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow('当前查询不允许保存开始参数及输出')
  expect(f.http.saves).toEqual([]);expect(f.params.hasEditingChanges()).toBe(false);expect(f.start.hasEditingChanges()).toBe(false)
 })
})

it('工作流参数和派生输出不能用同一份成功分项重复确认',async()=>{
 const f=await fixture()
 f.params.updateEditingValue('W1','inputParams',JSON.stringify([{...original,Value:'changed'}]))
 const save=f.ds.saveChanges.bind(f.ds)
 vi.spyOn(f.ds,'saveChanges').mockImplementationOnce(async options=>{
  const result=await save(options),batch=result.data!
  return {...result,data:{...batch,viewResults:[batch.viewResults[0]!,batch.viewResults[0]!]}}
 })
 await expect(saveWorkflowStartParameters(f.ds,'W1')).rejects.toThrow('工作流保存分项')
})
