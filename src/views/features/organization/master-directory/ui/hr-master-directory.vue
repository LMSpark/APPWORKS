<!--
@module app:views/features/organization/master-directory/ui/hr-master-directory
职责：沿人力资源原个人入口呈现获准读取的主档列表。
边界：仅消费原场景的正式列表和按原行键读取的详情。机构上级编号来自原行。
AI用途：按主档行键打开详情，沿原查询核对可维护记录和关联入口。
-->
<template>
  <RendererSection :title="title" :bordered="false" :grid-columns="1" :grid-gap="12"
    :status="loading ? `正在读取${title}…` : ''" :error="error || selectionError" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererButton v-if="ready && treeProjectId" :label="treeOpen ? '机构列表' : '机构树'" @click="toggleTree" />
    <EnterpriseDepartmentTree v-if="ready && treeOpen && treeProjectId" :key="treeRefresh"
      :scenario-id="scenarioId" :scope-project-id="treeProjectId" @select="(_, row) => openAlternateDetail(row)" />
    <RendererTable v-else-if="ready" :data-view-key="viewKey" :children="fields" :filter="filter" :actions="actions"
      :auto-columns="false" :show-data-view-meta="false" :stripe="true" :pagination="{pageSizes: [10, 20, 50, 100]}" />
    <RendererDialog v-if="opening" :model-value="true" :data-view-key="detailKey" :title="`${title}详情`"
      :append-to-body="true" :close-disabled="editorRecordId !== undefined" @update:model-value="closeDisplay">
      <p v-if="detailLoading" role="status">正在读取主档详情…</p>
      <p v-if="detailError" role="alert">{{ detailError }}</p>
      <RendererDetail v-if="detailReady" :data-view-key="detailKey" context-data-member="currentRow"
        :children="detailFields" :auto-columns="false" :show-data-view-meta="false" />
      <slot v-if="detailReady" name="detail" :detail-key="detailKey" :runtime-session="host.session" />
      <template #footer>
        <RendererButton v-if="editableRecordId !== undefined" :label="recordEditor?.title ?? ''"
          :disabled="editorRecordId !== undefined" @click="editorRecordId = editableRecordId" />
        <RendererButton label="关闭" :disabled="editorRecordId !== undefined" @click="closeDisplay(false)" />
      </template>
    </RendererDialog>
    <OrganizationRecordEditor v-if="editorRecordId !== undefined && opening && recordEditor"
      :data-view-key="detailKey" :record-id="editorRecordId" :spec="recordEditor"
      :assert-entry="opening.assertCurrent" @finish="finishEdit" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {RendererButton, RendererDetail, RendererDialog, RendererSection, RendererTable, type RFilterProps, type RToolbarProps} from '@spark-appworks/spark-component'
import {buildDataViewKey, type DataRow, type SparkNode} from '@spark-appworks/spark-data'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {getVuePageEntry, matchesLegacyVueTarget} from '@/registries/vue-page-registry'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'
import EnterpriseDepartmentTree from '../../organization-structure/ui/enterprise-department-tree.vue'
import OrganizationRecordEditor from './organization-record-editor.vue'
import type {OrganizationRecordEditField, OrganizationRecordEditorSpec} from './organization-record-editor.props'

/** 主档目录和详情使用的正式字段名与显示标题。 */
type DirectoryField = Readonly<{
  /** 原始记录中读取或写入的字段名称。 */
  name: string;
  /** 面向用户展示的字段或业务对象名称。 */
  label: string
}>
const props = defineProps<{
  entryPath: string
  title: string
  modelName: string
  primaryKey: string
  nameField: string
  codeField: string
  /** 业务编号参与下游引用时，详情及保存回读同时核对原编号。 */
  originalCodeMode?: 'required' | 'when-visible'
  /** 原模型的补充识别字段，用于列表、详情及正式查询筛选。 */
  additionalCode: DirectoryField
  parentField?: string
  searchLabel: string
  recordEditor?: OrganizationRecordEditorSpec
  /** 仅部门主档登记树视图。 */
  departmentTree?: boolean
}>()

const route = useRoute(), entry = getVuePageEntry(props.entryPath)
if (!entry?.dataSpaceId || !entry.navigationId) throw Error(`${props.title}缺少原导航和数据空间登记`)
const scenarioId = entry.dataSpaceId
const treeProjectId = props.departmentTree ? entry.legacyProjectId : undefined
const treeKey = treeProjectId ? buildDataViewKey(props.modelName, 'directoryTree', scenarioId) : undefined
const treeOpen = ref(false), treeRefresh = ref(0)
const host = useFeaturePageRuntime({
  scenarioId, navigationId: entry.navigationId, modelName: props.modelName,
  title: props.title, componentType: 'hr-master-directory',
  queryContext() {
    if (matchesLegacyVueTarget({target: `vue:${props.entryPath}`, projectId: resolveExecutionProjectId(route.path),
      nodeId: route.meta['nodeId'], scenarioId: route.meta['blueprintScenarioId']}) !== true) {
      throw Error(`${props.title}与原人力资源入口不一致`)
    }
    return {}
  },
})
const {viewKey, ready, loading, error, loadCurrentRoute} = host
const detailKey = buildDataViewKey(props.modelName, 'byId', scenarioId)
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, openAlternateDetail, closeDetail} = useScopedRecordDetail({
  host, detailKey, keyParameter: 'masterRecordId', primaryKey: props.primaryKey, recordName: props.title,
  ...(treeKey ? {alternateSourceKey: treeKey} : {}),
  ...(props.originalCodeMode ? {
    readScope(list, original) {
      const field = props.codeField
      if (list.fieldAccess(original, field).read !== 'visible') {
        if (props.originalCodeMode === 'when-visible') return {queryContext: {}, rowConditions: {}}
        throw Error('原档案业务编号不可读')
      }
      const code = original[field]
      if (typeof code !== 'string' || !code || code !== code.trim()) throw Error('原档案业务编号无效')
      return {queryContext: {}, rowConditions: {[field]: code}}
    },
  } : {}),
})
const editorRecordId = ref<string | number>()
const editableRecordId = computed(() => {
  const view = opening.value?.view, row = view?.currentRow
  if (!detailReady.value || !view || !row || !props.recordEditor || view.hasUnconfirmedSave) return undefined
  if (!props.recordEditor.fields.some(field => {
    const access = view.fieldAccess(row, field.name)
    return access.read === 'visible' && access.write === 'allowed'
  })) return undefined
  return view.getPkKey(row)
})
watch(opening, value => {if (!value) editorRecordId.value = undefined})
watch(ready, value => {if (!value) treeOpen.value = false})

function toggleTree(): void {
  if (editorRecordId.value !== undefined) return
  closeDetail(false)
  treeOpen.value = !treeOpen.value
}

function closeDisplay(open: boolean): void {
  if (editorRecordId.value === undefined) closeDetail(open)
}

async function openDisplay(row: DataRow): Promise<void> {
  if (editorRecordId.value === undefined) await openDetail(row)
}

async function finishEdit(saved: boolean): Promise<void> {
  editorRecordId.value = undefined
  if (!saved) return
  const runtime = host.session.runtime
  const list = runtime?.resolveView(viewKey.value)
  if (!runtime || !list || !host.session.isCurrent(runtime)) return
  closeDetail(false)
  if (treeOpen.value) treeRefresh.value++
  try {
    const result = await list.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '列表读取未完成')
  } catch (cause) {
    if (host.session.isCurrent(runtime)) {
      selectionError.value = `${props.title}修改已确认，列表读取未完成：${cause instanceof Error ? cause.message : String(cause)}`
    }
  }
}

const baseFields: SparkNode[] = [
  {type: 'r-text', props: {field: props.nameField, label: '名称', readonly: true}},
  {type: 'r-text', props: {field: props.codeField, label: '编号', readonly: true}},
  {type: 'r-text', props: {field: props.additionalCode.name, label: props.additionalCode.label, readonly: true}},
]
function readonlyField(field: OrganizationRecordEditField): SparkNode {
  return {type: field.control === 'textarea' ? 'r-textarea' : 'r-text', props: {field: field.name, label: field.label, readonly: true}}
}
const ownedFields = props.recordEditor?.fields ?? []
const fields = [...baseFields, ...ownedFields.filter(field => field.showInList).map(readonlyField)]
const detailFields: SparkNode[] = [...baseFields, ...ownedFields.map(readonlyField),
  {type: 'r-text', props: {field: props.primaryKey, label: '档案键', readonly: true}}]
if (props.parentField) detailFields.push({type: 'r-text', props: {field: props.parentField, label: '登记的上级机构编号', readonly: true}})
const actions = computed<RToolbarProps>(() => ({children: [
  {type: 'r-button', props: {dataViewKey: viewKey.value, label: '查看详情', link: true, onClick: openDisplay}},
]}))
const filter: RFilterProps = {autoQuery: false, firstPageOnSearch: true, queryOnReset: true, showExpressionEditor: false,
  showDataViewMeta: false, children: [{type: 'r-text', props: {field: props.nameField, label: props.searchLabel,
    placeholder: props.searchLabel, filterTrim: true, filterAlternatives: [props.nameField, props.codeField, props.additionalCode.name]
      .map(field => ({field, operator: 'contains'}))}}]}
</script>
