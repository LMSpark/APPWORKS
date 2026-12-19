/**
 * @module @spark-appworks/spark-data:dataset-history
 * 职责：提供数据层 dataset-history 能力，围绕 DataSetHistoryStorageAdapter、DataSetHistoryScope、DataSetSnapshotSelector 等 7 个公开契约 描述 DataSet、DataTable、DataView、策略委托或数据绑定键。
 * 边界：保持框架无关，只处理数据模型、校验和本地策略，不依赖 Vue、路由或 Element Plus。
 * AI用途：生成页面数据绑定、DataViewKey 或数据策略调用时，用本模块确认 dataset-history 的数据语义。
 */
import { deepClone, isRecord } from '@spark-appworks/spark-utils'

import type { DataSetContract, DataSetMetadata } from '../types'

const DEFAULT_HISTORY_NAMESPACE = 'spark:data-history'
const DEFAULT_HISTORY_LIMIT = 20

/** 为数据集历史记录提供按键读、写和删除字符串的存储接口。 */
export type DataSetHistoryStorageAdapter = {
  /** 按存储键读取持久化内容；键不存在时返回 null。 */
  getItem(key: string): string | null
  /** 将键值对写入持久化存储；覆盖同名键的已有值。 */
  setItem(key: string, value: string): void
  /** 按存储键删除持久化内容；键不存在时静默忽略。 */
  removeItem(key: string): void}

/** 用命名空间、数据集名、页面和作用域限定历史快照的存储范围。 */
export type DataSetHistoryScope = {
    /** 未指定独立作用域或页面时用于定位历史记录的数据集名称。 */
dataSetName?: string
    /** 按页面保存快照时用于区分历史记录的页面标识。 */
pageId?: string
    /** 显式指定的历史作用域，优先于页面标识和数据集名称。 */
scopeId?: string
    /** 隔离不同历史记录集合的存储键前缀。 */
namespace?: string}

/** 按记录 ID 或版本查找历史快照，指定记录 ID 时优先按该 ID 匹配。 */
export type DataSetSnapshotSelector = {
    /** 精确定位一份快照的条目标识，提供时优先于版本号。 */
entryId?: string
    /** 未指定条目标识时查找的快照版本。 */
version?: number}

/** 保存一次数据集元数据及可选来源数据，附带记录 ID、版本、时间和展示摘要。 */
export type DataSetHistorySnapshot = {
    /** 唯一标识。 */
id: string
    /** 生成这份历史记录时的数据集版本。 */
version: number
    /** 事件时间戳。 */
timestamp: number
    /** 创建快照时的数据集名称。 */
dataSetName: string
    /** 创建快照时关联的页面标识。 */
pageId?: string
    /** 展示标签。 */
label?: string
    /** 供历史列表展示的本次变更概述。 */
summary?: string
    /** 恢复时用于替换当前配置的数据集元数据。 */
snapshot: DataSetMetadata
    /** 提交时额外保留的来源资料副本，供回查当次输入。 */
sourceData?: Record<string, unknown>}

/** 按数据集历史范围读取快照列表，可指定使用的存储适配器。 */
export type DataSetHistoryListOptions = DataSetHistoryScope & {
    /** 读取历史记录的存储适配器，缺省时尝试浏览器本地存储。 */
adapter?: DataSetHistoryStorageAdapter | null}

/** 记录快照的版本、时间及来源数据，可指定摘要和历史保留上限。 */
export type DataSetSnapshotCommitOptions = DataSetHistoryListOptions & {
    /** 当前历史范围保留的快照条数上限。 */
maxEntries?: number
        /** 展示标签。 */
label?: string
        /** 本次快照在历史记录中显示的说明。 */
summary?: string
        /** 随本次快照额外复制的来源信息。 */
sourceData?: Record<string, unknown>
        /** 写入本条快照的内容版本号。 */
version?: number
        /** 事件时间戳。 */
timestamp?: number}

/** 提交当前数据集快照时控制是否递增版本，并沿用历史范围和存储设置。 */
export type DataSetCommitSnapshotOptions = Omit<DataSetSnapshotCommitOptions, 'version'> & {
    /** 提交快照时是否推进内容版本，显式设为 false 保留原版本。 */
bumpVersion?: boolean}

type DataSetHistoryEnvelope = {
  entries: DataSetHistorySnapshot[]
  nextSlot: number
  capacity: number}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function compareEntriesByNewest(left: DataSetHistorySnapshot, right: DataSetHistorySnapshot): number {
  if (right.timestamp !== left.timestamp) {
    return right.timestamp - left.timestamp
  }
  return right.version - left.version
}

function compareEntriesByOldest(left: DataSetHistorySnapshot, right: DataSetHistorySnapshot): number {
  if (left.timestamp !== right.timestamp) {
    return left.timestamp - right.timestamp
  }
  return left.version - right.version
}

function normalizeHistoryCapacity(value: unknown, fallback = DEFAULT_HISTORY_LIMIT): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.max(1, Math.trunc(value))
  }
  return Math.max(1, Math.trunc(fallback))
}

function normalizeNextSlot(value: unknown, entriesLength: number, capacity: number): number {
  if (entriesLength >= capacity) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      return Math.trunc(value) % capacity
    }
    return 0
  }

  return entriesLength
}

function sortEntriesByNewest(entries: DataSetHistorySnapshot[]): DataSetHistorySnapshot[] {
  return entries.slice().sort(compareEntriesByNewest)
}

function sortEntriesByOldest(entries: DataSetHistorySnapshot[]): DataSetHistorySnapshot[] {
  return entries.slice().sort(compareEntriesByOldest)
}

function resizeEnvelope(envelope: DataSetHistoryEnvelope, capacity: number): DataSetHistoryEnvelope {
  const resolvedCapacity = normalizeHistoryCapacity(capacity)
  const keptEntries = sortEntriesByNewest(envelope.entries).slice(0, resolvedCapacity)
  const orderedEntries = sortEntriesByOldest(keptEntries)

  return {
    entries: orderedEntries,
    nextSlot: orderedEntries.length < resolvedCapacity ? orderedEntries.length : 0,
    capacity: resolvedCapacity,
  }
}

function appendEntryToEnvelope(
  envelope: DataSetHistoryEnvelope,
  entry: DataSetHistorySnapshot,
): DataSetHistoryEnvelope {
  const entries = envelope.entries.slice()

  if (entries.length < envelope.capacity) {
    const insertIndex = Math.min(Math.max(envelope.nextSlot, 0), entries.length)
    entries.splice(insertIndex, 0, entry)
    return {
      entries,
      nextSlot: entries.length < envelope.capacity ? entries.length : 0,
      capacity: envelope.capacity,
    }
  }

  const slot = normalizeNextSlot(envelope.nextSlot, entries.length, envelope.capacity)
  entries[slot] = entry

  return {
    entries,
    nextSlot: (slot + 1) % envelope.capacity,
    capacity: envelope.capacity,
  }
}

function buildHistoryScope(scope: DataSetHistoryScope): DataSetHistoryScope {
  return {
    ...(scope.dataSetName !== undefined ? { dataSetName: scope.dataSetName } : {}),
    ...(scope.pageId !== undefined ? { pageId: scope.pageId } : {}),
    ...(scope.scopeId !== undefined ? { scopeId: scope.scopeId } : {}),
    ...(scope.namespace !== undefined ? { namespace: scope.namespace } : {}),
  }
}

function resolveAdapter(adapter?: DataSetHistoryStorageAdapter | null): DataSetHistoryStorageAdapter | null {
  return adapter ?? createLocalStorageHistoryAdapter()
}

function normalizeEnvelope(value: unknown): DataSetHistoryEnvelope {
  if (!isRecord(value)) {
    return { entries: [], nextSlot: 0, capacity: DEFAULT_HISTORY_LIMIT }
  }
  const rawEntries = value['entries']
  if (!Array.isArray(rawEntries)) {
    return { entries: [], nextSlot: 0, capacity: DEFAULT_HISTORY_LIMIT }
  }

  const entries = rawEntries.filter((entry): entry is DataSetHistorySnapshot => {
    if (!isRecord(entry)) return false
    return isNonEmptyString(entry['id'])
      && typeof entry['version'] === 'number'
      && typeof entry['timestamp'] === 'number'
      && isNonEmptyString(entry['dataSetName'])
      && isRecord(entry['snapshot'])
  })

  const rawCapacity = value['capacity']
  const resolvedCapacity = normalizeHistoryCapacity(rawCapacity, Math.max(entries.length, DEFAULT_HISTORY_LIMIT))
  const trimmedEntries = entries.slice(0, resolvedCapacity)

  if (typeof value['nextSlot'] === 'number') {
    return {
      entries: trimmedEntries,
      nextSlot: normalizeNextSlot(value['nextSlot'], trimmedEntries.length, resolvedCapacity),
      capacity: resolvedCapacity,
    }
  }

  return {
    entries: sortEntriesByOldest(trimmedEntries),
    nextSlot: trimmedEntries.length < resolvedCapacity ? trimmedEntries.length : 0,
    capacity: resolvedCapacity,
  }
}

function readEnvelope(key: string, adapter: DataSetHistoryStorageAdapter): DataSetHistoryEnvelope {
  const raw = adapter.getItem(key)
  if (!raw) {
    return {
      entries: [],
      nextSlot: 0,
      capacity: DEFAULT_HISTORY_LIMIT,
    }
  }
  try {
    return normalizeEnvelope(JSON.parse(raw))
  } catch {
    return {
      entries: [],
      nextSlot: 0,
      capacity: DEFAULT_HISTORY_LIMIT,
    }
  }
}

function writeEnvelope(key: string, adapter: DataSetHistoryStorageAdapter, envelope: DataSetHistoryEnvelope): void {
  if (envelope.entries.length === 0) {
    adapter.removeItem(key)
    return
  }
  adapter.setItem(key, JSON.stringify(envelope))
}

function toSnapshot(dataSetOrSnapshot: DataSetContract | DataSetMetadata): DataSetMetadata {
  return 'toJson' in dataSetOrSnapshot
    ? deepClone(dataSetOrSnapshot.toJson())
    : deepClone(dataSetOrSnapshot)
}

function getLatestVersion(entries: DataSetHistorySnapshot[]): number {
  let maxVersion = 0
  for (const entry of entries) {
    if (entry.version > maxVersion) {
      maxVersion = entry.version
    }
  }
  return maxVersion
}

export function createLocalStorageHistoryAdapter(
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): DataSetHistoryStorageAdapter | null {
  const resolvedStorage = storage
    ?? (typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : undefined)

  if (!resolvedStorage) return null

  return {
    getItem(key: string): string | null {
      return resolvedStorage.getItem(key)
    },
    setItem(key: string, value: string): void {
      resolvedStorage.setItem(key, value)
    },
    removeItem(key: string): void {
      resolvedStorage.removeItem(key)
    },
  }
}

export function resolveDataSetHistoryKey(scope: DataSetHistoryScope): string {
  const identity = scope.scopeId ?? scope.pageId ?? scope.dataSetName
  if (!isNonEmptyString(identity)) {
    throw new Error('DataSet history key requires scopeId, pageId or dataSetName')
  }

  const namespace = isNonEmptyString(scope.namespace)
    ? scope.namespace
    : DEFAULT_HISTORY_NAMESPACE
  return `${namespace}:${identity.trim()}`
}

export function listDataSetSnapshots(
  scope: DataSetHistoryScope,
  options?: DataSetHistoryListOptions,
): DataSetHistorySnapshot[] {
  const adapter = resolveAdapter(options?.adapter)
  if (!adapter) return []

  const key = resolveDataSetHistoryKey(buildHistoryScope({
    ...(scope.dataSetName !== undefined ? { dataSetName: scope.dataSetName } : {}),
    ...(scope.pageId !== undefined ? { pageId: scope.pageId } : {}),
    ...(scope.scopeId !== undefined ? { scopeId: scope.scopeId } : {}),
    ...(options?.namespace !== undefined
      ? { namespace: options.namespace }
      : scope.namespace !== undefined
        ? { namespace: scope.namespace }
        : {}),
  }))
  return sortEntriesByNewest(readEnvelope(key, adapter).entries)
}

export function getDataSetSnapshot(
  scope: DataSetHistoryScope,
  selector: DataSetSnapshotSelector,
  options?: DataSetHistoryListOptions,
): DataSetHistorySnapshot | null {
  const entries = listDataSetSnapshots(scope, options)
  if (isNonEmptyString(selector.entryId)) {
    return entries.find((entry) => entry.id === selector.entryId) ?? null
  }
  if (typeof selector.version === 'number') {
    return entries.find((entry) => entry.version === selector.version) ?? null
  }
  return entries[0] ?? null
}

export function commitDataSetSnapshot(
  dataSetOrSnapshot: DataSetContract | DataSetMetadata,
  options?: DataSetSnapshotCommitOptions,
): DataSetHistorySnapshot | null {
  const adapter = resolveAdapter(options?.adapter)
  if (!adapter) return null

  const baseSnapshot = toSnapshot(dataSetOrSnapshot)
  const scope = buildHistoryScope({
    dataSetName: options?.dataSetName ?? baseSnapshot.dataSetName,
    ...(options?.pageId !== undefined
      ? { pageId: options.pageId }
      : baseSnapshot.pageId !== undefined
        ? { pageId: baseSnapshot.pageId }
        : {}),
    ...(options?.scopeId !== undefined ? { scopeId: options.scopeId } : {}),
    ...(options?.namespace !== undefined ? { namespace: options.namespace } : {}),
  })
  const key = resolveDataSetHistoryKey(scope)
  const current = readEnvelope(key, adapter)
  const capacity = normalizeHistoryCapacity(options?.maxEntries, current.capacity)
  const workingEnvelope = capacity === current.capacity
    ? current
    : resizeEnvelope(current, capacity)
  const latestVersion = getLatestVersion(current.entries)
  const resolvedVersion = options?.version ?? Math.max(baseSnapshot.version ?? 0, latestVersion) + 1
  const resolvedTimestamp = options?.timestamp ?? Date.now()
  const snapshot: DataSetMetadata = {
    ...baseSnapshot,
    version: resolvedVersion,
    ...(scope.pageId !== undefined ? { pageId: scope.pageId } : {}),
  }

  const entry: DataSetHistorySnapshot = {
    id: `${resolvedVersion}-${resolvedTimestamp}`,
    version: resolvedVersion,
    timestamp: resolvedTimestamp,
    dataSetName: snapshot.dataSetName,
    ...(scope.pageId !== undefined ? { pageId: scope.pageId } : {}),
    ...(options?.label ? { label: options.label } : {}),
    ...(options?.summary ? { summary: options.summary } : {}),
    snapshot,
    ...(options?.sourceData ? { sourceData: deepClone(options.sourceData) } : {}),
  }

  writeEnvelope(key, adapter, appendEntryToEnvelope(workingEnvelope, entry))
  return entry
}

export function formatPageDataSnapshot(
  entry: DataSetHistorySnapshot,
  indentation = 2,
): string {
  return JSON.stringify(entry.snapshot, null, indentation)
}
