/**
 * @module @spark-appworks/spark-process:instance
 * 职责：核对已运行的流程实例、定义与逐个节点执行记录，区分状态和可见范围。
 * 边界：缺少节点记录不能说明分支未命中，不把节点执行当作人工接收或停用许可。
 * AI用途：按原实例解释可见记录，不能用最近一次代替指定实例。
 */
import {parseJsonValue} from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'
import {assertWorkflowRow,type WorkflowBusinessRow} from './run'

/** 原实例头只依赖定义、实例和执行状态。 */
type InstanceRow = Readonly<{
  /** 实例正式键，与用户给出的原执行目标核对。 */
  rowid: unknown
  /** 所属定义，与原目录选中对象核对。 */
  workflow_id: unknown
  /** 本次服务返回的实例状态，不能从节点完成数推算。 */
  status: unknown
}>
/** 节点必须携带所属实例、执行键及状态。重试和输出随原查询可读范围提供。 */
type ExecutionRow = Readonly<{
  /** 节点本次执行键，重复执行须有独立记录。 */
  rowid: unknown
  /** 节点实际所属实例，禁止跨实例拼接。 */
  workflow_instance_id: unknown
  /** 原流程节点标识，同一节点可多次执行。 */
  node_id: unknown
  /** 该次执行的状态，可能晚于实例终态更新。 */
  status: unknown
  /** 本人可见的原重试次数，未提供不作零次。 */
  retry_count?: unknown
  /** 仅在失败且可见时摘要展示的原因。 */
  error_message?: unknown
  /** 仅核原事件时读取，其他查询不投影输入。 */
  input_params?:unknown
  /** 服务记录数组或其 JSON 表达，仅判断是否可定位。 */
  output_params?: unknown
}>
/** 调用者固定的流程定义与实例，避免把另一次执行的结果归给原请求。 */
type InstanceTarget = Readonly<{
  /** 当前选择的正式定义。 */
  definitionId: string
  /** 原次执行的实例键。 */
  instanceId: string
}>

function key(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw Error('运行记录缺少正式键')
  return value
}

const states = {READY:'待执行',RUNNING:'执行中',SUCCESS:'成功',FAILED:'失败'} as const

/** 运行和节点共用四种正式状态。未知状态不降级为空闲或成功。 */
function status(value: unknown): keyof typeof states {
  if (value==='READY'||value==='RUNNING'||value==='SUCCESS'||value==='FAILED') return value
  throw Error('未识别的运行状态')
}

/** 相同的输出在监控页和业务页按相同规则处理，原始行只在本次计算中使用。 */
function inspectOutput(value:unknown) {
  if (value === undefined || value === '') return {state:'unknown',rows:null} as const
  let output:unknown
  try {
    output=typeof value==='string'?parseJsonValue(value):value
  } catch {
    return {state:'invalid',rows:null} as const
  }
  if (output===null) return {state:'unknown',rows:null} as const
  if (!Array.isArray(output)||!output.every(isRecord)) return {state:'invalid',rows:null} as const
  return {state:output.length?'located':'empty',rows:output} as const
}

/** 按选中的实例生成复查目标。允许重复执行同一定义，不能将列表第一条当作上次执行。 */
export function selectWorkflowRun(row: InstanceRow, definitionId: string) {
  if (key(row.workflow_id) !== key(definitionId)) throw Error('运行记录与原定义不符')
  return Object.freeze({instanceId:key(row.rowid),definitionId,status:status(row.status)})
}

/** 仅描述原服务记录。节点可多次执行，执行键不能重复。 */
export function readWorkflowInstance(run: InstanceRow, steps: readonly ExecutionRow[], target: InstanceTarget) {
  const source = selectWorkflowRun(run,target.definitionId)
  if (source.instanceId !== target.instanceId) throw Error('实例与原定义不符')
  const state = source.status
  const ids = new Set<string>()
  const executions = steps.map(row => {
    const id = key(row.rowid)
    if (ids.has(id) || key(row.workflow_instance_id) !== target.instanceId) throw Error('节点执行记录跨实例或重复')
    ids.add(id)
    const retries = row.retry_count, error = row.error_message
    const current = status(row.status)
    return Object.freeze({
      id, nodeId:key(row.node_id), status:current,
      retryCount:typeof retries === 'number' && Number.isSafeInteger(retries) && retries >= 0 ? retries : null,
      reason:current==='FAILED' && typeof error==='string' && error.trim() ? error.trim().slice(0,240) : null,
      output:inspectOutput(row.output_params).state,
    })
  })
  const lines = executions.map(step => {
    const note = step.retryCount === null ? '重试次数待核' : `重试 ${step.retryCount} 次`
    const reason = step.status !== 'FAILED' ? '' : step.reason ? `，失败原因 ${step.reason}` : '，失败原因不可见或未记录'
    const result = {unknown:'输出待核',invalid:'输出格式异常',empty:'已记录空输出',located:`输出定位 ${step.id}/output_params`}[step.output]
    return `节点 ${step.nodeId} ${states[step.status]}（记录 ${step.id}），${note}${reason}，${result}`
  })
  // 节点记录异步写入，不能将缺行、仍在执行或失败的步骤交作全程成功。
  const unsettled = (state==='SUCCESS'||state==='FAILED') && (!executions.length ||
    executions.some(step=>step.status==='READY'||step.status==='RUNNING'||state==='SUCCESS'&&step.status==='FAILED'))
  const warning = unsettled ? '实例终态与可见步骤尚未对齐，请只复查原实例，勿重跑。' : ''
  const summary = `实例 ${target.instanceId} ${states[state]}。${warning}仅列本人可见记录，人工任务未关联。${lines.join('。') || '未查到可见节点，不能推定未执行'}。`
  return Object.freeze({instanceId:target.instanceId,definitionId:target.definitionId,status:state,unsettled,steps:Object.freeze(executions),summary})
}

/** 起始执行记录的实际输入属于当前人可见字段，不允许用最后一次输出代替。 */
type StartExecution = ExecutionRow & Readonly<{
  /** 执行时共用的参数表。下游可能增加其他节点，仅读正式起点。 */
  input_params:unknown
}>
/** 原定义中起始节点的必要投影。 */
type StartDefinition = Readonly<{
  /** 正式节点键。 */
  rowid:unknown
  /** 节点所属定义。 */
  workflow_id:unknown
  /** 只认服务定义的起点 0。 */
  position_type:unknown
}>
/** 运行人员指定的正式执行记录，不能用节点定义键或实例键代填。 */
type StartSelection = Readonly<{
  /** 明确选择的工作流定义。 */
  definitionId:string
  /** 起始节点本次执行的独立键。 */
  executionId:string
}>

function startRows(target:StartSelection, node:StartDefinition, execution:StartExecution) {
  const instanceId=key(execution.workflow_instance_id), nodeId=key(execution.node_id)
  if (key(target.executionId)!==execution.rowid || key(target.definitionId)!==node.workflow_id ||
    nodeId!==node.rowid || (node.position_type!==0 && node.position_type!=='0')) throw Error('执行记录并非所选定义的起始节点')
  return {nodeId,instanceId,rows:executionRows(execution,nodeId)}
}

function executionRows(execution:StartExecution,nodeId:string) {
  const inputs=typeof execution.input_params==='string'?parseJsonValue(execution.input_params):execution.input_params
  if (!isRecord(inputs) || !Object.hasOwn(inputs,nodeId)) throw Error('未取得起始节点输入')
  const rows=inputs[nodeId]
  if (!Array.isArray(rows) || !rows.every(isRecord)) throw Error('起始输入无法核对')
  return rows
}

/** 根据已落库的起始执行反查实例。输入只给出条数，不外传原业务行，不推断定时或表操作来源。 */
export function readWorkflowStart(target:StartSelection, node:StartDefinition, execution:StartExecution) {
  const {nodeId,instanceId,rows}=startRows(target,node,execution)
  return Object.freeze({definitionId:target.definitionId,executionId:target.executionId,nodeId,instanceId,
    status:status(execution.status),inputCount:rows.length})
}

/** 明确的原次业务事件引用，不能用固定业务主键代替同一行的多次触发。 */
type EventSelection = StartSelection & Readonly<{
  /** 已由业务回执给出的事件字段名，按原始大小写读取。 */
  eventField:string
  /** 该次提交独有的文本事件键。 */
  eventKey:string
  /** 业务页必须核原表行。独立监控按已指定的执行号查阅时显式传空。 */
  business:WorkflowBusinessRow|null
}>

/** 同一业务行可以有多次触发。历史定位只接受原起始执行，事件值由该执行的输入提供。 */
type RecordedSelection = StartSelection & InstanceTarget & Readonly<{
  /** 原业务表中映射到事件引用的物理列名。 */
  eventField:string
  /** 仅按原始查询确认的业务表主键定位。 */
  business:WorkflowBusinessRow
  /** 禁止用当前事件值替换历史输入。 */
  eventKey?:never
}>

/** 从有界文本预选中核对起点本身，其他节点参数和同值备注均不参与事件匹配。 */
type CandidateTarget = Pick<EventSelection,'eventField'|'eventKey'> & Readonly<{
  /** 原定义唯一可见的起始节点键。 */
  nodeId:string
  /** 来自当前人的业务行与物理主键。 */
  business:WorkflowBusinessRow
}>

function eventIndex(target:Pick<EventSelection,'eventField'|'eventKey'|'business'>,items:readonly unknown[]) {
  const {eventField:field,eventKey:value,business}=target
  let index=-1
  for (const [i,row] of items.entries()) {
    if (!isRecord(row) || !Object.hasOwn(row,field)) throw Error('缺少原事件字段')
    if (key(row[field])!==value) continue
    if (business) assertWorkflowRow(row,business)
    if (index!==-1) throw Error('本次输入中事件键重复')
    index=i
  }
  return index
}

/** 仅在全部候选均可判定且至多一个起点记录命中时返回执行号。零命中不证明服务未受理。 */
export function selectWorkflowEventExecution(target:CandidateTarget,steps:readonly StartExecution[]):string|null {
  const {nodeId,eventKey,eventField,business}=target
  key(nodeId)
  if (key(eventKey)===key(business.rowId) || key(eventField)===key(business.primary)) throw Error('原事件缺少独立身份')
  const seen=new Set<string>()
  let match:string|null=null
  for (const step of steps) {
    const id=key(step.rowid)
    if (seen.has(id) || step.node_id!==nodeId) throw Error('起始候选重复或不属于原节点')
    seen.add(id)
    key(step.workflow_instance_id)
    status(step.status)
    if (eventIndex(target,executionRows(step,nodeId))===-1) continue
    if (match!==null) throw Error('同一事件对应多个起始执行，须按原执行号核对')
    match=id
  }
  return match
}

/** 历史模式按原执行中的业务主键取回唯一事件，再与成功输出和同实例步骤对照，不返回原事件值。 */
export function readRecordedWorkflowEvent(target:RecordedSelection,node:StartDefinition,execution:StartExecution) {
  const start=startRows(target,node,execution)
  if (key(target.instanceId)!==start.instanceId) throw Error('起始执行与原实例不符')
  const {business,executionId,eventField}=target
  const primary=key(business.primary)
  const originals=start.rows.filter(row=>{
    if (!Object.hasOwn(row,primary)) throw Error('起始输入缺少原业务行主键')
    return key(row[primary])===business.rowId
  })
  const original=originals[0]
  if (!original || originals.length!==1 || !Object.hasOwn(original,eventField)) throw Error('起始输入未能唯一定位原业务行及事件')
  const eventKey=key(original[eventField])
  if (eventKey===executionId || executionId===business.rowId) throw Error('事件、执行和原业务行必须有独立身份')
  return inspectEvent({...target,eventKey},{...start,eventState:'historical'},execution)
}

/**
 * 当前事件可进一步限定业务行持有的实例。仅按执行号或候选查证时显式传空，
 * 禁止用未核实的实例或业务键代填。
 */
type CurrentSelection=EventSelection & Readonly<{
  /** 原行上的实例号或按后继正式记录查得的实例号。 */
  instanceId:string|null
}>

/** 服务把命中行传至起始节点，成功时按原顺序输出。只交付匹配结果，不暴露命中行。 */
export function readWorkflowEvent(target:CurrentSelection, node:StartDefinition, execution:StartExecution) {
  const start=startRows(target,node,execution)
  const {instanceId,executionId,eventKey,business}=target
  if(instanceId!==null && (key(instanceId)!==start.instanceId || instanceId===executionId ||
    instanceId===eventKey || instanceId===business?.rowId))throw Error('起始执行与原实例不符或身份混用')
  if(executionId===eventKey||executionId===business?.rowId)throw Error('事件、执行和原业务行必须有独立身份')
  return inspectEvent(target,{...start,eventState:'matched'},execution)
}

/** 步骤视图只接收身份、状态与证据类型。业务行、事件原值和服务异常不进入结果。 */
type WorkflowEventStep<Mode> = Readonly<{
  /** 发布动作指定的正式流程定义。 */
  definitionId:string
  /** 起始执行和本次步骤共属的运行实例。 */
  instanceId:string
  /** 按原次执行记录查得的起始执行号。 */
  startExecutionId:string
  /** 当前事件匹配或按指定执行复核历史事件。 */
  eventState:Mode
  /** 节点本次执行的正式键，同节点的多次执行不得合并。 */
  id:string
  /** 节点定义键，不能代替执行键。 */
  nodeId:string
  /** 本次可读的步骤状态，不从实例状态推算。 */
  status:keyof typeof states
  /** 起点、共用起点输入或无法核实，不推断直接连线。 */
  input:'start'|'shared'|'unavailable'
  /** 输出的可见性和可解析性，空数组和未返回分别表示。 */
  output:ReturnType<typeof inspectOutput>['state']
  /** 原行键与事件键是否在同一输出行共同出现，不表示人工签收。 */
  eventOutput:'same-pair'|'multiple'|'unverified'
}>

/** 一次事件在同一实例内的可读执行记录，历史模式的来源不得混入当前事件。 */
type WorkflowTrace<Mode> = Readonly<{
  /** 本次查证模式，所有步骤采用同一来源。 */
  eventState:Mode
  /** 输入确实包含原业务事件的后继执行号。 */
  observed:readonly string[]
  /** 未读到或无法确定输入来源的执行号。 */
  unavailable:readonly string[]
  /** 逐执行的摘要，同节点多次执行保留各自身份。 */
  steps:ReadonlyArray<WorkflowEventStep<Mode>>
}>

/** 事件的来源随每条步骤传递，独立结果视图也能区分历史与当前。 */
type EventStart<Mode> = ReturnType<typeof startRows> & Readonly<{
  /** 历史执行不能作为当前事件的回执。 */
  eventState:Mode
}>

function inspectEvent<Mode extends 'matched'|'historical'>(target:EventSelection,start:EventStart<Mode>,execution:StartExecution) {
  const {rows,nodeId,instanceId}=start
  const field=key(target.eventField), value=key(target.eventKey)
  const {business}=target
  if (business && (business.primary===field||business.rowId===value)) throw Error('事件与业务行必须有独立身份')
  const state=status(execution.status)
  const locate=(items:readonly unknown[])=>{
    const index=eventIndex(target,items)
    if (index===-1) throw Error('未命中原事件')
    return index
  }
  const index=locate(rows)
  if (state==='SUCCESS') {
    const output=typeof execution.output_params==='string'?parseJsonValue(execution.output_params):execution.output_params
    if (!Array.isArray(output) || output.length!==rows.length || locate(output)!==index) throw Error('起始输出未能核对原事件')
  }
  const count=rows.length
  const startPayload=JSON.stringify([execution.input_params,execution.output_params])
  // 引擎在同一实例内共享参数表。只报告各执行实际记录的输入，不能据此推断直接连线、签收或人工审批。
  function inputMatch(step:ExecutionRow):'start'|'shared'|'unavailable' {
    if (step.rowid===target.executionId) {
      if (step.node_id!==nodeId || step.status!==state ||
          JSON.stringify([step.input_params,step.output_params])!==startPayload) throw Error('起始执行已变化')
      return 'start'
    }
    if (key(step.node_id)===nodeId) throw Error('同一实例有多次起始执行，无法区分事件来源')
    if (state!=='SUCCESS' || step.input_params===null || step.input_params===undefined) return 'unavailable'
    const inputs=typeof step.input_params==='string'?parseJsonValue(step.input_params):step.input_params
    if (!isRecord(inputs) || !Object.hasOwn(inputs,nodeId)) return 'unavailable'
    const original=inputs[nodeId]
    if (!Array.isArray(original) || original.length!==count || locate(original)!==index) throw Error('节点记录的起始事件与原次不符')
    return 'shared'
  }
  // 输出可能换表、拆分或合并。只能证明原物理字段的两值同列同时出现，不证明哪个条件分支命中。
  function pairedOutput(output:ReturnType<typeof inspectOutput>):'same-pair'|'multiple'|'unverified' {
    if (!business||!output.rows) return 'unverified'
    let matches=0
    for (const row of output.rows) {
      if (Object.hasOwn(row,field)&&row[field]===value&&Object.hasOwn(row,business.primary)&&row[business.primary]===business.rowId) matches++
    }
    return matches>1?'multiple':matches===1?'same-pair':'unverified'
  }
  const inspectSteps=(steps:readonly ExecutionRow[]):WorkflowTrace<Mode>=>{
    const observed:string[]=[], unavailable:string[]=[]
    const seen=new Set<string>()
    const records=steps.map(step=>{
      const id=key(step.rowid)
      if (step.workflow_instance_id!==instanceId || seen.has(id)) throw Error('执行记录不属于原事件实例或重复')
      seen.add(id)
      const input=inputMatch(step), output=inspectOutput(step.output_params), current=status(step.status)
      if (input==='unavailable') unavailable.push(id)
      if (input==='shared') observed.push(id)
      const eventOutput=input!=='unavailable'&&current==='SUCCESS'?pairedOutput(output):'unverified'
      return Object.freeze({definitionId:target.definitionId,instanceId,id,nodeId:key(step.node_id),status:current,
        startExecutionId:target.executionId,eventState:start.eventState,input,output:output.state,eventOutput} as const)
    })
    if (!seen.has(target.executionId)) throw Error('原事件缺少起始执行')
    return Object.freeze({eventState:start.eventState,observed:Object.freeze(observed),unavailable:Object.freeze(unavailable),steps:Object.freeze(records)})
  }
  return Object.freeze({definitionId:target.definitionId,executionId:target.executionId,nodeId,instanceId,status:state,inspectSteps,
    inputCount:count,eventMatch:state==='SUCCESS'?'input-and-output' as const:'input' as const})
}

/** 接收页显式提供后继执行号，不能用起始执行、节点定义或实例键代填。 */
type StepReference<Mode> = Readonly<{
  /** 当前事件与历史查证的交付结果不能混用。 */
  eventState:Mode
  /** 发布动作选定的流程。 */
  definitionId:string
  /** 接收业务行持有的那一次节点执行。 */
  stepId:string
}>

/** 只交付原行引用的这次后继执行。共享输入仅证明事件出现在记录中，不能证明人工签收。 */
export function selectWorkflowHandoff<Mode extends 'matched'|'historical'>(
  target:StepReference<Mode>,original:ExecutionRow,trace:WorkflowTrace<NoInfer<Mode>>,
):WorkflowEventStep<Mode> {
  const id=key(target.stepId)
  const selected=trace.steps.filter(item=>item.id===id)
  const step=selected[0]
  if (trace.eventState!==target.eventState || step?.eventState!==target.eventState ||
    original.rowid!==id || selected.length!==1 || step.definitionId!==key(target.definitionId) ||
    step.instanceId!==key(original.workflow_instance_id) || step.nodeId!==key(original.node_id) ||
    step.status!==status(original.status) || step.startExecutionId===id || step.input!=='shared') throw Error('未能核实原事件对应的后继执行')
  return step
}

/** 只比较服务明确给出的可见总数和有序首页的原键，不跨页拼历史。 */
type HistoryPage = Readonly<{
  /** 当前定义的正式键。 */
  definitionId:string
  /** 当前人独立查询所得的首页。 */
  rows:readonly InstanceRow[]
  /** 原查询页码，固定从第一页比较。 */
  page:number
  /** 两次查询使用相同的页面容量。 */
  pageSize:number
  /** 服务按本人权限和原定义返回的总数。 */
  total:number
  /** 服务是否实际报告总数，不接受以当前行数补值。 */
  countReported:boolean
}>

/** 用于发现两次在途查询之间已经结束的执行变化。未发现变化不能证明期间没有启动。 */
export function readWorkflowHistoryPage({definitionId,rows,page,pageSize,total,countReported}:HistoryPage) {
  key(definitionId)
  if (!countReported || page!==1 || !Number.isSafeInteger(total) || total<0 ||
    !Number.isSafeInteger(pageSize) || pageSize<1 || rows.length!==Math.min(total,pageSize)) {
    throw Error('未取得原定义的可见实例总数与完整首页')
  }
  const ids=rows.map(row=>selectWorkflowRun(row,definitionId).instanceId)
  if (new Set(ids).size!==ids.length) throw Error('流程实例首页有重复键')
  return Object.freeze({total,ids:Object.freeze(ids.sort())})
}
