/**
 * @module @spark-appworks/spark-process:run-sequence
 * 职责：同页同模型原行和定义下，先核前次同步返回的事件，再允许确认另一事件。
 * 边界：只保留已返回的事件标识及未决步骤身份。传输未知由派发方继续冻结，不接受回查补造回执。
 * AI用途：只读复核不得调用 Run。换页后仍须按服务记录查重。
 */
import type {readWorkflowInstance} from './instance'
import type {readWorkflowOutput} from './run'

/** 原查询的业务字段与本次事件值。物理列由正式登记另行确定。 */
export type WorkflowTrigger=Readonly<{
  /** 已发布动作指定的模型字段。 */
  field:string
  /** 从原查询读取的唯一事件。 */
  key:string
}>

/** 同一实例中一次节点执行的最小复核范围。 */
type WorkflowExecutionProof=Readonly<{
  /** 执行本身的正式记录键。 */
  id:string
  /** 执行归属的节点，不能用节点键替换执行键。 */
  nodeId:string
  /** 使用运行实例与步骤共用的正式状态。 */
  status:ReturnType<typeof readWorkflowInstance>['status']
}>

/** 原事件在数据工作流中的只读凭据，不接受历史模式或仅输入命中作为成功。 */
type WorkflowObservation=Readonly<{
  /** 原事件起始执行指向的正式实例。 */
  instanceId:string
  /** 只使用正式实例头的状态，不从各步骤反推。 */
  status:ReturnType<typeof readWorkflowInstance>['status']
  /** 实例已有终态但缺少步骤或步骤仍未对齐时为真。 */
  unsettled:boolean
  /** 原起始节点。 */
  nodeId:string
  /** 起始执行键。 */
  executionId:string
  /** 只有按原事件值定位才能结清。 */
  eventState:'matched'|'historical'
  /** 成功起点必须核到同序输出。 */
  eventMatch:'input'|'input-and-output'
  /** 同一实例可见的节点执行。 */
  steps:readonly WorkflowExecutionProof[]
}>

/** 只保存身份，不能留存原行业务正文、步骤输出或读取权限。 */
type Pending=Readonly<{
  /** 前次已获同步回执的事件值。 */
  key:string
  /** 确认时的正式登记和定义。 */
  identity:string
  /** 派发前读取的起点。 */
  nodeId:string
  /** 已经读到的实例和起始执行必须沿用。 */
  start:Pick<WorkflowObservation,'instanceId'|'executionId'>|null
  /** 曾见步骤逐一核对，不能用缺行冒充终态。 */
  steps:ReadonlyMap<string,string>
}>

/** 调用者已核对该次业务行与正式定义的来源。 */
type NextRun=Readonly<{
  /** 事件未绑定的普通运行必须显式传空。 */
  event:WorkflowTrigger|null
  /** 原定义、版本、业务表与字段登记指纹。 */
  identity:string
  /** 按上次事件重新读起点、实例与步骤，禁止按新事件查询旧结果。 */
  review(key:string):Promise<WorkflowObservation>
}>

/** 成功信封和原行均已核准后才能调用。 */
type ReturnedRun=Readonly<{
  /** 原请求的同步输出摘要。 */
  receipt:ReturnType<typeof readWorkflowOutput>
  /** 派发前查重所用的正式起点。 */
  nodeId:string
  /** 异步记录尚未到达时必须显式保留待核状态。 */
  observed:WorkflowObservation|null
}>

/** 同一次复核既可补齐迟到的执行，也可能仍缺早先见过的步骤。只累计同一正式起点的身份。 */
function observe(original:Pending,current:WorkflowObservation) {
  const {start,nodeId}=original
  const {instanceId,executionId}=current
  if (current.eventState!=='matched'||current.nodeId!==nodeId||
      start&&(start.instanceId!==instanceId||start.executionId!==executionId)) return null
  const visible=new Map(current.steps.map(step=>[step.id,step.nodeId]))
  if (visible.size!==current.steps.length||visible.get(executionId)!==nodeId) return null
  const steps=new Map(original.steps)
  for (const [id,node] of visible) {
    if (steps.has(id)&&steps.get(id)!==node) return null
    steps.set(id,node)
  }
  const settled=steps.size===visible.size&&current.eventMatch==='input-and-output'&&
    current.status==='SUCCESS'&&!current.unsettled&&current.steps.every(step=>step.status==='SUCCESS')
  return {settled,proof:{...original,start:{instanceId,executionId},steps}}
}

/** 每个页面按场景、模型、原行、定义隔离。核验和确认均不消费事件，只有核准的同步回执可登记。 */
export function createWorkflowRunSequence() {
  const recorded=new Set<string>()
  let field:string|undefined
  let pending:Pending|null=null
  function assertNext(event:WorkflowTrigger|null) {
    if (field!==undefined&&(event?.field!==field||recorded.has(event.key))) {
      throw Error('该业务行已按原事件处理，禁止重发')
    }
  }
  async function prepare({event,identity,review}:NextRun) {
    assertNext(event)
    const previous=pending,count=recorded.size
    if (previous) {
      if (identity!==previous.identity) throw Error('前次流程的定义或登记已变化，禁止重发')
      try {
        const current=await review(previous.key)
        if (pending!==previous) throw Error('前次流程已由其他复核更新')
        const result=observe(previous,current)
        if (!result) throw Error('前次流程身份不符')
        pending=result.proof
        if (!result.settled) throw Error('前次步骤尚未核清')
      } catch (cause) {
        throw Error('前次事件未核实成功，请复核原实例，禁止重发',{cause})
      }
    }
    // 用户取消、权限收回或结果未知，均不能清除待核身份。
    const reviewed=pending
    const accept=({receipt,nodeId,observed}:ReturnedRun)=>{
      if (!event||!nodeId||count!==recorded.size||reviewed!==pending) throw Error('缺少原次事件与同步回执')
      assertNext(event)
      const original:Pending={key:event.key,identity,nodeId,start:null,steps:new Map()}
      const result=observed?observe(original,observed):null
      if (observed&&(!result||observed.status==='FAILED'||observed.steps.some(step=>step.status==='FAILED'))) return null
      field=event.field
      recorded.add(event.key)
      pending=result?.settled?null:result?.proof??original
      return receipt
    }
    return Object.freeze({reviewed:previous!==null,accept})
  }
  return {assertNext,prepare}
}
