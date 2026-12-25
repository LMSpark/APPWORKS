/**
 * @module @spark-appworks/spark-component:components/containers/layout/action/RendererButton/useActionButtonRuntime
 * 职责：提供 use Action Button Runtime 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 container-level/layout，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * useActionButtonRuntime — r-button 内置动作运行时 composable
 *
 * 封装：beforeRender 应用 → disabled 判断 → 执行。
 * RendererButton.vue 直接消费此 composable，不再持有任何 action 层内部逻辑。
 */

import { computed, inject, onActivated, onDeactivated, onScopeDispose, shallowRef, watch, type ComputedRef } from 'vue'
import { FORM_ACTION_API } from '../../../data-views/RendererForm/types'
import { Logger } from '@spark-appworks/spark-utils'
import { mergeNodeBeforeRenderProps, resolveNodeBeforeRender } from '../../../../support/beforeRender.js'
import {
  nodeToActionDescriptor,
  executeActionDescriptor,
  isActionDescriptorDisabled,
  isBuiltinAction,
  type ActionDescriptor,
  type ActionExecutionScope,
  type ActionExecutionContext,
} from '../../../../../page/actions/index'
import { getActionProps, isDataSetSavePermitted, readBoolean } from '../../../../../page/actions/executor-helpers'
import type { DataView, DataRow, SparkNode } from '@spark-appworks/spark-data'

// ── 私有：beforeRender 解析（从 view + scope 取上下文，不从 node props 取） ──

const logger = Logger('useActionButtonRuntime')

function resolveActionNode(
  action: SparkNode,
  view: DataView | null | undefined,
  scope?: ActionExecutionScope,
): SparkNode {
  const currentRow = scope?.row ?? (view?.currentRowExplicit ? view.currentRow : null)
  const dataSource = view ?? null
  const state = resolveNodeBeforeRender(action, {
    row: currentRow,
    data: currentRow,
    index: scope?.index,
    dataSource,
    host: { type: null },
  }, (message, error) => {
    logger.warn(`${message}`, error)
  })
  return mergeNodeBeforeRenderProps(action, state.propsPatch)
}

// ── 公共接口 ──────────────────────────────────────────────────────────────

/** 在按钮触发时解析当前节点所属视图、所在行及动作上下文，并报告配置问题。 */
export type ActionButtonRuntimeOptions = {
  /** 当前节点（来自 resolvedProps） */
  currentNode: ComputedRef<SparkNode>
  /** 解析关联 DataView */
  resolveView: () => DataView | null
  /** 解析作用域行（行内按钮 / currentRow） */
  resolveScopedRow: () => DataRow | undefined
  /** 构造执行上下文 */
  resolveContext: () => ActionExecutionContext
  /** 日志警告 */
  warn: (msg: string) => void}

/** 汇集按钮的内置动作描述、宿主禁用状态和触发入口，供按钮按当前上下文执行动作。 */
export type ActionButtonRuntime = {
    /** 当前按钮节点是否声明内置动作，决定是否生成并执行动作描述。 */
hasBuiltinAction: ComputedRef<boolean>
  /** 当前解析后的 ActionDescriptor（null 表示非内置或未识别） */
  actionDescriptor: ComputedRef<ActionDescriptor | null>
  /** 内置动作禁用态（含 beforeRender + disabled prop + 结构状态） */
  hostActionDisabled: ComputedRef<boolean>
  /** 每次激活独立，停用或释放后旧监听器失效。 */
  activation: ComputedRef<symbol | undefined>
  /** 执行内置动作 */
  executeAction: () => Promise<void>}

export function useActionButtonRuntime(options: ActionButtonRuntimeOptions): ActionButtonRuntime {
  const { currentNode, resolveView, resolveScopedRow, resolveContext, warn } = options
  const form = inject(FORM_ACTION_API, null)
  // 同页按钮独立释放。已发请求仍由原视图处理，旧按钮不再反馈或续接动作。
  const activation = shallowRef<symbol | undefined>(Symbol())
  onDeactivated(() => {activation.value = undefined})
  onActivated(() => {activation.value ??= Symbol()})
  onScopeDispose(() => {activation.value = undefined})
  // 同一组件可换绑动作。换回同名命令也是新的一次绑定，文案变化则不影响原操作。
  const bindingKeys = ['action', 'dataViewKey', 'command', 'resultMethod', 'resultDataViewKey']
  watch(bindingKeys.map(key => () => getActionProps(currentNode.value)[key]), () => {
    if (activation.value) activation.value = Symbol()
  }, {flush: 'sync'})
  function actionScope(): ActionExecutionScope {
    const row = resolveScopedRow()
    const scope: ActionExecutionScope = {}
    if (row) { scope.row = row; scope.index = 0 }
    const view = resolveView()
    if (view && form?.getDataSource() === view) scope.formApi = form
    return scope
  }

  const hasBuiltinAction = computed(() => isBuiltinAction(currentNode.value))

  const actionDescriptor = computed<ActionDescriptor | null>(() => {
    if (!hasBuiltinAction.value) return null
    const view = resolveView()
    const scope = actionScope()
    const resolved = resolveActionNode(currentNode.value, view, scope)
    return nodeToActionDescriptor(resolved)
  })

  const hostActionDisabled = computed<boolean>(() => {
    if (!hasBuiltinAction.value) return false
    const view = resolveView()
    const scope = actionScope()
    const resolved = resolveActionNode(currentNode.value, view, scope)

    // 静态 disabled prop（优先）
    const propsMap = getActionProps(resolved)
    if (readBoolean(propsMap['disabled']) === true) return true

    // 语义禁用（descriptor 层）
    const descriptor = nodeToActionDescriptor(resolved)
    if (!descriptor) return false
    if (descriptor.action === 'save-dataset') return !isDataSetSavePermitted(descriptor, resolveContext())
    if (!view) return false
    return isActionDescriptorDisabled(descriptor, view, scope)
  })

  async function executeAction(): Promise<void> {
    const original = activation.value
    if (!original) return
    const descriptor = actionDescriptor.value
    if (!descriptor) {
      warn(`r-button 内置动作未识别: ${String(getActionProps(currentNode.value)['action'])}`)
      return
    }
    const scope = actionScope()
    const context = resolveContext()
    await executeActionDescriptor(descriptor, {
      ...context,
      isCurrent: () => original === activation.value && context.isCurrent?.() !== false,
    }, { scope })
  }

  return { activation: computed(() => activation.value), hasBuiltinAction, actionDescriptor, hostActionDisabled, executeAction }
}
