/**
 * @module @spark-appworks/spark-utils:http/FileLoaderStorageBudget
 * 职责：为 FileLoader 提供缓存存储预算、LRU 驱逐、过期清理和前缀清除，只操作传入的 Web Storage 或内存缓存。
 * 边界：必须保持纯 TypeScript 基础层，不依赖 Vue、spark-data、spark-component 或应用运行时；不负责缓存读写、网络请求和事件。
 * AI用途：排查缓存配额、驱逐顺序、过期清理或存储键前缀问题时，用本模块确认存储预算语义。
 */

import { Logger } from '../logger'
import { toErrorMessage } from '../error-utils'
import type { CacheEntry, FileLoadOptions } from './types'

const logger = Logger('FileLoader')

type StorageScopedBudgetCommand = Readonly<{
  protectedKey: string
  protectedPayload: string
  evictionPrefix: string
  maxBytes: number
  countAllStorageKeys: boolean
}>

/** File Loader Storage Budget 读取的存储与过期配置；与 FileLoader 共享同一份已归一化选项。 */
export type FileLoaderStorageBudgetConfig = Readonly<Pick<
  Required<FileLoadOptions>,
  | 'storage'
  | 'cachePrefix'
  | 'expirationTiers'
  | 'defaultExpirationLevel'
  | 'maxCacheSize'
  | 'maxStorageBytes'
  | 'maxStorageTotalBytes'
  | 'maxEntryStorageBytes'
>>

/** 向文件缓存清理逻辑提供容量配置、实际存储和内存条目，以及解析和过期判断方法。 */
export type FileLoaderStorageBudgetOptions = Readonly<{
  /** 已归一化的存储与过期配置。 */
  config: FileLoaderStorageBudgetConfig
  /** 持久化缓存使用的 Web Storage；memory 模式或无可用存储时为 null。 */
  storage: Storage | null
  /** 内存缓存映射；memory 模式下清理与 LRU 直接作用于它。 */
  memCache: Map<string, CacheEntry<unknown>>
  /** 将存储原文解析为缓存条目，格式无效时返回 null。 */
  parseCacheEntry: (raw: string) => CacheEntry<unknown> | null
  /** 获取指定过期级别的最大闲置毫秒数。 */
  getMaxAgeForLevel: (level: number) => number
}>

/** File Loader Storage Budget 的缓存存储预算与清理协作者。 */
export class FileLoaderStorageBudget {
  private readonly config: FileLoaderStorageBudgetConfig
  private readonly storage: Storage | null
  private readonly memCache: Map<string, CacheEntry<unknown>>
  private readonly parseCacheEntry: (raw: string) => CacheEntry<unknown> | null
  private readonly getMaxAgeForLevel: (level: number) => number

  /** 创建存储预算协作者。 */
  constructor(options: FileLoaderStorageBudgetOptions) {
    this.config = options.config
    this.storage = options.storage
    this.memCache = options.memCache
    this.parseCacheEntry = options.parseCacheEntry
    this.getMaxAgeForLevel = options.getMaxAgeForLevel
  }
  private estimateStorageBytes(key: string, value: string): number {
    return (key.length + value.length) * 2
  }

  /** 键与内容的估算字节数超过单项上限时跳过持久化。 */
  shouldSkipPersistentWrite(key: string, payload: string): boolean {
    if (this.config.storage === 'memory' || !Number.isFinite(this.config.maxEntryStorageBytes)) return false
    const bytes = this.estimateStorageBytes(key, payload)
    if (bytes <= this.config.maxEntryStorageBytes) return false
    return true
  }

  /** 保留当前写入项，按缓存前缀清理超出总字节预算的旧项。 */
  enforceStorageByteBudget(protectedKey: string, protectedPayload: string): void {
    if (this.config.storage === 'memory') return
    const prefix = this.resolveStorageBudgetPrefix(protectedKey)
    this.enforceStorageScopedBudget({
      protectedKey,
      protectedPayload,
      evictionPrefix: prefix,
      maxBytes: this.config.maxStorageBytes,
      countAllStorageKeys: false,
    })
    this.enforceStorageScopedBudget({
      protectedKey,
      protectedPayload,
      evictionPrefix: prefix,
      maxBytes: this.config.maxStorageTotalBytes,
      countAllStorageKeys: true,
    })
  }

  private enforceStorageScopedBudget(command: StorageScopedBudgetCommand): void {
    const {
      protectedKey,
      protectedPayload,
      evictionPrefix,
      maxBytes,
      countAllStorageKeys,
    } = command
    if (!Number.isFinite(maxBytes)) return
    const storage = this.storage
    if (!storage) return

    const protectedBytes = this.estimateStorageBytes(protectedKey, protectedPayload)
    const entries: Array<{ key: string; lastAccess: number; bytes: number }> = []
    let totalBytes = 0

    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (key === null || key === protectedKey) continue
      try {
        const raw = storage.getItem(key)
        if (!raw) continue
        const bytes = this.estimateStorageBytes(key, raw)
        const isEvictionCandidate = key.startsWith(evictionPrefix)
        if (countAllStorageKeys || isEvictionCandidate) totalBytes += bytes
        if (!isEvictionCandidate) continue
        const entry = this.parseCacheEntry(raw)
        entries.push({ key, bytes, lastAccess: entry?.lastAccess ?? entry?.cachedAt ?? 0 })
      } catch {
        const raw = storage.getItem(key) ?? ''
        const bytes = this.estimateStorageBytes(key, raw)
        const isEvictionCandidate = key.startsWith(evictionPrefix)
        if (countAllStorageKeys || isEvictionCandidate) totalBytes += bytes
        if (isEvictionCandidate) entries.push({ key, bytes, lastAccess: 0 })
      }
    }

    let bytesToFree = totalBytes + protectedBytes - maxBytes
    if (bytesToFree <= 0) return
    bytesToFree += Math.min(maxBytes * 0.2, 512 * 1024)

    entries.sort((a, b) => a.lastAccess - b.lastAccess)
    for (const entry of entries) {
      if (bytesToFree <= 0) break
      try {
        storage.removeItem(entry.key)
        bytesToFree -= entry.bytes
      } catch {
        // ignore individual remove failures; quota recovery can still try later.
      }
    }
  }

  private resolveStorageBudgetPrefix(protectedKey: string): string {
    return protectedKey.startsWith('spark_page_') ? 'spark_page_' : this.config.cachePrefix
  }

  /** 写入空间不足时按最近使用时间淘汰旧项，保留本次目标键。 */
  evictLeastRecentlyUsedStorageEntriesForWrite(
    protectedKey: string,
    protectedPayload: string,
    global: boolean,
  ): { firstKey: string | null; count: number; freedBytes: number } {
    if (this.config.storage === 'memory') return { firstKey: null, count: 0, freedBytes: 0 }
    const storage = this.storage
    if (!storage) return { firstKey: null, count: 0, freedBytes: 0 }

    const prefix = global ? 'spark_page_' : this.config.cachePrefix
    const minBytes = Math.max(this.estimateStorageBytes(protectedKey, protectedPayload), 256 * 1024)
    // 配额不足时按本地 LRU 驱逐。
    // 页面四文件的 sourceTimestamp 可能很旧但仍被频繁访问，不能因此优先清掉。
    const entries: Array<{ key: string; lastAccess: number; bytes: number }> = []

    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key?.startsWith(prefix) || key === protectedKey) continue
      try {
        const raw = storage.getItem(key)
        if (!raw) continue
        const bytes = this.estimateStorageBytes(key, raw)
        const entry = this.parseCacheEntry(raw)
        if (entry === null) {
          entries.push({ key, lastAccess: 0, bytes })
          continue
        }
        entries.push({ key, lastAccess: entry.lastAccess, bytes })
      } catch {
        const raw = storage.getItem(key) ?? ''
        entries.push({ key, lastAccess: 0, bytes: this.estimateStorageBytes(key, raw) })
      }
    }

    if (entries.length === 0) return { firstKey: null, count: 0, freedBytes: 0 }

    entries.sort((a, b) => a.lastAccess - b.lastAccess)
    let firstKey: string | null = null
    let count = 0
    let freedBytes = 0
    for (const entry of entries) {
      if (freedBytes >= minBytes) break
      try {
        storage.removeItem(entry.key)
        firstKey ??= entry.key
        count++
        freedBytes += entry.bytes
      } catch {
        // ignore individual remove failures
      }
    }
    return { firstKey, count, freedBytes }
  }

  /** 跨租户全局过期清理：清理所有 spark_page_ 前缀下的闲置过期缓存 */
  cleanupExpiredCacheGlobal(): void {
    const storage = this.storage
    if (!storage) return
    const now = Date.now()
    const globalPrefix = 'spark_page_'
    let cleaned = 0

    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i)
      if (!key?.startsWith(globalPrefix)) continue
      try {
        const raw = storage.getItem(key)
        if (!raw) continue
        const entry = this.parseCacheEntry(raw)
        if (entry === null) {
          storage.removeItem(key)
          cleaned++
          continue
        }
        const idleTime = now - (entry.lastAccess || entry.cachedAt || 0)
        const maxAge = this.getMaxAgeForLevel(entry.expirationLevel)
        if (maxAge !== Infinity && idleTime > maxAge) {
          storage.removeItem(key)
          cleaned++
        }
      } catch {
        storage.removeItem(key)
        cleaned++
      }
    }

    if (cleaned > 0) {
      logger.info('全局清理闲置缓存完成', { cleaned })
    }
  }

  /** 尝试移除指定持久化键，失败只记调试日志。 */
  storageRemove(key: string): void {
    if (this.config.storage !== 'memory') {
      try { this.storage?.removeItem(key) } catch (e) { logger.debug('缓存移除失败', { key, error: e }) }
    }
  }

  /** 清理过期缓存（基于前端闲置时间 + 分级过期策略） */
  cleanupExpiredCache(): void {
    const now = Date.now()
    const prefix = this.config.cachePrefix
    let cleaned = 0

    if (this.config.storage === 'memory') {
      for (const [key, entry] of this.memCache.entries()) {
        if (!key.startsWith(prefix)) continue
        const idleTime = now - (entry.lastAccess || entry.cachedAt || 0)
        const maxAge = this.getMaxAgeForLevel(entry.expirationLevel)
        if (maxAge !== Infinity && idleTime > maxAge) {
          this.memCache.delete(key)
          cleaned++
        }
      }
    } else {
      const storage = this.storage
      if (!storage) return
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i)
        if (!key?.startsWith(prefix)) continue
        try {
          const raw = storage.getItem(key)
          if (!raw) continue
          const entry = this.parseCacheEntry(raw)
          if (entry === null) {
            storage.removeItem(key)
            cleaned++
            continue
          }
          const idleTime = now - (entry.lastAccess || entry.cachedAt || 0)
          const maxAge = this.getMaxAgeForLevel(entry.expirationLevel)
          if (maxAge !== Infinity && idleTime > maxAge) {
            storage.removeItem(key)
            cleaned++
          }
        } catch (err) {
          logger.warn('缓存项损坏，已从本地存储驱逐', {
            key,
            error: toErrorMessage(err),
          })
          storage.removeItem(key)
        }
      }
    }

    if (cleaned > 0) {
      logger.info('清理闲置缓存完成', { cleaned, defaultLevel: this.config.defaultExpirationLevel })
    }
  }

  /** 强制执行缓存数量限制（前端 LRU 策略，禁止按 sourceTimestamp 驱逐） */
  enforceMaxCacheSize(): void {
    const prefix = this.config.cachePrefix
    const entries: Array<{ key: string; lastAccess: number }> = []

    if (this.config.storage === 'memory') {
      for (const [key, entry] of this.memCache.entries()) {
        if (key.startsWith(prefix)) {
          entries.push({ key, lastAccess: entry.lastAccess || 0 })
        }
      }
    } else {
      const storage = this.storage
      if (!storage) return
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i)
        if (!key?.startsWith(prefix)) continue
        try {
          const raw = storage.getItem(key)
          if (!raw) continue
          const entry = this.parseCacheEntry(raw)
          if (entry === null) continue
          entries.push({ key, lastAccess: entry.lastAccess || 0 })
        } catch { /* ignore */ }
      }
    }

    // 超出 maxCacheSize 时删除最旧的项。预留一个空位给即将写入的新条目，
    // 避免写后超限触发 QuotaExceededError 重试循环。
    const limit = Math.max(0, this.config.maxCacheSize - 1)
    const excess = entries.length - limit
    if (excess > 0) {
      entries.sort((a, b) => a.lastAccess - b.lastAccess)
      const toRemove = entries.slice(0, excess)
      for (const item of toRemove) {
        if (this.config.storage === 'memory') {
          this.memCache.delete(item.key)
        } else {
          this.storage?.removeItem(item.key)
        }
      }
      logger.info('LRU 清理缓存', { removed: toRemove.length, totalEntries: entries.length })
    }
  }

  /** 倒序删除当前缓存前缀下的持久化项。 */
  storageClearPrefix(): void {
    if (this.config.storage === 'memory') return
    const s = this.storage
    if (!s) return
    // 倒序遍历，避免删除后索引偏移
    for (let i = s.length - 1; i >= 0; i--) {
      const k = s.key(i)
      if (k?.startsWith(this.config.cachePrefix)) s.removeItem(k)
    }
  }
}
