/**
 * @module app:lowcode/resources/semi-structured/pdf-inspect/init-resource
 * 职责：将固定PDF核验请求接入原DataSet命令提交及未知结果核验。
 * 边界：不上传、不查询配置、不保留第二草稿；恢复不重新要求原规则仍启用。
 * AI用途：区分首次初始化与按原请求恢复，避免重复派发任务。
 */
import type {BindCommandSubmitOptions,DataRow,DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {PdfInspectionApi,PdfInspectionInitInput} from '../../../api/platform/resources/semi-structured/pdf-inspect/task-api'
import type {PdfInspectionRecoveryJournal,PdfInspectionRecoveryPointer} from '@spark-appworks/spark-batch'
class Unconfirmed extends Error{}
/** 初始化前固定的请求、压缩包标志和就绪及文件核验函数。 */
type Prepared=Readonly<{
  /** 当前调用捕获的业务输入。 */
  input:PdfInspectionInitInput;
  /** 标记本次输入是否包含压缩文件。 */
  hasArchive:boolean;
  /** 发起检查前确认输入、文件和会话仍然有效。 */
  assertReady:()=>void;
  /** 按原上传清单逐项核验目标文件。 */
  verifyFiles:()=>Promise<void>
}>
type Intent={prepared:Prepared;pointer:PdfInspectionRecoveryPointer;mayHaveDispatched:boolean;receipt?:DataRow}
type Binding={guard:()=>void;intents:Map<string,Intent>}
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
  this.bindings.set(view,{guard,intents})
  const intent=(row:Readonly<DataRow>)=>{guard();const key=row['requestId'];const found=typeof key==='string'?intents.get(key):undefined;if(!found||row['configId']!==found.prepared.input.configId||JSON.stringify(row['files'])!==JSON.stringify(found.prepared.input.files))throw Error('PDF_INSPECTION_CAPTURE: 原请求输入不匹配');return found}
  const receipt=(captured:Intent,values:Readonly<{inspectJobId:string;status:string;fileCount:number|null}>)=>{
   const {input}=captured.prepared,row={requestId:input.requestId,configId:input.configId,files:structuredClone(input.files),inspectJobId:values.inspectJobId,status:values.status,fileCount:values.fileCount}
   captured.receipt=structuredClone(row);return row
  }
  return{resource:{resourceType:'command',resourceId:PdfInspectionInitResource.resourceId},guard,inputFields:['configId','files'],createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
   onPrepareInput:row=>{
    guard();const prepared=this.input.prepare(view,row),key=row['requestId']
    if(typeof key!=='string'||key!==prepared.input.requestId||intents.has(key)||row['configId']!==prepared.input.configId||JSON.stringify(row['files'])!==JSON.stringify(prepared.input.files))throw Error('PDF_INSPECTION_CAPTURE: 缺少唯一原请求')
    prepared.assertReady()
    const captured={hasArchive:prepared.hasArchive,input:structuredClone(prepared.input),assertReady:prepared.assertReady,verifyFiles:prepared.verifyFiles}
    // begin写后读失败仍返回同一捕获，原生pending行必须接纳；submit只读核验屏障。
    const pointer=this.input.recovery.begin(key)
    intents.set(key,{prepared:captured,pointer,mayHaveDispatched:false})
   },
   submit:async row=>{
    const captured=intent(row)
    if(captured.mayHaveDispatched)throw new Unconfirmed('原请求已可能派发，禁止再次init')
    this.input.recovery.assertCurrent(captured.pointer);captured.prepared.assertReady();guard()
    // 多文件上传期间原路径可能被替换。派发前重读失败仍属未提交，未知恢复只查原请求。
    await captured.prepared.verifyFiles()
    this.input.recovery.assertCurrent(captured.pointer);captured.prepared.assertReady();guard()
    captured.mayHaveDispatched=true
    try{const accepted=await this.input.api.init(structuredClone(captured.prepared.input));guard();return receipt(captured,accepted)}catch{throw new Unconfirmed('PDF核验接纳未确认，请仅核验原requestId')}
   },
   verify:async row=>{
    const captured=intent(row)
    // 恢复返回的是处理进度，不能用展开后的总数补写初始化接纳数。
    try{
     const recovered=await this.input.api.recover(captured.prepared.input.requestId)
     guard()
     assertOriginalFiles(captured,recovered)
     return receipt(captured,{inspectJobId:recovered.inspectJobId,status:recovered.status,fileCount:null})
    }catch{throw new Unconfirmed('PDF原请求仍未核定，禁止重新提交')}
   },
   isUnconfirmed:error=>error instanceof Unconfirmed,
  }
 }
 /** 只使用当前实例捕获的命令核对文件，不从持久定位或展示路径重建清单。 */
 fileEvidence(view:DataView,row:Readonly<DataRow>):string{
  const binding=this.bindings.get(view)
  if(!binding)throw Error('原任务视图未绑定')
  binding.guard()
  const requestId=row['requestId']
  if(typeof requestId!=='string')throw Error('缺少原请求编号')
  const captured=binding.intents.get(requestId)
  if(captured)return assertOriginalFiles(captured,row)
  for(const other of binding.intents.values()){
   if(other.receipt?.['inspectJobId']===row['inspectJobId'])throw Error('任务编号与原请求不符')
  }
  return '本次未保留原上传清单，仅展示服务返回的任务明细。'
 }
 /** 只在DataSet已接纳原回执后结算定位；HTTP成功本身不触发清理。 */
 settleConfirmed(view:DataView,requestId:string):string{
  const binding=this.bindings.get(view);binding?.guard()
  const captured=binding?.intents.get(requestId),receipt=captured?.receipt,row=view.rows.find(item=>view.getPkKey(item)===requestId)
  if(!captured||!receipt||!row||view.mutating||view.hasUnconfirmedSave||view.dirtyTracking.isPendingCreate(requestId)
   ||view.getEditingPatch(requestId)!==undefined||Object.entries(receipt).some(([field,value])=>view.fieldAccess(row,field).read!=='visible'||JSON.stringify(row[field])!==JSON.stringify(value)))throw Error('PDF_INSPECTION_RECEIPT: 原DataSet尚未接纳可核定回执')
  const status=receipt['status']
  if(typeof status!=='string'||!status.trim())throw Error('PDF_INSPECTION_RECEIPT: 缺少原任务状态')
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

/** 普通 PDF 按文件键核对，完成时要求集合相等。ZIP 展开关系待服务方提供。 */
function assertOriginalFiles(captured:Intent,row:Readonly<DataRow>):string{
 const {input,hasArchive}=captured.prepared
 if(!captured.mayHaveDispatched||row['requestId']!==input.requestId||
   (row['configId']!==null&&row['configId']!==undefined&&row['configId']!==input.configId)||
   (captured.receipt&&row['inspectJobId']!==captured.receipt['inspectJobId']))throw Error('任务与原请求回执不匹配')
 if(hasArchive)return '本批含 ZIP，尚未核对展开成员与原上传清单的对应关系。'
 const files=row['files'],remaining=new Set(input.files.map(file=>file.fileId))
 if(!Array.isArray(files))throw Error('任务缺少文件明细')
 for(const file of files){
  if(!isRecord(file)||typeof file['fileId']!=='string'||!remaining.delete(file['fileId']))throw Error('文件明细重复或不属于原上传清单')
 }
 if(row['status']==='COMPLETED'&&remaining.size)throw Error('已完成任务缺少原上传文件明细')
 return `按原上传清单已核对 ${files.length} 项文件编号，剩余 ${remaining.size} 项。`
}
