/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-design
 * 职责：表/视图设计对话框：字段设计保存与元数据同步、关闭设计窗口，以及表工作流设计子窗口的选择、打开与关闭保护。
 * 边界：保存经 databaseCatalogDesignSavePending（正式 DataView 提交，结果由其回执表达）；工作流编辑器有未提交/忙碌/未确认状态时不得关闭；关系会话或工作流窗口打开期间不关闭表设计。
 * AI用途：设计保存无反应、同步元数据报“请先选择…”或工作流设计窗口关不掉时从这里入手。
 */
import {computed, toRaw} from 'vue'
import type {DataRow} from '@spark-appworks/spark-data'
import {databaseCatalogDesignSavePending} from '@/platform-adapters/resources/database/catalog/table/field-view-ops'
import {databaseCatalogDbSelectedId} from '@/platform-adapters/resources/database/catalog/table/view-ops'
import {databaseCatalogSyncTableMetadata} from '@/platform-adapters/resources/database/catalog/table/sync-view-ops'
import type {TableAndViewAction} from './use-table-and-view-action'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewState} from './use-table-and-view-state'

/** 页面模板 ref 持有的、设计簇需要读取的工作流设计器状态句柄。 */
export type TableAndViewDesignEditors = Readonly<{
  /** 维护表关联的工作流定义。 */
  workflowDesigner: Readonly<{value: Readonly<{hasPending: boolean; busy: boolean; unconfirmed: boolean}> | undefined}>
}>

/** 设计簇输入：共享页面状态、操作包装、投影与模板 ref 句柄。 */
export type TableAndViewDesignOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 基于当前选择执行的目录操作。 */
  action: TableAndViewAction
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
  /** 当前表、视图及关联对象的编辑工作区。 */
  editors: TableAndViewDesignEditors
}>

/** 创建设计簇。 */
export function useTableAndViewDesign(options: TableAndViewDesignOptions) {
  const {
    dataSet, dbView, tableView, fieldTableView, workflowView, relationSession, tableDesignOpen,
    viewDesignOpen, workflowDesignId, busy, message, revision,
  } = options.state
  const {act} = options.action
  const {activeFieldView, designObjectView, designExtraViews} = options.projection
  const {workflowDesigner} = options.editors
  const workflowDesignPending = computed(() => {
    const editor = workflowDesigner.value
    return editor?.hasPending === true || editor?.busy === true || editor?.unconfirmed === true
  })
  function closeWorkflowDesign(open: boolean): void {
    if (!open && !workflowDesignPending.value) workflowDesignId.value = ''
  }
  function chooseTableWorkflow(row: DataRow): void {
    workflowView.value?.setSelectedRows([toRaw(row)])
    revision.value++
  }
  function openWorkflowDesign(): void {
    if (busy.value || workflowDesignId.value) return
    const view = workflowView.value
    const row = view?.selectedRows[0]
    const tableId = tableView.value?.getSelectedValues()[0]
    if (!view || !row || view.selectedRows.length !== 1 || (tableId === undefined || tableId === '' || tableId === 0 || tableId === false) || row['tblid'] !== tableId) return
    try {
      view.captureReadRow(row, ['rowid', 'tblid'])()
      const id = view.getPkKey(row)
      if (typeof id === 'string' && id) workflowDesignId.value = id
    } catch (cause) {
      message.value = cause instanceof Error ? cause.message : String(cause)
    }
  }
  async function saveDesignFields(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const fields = activeFieldView.value
      const objectView = designObjectView.value
      if (!ds || !fields) return
      await databaseCatalogDesignSavePending({
        dataSet: ds,
        fieldView: fields,
        extraViews: designExtraViews.value,
        ...(objectView === undefined ? {} : {objectView}),
      })
    }, '已保存')
  }
  async function syncDesignMetadata(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const db = dbView.value
      const tables = tableView.value
      const fields = fieldTableView.value
      if (!ds || !db || !tables || !fields) return
      const dbId = databaseCatalogDbSelectedId(db)
      const tableId = tables.getSelectedValues()[0]
      if (!dbId) throw new Error('请先选择数据库')
      if (typeof tableId !== 'string') throw new Error('请先选择物理表')
      await databaseCatalogSyncTableMetadata({dataSet: ds, dbId, tableId, fieldView: fields})
    }, '元数据已同步')
  }
  function closeViewDesign(): void {
    viewDesignOpen.value = false
  }
  function closeTableDesign(): void {
    if (workflowDesignId.value) return
    if (relationSession.value) return
    if (workflowView.value) workflowView.value.filterExpression = undefined
    tableDesignOpen.value = false
  }
  return {
    /** 检查流程设计是否仍有待处理修改。 */
    workflowDesignPending,
      /** 结束本次关联流程编辑。 */
      closeWorkflowDesign,
      /** 选择目标表所关联的工作流。 */
      chooseTableWorkflow,
      /** 按选定对象打开流程定义。 */
      openWorkflowDesign,
      /** 提交当前设计中的字段修改。 */
      saveDesignFields,
      /** 将最新查询结果同步到设计上下文。 */
      syncDesignMetadata,
    /** 退出所选数据库视图的设计。 */
    closeViewDesign,
      /** 离开前检查并关闭当前表设计。 */
      closeTableDesign,
  }
}

/** 设计簇的返回形状。 */
export type TableAndViewDesign = ReturnType<typeof useTableAndViewDesign>
