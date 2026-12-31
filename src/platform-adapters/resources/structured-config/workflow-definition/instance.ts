/**
 * @module app:resources/structured-config/workflow-definition/instance
 * 职责：按当前选中定义和指定实例查询执行情况，核对关联的节点记录。
 * 边界：实例和明细无跨表快照，前后状态变化拒绝旧明细。起始记录只核所选节点输入，不交付正文或重试流程。
 * AI用途：核已运行的步骤及终态，不能从定义版本推断历史运行版本。
 */
import {sha256} from '@spark-appworks/spark-utils'
import {readWorkflowHistoryPage,selectWorkflowHandoff,readWorkflowEvent,readRecordedWorkflowEvent,selectWorkflowEventExecution,readWorkflowInstance,readWorkflowStart,selectWorkflowRun} from '@spark-appworks/spark-process'
import {DataViewSelectionValue,type DataView,type DataRow} from '@spark-appworks/spark-data'
import {captureRegisteredSource,hasRegisteredFields,readRegisteredRecords,loadRegisteredCatalog} from '../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../data-space/runtime'
import {workflowHistoryScenario,workflowInstanceSource,workflowStepSource,workflowStartSource,stepIdentityFields} from '../../shared/record-sources'
import {lowcodeApi,lowcodeHttp} from '../../../lowcode-http'

/** 运行目录和按键复查共用相同的实例头。 */
export const workflowRunFields = workflowInstanceSource.fields

/** 输入原实例键期间也固定当前查询，换选、切域、改动定义或重复装配均须重新开始。 */
export function captureWorkflowInstanceQuery(view: DataView, current: () => void) {
  const definitionId = DataViewSelectionValue.singleString(view)
  const row = view.rows.find(item=>view.getPkKey(item)===definitionId)
  const scenarioId = view.dataSet?.scenarioId
  if (!row || !definitionId || !scenarioId || view.dataTable?.modelBinding?.modelName !== 'Base_WorkflowDefinition') throw Error('请先选择正式流程定义')
  const check = view.captureReadRow(row,['rowid'])
  const execution = readLowcodeExecutionProject()
  const assertCurrent = () => {
    current()
    check()
    execution.assertCurrent()
    if (view.destroyed || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
      || DataViewSelectionValue.singleString(view) !== definitionId || row['rowid'] !== definitionId) throw Error('原定义或选中项已变化')
  }
  return workflowInstanceReader({definitionId,scenarioId,assertCurrent})
}

/** 定义目录和已发布业务页分别持有原查询，读取执行记录时复用同一组正式关联。 */
type InstanceSource=Readonly<{
  /** 从原定义或发布动作取得的正式键。 */
  definitionId:string
  /** 装配执行记录的正式场景。 */
  scenarioId:string
  /** 每次读取复核原会话、视图和业务输入。 */
  assertCurrent():void
}>

/** 调用者必须在每次读取时保持原定义或已发布业务动作有效。 */
export function workflowInstanceReader({definitionId,scenarioId,assertCurrent}:InstanceSource) {
  assertCurrent()
  const {design,runtime} = lowcodeApi.dataSpace
  const lookup = {design,runtime,scenarioId,http:lowcodeHttp,assertCurrent}
  const checkRegistration = captureRegisteredSource()
  const source = {...workflowInstanceSource,checkRegistration}
  type Trace=ReturnType<typeof readWorkflowEvent | typeof readRecordedWorkflowEvent>['inspectSteps']
  type StepSnapshot=Readonly<Record<typeof stepIdentityFields[number],unknown> & Partial<Record<'input_params'|'output_params',unknown>>>
  type StepCheck=(rows:readonly StepSnapshot[])=>Promise<void>
  async function inspectRun(instanceId:string,trace:Trace|null,checkStep?:StepCheck) {
    assertCurrent()
    const readState = () => readRegisteredRecords(lookup,{
      ...source,
      equals:{rowid:instanceId,workflow_id:definitionId},single:true,
    },rows => rows[0])
    const run = await readState()
    if (!run) throw Error('原流程实例不存在')
    const checkNodes = captureRegisteredSource()
    const readSteps = () => readRegisteredRecords(lookup,{
      sourceName:workflowStepSource.sourceName,checkRegistration:checkNodes,fields:stepIdentityFields,
      optionalFields:[...workflowStepSource.optionalFields,...(trace?['input_params']:[])],
      equals:{workflow_instance_id:instanceId},single:false,
    },async rows=>{
      const result = readWorkflowInstance(run,rows,{instanceId,definitionId})
      // 运行中可独立写入节点。只带出摘要，不按返回顺序配对，也不持有业务输出。
      const digest = sha256(JSON.stringify(rows.map(step=>JSON.stringify(step)).sort()))
      const transfer=trace?.(rows)
      await checkStep?.(rows)
      return {value:await digest,result:{...result,transfer}}
    })
    const first = await readSteps()
    assertCurrent()
    const last = await readSteps()
    if (first.value !== last.value) throw Error('步骤执行记录已变化，请重查原实例')
    if ((await readState())?.status !== run.status) throw Error('运行状态已变化，请重查原实例')
    assertCurrent()
    return last.result
  }
  const read=(instanceId:string)=>inspectRun(instanceId,null)
  type EventSource=Omit<Parameters<typeof readWorkflowEvent>[0],'definitionId'>
  type HistorySource=Omit<Parameters<typeof readRecordedWorkflowEvent>[0],'definitionId'|'instanceId'>
  type HistoryLookup=Readonly<{history:HistorySource;instanceId:string|null}>
  function startGuard(label='原起始执行',checkStep?:StepCheck) {
    let original:string|undefined
    return {
      node:captureRegisteredSource(),entry:captureRegisteredSource(),checkStep,
      async record(step:StepSnapshot) {
        const output=step.output_params
        const digest=await sha256(JSON.stringify([step.rowid,step.node_id,step.workflow_instance_id,step.status,step.input_params,output]))
        original??=digest
        if (original!==digest) throw Error(`${label}已变化，请重新核对`)
      },
    }
  }
  async function inspectStart(executionId:string,event:EventSource|HistoryLookup|null,guard=startGuard()) {
    assertCurrent()
    const sourceName=workflowStepSource.sourceName
    const head=await readRegisteredRecords(lookup,{sourceName,fields:stepIdentityFields,equals:{rowid:executionId},single:true},rows=>rows[0])
    if (!head || typeof head.node_id!=='string' || typeof head.workflow_instance_id!=='string') throw Error('未取得起始执行与实例键')
    const nodeId=head.node_id, instanceId=head.workflow_instance_id
    const definition={...workflowStartSource,
      equals:{rowid:nodeId,workflow_id:definitionId},single:true,checkRegistration:guard.node}
    const entry={...workflowStepSource,
      optionalFields:event?['output_params']:[],
      equals:{rowid:executionId,workflow_instance_id:instanceId,node_id:nodeId},single:true,checkRegistration:guard.entry}
    const confirm=async()=>{
      const node=await readRegisteredRecords(lookup,definition,rows=>rows[0])
      if (!node || (node.position_type!==0 && node.position_type!=='0')) throw Error('该记录不是所选定义的起点')
      return readRegisteredRecords(lookup,entry,async rows=>{
        const step=rows[0]
        if (!step || step.status!==head.status) throw Error('执行记录已变化')
        await guard.record(step)
        if (event) {
          const {inspectSteps,...start}='history' in event
            ? readRecordedWorkflowEvent({...event.history,definitionId,instanceId:event.instanceId??instanceId},node,step)
            : readWorkflowEvent({...event,definitionId},node,step)
          return {start:Object.freeze(start),inspectSteps,eventMatch:start.eventMatch}
        }
        return {start:readWorkflowStart({executionId,definitionId},node,step),inspectSteps:null,eventMatch:null}
      })
    }
    const {start,inspectSteps,eventMatch}=await confirm()
    const result=await inspectRun(instanceId,inspectSteps,guard.checkStep)
    const same=result.steps.find(step=>step.id===executionId)
    await confirm()
    if (same?.nodeId!==nodeId || same.status!==start.status) {
      throw Error('原起始执行与实例记录已变化，请重新核对')
    }
    assertCurrent()
    const match=eventMatch ? (eventMatch==='input-and-output'?'原事件在起始输入和输出中均唯一命中。':'原事件在起始输入中唯一命中，尚未核实成功输出。') : ''
    const carried=result.transfer
    const trace=carried ? `其他节点共享输入命中原事件的执行记录：${carried.observed.join('、')||'未核到'}。另有 ${carried.unavailable.length} 条无法核实。共享输入不证明人工签收。` : ''
    return Object.freeze({...result,start,eventMatch,summary:`${match}起始执行 ${executionId}，节点 ${nodeId}，输入 ${start.inputCount} 行。${trace}${result.summary}`})
  }
  type BusinessEvent=Omit<EventSource,'executionId'|'business'|'instanceId'> & Readonly<{business:NonNullable<EventSource['business']>}>
  async function readStartNode(guard:ReturnType<typeof startGuard>) {
    const nodeId=await readRegisteredRecords(lookup,{
      ...workflowStartSource,
      equals:{workflow_id:definitionId},single:true,checkRegistration:guard.node,
      candidate:{field:'position_type',operator:'eq',value:0},
    },rows=>{
      const node=rows[0]
      if (!node||typeof node.rowid!=='string'||(node.position_type!==0&&node.position_type!=='0')) throw Error('未定位唯一流程起点')
      return node.rowid
    })
    assertCurrent()
    return nodeId
  }
  /** 历史键从起始输入提取，当前键只能来自业务行，不得在不命中时回退到历史。 */
  type RecordLookup=Pick<HistorySource,'eventField'|'business'> & Readonly<{
    /** 按原行当前事件查证指定实例。 */
    eventState:'matched'
    /** 本次查询已核实的独立事件值。 */
    eventKey:string
  }|{
    /** 仅按原引用读取历史事件。 */
    eventState:'historical'
    /** 禁止以当前值代填。 */
    eventKey?:never
  }>
  type InstanceLookup=RecordLookup & Readonly<{instanceId:string}>
  /** 按原行指定的实例或后继所属实例查证。只认该定义的唯一可见起始执行。 */
  async function inspectInstance(reference:InstanceLookup,checkStep:StepCheck|undefined) {
    const {instanceId,business,eventField}=reference
    const guard=startGuard('原起始执行',checkStep)
    const locate=async()=>{
      const nodeId=await readStartNode(guard)
      return readRegisteredRecords(lookup,{
        ...workflowStepSource,optionalFields:['output_params'],checkRegistration:guard.entry,
        equals:{workflow_instance_id:instanceId,node_id:nodeId},single:true,
      },async rows=>{
        const start=rows[0]
        if (!start || typeof start.rowid!=='string') throw Error('未定位原实例唯一的起始执行')
        await guard.record(start)
        return start.rowid
      })
    }
    const executionId=await locate()
    const selection=reference.eventState==='matched'
      ? {business,eventField,executionId,instanceId,eventKey:reference.eventKey}
      : {history:{business,eventField,executionId},instanceId}
    const result=await inspectStart(executionId,selection,guard)
    await locate()
    assertCurrent()
    return result
  }
  /** 仅按原行持有的后继执行号查其所属实例，再由同一实例的唯一起点取历史事件。 */
  type StepLookup=RecordLookup & Readonly<{stepId:string}>
  async function fromStep({stepId,...business}:StepLookup) {
    const downstream=startGuard('后继执行')
    const original=()=>readRegisteredRecords(lookup,{
      ...workflowStepSource,optionalFields:['output_params'],checkRegistration:downstream.entry,
      equals:{rowid:stepId},single:true,
    },async rows=>{
      const row=rows[0]
      if (!row || typeof row.workflow_instance_id!=='string') throw Error('后继执行缺少所属实例')
      await downstream.record(row)
      return {row,instanceId:row.workflow_instance_id}
    })
    const {row,instanceId}=await original()
    // 点查和两次实例快照必须是同一次执行的同一份输入、输出。仅比行键和状态会漏掉中途替换。
    const result=await inspectInstance({...business,instanceId},async rows=>{
      const selected=rows.find(item=>item.rowid===stepId)
      if(!selected)throw Error('原实例未读到指定后继执行')
      await downstream.record(selected)
    })
    if (result.start.nodeId===row.node_id) throw Error('须提供后继执行，不能指定起点')
    const trace=result.transfer
    if (trace?.eventState!==business.eventState) throw Error('后继执行未取得原事件')
    function onlyStep<Mode extends 'matched'|'historical'>(record:Parameters<typeof selectWorkflowHandoff<Mode>>[2],eventState:Mode) {
      const step=selectWorkflowHandoff({definitionId,stepId,eventState},row,record)
      return Object.freeze({eventState,steps:Object.freeze([step]),observed:Object.freeze([stepId]),unavailable:Object.freeze([])})
    }
    const transfer=trace.eventState==='matched'?onlyStep(trace,'matched'):onlyStep(trace,'historical')
    await original()
    assertCurrent()
    const {start,status,unsettled,eventMatch}=result
    return Object.freeze({start,status,unsettled,eventMatch,transfer})
  }
  // 派发前查重和派发后定位使用同一原生投影、起点和候选条件。零条可见记录不能证明全局唯一。
  function trackEvent(event:BusinessEvent) {
    const guard=startGuard()
    let originalNode:string|undefined
    const candidate={field:'input_params',operator:'contains',value:JSON.stringify(event.eventKey)} as const
    const entry=async()=>{
      const nodeId=await readStartNode(guard)
      originalNode??=nodeId
      if (nodeId!==originalNode) throw Error('原事件的流程起点已变化')
      return {
        ...workflowStepSource,
        optionalFields:['output_params'],equals:{node_id:nodeId},checkRegistration:guard.entry,
      } as const
    }
    // 先按正式节点和 JSON 文本下推查询，再从完整、有界的结果中核实起点实际事件。
    async function locate(phase:'before'|'review') {
      const startSource=await entry()
      return readRegisteredRecords(lookup,{...startSource,single:false,candidate},async rows=>{
        const executionId=selectWorkflowEventExecution({...event,nodeId:startSource.equals.node_id},rows)
        if (phase==='before') {
          if (executionId) throw Error('已有同事件执行，请核对原执行，禁止重发')
          return null
        }
        if (!executionId) return null
        const step=rows.find(row=>row.rowid===executionId)
        if (!step) throw Error('未命中原事件，请按原执行号核对')
        await guard.record(step)
        return executionId
      })
    }
    // 只有完整候选确实零命中才允许等待迟写。权限失败、多个起点和两查漂移均不能视作迟写。
    async function findIfVisible() {
      const first=await locate('review')
      if (!first) return null
      assertCurrent()
      if (first===event.eventKey) throw Error('原事件缺少独立身份')
      const result=await inspectStart(first,{...event,executionId:first,instanceId:null},guard)
      if (await locate('review')!==first) throw Error('原事件起始执行已变化')
      assertCurrent()
      return result
    }
    return {
      async beforeRun(){
        await locate('before')
        if (!originalNode) throw Error('未定位原事件起点')
        return originalNode
      },
      findIfVisible,
      async find(){
        const result=await findIfVisible()
        if (!result) throw Error('未命中原事件，请按原执行号核对')
        return result
      },
    }
  }
  return {
    scenarioId, assertCurrent, read,trackEvent,fromStep,
    fromInstance:(reference:InstanceLookup)=>inspectInstance(reference,undefined),
    fromStart:(executionId:string)=>inspectStart(executionId,null),
    fromEvent:(event:Omit<EventSource,'instanceId'>)=>inspectStart(event.executionId,{...event,instanceId:null}),
    fromHistory:(history:HistorySource)=>inspectStart(history.executionId,{history,instanceId:null}),
    load: () => loadRegisteredCatalog(lookup,{...source,equals:{workflow_id:definitionId}}),
    async inspect(selected: Readonly<DataRow>, verify: () => Promise<void>) {
      assertCurrent()
      if (!hasRegisteredFields(selected,workflowRunFields)) throw Error('未取得所选实例头')
      const target = selectWorkflowRun(selected,definitionId)
      const result = await read(target.instanceId)
      await verify()
      assertCurrent()
      if (result.status !== target.status) throw Error('所选实例状态已变化，请刷新目录')
      return result
    },
  }
}

/** 保存前后在同一登记上一次查两种在途状态，首个可见实例即可否决。空集不证明历史可删。 */
export function captureWorkflowInFlight(editor:DataView, definitionId:string, operation:'lifecycle'|'remove-node'='lifecycle') {
  // 节点来自设计器。运行记录只在工作流目录登记，须另查当前人的权限。
  const scenarioId = operation==='remove-node' ? workflowHistoryScenario : editor.dataSet?.scenarioId
  if (!scenarioId) throw Error('缺少工作流定义的原空间')
  const execution = readLowcodeExecutionProject()

  const {design,runtime} = lowcodeApi.dataSpace
  const checkRegistration = captureRegisteredSource()
  const fields = workflowRunFields
  let previous:ReturnType<typeof readWorkflowHistoryPage>|undefined
  return async (current:()=>void, phase:'before-save'|'after-save') => {
    const assertCurrent = () => {current();execution.assertCurrent()}
    assertCurrent()
    const ds = await loadRegisteredCatalog({design,runtime,http:lowcodeHttp,scenarioId,assertCurrent},{
      ...workflowInstanceSource,checkRegistration,equals:{workflow_id:definitionId},
    })
    try {
      const view = ds.getView('original')
      if (!view) throw Error('在途记录视图不可用')
      // 实例可能在两次在途筛选之间已结束。独立读取本人可见总数和按原键排序的首页，不拉取历史全表。
      const history=await view.requestRefresh({defer:false})
      assertCurrent()
      if (history.refreshStatus!=='read') throw Error('运行记录首页未能读取')
      view.captureReadResult()()
      const rows=view.rows.map(row=>{
        view.captureReadRow(row,fields)()
        if (!hasRegisteredFields(row,fields) || view.getPkKey(row)!==row.rowid) throw Error('运行记录缺少正式键或状态')
        return row
      })
      const page=readWorkflowHistoryPage({definitionId,rows,page:view.page,pageSize:view.pageSize,
        total:view.total,countReported:view.countReported===true})
      const statuses = ['READY','RUNNING']
      const removalBlocked = '该定义存在待执行或运行中的实例，不能删除节点'
      if (operation==='remove-node' && rows.some(run=>statuses.some(status=>run.status===status))) throw Error(removalBlocked)
      view.filterExpression = {field:'status',operator:'in',value:statuses}
      const result = await view.requestRefresh({defer:false})
      assertCurrent()
      if (result.refreshStatus !== 'read') throw Error('在途记录未读全')
      view.captureReadResult()()
      const prior=previous
      const row = view.rows[0]
      if (row) {
        view.captureReadRow(row,fields)()
        if (row['workflow_id'] !== definitionId || !statuses.some(status=>row['status']===status) || row['rowid'] !== view.getPkKey(row)) throw Error('在途记录与原定义不符')
        previous=page
        if (operation==='remove-node') throw Error(removalBlocked)
        throw Error(phase==='after-save' ? '保存后查到待执行或运行中的实例，须核对原定义影响，请勿重发'
          : '该定义存在待执行或运行中的实例，不能变更状态或版本')
      }
      if (!view.isCompleteResult()) throw Error('在途记录未读全')
      // 确认后仍有差异就停在只读复查。再次点击以本次已见的范围复核，不再保存定义。
      previous=page
      if (phase==='after-save' && (prior?.total!==page.total || prior.ids.length!==page.ids.length ||
        prior.ids.some((id,index)=>id!==page.ids[index]))) {
        throw Error('保存前后可见运行记录已变化，请核对原定义的运行目录，勿重发')
      }
    } finally {ds.destroy()}
    assertCurrent()
  }
}
