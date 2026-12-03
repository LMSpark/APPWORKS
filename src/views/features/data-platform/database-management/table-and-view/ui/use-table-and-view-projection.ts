/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-projection
 * 职责：目录页的只读投影：当前选择与展示名、各视图加载错误、对话框门控、字段网格、预览列、注册批次状态与设计保存可用性。
 * 边界：全部由 DataView 当前状态派生并随 revision 失效；不写状态、不判定权限（动作许可来自原查询 owner），读取失败原样呈现。
 * AI用途：按钮禁用、选择标签为空、错误条不出现或设计提示列出“未装配”时从这里入手。
 */
import {computed} from 'vue'
import {
  buildDatabaseCatalogFieldGridChildren,
  databaseCatalogHasDesensitizationRules,
  databaseCatalogHasEncryptionDictionary,
  databaseCatalogHasFieldTypeDictionary,
} from '@/platform-adapters/resources/database/catalog/table/field-metadata'
import {
  DATABASE_TABLE_REGISTER_TABLE,
  DATABASE_VIEW_REGISTER_TABLE,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {databaseCatalogHasRelationCatalog} from '@/platform-adapters/resources/database/catalog/relation/view-ops'
import type {DatabaseCatalogTableContext} from '@/platform-adapters/resources/database/catalog/relation/form-ops'
import {
  databaseCatalogDbSelectedId,
  databaseCatalogTableCreateFormFields,
  databaseCatalogTableEditing,
} from '@/platform-adapters/resources/database/catalog/table/view-ops'
import {databaseCatalogDesignCanSave} from '@/platform-adapters/resources/database/catalog/table/field-view-ops'
import {databaseCatalogCanDeleteRow} from '@/platform-adapters/resources/database/catalog/object-view-ops'
import {
  databaseCatalogHasTablePreview,
  databaseCatalogHasViewPreview,
  databaseCatalogPreviewColumns,
} from '@/platform-adapters/resources/database/catalog/table/preview-view-ops'
import {
  buildDatabaseCatalogWorkflowListFields,
  databaseCatalogHasWorkflowStatusDictionary,
} from '@/platform-adapters/resources/database/catalog/workflow/metadata'
import {databaseCatalogHasWorkflowCatalog} from '@/platform-adapters/resources/database/catalog/workflow/view-ops'
import type {TableAndViewState} from './use-table-and-view-state'

/** 投影簇输入：共享页面状态。 */
export type TableAndViewProjectionOptions = Readonly<{state: TableAndViewState}>

/** 创建只读投影簇。 */
export function useTableAndViewProjection(options: TableAndViewProjectionOptions) {
  const {
    dataSet, dbView, tableView, viewView, fieldTableView, fieldViewView, relationView, viewPreviewView, appSystemView,
    workflowView, tableEdit, tableDesignOpen, viewDesignOpen, relationSession, objectRegisterType, objectTab, busy, revision,
  } = options.state
  const fieldGridChildren = computed(() => {
    revision.value
    const ds = dataSet.value
    return ds ? buildDatabaseCatalogFieldGridChildren(ds) : []
  })
  const designObjectView = computed(() => {
    revision.value
    if (tableDesignOpen.value) return tableView.value
    if (viewDesignOpen.value) return viewView.value
    return undefined
  })
  const designExtraViews = computed(() => {
    revision.value
    if (tableDesignOpen.value && relationView.value) return [relationView.value]
    return []
  })
  const selectedTableContext = computed((): DatabaseCatalogTableContext | undefined => {
    revision.value
    const tables = tableView.value
    const db = dbView.value
    if (!tables || !db) return undefined
    const tableId = tables.getSelectedValues()[0]
    if (typeof tableId !== 'string' || !tableId) return undefined
    const row = tables.rows.find(item => tables.getPkKey(item) === tableId)
    if (!row) return undefined
    const dbId = typeof row['dbid'] === 'string' && row['dbid'] ? row['dbid'] : databaseCatalogDbSelectedId(db)
    if (!dbId) return undefined
    const tableName = typeof row['tblname'] === 'string' ? row['tblname'] : tableId
    return {tableId, tableName, dbId}
  })
  const relationPeerField = computed(() => relationSession.value?.currentRole === 'master' ? 'fktbid' : 'pktbid')
  const designFieldHint = computed(() => {
    revision.value
    const ds = dataSet.value
    const base = viewDesignOpen.value
      ? '视图定义与输出字段绑定同一 DataSet；保存提交本次变更。'
      : '表头与字段均绑定同一 DataSet；保存提交本次变更。'
    if (!ds) return base
    const gaps: string[] = []
    if (!databaseCatalogHasDesensitizationRules(ds)) gaps.push('脱敏规则')
    if (!databaseCatalogHasEncryptionDictionary(ds)) gaps.push('加密字典')
    if (!databaseCatalogHasFieldTypeDictionary(ds)) gaps.push('字段类型字典')
    if (!databaseCatalogHasRelationCatalog(ds)) gaps.push('表关系 Base_TblRln')
    if (!databaseCatalogHasTablePreview(ds)) gaps.push('物理表数据预览')
    if (viewDesignOpen.value && !databaseCatalogHasViewPreview(ds)) gaps.push('视图数据预览')
    if (!databaseCatalogHasWorkflowCatalog(ds)) gaps.push('工作流 Base_WorkflowDefinition')
    else if (!databaseCatalogHasWorkflowStatusDictionary(ds)) gaps.push('工作流状态字典 workflowStatus')
    if (gaps.length === 0) return `${base} 双击单元格编辑字段。`
    return `${base} 未装配：${gaps.join('、')}，对应列降级为文本。`
  })
  const relationListError = computed(() => {revision.value; return relationView.value?.loadingError?.message ?? ''})
  const previewChildren = computed(() => {
    revision.value
    const ds = dataSet.value
    const tables = tableView.value
    if (!ds || !tables) return []
    const tableId = tables.getSelectedValues()[0]
    if (typeof tableId !== 'string') return []
    return databaseCatalogPreviewColumns(ds, tableId).map(column => ({
      type: 'r-text',
      props: {field: column.name, label: column.label, minWidth: 140, showOverflowTooltip: true},
    }))
  })
  const viewPreviewListError = computed(() => {revision.value; return viewPreviewView.value?.loadingError?.message ?? ''})
  const selectedApplicationLabel = computed(() => {
    revision.value
    const catalog = viewView.value
    const apps = appSystemView.value
    if (catalog?.getSelectedValues().length !== 1) return ''
    const row = catalog.rows.find(item => catalog.getPkKey(item) === catalog.getSelectedValues()[0])
    const modid = typeof row?.['modid'] === 'string' ? row['modid'].trim() : ''
    if (!modid) return ''
    if (!apps) return modid
    const appRow = apps.rows.find(item => apps.getPkKey(item) === modid)
    const desc = typeof appRow?.['AppDesc'] === 'string' ? appRow['AppDesc'] : ''
    const name = typeof appRow?.['AppName'] === 'string' ? appRow['AppName'] : ''
    if (desc && name) return `${desc}[${name}]`
    return modid
  })
  const workflowListFields = computed(() => {
    revision.value
    const ds = dataSet.value
    if (!ds) return []
    return buildDatabaseCatalogWorkflowListFields(ds)
  })
  const workflowListError = computed(() => {revision.value; return workflowView.value?.loadingError?.message ?? ''})
  const objectRegisterHasUnconfirmed = computed(() => {
    revision.value
    const ds = dataSet.value
    const model = objectRegisterType.value === 'table' ? DATABASE_TABLE_REGISTER_TABLE : DATABASE_VIEW_REGISTER_TABLE
    return ds?.getView(model, 'default')?.hasUnconfirmedSave === true
  })
  const objectRegisterHasPending = computed(() => {
    revision.value
    const ds = dataSet.value
    const model = objectRegisterType.value === 'table' ? DATABASE_TABLE_REGISTER_TABLE : DATABASE_VIEW_REGISTER_TABLE
    const view = ds?.getView(model, 'default')
    return view?.hasUnconfirmedSave === true || view?.dirtyTracking.hasPendingChanges() === true
  })
  const objectRegisterRequiresCancel = computed(() => {
    revision.value
    if (objectRegisterType.value !== 'table') return false
    const view = dataSet.value?.getView(DATABASE_TABLE_REGISTER_TABLE, 'default')
    if (!view) return false
    return view.rows.some(row => {
      const id = view.getPkKey(row)
      if (typeof id !== 'string' && typeof id !== 'number') return false
      return (view.getEditingRow(id) ?? row)['registrationDisposition'] === 'cancel-required'
    })
  })
  const activeFieldView = computed(() => objectTab.value === 'views' ? fieldViewView.value : fieldTableView.value)
  const activeFieldParentSelected = computed(() => {
    revision.value
    const parent = objectTab.value === 'views' ? viewView.value : tableView.value
    return parent?.getSelectedValues().length === 1
  })
  const dbListError = computed(() => {revision.value; return dbView.value?.loadingError?.message ?? ''})
  const tableEditing = computed(() => {revision.value; const v = tableView.value; return v ? databaseCatalogTableEditing(v, tableEdit.value) : undefined})
  const tableCreateFormFields = computed(() => {revision.value; return tableView.value ? databaseCatalogTableCreateFormFields(tableView.value) : []})
  const selectedDatabaseLabel = computed(() => {
    revision.value
    const view = dbView.value
    if (!view) return ''
    const id = databaseCatalogDbSelectedId(view)
    const row = view.rows.find(item => view.getPkKey(item) === id)
    const name = row?.['Name']
    return typeof name === 'string' && name ? name : id
  })
  const canLoadUnregisteredTables = computed(() => {
    revision.value
    const view = dbView.value
    return !!view && databaseCatalogDbSelectedId(view).length > 0 && !busy.value
  })
  const selectedTableLabel = computed(() => {
    revision.value
    const view = tableView.value
    if (view?.getSelectedValues().length !== 1) return ''
    const id = view.getSelectedValues()[0]
    const row = view.rows.find(item => view.getPkKey(item) === id)
    const name = row?.['tblname']
    return typeof name === 'string' && name ? name : String(id ?? '')
  })
  const selectedViewLabel = computed(() => {
    revision.value
    const view = viewView.value
    if (view?.getSelectedValues().length !== 1) return ''
    const id = view.getSelectedValues()[0]
    const row = view.rows.find(item => view.getPkKey(item) === id)
    const name = row?.['vewname']
    return typeof name === 'string' && name ? name : String(id ?? '')
  })
  const tableListError = computed(() => {revision.value; return tableView.value?.loadingError?.message ?? ''})
  const viewListError = computed(() => {revision.value; return viewView.value?.loadingError?.message ?? ''})
  const fieldListError = computed(() => {revision.value; return activeFieldView.value?.loadingError?.message ?? ''})
  const databaseSelected = computed(() => {
    revision.value
    const view = dbView.value
    if (!view) return false
    return view.getSelectedValues().length === 1
  })
  const resourceSelected = computed(() => {
    revision.value
    return activeFieldParentSelected.value
  })
  const canDeleteSelectedTable = computed(() => {
    revision.value
    const tables = tableView.value
    if (tables?.getSelectedValues().length !== 1) return false
    const id = tables.getSelectedValues()[0]
    return typeof id === 'string' && databaseCatalogCanDeleteRow(tables, id)
  })
  const canDeleteSelectedView = computed(() => {
    revision.value
    const views = viewView.value
    if (views?.getSelectedValues().length !== 1) return false
    const id = views.getSelectedValues()[0]
    return typeof id === 'string' && databaseCatalogCanDeleteRow(views, id)
  })
  const designSaveDisabled = computed(() => {
    revision.value
    const fields = activeFieldView.value
    const ds = dataSet.value
    return busy.value || !ds || !fields || !databaseCatalogDesignCanSave(fields, designObjectView.value, designExtraViews.value)
  })
  return {
    fieldGridChildren, designObjectView, designExtraViews, selectedTableContext, relationPeerField, designFieldHint,
    relationListError, previewChildren, viewPreviewListError, selectedApplicationLabel, workflowListFields, workflowListError,
    objectRegisterHasUnconfirmed, objectRegisterHasPending, objectRegisterRequiresCancel, activeFieldView, activeFieldParentSelected,
    dbListError, tableEditing, tableCreateFormFields, selectedDatabaseLabel, canLoadUnregisteredTables, selectedTableLabel,
    selectedViewLabel, tableListError, viewListError, fieldListError, databaseSelected, resourceSelected, canDeleteSelectedTable,
    canDeleteSelectedView, designSaveDisabled,
  }
}

/** 投影簇的返回形状。 */
export type TableAndViewProjection = ReturnType<typeof useTableAndViewProjection>
