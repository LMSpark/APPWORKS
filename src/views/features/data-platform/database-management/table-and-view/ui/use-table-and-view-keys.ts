/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-keys
 * 职责：表和视图管理页各标准组件消费的 DataView 绑定键与列表过滤配置。
 * 边界：键只由当前数据空间 ID 与命名视图是否已装配推导；不读取数据、不授予权限，也不把键当正式行身份。
 * AI用途：组件提示找不到 DataView、键与场景不一致或过滤条件缺失时从这里入手。
 */
import {computed} from 'vue'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import type {RFilterProps} from '@spark-appworks/spark-component'
import {
  DATABASE_CATALOG_APP_SYSTEM_MODEL,
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_CATALOG_COPY_INPUT_VIEW,
  DATABASE_CATALOG_DB_MODEL,
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_FIELD_TABLE_VIEW,
  DATABASE_CATALOG_FIELD_VIEW_VIEW,
  DATABASE_CATALOG_RELATION_MODEL,
  DATABASE_CATALOG_RELATION_PEER_VIEW,
  DATABASE_CATALOG_RELATION_TABLE_VIEW,
  DATABASE_CATALOG_TABLE_MODEL,
  DATABASE_CATALOG_VIEW_MODEL,
  DATABASE_CATALOG_WORKFLOW_MODEL,
  DATABASE_CATALOG_WORKFLOW_TABLE_VIEW,
  DATABASE_TABLE_REGISTER_TABLE,
  DATABASE_UNREGISTERED_TABLE_NAMES_TABLE,
  DATABASE_UNREGISTERED_VIEW_NAMES_TABLE,
  DATABASE_VIEW_REGISTER_TABLE,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {
  DATABASE_CATALOG_DB_FILTER_FIELDS,
  DATABASE_CATALOG_TABLE_FILTER_FIELDS,
  DATABASE_CATALOG_VIEW_FILTER_FIELDS,
} from '@/platform-adapters/resources/database/catalog/list-metadata'
import {DATABASE_CATALOG_WORKFLOW_FILTER_FIELDS} from '@/platform-adapters/resources/database/catalog/workflow/metadata'
import {
  DATABASE_TABLE_PREVIEW_RESULT_TABLE,
  DATABASE_VIEW_PREVIEW_RESULT_TABLE,
} from '@/platform-adapters/resources/database/catalog/table/preview-view-ops'
import type {TableAndViewState} from './use-table-and-view-state'

/** 键簇输入：共享页面状态。 */
export type TableAndViewKeysOptions = Readonly<{state: TableAndViewState}>

/** 创建键与过滤配置簇。 */
export function useTableAndViewKeys(options: TableAndViewKeysOptions) {
  const {
    catalogScenarioId, revision, objectTab, objectRegisterType, relationView, previewView, viewPreviewView, appSystemView,
    workflowView,
  } = options.state
  const dbListFilter = computed<RFilterProps>(() => ({
    autoQuery: true,
    collapsible: true,
    defaultCollapsed: true,
    children: DATABASE_CATALOG_DB_FILTER_FIELDS,
  }))
  const tableListFilter = computed<RFilterProps>(() => ({
    autoQuery: true,
    children: DATABASE_CATALOG_TABLE_FILTER_FIELDS,
  }))
  const viewListFilter = computed<RFilterProps>(() => ({
    autoQuery: true,
    children: DATABASE_CATALOG_VIEW_FILTER_FIELDS,
  }))
  const relationPeerKey = computed(() => buildDataViewKey(DATABASE_CATALOG_TABLE_MODEL,
    DATABASE_CATALOG_RELATION_PEER_VIEW, catalogScenarioId.value))
  const dbKey = computed(() => buildDataViewKey(DATABASE_CATALOG_DB_MODEL, 'default', catalogScenarioId.value))
  const tableKey = computed(() => buildDataViewKey(DATABASE_CATALOG_TABLE_MODEL, 'default', catalogScenarioId.value))
  const viewKey = computed(() => buildDataViewKey(DATABASE_CATALOG_VIEW_MODEL, 'default', catalogScenarioId.value))
  const fieldKey = computed(() => buildDataViewKey(DATABASE_CATALOG_FIELD_MODEL,
    objectTab.value === 'views' ? DATABASE_CATALOG_FIELD_VIEW_VIEW : DATABASE_CATALOG_FIELD_TABLE_VIEW, catalogScenarioId.value))
  const relationKey = computed(() => {
    revision.value
    if (!relationView.value) return ''
    return buildDataViewKey(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW, catalogScenarioId.value)
  })
  const previewKey = computed(() => {
    revision.value
    if (!previewView.value) return ''
    return buildDataViewKey(DATABASE_TABLE_PREVIEW_RESULT_TABLE, 'default', catalogScenarioId.value)
  })
  const viewPreviewKey = computed(() => {
    revision.value
    if (!viewPreviewView.value) return ''
    return buildDataViewKey(DATABASE_VIEW_PREVIEW_RESULT_TABLE, 'default', catalogScenarioId.value)
  })
  const appSystemKey = computed(() => {
    revision.value
    if (!appSystemView.value) return ''
    return buildDataViewKey(DATABASE_CATALOG_APP_SYSTEM_MODEL, 'default', catalogScenarioId.value)
  })
  const workflowKey = computed(() => {
    revision.value
    if (!workflowView.value) return ''
    return buildDataViewKey(DATABASE_CATALOG_WORKFLOW_MODEL, DATABASE_CATALOG_WORKFLOW_TABLE_VIEW, catalogScenarioId.value)
  })
  const workflowFilter = computed<RFilterProps>(() => ({
    autoQuery: false,
    firstPageOnSearch: true,
    queryOnReset: true,
    showExpressionEditor: false,
    showDataViewMeta: false,
    children: DATABASE_CATALOG_WORKFLOW_FILTER_FIELDS,
  }))
  const unregisteredTableNamesKey = computed(() => buildDataViewKey(DATABASE_UNREGISTERED_TABLE_NAMES_TABLE, 'default', catalogScenarioId.value))
  const unregisteredViewNamesKey = computed(() => buildDataViewKey(DATABASE_UNREGISTERED_VIEW_NAMES_TABLE, 'default', catalogScenarioId.value))
  const commandInputKey = computed(() => buildDataViewKey(DATABASE_CATALOG_COMMAND_INPUT_TABLE, 'default', catalogScenarioId.value))
  const copyInputKey = computed(() => buildDataViewKey(
    DATABASE_CATALOG_COMMAND_INPUT_TABLE,
    DATABASE_CATALOG_COPY_INPUT_VIEW,
    catalogScenarioId.value,
  ))
  const objectRegisterProgressKey = computed(() => buildDataViewKey(
    objectRegisterType.value === 'table' ? DATABASE_TABLE_REGISTER_TABLE : DATABASE_VIEW_REGISTER_TABLE,
    'default', catalogScenarioId.value,
  ))
  const objectRegisterListKey = computed(() => objectRegisterType.value === 'table' ? unregisteredTableNamesKey.value : unregisteredViewNamesKey.value)
  return {
    dbListFilter, tableListFilter, viewListFilter, relationPeerKey, dbKey, tableKey, viewKey, fieldKey, relationKey, previewKey,
    viewPreviewKey, appSystemKey, workflowKey, workflowFilter, commandInputKey, copyInputKey, objectRegisterProgressKey,
    objectRegisterListKey,
  }
}

/** 键簇的返回形状。 */
export type TableAndViewKeys = ReturnType<typeof useTableAndViewKeys>
