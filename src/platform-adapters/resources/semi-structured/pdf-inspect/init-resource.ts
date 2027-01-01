/**
 * @module app:lowcode/resources/semi-structured/pdf-inspect/init-resource
 * 职责：将固定PDF核验请求接入原DataSet命令提交及未知结果核验。
 * 边界：不上传、不查询配置、不保留第二草稿；恢复不重新要求原规则仍启用。
 * AI用途：区分首次初始化与按原请求恢复，避免重复派发任务。
 */
import type {BindCommandSubmitOptions,DataRow,DataView} from '@spark-appworks/spark-data'
import type {PdfInspectionApi,PdfInspectionInitInput,PdfInspectionRunStatus} from '../../../api/platform/resources/semi-structured/pdf-inspect/task-api'
import {PdfInspectionTaskEvidence,type PdfInspectionRecoveryJournal,type PdfInspectionRecoveryPointer} from '@spark-appworks/spark-batch'
class Unconfirmed extends Error{}
function runStatus(value:unknown):PdfInspectionRunStatus{
 if(value==='ACCEPTED'||value==='PENDING'||value==='EXISTING'||value==='QUEUED'||value==='REJECTED'||value==='RUNNING'||value==='COMPLETED'||value==='CANCELLED'||value==='FAILED')return value
 throw Error('PDF_INSPECTION_RECEIPT: 原任务状态不在正式值域')
}
/** 初始化前固定的请求、压缩包标志和就绪及文件核验函数。 */
type Prepared=Readonly<{
  /** 当前调用捕获的业务输入。 */
  input:PdfInspectionInitInput;
  /** 标记本次输入是否包含压缩文件。 */
  hasArchive:boolean;
  /** 只在本次捕获保留，不能写入初始化请求。 */
  archiveIds?:readonly string[];
  /** 复查前只核原目标。暂存和派发前必须具备原件最新的字节确认。 */
  assertReady:(phase?:'verify')=>void;
  /** 按原上传清单逐项核验目标文件。 */
  verifyFiles:()=>Promise<void>
}>
type Intent={prepared:Prepared;pointer:PdfInspectionRecoveryPointer;mayHaveDispatched:boolean;receipt?:DataRow}
type Binding={guard:()=>void;intents:Map<string,Intent>;tasks:PdfInspectionTaskEvidence}
/** prepare只同步核原配置/上传ACK；恢复定位由原命令适配捕获，不改活实例路由。 */
export type PdfInspectionInitResourceInput=Readonly<{
 /** 本次资源执行所依赖的正式服务适配器。 */
 api:Pick<PdfInspectionApi,'init'|'recover'>
 /** 关联原请求并恢复核验所需的信息。 */
 recovery:Pick<PdfInspectionRecoveryJournal,'begin'|'assertCurrent'|'settle'>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
 /** 派发前整理并核验本次输入。 */
 prepare:(view:DataView,row:Readonly<DataRow>)=>Prepared
}>
/** 每个绑定视图持有本次不可变命令证明，编辑仍由DataView负责。 */
export class PdfInspectionInitResource{
 /** 定位本次读写所指向的资源，独立于视图名称。 */
 static readonly resourceId='pdf-inspect:init'
 private readonly bindings=new WeakMap<DataView,Binding>()
 /** 绑定初始化和恢复服务、恢复记录、命令准备及当前范围检查。 */
 constructor(private readonly input:PdfInspectionInitResourceInput){}
 /** 把目标记录与正式来源关联的绑定声明。 */
 binding(view:DataView):BindCommandSubmitOptions{
  if(this.bindings.has(view))throw Error('PDF_INSPECTION_OWNER: 原命令视图已绑定')
  const dataSet=view.dataSet,intents=new Map<string,Intent>()
  const guard=()=>{this.input.assertCurrent();if(!dataSet||dataSet.destroyed||view.destroyed||view.dataSet!==dataSet||dataSet.getView(view.tableName,view.viewId)!==view)throw Error('PDF_INSPECTION_OWNER: 原命令实例已变化')}
  const tasks=new PdfInspectionTaskEvidence()
  this.bindings.set(view,{guard,intents,tasks})
  const intent=(row:Readonly<DataRow>)=>{guard();const key=row['requestId'];const found=typeof key==='string'?intents.get(key):undefined;if(!found||row['configId']!==found.prepared.input.configId||JSON.stringify(row['files'])!==JSON.stringify(found.prepared.input.files))throw Error('PDF_INSPECTION_CAPTURE: 原请求输入不匹配');return found}
  const receipt=(captured:Intent,values:Readonly<{inspectJobId:string;status:PdfInspectionRunStatus;fileCount:number|null}>)=>{
   const {input}=captured.prepared,row={requestId:input.requestId,configId:input.configId,files:structuredClone(input.files),inspectJobId:values.inspectJobId,status:values.status,fileCount:values.fileCount}
   captured.receipt=structuredClone(row);return row
  }
  return{resource:{resourceType:'command',resourceId:PdfInspectionInitResource.resourceId},guard,inputFields:['configId','files'],createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
   onPrepareInput:row=>{
    guard();const prepared=this.input.prepare(view,row),key=row['requestId']
    if(typeof key!=='string'||key!==prepared.input.requestId||intents.has(key)||row['configId']!==prepared.input.configId||JSON.stringify(row['files'])!==JSON.stringify(prepared.input.files))throw Error('PDF_INSPECTION_CAPTURE: 缺少唯一原请求')
    prepared.assertReady()
    const captured={hasArchive:prepared.hasArchive,...(prepared.archiveIds ? {archiveIds:[...prepared.archiveIds]} : {}),input:structuredClone(prepared.input),assertReady:prepared.assertReady,verifyFiles:prepared.verifyFiles}
    // begin写后读失败仍返回同一捕获，原生pending行必须接纳；submit只读核验屏障。
    const pointer=this.input.recovery.begin(key)
    intents.set(key,{prepared:captured,pointer,mayHaveDispatched:false})
   },
   submit:async row=>{
    const captured=intent(row)
    if(captured.mayHaveDispatched)throw new Unconfirmed('原请求已可能派发，禁止再次init')
    this.input.recovery.assertCurrent(captured.pointer);captured.prepared.assertReady('verify');guard()
    // 多文件上传期间原路径可能被替换。派发前重读失败仍属未提交，未知恢复只查原请求。
    await captured.prepared.verifyFiles()
    const assertReady=()=>{
     this.input.recovery.assertCurrent(captured.pointer)
     captured.prepared.assertReady()
     guard()
    }
    assertReady()
    // 未提供传输信号时保守按未知处理。只有明确尚未发送，才允许继续原草稿。
    captured.mayHaveDispatched=true
    const attempt={notSent:false}
    try{
     const accepted=await this.input.api.init(structuredClone(captured.prepared.input),started=>{
      if(started)assertReady()
      attempt.notSent=!started
     })
     guard()
     tasks.confirm(captured.prepared.input.requestId,accepted.inspectJobId)
     return receipt(captured,accepted)
    }catch(error){
     if(attempt.notSent){captured.mayHaveDispatched=false;throw error}
     throw new Unconfirmed('PDF核验接纳未确认，请仅核验原requestId')
    }
   },
   verify:async row=>{
    const captured=intent(row)
    // 恢复返回的是处理进度，不能用展开后的总数补写初始化接纳数。
    try{
     const recovered=await this.input.api.recover(captured.prepared.input.requestId)
     guard()
     if(!captured.mayHaveDispatched)throw Error('原请求尚未派发')
     tasks.checkResult(recovered,captured.prepared)
     return receipt(captured,{inspectJobId:recovered.inspectJobId,status:recovered.status,fileCount:null})
    }catch{throw new Unconfirmed('PDF原请求仍未核定，禁止重新提交')}
   },
   isUnconfirmed:error=>error instanceof Unconfirmed,
  }
 }
 /** 用本次原命令及获准历史快照核对原件，不从持久定位或展示路径重建清单。 */
 fileEvidence(view:DataView,row:Readonly<DataRow>,history?:Readonly<DataRow>):string{
  const binding=this.bindings.get(view)
  if(!binding)throw Error('原任务视图未绑定')
  binding.guard()
  const requestId=row['requestId']
  if(typeof requestId!=='string')throw Error('缺少原请求编号')
  const captured=binding.intents.get(requestId)
  if(captured&&!captured.mayHaveDispatched)throw Error('原请求尚未派发')
  return binding.tasks.checkResult(row,captured?.prepared,history)
 }
 /** 只允许已派发的本次任务取回它自己提交的原件，不接受历史明细传入的路径。 */
 ownsSource(view:DataView,requestId:string,source:string):boolean{
  const binding=this.bindings.get(view)
  if(!binding)throw Error('原任务视图未绑定')
  binding.guard()
  const intent=binding.intents.get(requestId)
  return intent?.mayHaveDispatched===true && intent.prepared.input.files.some(file=>file.fileId===source)
 }
 /** 只在DataSet已接纳原回执后结算定位；HTTP成功本身不触发清理。 */
  settleConfirmed(view:DataView,requestId:string):PdfInspectionRunStatus{
  const binding=this.bindings.get(view);binding?.guard()
  const captured=binding?.intents.get(requestId),receipt=captured?.receipt,row=view.rows.find(item=>view.getPkKey(item)===requestId)
  if(!captured||!receipt||!row||view.mutating||view.hasUnconfirmedSave||view.dirtyTracking.isPendingCreate(requestId)
   ||view.getEditingPatch(requestId)!==undefined||Object.entries(receipt).some(([field,value])=>view.fieldAccess(row,field).read!=='visible'||JSON.stringify(row[field])!==JSON.stringify(value)))throw Error('PDF_INSPECTION_RECEIPT: 原DataSet尚未接纳可核定回执')
  const status=runStatus(receipt['status'])
  this.input.recovery.settle(captured.pointer)
  return status
 }
 /** 先取消原pending行；从未可能派发才可清理定位，不能按UI busy推断。 */
 releaseCancelled(view:DataView,requestId:string):void{
  const binding=this.bindings.get(view);binding?.guard()
  const captured=binding?.intents.get(requestId)
  if(!captured||captured.mayHaveDispatched||view.mutating||view.hasUnconfirmedSave||view.dirtyTracking.isPendingCreate(requestId)
   ||view.getEditingPatch(requestId)!==undefined||view.rows.some(row=>view.getPkKey(row)===requestId))throw Error('PDF_INSPECTION_CANCEL: 原请求未取消或已可能派发')
  this.input.recovery.settle(captured.pointer);binding?.intents.delete(requestId)
 }
}
