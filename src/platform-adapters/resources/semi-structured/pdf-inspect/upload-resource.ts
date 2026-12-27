/**
 * @module app:lowcode/resources/semi-structured/pdf-inspect/upload-resource
 * 职责：PDF/ZIP原File通过DataSet命令上传并核验原ACK字节。
 * 边界：File与ACK只留本次存储适配；未知只核原ACK，不重传、不从展示路径重建ACK。
 * AI用途：上传结果未知时保留原文件和回执，按原字节核验。
 */
import type {BindCommandSubmitOptions,DataRow,DataView} from '@spark-appworks/spark-data'
import {FileUploadAttempt,FileUploadUnconfirmed} from '@spark-appworks/spark-files'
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
type Intent=FileUploadAttempt<LowcodeBinaryFileUploadReceipt>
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
   if(!intent?.matchesMetadata(row['originalName'],row['size']))throw Error('PDF_UPLOAD_CAPTURE: 原文件捕获不匹配');return intent}
  const receipt=(row:Readonly<DataRow>,ack:LowcodeBinaryFileUploadReceipt)=>({uploadId:row['uploadId'],originalName:row['originalName'],size:row['size'],filePath:ack.templatePath})
  return{resource:{resourceType:'command',resourceId:PdfInspectionUploadResource.resourceId},guard,inputFields:['originalName','size'],createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
   onPrepareInput:row=>{
    guard();const key=row['uploadId'],prepared=this.input.prepare(view,row)
    const {file,scenarioId}=prepared
    if(typeof key!=='string'||intents.has(key)||scenarioId!==dataSet?.scenarioId||!(file instanceof File)||row['originalName']!==file.name||row['size']!==file.size)throw Error('PDF_UPLOAD_CAPTURE: 原文件输入无效')
    prepared.assertReady()
    intents.set(key,new FileUploadAttempt({
     file,label:'PDF',assertCurrent:guard,
     dispatch:originalFile=>{
      const assertReady=()=>{prepared.assertReady();prepared.assertBatch?.();guard()}
      assertReady()
      return this.input.upload.uploadBinaryVersion({file:originalFile,scenarioId,appType:'filedata',customPath:'',fieldName:'files',assertReady})
     },
     verifyBytes:command=>this.input.upload.verifyBinaryVersion(command),
    }))
   },
   submit:async row=>receipt(row,await original(row).submit()),
   verify:async row=>receipt(row,await original(row).verify()),
   isUnconfirmed:error=>error instanceof FileUploadUnconfirmed,
  }
 }
 /** 只把同一视图已确认回执的真实ACK交给init；不接受手工路径。 */
 fileInput(view:DataView,uploadId:string):Readonly<{archive:boolean;input:PdfInspectionFileInput;assertOriginal:()=>void;assertCurrent:()=>void;verifyBytes:()=>Promise<void>;readOriginal:()=>Promise<Readonly<{fileName:string;bytes:Uint8Array}>>}>{
  const intent=this.intents.get(view)?.get(uploadId),row=view.rows.find(item=>view.getPkKey(item)===uploadId)
  if(!intent?.confirmed||!row)throw Error('PDF_UPLOAD_ACK: 尚无确认回执')
  const ack=intent.confirmedFor(row['originalName'],row['size'])
  if(!ack)throw Error('PDF_UPLOAD_ACK: 原文件信息与确认回执不符')
  // 失败后只允许原行、原路径重新下载。任务派发仍须重新取得本次字节确认。
  const assertOriginal=()=>{
   this.input.assertCurrent()
   if(view.destroyed||!intent.matchesMetadata(row['originalName'],row['size'])
    ||view.rows.find(item=>view.getPkKey(item)===uploadId)!==row
    ||view.mutating||view.hasUnconfirmedSave||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()
    ||view.fieldAccess(row,'filePath').read!=='visible'||row['filePath']!==ack.templatePath)throw Error('PDF_UPLOAD_ACK: 原回执路径或确认状态变化')}
  const assertCurrent=()=>{
   assertOriginal()
   if(intent.confirmedFor(row['originalName'],row['size'])!==ack)throw Error('PDF_UPLOAD_ACK: 原回执路径或确认状态变化')
  }
  const verifyBytes=async()=>{
   assertOriginal()
   await intent.verify()
   assertCurrent()
  }
  const readOriginal=async()=>{
   assertCurrent()
   const bytes = new Uint8Array(await intent.file.arrayBuffer())
   assertCurrent()
   if (bytes.length !== intent.file.size) throw Error('原上传文件不完整')
   return {fileName:intent.file.name,bytes}
  }
  assertCurrent();return{readOriginal,archive:/\.zip$/iu.test(intent.file.name),input:{fileId:uploadId,appType:'filedata',filePath:ack.templatePath},assertOriginal,assertCurrent,verifyBytes}
 }
 /** 仅释放原视图已取消且从未派发的File，不删除物理文件。 */
 releaseCancelled(view:DataView,uploadId:string):void{
  const intents=this.intents.get(view),intent=intents?.get(uploadId)
  if(!intent||intent.dispatched||view.mutating||view.hasUnconfirmedSave||view.dirtyTracking.isPendingCreate(uploadId)||view.rows.some(row=>view.getPkKey(row)===uploadId))throw Error('PDF_UPLOAD_CAPTURE: 原文件尚未取消或已派发')
  intents?.delete(uploadId)
 }
}
