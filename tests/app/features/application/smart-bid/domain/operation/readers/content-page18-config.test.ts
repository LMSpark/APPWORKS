import {expect,it,vi} from 'vitest'
import {buildPageService} from '@spark-appworks/spark-component'
import {createMemoryHistory,createRouter} from 'vue-router'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {createContentOperationScriptHost,type ContentOperationDispatch} from '@/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host'
import type {SparkNode, DataViewKey} from '@spark-appworks/spark-data'
import rule from '@/views/features/application/smart-bid/authoring/page18/rule.json'
import script from '@/views/features/application/smart-bid/authoring/page18/script.js?raw'
import {executeActionDescriptor} from '../../../../../../../../packages/spark-component/src/page/actions/action-executor'
import {nodeToActionDescriptor} from '../../../../../../../../packages/spark-component/src/page/actions/node-to-descriptor'
import type {ActionExecutionContext} from '../../../../../../../../packages/spark-component/src/page/actions/action-types'
import {isRecord} from '@spark-appworks/spark-utils'

function isSparkNode(value:unknown):value is SparkNode{
 return isRecord(value)&&typeof value['type']==='string'
}

function buttons(nodes:unknown):SparkNode[] {
 if(!Array.isArray(nodes))return []
 return nodes.filter(isSparkNode).flatMap(node=>{
  const toolbar=isRecord(node.props?.['toolbar'])?node.props['toolbar']:undefined
  const actions=isRecord(node.props?.['actions'])?node.props['actions']:undefined
  const actionNodes=[
   ...(Array.isArray(toolbar?.['children'])?toolbar['children']:[]),
   ...(Array.isArray(actions?.['children'])?actions['children']:[]),
  ]
  const directChildren=Array.isArray(node.children)?node.children:[]
  const childNodes=[...directChildren,...actionNodes].filter(
   (child):child is SparkNode=>typeof child==='object'&&child!==null&&'type'in child,
  )
  return [...(node.type==='r-button'?[node]:[]),...buttons(childNodes)]
 })
}

function descriptor(label:string) {
 const node=buttons(rule).find(item=>item.props?.['label']===label)
 if(!node)throw Error(`TEST_BUTTON_REQUIRED: ${label}`)
 const result=nodeToActionDescriptor(node)
 if(!result)throw Error(`TEST_DESCRIPTOR_REQUIRED: ${label}`)
 return result
}

function context(invokeHostCommand:NonNullable<ActionExecutionContext['invokeHostCommand']>,
 query:Readonly<Record<string,unknown>>):ActionExecutionContext {
 const pageService=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}),{
  confirmService:{confirm:async()=>true,alert:async()=>undefined},
 })
 return {
  getDataSet:()=>null,
  resolveView:()=>null,
  getDataSource:()=>null,
  getPageService:()=>pageService,
  invokeHostCommand,
  getRouteQuery:()=>query,
  getRouter:()=>null,
 }
}

it('keeps page 18 zero-script and binds its directory through the standard DataView action chain',()=>{
 expect(script.trim()).toBe('')
 const directory=rule[0]?.children?.[0]
 expect(directory).toMatchObject({type:'r-toolbar',props:{
  dataViewKey:'D3BBA1F0780056C837AC35E9825CAD5A@ContentProject@projects' as DataViewKey,
 }})
 expect(buttons(rule).map(node=>node.props?.['label'])).toEqual(expect.arrayContaining([
  '读取操作目录','派发当前操作','核对原试次交接','查看原实发 JSON','查看业务回执 JSON','查看返工交接',
 ]))
})

it('parses strict route JSON and dispatches through the PageRuntime host command owner',async()=>{
 const assertCurrent=vi.fn()
 const invokeHostCommand=vi.fn(async()=>({assertCurrent,outcome:{state:'ACTION_APPLIED'}}))
 const query={
  operationId:'39',requestKey:'Q',operationPrompt:'采用候选',operationInputs:'{"revisionId":"REV"}',
 }
 await executeActionDescriptor(descriptor('派发当前操作'),context(invokeHostCommand,query))
 expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('content.operation.dispatch',{
  operationId:'39',requestKey:'Q',prompt:'采用候选',inputs:{revisionId:'REV'},
 })
 expect(assertCurrent).toHaveBeenCalledTimes(3)
 query.operationInputs='{'
 await executeActionDescriptor(descriptor('派发当前操作'),context(invokeHostCommand,query))
 expect(invokeHostCommand).toHaveBeenCalledTimes(1)
})

it('does not hide missing original evidence or nested method owners',async()=>{
 const invokeHostCommand=vi.fn(async()=>({state:'DISPATCH_RECORDED',assertCurrent:()=>{}}))
 const dispatch=JSON.stringify({operationId:'39',requestKey:'Q'})
 const query={operationDispatch:dispatch}
 await expect(executeActionDescriptor(descriptor('查看原实发 JSON'),context(invokeHostCommand,query)))
  .resolves.toBeUndefined()
 expect(invokeHostCommand).toHaveBeenCalledWith('content.operation.readDispatch',{dispatch:{operationId:'39',requestKey:'Q'}})
})

it.each(['ACTION_APPLIED','SSE_UNKNOWN','NO_ACTION_RECEIPT'] as const)(
 'reads the issued %s turn from the same page without adding a result to the URL',async state=>{
 const runtime={generation:1,destroyed:false,isLoaded:true,resolveView:()=>undefined}
 const dispatchOperation=vi.fn(async({input}:ContentOperationDispatch)=>({
  operationId:input.operationId,requestKey:input.requestKey,parameters:input,
  inputDigest:await hashCanonicalSnapshotText(canonicalSnapshotValue(input.inputs)),
  outcome:{sessionId:'SESSION',turnId:'TURN',transport:'SSE' as const,state,dispatched:state==='ACTION_APPLIED',
   ...(state==='ACTION_APPLIED'?{actionReceipt:{receiptRef:'REC'}}:{})},
 }))
 const host=createContentOperationScriptHost(runtime,{executeTool:async()=>({ok:true,data:null})},{
  scenarioId:'SPACE',projectId:'P',rootKind:'OperationRoute',registrationId:'SmartBidOperationModule',
  runtimeInstanceId:'RT',assertCurrent:()=>{},dispatchOperation,
 })
 const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
 const alert=vi.spyOn(service,'showAlert').mockResolvedValue(undefined)
 vi.spyOn(service,'showPrompt').mockResolvedValue('重新核对')
 vi.spyOn(service,'showMessage').mockImplementation(()=>{})
 const signal=new AbortController().signal
 const invoke=(name:string,input:unknown)=>host.invoke(name,input,signal)
 const query={operationId:'39',requestKey:'Q',operationPrompt:'采用候选',operationInputs:'{"revisionId":"REV"}'}
 const click=(label:string,params:Record<string,unknown>=query)=>executeActionDescriptor(descriptor(label),{
  ...context(invoke,params),getPageService:()=>service,
 })
 await click('派发当前操作')
 await click('核对原试次交接')
 await click('查看原实发 JSON')
 await click('查看业务回执 JSON')
 await click('查看返工交接')
 const values=alert.mock.calls.map(([value])=>JSON.parse(String(value)))
 expect(values[1]).toMatchObject({state:state==='SSE_UNKNOWN'?'UNKNOWN':'DISPATCH_RECORDED',
  dispatchState:state,requestKey:'Q',turnId:'TURN'})
 expect(values[2]).toEqual({revisionId:'REV'})
 if(state==='ACTION_APPLIED'){
  expect(values.slice(3)).toMatchObject([{receiptRef:'REC'},
   {state:'REWORK_PARAMETERS_READY',reason:'重新核对',inputs:{revisionId:'REV'},actionReceipt:{receiptRef:'REC'}}])
 }else{
  expect(values).toHaveLength(4)
  expect(values[3]).toMatchObject({state:'REWORK_EVIDENCE_REQUIRED',dispatchState:state})
  expect(values[3]).not.toHaveProperty('inputs')
  expect(values[3]).not.toHaveProperty('actionReceipt')
 }
 await expect(invoke('content.operation.dispatch',{...query,prompt:'重复派发',inputs:{revisionId:'OTHER'}}))
  .rejects.toThrow('SMART_BID_AGENT_ORIGINAL_REQUEST_ENTERED')
 for(const replacement of [{requestKey:'OTHER'},{operationId:'40'},{operationDispatch:'null'},{operationDispatch:'{'},{operationDispatch:null}]){
  await click('查看业务回执 JSON',{...query,...replacement})
 }
 runtime.generation++
 await click('查看业务回执 JSON')
 expect(alert).toHaveBeenCalledTimes(values.length)
 expect(dispatchOperation).toHaveBeenCalledOnce()
})
