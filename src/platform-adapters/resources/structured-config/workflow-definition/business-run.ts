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

/** 当前人按定义原键和业务行原键分别重读，命令只允许从经正式登记的物理表发起。 */
async function prepare(call:BusinessFileCall) {
  const {business,options,check,rowId,projectId}=call
  const definitionId=options('definitionId'),version=options('version')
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
    db.filterExpression={field:'Id',operator:'eq',value:model.sourceId}
    db.queryConfig={...db.queryConfig,fields:['Id','Name'],cacheType:'none'}
    const loaded=await db.requestRefresh({defer:false})
    check()
    const source=db.rows[0]
    if (loaded.refreshStatus!=='read'||!db.isCompleteResult(1)||!source||db.getPkKey(source)!==model.sourceId||
        source['Id']!==model.sourceId||typeof source['Name']!=='string') throw Error('工作流触发库登记不符')
    db.captureReadRow(source,['Id','Name'])()
    await withQueryView(business,'workflowOriginal',async probe=>{
      probe.queryContext={...business.queryContext}
      probe.queryConfig={...probe.queryConfig,fields:[pk],cacheType:'none',allPages:false,pagination:'paged'}
      probe.pageSize=2
      probe.filterExpression={field:pk,operator:'eq',value:rowId}
      const read=await probe.requestRefresh({defer:false})
      check()
      const original=probe.rows[0]
      if (read.refreshStatus!=='read'||!probe.isCompleteResult(1)||!original||probe.getPkKey(original)!==rowId||
        original[pk]!==rowId) throw Error('原业务行已失效或不可读')
      probe.captureReadRow(original,[pk])()
    })
    check()
    current()
    const command=prepareWorkflowRun({projectId,definitionId,version,database:source['Name'],tableId:model.sourceTableId,
      tableName:model.sourceName,primary:field.name,rowId},row)
    return {command,identity:JSON.stringify([fields.map(key=>row[key]),model.sourceId,field.id,field.name])}
  } finally {catalog.destroy()}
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
  const {command,identity}=await prepare(call)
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
        attempt.output=readWorkflowOutput(body['Result'])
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

/** 新实例只从所选业务行读取服务记录的事件键和起始执行号，不接收路由参数或手填记录。 */
export async function verifyBusinessWorkflow(call:BusinessFileCall) {
  const {options,read,check}=call
  const definitionId=options('definitionId')
  const eventField=options('eventField'),executionField=options('executionField')
  const keys=[eventField,executionField,...call.business.effectivePkFields]
  if (new Set(keys).size!==keys.length) throw Error('事件、执行和业务主键必须独立')
  const eventKey=read('eventField'),executionId=read('executionField')
  if (eventKey===call.rowId || eventKey===executionId) throw Error('原事件缺少独立身份')
  await call.verify()
  const reader=workflowInstanceReader({definitionId,scenarioId,assertCurrent:check})
  const observed=await reader.fromEvent({eventField,eventKey,executionId})
  await call.verify()
  check()
  return Object.freeze({receipt:'reviewed',definitionId,executionId,instanceId:observed.start.instanceId,
    status:observed.status,transfer:observed.transfer,replayAllowed:false,message:observed.summary} as const)
}
