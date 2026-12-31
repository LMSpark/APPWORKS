/**
 * @module app:resources/structured-config/workflow-definition/business-run
 * 职责：为已发布且本人获准的业务按钮装配一次同步运行或一次独立事件核对。
 * 边界：只送原行的物理主键。运行结果列表没有实例键，不以最新一次或业务对象键配对。
 * AI用途：禁止将试跑、保存或查询结果作为执行请求。按事件核对永远只读。
 */
import {withQueryView} from '@spark-appworks/spark-data'
import {prepareWorkflowRun,readWorkflowOutput,type WorkflowTrigger,type createWorkflowRunSequence} from '@spark-appworks/spark-process'
import {DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import {hasRegisteredFields} from '../../../data-space/registered-table'
import {lowcodeApi,lowcodeHttp} from '../../../lowcode-http'
import type {BusinessFileCall} from '../../shared/business-file-host'
import {isSuccessfulBusinessResponse,submitBusinessOperation} from '../../shared/file-operation'
import {LowcodeWorkflowDefinition} from './resource'
import {workflowInstanceReader} from './instance'

const scenarioId=LowcodeWorkflowDefinition.navigationScenarioId
const fields=['rowid','workflow_key','sysid','version','status','tblName','dbName','tblid','activeType','tableOperate','filter'] as const

/** 历史核查只使用原行上的执行引用，当前核查同时比对事件值。 */
type ReviewReference=Readonly<{
  /** 事件的业务投影名，用于还原起始输入的物理列。 */
  field:string
  /** 历史模式的原事件值仅从执行记录提取。 */
  key:null
  /** 历史核查复读原行上的正式实例或执行引用，由发布动作指定。 */
  execution:WorkflowTrigger
  /** 实例引用不可当作执行号使用。 */
  reference:'instance'|'execution'
}|WorkflowTrigger & {
  /** 当前核查可以由事件定位，也可额外指定执行。 */
  execution:WorkflowTrigger|null
}>

/** 发起和独立重查共同核实当前应用、定义、登记及原行业务输入，不以当前版本推断历史版本。 */
async function origin(call:BusinessFileCall,event:ReviewReference|null) {
  const {business,options,check,rowId,projectId}=call
  const definitionId=options('definitionId')
  const dataSpaceId=business.dataSet?.scenarioId,pk=business.effectivePkFields[0]
  const binding=business.dataTable?.modelBinding
  if (!dataSpaceId || !pk || !binding) throw Error('业务查询缺少来源登记')
  check()
  const catalog=await LowcodeWorkflowDefinition.loadCatalog(scenarioId)
  try {
    check()
    const view=catalog.getView(LowcodeWorkflowDefinition.catalogMetaName,'edit')
    const db=catalog.getView('_base_dbInfo')
    if (!view||!db) throw Error('未装配工作流定义或数据库目录')
    view.queryContext={definitionId}
    view.queryConfig={...view.queryConfig,fields:[...fields],cacheType:'none'}
    const result=await view.requestRefresh({defer:false})
    check()
    const row=view.rows[0]
    if (result.refreshStatus!=='read'||!view.isCompleteResult(1)||!row||view.getPkKey(row)!==definitionId||
        !hasRegisteredFields(row,fields)||typeof row.tblName!=='string'||!row.tblName.trim()) throw Error('原工作流定义未读全')
    const current=view.captureReadRow(row,fields)
    current()
    const model=await lowcodeApi.dataSpace.design.readTableModel({dataSpaceId,designScenarioId:DATA_SPACE_DESIGN_FORM_KEY,
      assertCurrent:check,sourceName:row.tblName})
    check()
    const primary=model.fields.filter(field=>field.primaryKey)
    const field=primary[0]
    if (model.id!==binding.modelId||model.name!==binding.modelName||model.sourceName!==row.tblName||
        model.primaryKey!==pk||primary.length!==1||!field?.id||field.modelId!==model.id||field.computed||
        !field.output||field.canonicalName!==pk||!model.sourceId) throw Error('工作流启动行与正式表或主键登记不符')
    const referenceColumn=(name:string)=>{
      const candidates=model.fields.filter(item=>item.canonicalName===name)
      const column=candidates[0]
      const projections=business.fieldProjection.filter(item=>item.viewField===name)
      const projected=projections[0]
      if (candidates.length!==1||!column?.id||!column.name.trim()||column.modelId!==model.id||column.computed||
          projections.length!==1||projected?.source!=='resource'||!projected.output||projected.type!=='string'||
          projected.resourceFieldId!==column.id||projected.resourceField!==name||projected.expression||projected.valueFunction||
          column.primaryKey||column.id===field.id||!column.output||column.name===field.name||column.name==='_pk'||
          model.fields.some(item=>item!==column&&item.name===column.name)) throw Error('流程引用字段缺少唯一物理登记')
      return column
    }
    const column=event?referenceColumn(event.field):null
    const execution=event?.execution
    const pointer=execution?referenceColumn(execution.field):null
    if (pointer && pointer.id===column?.id) throw Error('执行与事件不能共用登记')
    db.filterExpression={field:'Id',operator:'eq',value:model.sourceId}
    db.queryConfig={...db.queryConfig,fields:['Id','Name'],cacheType:'none'}
    const loaded=await db.requestRefresh({defer:false})
    check()
    const source=db.rows[0]
    if (loaded.refreshStatus!=='read'||!db.isCompleteResult(1)||!source||db.getPkKey(source)!==model.sourceId||
        source['Id']!==model.sourceId||typeof source['Name']!=='string') throw Error('工作流触发库登记不符')
    db.captureReadRow(source,['Id','Name'])()
    if (row.sysid!==projectId||!model.sourceTableId||row.tblid!==model.sourceTableId||
      !source['Name'].trim()||row.dbName!==source['Name']) throw Error('工作流所属应用或触发表与原业务对象不符')
    const required=event?[pk,event.field]:[pk]
    if (execution) required.push(execution.field)
    await withQueryView(business,'workflowOriginal',async probe=>{
      probe.queryContext={...business.queryContext}
      probe.queryConfig={...probe.queryConfig,fields:required,cacheType:'none',allPages:false,pagination:'paged'}
      probe.pageSize=2
      probe.filterExpression={field:pk,operator:'eq',value:rowId}
      const read=await probe.requestRefresh({defer:false})
      check()
      const original=probe.rows[0]
      if (read.refreshStatus!=='read'||!probe.isCompleteResult(1)||!original||probe.getPkKey(original)!==rowId||
        original[pk]!==rowId) throw Error('原业务行已失效或不可读')
      probe.captureReadRow(original,required)()
      if (event && event.key!==null && original[event.field]!==event.key) throw Error('原业务行的事件已变化')
      if (execution && original[execution.field]!==execution.key) throw Error(event.key===null&&event.reference==='instance'?'原业务行的实例引用已变化':'原业务行的执行引用已变化')
    })
    check()
    current()
    const businessRow=Object.freeze({primary:field.name,rowId})
    const sourceRow={projectId,definitionId,database:source['Name'],tableId:model.sourceTableId,tableName:model.sourceName,...businessRow}
    return {source:sourceRow,definition:{...row},businessRow,eventField:column?.name,
      identity:JSON.stringify([fields.map(key=>row[key]),model.sourceId,model.id,field.id,field.name,column?.id,column?.name,pointer?.id,pointer?.name])}
  } finally {catalog.destroy()}
}

/** 同步执行只提交主键，选定事件则将本次事件身份固定到回包核对中。 */
async function prepare(call:BusinessFileCall,original:WorkflowTrigger|null) {
  const version=call.options('version')
  const {source,definition,identity,businessRow,eventField}=await origin(call,original?{...original,execution:null}:null)
  if (original&&!eventField) throw Error('未取得原事件物理字段')
  const event=original&&eventField?{eventField,eventKey:original.key}:null
  const target={...businessRow,event}
  const command=prepareWorkflowRun({...source,version,event},definition)
  return {command,identity,target}
}

type EventRead=Pick<Awaited<ReturnType<ReturnType<typeof workflowInstanceReader>['fromEvent']>>,
  'start'|'status'|'unsettled'|'eventMatch'|'transfer'>

/** 仅交付原事件下的逐步身份和可读输出特征，不交付业务行或失败正文。 */
function delivery(observed:EventRead) {
  const {executionId,instanceId,nodeId}=observed.start
  const {transfer,status,unsettled,eventMatch}=observed
  if (!eventMatch||!transfer) throw Error('缺少原事件核对结果')
  const {steps,observed:shared,unavailable,eventState}=transfer
  return Object.freeze({executionId,instanceId,nodeId,eventMatch,eventState,status,unsettled,steps,
    transfer:Object.freeze({observed:shared,unavailable}),
    message:`原事件对应实例 ${instanceId}，起始执行 ${executionId}，状态 ${status}。可见步骤 ${steps.length} 条。${unsettled?'步骤状态尚未对齐。':''}共享输入或输出同键不证明人工签收，请勿重发。`})
}

/** 网络提交和业务回执分别记录。已派发后不因解析失败或失联发起第二次运行。 */
type WorkflowDispatch={
  /** 传输层是否已认领本次运行。 */
  sent:boolean
  /** 已经取得服务回应，遇到明确错误或异行回包不得借同事件记录推翻。 */
  received:boolean
  /** 只保留已按物理字段复核的摘要。 */
  output:ReturnType<typeof readWorkflowOutput>|null
}

/** 按原页面、业务行和定义隔离，未登记前派发锁仍归宿主。 */
type WorkflowIntent=Readonly<{
  /** 本次从发布按钮和原查询取得的事件。 */
  event:WorkflowTrigger|null
  /** 各次调用只共享已核过的身份，不共享行凭据。 */
  sequence:ReturnType<typeof createWorkflowRunSequence>
  /** 原行同步返回且完成登记后，改用逐事件防重。 */
  recorded():void
}>

/** 仅确认一次发起意图。无回包也只能读同事件，得到同键实例不改变原请求的回执状态。 */
export async function executeBusinessWorkflow(call:BusinessFileCall,intent:WorkflowIntent) {
  const {event:original,sequence}=intent
  sequence.assertNext(original)
  await call.verify()
  const first=await prepare(call,original)
  const {definitionId,version}=first.command
  const reader=workflowInstanceReader({definitionId,scenarioId,assertCurrent:call.check})
  const {event,primary,rowId}=first.target
  const business={primary,rowId}
  const tracking=event?reader.trackEvent({...event,business}):null
  const binding=JSON.stringify([first.identity,call.options('dataViewKey'),call.options('tagId')])
  const {accept,reviewed}=await sequence.prepare({event:original,identity:binding,async review(eventKey){
    if (!event) throw Error('缺少原事件列')
    const previous=await reader.trackEvent({eventField:event.eventField,eventKey,business}).find()
    await call.verify()
    return delivery(previous)
  }})
  call.check()
  const notice=reviewed?'前次事件已核实成功，本次仅运行新事件。':
    tracking?'将核对所选事件及其运行记录。':'未绑定事件，不能自动核对实例。'
  if (!await call.ui.showConfirm(`正式运行工作流 ${definitionId}，版本 ${version}，业务行 ${call.rowId}。${notice}将按主键重新取数并执行，可能变更业务数据。确认执行一次？`,'正式运行')) {
    throw Error('已取消正式运行')
  }
  await call.verify()
  const startNode=await tracking?.beforeRun()
  const {command,identity,target}=await prepare(call,original)
  if (first.identity!==identity) throw Error('确认期间定义或来源已变化')
  await call.verify()
  const attempt:WorkflowDispatch={sent:false,received:false,output:null}
  const order={claim(){call.claim();attempt.sent=true}}
  try {
    await submitBusinessOperation({order,scenarioId,resourceId:'workflow:run',target:definitionId,check:call.check,
      async send(headers,onTransportAttempt) {
        const body=await lowcodeHttp.request<unknown>({method:'POST',url:`/api/Workflow/Run/${encodeURIComponent(definitionId)}`,
          data:command.data,headers,retry:0,cache:false,meta:{rawEnvelope:true},onTransportAttempt})
        attempt.received=true
        if (!isSuccessfulBusinessResponse(body)) throw Error('工作流未取得成功回执')
        attempt.output=readWorkflowOutput(body['Result'],target)
        return attempt.output.receipt
      },
    })
  } catch (error) {
    if (!attempt.sent) throw error
    attempt.output=null
  }
  call.check()
  const output=attempt.output
  const receipt=output??{receipt:'unknown',outputCount:null,instanceId:null,replayAllowed:false} as const
  const result={...receipt,definitionId,requestedVersion:version}
  const message=output?'正式运行同步返回原行。':'已派发，原请求结果待核。'
  let detail:ReturnType<typeof delivery>|null|undefined
  if (tracking&&(output||!attempt.received)) {
    try {
      await call.verify()
      const observed=await tracking.findIfVisible()
      if (identity!==(await origin(call,original?{...original,execution:null}:null)).identity) throw Error('核对期间定义或业务来源已变化')
      await call.verify()
      call.check()
      detail=observed?delivery(observed):null
    } catch {
      call.check()
    }
  }
  // 缺失和冲突分开。仅同步成功且起点迟到或已有可信步骤时，转入包内逐事件防重。
  if (output&&startNode&&detail!==undefined&&accept({receipt:output,nodeId:startNode,observed:detail})) {
    intent.recorded()
  }
  if (detail) return Object.freeze({...result,...detail,
    message:`${message}实际采用版本待核。${detail.message}`} as const)
  return Object.freeze({...result,eventState:tracking?'pending':'unbound',executionId:null,steps:Object.freeze([]),
    message:`${message}未确认实例与实际采用版本，请按原事件复核，禁止重发。`} as const)
}

/** 发布动作明确选择事件、实例或执行引用，缺失不能切换查询。 */
type WorkflowLookup=Readonly<{
  /** 按原行正式实例引用查历史，或同时核当前事件。 */
  lookup:'instance'|'event-instance'
  /** 已发布声明指定的原行字段值。 */
  instanceId:string
  /** 拒绝混入执行或后继定位。 */
  executionId?:never
  /** 后继只能由另一种定位方式指定。 */
  stepId?:never
}|{
  /** 事件反查不混入实例引用。 */
  instanceId?:never
  /** 仅从起始输入反查本次触发。 */
  lookup:'event'
  /** 反查不接受外部指定的执行号。 */
  executionId?:never
  /** 事件反查不接受后继键。 */
  stepId?:never
}|{
  /** 实例只从后继记录取得。 */
  instanceId?:never
  /** 按正式后继查历史，或同时核当前事件。 */
  lookup:'step'|'event-step'
  /** 原行提供的后继执行号，不能拿来当起始执行号。 */
  stepId:string
  /** 起点由该次执行所属实例定位。 */
  executionId?:never
}|{
  /** 实例只从起始执行记录取得。 */
  instanceId?:never
  /** 当前和历史按起点核对，不接收后继键。 */
  stepId?:never
  /** 当前核对同时核事件和执行。历史核对只从指定执行提取当时的事件。 */
  lookup:'execution'|'history'
  /** 发布动作从原行读取的正式执行键。 */
  executionId:string
}>

/** 新实例独立核对。只交付当次可见的执行身份与状态，不传业务输入、输出或服务错误正文。 */
export async function verifyBusinessWorkflow(call:BusinessFileCall,selection:WorkflowLookup) {
  const {options,read,check}=call
  const definitionId=options('definitionId')
  const field=options('eventField')
  const keys=[field,...call.business.effectivePkFields]
  const historical=selection.lookup==='history'||selection.lookup==='instance'||selection.lookup==='step'
  const pointer=selection.instanceId!==undefined?{field:options('instanceField'),key:selection.instanceId}
    :selection.lookup==='event'?null:{field:options('executionField'),key:selection.stepId??selection.executionId}
  function captureReference():ReviewReference {
    if(!historical)return {field,key:read('eventField'),execution:pointer}
    if(!pointer)throw Error('历史核对缺少原引用')
    return {field,key:null,reference:selection.lookup==='instance'?'instance':'execution',execution:pointer}
  }
  const original=captureReference()
  const {key,execution}=original
  if (execution) keys.push(execution.field)
  if (new Set(keys).size!==keys.length) throw Error('事件、执行和业务主键必须独立')
  if ((key!==null && (key.trim()!==key||key===call.rowId||key===execution?.key)) ||
    (execution && (execution.key.trim()!==execution.key||execution.key===call.rowId))) throw Error('原事件缺少独立身份')
  const row=call.business.currentRow
  if (!row) throw Error('原业务行已变化')
  const proof=call.business.captureReadRow(row,keys)
  const current=()=>{check();proof()}
  await call.verify()
  current()
  const first=await origin(call,original)
  if (!first.eventField) throw Error('未取得事件物理字段')
  const reference={eventField:first.eventField,business:first.businessRow}
  const reader=workflowInstanceReader({definitionId,scenarioId,assertCurrent:current})
  const review=async()=>{
    const recorded=key===null?{eventState:'historical'} as const:{eventState:'matched',eventKey:key} as const
    if (selection.instanceId!==undefined) return reader.fromInstance({...reference,...recorded,instanceId:selection.instanceId})
    if (selection.stepId!==undefined) return reader.fromStep({...reference,...recorded,stepId:selection.stepId})
    if (selection.lookup==='history') return reader.fromHistory({...reference,executionId:selection.executionId})
    if (key===null) throw Error('当前核对缺少原事件键')
    const event={...reference,eventKey:key}
    return selection.lookup==='execution'
      ? reader.fromEvent({...event,executionId:selection.executionId})
      : reader.trackEvent(event).find()
  }
  const observed=await review()
  if (first.identity!==(await origin(call,original)).identity) throw Error('核对期间定义或业务来源已变化')
  await call.verify()
  current()
  const detail=delivery(observed)
  const result={...detail,receipt:'reviewed',definitionId,replayAllowed:false,assertCurrent:current} as const
  if (selection.stepId!==undefined) return Object.freeze({...result,stepId:selection.stepId,
    message:`按后继执行 ${selection.stepId} 核到${historical?'当时的事件':'当前业务事件'}，仅列该次步骤。${detail.message}`} as const)
  if (selection.lookup==='event-instance') return Object.freeze({...result,
    message:`按原行保存的实例核到当前业务事件。${detail.message}`} as const)
  if (selection.lookup==='instance') return Object.freeze({...result,
    message:`按原行保存的实例核到当时的事件，不代表当前事件。${detail.message}`} as const)
  if (detail.eventState==='historical') return Object.freeze({...result,
    message:`按指定执行核到当时的事件，不代表当前事件。${detail.message}`} as const)
  return Object.freeze(result)
}
