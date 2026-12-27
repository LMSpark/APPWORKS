/**
 * @module app:lowcode/resources/semi-structured/excel-import/catalog/template
 * 职责：原File选择、声明模板命令及原方案templatePath写回编排。
 * 边界：业务值只在DataView；RAM只持File、身份、阶段和原查询证明，字节复核只从声明的只读视图调用原命令核验。
 * AI用途：沿选取、原命令确认和原方案路径发布编排页面交互，未知只恢复首轮提交。
 */
import {
  type DataSet,
  type DataView,
  type DataRow,
  type BindCommandSubmitOptions,
  type BindReadonlyCommandQueryOptions,
  settleViewSave,
} from '@spark-appworks/spark-data'
import { ExcelTemplateUploadResource, LowcodeDesignFileUpload } from '@/platform-adapters/api'
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {bindingFields,schemeBinding,type SchemeBinding} from './template-locator'
import {registerTemplateReferences} from './template-reference'
import {empty} from '@/platform-adapters/resources/wire-value-shared'

const model='Base_Import_solution',scene='36B01771C627B9BF5CD493DC75B996A1'
/** 模板交互阶段；文件确认与方案发布分开，retained明确表示已保留而未发布。 */
type ExcelTemplatePhase='selected'|'upload'|'publication'|'complete'|'retained'

type Intent={id:string;binding:SchemeBinding;file:File|undefined;name:string;phase:ExcelTemplatePhase;verificationPath?:string;commandId:string|undefined;oldPath:unknown;wasAdded:boolean;retainedPath:string|undefined;ready:(()=>void)|undefined;pathConfirmed:boolean}
type State={referencesBusy?:()=>boolean;checking?:(()=>void);verify:BindCommandSubmitOptions['verify'];ds:DataSet;list:DataView;target:DataView;command:DataView;resource:ExcelTemplateUploadResource;guard:()=>void;creationReady:()=>boolean;intent:Intent|undefined;busy:boolean;permit:boolean}
const states=new WeakMap<DataSet,State>()
function clean(view:DataView):boolean{return !view.hasUnconfirmedSave&&!view.mutating&&!view.hasEditingChanges()&&!view.dirtyTracking.hasPendingChanges()}
function stateFor(ds:DataSet):State{const state=states.get(ds);if(!state)throw Error('模板命令尚未绑定');state.guard();return state}
function original(state:State,intent:Intent):void{state.guard();if(state.intent!==intent)throw Error('模板原输入已变化')}
function targetRow(state:State,intent:Intent):DataRow{
 original(state,intent)
 const view=state.target,row=view.rows[0]
 if(view.loadingError||view.queryContext['importConfigId']!==intent.id||!view.isCompleteResult(1)||!row||view.getPkKey(row)!==intent.id||[...bindingFields,'templatePath'].some(field=>view.fieldAccess(row,field).read!=='visible'))throw Error('模板原方案尚未独立回读')
 // 目录未投影转换开关，新增草稿还未领码。这两项从上传前的独立查询起固定。
 const selected=intent.phase==='selected'
 for(const field of bindingFields){
  if(selected&&(field==='transform_enabled'||intent.wasAdded&&field==='coding'))continue
  const expected=intent.binding[field]
  if(!Object.is(row[field],expected)&&!(selected&&intent.wasAdded&&field==='dataSetId'&&empty(row[field])&&empty(expected))){
   throw Error('模板原方案绑定已变化，请核实编码、目标数据空间和转换设置')
  }
 }
 return row
}
async function readTarget(state:State,intent:Intent):Promise<DataRow>{
 original(state,intent);if(!clean(state.target)||!clean(state.list))throw Error('请先处理原方案修改或未知保存')
 state.target.queryContext={importConfigId:intent.id};await state.target.refresh();return targetRow(state,intent)
}
async function readConfirmedPath(state:State,intent:Intent,value:string):Promise<void>{
 try{
  if((await readTarget(state,intent))['templatePath']!==value)throw Error('原方案当前路径与已确认的回执不一致')
 }catch(cause){throw new Error(`模板路径已确认，但原方案回读失败：${cause instanceof Error?cause.message:String(cause)}`,{cause})}
}
function path(state:State,intent:Intent):string{
 if(!intent.commandId)throw Error('原模板确认回执缺失')
 return state.resource.assertConfirmed(state.command,intent.commandId)
}
// 仅定位原次字节复核。路径写入与释放仍要求当次复核成功后的私有确认。
function verificationPath(state:State,intent:Intent):string{
 original(state,intent)
 const view=state.command,id=intent.commandId,value=intent.verificationPath
 const rows=view.rows.filter(row=>view.getPkKey(row)===id),row=rows[0]
 if(intent.phase!=='publication'||!id||!value||!intent.file||!clean(view)||rows.length!==1
  ||row?.['commandId']!==id||row['schemeId']!==intent.id||row['originalName']!==intent.name
  ||row['size']!==intent.file.size||row['templatePath']!==value||view.fieldAccess(row,'templatePath').read!=='visible'){
  throw Error('原模板私有ACK与当前只读回执不符')
 }
 return value
}
function onlyPath(state:State,intent:Intent,value:string):void{
 original(state,intent)
 const base=state.target.rows.find(row=>state.target.getPkKey(row)===intent.id),draft=state.target.getEditingRow(intent.id),diff=state.target.getDirtyChanges(intent.id)
 if(!clean(state.list)||!base||state.target.dirtyTracking.pendingCreateIds.size||state.target.dirtyTracking.pendingDeleteIds.size||Object.keys(diff).some(field=>field!=='templatePath')||draft&&state.target.columns.some(column=>column.name!=='templatePath'&&!Object.is(draft[column.name],base[column.name]))||(draft??base)['templatePath']!==value)throw Error('模板写回不能夹带其他修改')
}
async function save(state:State,view:DataView,id:string){
 const receipt=await settleViewSave(view,{id,operation:view===state.command?'create':'update'})
 state.guard()
 return receipt
}
/** 在首次场景装配中绑定现有声明命令，不创建运行表。 */
export function bindExcelTemplate(command:DataView,input:Readonly<{http:HttpClientBase;readScope:ConstructorParameters<typeof LowcodeDesignFileUpload>[0]['readScope'];assertCurrent:()=>void;creationReady:()=>boolean}>):BindCommandSubmitOptions{
 const ds=command.dataSet,list=ds?.getView(model),target=ds?.getView(model,'editorTarget')
 if(ds?.scenarioId !== scene||!list||!target||states.has(ds)||command.viewId!=='default')throw Error('模板首次绑定的原实例不符')
 const signature=()=>JSON.stringify([input.readScope(),list.queryContext,target.queryConfig,target.filterExpression,target.sortExpression]),captured=signature()
 const guard=()=>{input.assertCurrent();if(ds.destroyed||signature()!==captured||[list,target,command].some(view=>view.destroyed||ds.getView(view.tableName,view.viewId)!==view))throw Error('模板原执行域或视图已失效')}
 const resource=new ExcelTemplateUploadResource({upload:new LowcodeDesignFileUpload(input),readScope:input.readScope,prepare:(_view,row)=>{
  const intent=state.intent
  if(!state.permit||!intent?.file||intent.phase!=='selected'||row['schemeId']!==intent.id||!intent.ready)throw Error('模板缺少原正式方案及File许可')
  return{scenarioId:scene,schemeId:intent.id,file:intent.file,assertReady:()=>{original(state,intent);intent.ready?.();verificationView(state);const current=targetRow(state,intent);if(!clean(list)||!clean(target)||target.fieldAccess(current,'templatePath').write!=='allowed'||!input.creationReady())throw Error('原方案仍有未处理修改或权限已变化')},assertPublished:value=>{const current=targetRow(state,intent);if(!clean(list)||!clean(target)||current['templatePath']!==value)throw Error('模板路径尚未独立保存确认')},assertUnpublished:value=>{const current=targetRow(state,intent);if(!clean(list)||!clean(target)||current['templatePath']===value)throw Error('原方案未采用模板的事实尚未核定')}}
 }})
 const binding=resource.binding(command)
 const state:State={verify:binding.verify,ds,list,target,command,resource,guard,creationReady:input.creationReady,intent:undefined,busy:false,permit:false};states.set(ds,state)
 const references=registerTemplateReferences(ds,{list,target,transport:input,ready:()=>{
  guard()
  if(state.busy||!input.creationReady()||state.intent&&!['complete','retained'].includes(state.intent.phase))throw Error('请先处理原模板或编码')
 }})
 state.referencesBusy=references.occupied
 const table=target.dataTable;if(!table)throw Error('模板原模型缺失');const previous=table.querySaveRule
 table.setQuerySaveRule({groups:[...(previous?.groups??[]),{fields:['templatePath'],validate:()=>{references.validate();const intent=state.intent;if(intent?.phase==='publication'&&(target.hasEditingChanges()||target.dirtyTracking.hasPendingChanges()))onlyPath(state,intent,path(state,intent))}}]})
 return binding
}
/** 选择/替换只持原File，不写templatePath、不创建上传命令、不联网。 */
export function selectExcelTemplate(ds:DataSet,id:string,file:File):void{
 const state=stateFor(ds),current=state.intent,row=state.list.rows.find(item=>state.list.getPkKey(item)===id)
 if(state.busy||state.referencesBusy?.()||current&&current.phase!=='selected'&&current.phase!=='complete'&&current.phase!=='retained'||!row||state.list.fieldAccess(row,'templatePath').read!=='visible'||!(/\.xlsx?$/i.test(file.name)))throw Error('请先处理原模板或选择xls/xlsx文件')
 const wasAdded=state.list.dirtyTracking.isPendingCreate(id)
 if(state.list.fieldAccess(row,'dataSetId').read!=='visible'||!wasAdded&&state.list.fieldAccess(row,'coding').read!=='visible')throw Error('模板原方案绑定不可读')
 const binding=schemeBinding(state.list.getEditingRow(id)??row)
 state.intent={id,file,binding,name:file.name,phase:'selected',commandId:undefined,oldPath:row['templatePath'],wasAdded,retainedPath:undefined,ready:undefined,pathConfirmed:false}
}
/** 仅取消未派发选择；已派发文件与未知结果不能按本地输入丢弃。 */
export function cancelExcelTemplate(ds:DataSet):void{
 const state=stateFor(ds),intent=state.intent
 if(!intent)return
 const localInput=intent.phase==='selected'||intent.phase==='upload'&&!state.command.hasUnconfirmedSave
 if(state.busy||!localInput&&intent.phase!=='complete'&&intent.phase!=='retained')throw Error('原模板已派发或尚未确认，不能取消')
 if(localInput&&intent.commandId){state.command.discardPendingChanges([intent.commandId]);state.resource.releaseCancelled(state.command,intent.commandId)}
 state.intent=undefined
}
export function readExcelTemplate(ds:DataSet):Readonly<{id:string;name:string;phase:ExcelTemplatePhase;retainedPath:string|undefined;busy:boolean;unconfirmed:boolean}>|undefined{
 const state=states.get(ds),intent=state?.intent
 return state&&intent?{id:intent.id,name:intent.name,phase:intent.phase,retainedPath:intent.retainedPath,busy:state.busy,unconfirmed:state.command.hasUnconfirmedSave||state.target.hasUnconfirmedSave}:undefined
}
/** 明确保留已核字节且未被原方案采用的文件，不删除、不重传，不宣称发布成功。 */
export async function retainExcelTemplate(ds:DataSet):Promise<void>{
 const state=stateFor(ds),intent=state.intent
 if(!intent||state.busy||intent.phase!=='publication'||state.command.hasUnconfirmedSave||state.target.hasUnconfirmedSave)throw Error('未知模板不能结束为已知未发布')
 state.busy=true
 try{
  const value=verificationPath(state,intent)
  if(!intent.pathConfirmed&&(state.target.hasEditingChanges()||state.target.dirtyTracking.hasPendingChanges())){onlyPath(state,intent,value);state.target.discardPendingChanges([intent.id])}
  const row=await readTarget(state,intent)
  if(intent.pathConfirmed&&row['templatePath']!==value)throw Error('模板路径曾已确认，当前方案路径已变化')
  await verifyTemplateBytes(state,intent,value)
  if(row['templatePath']===value){state.resource.releasePublished(state.command,intent.commandId??'');intent.phase='complete'}
  else{state.resource.releaseUnpublished(state.command,intent.commandId??'');intent.retainedPath=value;intent.phase='retained'}
  intent.file=undefined;intent.ready=undefined
 }finally{state.busy=false}
}
/** 未知本次只恢复原阶段；已确认文件后再按原正式方案独立提交路径。 */
export async function saveExcelTemplate(ds:DataSet):Promise<void>{
 const state=stateFor(ds),intent=state.intent
 if(!intent||state.busy||intent.phase==='complete'||intent.phase==='retained')throw Error('原模板输入缺失或正在处理')
 state.busy=true
 try{
  original(state,intent)
  if(!state.creationReady()||!clean(state.list))throw Error('请先确认原方案的新增或普通修改')
  if(intent.phase==='selected'){
   verificationView(state)
   const row=await readTarget(state,intent)
   if(state.target.fieldAccess(row,'templatePath').write!=='allowed')throw Error('原方案模板路径当前不可写')
   if(!Object.is(row['templatePath'],intent.oldPath)&&!(intent.wasAdded&&empty(row['templatePath'])&&empty(intent.oldPath)))throw Error('选择后的原方案模板路径已变化')
   // 新增草稿的缺省值须在独立核对通过后固定为正式存储值；发布阶段仍严格比较该基线。
   intent.oldPath=row['templatePath']
   intent.binding=schemeBinding(row)
   intent.ready=state.target.captureReadRow(row,[...bindingFields,'templatePath'])
   await state.command.refresh();original(state,intent)
   state.permit=true
   let command
   const file=intent.file;if(!file)throw Error('模板原File已释放')
   try{command=await state.command.addRow({schemeId:intent.id,originalName:file.name,size:file.size})}finally{state.permit=false}
   const id=state.command.getPkKey(command);if(typeof id!=='string')throw Error('模板原命令ID缺失')
   intent.commandId=id;intent.phase='upload'
  }
  const commandId=intent.commandId;if(!commandId)throw Error('模板原命令缺失')
  if(intent.phase==='upload'){
   const receipt=await save(state,state.command,commandId)
   intent.verificationPath=path(state,intent);intent.phase='publication'
   if(receipt.followUpError)throw receipt.followUpError
   if(receipt.verified)return
  }
  {
   if(state.target.hasUnconfirmedSave){
    await save(state,state.target,intent.id)
    intent.pathConfirmed=true
    return
   }
   const value=verificationPath(state,intent)
   if(intent.pathConfirmed)await readConfirmedPath(state,intent,value)
   else{
    if(state.target.hasEditingChanges()||state.target.dirtyTracking.hasPendingChanges()){onlyPath(state,intent,value);state.target.discardPendingChanges([intent.id])}
    const row=await readTarget(state,intent)
    if(row['templatePath']!==value){
     if(!Object.is(row['templatePath'],intent.oldPath))throw Error('原方案模板路径已被其他修改替换')
     if(state.target.fieldAccess(row,'templatePath').write!=='allowed')throw Error('原方案模板路径当前不可写')
     const checked=await verifyTemplateBytes(state,intent,value)
     if(state.target.fieldAccess(checked,'templatePath').write!=='allowed')throw Error('原方案模板路径当前不可写')
     state.target.updateEditingValue(intent.id,'templatePath',value);onlyPath(state,intent,value)
     const receipt=await save(state,state.target,intent.id)
     intent.pathConfirmed=true
     if(receipt.followUpError)throw new Error(`模板路径已确认，但后续处理失败：${receipt.followUpError.message}`,{cause:receipt.followUpError})
     await readConfirmedPath(state,intent,value)
    }
   }
   await verifyTemplateBytes(state,intent,value)
   state.resource.releasePublished(state.command,commandId);intent.file=undefined;intent.ready=undefined;intent.phase='complete'
  }
 }finally{state.busy=false}
}

/** 只接受当前方案发布期间原命令的私有回执，核验结果不携带文件或字节。 */
export function bindTemplateVerification(view:DataView):BindReadonlyCommandQueryOptions{
 const ds=view.dataSet
 if(ds?.scenarioId!==scene||view.viewId!=='default'||view.tableName!=='TemplateVerification'||view.primaryKey!=='commandId')throw Error('模板核验视图身份不符')
 const guard=()=>{
  if(view.destroyed||ds.destroyed||ds.getView('TemplateVerification')!==view)throw Error('模板核验视图已失效')
  stateFor(ds)
 }
 return {resource:{resourceType:'logical-view',resourceId:'excel:template-verification'},derivedQueries:'bound-view-only',guard,
  captureQueryInputs:()=>{
   const state=stateFor(ds),check=state.checking
   return ()=>{
    if(!check||state.checking!==check)throw Error('模板字节核验已失效')
    check()
   }
  },
  loadRows:async current=>{
   const state=stateFor(ds),intent=state.intent,id=intent?.commandId
   if(current!==view||!state.busy||intent?.phase!=='publication'||!id||view.queryContext['commandId']!==id)throw Error('模板核验缺少原发布命令')
   const value=verificationPath(state,intent),row=state.command.rows.find(item=>state.command.getPkKey(item)===id)
   if(!row)throw Error('模板原回执缺失')
   const checked=await state.verify(row)
   original(state,intent)
   if(view.queryContext['commandId']!==id||checked?.['commandId']!==id||checked['schemeId']!==intent.id||checked['templatePath']!==value||path(state,intent)!==value)throw Error('模板核验与原回执不符')
   return [{commandId:id,templatePath:value}]
  }}
}

function verificationView(state:State):DataView{
 const view=state.ds.getView('TemplateVerification')
 if(!view||view.destroyed||view.dataTable?.resourceType!=='logical-view'||view.dataTable.resourceId!=='excel:template-verification'||view.primaryKey!=='commandId'||!view.columns.some(column=>column.name==='templatePath'))throw Error('模板核验入口缺失')
 return view
}

async function verifyTemplateBytes(state:State,intent:Intent,value:string):Promise<DataRow>{
 const view=verificationView(state),id=intent.commandId
 if(!id)throw Error('模板核验缺少原命令')
 const before=targetRow(state,intent)
 const expected=before['templatePath']
 const assertTarget=state.target.captureReadRow(before,[...bindingFields,'templatePath'])
 state.checking=()=>{
  original(state,intent)
  assertTarget()
  if(view.queryContext['commandId']!==id||verificationPath(state,intent)!==value)throw Error('模板核验目标已变化')
 }
 try{
  view.queryContext={commandId:id}
  const result=await view.requestRefresh({defer:false})
  state.checking()
  if(result.refreshStatus!=='read')throw result.error??Error(result.message??'模板字节未核实')
  const rows=view.readSnapshot().rows
  if(path(state,intent)!==value||!clean(state.list)||!clean(state.target)||rows.length!==1||rows[0]?.['commandId']!==id||rows[0]['templatePath']!==value)throw Error('模板核验结果与原方案不符')
 }catch(cause){
  if(!intent.pathConfirmed)throw cause
  throw new Error(`模板路径已确认，但文件复核失败：${cause instanceof Error?cause.message:String(cause)}`,{cause})
 }finally{delete state.checking}
 // 下载期间另一会话可能换绑，旧查询行即使仍在本地有效也不能据此覆盖或结束。
 const fresh=await readTarget(state,intent)
 if(!Object.is(fresh['templatePath'],expected)||!clean(state.list)||!clean(state.target)||verificationPath(state,intent)!==value) {
  throw Error('文件复核期间原方案模板关联已变化，请重新核对')
 }
 return fresh
}
