/**
 * @module app:resources/structured-config/workflow-definition/business-run
 * 职责：为已发布且本人获准的业务按钮装配一次同步运行或一次独立事件核对。
 * 边界：只送原行的物理主键。运行结果列表没有实例键，不以最新一次或业务对象键配对。
 * AI用途：禁止将试跑、保存或查询结果作为执行请求。按事件核对永远只读。
 */
import {withQueryView} from '@spark-appworks/spark-data'
import {prepareWorkflowRun,readWorkflowOutput} from '@spark-appworks/spark-process'
import {DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import {hasRegisteredFields} from '../../../data-space/registered-table'
import {lowcodeApi,lowcodeHttp} from '../../../lowcode-http'
import type {BusinessFileCall} from '../../shared/business-file-host'
import {isSuccessfulBusinessResponse,submitBusinessOperation} from '../../shared/file-operation'
import {LowcodeWorkflowDefinition} from './resource'
import {workflowInstanceReader} from './instance'

const scenarioId=LowcodeWorkflowDefinition.navigationScenarioId
const fields=['rowid','workflow_key','sysid','version','status','tblName','dbName','tblid','activeType','tableOperate','filter'] as const

/** 原查询字段使用模型名，执行记录按登记的物理名查找。 */
type OriginalEvent=Readonly<{
  /** 已发布按钮指定的模型字段。 */
  field:string
  /** 点击时从原业务查询取得的事件键。 */
  key:string
}>

/** 发起和独立重查共同核实当前应用、定义、登记及原行业务输入，不以当前版本推断历史版本。 */
async function origin(call:BusinessFileCall,event:OriginalEvent|null) {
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
    const candidates=event?model.fields.filter(item=>item.canonicalName===event.field):[]
    const column=candidates[0]
    if (event && (candidates.length!==1||!column?.id||!column.name.trim()||column.modelId!==model.id||column.computed||
        column.primaryKey||!column.output||column.name===field.name||column.name==='_pk'||
        model.fields.some(item=>item!==column&&item.name===column.name))) throw Error('原事件字段缺少唯一物理登记')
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
      if (event && original[event.field]!==event.key) throw Error('原业务行的事件已变化')
    })
    check()
    current()
    const businessRow=Object.freeze({primary:field.name,rowId})
    const sourceRow={projectId,definitionId,database:source['Name'],tableId:model.sourceTableId,tableName:model.sourceName,...businessRow}
    return {source:sourceRow,definition:{...row},businessRow,eventField:column?.name,
      identity:JSON.stringify([fields.map(key=>row[key]),model.sourceId,field.id,field.name,column?.id,column?.name])}
  } finally {catalog.destroy()}
}

async function prepare(call:BusinessFileCall) {
  const version=call.options('version')
  const {source,definition,identity,businessRow}=await origin(call,null)
  return {command:prepareWorkflowRun({...source,version},definition),identity,businessRow}
}

/** 仅确认一次发起意图。同步返回没有实例键，异常或失联绝不自动补发。 */
export async function executeBusinessWorkflow(call:BusinessFileCall) {
  await call.verify()
  const first=await prepare(call)
  const {definitionId,version}=first.command
  if (!await call.ui.showConfirm(`正式运行工作流 ${definitionId}，版本 ${version}，业务行 ${call.rowId}。将按主键重新取数并执行，可能变更业务数据。确认执行一次？`,'正式运行')) {
    throw Error('已取消正式运行')
  }
  call.check()
  const {command,identity,businessRow}=await prepare(call)
  if (first.identity!==identity) throw Error('确认期间定义或来源已变化')
  await call.verify()
  const attempt:{sent:boolean;output?:ReturnType<typeof readWorkflowOutput>}={sent:false}
  const order={claim(){call.claim();attempt.sent=true}}
  try {
    await submitBusinessOperation({order,scenarioId,resourceId:'workflow:run',target:definitionId,check:call.check,
      async send(headers,onTransportAttempt) {
        const body=await lowcodeHttp.request<unknown>({method:'POST',url:`/api/Workflow/Run/${encodeURIComponent(definitionId)}`,
          data:command.data,headers,retry:0,cache:false,meta:{rawEnvelope:true},onTransportAttempt})
        if (!isSuccessfulBusinessResponse(body)) throw Error('工作流未取得成功回执')
        attempt.output=readWorkflowOutput(body['Result'],businessRow)
        return attempt.output.receipt
      },
    })
    call.check()
    if (!attempt.output) throw Error('工作流回执缺失')
    return Object.freeze({...attempt.output,definitionId,requestedVersion:version,
      message:`正式运行同步返回 ${attempt.output.outputCount} 行。未取得实例键和实际采用版本，请按原事件核对，禁止重发。`})
  } catch (error) {
    if (!attempt.sent) throw error
    call.check()
    return Object.freeze({receipt:'unknown',outputCount:null,instanceId:null,definitionId,requestedVersion:version,replayAllowed:false,
      message:'工作流已派发，结果待核。仅按原事件核对，禁止重发。'} as const)
  }
}

/** 发布动作明确选择按原事件查找或按执行号直查。执行号缺失不能静默切换查询。 */
type WorkflowLookup=Readonly<{
  /** 仅从起始输入反查本次触发。 */
  lookup:'event'
  /** 反查不接受外部指定的执行号。 */
  executionId?:never
}|{
  /** 按原行明确记载的执行号定位。 */
  lookup:'execution'
  /** 发布动作从原行读取的正式执行键。 */
  executionId:string
}>

/** 新实例独立核对。只交付当次可见的执行身份与状态，不传业务输入、输出或服务错误正文。 */
export async function verifyBusinessWorkflow(call:BusinessFileCall,selection:WorkflowLookup) {
  const {options,read,check}=call
  const definitionId=options('definitionId')
  const field=options('eventField'),key=read('eventField')
  const keys=[field,...call.business.effectivePkFields]
  if (selection.lookup==='execution') keys.push(options('executionField'))
  if (new Set(keys).size!==keys.length) throw Error('事件、执行和业务主键必须独立')
  if (key.trim()!==key||key===call.rowId||key===selection.executionId) throw Error('原事件缺少独立身份')
  await call.verify()
  const first=await origin(call,{field,key})
  if (!first.eventField) throw Error('未取得事件物理字段')
  const event={eventField:first.eventField,eventKey:key,business:first.businessRow}
  const reader=workflowInstanceReader({definitionId,scenarioId,assertCurrent:check})
  const observed=selection.lookup==='execution'
    ? await reader.fromEvent({...event,executionId:selection.executionId})
    : await reader.findEvent(event)
  if (first.identity!==(await origin(call,{field,key})).identity) throw Error('核对期间定义或业务来源已变化')
  await call.verify()
  check()
  const {executionId,instanceId,nodeId}=observed.start
  const {transfer,status,unsettled,eventMatch}=observed
  if (!eventMatch||!transfer) throw Error('缺少原事件核对结果')
  const steps=Object.freeze(observed.steps.map(step=>Object.freeze({id:step.id,nodeId:step.nodeId,status:step.status})))
  return Object.freeze({receipt:'reviewed',definitionId,executionId,instanceId,nodeId,eventMatch,
    status,unsettled,steps,transfer,replayAllowed:false,
    message:`原事件对应实例 ${instanceId}，起始执行 ${executionId}，状态 ${status}。可见步骤 ${steps.length} 条。${unsettled?'步骤状态尚未对齐。':''}共享输入不证明人工签收，请勿重发。`} as const)
}
