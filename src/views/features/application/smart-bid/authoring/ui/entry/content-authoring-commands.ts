/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/content-authoring-commands
 * 职责：为页11同次宿主编排原草稿编辑命令及未保存输入守卫。
 * 边界：不另存草稿、不查询/保存、不建立全局命令注册或权限规则。
 * AI用途：正式页面脚本桥调用此实例；旧代次、未确认输入或原查询失效必须拒绝。
 */
import {ContentTreeDraftEditor} from '@/views/features/application/smart-bid/domain/content-tree-draft-editor'
import {contentDraftSaveRule,decodeContentDraftPayload,validateContentDraftPayload} from '@/views/features/application/smart-bid/domain/content-draft-save-rule'
import {prepareContentDraftSaveRequest} from '@/views/features/application/smart-bid/domain/content/draft/content-draft-save-request'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {ContentAuthoringBinding} from '../../model/content-authoring-host'
import {parseDataViewKey,resolveDataViewKey,type DataView} from '@spark-appworks/spark-data'

/** 绑定当前作者在指定项目中的原草稿、视图和待处理状态。 */
type Binding=Pick<ContentAuthoringBinding,'runtime'|'dataViewKey'|'projectId'|'draftId'|'actorUserId'|'assertCurrent'|'setPending'>
/** 限定正文结构和文本编辑命令，不包含发布或远程保存。 */
type Action='addDocument'|'addChapter'|'addParagraph'|'addList'|'addListItem'|'addQuote'|'addTableOfContents'|'addTable'|'updateTable'|'updateText'|'move'|'remove'
/** 命令参数沿既有领域方法类型，不另造节点或持久化合同。 */
export type ContentAuthoringCommand={[K in Action]:Readonly<{action:K;args:Parameters<ContentTreeDraftEditor[K]>}>}[Action]
/** 本次调用拥有的业务命令；未确认文本只记编辑器标识，不保存其内容。 */
export class ContentAuthoringCommands {
 readonly #view:DataView
 readonly #assertResult:()=>void
 readonly #assertRow:()=>void
 readonly #inputs=new Set<string>()
 readonly #listeners=new Set<()=>void>()
 readonly #dirtyKey=`content-authoring-input:${crypto.randomUUID()}`
 #epoch=0
 #active=true
 /** 核对原草稿行和作者，捕获查询结果并为本次运行实例登记未确认输入守卫。 */
 constructor(private readonly binding:Binding){
  binding.assertCurrent()
  const view=binding.runtime.resolveView(binding.dataViewKey),key=parseDataViewKey(binding.dataViewKey)
  if(!view?.dataSet||!key?.scope||key.tableName!=='WorkingDraft'||resolveDataViewKey(binding.dataViewKey,view.dataSet)!==view
   ||view.dataTable?.modelBinding?.modelName!=='WorkingDraft'||view.commitMode!=='staged')throw Error('CONTENT_COMMAND_VIEW_REQUIRED')
  const row=view.rows.find(item=>view.getPkKey(item)===binding.draftId)
  if(row?.['projectId'] !== binding.projectId||row['userId']!==binding.actorUserId)throw Error('CONTENT_COMMAND_TARGET_REQUIRED')
  this.#view=view;this.#assertResult=view.captureReadResult()
  this.#assertRow=view.captureReadRow(row,[view.primaryKey,'projectId','userId'])
  const table=view.dataTable
  table.setQuerySaveRule({groups:[...(table.querySaveRule?.groups??[]),...contentDraftSaveRule(binding.projectId).groups,
   {fields:['draft'],validate:()=>{throw Error('CONTENT_DRAFT_REMOTE_SAVE_UNAVAILABLE')}}]})
  const inputs=this.#inputs,listeners=this.#listeners
  binding.runtime.setExternalDirtySource(this.#dirtyKey,{
   get isDirty(){return inputs.size>0},
   subscribe(listener){listeners.add(listener);return()=>{listeners.delete(listener)}},
  })
 }
 /** 区分同一执行范围内的不同生效轮次。 */
 get epoch():number{return this.#epoch}
 /** 输入编辑只核本次原身份，不在开始输入时改写草稿。 */
 assertInputCurrent(epoch:number):void{this.assertCurrent(epoch)}
 /** 检查当前输入是否仍有未处理修改。 */
 get hasPendingInput():boolean{return this.#inputs.size>0}
 /** 固定用于生成候选的已保存个人草稿，避免将本地编辑覆盖层当作持久证据。 */
 async captureCandidateDraft(epoch:number){
  this.assertCurrent(epoch)
  const {draftId,projectId,actorUserId}=this.binding,view=this.#view
  const assertSaved=()=>{
   this.assertCurrent(epoch)
   if(this.#inputs.size||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges(draftId))
    throw Error('CONTENT_CANDIDATE_DRAFT_UNSAVED')
  }
  assertSaved()
  const row=view.rows.find(item=>view.getPkKey(item)===draftId)
  if(!row)throw Error('CONTENT_CANDIDATE_DRAFT_REQUIRED')
  const proof=view.captureReadRow(row,['draftVersion','baseRevisionId','draft'])
  const assertCurrent=()=>{assertSaved();proof()}
  assertCurrent()
  const {draftVersion,baseRevisionId}=row,draft=decodeContentDraftPayload(row['draft'])
  if(!identity(draftVersion)||(baseRevisionId!==null&&!identity(baseRevisionId)))throw Error('CONTENT_CANDIDATE_DRAFT_REQUIRED')
  const draftJson=canonicalSnapshotValue(draft)
  const snapshot:unknown=JSON.parse(draftJson)
  validateContentDraftPayload({projectId,draft:snapshot})
  const contentDigest=await hashCanonicalSnapshotText(draftJson)
  assertCurrent()
  return Object.freeze({projectId,draftId,actorUserId,draftVersion,baseRevisionId,draftJson,contentDigest,assertCurrent})
 }
 /** 只捕获本行确认为编辑的内容和原查询所见的并发版本。 */
 prepareSave(requestKey:string,epoch:number){
  this.assertCurrent(epoch)
  if(this.#inputs.size)throw Error('CONTENT_COMMAND_PENDING_INPUT')
  const {draftId,projectId}=this.binding
  const view=this.#view
  const original=view.rows.find(row=>view.getPkKey(row)===draftId),edited=view.getEditingRow(draftId)
  if(!original||!edited)throw Error('CONTENT_DRAFT_SAVE_SCOPE')
  const assertOriginal=view.captureReadRow(original,['draftVersion','baseRevisionId','draft'])
  const {draftVersion,baseRevisionId}=original
  if(typeof draftVersion!=='string'||baseRevisionId!==null&&typeof baseRevisionId!=='string'||
   view.fieldAccess(edited,'draft').read!=='visible'||view.fieldAccess(edited,'draft').write!=='allowed')
   throw Error('CONTENT_DRAFT_SAVE_SCOPE')
  const draft=decodeContentDraftPayload(edited['draft']),signature=canonicalSnapshotValue(draft)
  if(signature===canonicalSnapshotValue(decodeContentDraftPayload(original['draft'])))throw Error('CONTENT_DRAFT_SAVE_UNCHANGED')
  const assertCurrent=()=>{
   this.assertCurrent(epoch);assertOriginal()
   if(this.#inputs.size)throw Error('CONTENT_COMMAND_PENDING_INPUT')
   const row=view.getEditingRow(draftId)
   if(!row||view.fieldAccess(row,'draft').read!=='visible'||view.fieldAccess(row,'draft').write!=='allowed'||
    canonicalSnapshotValue(decodeContentDraftPayload(row['draft']))!==signature)throw Error('CONTENT_DRAFT_SAVE_STALE')
  }
  return prepareContentDraftSaveRequest({projectId,draftId,baseRevisionId,expectedDraftVersion:draftVersion,requestKey,draft,assertCurrent})
 }
 /** 选择元信息仍归标准组件；只撤销旧选择产生的按钮回调，不保存节点副本。 */
 selectionChanged(epoch:number):void{
  this.assertCurrent(epoch)
  if(this.#inputs.size)throw Error('CONTENT_COMMAND_PENDING_INPUT')
  this.#epoch++
 }
 /** 检查是否允许离开当前任务范围。 */
 get canLeave():boolean{return this.#inputs.size===0&&!this.binding.runtime.isDirty&&!this.#view.mutating&&!this.#view.hasUnconfirmedSave&&!this.#view.hasPendingSavedRowPermissions}
 /** 核对当前阶段能否取消尚未完成的操作。 */
 get canCancel():boolean{
  return !this.#view.mutating&&!this.#view.hasUnconfirmedSave&&!this.#view.hasPendingSavedRowPermissions&&
   (this.#inputs.size>0||this.#view.hasEditingChanges(this.binding.draftId))
 }
 private assertCurrent(epoch:number):void {
  if(!this.#active||epoch!==this.#epoch)throw Error('CONTENT_COMMAND_STALE')
  this.binding.assertCurrent();this.#assertResult();this.#assertRow()
  if(this.binding.runtime.resolveView(this.binding.dataViewKey)!==this.#view)throw Error('CONTENT_COMMAND_STALE')
  if(this.#view.mutating||this.#view.hasUnconfirmedSave||this.#view.hasPendingSavedRowPermissions)throw Error('CONTENT_COMMAND_MUTATING')
 }
 /** 按已确认的业务输入执行本轮任务。 */
 run(command:ContentAuthoringCommand,epoch:number):void{
  this.assertCurrent(epoch)
  if(this.#inputs.size)throw Error('CONTENT_COMMAND_PENDING_INPUT')
  const editor=new ContentTreeDraftEditor(this.#view,this.binding.draftId,this.binding.projectId)
  switch(command.action){
   case 'addDocument':editor.addDocument(...command.args);break
   case 'addChapter':editor.addChapter(...command.args);break
   case 'addParagraph':editor.addParagraph(...command.args);break
   case 'addList':editor.addList(...command.args);break
   case 'addListItem':editor.addListItem(...command.args);break
   case 'addQuote':editor.addQuote(...command.args);break
   case 'addTableOfContents':editor.addTableOfContents(...command.args);break
   case 'addTable':editor.addTable(...command.args);break
   case 'updateTable':editor.updateTable(...command.args);break
   case 'updateText':editor.updateText(...command.args);break
   case 'move':editor.move(...command.args);break
   case 'remove':editor.remove(...command.args);break
   default:throw Error('CONTENT_COMMAND_UNKNOWN')
  }
  this.#epoch++
 }
 /** 跟踪当前输入是否需要继续处理。 */
 setInputPending(source:string,pending:boolean,epoch:number):void{
  this.assertCurrent(epoch)
  if(typeof source!=='string'||source.length===0||source.trim()!==source)throw Error('CONTENT_COMMAND_INPUT_SOURCE_REQUIRED')
  if(typeof pending!=='boolean')throw Error('CONTENT_COMMAND_INPUT_STATE_REQUIRED')
  if(pending)this.#inputs.add(source);else this.#inputs.delete(source)
  this.binding.setPending(this.#inputs.size>0)
  for(const listener of this.#listeners)listener()
 }
 /** 取消尚未提交的本轮输入。 */
 cancel(epoch:number):void{
  if(!this.#active||epoch!==this.#epoch||this.binding.runtime.destroyed)throw Error('CONTENT_COMMAND_STALE')
  let discardRows=true
  try{
   this.assertCurrent(epoch)
  }catch(cause){
   // 已失效的编辑器只能清理它尚未写回的输入，不能操作视图中的行。
   if(this.#inputs.size===0||this.#view.hasEditingChanges()||this.#view.mutating||
    this.#view.hasUnconfirmedSave||this.#view.hasPendingSavedRowPermissions)throw cause
   discardRows=false
  }
  if(discardRows)this.#view.discardEditingRows([this.binding.draftId])
  this.#inputs.clear();this.#epoch++;this.binding.setPending(false)
  for(const listener of this.#listeners)listener()
 }
 /** 释放本次业务调用持有的资源。 */
 dispose():void{
  this.#active=false;this.#epoch++
  if(this.#inputs.size===0&&!this.binding.runtime.destroyed)this.binding.runtime.setExternalDirtySource(this.#dirtyKey,null)
 }
}
