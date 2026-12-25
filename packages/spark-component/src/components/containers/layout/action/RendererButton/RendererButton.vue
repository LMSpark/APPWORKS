<!--
@module @spark-appworks/spark-component:components/containers/layout/action/RendererButton/RendererButton
职责：实现 RendererButton（r-button）的 Vue 渲染入口，把配置 props、数据上下文和事件桥接成用户可见的组件界面。
边界：负责 container/layout-container 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 renderer button 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <el-button
    v-if="effectiveVisible"
    :type="resolved.buttonType"
    :size="resolved.buttonSize"
    :plain="resolved.plain"
    :text="resolved.text"
    :bg="bg"
    :link="resolved.link"
    :round="resolved.round"
    :circle="resolved.circle"
    :loading="loading || executing"
    :disabled="effectiveDisabled"
    :icon="resolvedIcon"
    :auto-insert-space="autoInsertSpace"
    :color="color"
    :dark="dark"
    :onClick="createClickListener()"
  >
    {{ resolved.label }}
    <SparkComponentRenderer
      v-for="(child, index) in resolvedChildren"
      :key="nodeId(child) ?? `r-button-child-${index}`"
      :config="child"
    />
    <slot v-if="!resolvedChildren.length" />
  </el-button>
</template>

<script setup lang="ts">
/**
 * @description 声明式动作按钮，支持 action（CRUD 动作）+ template（样式预设）+ 显式 props 三层样式合并。
 * @category container
 * @binding action
 * @notes 常用 action: append-row, refresh, patch-row, delete-row, delete-selected, message-row
 */
import { computed, inject, markRaw, ref, toRaw, toRef, type Component } from 'vue'
import * as ElIcons from '@element-plus/icons-vue'
import {
  DATA_ROW,
  DATA_SOURCE,
  PAGE_RUNTIME,
  PAGE_SERVICE,
  PAGE_HOST_COMMAND,
  PAGE_ROUTE_QUERY,
  SparkComponentRenderer,
  useSparkPageComponent,
} from '../../../../internal'
import { PAGE_HOST_COMMAND_READY, PAGE_INPUTS } from '../../../../../core/capability-keys'
import { resolveButtonStyle } from '../../../../../page/actions/index'
import { matchesButtonRoute } from './button-route-visibility'
import type { RButtonProps } from './RendererButton.props'
import { usePermission } from '../../../../../permission'
import { type SparkNode, type DataView, type DataRow, type DataViewKey, getSparkNodeChildren, nodeId } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { useActionButtonRuntime } from './useActionButtonRuntime'
import {useContainerDataSource} from '../../../data-views/view-data-source'
import {FORM_ACTION_API} from '../../../data-views/RendererForm/types'
import {ROW_ITEM_CONTEXT} from '../../../support/scope/row-item-context'
import {resolveDataViewRow} from '../../../support/scope/row-mirror-sync'

type ClickHandler = {
  (...args: unknown[]): unknown}

const props = withDefaults(defineProps<RButtonProps>(), {
  type: 'r-button',
  bg: false,
  loading: false,
  autoInsertSpace: false,
  dark: false,
})

function isClickHandler(value: unknown): value is ClickHandler {
  return typeof value === 'function'
}

// ── 一、基础能力与上下文 ─────────────────────────────────────────────────
// useSparkPageComponent 负责接入可见性、禁用态、规范化 props 以及 capability 消费入口。
const { isVisible, isDisabled, resolvedProps, sparkConsume, logger } = useSparkPageComponent(props)
const rowItemContext = inject(ROW_ITEM_CONTEXT, undefined)
const formApi = inject(FORM_ACTION_API, null)
const dataState = useContainerDataSource({dataViewKey: toRef(props, 'dataViewKey'), sparkConsume,
  inheritedDataSource: () => sparkConsume(DATA_SOURCE), skipAutoLoadEffect: true, logger, logPrefix: 'RendererButton'})
// 权限能力用于模型级与行级动作授权判断。
const permission = usePermission({dataSource: resolveActionView, inheritFieldPolicy: () => props.dataViewKey === undefined})

// ── 二、动作节点建模 ─────────────────────────────────────────────────────
const currentNode = computed<SparkNode>(() => ({
  type: props.type,
  props: resolvedProps.value,
  ...(props.children !== undefined ? { children: props.children } : {}),
}))

function resolveActionView(): DataView | null {
  return dataState.resolvedView.value
}

// DATA_ROW 镜像换回所属视图原行；无主键视图的行与字段授权只认原行身份。
function resolveScopedDataRow(dataSource: DataView | null): DataRow | null {
  const dataRow = dataSource === sparkConsume(DATA_SOURCE) ? sparkConsume(DATA_ROW) : null
  const resolved = dataRow === null ? null : resolveDataViewRow(dataSource, dataRow) ?? dataRow
  // 行内按钮以本次触发行作为目标。工具栏布局镜像里的自动当前行只供展示。
  if (resolved && dataSource && !rowItemContext?.row()
    && resolved === dataSource.currentRow && !dataSource.currentRowExplicit) return null
  return resolved
}

// 优先 DATA_ROW；工具栏按钮只认显式当前行，自动首选不能当作动作目标。
function resolveScopedRow(): DataRow | undefined {
  const view = resolveActionView()
  const scoped = resolveScopedDataRow(view)
  if (scoped) return scoped
  return view?.currentRowExplicit ? view.currentRow ?? undefined : undefined
}

function resolvePermissionScopeRows(): DataRow[] {
  const dataSource = resolveActionView()
  const scoped = resolveScopedDataRow(dataSource)
  if (scoped) return [scoped]
  const action = currentNode.value.props?.['action']
  if (action === 'delete-selected' || action === 'patch-selected') {
    return dataSource?.selectionExplicit ? dataSource.selectedRows.slice() : []
  }
  if (dataSource?.selectionExplicit) return dataSource.selectedRows.slice()
  // 表单编辑继续按表单当前行核许可；工具栏自动首选只提供展示指针。
  if (formApi && dataSource && formApi.getDataSource() === dataSource) {
    const row = formApi.getCurrentRow()
    return row ? [row] : []
  }
  return dataSource?.currentRowExplicit && dataSource.currentRow ? [dataSource.currentRow] : []
}

// ── 三、内置动作运行时（beforeRender → disabled → execute） ─────────────
const { activation, hasBuiltinAction, actionDescriptor, hostActionDisabled, executeAction } = useActionButtonRuntime({
  currentNode,
  resolveView: resolveActionView,
  resolveScopedRow,
  resolveContext: () => {
    // 工具栏可能先于页面实例挂载。每次派发独立捕获实例，后续结果只归原调用。
    const pageRuntime = sparkConsume(PAGE_RUNTIME)
    const item = itemBinding.value
    return {
      isCurrent: () => !pageRuntime?.destroyed && sparkConsume(PAGE_RUNTIME) === pageRuntime && item === itemBinding.value && (!item || !!rowItemContext?.row()),
      getDataSet: (scenarioId: string) => pageRuntime?.getDataSet(scenarioId) ?? null,
      resolveView: (binding: DataViewKey) => pageRuntime?.resolveView(binding) ?? null,
      getDataSource: resolveActionView,
      getPageService: () => sparkConsume(PAGE_SERVICE),
      getRouter: () => null,
      ...(sparkConsume(PAGE_HOST_COMMAND) ? {invokeHostCommand: sparkConsume(PAGE_HOST_COMMAND)!} : {}),
      ...(sparkConsume(PAGE_INPUTS) ? {getPageInputs: sparkConsume(PAGE_INPUTS)!} : {}),
      ...(sparkConsume(PAGE_ROUTE_QUERY) ? {getRouteQuery: sparkConsume(PAGE_ROUTE_QUERY)!} : {}),
    }
  },
  warn: (msg) => logger.warn(msg),
})

// ── 四、权限判定与可见/禁用策略 ─────────────────────────────────────────
const permissionAllowed = computed(() => {
  if (!permission.isModelActionAllowed(currentNode.value)) return false

  const scopeRows = resolvePermissionScopeRows()
  if (scopeRows.length === 0) {
    return permission.isRowActionAllowed(currentNode.value, undefined)
  }
  return scopeRows.every((row) => permission.isRowActionAllowed(currentNode.value, row))
})

// 拒绝策略：hide 表示隐藏；disable 表示保留展示但不可点击。
const permissionDeniedMode = computed<'disable' | 'hide'>(() => {
  const mode = resolvedProps.value['permissionDeniedMode']
  return mode === 'hide' ? 'hide' : 'disable'
})

// 最终可见性：先看组件自身显示条件，再叠加权限策略。
const effectiveVisible = computed(() => {
  if (!isVisible.value) return false
  if (!routeQueryVisible.value) return false
  if (permissionAllowed.value) return true
  return permissionDeniedMode.value !== 'hide'
})

// 最终禁用态：权限拒绝且策略为 disable 时强制禁用；否则叠加自身与宿主禁用态。
const executing = ref(false)
const effectiveDisabled = computed(() => {
  if (executing.value || props.loading) return true
  if (!permissionAllowed.value && permissionDeniedMode.value === 'disable') {
    return true
  }
  const descriptor = actionDescriptor.value
  if (descriptor?.action === 'host-command' && sparkConsume(PAGE_HOST_COMMAND_READY)?.(descriptor.command, descriptor.input) === false) {
    return true
  }
  return isDisabled.value || resolvedProps.value['disabled'] === true || hostActionDisabled.value
})

// ── 五、视觉样式解析 ─────────────────────────────────────────────────────
// 显式 props 优先，action/template 为兜底与预设来源。
const resolved = computed(() => {
  const explicit: Record<string, unknown> = {}
  if (props.buttonType !== undefined) explicit['buttonType'] = props.buttonType
  if (props.buttonSize !== undefined) explicit['buttonSize'] = props.buttonSize
  if (props.plain !== undefined) explicit['plain'] = props.plain
  if (props.text !== undefined) explicit['text'] = props.text
  if (props.link !== undefined) explicit['link'] = props.link
  if (props.round !== undefined) explicit['round'] = props.round
  if (props.circle !== undefined) explicit['circle'] = props.circle
  if (props.icon !== undefined) explicit['icon'] = props.icon
  if (props.label !== undefined) explicit['label'] = props.label
  return resolveButtonStyle(props.action, props.template, explicit)
})

// icon 名称字符串转换为 Element Plus 图标组件。
const resolvedIcon = computed((): Component | null => {
  const name = resolved.value.icon
  if (!name) return null
  const entry = Object.entries(ElIcons).find(([key]) => key === name)
  return entry ? markRaw(entry[1]) : null
})

// children 统一规范化，避免模板层处理原始 mixed children。
const resolvedChildren = computed(() => getSparkNodeChildren(props.children))

// ── 六、业务 click 处理器解析 ───────────────────────────────────────────
// 支持 props.on.click 和 props.onClick 两种声明式入口。
const resolvedOnClick = computed<((...args: unknown[]) => unknown) | null>(() => {
  const on = resolvedProps.value['on']
  if (isRecord(on)) {
    const click = on['click']
    if (isClickHandler(click)) return click
  }
  const onClick = resolvedProps.value['onClick']
  if (isClickHandler(onClick)) return onClick
  return null
})

// ── 七、点击执行流 ─────────────────────────────────────────────────────
// 能力表不是响应式数据。每次渲染绑定当时的页面，首次迟到的实例可在点击时接入。
// 自定义动作换回同一函数也属于新绑定。文案、忙碌态和内置动作不参与回调身份。
// 仅跟踪所属行宿主。工具栏游标变化不换绑行按钮，渲染时也不遍历整张表。
const itemBinding = computed(() => rowItemContext && toRaw(rowItemContext.view()) === toRaw(resolveActionView())
  ? {source: toRaw(rowItemContext.source())} : null)
const callbackBinding = computed(() => ({item: itemBinding.value, handler: hasBuiltinAction.value ? null : resolvedOnClick.value}))
function createClickListener() {
  const binding = callbackBinding.value
  const original = activation.value
  let owner = sparkConsume(PAGE_RUNTIME)
  return (event: MouseEvent) => {
    if (!original || original !== activation.value || binding !== callbackBinding.value) return
    const current = sparkConsume(PAGE_RUNTIME)
    owner ??= current
    if (owner !== current || owner?.destroyed) return
    return handleClick(event)
  }
}

async function handleClick(event: MouseEvent): Promise<void> {
  // 同一渲染周期内也可能连续派发；只锁定发起按钮，直到本次动作链结束。
  if (!effectiveVisible.value || effectiveDisabled.value) return
  executing.value = true
  try { await dispatchClick(event) }
  finally { executing.value = false }
}

async function dispatchClick(event: MouseEvent): Promise<void> {
  if (hasBuiltinAction.value) {
    if (itemBinding.value && !rowItemContext?.row()) return
    await executeAction()
    return
  }

  const onClick = resolvedOnClick.value
  if (!onClick) return
  const view = resolveActionView()
  if (rowItemContext && toRaw(rowItemContext.view()) === toRaw(view)) {
    const row = rowItemContext.row()
    if (!row) {logger.warn('自定义行项动作的原DataView行已失效'); return}
    await onClick(row, event)
    return
  }
  await onClick(event)
}

const routeQueryVisible = computed(() => matchesButtonRoute(props, sparkConsume(PAGE_ROUTE_QUERY)?.()))
</script>
