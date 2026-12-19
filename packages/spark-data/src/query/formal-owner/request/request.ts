/**
 * @module @spark-appworks/spark-data:query/formal-owner/request/request
 * 职责：执行原始 SPARK 查询与同场景批量保存。
 * 边界：请求前后检查 scope 与代次，保存依据实际动作回执确认。
 * AI用途：使用原封包和上下文组装统一 CRUD 请求。
 */
import { isRecord, type HttpClientBase } from '@spark-appworks/spark-utils'
import type { DataSpaceQueryIdentity, DataSpaceQueryOptions, DataSpaceRequestScope } from '../../formal-table-contract'
import type { DataSpaceQueryContext } from '../query/query-context'
import { DataSpaceQueryTable } from '../query/query-table'
import { DataSpaceRequestConfig } from './request-config'
import { requireDataSpaceMutationInput, failDataSpaceMutationWithoutEffect } from '../save/save-guard'
import { readDataSpaceSaveReceipt } from '../save/save-result'
import {DataSpaceApiError} from './request-error'

export {DataSpaceApiError} from './request-error'

/**
 * 保存结果无法确认：已尝试发送、传输未提供观测、响应后执行域失效或回执与提交不一致。
 * 服务端明确拒绝不属于此类；调用方不得重放写入，只能按主键回读核验。
 */
export class DataSpaceSaveUnconfirmedError extends Error {
  /** 保存原派发异常，供调用方识别待核验结果，避免直接重发。 */
  public constructor(message: string, cause: unknown) {
    super(`SPARK_SAVE_UNCONFIRMED: ${message}: ${cause instanceof Error ? cause.message : String(cause)}`, {cause})
    this.name = 'DataSpaceSaveUnconfirmedError'
  }
}

/** 实际 HTTP 通道及请求 scope 读取器，供请求前后核对执行域。 */
type DataSpaceRequestOptions = Readonly<{
  http: HttpClientBase
  readScope: () => DataSpaceRequestScope
}>
/** 模型查询表、执行选项与可选取消信号的请求命令。 */
type DataSpaceRequestQueryCommand = Readonly<{
  table: DataSpaceQueryTable
  options: DataSpaceQueryOptions
  config?: DataSpaceRequestConfig
  signal?: AbortSignal
  /** 原查询调用的检查，在封包完成和实际传输前复核。 */
  assertQueryCurrent?: () => void
  /** 仅一次性模型命令使用，准备阶段和进入实际传输前分别通知。 */
  onCommandAttempt?: (started: boolean) => void
}>
type DataSpaceRequestCapture = Readonly<{ token: string; generation: number; signal?: AbortSignal }>
/** 单模型候选变更及其原查询上下文；身份必须与上下文一致。 */
type DataSpaceRequestSaveChange = Readonly<{
  identity: DataSpaceQueryIdentity
  context: DataSpaceQueryContext
  changes: Parameters<DataSpaceQueryContext['buildSaveRequest']>[0]
  recovery?: ReturnType<DataSpaceQueryContext['captureSaveRecovery']>
}>
/** 同场景且模型不重复的批量保存目标；无实际变更不能提交。 */
type DataSpaceRequestSaveCommand = Readonly<{
  changes: readonly DataSpaceRequestSaveChange[]
  config?: DataSpaceRequestConfig
  signal?: AbortSignal
  assertDispatchCurrent?: () => void
  assertNewWriteCurrent?: () => void
}>
/** 逐模型实际动作回执及新基线，不以 HTTP 成功代替保存确认。 */
type DataSpaceRequestSaveResult = Array<ReturnType<DataSpaceQueryContext['acceptSaveReceipt']>>

function decodeEnvelope(input: unknown, operation: '查询' | '保存' = '查询'): unknown {
  let decoded = input
  for (let depth = 0; depth < 3 && typeof decoded === 'string'; depth += 1) {
    try { decoded = JSON.parse(decoded) } catch { break }
  }
  if (isRecord(decoded)) {
    if(operation==='查询')assertEnvelopeCode(decoded, operation)
    // GetData wraps the resource's own AjaxResult in Result.data; its failure code must not read as empty data.
    const result = decoded['Result'] ?? decoded['result']
    const nested = isRecord(result) ? result['data'] : undefined
    if(operation==='查询'&&isRecord(nested))assertEnvelopeCode(nested, operation)
  }
  return decoded
}

function assertEnvelopeCode(decoded: Readonly<Record<string, unknown>>, operation: '查询' | '保存'): void {
  const code = decoded['code'] ?? decoded['Code'] ?? decoded['status'] ?? decoded['Status']
  const successCodes = operation === '保存' ? ['0', '200', 'success'] : ['0', '200']
  if (code !== undefined && !successCodes.includes(String(code).toLowerCase())) {
    const message = decoded['message'] ?? decoded['Message'] ?? decoded['msg'] ?? decoded['error'] ?? decoded['repMsg']
    const numericCode = Number(code)
    throw new DataSpaceApiError(Number.isFinite(numericCode) ? numericCode : 0,
      typeof message === 'string' && message.trim() ? message : `SPARK ${operation}请求失败`)
  }
}

/** 拥有请求执行与失效代次；保留完整 SPARK 封包供原查询结果/权限算法消费。 */
export class DataSpaceRequest {
  readonly #http: HttpClientBase
  readonly #readScope: () => DataSpaceRequestScope
  #generation = 0
  #disposed = false

  /** 持有 HTTP 与 scope 读取器；失效代次由此请求对象管理。 */
  public constructor(options: DataSpaceRequestOptions) {
    this.#http = options.http
    this.#readScope = options.readScope
  }

  public invalidate(): void { this.#generation += 1 }

  public dispose(): void {
    this.#disposed = true
    this.invalidate()
  }

  public async query(command: DataSpaceRequestQueryCommand): Promise<unknown> {
    const scope = this.#readScope()
    if (!scope.token.trim()) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 请求层未提供有效 scope token')
    const captured: DataSpaceRequestCapture = { token: scope.token, generation: this.#generation,
      ...(command.signal === undefined ? {} : { signal: command.signal }) }
    this.assertCurrent(captured)
    const scenarioId = command.table.identity.scenarioId
    const config = command.config ?? DataSpaceRequestConfig.resolveQuery()
    const headers = config.mergeHeaders(this.scenarioHeaders(scope, scenarioId))
    const data = command.table.buildRequest(command.options)
    this.assertCurrent(captured)
    command.assertQueryCurrent?.()
    try {
      const response = await this.#http.request<unknown>({
        ...config.endpoint, method: 'POST', data, headers,
        ...(config.timeout === undefined ? {} : {timeout: config.timeout}),
        retry: 0, cache: false, meta: { rawEnvelope: true },
        ...(command.onCommandAttempt ? {onTransportAttempt: command.onCommandAttempt}
          : command.assertQueryCurrent ? {onTransportAttempt(started) {
          if (started) command.assertQueryCurrent?.()
        }} : {}),
        ...(command.signal === undefined ? {} : { signal: command.signal }),
      })
      this.assertCurrent(captured)
      return decodeEnvelope(response)
    } finally {
      this.assertCurrent(captured)
    }
  }

  /** 同场景多模型只发送一次；核对实际动作行，尚不确认本地 dirty 状态。 */
  public async save(command: DataSpaceRequestSaveCommand): Promise<DataSpaceRequestSaveResult> {
    const scope = this.#readScope()
    if (!scope.token.trim()) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 请求层未提供有效 scope token')
    const captured: DataSpaceRequestCapture = { token: scope.token, generation: this.#generation,
      ...(command.signal === undefined ? {} : { signal: command.signal }) }
    this.assertCurrent(captured)
    requireDataSpaceMutationInput('保存', command.changes.length)
    const targets = command.changes.map(change => ({ ...change, identity: new DataSpaceQueryTable(change.identity).identity }))
    const first = targets[0]
    if (first === undefined) throw new Error('SPARK API 保存至少需要一组变更')
    const scenarioId = first.identity.scenarioId
    for (const target of targets) {
      if (target.identity.scenarioId !== scenarioId) throw new Error('SPARK API 不允许跨数据空间批量保存')
      target.context.assertIdentity(target.identity)
      requireDataSpaceMutationInput('保存', (target.changes.added?.length ?? 0) + (target.changes.changed?.length ?? 0)
        + (target.changes.deleted?.length ?? 0), target.identity.metaName)
    }
    const prepared = targets.map(target => {
      const changes = target.context.prepareSaveChanges(structuredClone(target.changes))
      return {...target, changes, recovery: target.context.captureSaveRecovery(changes, target.recovery)}
    })
    const ineffective = prepared.find(target => (target.changes.added?.length ?? 0)
      + (target.changes.changed?.length ?? 0) + (target.changes.deleted?.length ?? 0) === 0)
    if (ineffective !== undefined) failDataSpaceMutationWithoutEffect('保存', ineffective.identity.metaName)
    // 同模型的不同视图保留各自原查询基线和回执；按正式主键拒绝跨组重复操作。
    const updateCounts = new Map<string, number>()
    const records = new Map<string, Set<string>>()
    for (const target of prepared) {
      const model = target.identity.metaName
      updateCounts.set(model, (updateCounts.get(model) ?? 0) + (target.changes.changed?.length ?? 0))
      const previous = records.get(model) ?? new Set<string>()
      for (const row of [...target.changes.added ?? [], ...target.changes.changed ?? [], ...target.changes.deleted ?? []]) {
        const value = target.context.rowKey(row)
        const key = value === undefined || value === null ? '' : String(value).trim()
        if (key === '') continue // 无主键的新增由原上下文及后端分配正式身份。
        if (previous.has(key)) throw new Error(`SPARK API 同一批保存记录重复: ${target.identity.metaName}`)
        previous.add(key)
      }
      records.set(target.identity.metaName, previous)
    }
    const groups = prepared.map(target => target.context.buildSaveRequest(target.changes))
    // 保留完整候选差异，正式派发前按原查询的实际修改字段整批校验。
    for (const {context, changes} of prepared) {
      for (const row of changes.changed ?? []) {
        const key = context.rowKey(row)
        if (Object.keys(row).some(field => field !== context.resultPrimaryKey && context.fieldAccess(key, field).write !== 'allowed')) {
          throw new Error('SPARK_UPDATE_DENIED: 原查询未授权修改目标字段')
        }
      }
    }
    for (const group of groups) requireDataSpaceMutationInput('保存', group.length)
    const data = groups.flat()
    const config = command.config ?? DataSpaceRequestConfig.resolveSave([])
    const headers = config.mergeHeaders(this.scenarioHeaders(scope, scenarioId))
    this.assertCurrent(captured)
    const {assertDispatchCurrent, assertNewWriteCurrent} = command
    assertDispatchCurrent?.()
    assertNewWriteCurrent?.()
    // 缺少传输观测时保守核验。只有观察到请求在进入适配器前停止，才确认本次未发送。
    const transport: {attempted?: boolean} = {}
    let response: unknown
    try {
      response = await this.#http.request<unknown>({
        ...config.endpoint, method: 'POST', data, headers,
        ...(config.timeout === undefined ? {} : {timeout: config.timeout}),
        retry: 0, cache: false, meta: { rawEnvelope: true },
        onTransportAttempt: started => {
          transport.attempted ??= false
          if (!started) return
          assertDispatchCurrent?.()
          assertNewWriteCurrent?.()
          this.assertCurrent(captured)
          for (const target of targets) target.context.assertIdentity(target.identity)
          transport.attempted = true
        },
        ...(command.signal === undefined ? {} : { signal: command.signal }),
      })
      // 已有响应时，随后执行域失效应转入原提交核验。
      transport.attempted = true
      this.assertCurrent(captured)
    } catch (cause) {
      if (transport.attempted === false) throw cause
      const message = transport.attempted ? '保存请求已发出但未取得可确认的响应' : '未取得可确认的保存响应'
      throw new DataSpaceSaveUnconfirmedError(message, cause)
    }
    try {
      const decoded = decodeEnvelope(response, '保存')
      const receipts = readDataSpaceSaveReceipt(decoded, groups)
      const accepted = prepared.map((target, index) => {
        const receipt = receipts[index]
        if (receipt === undefined) throw new Error('SPARK 保存缺少模型回执')
        return target.context.acceptSaveReceipt({ requested: target.changes, receipt,
          requireUpdateKey: updateCounts.get(target.identity.metaName) !== 1 })
      })
      this.assertCurrent(captured)
      targets.forEach(target => target.context.assertIdentity(target.identity))
      return accepted
    } catch (cause) {
      // A non-zero AjaxResult code is a definitive rejection. Preserve it so
      // callers can leave the draft editable; only ambiguous/malformed
      // responses require an original-attempt verification flow.
      if (isRecord(cause) && typeof cause['code'] === 'number' && cause['code'] !== 0) throw cause
      throw new DataSpaceSaveUnconfirmedError('服务端已返回但保存结果无法确认', cause)
    }
  }

  private scenarioHeaders(scope: DataSpaceRequestScope, scenarioId: string): Record<string, string> {
    const headers: Record<string, string> = {}
    for (const [key, value] of Object.entries(scope.headers)) {
      if (key.toLowerCase() === 'x-formkey') {
        if (value !== scenarioId) throw new Error('请求 scenario header 与模型场景不一致')
      } else headers[key] = value
    }
    headers['x-FormKey'] = scenarioId
    return headers
  }

  private assertCurrent(captured: DataSpaceRequestCapture): void {
    captured.signal?.throwIfAborted()
    if (this.#disposed || this.#generation !== captured.generation || this.#readScope().token !== captured.token) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: 请求所属执行域已失效')
    }
  }
}
