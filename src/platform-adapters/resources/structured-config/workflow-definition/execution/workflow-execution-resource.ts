/**
 * @module app:lowcode/resources/structured-config/workflow-definition/execution/workflow-execution-resource
 * 职责：通过原数据集的命令保存链提交单节点或完整工作流测试。
 * 边界：执行可能产生业务副作用；不重试、不伪造幂等或核验协议，不把失败节点当成功。
 * AI用途：按模式校验输入和返回节点，区分失败、缺项与未能对账，丢失回执时禁止重跑。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {DataSetCommandAttempt,type BindCommandSubmitOptions,type DataRow,type DataView} from '@spark-appworks/spark-data'
import {isRecord,type HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeApiError} from '@/platform-adapters/api'
import {fingerprint} from '@/platform-adapters/api/request-input-shared'
import {WorkflowExecutionApi} from '@/platform-adapters/api/platform/resources/structured-config/workflow/workflow-execution-api'

/** 本次执行从正式定义捕获的可达节点与必经结果；条件分支未核定时不能宣称整流完整。 */
export type WorkflowExecutionGraph=Readonly<{
  /** 定位当前执行或设计所依据的工作流定义。 */
  workflowId:string;
  /** 限定操作涉及的节点标识集合。 */
  nodeIds:readonly string[];
    /** 运行前必须能定位的节点集合。 */
    requiredNodeIds:readonly string[];
    /** 标记当前路径是否受条件控制。 */
    conditional:boolean;
    /** 选择本次执行所需的路线。 */
    route?:WorkflowReceiptRoute
  }>
/** 原命令行的身份及解析后输入；执行目标由本次首轮合同返回。 */
type WorkflowExecutionCommandInput=Readonly<{
  /** 标识当前命令，供提交后关联执行结果。 */
  commandId:string;
  /** 区分当前工作区使用的编辑或执行方式。 */
  mode:'node'|'workflow';
  /** 标识当前编码或流程图中的目标节点。 */
  nodeId:string;
  /** 当前调用捕获的业务输入。 */
  input:unknown
}>
/** 异步准备后仍须在派发前及回执接纳前复核的原执行合同。 */
type PreparedWorkflowExecution=Readonly<{
  /** 定位当前执行或设计所依据的工作流定义。 */
  workflowId:string;
    /** 提供节点依赖和连线的执行图。 */
    graph?:WorkflowExecutionGraph;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent():void
}>
/** 由宿主提供命令输入捕获、派发前定义核验、请求范围读取与原实例检查。 */
type WorkflowExecutionResourceInput=Readonly<{
 /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
 http:HttpClientBase
 /** 同步固定已准备的首轮合同；不接收替代命令行。 */
 onPrepareInput:NonNullable<BindCommandSubmitOptions['onPrepareInput']>
 /** 校验原命令、目标及正式定义，返回本次捕获的目标与执行图。 */
 prepare(input:WorkflowExecutionCommandInput):Promise<PreparedWorkflowExecution>
 /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
 readScope:()=>Readonly<{token:string;headers:Readonly<Record<string,string>>}>
 /** 只核本次装配及请求scope；不要求装配时已注入工作流ID或读取定义。 */
 guard():void
}>
class WorkflowExecutionUnknown extends Error{}
function rows(value:unknown):value is Array<Record<string,unknown>> {return Array.isArray(value)&&value.every(isRecord)}
/** 命令行ID只标识本次本地捕获，不作为后端幂等键或执行实例ID。 */
export class WorkflowExecutionResource{
 /** 定位本次读写所指向的资源，独立于视图名称。 */
 static readonly resourceId='workflow:execution-test'
 readonly #scope:string
 readonly #headers:Readonly<Record<string,string>>
 readonly #api:WorkflowExecutionApi
 /** 固定首轮执行域与请求头，检查输入捕获和定义核验能力，在原范围内建立执行客户端。 */
 constructor(private readonly input:WorkflowExecutionResourceInput){
  const scope=input.readScope()
  this.#scope=fingerprint(scope)
  this.#headers={...scope.headers}
  if(!scope.token.trim())throw Error('工作流执行scope缺失')
  if(typeof input.prepare!=='function'||typeof input.onPrepareInput!=='function')throw Error('工作流执行缺少首轮合同捕获或正式定义校验')
  this.#api=new WorkflowExecutionApi(input.http)
  this.guard()
 }
 private guard():void{
  if(fingerprint(this.input.readScope())!==this.#scope)throw Error('工作流执行实例或scope已失效')
  this.input.guard()
 }
 /** 为场景已装配的原命令视图提供绑定，不创建表或视图；未知执行不提供放弃后重发能力。 */
 binding(view:DataView):BindCommandSubmitOptions{
  const ds=view.dataSet
  const guard=()=>{
   this.guard()
   if(!ds||ds.destroyed||view.destroyed||ds.getView(view.tableName,view.viewId)!==view
    ||view.dataTable?.resourceType!=='command'||view.dataTable.resourceId!==WorkflowExecutionResource.resourceId
    ||view.primaryKey!=='commandId')throw Error('工作流执行命令资源身份不符或已失效')
  }
  guard()
  return{
   resource:{resourceType:'command',resourceId:WorkflowExecutionResource.resourceId},guard,
   inputFields:['mode','nodeId','input'],createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:false,
   onPrepareInput:this.input.onPrepareInput,
   submit:row=>this.submit(row,guard),
   verify:()=>Promise.reject(new WorkflowExecutionUnknown('服务未提供按本次请求查询执行结果的合同；结果仍未知，禁止重跑')),
   isUnconfirmed:error=>error instanceof WorkflowExecutionUnknown,
  }
 }
 private async submit(row:DataRow,guard:()=>void):Promise<DataRow>{
  guard()
  const entries=Object.entries(this.#headers)
  const headers=new Map(entries.map(([name,value])=>[name.toLowerCase(),value]))
  const tenant=headers.get('tenant-id')
  if(headers.size!==entries.length||!tenant?.trim()||!headers.get('x-appid')?.trim()||
    ['visit-tenant-id','x-firstfolder'].some(key=>headers.has(key)&&headers.get(key)!==tenant)){
   throw Error('工作流测试缺少一致的运行企业与应用身份')
  }
  const commandId=row['commandId']
  if(typeof commandId!=='string'||!commandId.trim())throw Error('工作流执行命令身份缺失')
  const mode=row['mode'],nodeId=row['nodeId'],text=row['input']
  if(mode!=='node'&&mode!=='workflow')throw Error('请选择单节点或完整工作流测试')
  if(mode==='workflow'&&nodeId!=='')throw Error('整流测试不能指定节点')
  if(typeof text!=='string')throw Error('执行输入必须为JSON文本')
  const parsed:unknown=parseJsonValue(text)
  if(mode==='node'){
   if(typeof nodeId!=='string'||!nodeId.trim()||!isRecord(parsed)||!Object.values(parsed).every(rows))throw Error('单节点输入须为节点ID到业务行数组的映射')
  }else if(!rows(parsed))throw Error('整流启动参数须为完整业务行数组，不能把各字段拆为单独行')
  const prepared=await this.input.prepare({commandId,mode,nodeId:mode==='node'?String(nodeId):'',input:parsed})
  guard();prepared.assertCurrent()
  const workflowId=prepared.workflowId
  if(typeof workflowId!=='string'||!workflowId.trim())throw Error('工作流执行捕获目标缺失')
  const graph=prepared.graph===undefined?undefined:structuredClone(prepared.graph)
  if(graph&&(graph.workflowId!==workflowId||!graph.nodeIds.length||new Set(graph.nodeIds).size!==graph.nodeIds.length
   ||graph.nodeIds.some(id=>typeof id!=='string'||!id)||graph.requiredNodeIds.some(id=>!graph.nodeIds.includes(id))))throw Error('执行图捕获的目标或节点身份不符')
  if(graph&&mode==='node'&&!graph.nodeIds.includes(String(nodeId)))throw Error('测试节点不属于本次执行图')
  const attempt=new DataSetCommandAttempt()
  try{
   const result=await this.#api.runTest({
    mode,workflowId,nodeId:mode==='node'?String(nodeId):'',input:parsed,headers:this.#headers,
    beforeDispatch:()=>{
     guard();prepared.assertCurrent()
     attempt.dispatch()
    }})
   guard();prepared.assertCurrent()
   const items=mode==='node'?[result]:result
   if(!rows(items)||!items.length)throw Error('执行结果不是预期的节点结果')
   const ids=new Set<string>()
   let outputsReconciled=true
   for(const item of items){
    const id=item['nodeId'],status=item['status'],count=item['count'],output=item['output']
    if(item['workflowId']!==workflowId||typeof id!=='string'||!id||ids.has(id)||mode==='node'&&id!==nodeId||graph&&!graph.nodeIds.includes(id)
     ||(status!=='SUCCESS'&&status!=='FAILED')||typeof count!=='number'||!Number.isSafeInteger(count)||count<0
     ||output!==null&&!rows(output))throw Error('执行结果身份、状态或数据合同不符；请求结果不能确认')
    // count 的业务口径由服务定义。不可对账时保留原结果，不推断缺失行或执行失败。
    if(output?.length!==count)outputsReconciled=false
    ids.add(id)
   }
   const missingRequired=mode==='workflow'&&graph&&(graph.requiredNodeIds.some(id=>!ids.has(id))||missingReceiptPath(graph.route,ids))
   // 当前回执只列节点，不能证明条件连线的实际选择。单节点测试不裁决整流分支。
   const coverageVerified=mode==='node'||graph?.conditional===false&&graph.nodeIds.every(id=>ids.has(id))
   const completeness=missingRequired?'partial':coverageVerified&&outputsReconciled?'complete':'unverified'
   const outcome=items.some(item=>item['status']==='FAILED')?'failed':completeness==='complete'?'success':completeness
   const presented=JSON.stringify(result,(key,value:unknown)=>key==='lingma_sys_key'||key==='lingma_sys_params'?undefined:value)
   return {...row,outcome,completeness,result:presented}
  }catch(cause){
   if(!attempt.isDispatched())throw cause
   if(cause instanceof LowcodeApiError){
    const message=cause.message.replace(/^\[\d+\]\s*/u,'')
    if([401,403,404].includes(cause.code)||mode==='node'&&[ `节点不存在：${String(nodeId)}`,`节点不存在:${String(nodeId)}`].includes(message)
      ||mode==='workflow'&&message==='流程定义不存在')throw cause
   }
   throw new WorkflowExecutionUnknown(`工作流执行结果未知，禁止重跑：${cause instanceof Error?cause.message:String(cause)}`,{cause})
  }
 }
}

/** 仅本次正式图中的起点与连线，不携带条件值，也不发送到执行服务。 */
type WorkflowReceiptRoute=Readonly<{
  /** 定位本次执行的起始节点。 */
  start:string;
  /** 节点间声明的关联路径。 */
  links:ReadonlyArray<Readonly<{source:string;target:string}>>
}>

/** 返回的每一步至少有一条连续回执路径。存在路径仍不能证明实际命中哪条分支。 */
function missingReceiptPath(route:WorkflowReceiptRoute|undefined,ids:ReadonlySet<string>):boolean{
 if(!route)return false
 if(!ids.has(route.start))return true
 const next=new Map<string,string[]>()
 for(const {source,target} of route.links){
  if(!ids.has(source)||!ids.has(target))continue
  const targets=next.get(source)??[]
  targets.push(target);next.set(source,targets)
 }
 const reached=new Set([route.start])
 for(const source of reached)for(const target of next.get(source)??[])reached.add(target)
 return reached.size!==ids.size
}
