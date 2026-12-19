/**
 * @module @spark-appworks/spark-component:components/containers/runtime/useDataViewEventBridge
 * 职责：提供 use Data View Event Bridge 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 component-runtime，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * useDataViewEventBridge.ts
 *
 * DataView → Vue 细粒度事件桥。
 *
 * 基于 view.events.on/off 注册容器状态回调，带 originatorId 过滤，
 * 防止 UI 与 DataView 之间循环回写。
 */

// ============================================================
// § 第 0 段：导入
// ============================================================

import { watchEffect } from 'vue'
import type { DataView, DataRow } from '@spark-appworks/spark-data'

// ============================================================
// § 类型定义
// ============================================================

/** DataView 事件名（桥接层内部统一使用）。 */
export type DataViewBridgeEventName =
  | 'currentRowChanged'
  | 'selectedRowsChanged'
  | 'rowsChanged'
  | 'cleared'
  | 'requestStateChanged'
  | 'summaryChanged'
  | 'selectionSummaryChanged'
  | 'mutatingChanged'
  | 'configChanged'
  | 'editingChanged'

type NoArgBridgeEventName = Extract<DataViewBridgeEventName, 'rowsChanged' | 'cleared' | 'summaryChanged' | 'selectionSummaryChanged' | 'configChanged' | 'editingChanged'>
type OriginatorBridgeEventName = Extract<DataViewBridgeEventName, 'currentRowChanged' | 'selectedRowsChanged'>
/** 沿用当前数据视图的请求状态，供组件接收请求变化通知。 */
type DataViewRequestState = DataView['requestState']

/** 桥接层基础上下文：用于统一错误处理、诊断与日志。 */
export type DataViewBridgeBaseContext = {
    /** 发出本次桥接通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应本次桥接通知，供分派和错误定位。 */
eventName: DataViewBridgeEventName}

/** 当前行变化时传入来源视图和新行，清空指针时新行为 null，可附带发起方标识。 */
export type CurrentRowChangedContext = {
    /** 当前行数据。 */
row: DataRow | null
    /** 触发本次行或选择变化的来源标识，供订阅方过滤自身触发的回传。 */
originatorId?: string
    /** 发出当前行切换通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应当前行切换，供分派和错误定位。 */
eventName: 'currentRowChanged'}

/** 选中行集合改变时传递本次选择、所属视图及可选的发起方标识。 */
export type SelectedRowsChangedContext = {
    /** 行数据集合。 */
rows: DataRow[]
    /** 触发本次行或选择变化的来源标识，供订阅方过滤自身触发的回传。 */
originatorId?: string
    /** 发出选中行集合变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应选中行集合变化，供分派和错误定位。 */
eventName: 'selectedRowsChanged'}

/** 通知组件从事件所属视图重新读取变化后的行集合。 */
export type RowsChangedContext = {
    /** 发出数据行集合变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应数据行集合变化，供分派和错误定位。 */
eventName: 'rowsChanged'}

/** 指出已清空的数据视图，供组件同步清除依赖该视图的展示状态。 */
export type ClearedContext = {
    /** 发出清空数据通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应清空数据，供分派和错误定位。 */
eventName: 'cleared'}

/** 关联发生请求变化的视图与该次通知携带的请求状态。 */
export type RequestStateChangedContext = {
    /** 当前运行状态。 */
state: DataViewRequestState
    /** 发出请求状态变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应请求状态变化，供分派和错误定位。 */
eventName: 'requestStateChanged'}

/** 通知组件从指定视图读取更新后的汇总结果。 */
export type SummaryChangedContext = {
    /** 发出汇总结果变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应汇总结果变化，供分派和错误定位。 */
eventName: 'summaryChanged'}

/** 指明选中行汇总发生变化的视图，供组件刷新选择范围内的统计。 */
export type SelectionSummaryChangedContext = {
    /** 发出选中行汇总变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应选中行汇总变化，供分派和错误定位。 */
eventName: 'selectionSummaryChanged'}

/** 通知组件指定视图是否正在执行数据变更。 */
export type MutatingChangedContext = {
    /** 标明视图当前是否处于数据修改过程。 */
mutating: boolean
    /** 发出修改状态变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应修改状态变化，供分派和错误定位。 */
eventName: 'mutatingChanged'}

/** 标明配置已更新的视图，供绑定组件重新读取配置。 */
export type ConfigChangedContext = {
    /** 发出视图配置变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应视图配置变化，供分派和错误定位。 */
eventName: 'configChanged'}

/** 标明编辑状态发生变化的视图，供组件同步当前编辑界面。 */
export type EditingChangedContext = {
    /** 发出编辑状态变化通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应编辑状态变化，供分派和错误定位。 */
eventName: 'editingChanged'}

/** 用发起方标识、来源视图和事件名识别当前行或选中行变更的来源。 */
export type OriginatorFilterContext = {
    /** 触发本次行或选择变化的来源标识，供订阅方过滤自身触发的回传。 */
originatorId: string | undefined
    /** 发出当前行或选择变化的来源过滤通知的原视图，回调只处理本次绑定的实例。 */
view: DataView
    /** 标明本次回调对应当前行或选择变化的来源过滤，供分派和错误定位。 */
eventName: 'currentRowChanged' | 'selectedRowsChanged'}

/**
 * DataView 事件桥接的配置项。
 *
 * 设计目标：
 * - 让调用方只声明“需要哪些事件回调”，桥接层负责注册与清理。
 * - 对 originatorId 提供统一过滤点，避免由每个调用方重复实现。
 */
export type DataViewEventBridgeOptions = {
  /** 已解析 DataView（为空时桥接层处于 detached 状态）。 */
  resolvedView: { readonly value: DataView | null }
  /** 命中该 originatorId 的事件会被过滤。 */
  ignoreOriginatorId?: string
  /** 自定义 originatorId 过滤策略（返回 false 则不分发）。 */
  shouldDispatchByOriginatorId?: (context: OriginatorFilterContext) => boolean
  /** 总开关：false 时不注册任何监听。 */
  enabled?: boolean
  /** 当 view 为空或 enabled=false 时触发（可做 UI 复位）。 */
  onDetached?: () => void
  /** 每次成功绑定到 view 时触发。 */
  onAttached?: (view: DataView) => void
  /** 当前行切换并通过来源检查后，接收新行与触发方标识。 */
  onCurrentRowChanged?: (context: CurrentRowChangedContext) => void | Promise<void>
  /** 选中行变化并通过来源检查后，接收本次选择集合和触发方标识。 */
  onSelectedRowsChanged?: (context: SelectedRowsChangedContext) => void | Promise<void>
  /** 视图数据行变化时通知当前容器重新读取行集合。 */
  onRowsChanged?: (context: RowsChangedContext) => void | Promise<void>
  /** 视图清空时通知绑定容器同步清除展示状态。 */
  onCleared?: (context: ClearedContext) => void | Promise<void>
  /** 查询请求状态变化时接收新状态及对应的视图。 */
  onRequestStateChanged?: (context: RequestStateChangedContext) => void | Promise<void>
  /** 全局汇总变化时通知容器读取更新后的汇总值。 */
  onSummaryChanged?: (context: SummaryChangedContext) => void | Promise<void>
  /** 选择范围汇总变化时通知容器刷新选中行统计。 */
  onSelectionSummaryChanged?: (context: SelectionSummaryChangedContext) => void | Promise<void>
  /** 视图开始或结束修改时接收新的修改状态。 */
  onMutatingChanged?: (context: MutatingChangedContext) => void | Promise<void>
  /** 当前视图配置变化时通知容器重新读取配置。 */
  onConfigChanged?: (context: ConfigChangedContext) => void | Promise<void>
  /** 视图编辑状态发生变化时通知当前容器同步草稿展示。 */
  onEditingChanged?: (context: EditingChangedContext) => void | Promise<void>
  /** 事件被 originatorId 过滤时触发。 */
  onIgnoredByOriginatorId?: (context: OriginatorFilterContext) => void
  /** 统一错误处理；未提供时默认抛错。 */
  onError?: (error: unknown, context: DataViewBridgeBaseContext) => void}

// ============================================================
// § 内部类型与工具
// ============================================================

type DataViewBridgeEventArgs =
  | [currentRow: DataRow | null, originatorId?: string]
  | [selectedRows: DataRow[], originatorId?: string]
  | []
  | [requestState: DataViewRequestState]
  | [mutating: boolean]

type DataViewBridgeEventHandler = {
  (...args: DataViewBridgeEventArgs): void}

type BridgeHandlerFactory = {
  (): unknown}

type BridgeRegistrationFactory = {
  enabled: boolean
  eventName: DataViewBridgeEventName
  createHandler: BridgeHandlerFactory}

function isBridgeHandler(value: unknown): value is DataViewBridgeEventHandler {
  return typeof value === 'function'
}

function createBridgeHandler(value: unknown): DataViewBridgeEventHandler | null {
  if (!isBridgeHandler(value)) return null
  return (...args: DataViewBridgeEventArgs) => value(...args)
}

/**
 * 组装 originator 过滤上下文。
 *
 * 单独抽函数是为了保持回调入参 shape 稳定，
 * 同时避免在多个分支里重复构造对象。
 */
function createOriginatorContext(
  originatorId: string | undefined,
  view: DataView,
  eventName: OriginatorBridgeEventName,
): OriginatorFilterContext {
  return { originatorId, view, eventName }
}

/**
 * 批量注册 DataView 事件并返回统一清理函数。
 *
 * 约束：
 * - 仅注册 enabled=true 的条目。
 * - 返回的 cleanup 必须幂等可重入（watchEffect 清理场景）。
 */
function registerDataViewEvents(
  view: DataView,
  registrations: readonly BridgeRegistrationFactory[],
): () => void {
  const cleanupHandlers: Array<() => void> = []

  for (const registration of registrations) {
    if (!registration.enabled) continue
    const handler = createBridgeHandler(registration.createHandler())
    if (!handler) continue
    view.events.on(registration.eventName, handler)
    cleanupHandlers.push(() => {
      view.events.off(registration.eventName, handler)
    })
  }

  return () => {
    for (const cleanup of cleanupHandlers) cleanup()
  }
}

// ============================================================
// § useDataViewEventBridge
// ============================================================

export function useDataViewEventBridge(options: DataViewEventBridgeOptions) {
  /** 统一错误出口：有 onError 就回调，否则抛出。 */
  const handleError = (error: unknown, context: DataViewBridgeBaseContext) => {
    if (options.onError) {
      options.onError(error, context)
      return
    }
    throw error
  }

  const shouldDispatchByOriginator = (
    originatorId: string | undefined,
    view: DataView,
    eventName: OriginatorBridgeEventName,
  ): boolean => {
    // 规则 1：命中固定 ignoreOriginatorId 直接过滤。
    if (options.ignoreOriginatorId && originatorId === options.ignoreOriginatorId) {
      options.onIgnoredByOriginatorId?.(createOriginatorContext(originatorId, view, eventName))
      return false
    }

    // 规则 2：命中自定义过滤策略则过滤。
    if (options.shouldDispatchByOriginatorId && !options.shouldDispatchByOriginatorId({ originatorId, view, eventName })) {
      options.onIgnoredByOriginatorId?.(createOriginatorContext(originatorId, view, eventName))
      return false
    }

    return true
  }

  /**
   * 核心事件注册与生命周期管理
   *
   * 【工作流程】
   * ┌─────────────────────────────────────────────────────────────────┐
   * │ 1. 订阅阶段：watchEffect 监听 resolvedView 变化                  │
   * │    - 若 resolvedView 存在，立即调用 onAttached 回调              │
   * │    - 注册所有启用的事件监听器到 view.events.on()                 │
   * ├─────────────────────────────────────────────────────────────────┤
   * │ 2. 事件分发：DataView.events 触发时，路由到相应回调               │
   * │    - 无参事件（rowsChanged / cleared）：直接调用回调             │
   * │    - 有参事件（currentRowChanged）：传递 row + originatorId      │
   * │    - 发起者过滤：若 originatorId 匹配 ignoreOriginatorId，跳过   │
   * ├─────────────────────────────────────────────────────────────────┤
   * │ 3. 错误隔离：每个事件回调都通过 try-catch 和 Promise.catch 保护   │
   * │    - 同步错误：立即捕获并调用 onError                            │
   * │    - 异步错误：Promise 链路保护，防止未捕获异常                  │
   * ├─────────────────────────────────────────────────────────────────┤
   * │ 4. 清理阶段：onCleanup 时自动注销所有事件监听器                  │
   * │    - 组件卸载或 resolvedView 变化时触发                          │
   * │    - 确保无内存泄漏                                              │
   * └─────────────────────────────────────────────────────────────────┘
   */
  watchEffect((onCleanup) => {
    // 全局禁用：不注册监听，通知 detached。
    if (options.enabled === false) {
      options.onDetached?.()
      return
    }

    const view = options.resolvedView.value
    // 无 view：不注册监听，通知 detached。
    if (!view) {
      options.onDetached?.()
      return
    }

    // 切换来源后到 Vue 清理前，旧事件已失效。重新绑定同一视图也不能接收上次错误。
    let active = true
    const isCurrent = () => active && !view.destroyed && options.enabled !== false && options.resolvedView.value === view
    onCleanup(() => {active = false})
    options.onAttached?.(view)

    /**
     * 统一执行包装：
     * - 同步异常：try/catch 捕获
     * - 异步异常：Promise.catch 捕获
     */
    const runWithErrorBoundary = (
      eventName: DataViewBridgeEventName,
      runner: () => void | Promise<void>,
    ) => {
      if (!isCurrent()) return
      try {
        const result = runner()
        if (result && typeof result.catch === 'function') {
          void result.catch((error) => {
            if (isCurrent()) handleError(error, { view, eventName })
          })
        }
      } catch (error) {
        if (isCurrent()) handleError(error, { view, eventName })
      }
    }

    const createNoArgBridgeHandler = <T extends NoArgBridgeEventName>(
      eventName: T,
      callback: ((context: { view: DataView; eventName: T }) => void | Promise<void>) | undefined,
    ): (() => void) =>
      () => {
        // 无参事件统一走同一包装。
        runWithErrorBoundary(eventName, () => callback?.({ view, eventName }))
      }

    const runOriginatorEvent = (
      eventName: OriginatorBridgeEventName,
      originatorId: string | undefined,
      runner: () => void | Promise<void>,
    ) => {
      if (!isCurrent() || !shouldDispatchByOriginator(originatorId, view, eventName)) return
      runWithErrorBoundary(eventName, runner)
    }

    const handleCurrentRowChanged = (row: DataRow | null, originatorId?: string) => {
      runOriginatorEvent('currentRowChanged', originatorId, () =>
        options.onCurrentRowChanged?.({
          row,
          ...(originatorId !== undefined ? { originatorId } : {}),
          view,
          eventName: 'currentRowChanged',
        })
      )
    }

    const handleSelectedRowsChanged = (rows: DataRow[], originatorId?: string) => {
      runOriginatorEvent('selectedRowsChanged', originatorId, () =>
        options.onSelectedRowsChanged?.({
          rows,
          ...(originatorId !== undefined ? { originatorId } : {}),
          view,
          eventName: 'selectedRowsChanged',
        })
      )
    }

    const handleRowsChanged = createNoArgBridgeHandler('rowsChanged', options.onRowsChanged)

    const handleCleared = createNoArgBridgeHandler('cleared', options.onCleared)

    const handleRequestStateChanged = (state: DataViewRequestState) => {
      runWithErrorBoundary('requestStateChanged', () =>
        options.onRequestStateChanged?.({ state, view, eventName: 'requestStateChanged' })
      )
    }

    const handleSummaryChanged = createNoArgBridgeHandler('summaryChanged', options.onSummaryChanged)

    const handleSelectionSummaryChanged = createNoArgBridgeHandler(
      'selectionSummaryChanged',
      options.onSelectionSummaryChanged,
    )

    const handleMutatingChanged = (mutating: boolean) => {
      runWithErrorBoundary('mutatingChanged', () =>
        options.onMutatingChanged?.({ mutating, view, eventName: 'mutatingChanged' })
      )
    }

    const handleConfigChanged = createNoArgBridgeHandler('configChanged', options.onConfigChanged)
    const handleEditingChanged = createNoArgBridgeHandler('editingChanged', options.onEditingChanged)

    const registrations: BridgeRegistrationFactory[] = []

    // 小辅助：保持注册配置集中，避免长数组字面量影响可读性。
    const addRegistration = (
      enabled: boolean,
      eventName: DataViewBridgeEventName,
      createHandler: BridgeHandlerFactory,
    ): void => {
      registrations.push({
        enabled,
        eventName,
        createHandler,
      })
    }

    addRegistration(Boolean(options.onCurrentRowChanged), 'currentRowChanged', () => handleCurrentRowChanged)
    addRegistration(Boolean(options.onSelectedRowsChanged), 'selectedRowsChanged', () => handleSelectedRowsChanged)
    addRegistration(Boolean(options.onRowsChanged), 'rowsChanged', () => handleRowsChanged)
    addRegistration(Boolean(options.onCleared), 'cleared', () => handleCleared)
    addRegistration(Boolean(options.onRequestStateChanged), 'requestStateChanged', () => handleRequestStateChanged)
    addRegistration(Boolean(options.onSummaryChanged), 'summaryChanged', () => handleSummaryChanged)
    addRegistration(Boolean(options.onSelectionSummaryChanged), 'selectionSummaryChanged', () => handleSelectionSummaryChanged)
    addRegistration(Boolean(options.onMutatingChanged), 'mutatingChanged', () => handleMutatingChanged)
    addRegistration(Boolean(options.onConfigChanged), 'configChanged', () => handleConfigChanged)
    addRegistration(Boolean(options.onEditingChanged), 'editingChanged', () => handleEditingChanged)

    onCleanup(registerDataViewEvents(view, registrations))
  })
}
