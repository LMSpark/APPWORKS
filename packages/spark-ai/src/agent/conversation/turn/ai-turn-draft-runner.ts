/**
 * @module @spark-appworks/spark-ai:agent/conversation/turn/ai-turn-draft-runner
 * 职责：在同一 DataSet 的 AiTurnResource 四个语义 DataView 上，按“核 Agent→暂存创建命令→saveChanges→读回轮次终态”取得一次 assistantDraft 文本。
 * 边界：只经 DataView/DataSet 提交与查询，不直连 HTTP；不解析草稿、不写业务数据。创建回执未知时保留原命令，不重放；取消只发正式取消命令，不代表已停止。
 * AI用途：页面需要“AI 生成 → 严格校验 → 预览 → 用户确认后写入”而非批量追加候选行时，用本运行器取得草稿，再由页面领域解析与确认。
 */
import type {DataSet} from '@spark-appworks/spark-data'

import {selectedView} from '../../data-resource-shared.js'
import {turnStatus,type AiTurnResource} from './ai-turn-resource.js'

const TERMINAL = new Set(['COMPLETED', 'FAILED', 'CANCELLED'])
const MAX_MESSAGE = 100000
const TOOL_STATES=['WAITING_APPROVAL','WAITING_CLIENT','APPROVED','RUNNING','SUCCESS','ERROR','REJECTED','CANCELLED'] as const

/** 构造输入：已在 dataSet 上装配的 AiTurnResource 与正式 Agent。 */
export type AiTurnDraftRunnerInput = Readonly<{
  /** 拥有四个轮次视图的当前运行 DataSet。 */
  dataSet: DataSet
  /** 同一 dataSet 上已装配的轮次资源。 */
  turnResource: AiTurnResource
  /** 当前租户配置的正式 Agent ID；每次运行前在 Agent 目录中核对。 */
  agentId: string
  /** 两次轮次状态读回间隔（毫秒），默认 1000。 */
  pollIntervalMs?: number
  /** 最长等待终态时间（毫秒），默认 180000。超时保留原轮次供只读复查。 */
  timeoutMs?: number
}>

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('AI生成已取消')); return }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(timer); reject(new Error('AI生成已取消')) }
    signal?.addEventListener('abort', onAbort, {once: true})
  })
}

/** 正式创建回执确定的 V1 草稿身份。不能接受其他会话渠道的同名操作。 */
type DraftTarget = Readonly<{
  /** 当前 Agent 目录中的原 Agent。 */
  agentId: string
  /** 由创建回执确认的原会话。 */
  conversationId: string
  /** 服务已受理的原轮次。 */
  turnId: string
}>

/** 单实例串行；一次 run 对应一个正式轮次。 */
export class AiTurnDraftRunner {
  readonly #dataSet: DataSet
  readonly #turns: AiTurnResource
  readonly #agentId: string
  readonly #interval: number
  readonly #timeout: number
  #busy = false
  #pending: DraftTarget | undefined

  /** 仅在已有创建回执、终态读取中断时允许复查。不会提供未确认创建的重放入口。 */
  public get pendingRead(): DraftTarget | undefined {return this.#busy ? undefined : this.#pending}

  /** 校验轮次视图属于 dataSet 且 Agent 非空；不发请求。 */
  public constructor(input: AiTurnDraftRunnerInput) {
    if (!input.agentId.trim()) throw new Error('AI生成缺少正式Agent ID')
    const views = [input.turnResource.agents, input.turnResource.tools, input.turnResource.requests, input.turnResource.turns, input.turnResource.cancellations]
    if (input.dataSet.destroyed || views.some(view => input.dataSet.getView(view.tableName, view.viewId) !== view)) {
      throw new Error('AiTurnResource必须复用当前DataSet中的五个正式轮次视图')
    }
    this.#dataSet = input.dataSet
    this.#turns = input.turnResource
    this.#agentId = input.agentId
    this.#interval = input.pollIntervalMs ?? 1000
    this.#timeout = input.timeoutMs ?? 180000
  }

  /** 是否正在运行一个轮次。 */
  public get busy(): boolean { return this.#busy }

  /** 是否有结果未知、保留原捕获的创建或取消命令。 */
  public get hasUnconfirmedSave(): boolean { return this.#turns.requests.hasUnconfirmedSave || this.#turns.cancellations.hasUnconfirmedSave }

  /**
   * 创建一个轮次并等待终态，返回完成的 assistantDraft 原文。
   * @param message 发送给 Agent 的完整用户消息（≤100000 字符）。
   * @param signal 创建提交前中止时仅丢弃本次本地草稿，提交后仅对已知轮次发正式取消命令。
   * @throws 轮次 FAILED/CANCELLED、草稿为空、超时、未知回执或作用域失效。
   */
  public async run(message: string, signal?: AbortSignal): Promise<string> {
    if (this.#busy) throw new Error('AI生成正在进行')
    if (this.hasUnconfirmedSave) throw new Error('上一轮AI命令结果待核验，原请求已保留且不会重发')
    if (!message.trim()) throw new Error('AI生成消息不能为空')
    if (message.length > MAX_MESSAGE) throw new Error('AI生成消息不能超过100000字符')
    this.#busy = true
    this.#pending = undefined
    let turnId: string | undefined
    try {
      await this.#turns.agents.refresh()
      if (!this.#turns.agents.rows.some(row => row['id'] === this.#agentId)) throw new Error('当前租户的正式Agent目录不包含已配置Agent')
      if (signal?.aborted) throw new Error('AI生成已取消')
      await this.#turns.requests.refresh()
      if (signal?.aborted) throw new Error('AI生成已取消')
      const staged = await this.#turns.requests.addRow({agentId: this.#agentId, message})
      const key: unknown = Reflect.get(staged, 'idempotencyKey')
      if (typeof key !== 'string' || !key) throw new Error('AI轮次创建未返回本地命令身份')
      if (signal?.aborted) {
        this.#turns.requests.discardPendingChanges([key])
        throw new Error('AI生成已取消')
      }
      const saved = await this.#dataSet.saveChanges(selectedView(this.#turns.requests))
      if (!saved.success) throw saved.error ?? new Error(saved.message ?? 'AI轮次创建命令未确认')
      const request = this.#turns.requests.rows.find(row => row['idempotencyKey'] === key)
      if (typeof request?.['turnId'] !== 'string' || !request['turnId']) throw new Error('AI轮次创建未返回正式turnId')
      turnId = request['turnId']
      const conversationId = request['conversationId']
      if (typeof conversationId !== 'string' || !conversationId.trim()) throw new Error('AI轮次创建未返回原会话')
      this.#pending = Object.freeze({turnId,conversationId,agentId:this.#agentId})
      const result = await this.readDraft(this.#pending,signal)
      return result.draft
    } catch (error) {
      if (turnId !== undefined && signal?.aborted) {
        this.#pending = undefined
        try { await this.cancel(turnId) } catch (cancelError) {
          throw new Error(`${error instanceof Error ? error.message : String(error)}；取消命令未确认：${cancelError instanceof Error ? cancelError.message : String(cancelError)}`, {cause: error})
        }
      }
      throw error
    } finally { this.#busy = false }
  }

  /** 串行复查同一回执，只读状态。终止复查不取消已受理的服务任务。 */
  public async resume(target: DraftTarget, signal?: AbortSignal) {
    if (this.#busy || this.hasUnconfirmedSave || !this.#pending || this.#pending !== target || this.#dataSet.destroyed) {
      throw Error('原轮次不可复查')
    }
    this.#busy = true
    try {
      signal?.throwIfAborted()
      await this.#turns.agents.refresh()
      if (this.#turns.agents.loadingError || !this.#turns.agents.rows.some(row=>row['id']===target.agentId)) throw Error('原 Agent 已不可用')
      return await this.readDraft(target,signal)
    } finally {this.#busy=false}
  }

  /** 独立实例可按 V1 创建回执读取本人工具分项。只交状态，不恢复指令、执行权限或自动应用草稿。 */
  public async inspectTools(receipt: Pick<DraftTarget,'turnId'|'conversationId'>,signal:AbortSignal) {
    const {turnId,conversationId}=receipt
    if (this.#busy || this.hasUnconfirmedSave || this.#dataSet.destroyed || !turnId.trim() || !conversationId.trim() ||
      turnId!==turnId.trim() || conversationId!==conversationId.trim()) throw Error('无法核对原会话和轮次')
    this.#busy=true
    try {
      signal.throwIfAborted()
      const {agents,turns,tools}=this.#turns
      await agents.refresh()
      signal.throwIfAborted()
      const agent=agents.rows.find(row=>row['id']===this.#agentId)
      if (agents.loadingError || !agent) throw Error('原 Agent 已不可用')
      const check=agents.captureReadRow(agent,['id'])
      const readStatus=async()=>{
        check()
        signal.throwIfAborted()
        turns.queryContext={turnId}
        const result=await turns.requestRefresh({defer:false})
        signal.throwIfAborted()
        const row=turns.rows[0]
        if (result.refreshStatus!=='read' || turns.loadingError || turns.rows.length!==1 ||
            row?.['id']!==turnId || row['conversationId']!==conversationId || row['agentId']!==this.#agentId) throw Error('原会话、轮次或 Agent 不符')
        turns.captureReadRow(row,['id','conversationId','agentId','status'])()
        return turnStatus(row['status'])
      }
      const status=await readStatus()
      const read=async()=>{
        check()
        signal.throwIfAborted()
        tools.queryContext={turnId,conversationId}
        const result=await tools.requestRefresh({defer:false})
        signal.throwIfAborted()
        if (result.refreshStatus!=='read' || tools.loadingError) throw tools.loadingError ?? result.error ?? Error('无法核对工具分项')
        tools.captureReadResult()()
        return tools.rows.map(row=>{
          tools.captureReadRow(row,['turnId','conversationId','toolCallId','toolName','status'])()
          const toolCallId=row['toolCallId'],toolName=row['toolName']
          const state=TOOL_STATES.find(value=>value===row['status'])
          if (row['turnId']!==turnId || row['conversationId']!==conversationId || !state ||
            typeof toolCallId!=='string' || typeof toolName!=='string') throw Error('工具分项不可核对')
          const pending=state==='WAITING_APPROVAL'||state==='WAITING_CLIENT'||state==='RUNNING'||state==='APPROVED'
          return Object.freeze({toolCallId,toolName,state,pending})
        })
      }
      const items=await read()
      if (JSON.stringify(items)!==JSON.stringify(await read()) || await readStatus()!==status) throw Error('原轮次或工具状态已变化，请重新核对')
      check()
      return Object.freeze({turnId,conversationId,agentId:this.#agentId,status,items:Object.freeze(items),replayAllowed:false} as const)
    } finally {this.#busy=false}
  }

  private async readDraft(target: DraftTarget, signal?: AbortSignal) {
    const {turnId,conversationId,agentId} = target
    const deadline = Date.now() + this.#timeout
    const view = this.#turns.turns
    for (;;) {
      if (signal?.aborted) throw new Error('AI生成已取消')
      view.queryContext = {turnId}
      const read = await view.requestRefresh({defer:false})
      if (signal?.aborted) throw new Error('AI生成已取消')
      if (read.refreshStatus!=='read' || view.loadingError) throw view.loadingError ?? read.error ?? Error('原轮次读取中断')
      const turn = view.rows[0]
      if (!turn || view.rows.length!==1 || turn['id']!==turnId || view.queryContext['turnId']!==turnId
        || turn['agentId']!==agentId || turn['conversationId']!==conversationId || this.#pending!==target) {
        throw new Error('AI轮次结果与当前Agent或会话身份不匹配')
      }
      view.captureReadRow(turn,['id','agentId','conversationId','status','assistantDraft','errorMessage'])()
      const status = turnStatus(turn['status'])
      if (status==='WAITING_APPROVAL' || status==='WAITING_CLIENT_TOOL') {
        throw Error(`原轮次等待${status==='WAITING_APPROVAL'?'工具审批':'客户端结果'}，可核对工具分项。会话 ${conversationId}，轮次 ${turnId}`)
      }
      if (TERMINAL.has(status)) {
        this.#pending = undefined
        if (status!=='COMPLETED') throw new Error(typeof turn['errorMessage']==='string' && turn['errorMessage'] ? turn['errorMessage'] : `AI轮次已结束: ${status}`)
        const draft = turn['assistantDraft']
        if (typeof draft!=='string' || !draft.trim()) throw new Error('AI轮次完成但没有返回内容')
        return Object.freeze({...target,status,draft} as const)
      }
      if (Date.now() >= deadline) throw new Error('AI生成超时，请复查原轮次')
      await wait(this.#interval,signal)
    }
  }

  private async cancel(turnId: string): Promise<void> {
    await this.#turns.cancellations.refresh()
    await this.#turns.cancellations.addRow({turnId})
    const saved = await this.#dataSet.saveChanges(selectedView(this.#turns.cancellations))
    if (!saved.success) throw saved.error ?? new Error(saved.message ?? 'AI轮次取消命令未确认')
  }
}
