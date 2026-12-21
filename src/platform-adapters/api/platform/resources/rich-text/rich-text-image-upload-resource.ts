/**
 * @module @/platform-adapters/api:platform/resources/rich-text/rich-text-image-upload-resource
 * 职责：把富文本图片上传装配为宿主 DataSet 上的运行时写命令 DataView：一行命令=一张原 File 上传并按 ACK 回读字节核验。
 * 边界：只写 wwwroot 需求原型图片目录；不保存业务行、不删除文件。原 File 仅留本实例 RAM，不进入 JSON 命令行；结果未知只核原 ACK，不重传。
 * AI用途：富文本编辑器的 imageUploader 经本资源 upload(file) 取得已核验的持久图片地址，再由业务 DataView 保存 HTML。
 */
import {bindDataSetCommandSubmit,ensureDataSetResourceView,type DataRow,type DataSet,type DataView} from '@spark-appworks/spark-data'
import {FileUploadAttempt,FileUploadUnconfirmed} from '@spark-appworks/spark-files'
import type {LowcodeBinaryFileUploadReceipt,LowcodeDesignFileUpload} from '../../../design/lowcode-design-file-upload.js'
import type {DataSpaceRequestScope} from '@spark-appworks/spark-data'
import {fingerprint} from '../../../request-input-shared.js'

/** 构造输入：同一请求身份下的上传 SDK 与执行域读取。 */
export type RichTextImageUploadResourceInput=Readonly<{
 /** 宿主 PageRuntime 拥有的数据空间；命令表依附它并随其销毁。 */
 dataSet:DataSet
 /** 与当前执行域一致的二进制上传/字节核验能力。 */
 upload:LowcodeDesignFileUpload
 /** 读取本次真实执行域；与构造时指纹不一致即拒绝旧意图。 */
 readScope:()=>DataSpaceRequestScope
}>
type Intent=FileUploadAttempt<LowcodeBinaryFileUploadReceipt>
const IMAGE_NAME=/\.(?:png|jpe?g|gif|webp)$/i
const TABLE='RichTextImageUpload'

/** 一 DataSet 一实例；上传串行，未知回执须先核验或确认未生效后才接受下一张图片。 */
export class RichTextImageUploadResource{
 /** 运行时命令资源身份，不对应后端模型。 */
 static readonly resourceId='rich-text:image-upload'
 /** 命令行 DataView：commandId 主键；originalName/size 为输入；imagePath 为核验后的只读回执。 */
 readonly view:DataView
 readonly #dataSet:DataSet
 readonly #guard:()=>void
 readonly #intents=new Map<string,Intent>()
 #next:File|undefined
 #pendingId:string|undefined
 #flight:Promise<unknown>=Promise.resolve()

 /** 在宿主 DataSet 上创建命令表并绑定提交；同名表已存在或执行身份缺失时拒绝。 */
 public constructor(input:RichTextImageUploadResourceInput){
  if(input.dataSet.destroyed)throw Error('富文本图片上传DataSet已销毁')
  if(input.dataSet.getTable(TABLE))throw Error(`富文本图片上传资源表名冲突: ${TABLE}`)
  const scope=input.readScope()
  if(!scope.token.trim()||!scope.headers['X-AppId']?.trim()||!scope.headers['tenant-id']?.trim())throw Error('富文本图片上传缺少正式执行身份')
  const captured=fingerprint(scope)
  this.#dataSet=input.dataSet
  this.#guard=()=>{if(fingerprint(input.readScope())!==captured||input.dataSet.destroyed)throw Error('富文本图片上传原执行域已失效')}
  this.view=ensureDataSetResourceView({dataSet:input.dataSet,tableName:TABLE,resource:{resourceType:'command',resourceId:RichTextImageUploadResource.resourceId},
   columns:[{name:'commandId',type:'string',primary:true},{name:'originalName',type:'string'},{name:'size',type:'number'},{name:'imagePath',type:'string'}]})
  this.view.commitMode='staged'
  const guard=()=>{this.#guard();if(this.view.destroyed||input.dataSet.getView(TABLE,'default')!==this.view)throw Error('富文本图片上传原视图已失效')}
  const intentFor=(row:Readonly<DataRow>):Intent=>{const id=row['commandId'],intent=typeof id==='string'?this.#intents.get(id):undefined;if(!intent?.matchesMetadata(row['originalName'],row['size']))throw Error('图片命令与原File不符');return intent}
  const receipt=(row:Readonly<DataRow>,ack:LowcodeBinaryFileUploadReceipt):DataRow=>({commandId:row['commandId'],originalName:row['originalName'],size:row['size'],imagePath:ack.templatePath})
  bindDataSetCommandSubmit(this.view,{
   resource:{resourceType:'command',resourceId:RichTextImageUploadResource.resourceId},guard,inputFields:['originalName','size'],createKey:()=>crypto.randomUUID(),
   allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
   onPrepareInput:row=>{
    guard()
    const file=this.#next,id=String(row['commandId']??'')
    if(!file||!id||this.#intents.has(id)||row['originalName']!==file.name||row['size']!==file.size)throw Error('图片命令缺少本次原File')
    this.#next=undefined
    const scenarioId=input.dataSet.scenarioId??''
    this.#intents.set(id,new FileUploadAttempt({
     file,label:'图片',assertCurrent:guard,
     dispatch:original=>input.upload.uploadBinaryVersion({file:original,scenarioId,appType:'wwwroot',customPath:'ApplicationFunMan/Prototype',fieldName:'files',assertReady:guard}),
     verifyBytes:command=>input.upload.verifyBinaryVersion(command),
    }))
   },
   submit:async row=>receipt(row,await intentFor(row).submit()),
   verify:async row=>receipt(row,await intentFor(row).verify()),
   isUnconfirmed:error=>error instanceof FileUploadUnconfirmed,
  })
 }

 /** 是否存在结果未知、须先核验的原上传。 */
 public get hasUnconfirmedUpload():boolean{return this.view.hasUnconfirmedSave}

 /**
  * 串行上传一张图片：经命令 DataView 新增一行并由 DataSet.saveRecord 提交，返回核验后的持久路径。
  * 存在未知回执时只允许用同一个原 File 核验并取回原地址；其他图片须另行提交。
  */
 public upload(file:File):Promise<string>{
  const run=this.#flight.catch(()=>undefined).then(async()=>this.uploadNow(file))
  this.#flight=run
  return run
 }

 private async uploadNow(file:File):Promise<string>{
  this.#guard()
  if(!IMAGE_NAME.test(file.name))throw Error('仅支持png/jpg/gif/webp图片文件')
  const previous=this.#pendingId
  if(previous!==undefined){
   if(this.#intents.get(previous)?.file!==file)throw Error('上一张图片上传结果尚未确认，请重试原图片')
   if(this.#dataSet.saveJournal.views[0]?.owner!=='command')throw Error('原图片批次无法核验')
   const result=await this.#dataSet.verifyRecordSave(this.view,previous)
   this.#guard()
   if(result.settlement!=='confirmed')throw result.verificationError??result.journal.originalError??Error('原图片上传结果仍未确认')
   return this.finish(previous)
  }
  await this.view.refresh()
  this.#next=file
  let id:string
  try{
   const row=await this.view.addRow({originalName:file.name,size:file.size})
   const key=this.view.getPkKey(row)
   if(typeof key!=='string'||!key)throw Error('图片命令未生成本地身份')
   id=key
  }finally{this.#next=undefined}
  this.#pendingId=id
  try{
   const result=await this.#dataSet.saveRecord(this.view,id)
   this.#guard()
   if(result.createdCount!==1)throw Error('图片上传缺少原命令回执')
  }catch(error){if(!this.view.hasUnconfirmedSave)this.release(id);throw error}
  return this.finish(id)
 }

 private finish(id:string):string{
  const row=this.view.rows.find(item=>this.view.getPkKey(item)===id),intent=this.#intents.get(id)
  const path=row?.['imagePath']
  const receipt=row&&intent?.confirmedFor(row['originalName'],row['size'])
  if(!row||typeof path!=='string'||!path||path!==receipt?.templatePath||this.view.fieldAccess(row,'imagePath').read!=='visible')throw Error('图片上传回执与原ACK不一致')
  this.release(id)
  return path
 }

 private release(id:string):void{
  if(this.view.dirtyTracking.isPendingCreate(id)&&!this.view.hasUnconfirmedSave)this.view.discardPendingChanges([id])
  this.#intents.delete(id)
  if(this.#pendingId===id)this.#pendingId=undefined
 }
}
