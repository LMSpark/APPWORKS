<!--
@module app:views/features/data-platform/database-management/table-and-view/ui/table-and-view-page
职责：库/表/视图/字段目录；登记与字段维护经 DataSet.saveChanges；标准字段子组件消费正式列元数据并绑定所属 DataView。
边界：目录、设计和命令使用各自的命名视图，切换目标前核对待处理编辑。
AI用途：检查数据库定位、表视图联动、登记和关系预检的调用顺序。
-->
<template>
  <section class="table-and-view-page">
    <header><h1>表和视图管理</h1><p>登记库/表并维护字段目录；读写均经同一 DataSet。</p></header>
    <p v-if="loading" role="status">正在读取目录…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="ready">
      <p v-if="dbListError" role="alert">{{ dbListError }}</p>
      <p v-if="message" role="status">{{ message }}</p>
      <div class="table-and-view-layout">
        <section class="table-and-view-sidebar">
          <h2>数据库列表</h2>
          <div :inert="busy || !!tableEdit">
            <RendererTable :data-view-key="dbKey" :children="DATABASE_CATALOG_DB_LIST_FIELDS" :toolbar="dbToolbar" :filter="dbListFilter" :stripe="true"
              :on-current-change="guardCatalogCurrentChange" :on-row-click="chooseDatabase"
              :highlight-current-row="true" :show-pagination="true" :show-data-view-meta="false" />
          </div>
        </section>
        <section v-if="databaseSelected" class="table-and-view-main">
          <RendererTabs v-model="objectTab">
            <RendererTabPane name="tables" label="表" :index="0">
              <p v-if="tableListError" role="alert">{{ tableListError }}</p>
              <RendererTable :data-view-key="tableKey" :children="DATABASE_CATALOG_TABLE_LIST_FIELDS" :toolbar="tableToolbar" :filter="tableListFilter" :stripe="true" :show-pagination="true" :show-data-view-meta="false"
                :on-current-change="guardCatalogCurrentChange" :on-row-click="chooseTable" :highlight-current-row="true" />
            </RendererTabPane>
            <RendererTabPane name="views" label="视图" :index="1" :lazy="true">
              <p v-if="viewListError" role="alert">{{ viewListError }}</p>
              <RendererTable :data-view-key="viewKey" :children="DATABASE_CATALOG_VIEW_LIST_FIELDS" :toolbar="viewToolbar" :filter="viewListFilter" :stripe="true" :show-pagination="true" :show-data-view-meta="false"
                :on-current-change="guardCatalogCurrentChange" :on-row-click="chooseView" :highlight-current-row="true" />
            </RendererTabPane>
          </RendererTabs>
          <section v-if="resourceSelected" class="table-and-view-fields">
            <h2>字段</h2>
            <p v-if="fieldListError" role="alert">{{ fieldListError }}</p>
            <RendererTable :data-view-key="fieldKey" :children="fieldGridChildren" :toolbar="childToolbar" :stripe="true" :show-pagination="true" :show-data-view-meta="false" />
          </section>
          <p v-else class="table-and-view-hint">选择一张表或视图以查看字段目录。</p>
        </section>
        <p v-else class="table-and-view-hint">请从左侧选择数据库（连接已在服务器管理配置，本页不再重复选择服务器）。</p>
      </div>
      <RegisterDialog v-if="objectRegisterOpen"
        :database-label="selectedDatabaseLabel" :object-type="objectRegisterType"
        :list-key="objectRegisterListKey" :progress-key="objectRegisterProgressKey"
        :command-input-key="commandInputKey" :busy="busy"
        :has-unconfirmed="objectRegisterHasUnconfirmed" :has-pending="objectRegisterHasPending"
        :requires-cancel="objectRegisterRequiresCancel"
        :load-list="loadObjectRegisterList"
        @update:object-type="value => objectRegisterType = value"
        @cancel="closeObjectRegister" @confirm="confirmObjectRegister" @verify="verifyObjectRegister"
        @discard-pending="discardPendingObjectRegister" />
      <AddTableDialog v-if="tableEditing"
        :table-key="tableKey" :fields="tableCreateFormFields" :database-label="selectedDatabaseLabel" :editing="tableEditing"
        :busy="busy" :action-error="actionError" :unregistered-hint="unregisteredTableHint"
        :can-load-unregistered="canLoadUnregisteredTables"
        @cancel="cancelTableRegister" @save="saveTableRegister" @load-unregistered="loadUnregisteredTableNames" />
      <RendererDialog v-if="workflowDesignId" :model-value="true" title="数据工作流设计" :data-view-key="workflowKey"
        :close-disabled="workflowDesignPending" @update:model-value="closeWorkflowDesign">
        <WorkflowDesign ref="workflowDesigner" :rowid="workflowDesignId" />
      </RendererDialog>
      <TableDesignDialog v-if="tableDesignOpen"
        title="表设计" :object-meta-key="tableKey"
        :object-header-children="DATABASE_CATALOG_TABLE_DESIGN_HEADER_FIELDS"
        :field-key="fieldKey" :field-children="fieldGridChildren"
        :relation-key="relationKey" :relation-list-fields="DATABASE_CATALOG_RELATION_LIST_FIELDS"
        :relation-toolbar="relationToolbar" :relation-error="relationListError"
        :on-workflow-row-click="chooseTableWorkflow" :workflow-key="workflowKey" :workflow-list-fields="workflowListFields" :workflow-toolbar="workflowToolbar"
        :workflow-filter="workflowFilter" :workflow-error="workflowListError"
        :preview-key="previewKey" :preview-children="previewChildren" :preview-error="previewFailure"
        :toolbar="tableDesignFieldToolbar" :save-disabled="designSaveDisabled"
        :busy="busy || !!workflowDesignId" :error="fieldListError" :on-relation-row-click="chooseRelation" @close="closeTableDesign"
        @save="saveDesignFields"
        @open-preview="() => { void act(() => refreshTablePreview()) }" @open-workflow="refreshTableWorkflows" />
      <TableRelationDialog v-if="relationSession && relationKey"
        :data-view-key="relationKey" :peer-data-view-key="relationPeerKey" :peer-field="relationPeerField"
        :session="relationSession" :current-table-label="selectedTableLabel"
        :columns="relationExpressionColumns" :function-context="relationExpressionContext"
        :expression-loading="relationExpressionLoading" :expression-error="relationExpressionError" :expression-warning="relationExpressionWarning"
        :on-expression-editing-change="value => setRelationExpressionEditing(relationSession!, value)"
        :busy="relationEditorBusy" :unconfirmed="relationView?.hasUnconfirmedSave === true" :action-error="actionError"
        :on-peer-change="onRelationPeerChange"
        @switch-role="switchRelationRole"
        @cancel="cancelRelationDialog" @save="saveRelationDialog" />
      <CopyTableDialog v-if="copyTableOpen"
        :data-view-key="copyInputKey" :busy="busy" :action-error="actionError"
        @cancel="cancelCopyTable" @save="saveCopyTable" />
      <ViewDesignDialog v-if="viewDesignOpen"
        title="视图设计" :object-label="selectedViewLabel" :object-meta-key="viewKey"
        :design-form-children="DATABASE_CATALOG_VIEW_DESIGN_FORM_FIELDS"
        :application-label="selectedApplicationLabel"
        :field-key="fieldKey" :field-children="fieldGridChildren"
        :toolbar="designFieldToolbar" :hint="designFieldHint"
        :preview-key="viewPreviewKey" :preview-toolbar="viewPreviewToolbar" :preview-error="viewPreviewListError"
        :busy="busy" :error="fieldListError" @close="closeViewDesign" @open-preview="refreshViewPreview"
        @pick-application="openPicker" />
      <DataViewEntityPickerDialog v-if="pickerTarget" title="选择应用" :data-view-key="candidateKey"
        :required-fields="applicationLabelFields" :is-target-current="pickerTarget.isCurrent" show-refresh
        :pending="busy" :issue="actionError" confirm-label="确定" missing-selection-message="请选择应用"
        @close="closePicker" @choose="chooseApplication" />
      <RendererDialog v-if="deleteTarget" :model-value="true" title="删除确认" :width="420" :close-disabled="busy || deletePhase === 'verify'" @update:model-value="closeDelete">
        <p v-if="deletePhase === 'verify'">删除结果尚未确认。只核验原提交，不会再次删除。</p>
        <p v-else-if="deletePhase === 'readback'">删除已确认，请重新读取原目录。</p>
        <p v-else>确认删除{{ deleteTarget.kind === 'table' ? '表' : '视图' }}「{{ deleteTarget.label }}」吗？</p>
        <p v-if="actionError" role="alert">{{ actionError }}</p>
        <template #footer>
          <RendererButton label="取消" :disabled="busy || deletePhase === 'verify'" @click="closeDelete" />
          <RendererButton :label="deletePhase === 'verify' ? '核验删除结果' : deletePhase === 'readback' ? '重新读取' : '删除'"
            :disabled="busy" @click="confirmObjectDelete" />
        </template>
      </RendererDialog>
      <p v-if="actionError && !deleteTarget" role="alert">{{ actionError }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {catalogDeletePhase} from '@/platform-adapters/resources/database/catalog/object-view-ops'
import {useRoute} from 'vue-router'
import WorkflowDesign from '@/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-design-page.vue'
import {NativePageRuntimeSession, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import * as SparkComponent from '@spark-appworks/spark-component'
import {
  DATABASE_CATALOG_TABLE_DESIGN_HEADER_FIELDS,
  DATABASE_CATALOG_VIEW_DESIGN_FORM_FIELDS,
} from '@/platform-adapters/resources/database/catalog/object-design-metadata'
import {
  DATABASE_CATALOG_DB_MODEL,
  DATABASE_CATALOG_TABLE_MODEL,
  DATABASE_CATALOG_VIEW_MODEL,
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_FIELD_TABLE_VIEW,
  DATABASE_CATALOG_FIELD_VIEW_VIEW,
  DATABASE_CATALOG_RELATION_MODEL,
  DATABASE_CATALOG_RELATION_TABLE_VIEW,
  DATABASE_CATALOG_WORKFLOW_MODEL,
  DATABASE_CATALOG_WORKFLOW_TABLE_VIEW,
  LowcodeDatabaseTableView,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {DATABASE_CATALOG_RELATION_LIST_FIELDS} from '@/platform-adapters/resources/database/catalog/relation/metadata'
import {databaseCatalogRelationRelease} from '@/platform-adapters/resources/database/catalog/relation/form-ops'
import {databaseCatalogSyncCommandInput} from '@/platform-adapters/resources/database/catalog/db-view-ops'
import RegisterDialog from './dialogs/register-dialog.vue'
import AddTableDialog from './dialogs/add-table-dialog.vue'
import CopyTableDialog from './dialogs/copy-table-dialog.vue'
import TableDesignDialog from './dialogs/table-design-dialog.vue'
import TableRelationDialog from './dialogs/table-relation-dialog.vue'
import ViewDesignDialog from './dialogs/view-design-dialog.vue'
import {useViewApplicationPicker} from './use-view-application-picker'
import {
  DATABASE_CATALOG_DB_LIST_FIELDS,
  DATABASE_CATALOG_TABLE_LIST_FIELDS,
  DATABASE_CATALOG_VIEW_LIST_FIELDS,
} from '@/platform-adapters/resources/database/catalog/list-metadata'
import {
  DATABASE_TABLE_PREVIEW_RESULT_TABLE,
  DATABASE_VIEW_PREVIEW_RESULT_TABLE,
} from '@/platform-adapters/resources/database/catalog/table/preview-view-ops'
import {useTableAndViewAction} from './use-table-and-view-action'
import {useTableAndViewDesign} from './use-table-and-view-design'
import {useTableAndViewKeys} from './use-table-and-view-keys'
import {useTableAndViewObjects} from './use-table-and-view-objects'
import {useTableAndViewProjection} from './use-table-and-view-projection'
import {useTableAndViewRefresh} from './use-table-and-view-refresh'
import {useTableAndViewRegister} from './use-table-and-view-register'
import {useTableAndViewRelation} from './use-table-and-view-relation'
import {useTableAndViewRelationExpression} from './use-table-and-view-relation-expression'
import {useTableAndViewRelationValidation} from './use-table-and-view-relation-validation'
import {useTableAndViewSelection} from './use-table-and-view-selection'
import {useTableAndViewState} from './use-table-and-view-state'
import {useTableAndViewToolbars} from './use-table-and-view-toolbars'

const {DataViewEntityPickerDialog, PAGE_RUNTIME, RendererTable, RendererTabs, RendererTabPane, RendererDialog, RendererButton, useSparkComponent} = SparkComponent

const route = useRoute()
const scenarioId = computed(() => typeof route.meta['blueprintScenarioId'] === 'string' ? route.meta['blueprintScenarioId'].trim() : '')
const requestedDatabaseId = computed((): Readonly<{provided: boolean; value?: string; error?: string}> => {
  if (!Object.hasOwn(route.query, 'databaseId')) return {provided: false}
  const value = route.query['databaseId']
  if (typeof value !== 'string' || !value.trim()) return {provided: true, error: 'databaseId 参数必须是唯一的非空数据库主键'}
  return {provided: true, value: value.trim()}
})
const {sparkProvide, sparkRemove} = useSparkComponent({type: 'table-and-view-page'})
const session = new NativePageRuntimeSession({
  provide: current => sparkProvide(PAGE_RUNTIME, current),
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const state = useTableAndViewState({scenarioId})
const {
  dataSet, dbView, tableEdit, tableDesignOpen, relationSession, viewDesignOpen, copyTableOpen,
  objectRegisterOpen, objectRegisterType, deleteTarget, tableView, viewView, fieldTableView, fieldViewView, relationView,
  previewView, viewPreviewView, workflowView, ready, loading, error, revision, objectTab, busy, actionError,
  message, unregisteredHint, unregisteredTableHint, previewFailure, workflowDesignId, generations,
} = state
let unsubscribe: (() => void) | undefined, generation = 0, active = true
const deletePhase = computed(() => {
  revision.value
  const target = deleteTarget.value
  const view = target?.kind === 'table' ? tableView.value : viewView.value
  return view && target ? catalogDeletePhase(view, target.id) : undefined
})
function closeDelete(): void {
  if (!busy.value && deletePhase.value !== 'verify') deleteTarget.value = undefined
}
const workflowDesigner = ref<{hasPending: boolean; busy: boolean; unconfirmed: boolean}>()

const keys = useTableAndViewKeys({state})
const {
  dbListFilter, tableListFilter, viewListFilter, relationPeerKey, dbKey, tableKey, viewKey, fieldKey, relationKey, previewKey,
  viewPreviewKey, workflowKey, workflowFilter, commandInputKey, copyInputKey, objectRegisterProgressKey,
  objectRegisterListKey,
} = keys
const projection = useTableAndViewProjection({state})
const {
  fieldGridChildren, relationPeerField, designFieldHint, relationListError, previewChildren, viewPreviewListError,
  workflowListFields, workflowListError, objectRegisterHasUnconfirmed, objectRegisterHasPending,
  objectRegisterRequiresCancel, dbListError, tableEditing, tableCreateFormFields, selectedDatabaseLabel,
  canLoadUnregisteredTables, selectedTableLabel, selectedViewLabel, tableListError, viewListError, fieldListError,
  databaseSelected, resourceSelected, designSaveDisabled,
} = projection
const action = useTableAndViewAction({state})
const {act} = action
const {target: pickerTarget, openPicker, closePicker, chooseApplication, selectedApplicationLabel, candidateKey,
  labelFields: applicationLabelFields} = useViewApplicationPicker(state, action)
const refresh = useTableAndViewRefresh({state, action, projection})
const {refreshTableWorkflows, refreshViewPreview, refreshTablePreview, refreshTableRelations, refreshChildren} = refresh
const selection = useTableAndViewSelection({state, refresh, isActive: () => active})
const {guardCatalogCurrentChange, chooseDatabase, chooseRelation, chooseTable, chooseView} = selection
const register = useTableAndViewRegister({state, action, projection, isActive: () => active})
const {
  closeObjectRegister, loadObjectRegisterList, confirmObjectRegister, verifyObjectRegister,
  discardPendingObjectRegister,
} = register
const objects = useTableAndViewObjects({state, action, projection, refresh})
const {
  confirmObjectDelete, cancelCopyTable, saveCopyTable, cancelTableRegister, saveTableRegister, loadUnregisteredTableNames,
} = objects
const relationValidation = useTableAndViewRelationValidation({state, projection})
const relationExpression = useTableAndViewRelationExpression({state, projection, validation: relationValidation})
const {
  relationExpressionColumns, relationExpressionContext, relationExpressionLoading, relationExpressionError,
  relationExpressionWarning, relationExpressionEditing, relationEditorBusy, setRelationExpressionEditing,
} = relationExpression
const relation = useTableAndViewRelation({state, action, projection, refresh, validation: relationValidation, expression: relationExpression})
const {onRelationPeerChange, switchRelationRole, cancelRelationDialog, saveRelationDialog} = relation
const design = useTableAndViewDesign({state, action, projection, editors: {workflowDesigner}})
const {
  workflowDesignPending, closeWorkflowDesign, chooseTableWorkflow, saveDesignFields, closeViewDesign,
  closeTableDesign,
} = design
const toolbars = useTableAndViewToolbars({state, action, projection, refresh, selection, register, objects, relation, design})
const {
  relationToolbar, viewPreviewToolbar, workflowToolbar, dbToolbar, tableToolbar, viewToolbar, childToolbar,
  designFieldToolbar, tableDesignFieldToolbar,
} = toolbars

function release(): void {
  generations.action++
  generations.selection++
  busy.value = false; actionError.value = ''; message.value = ''; unregisteredHint.value = ''; unregisteredTableHint.value = ''
  unsubscribe?.()
  unsubscribe = undefined
  session.dispose()
  tableEdit.value = undefined
  tableDesignOpen.value = false
  if (relationSession.value?.mode === 'edit') databaseCatalogRelationRelease(relationSession.value)
  relationSession.value = undefined
  relationExpressionEditing.value = false
  viewDesignOpen.value = false
  objectRegisterOpen.value = false
  copyTableOpen.value = false
  deleteTarget.value = undefined
  unregisteredTableHint.value = ''
  dbView.value = undefined
  tableView.value = undefined
  viewView.value = undefined
  fieldTableView.value = undefined
  fieldViewView.value = undefined
  relationView.value = undefined
  previewView.value = undefined
  viewPreviewView.value = undefined
  workflowView.value = undefined
  dataSet.value?.destroy()
  dataSet.value = undefined
}

function hasPendingWork(): boolean {
  if (busy.value || loading.value || relationExpressionEditing.value || workflowDesignPending.value) return true
  const data = dataSet.value
  if (!data) return false
  return Object.values(data.tables).some(table => Object.values(table.views).some(view =>
    view.mutating || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()))
}

useSystemPageDirtySource({get isDirty() {return hasPendingWork()}})

watch(tableDesignOpen, open => {
  if (!open) return
  void act(async () => refreshTableRelations())
})

watch([scenarioId, requestedDatabaseId], async ([id, databaseTarget]) => {
  const own = ++generation
  ready.value = false
  loading.value = true
  error.value = ''
  release()
  try {
    if (!id) throw new Error('表和视图管理入口缺少导航绑定的数据空间ID')
    if (databaseTarget.error) throw new Error(databaseTarget.error)
    const databaseId = databaseTarget.value
    const ds = await LowcodeDatabaseTableView.loadCatalog(id, databaseId === undefined ? {} : {databaseId})
    if (!active || own !== generation) {ds.destroy(); return}
    dataSet.value = ds
    const db = ds.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    const tables = ds.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
    const views = ds.getView(DATABASE_CATALOG_VIEW_MODEL, 'default')
    const tableFields = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)
    const viewFields = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_VIEW_VIEW)
    if (!db || !tables || !views || !tableFields || !viewFields) throw new Error('表和视图目录缺少正式视图')
    if (databaseId !== undefined) {
      const matches = db.rows.filter(row => String(db.getPkKey(row) ?? '') === databaseId)
      if (matches.length !== 1 || db.total !== 1) throw new Error('指定 databaseId 未在当前数据库目录中唯一命中')
      db.setCurrentRow(matches[0]!)
    }
    dbView.value = db
    tableView.value = tables
    viewView.value = views
    fieldTableView.value = tableFields
    fieldViewView.value = viewFields
    relationView.value = ds.getView(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW) ?? undefined
    previewView.value = ds.getView(DATABASE_TABLE_PREVIEW_RESULT_TABLE, 'default') ?? undefined
    viewPreviewView.value = ds.getView(DATABASE_VIEW_PREVIEW_RESULT_TABLE, 'default') ?? undefined
    workflowView.value = ds.getView(DATABASE_CATALOG_WORKFLOW_MODEL, DATABASE_CATALOG_WORKFLOW_TABLE_VIEW) ?? undefined
    databaseCatalogSyncCommandInput(ds, db)
    const formKey = ds.scenarioId ?? id
    const current = session.acquire({pageId: 'table-and-view-page', scenarioIds: [formKey],
      targetId: databaseId === undefined ? formKey : `${formKey}:${databaseId}`,
      loadScenario: async () => ds})
    await current.load()
    if (!active || own !== generation || !session.isCurrent(current)) {
      if (!ds.destroyed) ds.destroy()
      return
    }
    unsubscribe = ds.onAnyViewChange({
      rowsChanged: () => revision.value++,
      selectedRowsChanged: () => revision.value++,
      requestStateChanged: () => revision.value++,
      editingChanged: () => revision.value++,
    })
    ready.value = true
    if (databaseId !== undefined) {
      try {await refreshChildren()} catch { /* 正式子目录视图保留其加载错误，目录仍可见 */ }
    }
  } catch (cause) {
    if (active && own === generation) {
      error.value = cause instanceof Error ? cause.message : String(cause)
      release()
    }
  } finally {
    if (active && own === generation) {
      loading.value = false
    }
  }
}, {immediate: true})

onBeforeUnmount(() => {active = false; generation++; release()})
</script>

<style scoped>
.table-and-view-page { display: grid; gap: 16px; padding: 24px; color: var(--el-text-color-primary); }
h1 { margin: 0; font-size: 20px; }
h2 { margin: 0 0 8px; font-size: 16px; }
header p { color: var(--el-text-color-secondary); }
.table-and-view-layout { display: grid; grid-template-columns: minmax(280px, 360px) 1fr; gap: 20px; align-items: start; }
.table-and-view-main { display: grid; gap: 16px; }
.table-and-view-fields { display: grid; gap: 8px; }
.table-and-view-hint { color: var(--el-text-color-secondary); margin: 0; padding-top: 24px; }
.table-and-view-catalog-blocked { color: var(--el-color-warning); margin: 0; }
[role="alert"] { color: var(--el-color-danger); }
@media (max-width: 960px) {
  .table-and-view-layout { grid-template-columns: 1fr; }
}
</style>
