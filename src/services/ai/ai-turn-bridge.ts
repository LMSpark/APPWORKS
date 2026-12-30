/**
 * @module app:services/ai-turn-bridge
 * 职责：把 spark-ai 的本地工具循环语义映射到 lowcode-jdk17 Agent turn 与 SSE 合同。
 * 边界：Agent、会话和模型配置由 lowcode 后端持有；前端只执行已注册的前端工具并回传结果。
 * AI用途：追踪请求受理、实时事件与前端工具回执分别对应哪一轮对话。
 */

import type {BlueprintObservation,BlueprintSaveReceipt} from '@spark-appworks/spark-project-model'
import type {DataView} from '@spark-appworks/spark-data'
import {beginToolRecovery, readPlanningNodes, recoverToolChecks} from '@/platform-adapters/resources/shared/ai-tool-recovery'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'
import { agentToolBindingKey, prepareAiToolReceipt, type AiToolReceiptReview } from '@spark-appworks/spark-ai/agent'
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import type {
  AiAgentAppSseEvent,
  AiAgentStreamTurnInput,
  AiAgentStreamTurnResult,
  AiAgentToolCallOrigin,
  AiAgentTurnCallbacks,
} from '@spark-appworks/spark-ai/agent'
import { isRecord } from '@spark-appworks/spark-utils'
import { lowcodeApi, lowcodeHttp, lowcodeRealtime, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import {
  onAnyServerEnvelopeEvent,
  waitForAppSseConnectionLease,
  type AppSseConnectionLease,
} from '@/services/sse-events'

const AI_TURN_EVENT_TIMEOUT_MS = 300_000
const AI_TURN_IDLE_TIMEOUT_MS = 90_000
const TOOL_CALL_SETTLE_MS = 40
const MAX_UNBOUND_EVENTS = 100

type AiTurnTimeouts = Readonly<{
  timeoutMs: number
  idleTimeoutMs: number
}>

type LowcodeTurnIdentity = Readonly<{
  sessionId: string
  turnId: string
}>

type StreamToolCall = AiAgentStreamTurnResult['toolCalls'][number]
type LowcodeTurnOutcome = Readonly<{
  result: AiAgentStreamTurnResult
  tools: ReadonlyMap<string,Readonly<{name:string;arguments:string}>>
}>

type LowcodeTurnCollector = Readonly<{
  result: Promise<LowcodeTurnOutcome>
  bind(identity: LowcodeTurnIdentity, previous?: LowcodeToolBinding): void
  close(): void
}>

type LowcodeToolBinding = Readonly<{
  /** 本服务会话首次实际派发的消息，续接不替换。 */
  prompt:string
  input: AiAgentStreamTurnInput
  serviceTurn: NonNullable<AiAgentStreamTurnResult['serviceTurn']>
  tools: ReadonlyMap<string,Readonly<{name:string;arguments:string}>>
}>

/** 原会话与工具子轮次来自 ACK 和 SSE，回查只能核消息，不能据此续发轮次。 */
type ReceiptBinding = Readonly<{
  /** 当前正式场景，由重新装配的蓝图 owner 提供。 */
  scenarioId:string
  /** 经新工作区租约确认的正式蓝图视图。没有关联命令时无须读取。 */
  blueprintView?:DataView
  /** 每次查询都重新核对接收方。 */
  guard():void
}>
/** 服务受理后的原调用身份及独立核对入口。已释放工作区的读取能力不可复用。 */
export type AgentToolReceipt = Pick<AiToolReceiptReview,'sessionId'> & Pick<NonNullable<AiAgentStreamTurnResult['serviceTurn']>, 'acceptedTurnId' | 'pendingTurnId'> & Readonly<{
  /** 存储不可用时提示刷新会丢失本次只读入口。 */
  refreshable:boolean
  /** 仅用于拒绝过期入口，不代替本人查询。 */
  available():boolean
  /** 使用当前工作区读取，不依赖已释放的旧工作区。 */
  inspect(binding:ReceiptBinding):Promise<ToolCheckResult>
}>
/** 原工具组在本人会话中逐项读到的消息和接续状态，不能证明蓝图已保存。 */
type MessageEvidence=Awaited<ReturnType<AiToolReceiptReview['inspect']>>

/** 同一批次的保存回执与现值分开。节点读取失败不能当作零个节点。 */
type BlueprintEvidence=Readonly<{
  /** 只由原请求接收保存确认，刷新后同值不能证明保存。 */
  blueprintReceipt:'confirmed'|'unconfirmed'
  /** 本次独立读取的逐节点证据。null 表示本次未能读取。 */
  nodes:Awaited<ReturnType<BlueprintObservation['inspect']>>|null
}> | Readonly<{
  /** 原批已明确未应用，即使后来出现同值行也不得认作本次保存。 */
  blueprintReceipt:'not-applied'
  /** 拒绝的原节点按采纳顺序展示。 */
  rejectedNodeIds:readonly string[]
  /** 后续节点现值无法改变原批拒绝。 */
  nodes?:never
}>

/** 会话失败时仍可独立核蓝图。消息不可用与原查询没有某项回传分开。 */
type ToolCheckResult=
  | MessageEvidence & Readonly<{nodes?:never;blueprintReceipt?:never}>
  | BlueprintEvidence & (MessageEvidence | Readonly<{
      /** 本次没有可交付的会话证据，不能据此清除原组。 */
      origin:'unavailable'
      /** 不用空数组表示消息查询失败。 */
      items:null
      /** 尚不能核实后续指令。 */
      next:'unknown'
      /** 不得据节点现值认领生成结果。 */
      replyObserved:false
    }>)

/** 原消息和连续答复齐全后，未应用可结束查证，成功还须按原键回读。 */
export function canReleaseToolCheck(result:ToolCheckResult):boolean {
  return (result.origin==='initial'||result.origin==='continued')&&result.replyObserved&&result.items.length>0&&result.items.every(item=>item.status==='recorded')
    &&(result.blueprintReceipt===undefined||result.blueprintReceipt==='not-applied'&&result.rejectedNodeIds.length>0
      ||(result.blueprintReceipt==='confirmed'&&result.nodes!==null&&result.nodes.length>0&&result.nodes.every(node=>node.state==='matched')))
}

/** 绑定本次工作区与只读回传核验的接收方。 */
type ReceiptReceiver = Readonly<{
  /** 与执行应用分开的目标项目键。 */
  projectId:string
  /** 本次策划命令号。 */
  requestId:string
  /** 只在当前工作区的数据空间身份下核对。 */
  scenarioId: string
  /** 已切换或释放原工作区时拒绝读回。 */
  guard: () => void
  /** 原批结论与整树完成分开。答复不能代替蓝图回执。 */
  blueprintStatus?:()=>BlueprintSaveReceipt['state']|'unconfirmed'|'complete'
  /** 原命令启动后缺少回传、连续答复或蓝图确认时移交。 */
  receive: (review: AgentToolReceipt) => void
}>

/** 一轮代理请求的总时限、空闲时限及请求被接受后的通知。 */
export type AiAgentTurnBridgeOptions = Readonly<{
  /** 单次任务允许等待的总毫秒数。 */
  timeoutMs?: number
  /** 需要在原工作区继续核验未确认回传时，成组提供场景、范围和接收方。 */
  receipt?: ReceiptReceiver
  /** 未收到新事件时允许持续等待的毫秒数。 */
  idleTimeoutMs?: number
  /** /api/ai/turns 正式 ACK；只有 bridge 已配对 session/turn 后交付。 */
  onAccepted?: (identity: Readonly<{sessionId:string;turnId:string;localTurnId:string}>) => void
}>

/** 策划命令从人工采纳到会话释放期间持有的回传与原次核对入口。 */
type PlanningCallbacks=AiAgentTurnCallbacks & Readonly<{
  /** 准备只读定位。仅在同一候选正式进入写入流程时同步登记。 */
  prepareBlueprintCheck:(origin:AiAgentToolCallOrigin,target:BlueprintObservation)=>Promise<()=>void>
  /** 本轮已退出但工具未能回传时，交给原项目只读复核。 */
  releaseBlueprintCheck:()=>void
}>

/** 已开始提交的原候选。仅允许同组回传接手该定位。 */
type PendingBlueprint=Readonly<{
  binding:LowcodeToolBinding
  target:BlueprintObservation
  attempt:ReturnType<typeof beginToolRecovery>
  review:AgentToolReceipt
}>

/** 同一受理轮次中等待连续答复的单组回传。 */
type PendingCheck=Pick<PendingBlueprint,'review'|'attempt'> & Readonly<{hasBlueprint:boolean}>
/** 要登记蓝图候选，必须同时提供当前场景、原业务命令与接收方。 */
type PlanningBridgeOptions=AiAgentTurnBridgeOptions & Readonly<{
  /** 原命令的身份与工作区，负责接收未能核实的回传。 */
  receipt:ReceiptReceiver
}>

/** 策划宿主必须绑定原工作区接收方才可在写入前登记人工采纳的候选。 */
export function createAiAgentTurnCallbacks(options:PlanningBridgeOptions):PlanningCallbacks
export function createAiAgentTurnCallbacks(options?:AiAgentTurnBridgeOptions):AiAgentTurnCallbacks
export function createAiAgentTurnCallbacks(options: AiAgentTurnBridgeOptions = {}): PlanningCallbacks {
  const timeouts = readTimeouts(options)
  const receipt = options.receipt && bindReceiptScope(options.receipt)
  const toolBindings = new Map<string, LowcodeToolBinding>()
  // 仅保留本回调内的身份摘要。回执丢失时即使再次请求续接，也不能把它变成新一轮。
  const unresolved = new Map<string, string>()
  // 在首个异步等待前占用原轮。仅连接阶段未派发才能释放，续接不能再作为新请求。
  const started = new Map<string, string>()
  const continuations = new Map<string, {collector:LowcodeTurnCollector;prompt:string}>()

  // 受理轮次下可连续出现多个工具组。只有收到同一链路的非空答复才能结算此前各组。
  const chains=new Map<string,PendingCheck[]>()
  const handoff=({attempt,review}:Pick<PendingBlueprint,'review'|'attempt'>)=>{
    attempt.release()
    if(review.available())receipt?.receive(review)
  }
  const settle=(key:string,answered:boolean)=>{
    const groups=chains.get(key)
    chains.delete(key)
    for(const item of groups??[]){
      if(answered&&(!item.hasBlueprint||receipt?.blueprintStatus?.()==='complete'))item.attempt.finish()
      else handoff(item)
    }
  }
  let prepared:PendingBlueprint|undefined
  let released=false
  return {
    prepareSession: () => Promise.resolve(),
    async prepareBlueprintCheck(origin,target){
      const service=origin.serviceTurn
      const matches=[...toolBindings.values()].filter(item=>item.serviceTurn.sessionId===service?.sessionId&&item.serviceTurn.acceptedTurnId===service.acceptedTurnId
        &&item.serviceTurn.pendingTurnId===service.pendingTurnId)
      const binding=matches[0]
      if(!receipt||!service||!binding||matches.length!==1||target.projectId!==receipt.projectId||target.callId!==origin.callId
        ||binding.tools.get(target.callId)?.name!==origin.toolName)throw Error('原工具与蓝图候选不能配对')
      const {sessionId,acceptedTurnId,pendingTurnId}=binding.serviceTurn
      const captured=await prepareAiToolReceipt({sessionId,scenarioId:receipt.scenarioId,conversationUserId:receipt.identity.conversationUserId,
        prompt:binding.prompt,agentId:binding.input.scope.businessRegistrationId.trim(),
        toolResults:[...binding.tools].map(([toolCallId,tool])=>({toolCallId,toolName:tool.name,arguments:tool.arguments,result:null}))})
      return ()=>{
        receipt.guard()
        if(released||prepared||binding.input.signal?.aborted||toolBindings.get(agentToolBindingKey(binding.input,binding.input.turn.turnId))!==binding){
          throw Error('原蓝图工具已释放或重复登记')
        }
        const attempt=beginToolRecovery({...receipt.identity.location,projectId:receipt.projectId,requestId:receipt.requestId,
          acceptedTurnId,pendingTurnId,review:captured,blueprint:target})
        const review=bindToolReview(captured,receipt.identity,{acceptedTurnId,pendingTurnId,
          finish:attempt.finish,refreshable:attempt.stored,blueprint:target,status:receipt.blueprintStatus})
        prepared={binding,target,attempt,review}
      }
    },
    releaseBlueprintCheck(){
      released=true
      const item=prepared
      prepared=undefined
      if(item)handoff(item)
      for(const key of chains.keys())settle(key,false)
    },
    executeTurn: async (input) => {
      const localKey = agentToolBindingKey(input, input.turn.turnId)
      if (input.continuationOf !== undefined) {
        const key = agentToolBindingKey(input, input.continuationOf)
        if (unresolved.has(key)) throw new Error(unresolved.get(key))
        const continuation = continuations.get(key)
        if (!continuation) throw new Error('lowcode Agent 续接缺少原轮次回传，禁止重新派发')
        if (started.has(localKey)) throw new Error('续接轮次已使用，禁止重复派发')
        continuations.delete(key)
        started.set(localKey, '已接续原轮次，禁止另开首轮')
        const outcome = await continuation.collector.result
        retainToolBinding(toolBindings, input, {...outcome,prompt:continuation.prompt})
        return outcome.result
      }

      if (unresolved.has(localKey)) throw new Error(unresolved.get(localKey))
      if (started.has(localKey)) throw new Error(started.get(localKey))
      const agentId = input.scope.businessRegistrationId.trim()
      const message = readCurrentUserMessage(input)
      if (agentId === '') throw new Error('lowcode Agent 缺少业务注册 ID，无法解析后端 agentId')
      if (message === undefined) throw new Error('lowcode Agent turn 缺少当前用户消息')

      started.set(localKey, '首轮正在等待连接，禁止重复派发')
      let dispatched = false
      let collector: LowcodeTurnCollector | undefined
      try {
        const connection = await waitForAppSseConnectionLease()
        if (input.signal?.aborted) throw new Error('lowcode Agent turn 已取消')
        collector = createLowcodeTurnCollector(input, timeouts, connection)
        connection.assertCurrent()
        // lowcode /api/ai/turns 每次创建一段新的持久会话；不复用 spark-ai
        // 的本地业务 sessionId，避免覆盖或重复创建已有后端会话。
        receipt?.guard()
        dispatched = true
        started.set(localKey, '首轮派发结果未确认，禁止重发')
        const ack = await lowcodeRealtime.startAgentTurn({ agentId, message })
        started.set(localKey, `首轮已受理，禁止重发 · 服务会话 ${ack.sessionId} · 受理轮次 ${ack.turnId}`)
        options.onAccepted?.({sessionId:ack.sessionId,turnId:ack.turnId,localTurnId:input.turn.turnId})
        collector.bind(ack)
        const outcome = await collector.result
        retainToolBinding(toolBindings, input, {...outcome,prompt:message})
        return outcome.result
      } catch (error) {
        if (!dispatched) started.delete(localKey)
        collector?.close()
        throw error
      }
    },
    appendMessages: async (input) => {
      const bindingKey = agentToolBindingKey(input, input.turn.turnId)
      if (unresolved.has(bindingKey)) throw new Error(unresolved.get(bindingKey))
      const binding = toolBindings.get(bindingKey)
      if (binding === undefined) {
        throw new Error(`lowcode Agent 工具回传缺少真实 turn 绑定：${input.turn.turnId}`)
      }
      const remaining = new Map(binding.tools)
      const toolResults = input.messages
        .filter(message => message.role === 'tool')
        .map((message) => {
          const toolCallId = message.tool_call_id?.trim() ?? ''
          const toolName = remaining.get(toolCallId)?.name
          if (toolCallId === '' || toolName === undefined) {
            throw new Error(`lowcode Agent 工具结果无法匹配真实工具调用：${toolCallId || '(empty)'}`)
          }
          remaining.delete(toolCallId)
          return { toolCallId, toolName, result: message.content }
        })
      if (toolResults.length === 0 || remaining.size > 0) {
        throw new Error('lowcode Agent 工具结果未覆盖原调用，未回传')
      }

      toolBindings.delete(bindingKey)
      const {sessionId, pendingTurnId, acceptedTurnId} = binding.serviceTurn
      const identity = `服务会话 ${sessionId} · 受理轮次 ${acceptedTurnId} · 工具轮次 ${pendingTurnId} · 调用号 ${[...binding.tools.keys()].join('、')}`
      let collector: LowcodeTurnCollector | undefined
      let sent = false
      const chain=JSON.stringify([sessionId,acceptedTurnId])
      let review: AgentToolReceipt | undefined
      let attempt: ReturnType<typeof beginToolRecovery> | undefined
      try {
        if (receipt) {
          const blueprint=prepared?.binding===binding?prepared:undefined
          const captured = await prepareAiToolReceipt({
            sessionId,prompt:binding.prompt,agentId:binding.input.scope.businessRegistrationId.trim(),
            scenarioId:receipt.scenarioId,conversationUserId:receipt.identity.conversationUserId,
            toolResults:toolResults.map(item=>{
              const tool=binding.tools.get(item.toolCallId)
              if(!tool)throw Error('原工具参数丢失')
              return {...item,arguments:tool.arguments}
            }),
          })
          if(released||!receipt.identity.available())throw Error('原工具登录已变化')
          const target=blueprint?{blueprint:blueprint.target}:{}
          attempt=beginToolRecovery({...receipt.identity.location,projectId:receipt.projectId,requestId:receipt.requestId,
            acceptedTurnId,pendingTurnId,review:captured,...target},blueprint?.attempt)
          if(blueprint)prepared=undefined
          review = bindToolReview(captured, receipt.identity, {acceptedTurnId,pendingTurnId,finish:attempt.finish,refreshable:attempt.stored,status:receipt.blueprintStatus,...target})
          const groups=chains.get(chain)??[]
          groups.push({attempt,review,hasBlueprint:!!blueprint})
          chains.set(chain,groups)
        }
        const connection = await waitForAppSseConnectionLease()
        if (released||binding.input.signal?.aborted) throw new Error('lowcode Agent 工具回传已取消')
        connection.assertCurrent()
        if (agentToolBindingKey(input,input.turn.turnId)!==bindingKey ||
          agentToolBindingKey(binding.input,binding.input.turn.turnId)!==bindingKey) throw Error('工具回传的原调用已变化')
        if (!input.final) {
          collector = createLowcodeTurnCollector(binding.input, timeouts, connection)
          collector.bind({sessionId, turnId: pendingTurnId}, binding)
        }
        receipt?.guard()
        unresolved.set(bindingKey, `工具回传待核，勿重复提交 · ${identity}`)
        sent = true
        await lowcodeRealtime.appendAgentToolResults({
          sessionId,
          turnId: pendingTurnId,
          toolResults,
        })
        unresolved.delete(bindingKey)
        if (collector) {
          continuations.set(bindingKey, {collector,prompt:binding.prompt})
          // 追加已确认，但接续流可能在下一轮消费之前断开。原 promise 仍将错误交给消费方。
          if (receipt && review) void collector.result.then(({result})=>{
            if(!result.toolCalls.length)settle(chain,!!result.text.trim())
          },() => {
            unresolved.set(bindingKey, `工具结果已追加，接续中断，禁止重发 · ${identity}`)
            settle(chain,false)
          })
        } else {
          // final 只表示本地循环结束。追加 ACK 不证明服务已生成答复。
          settle(chain,false)
        }
      } catch (error) {
        collector?.close()
        settle(chain,false)
        const status = sent ? '工具回传结果未确认，请核原操作，勿重复提交' : '未回传工具结果'
        const reason = error instanceof Error ? error.message : String(error)
        if (sent || review) {
          unresolved.set(bindingKey, `${status} · ${identity}`)
        }
        // 无核验宿主且确定未派发时，原调用方可继续。已记录的策划命令只读查证。
        else if (!binding.input.signal?.aborted && agentToolBindingKey(binding.input,binding.input.turn.turnId)===bindingKey) {
          toolBindings.set(bindingKey,binding)
        }
        throw new Error(`${status} · ${identity} · ${reason}`, {cause: error})
      }
    },
  }
}

/**
 * V1 的 TenantContext 优先取 ID，仅在缺值时取 ROWID。平台登录和本地项目仍核对原登录行键。
 * 来自同一次认证的两种身份各自比较，不能在会话不匹配时再尝试另一种键。
 */
function readConversationUserId(loginUserId:string):string {
  const session=lowcodeApi.session.get()
  if(session?.identity.userId!==loginUserId) throw Error('原会话登录身份已变化')
  const {ID,ROWID}=session.identity.raw
  if(ID!==null && ID!==undefined && typeof ID!=='string' ||
    ROWID!==null && ROWID!==undefined && typeof ROWID!=='string') throw Error('登录身份格式无效')
  const serviceId=ID?.trim()?ID:ROWID
  const loginId=ROWID?.trim()?ROWID:ID
  if(!serviceId?.trim() || serviceId.trim()!==serviceId || loginId!==loginUserId || loginUserId.trim()!==loginUserId){
    throw Error('缺少本人会话身份或与本次登录不符')
  }
  return serviceId
}

/** 分别固定登录行、会话归属、企业与执行应用，切换任一身份后拒绝旧回执。 */
function captureReceiptIdentity() {
  const principal = readLowcodePrincipal()
  if (!principal?.userId || !principal.applicationId) throw Error('原会话缺少当前用户或执行应用')
  const {userId,applicationId}=principal
  const conversationUserId=readConversationUserId(userId)
  const enterpriseId=requireCurrentEnterpriseId(lowcodeApi.session.get())
  const token = lowcodeApi.readAuthenticatedRequestScope().token
  const revision = lowcodeApi.application.revision
  const available = () => {
    try {
      const current=readLowcodePrincipal()
      return current?.userId===userId&&current.applicationId===applicationId&&readConversationUserId(userId)===conversationUserId&&
        enterpriseId===requireCurrentEnterpriseId(lowcodeApi.session.get())&&token===lowcodeApi.readAuthenticatedRequestScope().token&&
        revision === lowcodeApi.application.revision
    } catch { return false }
  }
  return {conversationUserId,location:{userId,applicationId,enterpriseId},available}
}

function bindReceiptScope(receiver: ReceiptReceiver) {
  const identity = captureReceiptIdentity()
  const guard = () => {
    receiver.guard()
    if (!identity.available()) throw Error('原会话登录或应用范围已失效')
  }
  return {...receiver, identity, guard}
}

/** 原次归属与新页生命周期同时有效，才可查询已派发的消息。 */
type ReceiptRecovery=Pick<AgentToolReceipt,'acceptedTurnId'|'pendingTurnId'|'refreshable'> & Readonly<{
  /** 仅人工采纳且进入提交阶段的原工具附带节点摘要。 */
  blueprint?:BlueprintObservation
  /** 只读原请求内存中的确认状态。持久定位恢复时没有确认能力。 */
  status?:ReceiptReceiver['blueprintStatus']
  /** 只在本人原批完整复核且已有后续记录后清除此项。 */
  finish():void
}>

function bindToolReview(review:AiToolReceiptReview, identity:ReturnType<typeof captureReceiptIdentity>,
  turns:ReceiptRecovery):AgentToolReceipt {
  const {acceptedTurnId,pendingTurnId,refreshable,finish}=turns
  return Object.freeze({
    sessionId:review.sessionId,acceptedTurnId,pendingTurnId,refreshable,available:identity.available,
    async inspect(binding:ReceiptBinding) {
      const guard=()=>{
        binding.guard()
        if (!identity.available()) throw Error('原会话登录或应用范围已失效')
      }
      guard()
      const target=turns.blueprint
      if(target&&!review.includesCall(binding.scenarioId,target.callId))throw Error('蓝图候选与原工具组或场景不符')
      const messages=review.inspect({conversationUserId:identity.conversationUserId,scenarioId:binding.scenarioId,http:lowcodeHttp,guard})
      let evidence:ToolCheckResult
      if(target){
        // 会话消息、原保存确认与节点现值有各自的来源。核节点仍须通过当前工作区的授权视图。
        const result=await messages.catch(()=>({origin:'unavailable',items:null,next:'unknown',replyObserved:false} as const))
        guard()
        const before=turns.status?.()
        const nodes=before!=='not-applied'&&binding.blueprintView
          ?await readPlanningNodes(binding.blueprintView,target,guard).catch(()=>null):null
        guard()
        const phase=turns.status?.()
        evidence=phase==='not-applied'
          ?Object.freeze({...result,blueprintReceipt:phase,rejectedNodeIds:target.nodeIds})
          :Object.freeze({...result,nodes,blueprintReceipt:phase==='complete'||phase==='confirmed'?'confirmed' as const:'unconfirmed' as const})
      }else{
        evidence=await messages
        guard()
      }
      if (canReleaseToolCheck(evidence)) finish()
      return evidence
    },
  })
}

/** 新工作区只在原登录和原应用恢复待核定位。未点击核查时不读消息，不重放工具。 */
export function restorePlanningToolChecks(projectId:string) {
  try {
    const identity=captureReceiptIdentity()
    return recoverToolChecks({...identity.location,projectId})
      .filter(item=>item.review.matchesOwner(identity.conversationUserId)).map(item=>({
      ...bindToolReview(item.review,identity,{...item,refreshable:true}),projectId,requestId:item.requestId,
    }))
  } catch {
    // 尚未进入已登录应用时，不能接受上次的工具定位。
    return []
  }
}

function createLowcodeTurnCollector(
  input: AiAgentStreamTurnInput,
  timeouts: AiTurnTimeouts,
  connection: AppSseConnectionLease,
): LowcodeTurnCollector {
  let identity: LowcodeTurnIdentity | null = null
  let previous: LowcodeToolBinding | undefined
  let settled = false
  let text = ''
  const toolCalls: StreamToolCall[] = []
  let pendingTurnId: string | undefined
  const unboundEvents: AiAgentAppSseEvent[] = []
  let resolveResult: ((outcome: LowcodeTurnOutcome) => void) | null = null
  let rejectResult: ((error: unknown) => void) | null = null
  let absoluteTimer: ReturnType<typeof setTimeout> | null = null
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let toolSettleTimer: ReturnType<typeof setTimeout> | null = null

  const clearTimers = (): void => {
    if (absoluteTimer !== null) clearTimeout(absoluteTimer)
    if (idleTimer !== null) clearTimeout(idleTimer)
    if (toolSettleTimer !== null) clearTimeout(toolSettleTimer)
    absoluteTimer = null
    idleTimer = null
    toolSettleTimer = null
  }
  const stop = onAnyServerEnvelopeEvent((event) => {
    if (settled) return
    if (identity === null) {
      unboundEvents.push(event)
      if (unboundEvents.length > MAX_UNBOUND_EVENTS) unboundEvents.shift()
      return
    }
    handleEvent(event)
  }, connection)
  const cleanup = (): void => {
    stop()
    clearTimers()
    input.signal?.removeEventListener('abort', handleAbort)
  }
  const fail = (error: Error): void => {
    if (settled) return
    settled = true
    cleanup()
    const source = identity && `服务会话 ${identity.sessionId} · 受理轮次 ${previous?.serviceTurn.acceptedTurnId ?? identity.turnId}`
    const prior = previous ? ` · 工具轮次 ${previous.serviceTurn.pendingTurnId}` : ''
    rejectResult?.(source ? new Error(`${error.message} · ${source}${prior}`, {cause: error}) : error)
  }
  const complete = (): void => {
    if (settled || identity === null) return
    settled = true
    cleanup()
    const tools = new Map(toolCalls.map(call => [call.id, Object.freeze({...call.function})]))
    resolveResult?.({
      result: {
        text: toolCalls.length > 0 ? '' : text,
        toolCalls,
        assistantMessagePersisted: true,
        ...(pendingTurnId === undefined ? {} : {serviceTurn: Object.freeze({
          sessionId: identity.sessionId,
          acceptedTurnId: previous?.serviceTurn.acceptedTurnId ?? identity.turnId,
          pendingTurnId,
        })}),
      },
      tools,
    })
  }
  const resetIdleTimer = (): void => {
    if (idleTimer !== null) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      fail(new Error(`lowcode Agent turn 空闲超时：${identity?.turnId ?? input.turn.turnId}`))
    }, timeouts.idleTimeoutMs)
  }
  const scheduleToolCompletion = (): void => {
    if (toolSettleTimer !== null) clearTimeout(toolSettleTimer)
    toolSettleTimer = setTimeout(complete, TOOL_CALL_SETTLE_MS)
  }
  const handleEvent = (event: AiAgentAppSseEvent): void => {
    const bound = identity
    if (bound === null) return
    const context = readEventContext(event)
    if (context?.sessionId !== bound.sessionId) return
    const isRootTurn = context.turnId === bound.turnId
    const isChildTurn = context.turnId.startsWith(`${bound.turnId}_`) &&
      /^(0|[1-9][0-9]*)$/.test(context.turnId.slice(bound.turnId.length + 1))
    if (!isRootTurn && !isChildTurn) return
    resetIdleTimer()
    if (!event.ok) {
      emitStreamEvent(input, 'error', event.data)
      fail(new Error(readLowcodeEventError(event.data)))
      return
    }
    if (event.name === 'tool_call') {
      const call = readLowcodeToolCall(event.data)
      if (call === null) {
        fail(new Error('lowcode tool_call 事件缺少有效工具调用'))
        return
      }
      if (isRootTurn && previous?.tools.has(call.id)) return
      // 服务按待处理轮次消费结果，且每次回传都会续跑，不能拼入第一笔或逐笔盲发。
      if (pendingTurnId !== undefined && pendingTurnId !== context.turnId) {
        fail(new Error('同批工具来自不同待处理轮次，未派发，请核对原会话'))
        return
      }
      const original = toolCalls.find(item => item.id === call.id)
      if (original) {
        if (original.function.name !== call.function.name || original.function.arguments !== call.function.arguments) {
          fail(new Error('同一轮次工具调用号对应多份内容，未派发'))
        }
        return
      }
      toolCalls.push(call)
      pendingTurnId = context.turnId
      emitStreamEvent(input, 'result', event.data)
      scheduleToolCompletion()
      return
    }
    if (event.name !== 'llm-frame' || !isRootTurn) return
    const delta = readLowcodeDelta(event.data)
    if (delta !== '') {
      text += delta
      input.onDelta?.(delta)
      emitStreamEvent(input, 'delta', event.data)
    }
    if (event.event?.terminal === true) {
      emitStreamEvent(input, 'done', event.data)
      complete()
    }
  }
  const handleAbort = (): void => fail(new Error('lowcode Agent turn 已取消'))
  void connection.closed.then(() => {
    fail(new Error(`lowcode Agent SSE 连接已终止：${identity?.turnId ?? input.turn.turnId}`))
  })
  const result = new Promise<LowcodeTurnOutcome>((resolve, reject) => {
    resolveResult = resolve
    rejectResult = reject
    absoluteTimer = setTimeout(() => {
      fail(new Error(`lowcode Agent turn 总超时：${identity?.turnId ?? input.turn.turnId}`))
    }, timeouts.timeoutMs)
    resetIdleTimer()
    input.signal?.addEventListener('abort', handleAbort, { once: true })
  })
  result.catch(() => undefined)

  return {
    result,
    bind(nextIdentity, prior) {
      if (identity !== null) throw new Error('lowcode Agent collector 已绑定真实 turn')
      identity = nextIdentity
      previous = prior
      for (const event of unboundEvents.splice(0)) {
        if (settled) break
        handleEvent(event)
      }
    },
    close() {
      fail(new Error('lowcode Agent collector 已关闭'))
    },
  }
}

function retainToolBinding(
  bindings: Map<string, LowcodeToolBinding>,
  input: AiAgentStreamTurnInput,
  outcome: LowcodeTurnOutcome & Pick<LowcodeToolBinding,'prompt'>,
): void {
  if (outcome.result.toolCalls.length === 0) return
  if (outcome.result.serviceTurn === undefined) {
    throw new Error('lowcode Agent 工具调用缺少后端 pending turnId')
  }
  bindings.set(agentToolBindingKey(input, input.turn.turnId), {
    input, prompt:outcome.prompt,
    serviceTurn: outcome.result.serviceTurn,
    tools: outcome.tools,
  })
}

function readTimeouts(options: AiAgentTurnBridgeOptions): AiTurnTimeouts {
  return {
    timeoutMs: readPositiveTimeout(options.timeoutMs, AI_TURN_EVENT_TIMEOUT_MS, 'timeoutMs'),
    idleTimeoutMs: readPositiveTimeout(options.idleTimeoutMs, AI_TURN_IDLE_TIMEOUT_MS, 'idleTimeoutMs'),
  }
}

function readPositiveTimeout(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`createAiAgentTurnCallbacks.${name} 必须是正数`)
  }
  return Math.floor(value)
}

function readCurrentUserMessage(input: AiAgentStreamTurnInput): string | undefined {
  for (let index = input.messages.length - 1; index >= 0; index -= 1) {
    const message = input.messages[index]
    if (message?.role !== 'user') continue
    const content = message.content.trim()
    if (content !== '') return content
  }
  return undefined
}

function readEventContext(event: AiAgentAppSseEvent): LowcodeTurnIdentity | null {
  if (!isRecord(event.context)) return null
  const session = event.context['session']
  const turn = event.context['turn']
  if (!isRecord(session) || !isRecord(turn)) return null
  const sessionId = readText(session['sessionId'])
  const turnId = readText(turn['turnId'])
  return sessionId === undefined || turnId === undefined ? null : { sessionId, turnId }
}

function readLowcodeDelta(data: unknown): string {
  return isRecord(data) && typeof data['content'] === 'string' ? data['content'] : ''
}

function readLowcodeToolCall(data: unknown): StreamToolCall | null {
  if (!isRecord(data)) return null
  const toolCallId = readText(data['toolCallId'])
  const toolName = readText(data['toolName'])
  const toolCallJson = readText(data['toolCallJson'])
  if (toolCallId === undefined || toolName === undefined || toolCallJson === undefined) return null
  let parsed: unknown
  try {
    parsed = parseJsonValue(toolCallJson)
  } catch {
    return null
  }
  const fn = isRecord(parsed) && isRecord(parsed['function']) ? parsed['function'] : null
  if (fn === null || !isRecord(parsed) ||
    (Object.hasOwn(parsed, 'id') && readText(parsed['id']) !== toolCallId) ||
    (Object.hasOwn(fn, 'name') && readText(fn['name']) !== toolName)) return null
  const rawArguments = fn['arguments']
  return {
    id: toolCallId,
    type: 'function',
    function: {
      name: toolName,
      arguments: typeof rawArguments === 'string' ? rawArguments : JSON.stringify(rawArguments ?? {}),
    },
  }
}

function readLowcodeEventError(data: unknown): string {
  if (!isRecord(data)) return 'lowcode Agent turn 失败'
  const message = readText(data['message']) ?? 'lowcode Agent turn 失败'
  const code = readText(data['code'])
  return code === undefined ? message : `${message}（${code}）`
}

function emitStreamEvent(input: AiAgentStreamTurnInput, type: 'delta' | 'result' | 'error' | 'done', data: unknown): void {
  input.onStreamEvent?.({
    type,
    data,
    turnKey: '',
    streamKey: '',
    scope: {
      businessRegistrationId: input.scope.businessRegistrationId,
      businessInstanceId: input.scope.businessInstanceId,
      eventModuleId: 'llm',
      turnId: input.turn.turnId,
    },
  })
}

function readText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized === '' ? undefined : normalized
}

