/**
 * @module app:lowcode/resources/structured-config/workflow-definition/creation
 * 职责：用原目录新增禁用定义，凭新增回执领码，按本人原分配回写并独立复核。
 * 边界：每次只处理一行。未知只查原操作，独立重开只准核对或补写已分配的编码。
 * AI用途：定位创建、领码、回写三次提交及各自的中断恢复条件。
 */
import {settleViewSave,type DataSet,type DataView} from '@spark-appworks/spark-data'
import {matchBusinessCodeRule,type CodeAllocation} from '@spark-appworks/spark-numbering'
import {prepareWorkflowDraft,readWorkflowDisabled,readWorkflowDraft} from '@spark-appworks/spark-process'
import {BusinessCodeAssignmentResource,DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import type {LowcodeDataSpaceAssemblerInput} from '../../../data-space/assembler'
import {captureRegisteredSource,hasRegisteredFields,readRegisteredRecords} from '../../../data-space/registered-table'
import {readOriginalAllocation,type AllocationReader} from '../data-code/allocation-readback'
import {LowcodeDataCode} from '../data-code/resource'
import {LowcodeWorkflowDefinition} from './resource'

const ruleId='E06753D019382D5E479264B70258ADE0'
const fields=['rowid','name','sysid','version','status','activeType','workflow_key'] as const
/** 首建时固定的正式字段。 */
type Draft=ReturnType<typeof prepareWorkflowDraft>
/** 共用业务领码命令所要求的传输合同。 */
type Source=ConstructorParameters<typeof BusinessCodeAssignmentResource>[0]
/** 主项目为原目录实例注入的领码和复查能力。 */
type Binding=Pick<Source,'http'|'readScope'> & Readonly<{
  /** 当前正式应用。 */
  applicationId:string
  /** 按原执行域装配读模型和分配记录的能力。 */
  reader:AllocationReader
  /** 仅目录场景注册领码。 */
  scenarioId:string
  /** 原运行实例和执行域守卫。 */
  assertCurrent():void
}>
/** 按原回执逐步推进，回写确认后只允许复读。 */
type Phase='insert'|'created'|'allocate'|'write'|'readback'
/** 当前原行的处理状态，不跨人或应用复用。 */
type Attempt={
  /** 原行唯一键，不随选择变化。 */
  rowId:string
  /** 固定新增输入，不能按重读结果修改预期。 */
  draft:Draft
  /** 当前唯一可推进的步骤。 */
  phase:Phase
  /** 命令创建后即固定，不从历史空号创建命令。 */
  commandId?:string
  /** 本人原分配，重开和首次处理共用。 */
  proof?:CodeAllocation
  /** 待派发领码命令持有的原目标许可。 */
  guard?:()=>void
  /** 同一调用持续核对原分配表登记。 */
  checkRegistration:ReturnType<typeof captureRegisteredSource>
  /** 每次提交前重新读取相同的正式设计和物理表。 */
  verifyRule:()=>Promise<void>
}
/** 同一目录实例内共用的原视图、调用边界与待办。 */
type Context={
  /** 宿主注入的本次执行边界。 */
  input:Binding
  /** 原目录查询负责建行。 */
  catalog:DataView
  /** 原键精确查询负责回写。 */
  target:DataView
  /** 仅首次新增确认后可用。 */
  command:DataView
  /** 禁止同时创建或恢复其他定义。 */
  busy:boolean
  /** 本次调用唯一的新增或恢复。 */
  attempt?:Attempt
  /** 首次绑定时的人员和实例。 */
  current:()=>void
}
const contexts=new WeakMap<DataSet,Context>()
function clean(view:DataView){
  return !view.hasUnconfirmedSave&&!view.hasEditingChanges()&&!view.dirtyTracking.hasPendingChanges()&&!view.mutating
}
function original(ctx:Context,attempt:Attempt){
  ctx.current()
  if(ctx.attempt!==attempt)throw Error('原工作流新增已失效')
}
function access(catalog:DataView){
  const ctx=catalog.dataSet&&contexts.get(catalog.dataSet)
  if(ctx?.catalog!==catalog||ctx.busy)throw Error('工作流目录尚未就绪或正在处理')
  ctx.current()
  return ctx
}

async function captureRule(ctx:Context){
  const {reader,http,applicationId,scenarioId}=ctx.input
  const assertCurrent=ctx.current,sourceName=LowcodeWorkflowDefinition.catalogMetaName
  const registration=captureRegisteredSource(),identity=captureRegisteredSource()
  const verify=async()=>{
    assertCurrent()
    const model=await reader.design.readTableModel({designScenarioId:DATA_SPACE_DESIGN_FORM_KEY,dataSpaceId:scenarioId,sourceName,assertCurrent})
    assertCurrent()
    const primary=model.fields.filter(field=>field.primaryKey),key=primary[0]
    const outputs=model.fields.filter(field=>field.canonicalName==='workflow_key'&&field.output),output=outputs[0]
    if(!model.id||model.id!==ctx.catalog.dataTable?.modelBinding?.modelId||model.primaryKey!=='rowid'||
      model.name!==sourceName||model.sourceName!==sourceName||!model.sourceId||primary.length!==1||!key?.output||key.canonicalName!=='rowid'||
      outputs.length!==1||output?.name!=='workflow_key'||[key,output].some(field=>!field.id||field.computed||field.modelId!==model.id))
      throw Error('工作流原表、主键或编码列登记不完整')
    const rule=await readRegisteredRecords({...reader,http,scenarioId:LowcodeDataCode.designScenarioId,assertCurrent},{
      sourceName:LowcodeDataCode.catalogMetaName,fields:['rowid','AppID','BusTableRowid','BusTableName','KeyFields','SaveCodeField'],
      equals:{rowid:ruleId,AppID:applicationId},single:true,checkRegistration:registration
    },rows=>{
      const row=rows[0]
      if(!row)throw Error('未读到工作流正式领码规则')
      return matchBusinessCodeRule(row,{ruleId,applicationId,tableId:model.sourceTableId,tableName:sourceName,keyField:key.name,codeField:output.name})
    })
    assertCurrent()
    identity(JSON.stringify([model.id,model.sourceId,key.id,output.id,rule]))
  }
  await verify()
  return verify
}

async function allocation(ctx:Context,attempt:Attempt){
  const {reader,http,scenarioId}=ctx.input
  const proof=await readOriginalAllocation(reader,http,{scenarioId,rowId:attempt.rowId,ruleId,actorId:reader.readActor(),
    assertCurrent:()=>original(ctx,attempt),checkRegistration:attempt.checkRegistration})
  original(ctx,attempt)
  if(attempt.proof&&(attempt.proof.allocationId!==proof.allocationId||attempt.proof.code!==proof.code))
    throw Error('本人原工作流分配已变化')
  attempt.proof=proof
  return proof
}

/** 只在原目录的正式装配中替换编码列的静态不可变约束。未进入本命令的普通编辑仍不可修改编码。 */
export function workflowCreationBindings(input:Binding):LowcodeDataSpaceAssemblerInput['commandBindings'] {
  const {scenarioId,reader}=input
  if(scenarioId!==LowcodeWorkflowDefinition.navigationScenarioId)return
  return {[BusinessCodeAssignmentResource.resourceId]:command=>{
    const ds=command.dataSet,name=LowcodeWorkflowDefinition.catalogMetaName
    const catalog=ds?.getView(name),target=ds?.getView(name,'edit'),table=catalog?.dataTable
    if(ds?.scenarioId!==scenarioId||!catalog||!table||target?.dataTable!==table||
      table.modelBinding?.modelName!==name||ds.getView('BusinessCodeAssignment')!==command||contexts.has(ds))
      throw Error('工作流目录或领码命令装配不符')
    // 目录查询和普通触发编辑不依赖领码资格。首次处理固定人员，续办仍核原身份。
    let actor:string|undefined
    const current=()=>{
      input.assertCurrent()
      const currentActor=reader.readActor()
      actor??=currentActor
      if(!actor||currentActor!==actor||input.readScope().headers['X-AppId']!==input.applicationId||
        ds.destroyed||[catalog,target,command].some(v=>v.destroyed||ds.getView(v.tableName,v.viewId)!==v))
        throw Error('原工作流目录、人员或应用已变化')
    }
    const ctx:Context={input,catalog,target,command,current,busy:false}
    table.setQuerySaveRule({groups:[...(table.querySaveRule?.groups??[]),{
      fields:['workflow_key','status'],
      validate:({created,changedFields,values})=>{
        const a=ctx.attempt
        if(!created&&!changedFields.includes('workflow_key')){
          if(typeof values['workflow_key']!=='string'||!values['workflow_key'].trim())throw Error('未赋码定义不能变更状态')
          return
        }
        current()
        if(!ctx.busy||!a||(created?a.phase!=='insert'||values['workflow_key']!==''||String(values['status'])!==a.draft.status:
          a.phase!=='write'||!a.proof||values['workflow_key']!==a.proof.code||changedFields.length!==1))
          throw Error('工作流编码只允许首建和本人原分配回写')
      },
      references:{
        operations:['create','update'],fields:fields.slice(1),triggerFields:['workflow_key'],
        validate:async({changes})=>{
          const a=ctx.attempt,change=changes[0]
          if(!a||!ctx.busy||!change||changes.length!==1||!change.matchesKey(a.rowId))throw Error('工作流原行已变化')
          const row={rowid:a.rowId,...change.values}
          if(!hasRegisteredFields(row,fields))throw Error('工作流首建字段未读全')
          const creating=change.kind==='create'
          if(!creating&&(change.originalValues?.['workflow_key']!==''||change.changedFields.length!==1||!a.proof))
            throw Error('禁止覆盖或夹带写入工作流编码')
          readWorkflowDraft(row,{...a,code:creating?null:a.proof?.code??null})
          await a.verifyRule()
          if(!creating)await allocation(ctx,a)
          original(ctx,a)
        }
      }
    }]})
    contexts.set(ds,ctx)
    return new BusinessCodeAssignmentResource({...input,prepare:(_view,row)=>{
      const a=ctx.attempt
      if(!a||!ctx.busy||a.phase!=='created'||a.commandId||!a.guard||row['rowId']!==a.rowId||row['ruleId']!==ruleId)
        throw Error('缺少原工作流新增确认，不能领码')
      return {scenarioId,rowId:a.rowId,ruleId,assertCurrent:a.guard,verifyAllocation:async()=>(await allocation(ctx,a)).code}
    }}).binding(command)
  }}
}

async function readTarget(ctx:Context,a:Attempt,code:string|null){
  const {target}=ctx
  original(ctx,a)
  if(!clean(target))throw Error('请先处理原定义编辑')
  target.queryContext={definitionId:a.rowId}
  const result=await target.requestRefresh({defer:false})
  original(ctx,a)
  const row=target.rows[0]
  if(result.refreshStatus!=='read'||!target.isCompleteResult(1)||!row||target.getPkKey(row)!==a.rowId||
    target.queryContext['definitionId']!==a.rowId||!hasRegisteredFields(row,fields))throw Error('未独立读到原工作流定义')
  const same=target.captureReadRow(row,fields)
  same()
  const outcome=readWorkflowDraft(row,{...a,code})
  const writable=()=>{
    original(ctx,a);same()
    if(!clean(target)||target.editActionState(row)!=='enabled'||target.fieldAccess(row,'workflow_key').write!=='allowed')
      throw Error('原定义或编码当前不可写')
  }
  return {outcome,writable}
}

async function begin(ctx:Context,name:string){
  const {catalog,input}=ctx,status=catalog.dataSet?.getView('workflowStatus')
  if(!status)throw Error('缺少工作流状态目录')
  const option=LowcodeWorkflowDefinition.statusOption(status,'2')
  const check=status.captureReadRow(option,['rowid','val','txt'])
  const draft=prepareWorkflowDraft({name,projectId:input.applicationId,disabled:readWorkflowDisabled(option['val'])})
  const verifyRule=await captureRule(ctx)
  check()
  if(!clean(catalog))throw Error('原目录存在未提交修改')
  const row=await catalog.addRow({...draft}),rowId=catalog.getPkKey(row)
  if(typeof rowId!=='string'||!rowId||!catalog.dirtyTracking.isPendingCreate(rowId))throw Error('未取得工作流新增原键')
  try{
    const checkRegistration=captureRegisteredSource()
    // 在建行前确认本域可查原分配，避免缺少登记时留下无法恢复的业务行。
    await readRegisteredRecords({...input.reader,http:input.http,scenarioId:input.scenarioId,assertCurrent:ctx.current},{
      sourceName:'Base_CodeAndBusInfo',fields:['rowid','CodeDesignId','BusRowid','Creator','UesCode'],
      equals:{CodeDesignId:ruleId,BusRowid:rowId},single:false,checkRegistration
    },rows=>{if(rows.length)throw Error('工作流原键已有分配')})
    ctx.current();check()
    ctx.attempt={draft,verifyRule,rowId,phase:'insert',checkRegistration}
  }catch(error){
    catalog.discardPendingChanges([rowId])
    throw error
  }
}

async function reopen(ctx:Context,rowId:string){
  const {catalog,input}=ctx
  const row=catalog.rows.find(item=>catalog.getPkKey(item)===rowId)
  if(!row||typeof row['name']!=='string'||!hasRegisteredFields(row,fields))throw Error('请选中可读的原工作流初版')
  const current=catalog.captureReadRow(row,fields)
  current()
  const draft=prepareWorkflowDraft({projectId:input.applicationId,name:row['name'],disabled:readWorkflowDisabled(row.status)})
  readWorkflowDraft(row,{rowId,draft,code:null})
  const verifyRule=await captureRule(ctx)
  current()
  const a:Attempt={draft,rowId,verifyRule,phase:'write',checkRegistration:captureRegisteredSource()}
  ctx.attempt=a
  try{
    await allocation(ctx,a)
    current()
  }catch(error){
    delete ctx.attempt
    throw error
  }
}

async function prepareAssignment(ctx:Context,a:Attempt){
  const {catalog,target,command}=ctx
  if(catalog.hasPendingSavedRowPermissions)await catalog.refreshSavedRowPermissions()
  const {writable}=await readTarget(ctx,a,null)
  a.guard=()=>{
    writable()
    if(!clean(catalog)||target.queryContext['definitionId']!==a.rowId)throw Error('工作流新增原目标已变化')
  }
  a.guard()
  await a.verifyRule()
  await command.refresh()
  a.guard()
  const input:Pick<CodeAllocation,'rowId'|'ruleId'>={rowId:a.rowId,ruleId}
  const key=command.getPkKey(await command.addRow(input))
  if(typeof key!=='string'||!key)throw Error('未取得领码原命令键')
  a.commandId=key
  a.phase='allocate'
}
async function writeCode(ctx:Context,a:Attempt){
  const {target,command}=ctx
  if(!target.hasUnconfirmedSave){
    if(!clean(target))throw Error('原定义仍有未确认的修改')
    const {code}=await allocation(ctx,a)
    if(a.commandId){
      const row=command.rows.find(item=>command.getPkKey(item)===a.commandId)
      if(row?.['rowId']!==a.rowId||row['ruleId']!==ruleId||row['code']!==code||command.fieldAccess(row,'code').read!=='visible')
        throw Error('工作流原分配与领码回执不一致')
    }
    const {writable}=await readTarget(ctx,a,null)
    writable()
    target.updateEditingValue(a.rowId,'workflow_key',code)
  }
  try{
    const receipt=await settleViewSave(target,{id:a.rowId,operation:'update',requireOriginalReceipt:true})
    a.phase='readback'
    return receipt
  }catch(error){
    if(!target.hasUnconfirmedSave&&Object.keys(target.getDirtyChanges(a.rowId)).every(key=>key==='workflow_key'))
      target.discardPendingChanges([a.rowId])
    throw error
  }
}

/** 新建只收名称，重开只能指定原键，继续处理不得替换目标。 */
type CreationAction=Readonly<{
  /** 首次建立禁用初版。 */
  kind:'new'
  /** 用户确认的初版名称。 */
  name:string
}|{
  /** 按已存在的行复核本人分配。 */
  kind:'recover'
  /** 原查询的正式业务行键。 */
  rowId:string
}|{
  /** 只继续原调用尚未确认的步骤。 */
  kind:'resume'
}>

/** 页面仅显示原处理身份，不把未决回执、许可或号码复制到其他实例。 */
export function pendingWorkflowCreation(catalog:DataView){
  const ctx=catalog.dataSet&&contexts.get(catalog.dataSet),a=ctx?.attempt
  if(!a)return
  return Object.freeze({rowId:a.rowId,phase:a.phase,unknown:[ctx.catalog,ctx.command,ctx.target].some(view=>view.hasUnconfirmedSave)})
}

/** 已明确未提交时只撤本地草稿。已建行或已分配的结果留在服务，未决不能放弃后重发。 */
export function leaveWorkflowCreation(catalog:DataView){
  const ctx=access(catalog),a=ctx.attempt
  if(!a||pendingWorkflowCreation(catalog)?.unknown)throw Error('请核验原工作流操作')
  if(a.phase==='insert')catalog.discardPendingChanges([a.rowId])
  if(a.phase==='allocate'&&a.commandId)ctx.command.discardPendingChanges([a.commandId])
  delete ctx.attempt
}

/** 凭普通保存确认推进。核验成功只改变待办阶段，须用户再次确认才会派发下一步。 */
export async function saveWorkflowCreation(catalog:DataView,action:CreationAction){
  const ctx=access(catalog),{command,target}=ctx,table=target.dataTable
  if(!table||action.kind!=='resume'&&(ctx.attempt||![catalog,target,command].every(clean)))
    throw Error('请先处理原工作流或目录修改')
  ctx.busy=true
  try{
    if(action.kind==='new')await begin(ctx,action.name)
    if(action.kind==='recover')await reopen(ctx,action.rowId)
    const a=ctx.attempt
    if(!a)throw Error('工作流新增目标已失效')
    original(ctx,a)
    if(a.phase==='insert'){
      const receipt=await settleViewSave(catalog,{id:a.rowId,operation:'create',requireOriginalReceipt:true})
      a.phase='created'
      original(ctx,a)
      if(receipt.followUpError)throw receipt.followUpError
      if(receipt.verified)return
    }
    // 只在原定义写权限复核和赋码期间打开此列，模型保存约束继续核对原键与分配。
    table.updateColumn('workflow_key',{immutable:false})
    if(a.phase==='created')await prepareAssignment(ctx,a)
    if(a.phase==='allocate'){
      if(!a.commandId)throw Error('缺少原领码命令')
      const receipt=await settleViewSave(command,{id:a.commandId,operation:'create'})
      a.phase='write'
      original(ctx,a)
      if(receipt.followUpError)throw receipt.followUpError
      if(receipt.verified)return
    }
    if(a.phase==='write'){
      const receipt=await writeCode(ctx,a)
      original(ctx,a)
      if(receipt.followUpError)throw receipt.followUpError
      if(receipt.verified)return
    }
    if(a.phase!=='readback'||!a.proof)throw Error('缺少工作流原分配')
    const proof=await allocation(ctx,a)
    const {outcome}=await readTarget(ctx,a,proof.code)
    if(outcome.state!=='assigned')throw Error('工作流尚未赋码')
    delete ctx.attempt
    return outcome
  }finally{
    table.updateColumn('workflow_key',{immutable:true})
    ctx.busy=false
  }
}
