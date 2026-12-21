/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-toolbars
 * 职责：目录页各标准表格/对话框的工具栏声明：库/表/视图/字段列表、表关系、表工作流、视图预览、应用选项与设计字段工具栏。
 * 边界：只声明按钮与禁用条件并把点击委托给前序簇的操作；禁用条件来自忙碌、选择与原查询 owner 的动作状态，不在此推导权限或保存语义。
 * AI用途：按钮缺失/禁用不符预期或点击后走错操作时从这里入手。
 */
import {computed} from 'vue'
import type {RToolbarProps} from '@spark-appworks/spark-component'
import {relationDeleteAction} from '@/platform-adapters/resources/database/catalog/relation/view-ops'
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
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 基于当前选择执行的目录操作。 */
  action: TableAndViewAction
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
  /** 按当前选择重新装载目录。 */
  refresh: TableAndViewRefresh
  /** 标识当前选中对象及其切换状态。 */
  selection: TableAndViewSelection
  /** 负责数据库对象登记和回读的操作集合。 */
  register: TableAndViewRegister
  /** 当前目录中按类型组织的数据库对象。 */
  objects: TableAndViewObjects
  /** 提供关联条件的编辑和验证能力。 */
  relation: TableAndViewRelation
  /** 处理所选数据库对象的设计修改。 */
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
    const deletion = relations && relationDeleteAction(relations)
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
        label: deletion?.phase === 'verify' ? '核验删除结果' : deletion?.phase === 'readback' ? '重新读取' : '删除',
        disabled: busy.value || !ds || !deletion,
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
    /** 为资源关系提供当前可用的操作入口。 */
    relationToolbar,
      /** 为视图预览提供当前可用的操作入口。 */
      viewPreviewToolbar,
      /** 为关联流程提供当前可用的操作入口。 */
      workflowToolbar,
      /** 为数据库目录提供当前可用的操作入口。 */
      dbToolbar,
      /** 为数据表提供当前可用的操作入口。 */
      tableToolbar,
      /** 为数据库视图提供当前可用的操作入口。 */
      viewToolbar,
      /** 为下级对象提供当前可用的操作入口。 */
      childToolbar,
    /** 为设计字段提供当前可用的操作入口。 */
    designFieldToolbar,
      /** 为表设计字段提供当前可用的操作入口。 */
      tableDesignFieldToolbar,
  }
}

/** 工具栏簇的返回形状。 */
export type TableAndViewToolbars = ReturnType<typeof useTableAndViewToolbars>
