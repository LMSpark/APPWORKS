<!--
@module app:views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page
职责：本企业发起的应用授权申请（47DA 场景常驻范围：REQUEST 且申请企业为本企业），支持状态筛选、内嵌申请、取消与重新申请。
边界：应用名称经同一运行实例内 C06D 应用主表、来源企业经 0221 企业表的选项视图查值显示；取消/重新申请只改本行 auth_status 与 operator 并按记录提交，
  可用性依据本行 auth_status 写权限及业务状态，不按身份放行。
-->
<template>
  <SparkPageRenderer v-if="rendererHost" :page-runtime="rendererHost.runtime" :route-snapshot="routeSnapshot" :host="rendererHost" :auto-load="false" />
  <RendererSection v-else class="my-app-auth" title="我的申请" :bordered="false" :grid-columns="1">
    <p v-if="loading" role="status">正在读取我的申请…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <RendererButton v-if="error && !loading && !ready" label="重试" @click="loadCurrentRoute" />
  </RendererSection>
  <AppAuthSubmissionResult v-if="ready && confirmedSubmission" :submission="confirmedSubmission" />
  <RendererDialog v-if="ready && applyMounted" :model-value="applyOpen" title="申请应用授权" :width="960" :append-to-body="true"
    :destroy-on-close="false" :close-disabled="applyBusy" @update:model-value="setApplyOpen">
    <ApplyAppAuthContent ref="applyContent" :embedded="true" @applied="finishApply" @busy-change="applyBusy = $event" />
  </RendererDialog>
  <RendererDialog v-if="opening" :model-value="true" :data-view-key="detailKey" title="申请关系当前结果"
    :append-to-body="true" @update:model-value="closeDetail">
    <p v-if="detailLoading" role="status">正在读取申请关系…</p>
    <p v-if="detailError" role="alert">{{ detailError }}</p>
    <RendererDetail v-if="detailReady" :data-view-key="detailKey" context-data-member="currentRow"
      :children="detailFields" :auto-columns="false" :show-data-view-meta="false" />
    <template #footer>
      <AppAuthApplicationEntry v-if="detailReady" :view="opening.view" />
      <RendererButton label="关闭" @click="closeDetail(false)" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, ref, shallowRef, toRaw, useTemplateRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, isDataRow, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {PageTool} from '@spark-appworks/spark-project-model'
import {RendererButton, RendererDetail, RendererDialog, RendererSection, SparkPageRenderer, useSparkComponent, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'
import {APP_AUTH_SCENARIOS, canWriteAppAuthStatus, captureAppAuthAuthentication, capturePendingAppAuthReceipt, commitAppAuthRecord, confirmAppAuth,
  formatRequestedAt, readAppAuthRelation, readAppAuthSession, verifyAppAuthOriginalReceipt, type ConfirmedAppAuthRequestUpdate,
  type ConfirmedAppAuthSubmission, type PendingAppAuthReceipt} from '../model/enterprise-app-auth-application-model'
import AppAuthSubmissionResult from './app-auth-submission-result.vue'
import AppAuthApplicationEntry from './app-auth-application-entry.vue'
import ApplyAppAuthContent from './apply-app-auth-content.vue'
import rule from './request-tool/rule.json?raw'
import script from './request-tool/script.js?raw'
import style from './request-tool/style.css?raw'

const {sparkConsume} = useSparkComponent({type: 'my-app-auth-request-page'})
const pageService = consumeRequiredPageService(sparkConsume, 'my-app-auth-request-page')
const scenarioId = APP_AUTH_SCENARIOS.myRequests
const modelName = 'enterprise_app_auth'
const appNamesKey = buildDataViewKey('Base_AppSystemList', 'default', APP_AUTH_SCENARIOS.review)
const enterpriseKey = buildDataViewKey('Base_Enterprise_Info', 'default', APP_AUTH_SCENARIOS.apply)
const detailKey = buildDataViewKey(modelName, 'byId', scenarioId)
const actionKey = buildDataViewKey(modelName, 'byActionId', scenarioId)
const statusKey = buildDataViewKey('app_auth_status', 'default', scenarioId)
const route = useRoute()
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
const host = useFeaturePageRuntime({
  scenarioId, modelName, componentType: 'my-app-auth-request-page', title: '我的申请',
  tool: pageId => {
    const tool = new PageTool({pageId})
    tool.hydrateFileText('rule.json', rule)
    tool.hydrateFileText('script.js', script)
    tool.hydrateFileText('style.css', style)
    tool.markLoaded()
    return tool
  },
  optionModels: ['app_auth_status', 'app_request_type'], peerScenarioIds: [APP_AUTH_SCENARIOS.apply, APP_AUTH_SCENARIOS.review], optionViews: [appNamesKey, enterpriseKey],
  queryContext: () => ({entShortName: readAppAuthSession().entShortName}),
})
const {viewKey, session, ready, loading, error, loadCurrentRoute} = host
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail} = useScopedRecordDetail({
  host, detailKey, primaryKey: 'id', keyParameter: 'recordId', recordName: '申请关系',
  readScope(list) {
    const {entShortName} = readAppAuthSession()
    if (list.queryContext['entShortName'] !== entShortName) throw Error('申请列表的企业范围已失效')
    return {queryContext: {entShortName}, rowConditions: {ent_shortname: entShortName, request_type: 'REQUEST'}}
  },
})
const detailFields = computed<SparkNode[]>(() => {
  const view = opening.value?.view, row = view?.currentRow
  const fields: SparkNode[] = [
    {type: 'r-text', props: {field: 'id', label: '申请关系键', readonly: true}},
    {type: 'r-select', props: {field: 'app_id', label: '申请应用', readonly: true,
      optionDataViewKey: appNamesKey, optionValueField: 'rowid', optionLabelField: 'displayName'}},
    {type: 'r-select', props: {field: 'source_ent', label: '来源企业', readonly: true,
      optionDataViewKey: enterpriseKey, optionValueField: 'ShortName', optionLabelField: 'CName'}},
    {type: 'r-select', props: {field: 'auth_status', label: '当前状态', readonly: true,
      optionDataViewKey: statusKey, optionValueField: 'val', optionLabelField: 'txt'}},
    {type: 'r-text', props: {field: 'requested_at', label: '申请时间', readonly: true, displayFormatter: formatRequestedAt}},
    {type: 'r-text', props: {field: 'review_comment', label: '记录备注', readonly: true}},
  ]
  if (view && row && status(view, row) === 'FAILED' && view.fieldAccess(row, 'init_error').read === 'visible') {
    fields.push({type: 'r-text', props: {field: 'init_error', label: '初始化失败信息', readonly: true}})
  }
  return fields
})
const applyOpen = ref(false), busy = ref(false), actionError = ref(''), revision = ref(0)
const applyMounted = ref(false), applyBusy = ref(false)
const confirmedSubmission = shallowRef<ConfirmedAppAuthSubmission | ConfirmedAppAuthRequestUpdate>()
const pendingReceipt = shallowRef<PendingAppAuthReceipt & Readonly<{submission: ConfirmedAppAuthRequestUpdate}>>()
const applyContent = useTemplateRef('applyContent')
const REAPPLY_FROM = new Set(['REJECTED', 'CANCELLED', 'REVOKED', 'FAILED'])

const listView = computed(() => ready.value ? session.runtime?.resolveView(viewKey.value) : undefined)
watch(ready, value => {
  if (value) return
  applyOpen.value = false
  applyMounted.value = false
  applyBusy.value = false
  confirmedSubmission.value = undefined
  pendingReceipt.value = undefined
})

function status(view: DataView, row: DataRow): string {
  const value = row['auth_status']
  return view.fieldAccess(row, 'auth_status').read === 'visible' && typeof value === 'string' ? value.trim() : ''
}
const writable = (view: DataView, row: DataRow) => !view.hasUnconfirmedSave && canWriteAppAuthStatus(view, row)
const canCancel = ({row, dataSource}: {row?: DataRow | null; dataSource?: DataView | null}) =>
  Boolean(row && dataSource && writable(dataSource, row) && status(dataSource, row) === 'PENDING')
const canReapply = ({row, dataSource}: {row?: DataRow | null; dataSource?: DataView | null}) =>
  Boolean(row && dataSource && writable(dataSource, row) && REAPPLY_FROM.has(status(dataSource, row)))
type Operation = Readonly<{to: ConfirmedAppAuthRequestUpdate['requestUpdate']; verb: string; title: string}>
const cancel: Operation = {to: 'CANCELLED', verb: '取消对「{name}」的申请', title: '取消申请确认'}
const reapply: Operation = {to: 'PENDING', verb: '重新申请「{name}」', title: '重新申请确认'}
const rendererHost = computed(() => {
  const runtime = session.runtime, view = listView.value
  if (!view || !runtime) return undefined
  const assertCurrent = () => {
    if (!session.isCurrent(runtime) || listView.value !== view) throw new Error('我的申请运行实例已失效')
  }
  return {runtime, assertCurrent, async invoke(command: string, input: unknown) {
    assertCurrent()
    if (command === 'requests.connect') return {
      state: () => ({busy: busy.value, error: actionError.value || selectionError.value, verifyReceipt: pendingReceipt.value !== undefined}),
      canCancel: (row: unknown) => {revision.value; return isDataRow(row) && canCancel({row: toRaw(row), dataSource: view})},
      canReapply: (row: unknown) => {revision.value; return isDataRow(row) && canReapply({row: toRaw(row), dataSource: view})},
      formatRequestedAt,
    }
    if (command === 'requests.apply' && !busy.value && !applyBusy.value) {
      applyMounted.value = true
      applyOpen.value = true
      await applyContent.value?.reopen()
    }
    if (command === 'requests.result' && isDataRow(input)) await openDetail(input)
    if (command === 'requests.cancel' && isDataRow(input)) await operate(input, cancel)
    if (command === 'requests.reapply' && isDataRow(input)) await operate(input, reapply)
    if (command === 'requests.verifyReceipt') await verifyOriginalReceipt()
    return undefined
  }}
})
/** 显示名取 C06D 应用名称选项，查不到时用应用ID，再退为“该应用”。 */
function appLabel(view: DataView, row: DataRow): string {
  const appId = view.fieldAccess(row, 'app_id').read === 'visible' && typeof row['app_id'] === 'string' ? row['app_id'].trim() : ''
  const names = session.runtime?.resolveView(appNamesKey)
  const option = appId && names ? names.rows.find(item => names.fieldAccess(item, 'rowid').read === 'visible' && item['rowid'] === appId) : undefined
  const name = option && names?.fieldAccess(option, 'displayName').read === 'visible' ? option['displayName'] : undefined
  return typeof name === 'string' && name.trim() ? name.trim() : appId || '该应用'
}
async function operate(row: DataRow, operation: Operation): Promise<void> {
  const view = listView.value, runtime = session.runtime
  if (!view || !runtime || busy.value || pendingReceipt.value) return
  const original = toRaw(row)
  const allowed = operation.to === 'CANCELLED' ? canCancel : canReapply
  const action = {row: original, dataSource: view}
  actionError.value = ''
  busy.value = true
  const authenticationIsCurrent = captureAppAuthAuthentication()
  let submitted: ConfirmedAppAuthRequestUpdate | undefined
  try {
    const id = view.getPkKey(original), appId = original['app_id']
    const {entShortName, userId} = readAppAuthSession()
    if (view.primaryKey !== 'id' || id === undefined || id === '' || original['id'] !== id
      || original['ent_shortname'] !== entShortName || view.queryContext['entShortName'] !== entShortName
      || original['request_type'] !== 'REQUEST' || typeof appId !== 'string' || !appId.trim()) {
      throw Error('无法确认当前企业和应用的原申请关系')
    }
    const assertOriginal = view.captureReadRow(original, ['id', 'ent_shortname', 'request_type', 'app_id', 'auth_status'])
    const previousStatus = status(view, original)
    if (!allowed(action)) throw new Error('当前申请状态或权限不允许此操作')
    if (!await confirmAppAuth(`确定要${operation.verb.replace('{name}', appLabel(view, original))}吗？`, operation.title, pageService)) return
    if (!session.isCurrent(runtime) || listView.value !== view) return
    const assertRequestOwner = () => {
      if (!session.isCurrent(runtime) || listView.value !== view) throw Error('原申请视图已失效')
      const actor = readAppAuthSession()
      if (!authenticationIsCurrent() || actor.entShortName !== entShortName || actor.userId !== userId) throw Error('原申请会话已失效')
    }
    const assertOriginalRequest = () => {
      assertRequestOwner()
      assertOriginal()
      if (!allowed(action)) throw Error('当前申请状态或权限不允许此操作')
    }
    assertOriginalRequest()
    const actionView = runtime.resolveView(actionKey)
    if (!actionView || actionView.dataTable !== view.dataTable) throw Error('缺少同一场景的正式申请办理视图')
    const submission: ConfirmedAppAuthRequestUpdate = {relationId: id, entShortName, userId, appId,
      requestUpdate: operation.to, authenticationIsCurrent}
    await readAppAuthRelation(actionView, {queryContext: {entShortName, recordId: id},
      target: {id, fields: {ent_shortname: entShortName, app_id: appId, request_type: 'REQUEST'}}}, read => {
      assertOriginalRequest()
      if (read.status !== previousStatus) throw Error('原申请状态已变化，请刷新申请列表后重新确认')
      if (!canWriteAppAuthStatus(read.view, read.row)) throw Error('当前人无权办理原申请')
    })
    assertOriginalRequest()
    if (view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)) throw new Error('当前申请存在另一份待处理的修改')
    const assertQuery = view.captureReadResult()
    confirmedSubmission.value = undefined
    view.updateEditingValue(id, 'auth_status', operation.to)
    view.updateEditingValue(id, 'operator', userId)
    submitted = submission
    const receipt = await commitAppAuthRecord(view, id, () => {assertRequestOwner(); assertQuery()})
    if (!session.isCurrent(runtime) || listView.value !== view || !authenticationIsCurrent()) return
    if (receipt.viewResults[0]?.savedCount !== 1) throw Error('原申请没有已确认的更新回执')
    confirmedSubmission.value = submission
    await view.refresh()
  } catch (cause) {
    if (session.isCurrent(runtime)) {
      const pending = submitted && capturePendingAppAuthReceipt(view, submitted.relationId, authenticationIsCurrent)
      if (pending && submitted) pendingReceipt.value = {...pending, submission: submitted}
      actionError.value = cause instanceof Error ? cause.message : String(cause)
    }
  } finally {
    busy.value = false; revision.value++
  }
}
async function verifyOriginalReceipt(): Promise<void> {
  const pending = pendingReceipt.value, runtime = session.runtime
  if (!pending || !runtime || busy.value) return
  const current = () => session.isCurrent(runtime) && listView.value === pending.view && pendingReceipt.value === pending
  busy.value = true
  actionError.value = ''
  try {
    const result = await verifyAppAuthOriginalReceipt(pending, current, '申请')
    if (!result || !current() || !pending.authenticationIsCurrent()) return
    if (result.state === 'unknown') {
      actionError.value = result.message
      return
    }
    pendingReceipt.value = undefined
    if (result.state === 'applied') {
      confirmedSubmission.value = pending.submission
      await pending.view.refresh()
    } else actionError.value = '原申请操作未生效，请重新核对记录'
  } catch (cause) {
    if (session.isCurrent(runtime)) actionError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false; revision.value++
  }
}
function setApplyOpen(value: boolean): void {
  if (!value && applyOpen.value && applyContent.value?.closeDraft() !== false) finishApply()
}
function finishApply(submission?: ConfirmedAppAuthSubmission): void {
  applyOpen.value = false
  if (submission) confirmedSubmission.value = submission
  void listView.value?.refresh()
}
</script>
