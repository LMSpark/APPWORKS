/**
 * @module app:lowcode/resources/semi-structured/excel-import/catalog/creation
 * 职责：编排本次方案Added确认、一次领码和原行coding回写。
 * 边界：字段与回执仅保存在原DataView；此处只持身份、阶段及校验证据，不创建查询或保存owner。
 * AI用途：区分新增确认、领码和编码回写，恢复时先核对原操作所处阶段。
 */
import {RequestState, type DataRow, type DataSet, type DataView, settleViewSave} from '@spark-appworks/spark-data'
import { BusinessCodeAssignmentResource, ExcelTemplateUploadResource } from '@/platform-adapters/api'
import type {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {isRecord,type HttpClientBase} from '@spark-appworks/spark-utils'
import type {LowcodeDataSpaceAssemblerInput} from '../../../../data-space/assembler'

import type {CodeAllocation} from '@spark-appworks/spark-numbering'
import {captureRegisteredSource} from '../../../../data-space/registered-table'
import {readOriginalAllocation,type AllocationReader} from '../../../structured-config/data-code/allocation-readback'
import {bindTemplateContent,pendingTemplateDetach} from './template-reference'
import {bindExcelTemplate,bindTemplateVerification} from './template'

const scene='36B01771C627B9BF5CD493DC75B996A1',model='Base_Import_solution',commandTable='BusinessCodeAssignment',rule='A3A38857F7584319844A826EF9AAA881'
const fields=['solutionName','description','dataSetId','templatePath'] as const
/** 一次方案创建从录入、创建确认、领码到回写的阶段，终态区分完成和保留。 */
type Phase='input'|'created'|'allocation'|'writeback'|'complete'|'retained'
/** 保留方案时记录领码未派发、已分配或编码已回写。 */
type RetainedOutcome='not-dispatched'|'assigned'|'written'
/** 首次读到的正式分配在同窗口和独立重开时均须按原键复查。 */
type AllocationEvidence = Readonly<{
 /** 本人确认的原分配。 */
 proof: CodeAllocation
 /** 重新读取同一个登记来源并核实分配未变。 */
 verify(): Promise<void>
 /** 本次只读回执必须指向首笔分配。 */
 accept(fresh:CodeAllocation): string
 /** 提交捕获前检查原选择、原人和执行域。 */
 current(): void
}>
type Intent={allocation?:AllocationEvidence;id:string;phase:Phase;retained?:RetainedOutcome;commandId:string|undefined;signature:string|undefined;allocationGuard:(()=>void)|undefined;codingConfirmed:boolean}
type State={input:Input;ds:DataSet;catalog:DataView;target:DataView;command:DataView;scope:()=>void;intent:Intent|undefined;busy:boolean;permit:boolean}
/** 目录装配所用场景配置、请求客户端、执行域读取和当前实例检查。 */
type Input=Readonly<{
  /** 装配当前资源及其视图时使用的配置。 */
  config:ScenarioViewConfig;
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http:HttpClientBase;
  /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
  readScope:ConstructorParameters<typeof BusinessCodeAssignmentResource>[0]['readScope'];
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
  /** 可读取原分配表时，按本次业务行和规则恢复已领未写的号码。 */
  recovery?:AllocationReader
}>
const states=new WeakMap<DataSet,State>()
function stateFor(ds:DataSet):State{const state=states.get(ds);if(!state)throw Error('Excel新增命令尚未正式绑定');state.scope();return state}
function clean(view:DataView):boolean{return !view.hasUnconfirmedSave&&!view.hasEditingChanges()&&!view.dirtyTracking.hasPendingChanges()&&!view.mutating}
function signature(row:DataRow):string{return JSON.stringify(fields.map(field=>row[field]??''))}
function scopeSignature(input:Input):string{const scope=input.readScope();return JSON.stringify([scope.token,Object.entries(scope.headers).sort(([a],[b])=>a.localeCompare(b))])}
function original(state:State,intent:Intent):void{state.scope();if(state.intent!==intent)throw Error('Excel新增目标已失效')}
function assignedCode(state:State,intent:Intent):string{
 intent.allocation?.current()
 if(intent.allocation&&!intent.commandId)return intent.allocation.proof.code
 if(!intent.commandId)throw Error('Excel原领码命令缺失')
 const command=state.command.rows.find(row=>state.command.getPkKey(row)===intent.commandId),code=command?.['code']
 if(command?.['rowId']!==intent.id||command['ruleId']!==rule||typeof code!=='string'||!code||state.command.fieldAccess(command,'code').read!=='visible')throw Error('Excel缺少原领码只读回执')
 if(intent.allocation&&intent.allocation.proof.code!==code)throw Error('原分配与领码命令不符')
 return code
}
function assertOnlyCoding(state:State,intent:Intent,code:string):void{
 original(state,intent)
 const baseline=state.target.rows.find(row=>state.target.getPkKey(row)===intent.id),pending=state.target.getEditingRow(intent.id),diff=state.target.getDirtyChanges(intent.id)
 if(!baseline||state.target.dirtyTracking.pendingCreateIds.size||state.target.dirtyTracking.pendingDeleteIds.size
  ||Object.keys(diff).some(field=>field!=='coding')||pending&&state.target.columns.some(column=>column.name!=='coding'&&!Object.is(pending[column.name],baseline[column.name]))
  ||(pending??baseline)['coding']!==code)throw Error('Excel编码回写不能夹带其他字段或替换原编码')
}
function targetRow(state:State,intent:Intent):DataRow{
 original(state,intent)
 const view=state.target,row=view.rows[0]
 if(view.requestState!==RequestState.Loaded||view.loadingError||!view.isCompleteResult(1)||view.queryContext['importConfigId']!==intent.id||!row||view.getPkKey(row)!==intent.id
  ||[...fields,'coding'].some(field=>view.fieldAccess(row,field).read!=='visible'))throw Error('Excel原方案尚未独立回读或所需字段不可读')
 return row
}
async function readTarget(state:State,intent:Intent):Promise<DataRow>{
 original(state,intent)
 if(!clean(state.target))throw Error('请先处理原方案回写，不能覆盖其修改或未知保存')
 state.target.queryContext={importConfigId:intent.id};await state.target.refresh();original(state,intent)
 return targetRow(state,intent)
}
async function readConfirmedCoding(state:State,intent:Intent,code:string):Promise<void>{
 try{
  const row=await readTarget(state,intent)
  intent.allocation?.current()
  if(signature(row)!==intent.signature)throw Error('原方案内容已变化')
  if(row['coding']!==code)throw Error('当前编码与原回执不一致')
 }catch(cause){throw new Error(`Excel编码写回已确认，但原方案回读失败：${cause instanceof Error?cause.message:String(cause)}`,{cause})}
}
async function saveView(state:State,view:DataView,id:string){
 const receipt=await settleViewSave(view,{id,operation:view===state.target?'update':'create',
  ...(view===state.command?{}:{requireOriginalReceipt:true})})
 state.scope()
 return receipt
}
/** 首次场景装配绑定本地声明命令，不从历史空coding授予领码资格。 */
export function createExcelCatalogBindings(input:Input):Pick<LowcodeDataSpaceAssemblerInput,'commandBindings'|'projectionBindings'>{
 if(input.config.scenarioId!==scene)return{}
 input.assertCurrent()
 const tables=input.config.toJSON()['tables'],table=isRecord(tables)?tables[commandTable]:undefined,definition=isRecord(tables)?tables[model]:undefined,binding=isRecord(definition)?definition['modelBinding']:undefined
 if(!isRecord(table)||table['resourceType']!=='command'||table['resourceId']!==BusinessCodeAssignmentResource.resourceId||!isRecord(binding)||binding['modelId']!==`${scene}p000`||binding['modelName']!==model)throw Error('EXCEL_CREATION_BINDING: 正式方案或领码声明不符')
 return{projectionBindings:{TemplateContent:bindTemplateContent,TemplateVerification:bindTemplateVerification},commandBindings:{[ExcelTemplateUploadResource.resourceId]:command=>bindExcelTemplate(command,{...input,creationReady:()=>{const ds=command.dataSet;if(!ds)return false;const phase=readExcelSchemeCreation(ds)?.phase;return phase===undefined||phase==='complete'||phase==='retained'}}),[BusinessCodeAssignmentResource.resourceId]:command=>{
  const ds=command.dataSet,catalog=ds?.getView(model),target=ds?.getView(model,'editorTarget')
  if(ds?.scenarioId !== scene||!catalog||!target||command.viewId!=='default'||states.has(ds)||catalog.dataTable?.modelBinding?.modelId!==`${scene}p000`||catalog.dataTable.modelBinding.modelName!==model)throw Error('EXCEL_CREATION_BINDING: 首次实例或原视图不符')
  const context=JSON.stringify(catalog.queryContext),execution=scopeSignature(input),declaration=()=>JSON.stringify([target.queryConfig,target.filterExpression,target.sortExpression]),targetDefinition=declaration()
  const scope=()=>{input.assertCurrent();if(ds.destroyed||[catalog,target,command].some(view=>view.destroyed||ds.getView(view.tableName,view.viewId)!==view)||JSON.stringify(catalog.queryContext)!==context||scopeSignature(input)!==execution||declaration()!==targetDefinition)throw Error('Excel新增原实例或查询范围已变化')}
  const state:State={input,ds,catalog,target,command,scope,intent:undefined,busy:false,permit:false};states.set(ds,state)
  // 同一模型的公共保存捕获重核真实差异，防止暂存通知和异步预检期间夹入其他列。
  catalog.dataTable.setQuerySaveRule({groups:[...(catalog.dataTable.querySaveRule?.groups??[]),{fields:['coding'],validate:()=>{
   const intent=state.intent
   if(intent?.phase==='writeback'&&(target.hasEditingChanges()||target.dirtyTracking.hasPendingChanges()))assertOnlyCoding(state,intent,assignedCode(state,intent))
  }}]})
  return new BusinessCodeAssignmentResource({http:input.http,readScope:input.readScope,prepare:(_view,row)=>{
   const intent=state.intent
   if(!state.permit||intent?.phase !== 'created'||intent.commandId!==undefined||row['rowId']!==intent.id||row['ruleId']!==rule||!intent.allocationGuard)throw Error('领码缺少本次原Added确认及原目标许可')
   intent.allocationGuard();state.permit=false
   const allocation={scenarioId:scene,rowId:intent.id,ruleId:rule,assertCurrent:()=>{original(state,intent);intent.allocationGuard?.()}}
   const reader=input.recovery
   if(!reader)return allocation
   const actorId=reader.readActor(),checkRegistration=captureRegisteredSource()
   const current=()=>{
    original(state,intent)
    if(!actorId||reader.readActor()!==actorId)throw Error('原领码人员已变化')
   }
   const read=()=>readOriginalAllocation(reader,input.http,{...allocation,actorId,checkRegistration,assertCurrent:current})
   return{...allocation,verifyAllocation:async()=>{
    allocation.assertCurrent()
    const proof=await read()
    allocation.assertCurrent()
    intent.allocation??=retainAllocation(proof,read,current)
    return intent.allocation.accept(proof)
   }}
  }}).binding(command)
 }}}
}
/** 已关联只读展示；仅缺号且本次原行可写时提供一次进入回写阶段的操作。 */
type AllocationReview = Readonly<{
 /** 原规则、业务行、人员、分配记录及号码。 */
 allocation: CodeAllocation
}> & (Readonly<{
 /** 一致或无写入许可时不提供回写。 */
 status:'linked'|'readonly'
}> | Readonly<{
 /** 原方案尚无编号，允许本人确认后继续。 */
 status:'pending'
 /** 固定原分配，随后复用正常的编码回写和未知复核流程。 */
 resume():void
}>)

/** 独立打开时先按业务键查询本人唯一分配。空编码、查无登记或查无分配均不能触发领号。 */
export async function inspectExcelAllocation(ds:DataSet,id:string):Promise<AllocationReview>{
 const state=stateFor(ds),{catalog,target,command,input}=state,reader=input.recovery
 const selected=catalog.rows.find(row=>catalog.getPkKey(row)===id)
 if(!reader||!selected||!id||selected['rowid']!==id)throw Error('无法按原方案核对领码，请检查分配表登记与读取许可')
 const check=catalog.captureReadRow(selected,['rowid',...fields,'coding'])
 const prior=state.intent,actorId=reader.readActor(),checkRegistration=captureRegisteredSource()
 const current=()=>{
  state.scope()
  if(!actorId||actorId!==reader.readActor())throw Error('原领码人员已变化')
 }
 const ready=()=>{
  current();check()
  if(pendingTemplateDetach(ds)||state.intent!==prior||prior&&prior.phase!=='complete'&&prior.phase!=='retained'||![catalog,target,command].every(clean))throw Error('原方案或待办已变化，请重新核对')
 }
 const read=()=>readOriginalAllocation(reader,input.http,{scenarioId:scene,rowId:id,ruleId:rule,actorId,assertCurrent:current,checkRegistration})
 if(state.busy)throw Error('请先处理原方案')
 ready()
 state.busy=true
 try{
  const allocation=await read()
  ready()
  target.queryContext={importConfigId:id}
  const result=await target.requestRefresh({defer:false})
  ready()
  const row=target.rows[0]
  if(result.refreshStatus!=='read'||!target.isCompleteResult(1)||!row||target.getPkKey(row)!==id||target.queryContext['importConfigId']!==id)throw Error('原方案未能独立回读')
  const exact=target.captureReadRow(row,['rowid',...fields,'coding'])
  exact()
  if(signature(selected)!==signature(row)||selected['coding']!==row['coding'])throw Error('目录与原方案不一致，请刷新')
  if(row['coding']===allocation.code)return {allocation,status:'linked'}
  if(row['coding']!==null&&row['coding']!==undefined&&row['coding']!=='')throw Error('原方案编码与分配冲突，不能替换')
  const allowed=()=>target.editActionState(row)==='enabled'&&target.fieldAccess(row,'coding').write==='allowed'
  if(!allowed())return {allocation,status:'readonly'}
  return {allocation,status:'pending',resume(){
   ready();exact()
   if(state.busy||!allowed())throw Error('原方案已变化或编码不可写')
   state.intent={id,phase:'writeback',commandId:undefined,signature:signature(row),allocationGuard:undefined,
    codingConfirmed:false,allocation:retainAllocation(allocation,read,current)}
  }}
 }finally{state.busy=false}
}

/** 开始原DataView新增输入；未确认Added前可取消，打开本身零领码/零后端写。 */
export async function startExcelSchemeCreation(ds:DataSet):Promise<string>{
 const state=stateFor(ds)
 if(state.busy||pendingTemplateDetach(ds)||state.intent&&state.intent.phase!=='complete'&&state.intent.phase!=='retained'||![state.catalog,state.target,state.command].every(clean))throw Error('请先处理原Excel方案新增或保存')
 state.busy=true
 try{
  const row=await state.catalog.addRow({}),id=state.catalog.getPkKey(row)
  state.scope();if(typeof id!=='string'||!id||!state.catalog.dirtyTracking.isPendingCreate(id))throw Error('Excel原DataView未产生本次Added身份')
  state.intent={id,phase:'input',commandId:undefined,signature:undefined,allocationGuard:undefined,codingConfirmed:false};return id
 }finally{state.busy=false}
}
/** 只返回流程身份，不复制表单字段或已分配编码。 */
export function readExcelSchemeCreation(ds:DataSet):Readonly<{id:string;phase:Phase;retained:RetainedOutcome|undefined;busy:boolean;unconfirmed:boolean}>|undefined{
 const state=states.get(ds),intent=state?.intent
 return state&&intent?{id:intent.id,phase:intent.phase,retained:intent.retained,busy:state.busy,unconfirmed:[state.catalog,state.target,state.command].some(view=>view.hasUnconfirmedSave)}:undefined
}
/** 显式结束已知未完成处理，保留正式方案和已知领码回执；不取消已保存行，不解除未知派发。 */
export async function endExcelSchemeCreation(ds:DataSet):Promise<void>{
 const state=states.get(ds),intent=state?.intent
 if(!state||!intent||ds.destroyed||state.busy||!['created','allocation','writeback'].includes(intent.phase)||[state.catalog,state.target,state.command].some(view=>view.destroyed||ds.getView(view.tableName,view.viewId)!==view||view.hasUnconfirmedSave)||!clean(state.catalog))throw Error('未知或未保存的原处理不能按已保存方案结束')
 // Added已明确确认且从未准备领码：这里只结束原本地窗口，不读取新执行域或推断远端当前值。
 if(intent.phase==='created'){
  if(intent.commandId!==undefined||intent.signature===undefined||state.permit||![state.catalog,state.target,state.command].every(clean))throw Error('原新增事实或未派发状态不符')
  intent.retained='not-dispatched';intent.phase='retained';return
 }
 state.scope()
 state.busy=true
 try{
  if(state.target.hasEditingChanges()||state.target.dirtyTracking.hasPendingChanges()){
   if(intent.phase!=='writeback'||intent.codingConfirmed)throw Error('原方案尚有其他修改')
   assertOnlyCoding(state,intent,assignedCode(state,intent));state.target.discardPendingChanges([intent.id])
  }
  if(signature(await readTarget(state,intent))!==intent.signature)throw Error('Excel原方案内容已变化，不能结束原编码处理')
  if(![state.catalog,state.target].every(clean)||state.command.hasUnconfirmedSave||state.command.mutating||intent.phase!=='allocation'&&!clean(state.command))throw Error('原方案仍有未处理修改')
  if(intent.phase==='allocation'){
   const row=state.command.rows.find(item=>state.command.getPkKey(item)===intent.commandId)
   if(!intent.commandId||state.command.dirtyTracking.pendingCreateIds.size!==1||!state.command.dirtyTracking.isPendingCreate(intent.commandId)||state.command.hasEditingChanges()||row?.['rowId']!==intent.id||row['ruleId']!==rule)throw Error('原领码输入已变化或未确认，不能结束')
   state.command.discardPendingChanges([intent.commandId])
   intent.retained='not-dispatched'
  }else{
   assignedCode(state,intent)
   intent.retained=intent.codingConfirmed?'written':'assigned'
  }
  intent.phase='retained'
 }finally{state.busy=false}
}
/** 仅在原Added未确认、无未知结果时取消本地输入，不回滚已保存方案或共享流水。 */
export function cancelExcelSchemeCreation(ds:DataSet):void{
 const state=stateFor(ds),intent=state.intent
 if(!intent||state.busy||intent.phase!=='input'||state.catalog.hasUnconfirmedSave)throw Error('已保存或未知的Excel新增不能按未保存输入取消')
 state.catalog.discardPendingChanges([intent.id]);state.intent=undefined
}
/** 每阶段只保存原单ID；未知恢复只核原保存，本次调用不接着派发下一阶段。 */
export async function saveExcelSchemeCreation(ds:DataSet):Promise<void>{
 const state=stateFor(ds),intent=state.intent
 if(!intent||state.busy)throw Error('Excel原新增输入缺失或正在处理')
 state.busy=true
 try{
  original(state,intent)
  if(intent.phase==='input'){
   const receipt=await saveView(state,state.catalog,intent.id)
   const row=state.catalog.rows.find(item=>state.catalog.getPkKey(item)===intent.id);if(!row)throw Error('Excel新增回执缺少原行')
   intent.signature=signature(row);intent.phase='created'
   if(receipt.followUpError)throw new Error(`Excel方案新增已确认，但后续处理失败：${receipt.followUpError.message}`,{cause:receipt.followUpError})
   if(receipt.verified)return
  }
  if(intent.phase==='created'){
   if(state.catalog.hasPendingSavedRowPermissions)await state.catalog.refreshSavedRowPermissions()
   const row=await readTarget(state,intent)
   if(signature(row)!==intent.signature||row['coding']!==null&&row['coding']!==undefined&&row['coding']!=='')throw Error('Excel新增独立回读与原保存不符或编码已有值')
   if(!clean(state.catalog)||state.target.fieldAccess(row,'coding').write!=='allowed')throw Error('Excel原方案仍有修改或编码不可写')
   const captured=state.target.captureReadRow(row,[...fields,'coding'])
   intent.allocationGuard=()=>{original(state,intent);captured();if(!clean(state.catalog)||!clean(state.target)||state.target.fieldAccess(row,'coding').write!=='allowed')throw Error('Excel领码原行或写权限已变化')}
   await state.command.refresh();original(state,intent)
   state.permit=true
   let command
   try{command=await state.command.addRow({rowId:intent.id,ruleId:rule})}finally{state.permit=false}
   const id=state.command.getPkKey(command);if(typeof id!=='string'||!id)throw Error('Excel领码输入缺少原命令ID')
   intent.commandId=id;intent.phase='allocation'
  }
  if(intent.phase==='allocation'){
   if(!intent.commandId)throw Error('Excel原领码命令缺失')
   const receipt=await saveView(state,state.command,intent.commandId)
   assignedCode(state,intent);intent.phase='writeback'
   if(receipt.followUpError)throw receipt.followUpError
   if(receipt.verified)return
  }
  if(intent.phase==='writeback'){
   if(!clean(state.catalog))throw Error('Excel原方案存在其他未处理修改，不能夹带回写')
   const code=assignedCode(state,intent)
   if(state.target.hasUnconfirmedSave){
    await saveView(state,state.target,intent.id)
    intent.codingConfirmed=true
    return
   }
   if(intent.codingConfirmed){
    await intent.allocation?.verify()
    await readConfirmedCoding(state,intent,code)
    intent.phase='complete'
    return
   }
   if(state.target.hasEditingChanges()||state.target.dirtyTracking.hasPendingChanges()){
    assertOnlyCoding(state,intent,code)
    // 已知失败只撤回本阶段持有的coding草稿，再按新鲜正式行检查冲突；未知不得走此分支。
    state.target.discardPendingChanges([intent.id])
   }
   const row=await readTarget(state,intent)
   if(intent.allocation){
    const same=state.target.captureReadRow(row,['rowid',...fields,'coding'])
    await intent.allocation.verify()
    same()
    if(!clean(state.target)||!clean(state.catalog)||targetRow(state,intent)!==row)throw Error('核验期间原方案已变化')
   }
   if(signature(row)!==intent.signature)throw Error('Excel原方案内容已变化，不能回写已分配编码')
   if(row['coding']===code)throw Error('Excel当前编码与领码相同，但缺少原回写确认，请核对原方案')
   if(row['coding']!==null&&row['coding']!==undefined&&row['coding']!=='')throw Error('Excel原行编码与已分配回执冲突')
   if(state.target.editActionState(row)!=='enabled'||state.target.fieldAccess(row,'coding').write!=='allowed')throw Error('Excel原行编码当前不可写')
   state.target.updateEditingValue(intent.id,'coding',code);assertOnlyCoding(state,intent,code)
   const receipt=await saveView(state,state.target,intent.id)
   intent.codingConfirmed=true
   if(receipt.followUpError)throw new Error(`Excel编码写回已确认，但后续处理失败：${receipt.followUpError.message}`,{cause:receipt.followUpError})
   await intent.allocation?.verify()
   await readConfirmedCoding(state,intent,code)
   intent.phase='complete'
  }
 }finally{state.busy=false}
}

/** 不以号码相同替代分配键相同。读取器始终锁定原人员、业务行、规则和登记来源。 */
function retainAllocation(proof:CodeAllocation,read:()=>Promise<CodeAllocation>,current:()=>void):AllocationEvidence{
 const accept=(fresh:CodeAllocation)=>{
  current()
  if(fresh.allocationId!==proof.allocationId||fresh.code!==proof.code)throw Error('原分配记录已变化，禁止回写')
  return proof.code
 }
 return {proof,current,accept,async verify(){accept(await read())}}
}
