/**
 * @module @spark-appworks/spark-data:query/formal-owner/query/query-cache
 * 职责：复用当前请求域的执行器及在途查询，按DataView显式配置消费spark-data结果缓存。
 * 边界：默认不缓存完成结果；身份变化销毁旧资源，缓存不落Web Storage。
 * AI用途：页面和浏览器会话复用同一正式查询上下文，保存和刷新清除缓存。
 */
import { DataSpaceModelCommandNotDispatchedError } from '../model/model-command-error'
import { DataViewQueryCache } from '../../data-view-query-cache'
import type { DataSpaceQueryIdentity, DataSpaceQueryOptions, DataSpaceQueryProjection } from '../../formal-table-contract'
import type { DataSpaceQueryContext } from './query-context'
import { DataSpaceQueryResource } from './query-resource'
import { DataSpaceQueryTable } from './query-table'
import { DataSpaceRequestConfig } from '../request/request-config'

/** 已核定的结果缓存请求，独立于后端GetData线协议。 */
type ResultCacheRequest = Readonly<{
  /** 页面DataSet身份；省略表示当前owner的浏览器会话范围。 */
  page?: object
  /** 正式模型定义和视图身份，作为查询键的一部分。 */
  definition: unknown
  /** 请求完成时核对页面实例仍可使用，失效后不回填。 */
  isCurrent(): boolean
  /** 缓存前完成正式输出绑定与必要字段检查，失败不缓存。 */
  accept?(context: DataSpaceQueryContext): void
}>

/** 查询资源的 HTTP 与 scope 配置，所有资源共享同一请求身份读取器。 */
type DataSpaceQueryCacheOptions = ConstructorParameters<typeof DataSpaceQueryResource>[0]

/** 本次查询的投影及调用有效性检查，缓存命中仍需核对原实例。 */
type DataSpaceQueryCacheQueryInput = Readonly<{
  /** 按原 DataSet 检查本次读取，缓存命中或加入在途查询也必须核对。 */
  assertQueryCurrent?: () => void
  /** 每次按表校验当前行键。闭包随调用变化，不参与请求身份和缓存匹配。 */
  assertKeyCurrent?: () => void
  /** 原视图本次加载仍有效。调用归属独立于查询键及缓存定义。 */
  isInvocationCurrent?: () => boolean
  /** 正式模型图生成的本次结果列及守卫；独立于页面结果缓存策略。 */
  projection?: DataSpaceQueryProjection
  /** 定位本次操作所绑定的查询或记录身份。 */
  identity: DataSpaceQueryIdentity
  /** 本次查询使用的投影、筛选及分页选项。 */
  options?: DataSpaceQueryOptions
  /** 构造正式请求时采用的接口配置。 */
  config?: DataSpaceRequestConfig
  /** 控制本次结果在查询缓存中的复用。 */
  cache?: ResultCacheRequest
  /** 可能提供写入权限的正式结果由本次 DataView 持有。 */
  queryOwner?: object
}>

type DataSpaceQueryCacheLoadInput = Readonly<{
  assertQueryCurrent?: () => void
  isInvocationCurrent?: () => boolean
  /** 派发与分页沿用同一次模型图快照。 */
  projection?: DataSpaceQueryProjection
  key: string
  normalized: DataSpaceQueryIdentity
  executionOptions: DataSpaceQueryOptions
  config: DataSpaceRequestConfig
  accept?: ResultCacheRequest['accept']
}>

type DataSpaceQueryFlight = Readonly<{
  result: Promise<DataSpaceQueryContext>
  invocations: Set<(() => boolean) | undefined>
  isCurrent: () => boolean
}>

/** 正式查询的调用已被撤销或替换时，原传输和接纳均停止。 */
export function assertQueryInvocationCurrent(isCurrent?: () => boolean): void {
  if (isCurrent?.() === false) throw Error('SPARK_QUERY_INVOCATION_STALE: 原查询调用已失效')
}

/** 请求owner内的执行器、在途请求及显式配置的结果复用；保留原权限上下文。 */
export class DataSpaceQueryCache {
  readonly #options: DataSpaceQueryCacheOptions
  readonly #resources = new Map<string, DataSpaceQueryResource>()
  readonly #flights = new Map<string, DataSpaceQueryFlight>()
  readonly #results = new DataViewQueryCache<DataSpaceQueryContext>()
  readonly #objectIds = new WeakMap<object, number>()
  readonly #symbolIds = new Map<symbol, number>()
  #valueId = 0
  #scope: string | undefined
  #disposed = false

  /** 保存资源配置，后续按场景建立执行器并检查当前 scope。 */
  public constructor(options: DataSpaceQueryCacheOptions) { this.#options = options }

  /** 使已持有的查询结果或缓存失效。 */
  public invalidate(): void {
    this.invalidateResults()
    this.#resources.forEach(resource => resource.dispose())
    this.#resources.clear()
    this.#flights.clear()
  }

  /** 保留已接纳上下文的有效性，只清除可复用结果及旧在途复用入口。 */
  public invalidateResults(): void {this.#results.clear(); this.#flights.clear()}
  /** 页面释放时删除对应DataSet的缓存引用。 */
  public releaseResults(page: object): void {this.#results.release(page)}

  /** 释放当前查询占用的资源，终止后续复用。 */
  public dispose(): void {
    this.#disposed = true
    this.invalidate()
  }

  /** 按查询身份与输入选择复用或重新装载结果。 */
  public async query(input: DataSpaceQueryCacheQueryInput): Promise<DataSpaceQueryContext> {
    const assertCurrent = () => {
      input.assertQueryCurrent?.()
      input.assertKeyCurrent?.()
    }
    input.projection?.assertCurrent()
    assertCurrent()
    const isInvocationCurrent = input.isInvocationCurrent
    assertQueryInvocationCurrent(isInvocationCurrent)
    const options = input.options ?? {}
    const config = input.config ?? DataSpaceRequestConfig.resolveQuery()
    const cache = input.cache
    const scope = this.currentScope()
    const normalized = new DataSpaceQueryTable(input.identity).identity
    const { singleFlight: _singleFlight, ...executionOptions } = options
    const key = this.cacheKey([scope, normalized, config.endpoint, config.timeout, cache?.definition, input.queryOwner, input.assertQueryCurrent,
      input.projection?.owner, input.projection?.signature, input.projection?.columns, { ...executionOptions,
      ...(executionOptions.filter === undefined ? {} : { filter: executionOptions.filter?.toJSON() ?? null }) }])
    const load = () => this.load({key, normalized, executionOptions, config, ...(cache?.accept ? {accept: cache.accept} : {}),
      assertQueryCurrent: assertCurrent,
      ...(isInvocationCurrent ? {isInvocationCurrent} : {}),
      ...(input.projection === undefined ? {} : {projection: input.projection})})
    const context = cache === undefined ? await load() : await this.#results.query({
      key, page: cache.page, load, isCurrent: () => this.currentScope() === scope && cache.isCurrent()
        && isInvocationCurrent?.() !== false,
    })
    context.assertIdentity(normalized)
    input.projection?.assertCurrent()
    assertCurrent()
    assertQueryInvocationCurrent(isInvocationCurrent)
    return context
  }

  /** 服务命令沿原封包/作用域执行一次，明确绕过读取结果与在途请求复用。 */
  public async executeOnce(input: Omit<DataSpaceQueryCacheQueryInput,'cache'>, assertDispatch: () => void): Promise<DataSpaceQueryContext> {
    this.currentScope();input.projection?.assertCurrent()
    const identity=new DataSpaceQueryTable(input.identity).identity
    let resource=this.#resources.get(identity.scenarioId)
    if(!resource){resource=new DataSpaceQueryResource(this.#options);this.#resources.set(identity.scenarioId,resource)}
    const config=input.config??DataSpaceRequestConfig.resolveQuery()
    // 只有传输层明确报告准备开始、且还未派发，才能把失败归为未发送。
    let attempted: boolean | undefined
    const onCommandAttempt = (started: boolean) => {
      attempted ??= false
      if (!started) return
      assertDispatch()
      attempted = true
    }
    const context=await resource.query(identity,input.options??{},{
      config,onCommandAttempt,...(input.projection ? {projection:input.projection} : {}),
    }).catch((cause:unknown)=>{
      if(attempted===false)throw new DataSpaceModelCommandNotDispatchedError(cause)
      throw cause
    })
    context.assertIdentity(identity);input.projection?.assertCurrent();return context
  }

  private async load(input: DataSpaceQueryCacheLoadInput): Promise<DataSpaceQueryContext> {
    const {key, normalized, executionOptions, config, accept, projection, assertQueryCurrent, isInvocationCurrent} = input
    const existing = this.#flights.get(key)
    if (existing?.isCurrent()) {
      existing.invocations.add(isInvocationCurrent)
      return existing.result
    }
    let resource = this.#resources.get(normalized.scenarioId)
    if (resource === undefined) {
      resource = new DataSpaceQueryResource(this.#options)
      this.#resources.set(normalized.scenarioId, resource)
    }
    const invocations = new Set([isInvocationCurrent])
    const isCurrent = () => [...invocations].some(check => check?.() !== false)
    const assertFlightCurrent = () => {
      assertQueryCurrent?.()
      assertQueryInvocationCurrent(isCurrent)
    }
    const result = resource.query(normalized, executionOptions, {config, assertQueryCurrent: assertFlightCurrent,
      ...(projection ? {projection} : {})}).then(context => {
      assertFlightCurrent()
      accept?.(context)
      return context
    }).finally(() => {
      if (this.#flights.get(key)?.result === result) this.#flights.delete(key)
    })
    this.#flights.set(key, {result, invocations, isCurrent})
    return result
  }

  private currentScope(): string {
    if (this.#disposed) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 查询缓存已销毁')
    const token = this.#options.readScope().token
    if (!token.trim()) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 请求层未提供有效 scope token')
    if (this.#scope !== undefined && this.#scope !== token) this.invalidate()
    this.#scope = token
    return token
  }

  private cacheKey(value: unknown): string {
    const ancestors = new Set<object>()
    const objectIdentity = (input: object) => {
      let id = this.#objectIds.get(input)
      if (id === undefined) { id = ++this.#valueId; this.#objectIds.set(input, id) }
      return `opaque:${id}`
    }
    const encode = (input: unknown): string => {
      if (input === null) return 'null'
      if (input === undefined) return 'undefined'
      if (typeof input === 'string') return JSON.stringify(input)
      if (typeof input === 'number') return Number.isNaN(input) ? 'number:NaN' : `number:${input}`
      if (typeof input === 'boolean') return input ? 'boolean:true' : 'boolean:false'
      if (typeof input === 'bigint') return `bigint:${input}`
      if (typeof input === 'symbol') {
        let id = this.#symbolIds.get(input)
        if (id === undefined) { id = ++this.#valueId; this.#symbolIds.set(input, id) }
        return `symbol:${id}`
      }
      if (typeof input === 'function') return objectIdentity(input)
      if (input instanceof Date) return `date:${input.toISOString()}`
      if (typeof input !== 'object') return `${typeof input}:${String(input)}`
      const prototype: unknown = Object.getPrototypeOf(input)
      if (!Array.isArray(input) && prototype !== Object.prototype && prototype !== null) return objectIdentity(input)
      if (ancestors.has(input)) throw new TypeError('SPARK cache key cannot contain circular values')
      ancestors.add(input)
      try {
        if (Array.isArray(input)) return `[${input.map(encode).join(',')}]`
        return `{${Object.entries(input).sort(([left], [right]) => left.localeCompare(right))
          .map(([key, entry]) => `${JSON.stringify(key)}:${encode(entry)}`).join(',')}}`
      } finally { ancestors.delete(input) }
    }
    return encode(value)
  }
}
