/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-state
 * 职责：表和视图管理页的共享页面状态（DataSet 与各命名 DataView 句柄、对话框开关、忙碌/错误/提示与操作代次），供各簇组合函数显式接收。
 * 边界：只持有本次页面实例的 UI 状态；不读取目录、不保存，也不创建全局单例；页面级重新打开代次与存活标志留在页面。
 * AI用途：新增页面状态时先判断是否被多个簇共用；仅单簇使用的状态留在该簇内。
 */
import {computed, ref, shallowRef} from 'vue'
import type {ComputedRef} from 'vue'
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import type {DatabaseCatalogRelationSession} from '@/platform-adapters/resources/database/catalog/relation/form-ops'
import type {DatabaseCatalogTableEditState} from '@/platform-adapters/resources/database/catalog/table/view-ops'

/** 目录对象种类：物理表或视图；注册批次与删除确认共用，与注册对话框的对象类型同构。 */
export type TableAndViewObjectKind = 'table' | 'view'

/** 共享状态输入：导航绑定的数据空间 ID（只读计算值）。 */
export type TableAndViewStateOptions = Readonly<{scenarioId: ComputedRef<string>}>

/** 创建表和视图管理页的共享状态；每个页面实例各自创建一份。 */
export function useTableAndViewState(options: TableAndViewStateOptions) {
  const {scenarioId} = options
  const dataSet = shallowRef<DataSet>()
  const dbView = shallowRef<DataView>()
  const tableEdit = shallowRef<DatabaseCatalogTableEditState>()
  const tableDesignOpen = ref(false)
  const relationSession = shallowRef<DatabaseCatalogRelationSession>()
  const viewDesignOpen = ref(false)
  const applicationOptionOpen = ref(false)
  const copyTableOpen = ref(false)
  const objectRegisterOpen = ref(false)
  const objectRegisterType = ref<TableAndViewObjectKind>('table')
  const deleteTarget = ref<{kind: TableAndViewObjectKind; id: string; label: string} | undefined>()
  const tableView = shallowRef<DataView>()
  const viewView = shallowRef<DataView>()
  const fieldTableView = shallowRef<DataView>()
  const relationView = shallowRef<DataView>()
  const previewView = shallowRef<DataView>()
  const viewPreviewView = shallowRef<DataView>()
  const appSystemView = shallowRef<DataView>()
  const workflowView = shallowRef<DataView>()
  const fieldViewView = shallowRef<DataView>()
  const ready = ref(false), loading = ref(false), error = ref(''), revision = ref(0), objectTab = ref<string | number>('tables')
  const busy = ref(false), actionError = ref(''), message = ref(''), unregisteredHint = ref(''), unregisteredTableHint = ref('')
  const previewFailure = ref('')
  const workflowDesignId = ref('')
  /** 操作代次与选择代次：迟到结果据此丢弃；非响应式，页面释放与各簇共用同一份。 */
  const generations = {action: 0, selection: 0}
  const catalogScenarioId = computed(() => dataSet.value?.scenarioId ?? scenarioId.value)
  return {
    dataSet, dbView, tableEdit, tableDesignOpen, relationSession, viewDesignOpen, applicationOptionOpen, copyTableOpen,
    objectRegisterOpen, objectRegisterType, deleteTarget, tableView, viewView, fieldTableView, relationView, previewView,
    viewPreviewView, appSystemView, workflowView, fieldViewView, ready, loading, error, revision, objectTab, busy,
    actionError, message, unregisteredHint, unregisteredTableHint, previewFailure, workflowDesignId, generations,
    catalogScenarioId,
  }
}

/** 共享状态的返回形状，各簇组合函数以此接收。 */
export type TableAndViewState = ReturnType<typeof useTableAndViewState>
