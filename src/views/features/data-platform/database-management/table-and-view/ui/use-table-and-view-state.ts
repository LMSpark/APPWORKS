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
export type TableAndViewStateOptions = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: ComputedRef<string>
}>

/** 创建表和视图管理页的共享状态；每个页面实例各自创建一份。 */
export function useTableAndViewState(options: TableAndViewStateOptions) {
  const {scenarioId} = options
  const dataSet = shallowRef<DataSet>()
  const dbView = shallowRef<DataView>()
  const tableEdit = shallowRef<DatabaseCatalogTableEditState>()
  const tableDesignOpen = ref(false)
  const relationSession = shallowRef<DatabaseCatalogRelationSession>()
  const viewDesignOpen = ref(false)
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
    /** 当前调用装配的空间实例，按表和视图定位数据。 */
    dataSet,
      /** 持有数据库目录记录的查询视图。 */
      dbView,
      /** 维护所选表当前的编辑内容。 */
      tableEdit,
      /** 控制数据表设计区域的显示。 */
      tableDesignOpen,
      /** 保留当前关系的原查询和编辑状态。 */
      relationSession,
      /** 标识视图设计区是否已打开。 */
      viewDesignOpen,
      /** 标记表复制对话框是否打开。 */
      copyTableOpen,
    /** 标记对象登记界面是否已打开。 */
    objectRegisterOpen,
      /** 本次准备登记的对象类别。 */
      objectRegisterType,
      /** 本次删除确认所指向的原始对象。 */
      deleteTarget,
      /** 承载当前数据库的表目录记录。 */
      tableView,
      /** 当前库中的数据库视图目录。 */
      viewView,
      /** 提供所选表字段的视图。 */
      fieldTableView,
      /** 当前表关联的关系查询结果。 */
      relationView,
      /** 展示所选表数据的只读视图。 */
      previewView,
    /** 承载数据库视图预览结果的查询视图。 */
    viewPreviewView,
      /** 承载当前表的关联流程查询。 */
      workflowView,
      /** 提供所选数据库视图字段的查询结果。 */
      fieldViewView,
      /** 检查目录是否已经具备操作所需的上下文。 */
      ready,
      /** 标记当前目录读取是否尚未结束。 */
      loading,
      /** 保留最近一次目录操作的异常。 */
      error,
      /** 标记当前设计内容的修订号。 */
      revision,
      /** 当前显示的数据库对象类别。 */
      objectTab,
      /** 标记目录操作是否仍在处理。 */
      busy,
    /** 记录当前动作失败的原因。 */
    actionError,
      /** 展示本次目录操作结果。 */
      message,
      /** 展示尚未登记对象的处理提示。 */
      unregisteredHint,
      /** 说明当前库可登记物理表的情况。 */
      unregisteredTableHint,
      /** 装载预览失败时保留的原因。 */
      previewFailure,
      /** 指定本次设计使用的流程标识。 */
      workflowDesignId,
      /** 按装载目标区分异步请求轮次。 */
      generations,
    /** 数据库目录所绑定的场景标识。 */
    catalogScenarioId,
  }
}

/** 共享状态的返回形状，各簇组合函数以此接收。 */
export type TableAndViewState = ReturnType<typeof useTableAndViewState>
