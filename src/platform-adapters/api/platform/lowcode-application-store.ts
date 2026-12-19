/**
 * @module app:platform-adapters/api/platform/lowcode-application-store
 * 职责：持有当前选中应用的元数据和项目导航根标识。
 * 边界：持久化上下文不授予访问权，损坏条目不能作为已激活应用使用。
 * AI用途：核对切换应用或返回目录时需要清除的旧状态。
 */
/**
 * 当前选中应用上下文持久化：应用元数据 + 导航根 rowid。
 * 默认使用浏览器 localStorage；损坏数据会被清除而非返回半成品上下文。
 */
import { isRecord } from '@spark-appworks/spark-utils'

import { LowcodeApiError } from '../core/lowcode-api-error.js'
import type { LowcodeApplication } from './lowcode-application.js'
import type { LowcodeSessionStorage } from './lowcode-session-store.js'

const DEFAULT_APPLICATION_KEY = 'spark_lowcode_application'

/** 已选应用及其导航根身份；navigationRootId 来自 Base_NavigationInfo 唯一根节点。 */
export type LowcodeApplicationContext = Readonly<{
  /** 提供应用选择与入口查询能力。 */
  application: LowcodeApplication
  /** 定位当前应用的导航根节点。 */
  navigationRootId: string
}>

/** 应用 store 配置；storage 缺省为 localStorage（非浏览器环境则无持久化）。 */
export type LowcodeApplicationStoreOptions = Readonly<{
  /** 应用身份变化时清理该身份的运行资源。 */
  onScopeChange?: () => void
  /** 本次会话状态使用的存储实现。 */
  storage?: LowcodeSessionStorage
  /** 在宿主存储中定位应用选择的键。 */
  applicationKey?: string
}>

function browserStorage(): LowcodeSessionStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  if (!Object.hasOwn(record, key)) return undefined
  const value = record[key]
  if (typeof value !== 'string') throw new LowcodeApiError(0, `应用上下文字段 ${key} 格式无效`)
  return value
}

function optionalBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
  if (!Object.hasOwn(record, key)) return undefined
  const value = record[key]
  if (typeof value !== 'boolean') throw new LowcodeApiError(0, `应用上下文字段 ${key} 格式无效`)
  return value
}

function parseContext(value: unknown): LowcodeApplicationContext {
  if (!isRecord(value) || !isRecord(value['application'])) {
    throw new LowcodeApiError(0, '应用上下文格式无效')
  }
  const application = value['application']
  const id = application['id']
  const navigationRootId = value['navigationRootId']
  if (typeof id !== 'string' || !id || typeof navigationRootId !== 'string' || !navigationRootId) {
    throw new LowcodeApiError(0, '应用上下文缺少应用或导航根身份')
  }
  const name = application['name']
  if (typeof name !== 'string') throw new LowcodeApiError(0, '应用上下文字段 name 格式无效')
  const code = optionalString(application, 'code')
  const description = optionalString(application, 'description')
  const enterpriseId = optionalString(application, 'enterpriseId')
  const enterpriseShortName = optionalString(application, 'enterpriseShortName')
  const isDefault = optionalBoolean(application, 'isDefault')
  return {
    application: {
      id,
      name,
      ...(code === undefined ? {} : {code}),
      ...(description === undefined ? {} : {description}),
      ...(enterpriseId === undefined ? {} : {enterpriseId}),
      ...(enterpriseShortName === undefined ? {} : {enterpriseShortName}),
      ...(isDefault === undefined ? {} : {isDefault}),
    },
    navigationRootId,
  }
}

/** 当前选中应用的读写；save 会先校验再写入，避免脏数据落盘。 */
export class LowcodeApplicationStore {
  private readonly storage: LowcodeSessionStorage | undefined
  private readonly applicationKey: string
  private executionRevision = 0
  /** 最近观察的持久化内容，仅用于跳过未变化的执行代次检查。 */
  private observedRaw: string | null | undefined
  /** 同应用换根再切回时，依靠存储中的本次选择标识区分两个执行期。 */
  private selectionId: string | undefined
  /** 仅比较影响应用执行的字段，应用名称等展示值不参与。 */
  private observedScope: string | null | undefined
  private readonly onScopeChange: (() => void) | undefined

  /** 应用、所属企业或导航根切换时递增，切回原值也不复用旧查询。 */
  public get revision(): number {
    const raw = this.storage?.getItem(this.applicationKey) ?? null
    if (this.observedRaw !== raw) this.readStored(raw)
    return this.executionRevision
  }

  /** 按存储选项管理应用选择与导航根的持久化范围。 */
  public constructor(options: LowcodeApplicationStoreOptions = {}) {
    this.onScopeChange = options.onScopeChange
    this.storage = options.storage ?? browserStorage()
    this.applicationKey = options.applicationKey ?? DEFAULT_APPLICATION_KEY
  }

  /** 读取其他实例的选择变更，旧快照没有选择标识时仍按正式身份比较。 */
  private observe(raw: string | null, context: LowcodeApplicationContext | null, selectionId?: string): void {
    const scope = context && JSON.stringify([context.application.id, context.application.enterpriseId,
      context.application.enterpriseShortName, context.navigationRootId, selectionId])
    const changed = this.observedScope !== undefined && this.observedScope !== scope
    this.observedRaw = raw
    this.observedScope = scope
    this.selectionId = selectionId
    if (changed) this.invalidate()
  }

  /** 先变更代次，再清理本实例的查询缓存。 */
  private invalidate(): void {
    this.executionRevision += 1
    this.onScopeChange?.()
  }

  /** 解析已选应用，损坏快照沿原清理流程退出执行域。 */
  private readStored(raw: string | null): LowcodeApplicationContext | null {
    if (raw === null) {
      this.observe(null, null)
      return null
    }
    let context: LowcodeApplicationContext
    let selectionId: string | undefined
    try {
      const stored: unknown = JSON.parse(raw)
      context = parseContext(stored)
      if (isRecord(stored)) selectionId = optionalString(stored, 'selectionId')
    } catch {
      this.clear()
      return null
    }
    this.observe(raw, context, selectionId)
    return context
  }

  /** 只向业务调用方返回应用上下文，不暴露存储内部的选择标识。 */
  public get(): LowcodeApplicationContext | null {
    return this.readStored(this.storage?.getItem(this.applicationKey) ?? null)
  }

  /** 应用和导航根与选择标识同次写入，修改展示信息不创建新执行期。 */
  public save(context: LowcodeApplicationContext): void {
    const normalized = parseContext(context)
    const previous = this.get()
    const changed = previous?.application.id !== normalized.application.id
      || previous.navigationRootId !== normalized.navigationRootId
      || previous.application.enterpriseId !== normalized.application.enterpriseId
      || previous.application.enterpriseShortName !== normalized.application.enterpriseShortName
    if (!this.storage) { this.invalidate(); return }
    const selectionId = changed ? crypto.randomUUID() : this.selectionId
    const raw = JSON.stringify({...normalized, selectionId})
    this.storage.setItem(this.applicationKey, raw)
    this.observe(raw, normalized, selectionId)
  }

  /** 清除已选应用上下文。 */
  public clear(): void {
    this.storage?.removeItem(this.applicationKey)
    this.observedScope = undefined
    this.observe(null, null)
    this.invalidate()
  }
}
