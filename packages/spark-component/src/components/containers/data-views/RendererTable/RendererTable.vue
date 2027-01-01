<!--
@module @spark-appworks/spark-component:components/containers/data-views/RendererTable/RendererTable
职责：作为表格父组件，按自身类型和数据上下文渲染页面声明的标准子组件；页面结构只有子组件。
边界：负责 table-level/data-view-container 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 renderer table 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <!-- 布局壳：工具栏 / 过滤区 / 表格主体，方向由 toolbarPositionValue 决定 -->
  <div :class="['renderer-table-layout', `renderer-table-layout--${toolbarPositionValue}`]">
    <div v-if="incompatibleGroups.size" role="alert">组件版本不匹配，无法加载 r-column-group</div>
    <SparkComponentRenderer v-if="toolbarNode" :config="toolbarNode" />
    <SparkComponentRenderer v-if="filterSparkNode" :config="filterSparkNode" />
    <el-input v-if="props.currentPageSearch" v-model="pageSearch" clearable
      :placeholder="props.currentPageSearch.placeholder ?? '搜索当前页'" :aria-label="props.currentPageSearch.placeholder ?? '搜索当前页'" />
    <DataViewMetaBar
      :rows="dataState.rows.value"
      :columns="dataState.columns.value"
      :selected-rows="dataState.selectedRows.value"
      :total="dataState.total.value"
      :count-reported="dataState.countReported.value"
      :query-unavailable="dataState.queryUnavailable.value"
      :paginated="dataState.paginated.value"
      :page="dataState.page.value"
      :page-size="dataState.pageSize.value"
      :request-state="dataState.requestState.value"
      :mutating="dataState.mutating.value"
      :loading-error="dataState.loadingError.value"
      :mutating-error="dataState.mutatingError.value"
      :aggregate-result="dataState.aggregateResult.value"
      :aggregate-error="dataState.aggregateError.value"
      :selection-aggregate-result="dataState.selectionAggregateResult.value"
      :show-data-view-meta="props.showDataViewMeta !== false"
      :show-aggregate-summary="props.showAggregateSummary !== false"
      :show-selection-summary="props.showSelectionSummary !== false"
    >
      <template #error-actions>
        <el-button v-if="viewQueryFailed" :disabled="!canRetryViewQuery" link type="primary" @click="retryViewQuery">
          重试读取
        </el-button>
      </template>
    </DataViewMetaBar>

    <el-table
      :key="viewGeneration"
      ref="nativeTableRef"
      class="renderer-table-main"
      :data="rows"
      v-bind="elTableProps"
      v-loading="isLoading"
      :row-class-name="tableRowClassName"
      v-on="tableEvents"
      @sort-change="handleSortChange"
    >

        <!-- 列区必须直接是 el-table 的子级，不可引入透明包装层 -->
        <el-table-column
          v-if="isMultiSelect"
          type="selection"
          :width="52"
          :resizable="tableColumnResizable"
        />
        <el-table-column
          v-if="props.showRowIndex"
          type="index"
          label="#"
          :width="64"
          :resizable="tableColumnResizable"
          align="center"
        />

        <!-- 行操作列（左） -->
        <el-table-column
          v-if="hasLeftActions"
          :label="props.actionColumn?.label ?? '操作'"
          :width="props.actionColumn?.width ?? 220"
          :fixed="props.actionColumn?.fixed ? 'left' : undefined"
          :resizable="tableColumnResizable"
          header-align="center"
        >
          <template #default="scope">
            <div class="renderer-table-row-actions">
              <RendererHostScope row-item :row="toScopeRow(scope.row)" :children="actionScopeChildren" />
            </div>
          </template>
        </el-table-column>

        <!-- 配置子组件由当前父容器渲染；组合子组件在本容器内投影为单元格内容 -->
        <template
          v-for="(child, index) in normalizedContentChildNodes"
          :key="nodeId(child) ?? `r-table-child-${index}`"
        >
          <el-table-column
            v-if="child.type === 'r-column-group' && !incompatibleGroups.has(child)"
            :label="rowFragmentLabel(child)"
            :width="rowFragmentStringOrNumberProp(child, 'width')"
            :min-width="rowFragmentStringOrNumberProp(child, 'minWidth')"
            :resizable="rowFragmentResizable(child)"
            :align="rowFragmentStringProp(child, 'align')"
            :header-align="rowFragmentStringProp(child, 'headerAlign')"
            :class-name="rowFragmentStringProp(child, 'class')"
          >
            <template #default="scope">
              <RendererHostScope row-item :row="toScopeRow(scope.row)" :children="rowFragmentChildren(child)" />
            </template>
          </el-table-column>

          <SparkComponentRenderer
            v-else-if="child.type !== 'r-column-group'"
            :config="child"
          />
        </template>

        <!-- Vue 模板声明标准子组件，与配置 children 共享当前父容器上下文 -->
        <slot />

        <!-- 行操作列（右，默认） -->
        <el-table-column
          v-if="hasRightActions"
          :label="props.actionColumn?.label ?? '操作'"
          :width="props.actionColumn?.width ?? 220"
          :fixed="props.actionColumn?.fixed ? 'right' : undefined"
          :resizable="tableColumnResizable"
          header-align="center"
        >
          <template #default="scope">
            <div class="renderer-table-row-actions">
              <RendererHostScope row-item :row="toScopeRow(scope.row)" :children="actionScopeChildren" />
            </div>
          </template>
        </el-table-column>
    </el-table>

    <DisplayPagination
      v-if="showPagination"
      class="renderer-table-pagination"
      :disabled="viewQueryFailed"
      background
      :layout="props.pagination?.showJumper === false ? 'total, sizes, prev, pager, next' : 'total, sizes, prev, pager, next, jumper'"
      :page-sizes="props.pagination?.pageSizes ?? [10, 20, 50, 100]"
    />
  </div>
</template>
<script setup lang="ts">
/**
 * @description 数据表格容器，支持工具栏/筛选区/行操作等区域，自动同步当前行和选中行状态。
 * @category container
 * @binding dataViewKey-driven
 * @notes 页面只声明标准子组件 children，子组件依据父组件类型及数据上下文渲染
 * @notes 结构化区域使用 props.toolbar / props.filter / props.actions，不再使用 dock 分流
 * @notes highlightCurrentRow 必须显式声明才生效
 * @notes 提示词模板（可提取）：默认包含 toolbar/filter/actions 三块，具体动作模板见对应 props 注释。
 * @notes 提示词模板（数据绑定）：dataViewKey 使用 数据空间ID@模型名称@视图名称；统计输出使用绑定 dataMember 和 dataField 的 display 子组件。
 */
import { componentVersionMatches } from '../../../component-version.js'
import { SPARK_REGISTRY_KEY } from '../../../../core/system/keys.js'
import { computed, inject, nextTick, onBeforeUnmount, provide, ref, toRaw, toRef, watch } from 'vue'
import {
  useSparkPageComponent,
  SparkComponentRenderer,
  DATA_SOURCE,
} from '../../../internal'
import type { RTableProps, TableRowClassContext } from './RendererTable.props'
import * as SparkData from '@spark-appworks/spark-data'
import type { SparkNode, DataRow, DataView } from '@spark-appworks/spark-data'
import { createRendererTableZeroCode, type NativeTableLike } from './zero-code'
import { toSortDirection, type ElementPlusTableSortOrder } from './types'
import { useContainerDataSource } from '../view-data-source'
import { resolveEmptyState } from '../view-runtime-state'
import { buildTreeTableRows, isAlreadyNested } from '../view-tree-state'
import { useContainerToolbar } from '../../runtime/container-ui'
import { sparkColumnToAutoFieldNode } from '../../runtime/column-auto-field.js'
import RendererHostScope from '../../support/scope/RendererHostScope.vue'
import {resolveDataViewRow, resolveReactiveRow} from '../../support/scope/row-mirror-sync'
import DataViewMetaBar from '../DataViewMetaBar.vue'
import DisplayPagination from '../../../display/data-components/DisplayPagination/DisplayPagination.vue'
import { TABLE_COLUMN_RESIZABLE_KEY, TABLE_COLUMN_SORTING_KEY } from '../../../fields/context/tableColumnContext'
import { toDataRecord } from '../data-row-utils'
import {resolveDataViewEditingRow} from '../../../fields/context/dataViewEditing'

const { DataMember, RequestState, getSparkNodeChildren, nodeInputProps, nodeId } = SparkData

// ── 输入 props 与子组件预处理 ─────────────────────────────────────────

const props = withDefaults(defineProps<RTableProps>(), {
  type: 'r-table',
  showPagination: true,
})

// ── 能力注入与 DataView 解析（dataViewKey 优先，回落外部 dataSource）、向下提供 DATA_SOURCE ─────────────
const { sparkConsume, sparkProvide, registerApi, logger } = useSparkPageComponent(props)

const dataState = useContainerDataSource({
  externalDataSource: toRef(props, 'dataSource'),
  dataViewKey: toRef(props, 'dataViewKey'),
  sparkConsume,
  provideDataSource: (view: DataView) => sparkProvide(DATA_SOURCE, view),
  logger,
  logPrefix: 'RendererTable',
})

const emptyState = computed(() => resolveEmptyState(dataState))
const viewQueryFailed = computed(() => dataState.resolvedView.value !== null
  && dataState.requestState.value === RequestState.Failed)
const canRetryViewQuery = computed(() => viewQueryFailed.value && !props.disabled
  && !dataState.resultReplacementBlocked.value && !dataState.mutating.value)

async function retryViewQuery(): Promise<void> {
  const view = dataState.resolvedView.value
  if (!canRetryViewQuery.value || !view) return
  try {
    await view.requestRefresh()
  } catch (cause) {
    if (dataState.resolvedView.value === view && !view.destroyed) logger.error('RendererTable: 重试读取失败', cause)
  }
}

const explicitContentChildNodes = computed(() => getSparkNodeChildren(props.children))

const contentSourceChildNodes = computed<SparkNode[]>(() => {
  if (explicitContentChildNodes.value.length > 0 || props.autoColumns === false) {
    return explicitContentChildNodes.value
  }
  return dataState.columns.value
    .filter(column => column.isComputed !== true)
    .map(column => sparkColumnToAutoFieldNode(column, 'table'))
})

const normalizedContentChildNodes = computed<SparkNode[]>(() => {
  return contentSourceChildNodes.value.map((rawNode) => {
    const sourceProps = nodeInputProps(rawNode)
    const field = sourceProps['field'] ?? sourceProps['fieldName'] ?? sourceProps['prop'] ?? sourceProps['property']
    return (
      rawNode.type === 'r-column-group'
      || sourceProps['sortable'] !== undefined
      || typeof field !== 'string'
      || field.trim().length === 0
    )
      ? rawNode
      : { ...rawNode, props: { ...sourceProps, sortable: true } }
  })
})

// 分组直接投影为表格列，必须在行作用域创建前按当前宿主登记检查版本。
const registry = inject(SPARK_REGISTRY_KEY, undefined)
const incompatibleGroups = computed(() => new Set(normalizedContentChildNodes.value.filter(node =>
  node.type === 'r-column-group' && !componentVersionMatches(node, registry?.get(node.type)?.meta?.['componentVersion'])
)))

const {toolbarConfig: toolbarNode, toolbarPositionValue} = useContainerToolbar({
  toolbarNode: () => {
    const toolbar = props.toolbar
    if (!toolbar) return undefined
    const {dataViewKey = props.dataViewKey} = toolbar
    return {...toolbar, ...(dataViewKey !== undefined ? {dataViewKey} : {}),
      dataMember: toolbar.dataMember ?? DataMember.CurrentRow}
  },
})

const {toolbarConfig: actionsNode} = useContainerToolbar({toolbarNode: () => props.actions})

const actionScopeChildren = computed<SparkNode[]>(() => {
  return actionsNode.value ? [actionsNode.value] : []
})

const hasLeftActions = computed(
  () => actionsNode.value !== undefined && props.actions?.position === 'left'
)
const hasRightActions = computed(
  () => actionsNode.value !== undefined && (props.actions?.position ?? 'right') === 'right'
)

const filterSparkNode = computed<SparkNode | undefined>(() => {
  const filter = props.filter
  if (filter === undefined) return undefined
  const { type: _type, id, children, class: userClass, dataViewKey: resolvedDataViewKey = props.dataViewKey, ...rest } = filter
  return {
    type: 'r-filter',
    ...(id !== undefined ? { id } : {}),
    props: {
      autoFitMinWidth: '220px',
      itemSpan: 1,
      ...rest,
      ...(resolvedDataViewKey !== undefined ? { dataViewKey: resolvedDataViewKey } : {}),
      class: ['renderer-table-filter-panel', userClass].filter(Boolean).join(' '),
    },
    children: children ?? [],
  }
})

// row-fragment 列元信息统一从 props 读取（title/width/minWidth/align/...），以下为类型安全读取工具。
function rowFragmentRawProp(node: SparkNode, key: string): unknown {
  return nodeInputProps(node)[key]
}

function rowFragmentLabel(node: SparkNode): string {
  return String(rowFragmentRawProp(node, 'title') ?? '')
}

function rowFragmentStringProp(node: SparkNode, key: string): string | undefined {
  const value = rowFragmentRawProp(node, key)
  return typeof value === 'string' ? value : undefined
}

function rowFragmentStringOrNumberProp(node: SparkNode, key: string): string | number | undefined {
  const value = rowFragmentRawProp(node, key)
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

function rowFragmentBooleanProp(node: SparkNode, key: string): boolean | undefined {
  const value = rowFragmentRawProp(node, key)
  return typeof value === 'boolean' ? value : undefined
}

function rowFragmentChildren(node: SparkNode): SparkNode[] {
  return getSparkNodeChildren(node.children)
}

function toScopeRow(value: unknown): DataRow | undefined {
  return resolveDataViewRow(dataState.resolvedView.value, toDataRecord(value)) ?? undefined
}

// ── 基础 el-table props：resizable 默认 true，且与 border 联动 ──────────────────────────
const baseElTableProps = computed<Record<string, unknown>>(() => {
  const resolvedResizable = props.resizable ?? true
  const resolvedBorder = resolvedResizable === true
    ? true
    : (props.border ?? true)

  return {
    ...(props.stripe !== undefined ? { stripe: props.stripe } : {}),
    ...(props.highlightCurrentRow !== undefined ? { highlightCurrentRow: props.highlightCurrentRow } : {}),
    ...(props.rowKey !== undefined ? { rowKey: props.rowKey } : {}),
    ...(props.maxHeight !== undefined ? {maxHeight: props.maxHeight} : {}),
    border: resolvedBorder,
    resizable: resolvedResizable,
  }
})

const tableColumnResizable = computed(() => {
  const value = baseElTableProps.value['resizable']
  return typeof value === 'boolean' ? value : true
})

provide(TABLE_COLUMN_RESIZABLE_KEY, tableColumnResizable)
/** 与 DisplayPagination 对齐：有未保存修改、在途请求或查询错误时不提供表头排序。 */
const tableQuerySorting = computed(() => {
  if (!dataState.supportsQuerySorting.value) return false
  if (dataState.resultReplacementBlocked.value || dataState.mutating.value) return false
  const state = dataState.requestState.value
  if (state === RequestState.Preparing || state === RequestState.Loading || viewQueryFailed.value) return false
  return dataState.loadingError.value === null
})
provide(TABLE_COLUMN_SORTING_KEY, tableQuerySorting)

function rowFragmentResizable(node: SparkNode): boolean {
  return rowFragmentBooleanProp(node, 'resizable') ?? tableColumnResizable.value
}

const DEFAULT_TABLE_TREE_PROPS: Readonly<Record<string, unknown>> = Object.freeze({
  children: 'children',
  hasChildren: 'hasChildren',
})

// ── 筛选区透传：r-filter 自治 DataView 同步与 filterModel ─────────────────────────────
const pageSearch = ref('')
// 切换视图时释放表格内部行缓存和编辑器，避免同键旧行继续消费新视图。
const viewGeneration = ref(0)
watch(dataState.resolvedView, (view, _previous, onCleanup) => {
  viewGeneration.value++
  pageSearch.value = ''
  if (!view) return
  let baseline = JSON.stringify([view.queryContext, view.page, view.pageSize])
  const changed = () => {
    const next = JSON.stringify([view.queryContext, view.page, view.pageSize])
    if (next !== baseline) {baseline = next; pageSearch.value = ''}
  }
  view.events.on('configChanged', changed)
  view.events.on('requestStateChanged', changed)
  onCleanup(() => {view.events.off('configChanged', changed); view.events.off('requestStateChanged', changed)})
}, {immediate: true, flush: 'sync'})
const searchedRows = computed(() => {
  const search = props.currentPageSearch, view = dataState.resolvedView.value, original = dataState.rows.value
  if (!search || !view) return original
  if (dataState.treeConfig.value || isAlreadyNested(original)) throw new Error('TABLE_PAGE_SEARCH: 当前页搜索不支持树视图')
  if (!search.fields.length || search.fields.some(field => !dataState.columns.value.some(column => column.name === field))) throw new Error('TABLE_PAGE_SEARCH: 搜索字段未声明')
  const keyword = pageSearch.value.trim().toLowerCase()
  if (!keyword) return original
  dataState.editingRows.value
  return original.filter(row => search.fields.some(field => {
    if (view.fieldAccess(row, field).read !== 'visible') return false
    const value = (resolveDataViewEditingRow(view, row) ?? row)[field]
    return ['string', 'number', 'boolean'].includes(typeof value) && String(value).toLowerCase().includes(keyword)
  }))
})
const rows = computed(() => buildTreeTableRows({
  view: dataState.resolvedView.value,
  rows: searchedRows.value,
  treeConfig: dataState.treeConfig.value,
  primaryKey: dataState.primaryKey.value,
}))
const isLoading = computed(() => dataState.requestState.value === RequestState.Loading)
const showPagination = computed(() => {
  const state = dataState.requestState.value
  if (props.showPagination === false || !dataState.paginated.value || dataState.resolvedView.value?.readDenial) return false
  return dataState.paginationWithoutTotal.value || dataState.total.value > 0 || viewQueryFailed.value
    || state === RequestState.Loading || state === RequestState.Preparing
})
const { currentRow, isMultiSelect, selectedRows } = dataState

const tableRowKeyValue = computed(() =>
  dataState.primaryKey.value
  ?? dataState.treeConfig.value?.idField
)

const tableTreePropsValue = computed<Record<string, unknown> | undefined>(() => {
  if (!dataState.treeConfig.value) return undefined
  return DEFAULT_TABLE_TREE_PROPS
})

const elTableProps = computed<Record<string, unknown>>(() => {
  const result: Record<string, unknown> = { ...baseElTableProps.value }
  if (emptyState.value === 'page') result['emptyText'] = '当前页没有记录'
  if (emptyState.value === 'failed' || emptyState.value === 'pending') result['emptyText'] = ''

  if (!dataState.treeConfig.value) return result

  if (result['rowKey'] === undefined && tableRowKeyValue.value) {
    result['rowKey'] = tableRowKeyValue.value
  }

  if (result['treeProps'] === undefined && tableTreePropsValue.value) {
    result['treeProps'] = tableTreePropsValue.value
  }

  return result
})

const selectedRowIdSet = computed<Set<string | number>>(() => {
  const keyField = dataState.primaryKey.value
  const ids = new Set<string | number>()
  if (typeof keyField !== 'string' || keyField.length === 0) return ids
  for (const row of dataState.selectedRows.value) {
    const key = row[keyField]
    if (typeof key === 'string' || typeof key === 'number') ids.add(key)
  }
  return ids
})

const selectedRowRefSet = computed<Set<DataRow>>(() => new Set(dataState.selectedRows.value))

function isSelectedRow(row: DataRow): boolean {
  const keyField = dataState.primaryKey.value
  if (typeof keyField === 'string' && keyField.length > 0) {
    const key = row[keyField]
    if ((typeof key === 'string' || typeof key === 'number') && selectedRowIdSet.value.has(key)) return true
  }
  return selectedRowRefSet.value.has(toRaw(row))
}

// ── 零代码 API 桥接：filter API 已下放给 r-filter，这里仅保留 view.refresh()/选择态等 ───────────
const nativeTableRef = ref<NativeTableLike | null>(null)
let _isRestoringCurrentRow = false

const {
  dispatch,
  tableApi,
} = createRendererTableZeroCode({
  props,
  resolvedView: dataState.resolvedView,
  nativeTableRef,
  logger,
})

registerApi(tableApi)

watch([dataState.resolvedView, tableQuerySorting], async ([view, sorting]) => {
  if (sorting) return
  await nextTick()
  if (view === dataState.resolvedView.value && !sorting) await restoreNativeTableSort()
}, {immediate: true})

// 视图定位只更新高亮，不能把原生回声当作又一次用户选行。
watch(currentRow, () => {
  const generation = viewGeneration.value
  return restoreCurrentHighlight(() => generation === viewGeneration.value)
})

// 将 DataView.selectedRows 反写到 el-table 原生 checkbox，防止外部设置选中态（如 autoSelectFirst）时勾选框不亮
let _isSyncingSelection = false
async function syncNativeSelection() {
  if (_isSyncingSelection) return
  // 在 nextTick 之前先置标志，阻止 el-table 随 :data 更新而内部触发的 selection-change 写入 DataView
  _isSyncingSelection = true
  try {
    await nextTick()
    const table = nativeTableRef.value
    if (!table) return
    table.clearSelection?.()
    for (const row of rows.value) {
      if (isSelectedRow(row)) {
        table.toggleRowSelection?.(row, true)
      }
    }
  } finally {
    _isSyncingSelection = false
  }
}
watch([selectedRows, rows], syncNativeSelection, { immediate: true })

/**
 * 合并标准选择样式与调用方的纯呈现样式；不改变数据或选择。
 */
function tableRowClassName(context: TableRowClassContext) {
  return [isSelectedRow(context.row) ? 'spark-selection-row' : '', props.rowClassName?.(context) ?? ''].filter(Boolean).join(' ')
}

// ============================================================================
// 分区 8：原生事件 -> 零代码调度器
// ============================================================================

// 原生事件必须来自当前展示对象。树投影保留原行引用，不以同键副本替代。
const presented = computed(() => {
  const result = new Set<DataRow>()
  const pending = [...rows.value]
  for (const row of pending) {
    if (result.has(toRaw(row))) continue
    result.add(toRaw(row))
    const children = row['children']
    if (Array.isArray(children)) pending.push(...children.filter(SparkData.isDataRow))
  }
  return result
})
let currentEvent = 0
let selectionEvent = 0
onBeforeUnmount(() => {viewGeneration.value++})

/** 空选择和空当前行没有行身份，沿用原渲染批次判断事件来源。 */
const tableEvents = computed(() => {
  const visible = presented.value, generation = viewGeneration.value
  const active = () => visible === presented.value && generation === viewGeneration.value
  return {
    currentChange: (...args: Parameters<typeof handleCurrentChange>) => active() && handleCurrentChange(...args),
    rowClick: (...args: Parameters<typeof handleRowClick>) => active() && handleRowClick(...args),
    selectionChange: (rows: DataRow[]) => active() && handleSelectionChange(rows),
  }
})

function tableEventsAvailable() {
  const state = dataState.requestState.value
  return !props.disabled && !dataState.queryUnavailable.value && state !== RequestState.Preparing
    && state !== RequestState.Loading && state !== RequestState.Failed
}

function captureTableEvent(selection: boolean, targets: readonly DataRow[]) {
  const view = dataState.resolvedView.value
  if (!view || view.destroyed || !tableEventsAvailable()) return null
  const visible = presented.value
  const event = selection ? ++selectionEvent : ++currentEvent
  const generation = viewGeneration.value
  const previous = selection ? [...view.selectedRows] : [view.currentRow]
  // 原对象可能被原地改键，缓存的计算键不能证明业务主键仍然相同。
  const fields = [...view.effectivePkFields]
  const keys = [...previous, ...targets].filter(SparkData.isDataRow)
    .map(row => ({row, values: fields.map(field => row[field])}))
  const sameKeys = () => {
    const activeFields = view.effectivePkFields
    return fields.length === activeFields.length && fields.every((field, index) => field === activeFields[index])
      && keys.every(({row, values}) => fields.every((field, index) => Object.is(row[field], values[index])))
  }
  const unchanged = () => {
    const active = selection ? view.selectedRows : [view.currentRow]
    return previous.length === active.length && previous.every((row, index) => row === active[index])
  }
  return {view, sameKeys, current: () => event === (selection ? selectionEvent : currentEvent)
    && generation === viewGeneration.value && dataState.resolvedView.value === view
    && !view.destroyed && tableEventsAvailable() && presented.value === visible && unchanged()}
}

/** 当前行变化事件桥接。 */
async function handleCurrentChange(currentRow: DataRow | null, oldCurrentRow?: DataRow | null) {
  if (_isRestoringCurrentRow||dataState.queryUnavailable.value) return
  // el-table 在 :data 替换行对象后以 null 报告失去旧引用；DataView 仍持有有效指针时由 currentRow watch 反写，不清空 DataView。
  const view = dataState.resolvedView.value, held = view?.currentRow
  if (!currentRow && held && view.rows.includes(held)) return
  if (currentRow && !presented.value.has(toRaw(currentRow))) return
  const origin = captureTableEvent(false, currentRow ? [currentRow] : [])
  if (!origin) return
  const control = await dispatch('current-change', toRaw(currentRow) ?? null, toRaw(oldCurrentRow))
  if (!origin.current()) return
  if (!control.cancel && origin.sameKeys()) {
    origin.view.selection.setCurrentRow(toRaw(resolveReactiveRow(currentRow)))
    return
  }
  await restoreCurrentHighlight(origin.current)
}

async function restoreCurrentHighlight(current: () => boolean) {
  // 取消操作和外部定位均以渲染后仍有效的视图指针为准。
  await nextTick()
  const view = dataState.resolvedView.value
  if (!current() || !view || view.destroyed) return
  _isRestoringCurrentRow = true
  try {
    nativeTableRef.value?.setCurrentRow?.(view.currentRow ?? null)
  } finally {
    _isRestoringCurrentRow = false
  }
}

/** 行点击事件桥接。 */
async function handleRowClick(row: DataRow, column?: unknown, event?: Event) {
  if (!row || !presented.value.has(toRaw(row))) return
  const origin = captureTableEvent(false, [row])
  if (!origin) return
  // Element Plus 的 Vue 代理不能代替正式查询原行，业务回调与选择必须收到同一对象。
  const control = await dispatch('row-click', toRaw(row), column, event)
  if (!origin.current()) return
  if (control.cancel || !origin.sameKeys()) await restoreCurrentHighlight(origin.current)
  else origin.view.selection.setCurrentRow(toRaw(resolveReactiveRow(row)))
}

/** 多选变更事件桥接。 */
async function handleSelectionChange(selection: DataRow[]) {
  if (_isSyncingSelection||dataState.queryUnavailable.value) return
  if (!Array.isArray(selection) || selection.some(row => !presented.value.has(toRaw(row)))) return
  const origin = captureTableEvent(true, selection)
  if (!origin) return
  const hidden = props.currentPageSearch && pageSearch.value.trim() && isMultiSelect.value
    ? selectedRows.value.filter(row => !presented.value.has(toRaw(row))) : []
  const selected = [...hidden, ...selection]
  const targets = selected.map(row => toRaw(resolveReactiveRow(row))).filter(SparkData.isDataRow)
  if (targets.length !== selected.length) return
  const control = await dispatch('selection-change', selected.map(row => toRaw(row)))
  if (!origin.current()) return
  // 原生复选框已先变化。取消时视图没有选择事件，需主动恢复当前展示范围内的勾选。
  if (control.cancel || !origin.sameKeys()) await syncNativeSelection()
  else origin.view.selection.setSelectedRows(targets)
}

function toElementPlusSortOrder(direction: string | undefined): ElementPlusTableSortOrder | null {
  if (direction === 'asc') return 'ascending'
  if (direction === 'desc') return 'descending'
  return null
}

type NativeTableSort = Readonly<{prop: string; order: ElementPlusTableSortOrder}>

function viewNativeSort(view: DataView): NativeTableSort | null {
  const entry = view.sortExpression?.[0]
  const prop = typeof entry?.field === 'string' ? entry.field : ''
  const order = toElementPlusSortOrder(entry?.direction)
  return prop && order ? {prop, order} : null
}

/**
 * 将 el-table 表头排序呈现同步为 DataView 当前 sortExpression；拒绝排序后回退 UI。
 * 不可排序时只清除：此时列非 custom，el-table.sort() 会就地重排查询结果并颠倒同值行的服务端顺序。
 */
async function restoreNativeTableSort(): Promise<void> {
  await nextTick()
  const view = dataState.resolvedView.value, table = nativeTableRef.value
  if (!view || !table) return
  const sort = tableQuerySorting.value ? viewNativeSort(view) : null
  if (sort && typeof table.sort === 'function') table.sort(sort.prop, sort.order)
  else table.clearSort?.()
}

/** 处理排序变化（服务端排序）；Element Plus order → SortDirection */
async function handleSortChange({ prop, order }: { prop: string | null, order: ElementPlusTableSortOrder | null }) {
  const view = dataState.resolvedView.value
  if (!view?.supportsQuerySorting) return
  // el-table.sort() 回放视图排序时同样触发 sort-change；与视图一致即无变化，否则会与回退互相触发形成微任务死循环。
  const current = viewNativeSort(view)
  if (prop && order ? current?.prop === prop && current.order === order : current === null) return
  if (!tableQuerySorting.value) {
    await restoreNativeTableSort()
    return
  }
  try {
    if (!prop || !order) await view.setSort(undefined)
    else await view.setSort([{field: prop, direction: toSortDirection(order)}])
  } catch (error) {
    await restoreNativeTableSort()
    logger.error('RendererTable: setSort() 失败', error)
  }
}

</script>

<style scoped>
/* ── 布局骨架 ───────────────────────────────────────────────────────────── */

.renderer-table-layout {
  display: flex;
  gap: 12px;
  width: 100%;
}

.renderer-table-layout--top,
.renderer-table-layout--bottom {
  flex-direction: column;
}

.renderer-table-layout--bottom {
  flex-direction: column-reverse;
}

.renderer-table-layout--left,
.renderer-table-layout--right {
  align-items: flex-start;
}

.renderer-table-layout--right {
  flex-direction: row-reverse;
}

/* 表格主体：允许在 flex 容器中收缩，避免横向内容把外层撑爆。 */
.renderer-table-main {
  min-width: 0;
  flex: 1;
}

.renderer-table-filter-panel {
  width: 100%;
}

.renderer-table-pagination {
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
  white-space: normal;
}

.renderer-table-pagination :deep(> *) {
  margin-left: 0;
}

.renderer-table-pagination :deep(.el-pager) {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 100%;
}

/* 表头视觉强化：提升层次感与可读性。 */
.renderer-table-main {
  --spark-table-header-bg: linear-gradient(180deg, var(--el-fill-color-extra-light) 0%, var(--el-fill-color-light) 100%);
  --spark-table-header-bg-hover: var(--el-fill-color);
  --spark-table-header-text: var(--el-text-color-primary);
  --spark-table-header-border: var(--el-border-color-lighter);
  --spark-table-current-row-bg: var(--el-color-primary-light-9);
  --spark-table-current-row-bg-hover: var(--el-color-primary-light-8);
  --spark-table-selection-row-bg: var(--el-color-success-light-9);
  --spark-table-selection-row-bg-hover: var(--el-color-success-light-8);
  --el-table-current-row-bg-color: var(--spark-table-current-row-bg);
}

.renderer-table-main :deep(.el-table__header-wrapper th.el-table__cell) {
  background: var(--spark-table-header-bg);
  color: var(--spark-table-header-text);
  border-bottom: 1px solid var(--spark-table-header-border);
  height: 44px;
  font-weight: 600;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.renderer-table-main :deep(.el-table__header-wrapper th.el-table__cell .cell) {
  letter-spacing: 0.02em;
}

.renderer-table-main :deep(.el-table__header-wrapper th.el-table__cell.is-sortable:hover) {
  background: var(--spark-table-header-bg-hover);
}

.renderer-table-main :deep(.el-table__header-wrapper th.el-table__cell:first-child) {
  border-top-left-radius: 10px;
}

.renderer-table-main :deep(.el-table__header-wrapper th.el-table__cell:last-child) {
  border-top-right-radius: 10px;
}

/* 当前行/勾选行高亮：提升行态辨识度。 */
.renderer-table-main :deep(.el-table__body tr.current-row > td.el-table__cell) {
  background-color: var(--spark-table-current-row-bg) !important;
}

.renderer-table-main :deep(.el-table__body tr.current-row:hover > td.el-table__cell) {
  background-color: var(--spark-table-current-row-bg-hover) !important;
}

.renderer-table-main :deep(.el-table__body tr.spark-selection-row > td.el-table__cell) {
  background-color: var(--spark-table-selection-row-bg) !important;
}

.renderer-table-main :deep(.el-table__body tr.spark-selection-row:hover > td.el-table__cell) {
  background-color: var(--spark-table-selection-row-bg-hover) !important;
}

/* 左右侧工具栏布局时，工具栏内部也改为纵向堆叠。 */
.renderer-table-layout--left .renderer-table-toolbar :deep(.renderer-toolbar-lane),
.renderer-table-layout--right .renderer-table-toolbar :deep(.renderer-toolbar-lane) {
  grid-auto-flow: row;
  grid-auto-rows: max-content;
}

</style>
