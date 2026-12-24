/**
 * @module @spark-appworks/spark-component:components/containers/support/crud/useDataViewRecordEditing
 * 职责：为标准组件交互编排固定记录的编辑检查点、单ID保存和原捕获核验。
 * 边界：值与待提交状态始终归原DataView；不查询、不复制草稿、不创建保存owner。
 * AI用途：核对原行、编辑检查点和保存回执，结果未知时只核验原提交。
 */
import {computed,onBeforeUnmount,ref,shallowRef,toRaw,type ComputedRef} from 'vue'
import {DataSetSavePreflightError,readSingleViewSaveReceipt,type DataSet,type DataView,type DataRow,type DataSetSaveJournal,type DataSetSaveJournalView,type DataSetSaveRecoverableAction} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {recordValueProof} from './record-value-proof.js'
type DataViewKey = Parameters<PageRuntime['resolveView']>[0]
/** 明确区分本窗保存、取消与关闭保留原修改。 */
export type DataViewRecordEditingFinish='saved'|'cancelled'|'preserved'
/** 原组件实例的固定记录编辑输入。 */
export type DataViewRecordEditingInput=Readonly<{
 /** 本次原PageRuntime；改变时失效，不跟随新实例。 */
 runtime:()=>PageRuntime|null|undefined
 /** 完整视图键；输入改变不自动重绑。 */
 dataViewKey:()=>DataViewKey
 /** 该视图原生记录身份；改变时失效。 */
 recordId:()=>string|number
 /** 控件还有未提交输入时禁止保存，不接管控件内部输入。 */
 pendingInputs?:()=>boolean
 /** 已结束后的通知；卸载和迟到响应不会触发。 */
 onFinish?:(result:DataViewRecordEditingFinish)=>void
}&({
 /** 编辑原行，创建可恢复的字段检查点。 */
 mode:'edit'
 /** 仅为checkpoint恢复范围，不是保存白名单；save提交本ID全部变更。 */
 editableFields:readonly string[]
 /** 是否为原视图待新增行，默认false；须与原生状态一致。 */
 created?:()=>boolean
}|{
 /** 明确处理原生待提交修改，或确认删除原正式行；均不创建编辑checkpoint。 */
 mode:'pending'|'delete'
})>
/** 原DataView的只读交互状态与窄操作；不是新的记录状态真源。 */
export type DataViewRecordEditing=Readonly<{
 /** 原视图句柄，业务交互仍使用其正式API。 */
 view:DataView
 /** 原DataSet句柄，未决状态不会由本能力销毁。 */
 dataSet:DataSet
 /** 打开时捕获的完整视图键。 */
 dataViewKey:DataViewKey
 /** 打开时捕获的原生记录ID。 */
 recordId:string|number
 /** 原查询行，只供读取身份与权限，不能手工写入。 */
 originalRow:Readonly<DataRow>
 /** 原绑定、原行及输入身份仍有效。 */
 current:ComputedRef<boolean>
 /** 通用编辑锁；不替代字段数据权限。 */
 locked:ComputedRef<boolean>
 /** 当前保存或权限回读在途。 */
 busy:ComputedRef<boolean>
 /** 当前交互错误，保留原数据层错误文本。 */
 error:ComputedRef<string>
 /** 原DataSet的只读保存日志；未知、已应用与明确未应用事实来自原owner。 */
 saveJournal:ComputedRef<DataSetSaveJournal>
 /** 本窗可提供的共享恢复动作；其它记录的journal不会被本窗接管。 */
 recoverableAction:ComputedRef<DataSetSaveRecoverableAction>
 /** 由本次原异常与完整目标ID证明属于本窗的未知保存。 */
 ownUnconfirmed:ComputedRef<boolean>
 /** 同视图存在不属于本窗的未知捕获。 */
 foreignRecovery:ComputedRef<boolean>
 /** 原未知已结束；不自动开启新的提交意图。 */
 recoveryEnded:ComputedRef<boolean>
 /** 已确认新增正在等待原权限回读，不重做新增。 */
 permissionsPending:ComputedRef<boolean>
 /** 本窗新增已由原保存回执确认；不从本地行消失推断成功。 */
 confirmedCreation:ComputedRef<boolean>
 /** 本ID已有原生待提交状态。 */
 hasStaged:ComputedRef<boolean>
 /** 当前原行的编辑覆盖；失效时不跟随替换记录。 */
 row:ComputedRef<Readonly<DataRow>|undefined>
 /** 首次单ID保存或只核本窗原捕获。 */
 save():Promise<void>
 /** 依原提交恢复状态保留草稿或执行当前模式的取消动作。 */
 close():void
 /** 未apply时恢复本范围；已apply/失效/foreign时关闭保留，不伪造回滚。 */
 cancel():void
 /** 用户明确放弃原pending；不取消未知提交或已确认新增。 */
 discard():void
 /** 只核验原回执，不应用本窗后续编辑。 */
 verifyOriginalReceipt():Promise<void>
 /** 在已完成阶段之后继续原显式阶段计划。 */
 continuePhase():Promise<void>
 /** 保留原journal与草稿并关闭当前交互，不重发或放弃未知提交。 */
 retainDraft():void
 /** 仅在原捕获仍完全相同且已证明未应用时丢弃。 */
 discardNotApplied():void
}>
/** 固定记录公共交互；销毁只释放监听/checkpoint，不取消原DataSet提交。 */
export function useDataViewRecordEditing(input:DataViewRecordEditingInput):DataViewRecordEditing{
 const runtime=input.runtime(),key=input.dataViewKey(),id=input.recordId(),mode=input.mode
 const resolved=runtime?.resolveView(key),owner=resolved?.dataSet
 if(!runtime||!resolved||!owner)throw Error('RECORD_EDIT_BINDING: 缺少原页面DataView')
 const view:DataView=resolved,dataSet:DataSet=owner
 const resolvedRow=view.rows.find(row=>view.getPkKey(row)===id)??view.dirtyTracking.getPendingDeleteSnapshot(id)
 const created=mode==='edit'?(input.created?.()??false):view.dirtyTracking.isPendingCreate(id)
 if(!resolvedRow||view.hasUnconfirmedSave||mode==='edit'&&(created!==view.dirtyTracking.isPendingCreate(id)||!created&&view.dirtyTracking.hasPendingChanges(id)))throw Error('RECORD_EDIT_PENDING: 请先由原宿主处理该记录的待提交修改')
 const original:DataRow=resolvedRow
 if(mode==='pending'&&(!view.dirtyTracking.hasPendingChanges(id)||view.hasEditingChanges(id)))throw Error('RECORD_EDIT_PENDING: 缺少可明确处理的原生待提交记录')
 if(mode==='delete'&&(view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id)||view.deleteActionState(original)!=='enabled'))throw Error('RECORD_EDIT_DELETE: 原记录存在草稿或不可删除')
 const checkpoint=mode==='edit'?view.createEditingCheckpoint(id,input.editableFields):undefined,context=JSON.stringify(view.queryContext)
 let deleteSnapshot=mode==='pending'?view.dirtyTracking.getPendingDeleteSnapshot(id):undefined
 const persistentNames=()=>view.columns.filter(column=>!column.computeExpression&&!column.isComputed&&column.name!=='_pk').map(column=>column.name).sort()
 const pendingNames=mode==='pending'?persistentNames():[]
 const pendingFields=pendingNames.map(name=>({name,present:Object.prototype.hasOwnProperty.call(original,name),equals:recordValueProof(original[name])}))
 const pendingFlags=[view.dirtyTracking.isPendingCreate(id),view.dirtyTracking.isDirty(id),view.dirtyTracking.isPendingDelete(id)]
 const samePending=()=>{
  const names=persistentNames()
  return names.length===pendingNames.length&&names.every((name,index)=>name===pendingNames[index])&&pendingFlags[0]===view.dirtyTracking.isPendingCreate(id)&&pendingFlags[1]===view.dirtyTracking.isDirty(id)&&pendingFlags[2]===view.dirtyTracking.isPendingDelete(id)&&pendingFields.every(field=>Object.prototype.hasOwnProperty.call(original,field.name)===field.present&&field.equals(original[field.name]))
 }
 const pendingOriginal=mode==='pending'?view.dirtyTracking.getOriginal(id):undefined
 const busy=ref(false),error=ref(''),revision=ref(0),closed=ref(false),confirmedCreation=ref(false),failure=shallowRef<Error>()
 let active=true
 const isActive=()=>active
 const changed=()=>{revision.value++}
 const stop=dataSet.onAnyViewChange({rowsChanged:changed,currentRowChanged:changed,editingChanged:changed,editingFieldChanged:changed,editingDiscarded:changed,mutatingChanged:changed,requestStateChanged:changed})
 const sameInput=()=>active&&!closed.value&&input.runtime()===runtime&&input.dataViewKey()===key&&input.recordId()===id&&input.mode===mode&&(input.mode!=='edit'||(input.created?.()??false)===created)
 const sameOwner=()=>{try{return !view.destroyed&&!dataSet.destroyed&&runtime.resolveView(key)===view}catch{return false}}
 const sameContext=()=>sameInput()&&sameOwner()&&JSON.stringify(view.queryContext)===context
 const originalIdentity=()=>deleteSnapshot?view.dirtyTracking.getPendingDeleteSnapshot(id)===deleteSnapshot:view.rows.some(row=>toRaw(row)===toRaw(original))
 const isCurrent=()=>sameContext()&&originalIdentity()&&(mode!=='pending'||!view.hasEditingChanges(id)&&samePending()&&view.dirtyTracking.getOriginal(id)===pendingOriginal)
 const current=computed(()=>{revision.value;return isCurrent()})
 const ownUnconfirmed=computed(()=>{revision.value;return failure.value!==undefined&&view.hasUnconfirmedSaveFor([id],failure.value)})
 const foreignRecovery=computed(()=>{revision.value;return view.hasUnconfirmedSave&&!ownUnconfirmed.value})
 const recoveryEnded=computed(()=>failure.value!==undefined&&!ownUnconfirmed.value&&!foreignRecovery.value)
 const saveJournal=computed(()=>{revision.value;return dataSet.saveJournal})
 const matchesJournalRecord=(item:DataSetSaveJournalView)=>item.tableName===view.tableName&&item.viewId===view.viewId
  &&item.ids.length===1&&item.ids[0]===id
 const journalOwnView=computed(()=>saveJournal.value.views.some(matchesJournalRecord))
 const recoverableAction=computed<DataSetSaveRecoverableAction>(()=>journalOwnView.value
  ?saveJournal.value.currentRecoverableAction:'none')
 const permissionsPending=computed(()=>{revision.value;return confirmedCreation.value&&view.hasPendingSavedRowPermissions})
 const hasStaged=computed(()=>{revision.value;return view.dirtyTracking.hasPendingChanges(id)})
 const locked=computed(()=>mode!=='edit'||busy.value||ownUnconfirmed.value||foreignRecovery.value||recoveryEnded.value||permissionsPending.value||!created&&hasStaged.value||!current.value)
 const row=computed(()=>{revision.value;return isCurrent()?view.getEditingRow(id)??original:undefined})
 function finish(result:DataViewRecordEditingFinish):void{if(!active||closed.value)return;closed.value=true;checkpoint?.release();input.onFinish?.(result)}
 function message(cause:unknown):void{error.value=cause instanceof Error?cause.message:String(cause)}
 function cancel():void{
  if(!active||closed.value||busy.value||ownUnconfirmed.value)return
  try{
   if(mode==='pending'){finish('preserved');return}
   if(mode==='delete'){
    const restore=isCurrent()&&!view.hasUnconfirmedSave
    if(deleteSnapshot&&restore)view.discardPendingChanges([id])
    finish(restore?'cancelled':'preserved');return
   }
   if(foreignRecovery.value||recoveryEnded.value||!isCurrent()||!created&&hasStaged.value){finish('preserved');return}
   if(created)view.discardPendingChanges([id]);else checkpoint?.restore()
   finish('cancelled')
  }catch(cause){message(cause)}
 }
 function discard():void{
  if(mode!=='pending'||busy.value||view.hasUnconfirmedSave||confirmedCreation.value)return
  try{if(!isCurrent())throw Error('RECORD_EDIT_STALE: 原待提交记录已变化');view.discardPendingChanges([id]);finish('cancelled')}catch(cause){message(cause)}
 }
 function acceptSavedRecord():void{
  confirmedCreation.value=created
  if(!created||!view.hasPendingSavedRowPermissions)finish('saved')
 }
 async function verifyOriginalReceipt():Promise<void>{
  const batchId=saveJournal.value.batchId
  if(!sameContext()||busy.value||!ownUnconfirmed.value||!journalOwnView.value||!batchId)return
  busy.value=true;error.value=''
  let scopeChanged=false
  const invalidateScope=()=>{scopeChanged=true}
  const stillOwnsFeedback=()=>!scopeChanged&&sameContext()
  view.events.on('configChanged',invalidateScope)
  try{
   const result=await dataSet.verifySaveJournalAndRead({batchId,receiptViews:[view],readbackViews:[]})
   if(!stillOwnsFeedback())return
   const outcome=result.journal.views.find(matchesJournalRecord)
   if(outcome?.state==='applied')acceptSavedRecord()
   else error.value=result.verificationError?.message??outcome?.originalError?.message??'原保存结果仍未确认'
  }catch(cause){if(stillOwnsFeedback())message(cause)}
  finally{
   view.events.off('configChanged',invalidateScope)
   if(isActive()){busy.value=false;changed()}
  }
 }
 async function continuePhase():Promise<void>{
  if(!isCurrent()||busy.value||ownUnconfirmed.value||foreignRecovery.value)return
  const originalJournal=dataSet.saveJournal
  if(originalJournal.currentRecoverableAction!=='continue-phase'||!originalJournal.views.some(matchesJournalRecord))return
  busy.value=true;error.value=''
  try{
   await dataSet.continueSaveJournal()
   if(!sameContext())return
   const journal=dataSet.saveJournal
   if(journal.batchId!==originalJournal.batchId)throw Error('原保存批次已变化')
   if(!journal.completed){error.value=journal.originalError?.message??'原保存阶段未完成';return}
   const records=journal.views.filter(matchesJournalRecord)
   if(records.length===0||records.some(record=>record.state!=='applied')){
    error.value='原记录没有已确认的保存回执'
    return
   }
   acceptSavedRecord()
  }catch(cause){if(sameInput())message(cause)}
  finally{if(isActive()){busy.value=false;changed()}}
 }
 function close():void{
  if(ownUnconfirmed.value||recoverableAction.value!=='none')retainDraft()
  else cancel()
 }
 function retainDraft():void{
  if(!active||closed.value||busy.value)return
  try{
   if(journalOwnView.value)dataSet.retainSaveJournalDraft()
   finish('preserved')
  }catch(cause){message(cause)}
 }
 function discardNotApplied():void{
  if(!active||closed.value||busy.value||!journalOwnView.value)return
  try{
   dataSet.discardSaveJournalNotApplied()
   finish('cancelled')
  }catch(cause){message(cause)}
 }
 // 只释放本窗首写、明确零派发的单行校验失败。调用者已准备的批次和实际派发后的恢复操作仍归原持有者。
 function releaseRejectedEdit(prior:DataSetSaveJournal,cause:unknown):void{
  if(mode!=='edit'||!(cause instanceof DataSetSavePreflightError)||!isCurrent()||view.hasUnconfirmedSave
   ||prior.batchId!==null&&!prior.completed)return
  const journal=dataSet.saveJournal,record=journal.views[0]
  if(!journal.batchId||journal.batchId===prior.batchId||journal.originalError!==cause||journal.retainedDraft
   ||journal.currentRecoverableAction!=='discard-not-applied'||journal.phases.length!==1||journal.phases[0]?.dispatched
   ||journal.views.length!==1||record?.state!=='not-applied'||!matchesJournalRecord(record))return
  dataSet.releaseSettledSaveJournal(journal.batchId)
 }
 async function save():Promise<void>{
  if(!active||closed.value||busy.value||input.pendingInputs?.())return
  if(foreignRecovery.value||recoveryEnded.value&&!permissionsPending.value){error.value='RECORD_EDIT_RECOVERY: 本窗不能接管其它提交或重发已结束意图';return}
  if(ownUnconfirmed.value){await verifyOriginalReceipt();return}
  busy.value=true;error.value=''
  const prior=dataSet.saveJournal
  try{
   if(!sameContext())throw Error('RECORD_EDIT_STALE: 原保存实例或查询身份已变化')
   if(permissionsPending.value){await view.refreshSavedRowPermissions();if(sameContext())finish('saved');return}
   if(!isCurrent())throw Error('RECORD_EDIT_STALE: 原记录编辑身份已失效，请重新打开')
   if(mode==='edit'&&!created&&!view.hasEditingChanges(id)&&!view.dirtyTracking.hasPendingChanges(id)){
    finish('cancelled');return
   }
   if(mode==='delete'&&!deleteSnapshot){
    if(view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id)||view.deleteActionState(original)!=='enabled')throw Error('RECORD_EDIT_DELETE: 原记录已变化或不可删除')
    if(await view.removeRow(id)!==true)throw Error('RECORD_EDIT_DELETE: 删除未登记')
    deleteSnapshot=view.dirtyTracking.getPendingDeleteSnapshot(id)
    if(!deleteSnapshot)throw Error('RECORD_EDIT_DELETE: 缺少原删除快照')
    if(!sameContext()||!originalIdentity())throw Error('RECORD_EDIT_STALE: 原删除身份已变化')
   }
   const deleting=mode==='delete'||view.dirtyTracking.isPendingDelete(id)
   const result=await dataSet.saveChanges({...(mode!=='edit'?{applyEditingRows:false}:{}),views:[{tableName:view.tableName,viewId:view.viewId,ids:[id]}]})
   if(!sameContext())return
   const detail=result.data?.viewResults[0]
   if(!result.success||detail?.failedCount||detail?.failedEditingRows){
    error.value=detail?.failedErrors[String(id)]??result.error?.message??'保存未确认，请核验原保存结果'
    return
   }
   const receipt=readSingleViewSaveReceipt(result.data,view)
   if(!Object.is(result.success,true)||receipt?.deletedCount!==(deleting?1:0)
    ||receipt.createdCount+receipt.savedCount!==(deleting?0:1)){
    error.value='原记录没有已确认的保存回执'
    return
   }
   acceptSavedRecord()
  }catch(cause){
   if(sameInput()){
    if(cause instanceof Error&&view.hasUnconfirmedSaveFor([id],cause))failure.value=cause
    else releaseRejectedEdit(prior,cause)
    message(cause)
   }
  }
  finally{if(isActive()){busy.value=false;changed()}}
 }
 onBeforeUnmount(()=>{active=false;stop();checkpoint?.release()})
 return{view,dataSet,dataViewKey:key,recordId:id,originalRow:original,current,locked,busy:computed(()=>busy.value),error:computed(()=>error.value),saveJournal,recoverableAction,ownUnconfirmed,foreignRecovery,recoveryEnded,permissionsPending,confirmedCreation:computed(()=>confirmedCreation.value),hasStaged,row,save,close,cancel,discard,verifyOriginalReceipt,continuePhase,retainDraft,discardNotApplied}
}
