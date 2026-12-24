/**
 * @module @spark-appworks/spark-component:components/display/useDisplayDataSource
 * 职责：提供 use Display Data Source 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 display-level/view-only，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * useDisplayDataSource — 轻量级数据读取 composable，供 display 组件使用
 *
 * 优先级：
 * 1. props.value（显式值）
 * 2. props.dataViewKey + props.dataMember + props.dataField（DataView 输出读取，依赖 PAGE_RUNTIME）
 * 3. props.field（从 DATA_ROW / DATA_SOURCE.currentRow 读取字段）
 */
import { computed, shallowRef, type ComputedRef } from 'vue'
import { useSparkConsume, DATA_ROW, DATA_SOURCE } from '../internal'
import { PAGE_RUNTIME } from '../internal'
import {
  FieldVisibility,
  RequestState,
  buildDataViewKey,
  resolveDataViewMember,
  type DataMember,
  type DataRow,
  type DataViewKey,
} from '@spark-appworks/spark-data'
import { usePermission } from '../../permission'
import { useDataViewEventBridge } from '../containers/runtime/useDataViewEventBridge'
import {resolveReactiveRow} from '../containers/support/scope/row-mirror-sync'

/** 向展示组件提供视图、成员与字段定位信息，也可直接提供待展示值。 */
type DisplayDataProps = {
    /** DataView 定位键。 */
dataViewKey?: DataViewKey | undefined
    /** DataView 成员名。 */
dataMember?: DataMember | `${DataMember}` | undefined
    /** DataView 成员字段路径。 */
dataField?: string | undefined
    /** 从当前行展示的字段名，取值时遵循字段权限。显式 dataField 优先用于视图绑定。 */
field?: string | undefined
    /** 当前值。 */
value?: unknown}

/** 展示组件只读结果，数值与读取状态分开传递。 */
type UseDisplayDataSourceReturn = {
  /** 当前来源允许展示的值。缺值或读取失败时不挪用外层行，也不补零。 */
  resolvedValue: ComputedRef<unknown>
  /** 当前数据查询或计算失败时显示读取失败，不能把原始异常当作字段值。 */
  readFailure: ComputedRef<string | null>
}

/** 按显式值、指定视图成员或上下文行选择展示来源，订阅本次视图变化。 */
export function useDisplayDataSource(props: DisplayDataProps): UseDisplayDataSourceReturn {
  const { sparkConsume } = useSparkConsume()
  const contextData = sparkConsume(DATA_ROW)
  const dataSource = sparkConsume(DATA_SOURCE)
  const runtime = sparkConsume(PAGE_RUNTIME)
  const permission = usePermission()
  const boundView = computed(() => {
    if (props.value !== undefined || props.dataViewKey === undefined || props.dataMember === undefined) return null
    if (!runtime) throw new Error('PAGE_RUNTIME_MISSING')
    const view = runtime.resolveView(props.dataViewKey)
    if (!view) throw new Error(`DATA_VIEW_MISSING: ${props.dataViewKey}`)
    return view
  })
  const revision = shallowRef(0)
  const refresh = () => { revision.value++ }
  useDataViewEventBridge({resolvedView: computed(() => boundView.value ?? dataSource ?? null),
    onRowsChanged: refresh, onCurrentRowChanged: refresh, onSelectedRowsChanged: refresh,
    onCleared: refresh, onRequestStateChanged: refresh, onConfigChanged: refresh,
    onSummaryChanged: refresh, onSelectionSummaryChanged: refresh,
    onEditingChanged: refresh, onMutatingChanged: refresh,
  })

  function permittedValue(value: unknown, row: DataRow | null, field: string | undefined): unknown {
    if (row === null || !field) return value
    const state = permission.resolveFieldState(field, row)
    if (state?.visibility === FieldVisibility.Hidden) return ''
    if (state?.visibility === FieldVisibility.Masked) return state.displayValue ?? '••••'
    return value
  }

  // Only data outputs follow query failure. Status members and independent static values remain usable.
  const readFailure = computed(() => {
    revision.value
    if (props.value !== undefined) return null
    const view = boundView.value
    if (!view) {
      if (!props.field || !dataSource) return null
      if (dataSource.requestState === RequestState.Failed) return '读取失败'
      return aggregateDiagnostic(dataSource.computedColumnError(props.field))
    }
    const member = props.dataMember
    if (member === 'aggregateResult' || member === 'selectionAggregateResult') {
      return view.requestState === RequestState.Failed ? '读取失败' : aggregateDiagnostic(view.aggregateError)
    }
    if (!['currentRow', 'rows', 'selectedRows', 'total', 'value'].includes(member ?? '')) return null
    if (view.requestState === RequestState.Failed) return '读取失败'
    const field = props.dataField ?? props.field
    return field && member === 'currentRow' ? aggregateDiagnostic(view.computedColumnError(field)) : null
  })

  const resolvedValue = computed(() => {
    revision.value
    if (readFailure.value) return undefined
    // 静态值优先（直接传入 value 的场景）
    const activeRow = resolveReactiveRow(contextData ?? dataSource?.currentRow)
    if (props.value !== undefined) return permittedValue(props.value, activeRow, props.field)

    // DataView 输出读取：支持 aggregateResult / currentRow / rows 等成员解析。
    if (
      props.dataViewKey !== undefined
      && props.dataMember !== undefined
    ) {
      const view = boundView.value
      if (!view) throw new Error(`DATA_VIEW_MISSING: ${props.dataViewKey}`)
      const field = props.dataField ?? props.field
      const row = view.currentRow
      if (row && field) {
        const access = view.fieldAccess(row, field)
        if (access.read === 'invisible') return ''
        if (access.read === 'masked') return '••••'
      }
      // A missing explicit member never falls through to a same-named field on the surrounding row.
      return resolveDataViewMember({
        dataViewKey: buildDataViewKey(view.tableName, view.viewId),
        dataMember: props.dataMember,
        dataField: props.dataMember === 'currentRow' ? field : props.dataField,
      }, view.dataSet)
    }

    // 从当前行数据读取字段
    if (activeRow !== null && props.field && props.field in activeRow) {
      return permittedValue(activeRow[props.field], activeRow, props.field)
    }
    return undefined
  })

  return { resolvedValue, readFailure }
}

/** 只展示已知迁移提示，避免把异常原文、公式或业务值送到界面。 */
function aggregateDiagnostic(error: Error | null): string | null {
  if (!error) return null
  if (error.message.startsWith('DATA_VIEW_REMOTE_COMPUTED_AGGREGATE:')) return '子表聚合公式尚未迁移到服务端，请在字段设计中处理'
  if (error.message.startsWith('DATA_VIEW_REMOTE_AGGREGATE:')) return '旧汇总尚未迁移到服务端，请在视图设计中处理'
  return '读取失败'
}
