/**
 * @module @spark-appworks/spark-component:components/containers/runtime/index
 * 职责：汇总数据容器的视图来源、工具栏、布局、表单和筛选组合函数。
 * 边界：读取绑定视图并连接事件，数据操作仍由视图执行。
 * AI用途：为容器选择视图解析、筛选或事件订阅入口。
 */
export {
  useContainerDataSource,
  useContainerDataSourceEffects,
} from '../data-views/view-data-source.js'

export {
  useContainerModuleContext,
  useContainerToolbar,
  useDataViewSyncGuard,
  type ToolbarPosition,
  type ContainerToolbarState,
  type DataViewSyncGuardState,
} from './container-ui.js'

export {
  useFormDetailContainer,
} from './container-form-detail.js'

export {
  useContainerGrid,
  useCompositeItemGrid,
  normalizeGridGap,
  normalizeSpan,
  type UseContainerGridOptions,
  type ContainerGridState,
  type CompositeItemGridState,
} from './container-layout.js'

export {
  useFilterPanel,
  type FilterPanelState,
} from './container-filter.js'

export {
  useDataViewEventBridge,
  type DataViewBridgeEventName,
  type DataViewBridgeBaseContext,
  type CurrentRowChangedContext,
  type SelectedRowsChangedContext,
  type RowsChangedContext,
  type ClearedContext,
  type RequestStateChangedContext,
  type SummaryChangedContext,
  type SelectionSummaryChangedContext,
  type MutatingChangedContext,
  type OriginatorFilterContext,
  type DataViewEventBridgeOptions,
} from './useDataViewEventBridge.js'
