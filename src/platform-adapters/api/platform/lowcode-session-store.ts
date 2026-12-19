/**
 * @module app:platform-adapters/api/platform/lowcode-session-store
 * 职责：读取、校验和保存当前会话的持久化数据。
 * 边界：检测到损坏记录时报告格式异常，不能用旧应用信息重建认证状态。
 * AI用途：核对登录恢复、令牌更新及退出时的会话生命周期。
 */
/**
 * 低代码会话持久化：内存缓存 + 可选 storage 后端。
 * 持久化 JSON 结构须与 {@link LowcodeSession} 一致；解析失败 fail-fast，不静默降级。
 */
import { isRecord } from '@spark-appworks/spark-utils'

import { requireCurrentEnterpriseId } from '../../tenant/enterprise-identity.js'
import { LowcodeApiError } from '../core/lowcode-api-error.js'
import type { LowcodeSession } from './lowcode-platform-api.js'

const DEFAULT_SESSION_KEY = 'spark_lowcode_session'

/** 会话 storage 契约；与 Web Storage 键值语义一致。 */
export type LowcodeSessionStorage = Readonly<{
  /** 读取指定键的持久化内容。 */
  getItem(key: string): string | null
  /** 替换指定键的整份会话。 */
  setItem(key: string, value: string): void
  /** 移除指定键的会话。 */
  removeItem(key: string): void
}>

/** 会话 store 配置；未提供 storage 时仅内存持有，刷新页面后丢失。 */
export type LowcodeSessionStoreOptions = Readonly<{
  /** 执行身份变化时清理其运行资源；刷新同身份令牌不触发。 */
  onScopeChange?: () => void
  /** 各实例通过同一存储对象观察写入。 */
  storage?: LowcodeSessionStorage
  /** 不同登录域使用独立存储键。 */
  sessionKey?: string
}>

/** 仅指已读取的持久化会话无法通过 JSON 或身份字段校验。 */
export class LowcodePersistedSessionError extends LowcodeApiError {
  /** 保留本地会话记录无法解析或校验失败的原因。 */
  constructor(message: string) {
    super(0, message)
    this.name = 'LowcodePersistedSessionError'
  }
}

function requiredString(record: Record<string, unknown>, key: string, context: string): string {
  const value = record[key]
  if (typeof value === 'string' && value.trim() !== '') return value
  throw new LowcodePersistedSessionError(`${context}.${key} 缺少有效字符串`)
}

function nullableString(record: Record<string, unknown>, key: string, context: string): string | null {
  const value = record[key]
  if (value === null) return null
  if (typeof value === 'string') return value
  throw new LowcodePersistedSessionError(`${context}.${key} 不是字符串或 null`)
}

function requiredNumber(record: Record<string, unknown>, key: string, context: string): number {
  const value = record[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  throw new LowcodePersistedSessionError(`${context}.${key} 缺少有效数字`)
}

function requiredRecord(record: Record<string, unknown>, key: string, context: string): Record<string, unknown> {
  const value = record[key]
  if (isRecord(value)) return value
  throw new LowcodePersistedSessionError(`${context}.${key} 缺少有效对象`)
}

function parseSession(value: unknown): LowcodeSession {
  if (!isRecord(value)) throw new LowcodePersistedSessionError('持久化 lowcode 会话不是对象')
  const identity = requiredRecord(value, 'identity', '持久化会话')
  const enterprise = requiredRecord(value, 'enterprise', '持久化会话')
  const session: LowcodeSession = {
    accessToken: requiredString(value, 'accessToken', '持久化会话'),
    refreshToken: requiredString(value, 'refreshToken', '持久化会话'),
    accessExpiresAt: requiredNumber(value, 'accessExpiresAt', '持久化会话'),
    refreshExpiresAt: requiredNumber(value, 'refreshExpiresAt', '持久化会话'),
    identity: {
      userId: requiredString(identity, 'userId', '持久化会话.identity'),
      account: requiredString(identity, 'account', '持久化会话.identity'),
      displayName: requiredString(identity, 'displayName', '持久化会话.identity'),
      enterpriseId: nullableString(identity, 'enterpriseId', '持久化会话.identity'),
      enterpriseShortName: requiredString(identity, 'enterpriseShortName', '持久化会话.identity'),
      role: nullableString(identity, 'role', '持久化会话.identity'),
      raw: requiredRecord(identity, 'raw', '持久化会话.identity'),
    },
    enterprise: {
      id: nullableString(enterprise, 'id', '持久化会话.enterprise'),
      name: nullableString(enterprise, 'name', '持久化会话.enterprise'),
      code: nullableString(enterprise, 'code', '持久化会话.enterprise'),
      shortName: requiredString(enterprise, 'shortName', '持久化会话.enterprise'),
      shortCode: nullableString(enterprise, 'shortCode', '持久化会话.enterprise'),
      raw: requiredRecord(enterprise, 'raw', '持久化会话.enterprise'),
    },
  }
  // 冷启动和其他实例换入的记录共用登录时的企业归属规则。只将记录自身的问题交给启动恢复流程。
  try {requireCurrentEnterpriseId(session)}
  catch (cause) {throw new LowcodePersistedSessionError(cause instanceof Error ? cause.message : '持久化会话的企业身份无效')}
  return session
}

/** 仅在共享同一存储对象的实例间标记登录代次，不保存会话或凭据。 */
type SessionStamp = Readonly<{
  /** 同一次登录的续期沿用原代次，存量会话初次恢复时允许为空。 */
  epoch: symbol | undefined
}>
const sessionEpochs = new WeakMap<LowcodeSessionStorage, Map<string, SessionStamp>>()

/** 会话内容按存储变化重新读取，登录代次与同身份续期分开处理。 */
export class LowcodeSessionStore {
  private readonly storage: LowcodeSessionStorage | undefined
  private readonly sessionKey: string
  private memorySession: LowcodeSession | null = null
  private executionRevision = 0
  private readonly onScopeChange: (() => void) | undefined

  /** 已读取的原始内容用于识别其他实例写入的续期结果。 */
  private observedRaw: string | null | undefined
  /** 区分内容相同的两次登录。 */
  private observedStamp: SessionStamp | undefined

  /** 当前请求检查前同步同一存储键上的登录变化。 */
  public get revision(): number {
    this.syncStorage()
    return this.executionRevision
  }

  /** 多次写入可能合并为一次观察，须用最终持久化的主体核对原登录范围。 */
  private matchesLogin(raw: string): boolean {
    if (!this.observedRaw) return false
    try {
      const previous = this.memorySession ?? parseSession(JSON.parse(this.observedRaw))
      const current = parseSession(JSON.parse(raw))
      return previous.identity.userId === current.identity.userId
        && previous.identity.enterpriseId === current.identity.enterpriseId
        && previous.enterprise.id === current.enterprise.id
    } catch {
      // 非法内容先废止旧请求，get() 仍按原合同报告具体格式错误。
      return false
    }
  }

  /** 放弃旧的内存对象，正在执行的刷新也必须重新核对原对象。 */
  private syncStorage(): void {
    if (!this.storage) return
    const raw = this.storage.getItem(this.sessionKey)
    const stamp = sessionEpochs.get(this.storage)?.get(this.sessionKey)
    const changed = this.observedRaw !== undefined && (this.observedStamp?.epoch !== stamp?.epoch
      || (raw !== this.observedRaw && (stamp === this.observedStamp || raw === null || !this.matchesLogin(raw))))
    if (changed || this.observedRaw !== raw) this.memorySession = null
    this.observedRaw = raw
    this.observedStamp = stamp
    if (changed) this.invalidate()
  }

  /** 每次写入都更新标记，仅登录边界变化时更新代次。 */
  private publishEpoch(changed: boolean): void {
    if (this.storage) {
      const epochs = sessionEpochs.get(this.storage) ?? new Map<string, SessionStamp>()
      this.observedStamp = {epoch: changed ? Symbol() : this.observedStamp?.epoch}
      epochs.set(this.sessionKey, this.observedStamp)
      sessionEpochs.set(this.storage, epochs)
    }
    if (changed) this.invalidate()
  }

  /** 令原请求失效，并通知宿主释放原执行域缓存。 */
  private invalidate(): void {
    this.executionRevision += 1
    this.onScopeChange?.()
  }

  /** 按存储配置隔离本次会话的读取、更新和清除。 */
  public constructor(options: LowcodeSessionStoreOptions = {}) {
    this.onScopeChange = options.onScopeChange
    this.storage = options.storage
    this.sessionKey = options.sessionKey ?? DEFAULT_SESSION_KEY
  }

  /** 读取当前会话；无数据返回 null，JSON 或字段非法时抛 LowcodePersistedSessionError。 */
  public get(): LowcodeSession | null {
    this.syncStorage()
    if (this.memorySession !== null) return this.memorySession
    const raw = this.observedRaw
    if (raw === undefined || raw === null) return null
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new LowcodePersistedSessionError('持久化 lowcode 会话不是合法 JSON')
    }
    this.memorySession = parseSession(parsed)
    return this.memorySession
  }

  /** 保存会话到内存与 storage（若已配置）。 */
  public save(session: LowcodeSession): void {
    const previous = this.memorySession
    const changed = previous?.identity !== session.identity || previous.enterprise !== session.enterprise
    if (this.storage) {
      const raw = JSON.stringify(session)
      this.storage.setItem(this.sessionKey, raw)
      this.observedRaw = raw
    }
    this.memorySession = session
    this.publishEpoch(changed)
  }

  /** 清空内存与 storage 中的会话。 */
  public clear(): void {
    this.storage?.removeItem(this.sessionKey)
    this.observedRaw = null
    this.memorySession = null
    this.publishEpoch(true)
  }

  /** 是否仍视为已认证；以 refreshExpiresAt 为准，access token 过期不单独判定。 */
  public isAuthenticated(now = Date.now()): boolean {
    const session = this.get()
    return session !== null && session.refreshExpiresAt > now
  }
}
