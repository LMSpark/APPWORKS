/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-toolbars
 * 职责：目录页各标准表格/对话框的工具栏声明：库/表/视图/字段列表、表关系、表工作流、视图预览、应用选项与设计字段工具栏。
 * 边界：只声明按钮与禁用条件并把点击委托给前序簇的操作；禁用条件来自忙碌、选择与原查询 owner 的动作状态，不在此推导权限或保存语义。
 * AI用途：按钮缺失/禁用不符预期或点击后走错操作时从这里入手。
 */
import {computed} from 'vue'
import type {RToolbarProps} from '@spark-appworks/spark-component'
import {databaseCatalogRelationCanDeleteSelected} from '@/platform-adapters/resources/database/catalog/relation/view-ops'
import {databaseCatalogFieldBeginCreate} from '@/platform-adapters/resources/database/catalog/table/field-view-ops'
import {databaseCatalogTableCanCreate} from '@/platform-adapters/resources/database/catalog/table/view-ops'
import type {TableAndViewAction} from './use-table-and-view-action'
import type {TableAndViewDesign} from './use-table-and-view-design'
import type {TableAndViewObjects} from './use-table-and-view-objects'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewRefresh} from './use-table-and-view-refresh'
import type {TableAndViewRegister} from './use-table-and-view-register'
import type {TableAndViewRelation} from './use-table-and-view-relation'
import type {TableAndViewSelection} from './use-table-and-view-selection'
import type {TableAndViewState} from './use-table-and-view-state'

/** 工具栏簇输入：共享页面状态与各前序簇（只读取其操作与判定）。 */
export type TableAndViewToolbarsOptions = Readonly<{
  state: TableAndViewState
  action: TableAndViewAction
  projection: TableAndViewProjection
  refresh: TableAndViewRefresh
  selection: TableAndViewSelection
  register: TableAndViewRegister
  objects: TableAndViewObjects
  relation: TableAndViewRelation
  design: TableAndViewDesign
}>

/** 创建工具栏簇。 */
export function useTableAndViewToolbars(options: TableAndViewToolbarsOptions) {
  const {
    dataSet, dbView, tableView, relationView, viewPreviewView, workflowView, tableEdit, tableDesignOpen, viewDesignOpen,
    copyTableOpen, objectRegisterOpen, relationSession, workflowDesignId, objectTab, busy, revision,
  } = options.state
  const {act} = options.action
  const {
    selectedTableContext, selectedTableLabel, selectedViewLabel, databaseSelected, canDeleteSelectedTable, canDeleteSelectedView,
    activeFieldView, designSaveDisabled,
  } = options.projection
  const {refreshTableRelations, refreshTableWorkflows, refreshViewPreview, refreshDesignFields} = options.refresh
  const {syncSelectedTableCurrentRow} = options.selection
  const {openObjectRegister} = options.register
  const {beginTableRegister, openCopyTable, openDeleteSelectedTable, openDeleteSelectedView} = options.objects
  const {beginRelationCreate, beginRelationEdit, deleteSelectedRelation} = options.relation
  const {openWorkflowDesign, saveDesignFields, syncDesignMetadata} = options.design
  const relationToolbar = computed<RToolbarProps>(() => {
    revision.value
    const relations = relationView.value
    const ds = dataSet.value
    const relationId = relations?.getSelectedValues()[0]
    const canEdit = typeof relationId === 'string' && relationId.length > 0
    return {children: [
      {type: 'r-button', props: {
        label: '新增',
        disabled: busy.value || !ds || !relations || !!relationSession.value || !selectedTableContext.value,
        onClick: () => { void act(() => beginRelationCreate('child')) },
      }},
      {type: 'r-button', props: {
        label: '编辑',
        disabled: busy.value || !relations || !!relationSession.value || !canEdit,
        onClick: () => { void act(() => beginRelationEdit()) },
      }},
      {type: 'r-button', props: {
        label: '删除',
        disabled: busy.value || !ds || !relations || !databaseCatalogRelationCanDeleteSelected(relations),
        onClick: deleteSelectedRelation,
      }},
      {type: 'r-button', props: {
        label: '刷新',
        disabled: busy.value || !relations,
        onClick: () => { void act(() => refreshTableRelations()) },
      }},
    ]}
  })
  const viewPreviewToolbar = computed<RToolbarProps>(() => {
    revision.value
    const preview = viewPreviewView.value
    return {children: [
      {type: 'r-button', props: {
        label: '刷新',
        disabled: busy.value || !preview,
        onClick: () => { void act(() => refreshViewPreview()) },
      }},
    ]}
  })
  const appOptionToolbar = computed<RToolbarProps>(() => ({children: [{type: 'r-button', props: {label: '刷新', action: 'refresh'}}]}))
  const workflowToolbar = computed<RToolbarProps>(() => {
    revision.value
    const workflow = workflowView.value
    return {children: [
      {type: 'r-button', props: {
        label: '设计',
        disabled: busy.value || !!workflowDesignId.value || workflow?.selectedRows.length !== 1,
        onClick: openWorkflowDesign,
      }},
      {type: 'r-button', props: {
        label: '刷新',
        disabled: busy.value || !workflow,
        onClick: () => { void act(() => refreshTableWorkflows()) },
      }},
    ]}
  })
  const dbToolbar = computed<RToolbarProps>(() => {
    revision.value
    return {children: [
      {type: 'r-button', props: {label: '刷新', action: 'refresh'}},
    ]}
  })
  const tableToolbar = computed<RToolbarProps>(() => {
    revision.value
    const tables = tableView.value
    const db = dbView.value
    return {children: [
      {type: 'r-button', props: {
        label: '注册',
        disabled: busy.value || !!tableEdit.value || objectRegisterOpen.value || !db || !databaseSelected.value,
        onClick: () => openObjectRegister('table'),
      }},
      {type: 'r-button', props: {
        label: '新增',
        disabled: busy.value || !!tableEdit.value || !tables || !db || !databaseCatalogTableCanCreate(tables, db, tableEdit.value),
        onClick: beginTableRegister,
      }},
      {type: 'r-button', props: {
        label: '表设计',
        disabled: busy.value || !selectedTableLabel.value,
        onClick: () => { syncSelectedTableCurrentRow(); tableDesignOpen.value = true; viewDesignOpen.value = false },
      }},
      {type: 'r-button', props: {
        label: '复制',
        disabled: busy.value || !selectedTableLabel.value || copyTableOpen.value,
        onClick: () => { void openCopyTable() },
      }},
      {type: 'r-button', props: {
        label: '删除',
        disabled: busy.value || !canDeleteSelectedTable.value,
        onClick: openDeleteSelectedTable,
      }},
      {type: 'r-button', props: {label: '刷新', action: 'refresh'}},
    ]}
  })
  const viewToolbar = computed<RToolbarProps>(() => {
    revision.value
    const db = dbView.value
    return {children: [
      {type: 'r-button', props: {
        label: '注册',
        disabled: busy.value || !!tableEdit.value || objectRegisterOpen.value || !db || !databaseSelected.value,
        onClick: () => openObjectRegister('view'),
      }},
      {type: 'r-button', props: {
        label: '视图设计',
        disabled: busy.value || !selectedViewLabel.value,
        onClick: () => { viewDesignOpen.value = true; tableDesignOpen.value = false },
      }},
      {type: 'r-button', props: {
        label: '删除',
        disabled: busy.value || !canDeleteSelectedView.value,
        onClick: openDeleteSelectedView,
      }},
      {type: 'r-button', props: {label: '刷新', action: 'refresh'}},
    ]}
  })
  const childToolbar = computed<RToolbarProps>(() => ({children: [{type: 'r-button', props: {label: '刷新', action: 'refresh'}}]}))
  function buildDesignFieldToolbar(includeSave: boolean): RToolbarProps {
    revision.value
    const fields = activeFieldView.value
    const ds = dataSet.value
    const tables = tableView.value
    const db = dbView.value
    const showSync = tableDesignOpen.value && objectTab.value === 'tables'
    const tableId = tables?.getSelectedValues()[0]
    const children: RToolbarProps['children'] = []
    if (showSync) {
      children.push({type: 'r-button', props: {
        label: '新增字段',
        disabled: busy.value || !fields || fields.hasUnconfirmedSave || fields.addActionState() !== 'enabled',
        onClick: () => act(async () => {
          if (!fields || !tables) throw new Error('字段目录未就绪')
          await databaseCatalogFieldBeginCreate({fields, tables})
        }),
      }})
      children.push({type: 'r-button', props: {
        label: '同步元数据',
        disabled: busy.value || !ds || !db || !fields || typeof tableId !== 'string',
        onClick: syncDesignMetadata,
      }})
    }
    if (includeSave) {
      children.push({type: 'r-button', props: {
        label: '保存',
        disabled: designSaveDisabled.value,
        onClick: saveDesignFields,
      }})
    }
    children.push({type: 'r-button', props: {label: '刷新', disabled: busy.value, onClick: refreshDesignFields}})
    return {children}
  }
  const designFieldToolbar = computed<RToolbarProps>(() => buildDesignFieldToolbar(true))
  const tableDesignFieldToolbar = computed<RToolbarProps>(() => buildDesignFieldToolbar(false))
  return {
    relationToolbar, viewPreviewToolbar, appOptionToolbar, workflowToolbar, dbToolbar, tableToolbar, viewToolbar, childToolbar,
    designFieldToolbar, tableDesignFieldToolbar,
  }
}

/** 工具栏簇的返回形状。 */
export type TableAndViewToolbars = ReturnType<typeof useTableAndViewToolbars>
