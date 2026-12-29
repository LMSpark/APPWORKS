/**
 * @module @spark-appworks/spark-ai:agent/conversation/turn/ai-tool-receipt
 * 职责：核对已派发的前端工具结果是否出现在本人原会话，每次重查独立装配只读视图。
 * 边界：策划服务和 V1 共用会话消息，轮次键不通用。消息入库不证明后续生成或业务保存。
 * AI用途：区分回执丢失、回传冲突与仍未核实的分项，禁止依据查无记录重发。
 */
import { DataSet, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView } from '@spark-appworks/spark-data'
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import { isRecord, requestAjaxResult, sha256, type HttpClientBase } from '@spark-appworks/spark-utils'
import type { LowcodeAgentToolResult } from '../transport/lowcode-realtime-api.js'

/** 从原工具事件取原始参数。尚未产生回传正文时必须显式传 null。 */
type ToolObservation=Pick<LowcodeAgentToolResult,'toolCallId'|'toolName'> & Readonly<{
  /** 按原指令精确比对，不能从返回正文反推参数。 */
  arguments:string
  /** 未生成回传时只保留原指令定位，不能以服务已有消息认领结果。 */
  result:string|null
}>

/** 仅能从原次派发构造，重开窗口不接收手填的会话或工具身份。 */
type ReceiptInput = Readonly<{
  /** 原调用使用的正式数据空间。 */
  scenarioId: string
  /** 本次服务受理回执返回的会话号。 */
  sessionId: string
  /** 发起本轮的 Agent 登记键。 */
  agentId: string
  /** V1 服务的会话归属键，与本人会话详情的 user_id 精确核对。 */
  conversationUserId: string
  /** 实际发给服务的首条用户消息。只记录摘要，不能由后续输入代替。 */
  prompt: string
  /** 准确覆盖原回传批次，按提交次序返回结论。 */
  toolResults: readonly ToolObservation[]
}>

/** 每次核验由当前工作区重新提供读取范围。禁止沿用释放页面的 guard。 */
type ReceiptReader = Readonly<Pick<ReceiptInput,'conversationUserId'|'scenarioId'> & {
  /** 每次以当前登录客户端查询原会话。 */
  http: HttpClientBase
  /** 读取前、派发时和接收后均核对本次执行域。 */
  guard: () => void
}>

/** 回传的消息证据不携带正文、参数或持久化的操作凭据。 */
type ReceiptItem = Readonly<Pick<LowcodeAgentToolResult, 'toolCallId' | 'toolName'> & {
  /** recorded 仅确认原文，conflict 表示同号异名或异文，其余未确认。 */
  status: 'recorded' | 'conflict' | 'unconfirmed'
}>

/** 后续消息只核紧随原整组的助手输出，不能据此宣称生成完毕或业务保存成功。 */
type ReceiptEvidence = Readonly<{
  /** 本批每一项的消息状态，不含工具输入和回传正文。 */
  items: readonly ReceiptItem[]
  /** 当前指令是否由首条需求直接发起，或沿完整工具组接续。中断与查无指令分开。 */
  origin:'initial'|'continued'|'interrupted'|'missing'
  /** reply 是后续答复，tools 是下一组指令，跨用户消息或缺项均为 unknown。 */
  next: 'reply' | 'tools' | 'unknown'
  /** 从本组沿连续且完整的工具组查到非空答复，不能充当服务终态。 */
  replyObserved:boolean
}>

/** 原请求摘要只在当前登录的项目中保留，独立重开后须重新取得本人读取权。 */
export type AiToolReceiptReview = Readonly<{
  /** 只认服务受理的会话号。 */
  sessionId: string
  /** 只用于排除不属于当前服务用户的定位，仍须由服务核回原会话。 */
  matchesOwner(conversationUserId:string):boolean
  /** 只核是否登记在本次原场景和工具组，不能代替会话或蓝图授权。 */
  includesCall(scenarioId:string,toolCallId:string):boolean
  /** 仅序列化定位字段和摘要。重开时必须重新读取原消息，不得将其作为回执。 */
  serialize(): string
  /** 每次从本人会话重新取证，查询失败不可解释为没有回传。 */
  inspect: (reader: ReceiptReader) => Promise<ReceiptEvidence>
}>


type Expected = Pick<LowcodeAgentToolResult, 'toolCallId' | 'toolName'> & { argumentDigest:string; digest: string|null }
/** 原始回传和刷新重开共用的消息定位条件，无请求正文和读取能力。 */
type ReceiptTarget = Omit<ReceiptInput, 'toolResults'|'prompt'> & Readonly<{
  /** 按派发原文的 JSON 字符串核对首条用户消息。 */
  promptDigest:string
}>
type ReceiptScope = ReceiptTarget & ReceiptReader
type ReceiptRow = ReceiptItem & Pick<ReceiptEvidence,'origin'|'next'|'replyObserved'>
type Snapshot = Readonly<{ count: number; version: number | null; status: number }>
type RecordedCall = { name: string; instruction: number; arguments:string|undefined; digest?: string }
const resource = { resourceType: 'service-query', resourceId: 'ai-turn:AiToolReceipt' } as const
const limit = 500

function identifier(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value || value === '.' || value === '..') throw Error('原工具回传身份无效')
  return value
}

function snapshot(raw: unknown, target: ReceiptScope): Snapshot {
  if (!isRecord(raw) || raw['id'] !== target.sessionId || raw['agent_id'] !== target.agentId || raw['user_id'] !== target.conversationUserId) {
    throw Error('原会话、本人或 Agent 不匹配')
  }
  const count = raw['message_count'], status = raw['status'], version = raw['version'] ?? null
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1 || count > limit ||
    (status !== 1 && status !== 2 && status !== 3) ||
    (version !== null && (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0))) {
    throw Error('会话不可用或消息超出可核对范围')
  }
  return { count, status, version }
}

function present(value: unknown): boolean {
  return value !== undefined && value !== null
}

function declarations(value: unknown, all: Map<string, RecordedCall>, instruction: number): Set<string> {
  const group = new Set<string>()
  if (value === null || value === undefined) return group
  if (typeof value !== 'string') throw Error('原会话工具声明无效')
  const calls = parseJsonValue(value)
  if (!Array.isArray(calls)) throw Error('原会话工具声明不是列表')
  for (const call of calls) {
    if (!isRecord(call) || call['type'] !== 'function' || !isRecord(call['function'])) throw Error('原工具调用无效')
    const id = identifier(call['id'])
    if (all.has(id)) throw Error('原会话工具调用号重复')
    group.add(id)
    const args=call['function']['arguments']
    all.set(id,{instruction,name:identifier(call['function']['name']),
      arguments:typeof args==='string'?args:isRecord(args)?JSON.stringify(args):undefined})
  }
  return group
}

/** 只允许同一条 assistant 指令后紧随的工具消息，不跨下一条指令配对。 */
async function recordedCalls(raw: unknown, target: ReceiptTarget, count: number) {
  const {sessionId,promptDigest}=target
  if (!Array.isArray(raw) || raw.length !== count) throw Error('原会话消息未读全')
  const first = isRecord(raw[0]) && raw[0]['role']==='system' ? 1 : 0
  const prompt:unknown = raw[first]
  if (!isRecord(prompt) || prompt['role']!=='user' || typeof prompt['content']!=='string' ||
    await sha256(JSON.stringify(prompt['content']))!==promptDigest) throw Error('原会话发起消息不符')
  let boundary=count
  const ids = new Set<string>()
  const calls = new Map<string, RecordedCall>()
  let group = new Set<string>()
  let instruction: number | undefined
  const following = new Map<number,number|'reply'>()
  for (const [index, message] of raw.entries()) {
    if (!isRecord(message) || message['conversationId'] !== sessionId || message['seq'] !== index + 1 ||
      present(message['turnId']) || present(message['subtaskId'])) throw Error('原会话消息来源或顺序异常')
    const id = message['id']
    const key = typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? String(id) : identifier(id)
    if (!/^[1-9]\d{0,18}$/.test(key) || (key.length === 19 && key > '9223372036854775807')) throw Error('会话消息编号无效')
    if (ids.has(key)) throw Error('原会话消息重复')
    ids.add(key)
    const role = message['role']
    if (index>first && (role==='user' || role==='system')) boundary=Math.min(boundary,index)
    if (role !== 'assistant' && present(message['toolCalls'])) throw Error('非助手消息带有工具指令')
    if (role === 'tool') {
      const callId = identifier(message['toolCallId'])
      const call = calls.get(callId), content = message['content']
      if (!call || !group.delete(callId) || typeof content !== 'string') throw Error('工具消息重复或不属于本次指令')
      call.digest = await sha256(JSON.stringify(content))
    } else {
      if (present(message['toolCallId']) || (role !== 'assistant' && role !== 'user' && role !== 'system')) throw Error('会话消息角色不符')
      const completed = group.size === 0 ? instruction : undefined
      group = declarations(message['toolCalls'], calls, index)
      if (completed !== undefined && role === 'assistant') {
        if (group.size) following.set(completed, index)
        else if (!present(message['toolCalls']) && typeof message['content'] === 'string' && message['content'].trim()) {
          following.set(completed, 'reply')
        }
      }
      instruction = group.size ? index : undefined
    }
  }
  // 后到的工具结果可以独立核对。只有从原需求连续到达的指令，才能继续认领后续答复。
  const origin=(index:number|undefined):ReceiptEvidence['origin']=>{
    if (index===undefined) return 'missing'
    if (index===first+1) return 'initial'
    let cursor:number|'reply'|undefined=first+1
    while(typeof cursor==='number' && cursor<index) cursor=following.get(cursor)
    return cursor===index?'continued':'interrupted'
  }
  return { calls, following, boundary, origin }
}

async function readSnapshot(scope: ReceiptScope, expected: readonly Expected[]): Promise<ReceiptRow[]> {
  const sessionId = encodeURIComponent(scope.sessionId)
  const get = async (resourceName: 'conversation' | 'messages') => {
    scope.guard()
    const result = await requestAjaxResult(scope.http, {
      ...(resourceName === 'messages'
        ? { url: `/api/ai/v1/conversations/${sessionId}/messages`, params: { limit } }
        : { url: `/api/ai/v1/conversations/${sessionId}` }),
      method: 'GET', retry: 0, cache: false, meta: { rawEnvelope: true },
      onTransportAttempt: started => { if (started) scope.guard() },
    }, { preserveHttpError: true, ...(resourceName === 'messages'
      ? {parseText:(raw:string)=>parseJsonValue(raw,{unsafeInteger:'string'})} : {}) })
    scope.guard()
    return result
  }
  const before = snapshot(await get('conversation'), scope)
  const { calls, following, boundary, origin:locate } = await recordedCalls(await get('messages'), scope, before.count)
  const after = snapshot(await get('conversation'), scope)
  if (before.count !== after.count || before.status !== after.status || before.version !== after.version) throw Error('原会话核验期间发生变化')
  let instruction: number | undefined
  const items = await Promise.all(expected.map(async ({ toolCallId, toolName, argumentDigest, digest }): Promise<ReceiptItem> => {
    const call = calls.get(toolCallId)
    if (!call) return { toolCallId, toolName, status: 'unconfirmed' }
    if (call.instruction>=boundary) throw Error('原调用属于另一条用户消息')
    instruction ??= call.instruction
    if (instruction !== call.instruction) throw Error('同批工具分属不同的助手指令')
    if (call.name !== toolName) return { toolCallId, toolName, status: 'conflict' }
    if (call.arguments===undefined) return {toolCallId,toolName,status:'unconfirmed'}
    if (await sha256(JSON.stringify(call.arguments))!==argumentDigest) return {toolCallId,toolName,status:'conflict'}
    if (digest===null || call.digest === undefined) return { toolCallId, toolName, status: 'unconfirmed' }
    return { toolCallId, toolName, status: call.digest === digest ? 'recorded' : 'conflict' }
  }))
  scope.guard()
  // 只沿本次助手指令后连续的整组结果前进。缺项、下一条用户消息或错误指令都切断链路。
  const origin=locate(instruction)
  const step = instruction !== undefined && origin!=='interrupted' && items.every(item=>item.status==='recorded') ? following.get(instruction) : undefined
  const next = step==='reply'?'reply':typeof step==='number'?'tools':'unknown'
  let cursor=step
  while(typeof cursor==='number')cursor=following.get(cursor)
  return items.map(item => ({ ...item, origin,next,replyObserved:cursor==='reply' }))
}

async function inspect(scope: ReceiptScope, expected: readonly Expected[]): Promise<ReceiptEvidence> {
  scope.guard()
  const dataSet = DataSet.fromJson({ scenarioId: scope.scenarioId, tables: {} })
  try {
    const view = ensureDataSetResourceView({
      dataSet, tableName: 'AiToolReceipt', resource,
      columns: [{ name: 'toolCallId', primary: true }, { name: 'toolName' }, { name: 'status' }, {name:'origin'}, { name: 'next' }, {name:'replyObserved'}]
    })
    view.queryConfig = { ...view.queryConfig, pagination: 'none', cacheType: 'none' }
    bindDataSetReadonlyCommandQuery(view, { resource, guard: scope.guard, loadRows: () => readSnapshot(scope, expected) })
    const read = await view.requestRefresh({ defer: false })
    scope.guard()
    if (read.refreshStatus !== 'read' || view.loadingError || view.rows.length !== expected.length) throw Error('原工具消息未核实')
    const origin=view.rows[0]?.['origin']
    if(origin!=='initial'&&origin!=='continued'&&origin!=='interrupted'&&origin!=='missing')throw Error('原工具指令来源未核实')
    const next = view.rows[0]?.['next'],replyObserved=view.rows[0]?.['replyObserved']
    if(typeof replyObserved!=='boolean')throw Error('原指令答复状态未核实')
    if (next !== 'reply' && next !== 'tools' && next !== 'unknown') throw Error('原指令后续消息未核实')
    const items = view.rows.map((row, index): ReceiptItem => {
      const original = expected[index], status = row['status']
      if (row['origin']!==origin || row['replyObserved']!==replyObserved || row['next'] !== next || !original || row['toolCallId'] !== original.toolCallId || row['toolName'] !== original.toolName ||
        (status !== 'unconfirmed' && status !== 'recorded' && status !== 'conflict')) throw Error('原工具分项不匹配')
      return Object.freeze({ toolCallId: original.toolCallId, toolName: original.toolName, status })
    })
    return Object.freeze({ items: Object.freeze(items), origin,next,replyObserved })
  } finally { dataSet.destroy() }
}

function makeReview(target:ReceiptTarget,expected:readonly Expected[]):AiToolReceiptReview {
  if(expected.some(item=>(item.digest===null)!==(expected[0]?.digest===null)))throw Error('同组工具不能混合准备与回传状态')
  const pointer=JSON.stringify({...target,expected})
  return Object.freeze({
    sessionId:target.sessionId,
    matchesOwner:(conversationUserId:string)=>conversationUserId===target.conversationUserId,
    includesCall:(scenarioId:string,callId:string)=>target.scenarioId===scenarioId&&expected.some(item=>item.toolCallId===callId),
    serialize:()=>pointer,
    async inspect(reader: ReceiptReader) {
      if (reader.conversationUserId !== target.conversationUserId || reader.scenarioId !== target.scenarioId) throw Error('原本人或策划场景已变化')
      return inspect({ ...target, guard: reader.guard, http: reader.http }, expected)
    },
  })
}

function readDigest(value:unknown):string {
  if (typeof value!=='string' || !/^[0-9a-f]{64}$/.test(value)) throw Error('原消息摘要不完整')
  return value
}

/** 重建一次只读入口。外部定位信息不可信，不接受正文、授权、上次结论或派发参数。 */
export function restoreAiToolReceipt(pointer:string):AiToolReceiptReview {
  const data=parseJsonValue(pointer)
  if (!isRecord(data) || Object.keys(data).length!==6 || !Array.isArray(data['expected']) ||
    !data['expected'].length || data['expected'].length>limit) throw Error('原回传定位不完整')
  const target={sessionId:identifier(data['sessionId']),agentId:identifier(data['agentId']),conversationUserId:identifier(data['conversationUserId']),
    scenarioId:identifier(data['scenarioId']),promptDigest:readDigest(data['promptDigest'])}
  const seen=new Set<string>()
  const expected=data['expected'].map((value:unknown)=>{
    if (!isRecord(value) || Object.keys(value).length!==4) throw Error('原回传分项不完整')
    const toolCallId=identifier(value['toolCallId'])
    if (seen.has(toolCallId)) throw Error('工具调用号重复')
    seen.add(toolCallId)
    return {toolCallId,toolName:identifier(value['toolName']),argumentDigest:readDigest(value['argumentDigest']),
      digest:value['digest']===null?null:readDigest(value['digest'])}
  })
  return makeReview(target,expected)
}

/** 捕获本次回传的身份和内容摘要。只有显式 inspect 才读服务，永不重发。 */
export async function prepareAiToolReceipt(input: ReceiptInput): Promise<AiToolReceiptReview> {
  const { toolResults, sessionId, agentId, conversationUserId, scenarioId, prompt } = input
  const scope = { sessionId, agentId, conversationUserId, scenarioId }
  for (const value of [scope.scenarioId, scope.conversationUserId, scope.agentId, scope.sessionId]) identifier(value)
  const seen = new Set<string>()
  if (!toolResults.length || toolResults.length>limit || typeof prompt!=='string' || !prompt.trim()) throw Error('原回传缺少发起消息或工具结果')
  const expected = await Promise.all(toolResults.map(async ({ toolCallId, toolName, arguments:args, result }) => {
    if (seen.has(identifier(toolCallId)) || typeof args!=='string' || (result!==null&&typeof result !== 'string')) throw Error('原回传内容无效或调用号重复')
    seen.add(toolCallId)
    return { toolCallId, toolName: identifier(toolName), argumentDigest:await sha256(JSON.stringify(args)),
      digest: result===null?null:await sha256(JSON.stringify(result)) }
  }))
  return makeReview({...scope,promptDigest:await sha256(JSON.stringify(prompt))},expected)
}
