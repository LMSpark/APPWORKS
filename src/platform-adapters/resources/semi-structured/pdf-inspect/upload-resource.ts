/**
 * @module app:lowcode/resources/semi-structured/pdf-inspect/upload-resource
 * 职责：PDF/ZIP原File通过DataSet命令上传并核验原ACK字节。
 * 边界：File与ACK只留本次存储适配；未知只核原ACK，不重传、不从展示路径重建ACK。
 * AI用途：上传结果未知时保留原文件和回执，按原字节核验。
 */
import type {BindCommandSubmitOptions,DataRow,DataView} from '@spark-appworks/spark-data'
import type {LowcodeDesignFileUpload,LowcodeBinaryFileUploadReceipt} from '../../../api/design/lowcode-design-file-upload'
import type {PdfInspectionFileInput} from '../../../api/platform/resources/semi-structured/pdf-inspect/task-api'
/** 本次上传的场景、用户选定的原文件及派发前检查。 */
type Prepared=Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId:string;
    /** 本次待核验或上传的原文件。 */
    file:File;
    /** 发起检查前确认输入、文件和会话仍然有效。 */
    assertReady:()=>void;
    /** 核对文件仍属于本次捕获的提交批次。 */
    assertBatch?:()=>void
  }>
type Intent={prepared:Prepared;ack?:LowcodeBinaryFileUploadReceipt;attempted:boolean;confirmed:boolean}
class UploadUnknown extends Error{}
/** 原宿主提供用户选择的File及限制/原配置证明，不在这里读取第二份业务数据。 */
export type PdfInspectionUploadResourceInput=Readonly<{
 /** 提交本批已经核验的文件。 */
 upload:Pick<LowcodeDesignFileUpload,'uploadBinaryVersion'|'verifyBinaryVersion'>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
 /** 派发前整理并核验本次输入。 */
 prepare:(view:DataView,row:Readonly<DataRow>)=>Prepared
}>
/** 跟踪 PDF 或压缩包的原次上传，依据原回执核对字节，结果未知时禁止重传。 */
export class PdfInspectionUploadResource{
 /** 定位本次读写所指向的资源，独立于视图名称。 */
 static readonly resourceId='pdf-inspect:upload'
 private readonly intents=new WeakMap<DataView,Map<string,Intent>>()
 /** 注入版本上传和字节验证能力，由原命令视图准备文件并检查当前范围。 */
 constructor(private readonly input:PdfInspectionUploadResourceInput){}
 /** 把目标记录与正式来源关联的绑定声明。 */
 binding(view:DataView):BindCommandSubmitOptions{
  if(this.intents.has(view))throw Error('PDF_UPLOAD_OWNER: 视图已绑定')
  const dataSet=view.dataSet,intents=new Map<string,Intent>();this.intents.set(view,intents)
  const guard=()=>{this.input.assertCurrent();if(!dataSet||dataSet.destroyed||view.destroyed||view.dataSet!==dataSet||dataSet.getView(view.tableName,view.viewId)!==view)throw Error('PDF_UPLOAD_OWNER: 原视图已变化')}
  const original=(row:Readonly<DataRow>)=>{guard();const key=row['uploadId'],intent=typeof key==='string'?intents.get(key):undefined
   if(!intent||row['originalName']!==intent.prepared.file.name||row['size']!==intent.prepared.file.size)throw Error('PDF_UPLOAD_CAPTURE: 原文件捕获不匹配');return intent}
  const receipt=(row:Readonly<DataRow>,intent:Intent)=>{if(!intent.ack)throw Error('PDF_UPLOAD_ACK: 原ACK缺失');return{uploadId:row['uploadId'],originalName:intent.prepared.file.name,size:intent.prepared.file.size,filePath:intent.ack.templatePath}}
  return{resource:{resourceType:'command',resourceId:PdfInspectionUploadResource.resourceId},guard,inputFields:['originalName','size'],createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
   onPrepareInput:row=>{
    guard();const key=row['uploadId'],prepared=this.input.prepare(view,row)
    if(typeof key!=='string'||intents.has(key)||prepared.scenarioId!==dataSet?.scenarioId||!(prepared.file instanceof File)||row['originalName']!==prepared.file.name||row['size']!==prepared.file.size)throw Error('PDF_UPLOAD_CAPTURE: 原文件输入无效')
    prepared.assertReady();intents.set(key,{prepared,attempted:false,confirmed:false})
   },
   submit:async row=>{
    const intent=original(row);if(intent.attempted)throw new UploadUnknown('原文件已派发，禁止重传')
    intent.prepared.assertReady();intent.prepared.assertBatch?.();guard()
    try{
     intent.ack=await this.input.upload.uploadBinaryVersion({file:intent.prepared.file,scenarioId:intent.prepared.scenarioId,appType:'filedata',customPath:'',fieldName:'files',assertReady:()=>{intent.prepared.assertReady();intent.prepared.assertBatch?.();guard()}})
     intent.attempted=true;await this.input.upload.verifyBinaryVersion({receipt:intent.ack,file:intent.prepared.file});guard();intent.confirmed=true;return receipt(row,intent)
    }catch(error){
     if(intent.ack||typeof error==='object'&&error!==null&&'fileResourceMutationMayHaveApplied'in error&&error.fileResourceMutationMayHaveApplied===true){intent.attempted=true;throw new UploadUnknown('PDF上传未确认，保留原File及ACK')}
     throw error
    }
   },
   verify:async row=>{
    const intent=original(row)
    if(!intent.attempted||!intent.ack)throw new UploadUnknown('原上传ACK缺失，禁止猜测路径或重传')
    try{await this.input.upload.verifyBinaryVersion({receipt:intent.ack,file:intent.prepared.file});guard();intent.confirmed=true;return receipt(row,intent)}catch{throw new UploadUnknown('原上传字节仍未核定')}
   },isUnconfirmed:error=>error instanceof UploadUnknown,
  }
 }
 /** 只把同一视图已确认回执的真实ACK交给init；不接受手工路径。 */
 fileInput(view:DataView,uploadId:string):Readonly<{archive:boolean;input:PdfInspectionFileInput;assertCurrent:()=>void;verifyBytes:()=>Promise<void>}>{
  const intent=this.intents.get(view)?.get(uploadId),row=view.rows.find(item=>view.getPkKey(item)===uploadId)
  if(!intent?.confirmed||!intent.ack||!row)throw Error('PDF_UPLOAD_ACK: 尚无确认回执')
  const ack=intent.ack
  const assertCurrent=()=>{this.input.assertCurrent();if(view.destroyed||view.dataSet?.destroyed||view.rows.find(item=>view.getPkKey(item)===uploadId)!==row
    ||view.mutating||view.hasUnconfirmedSave||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()
    ||view.fieldAccess(row,'filePath').read!=='visible'||row['filePath']!==ack.templatePath)throw Error('PDF_UPLOAD_ACK: 原回执路径或确认状态变化')}
  const verifyBytes=async()=>{
   assertCurrent()
   await this.input.upload.verifyBinaryVersion({receipt:ack,file:intent.prepared.file})
   assertCurrent()
  }
  assertCurrent();return{archive:/\.zip$/iu.test(intent.prepared.file.name),input:{fileId:uploadId,appType:'filedata',filePath:ack.templatePath},assertCurrent,verifyBytes}
 }
 /** 仅释放原视图已取消且从未派发的File，不删除物理文件。 */
 releaseCancelled(view:DataView,uploadId:string):void{
  const intents=this.intents.get(view),intent=intents?.get(uploadId)
  if(!intent||intent.attempted||view.mutating||view.hasUnconfirmedSave||view.dirtyTracking.isPendingCreate(uploadId)||view.rows.some(row=>view.getPkKey(row)===uploadId))throw Error('PDF_UPLOAD_CAPTURE: 原文件尚未取消或已派发')
  intents?.delete(uploadId)
 }
}
