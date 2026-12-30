<!--
@module app:views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page
职责：本企业发起的应用授权申请（47DA 场景常驻范围：REQUEST 且申请企业为本企业），支持状态筛选、内嵌申请、取消与重新申请。
边界：应用名称经同一运行实例内 C06D 应用主表、来源企业经 0221 企业表的选项视图查值显示；取消/重新申请只改本行 auth_status 与 operator 并按记录提交，
  办理前核对原行及末次查询的状态和办理人写权限，只用可见原值识别变化。
AI用途：按申请企业键和简称限定列表，在确认与提交之间重新核对原申请。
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
    <p v-if="detailReady && !hasDetailStatus" role="alert">未取得可读的当前关系状态，请关闭后重新查询</p>
    <RendererDetail v-if="hasDetailStatus" :data-view-key="detailKey" context-data-member="currentRow"
      :children="detailFields" :auto-columns="false" :show-data-view-meta="false" />
    <template #footer>
      <AppAuthApplicationEntry v-if="hasDetailStatus && detailLogin" :view="opening.view" :authentication-is-current="detailLogin" @inactive="invalidateDetail" />
      <RendererButton label="关闭" @click="closeDetail(false)" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {createAppAuthListRefresh} from './app-auth-list-refresh'
import {computed, ref, shallowRef, toRaw, useTemplateRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, isDataRow, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {PageTool} from '@spark-appworks/spark-project-model'
import {capturePageRoute, RendererButton, RendererDetail, RendererDialog, RendererSection, SparkPageRenderer, useSparkComponent, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'
import {isAppAuthRelationId, isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {APP_AUTH_SCENARIOS, assertAppAuthUpdate, createAppAuthListScope, commitAppAuthRecord, confirmAppAuth, formatRequestedAt, readAppAuthRelation, readAppAuthSession,
  captureAppAuthReceipt, type PendingAppAuthReceipt, type ConfirmedAppAuthRequestUpdate, type ConfirmedAppAuthSubmission} from '../model/enterprise-app-auth-application-model'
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
const resultKey = buildDataViewKey(modelName, 'bySubmittedId', scenarioId)
const statusKey = buildDataViewKey('app_auth_status', 'default', scenarioId)
const route = useRoute()
const routeSnapshot = computed(() => capturePageRoute(route))
const reload = createAppAuthListRefresh()
const listScope = createAppAuthListScope()
const host = useFeaturePageRuntime({
  scenarioId, modelName, componentType: 'my-app-auth-request-page', title: '我的申请',
  tool: pageId => PageTool.fromBundledFiles(pageId, {rule, script, style}),
  optionModels: ['app_auth_status', 'app_request_type'], peerScenarioIds: [APP_AUTH_SCENARIOS.apply, APP_AUTH_SCENARIOS.review], optionViews: [appNamesKey, enterpriseKey],
  queryContext: () => {
    const {enterpriseId, entShortName} = listScope.load()
    return {enterpriseId, entShortName}
  },
})
const {viewKey, session, ready, loading, error, loadCurrentRoute} = host
const detailLogin = shallowRef<() => boolean>()
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail} = useScopedRecordDetail({
  host, detailKey, primaryKey: 'id', isValidPrimaryKey: isAppAuthRelationId, keyParameter: 'recordId', recordName: '申请关系',
  readScope(list, original) {
    if (!detailLogin.value?.()) throw Error('原申请的会话范围已失效')
    const {enterpriseId, entShortName} = readAppAuthSession()
    if (list.queryContext['enterpriseId'] !== enterpriseId || list.queryContext['entShortName'] !== entShortName) throw Error('申请列表的企业范围已失效')
    // 审批状态和意见可更新，原申请的应用与来源企业须保持一致。
    const appId = original['app_id'], source = original['source_ent']
    if (!isAppAuthRelationId(original['id']) || !isAppAuthTextKey(appId) || !isAppAuthTextKey(source)) {
      throw Error('原申请的应用或来源企业无法确认')
    }
    return {queryContext: {enterpriseId, entShortName}, rowConditions: {
      enterprise_id: enterpriseId, ent_shortname: entShortName, request_type: 'REQUEST', app_id: appId, source_ent: source,
    }}
  },
})
function invalidateDetail(message: string): void {
  detailReady.value = false
  detailError.value = message
}
// 选项组件会格式化显示值，先按本次原始状态判断能否展示决定。
const hasDetailStatus = computed(() => {
  const view = opening.value?.view, row = view?.currentRow
  return Boolean(detailReady.value && view && row && isAppAuthTextKey(status(view, row)))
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
/** 回执未知的原取消或重新申请，只用于核验确认后沿原成功路径呈现。 */
let unconfirmedUpdate: PendingAppAuthReceipt<ConfirmedAppAuthRequestUpdate> | undefined
const applyContent = useTemplateRef('applyContent')
const REAPPLY_FROM = new Set(['REJECTED', 'CANCELLED', 'REVOKED', 'FAILED'])

const listView = computed(() => ready.value ? session.runtime?.resolveView(viewKey.value) : undefined)
watch(ready, value => {
  if (value) return
  reload.clear()
  applyOpen.value = false
  applyMounted.value = false
  applyBusy.value = false
  confirmedSubmission.value = undefined
})

function status(view: DataView, row: DataRow): string {
  const value = row['auth_status']
  return view.fieldAccess(row, 'auth_status').read === 'visible' && typeof value === 'string' ? value : ''
}
const writable = (view: DataView, row: DataRow) => reload.blocked.value !== view && !view.hasUnconfirmedSave
  && view.fieldAccess(row, 'auth_status').write === 'allowed' && view.fieldAccess(row, 'operator').write === 'allowed'
/** 原列表视图持有回执未知的提交时，开放只读核验。 */
function pendingReceipt(view: DataView): boolean {
  revision.value
  return view.hasUnconfirmedSave
}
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
      state: () => ({busy: busy.value, error: reload.message.value || actionError.value || selectionError.value, verifyReceipt: pendingReceipt(view)}),
      canCancel: (row: unknown) => {revision.value; return isDataRow(row) && canCancel({row: toRaw(row), dataSource: view})},
      canReapply: (row: unknown) => {revision.value; return isDataRow(row) && canReapply({row: toRaw(row), dataSource: view})},
      formatRequestedAt,
    }
    if (command === 'requests.apply' || command === 'requests.result') {
      try {listScope.current()} catch {actionError.value = '授权列表所属登录已失效，请重新打开'; return}
    }
    if (command === 'requests.apply' && !busy.value && !applyBusy.value) {
      applyMounted.value = true
      applyOpen.value = true
      await applyContent.value?.reopen()
    }
    if (command === 'requests.result' && isDataRow(input)) {
      detailLogin.value = listScope.current().authenticationIsCurrent
      await openDetail(input)
    }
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
  if (!view || !runtime || busy.value) return
  const original = toRaw(row)
  const allowed = operation.to === 'CANCELLED' ? canCancel : canReapply
  const action = {row: original, dataSource: view}
  actionError.value = ''
  busy.value = true
  try {
    const id = view.getPkKey(original), appId = original['app_id'], sourceEnt = original['source_ent']
    const {enterpriseId, entShortName, userId, authenticationIsCurrent} = listScope.current()
    if (view.primaryKey !== 'id' || !isAppAuthRelationId(id) || original['id'] !== id
      || original['enterprise_id'] !== enterpriseId || view.queryContext['enterpriseId'] !== enterpriseId
      || original['ent_shortname'] !== entShortName || view.queryContext['entShortName'] !== entShortName
      || !isAppAuthTextKey(sourceEnt)
      || original['request_type'] !== 'REQUEST' || !isAppAuthTextKey(appId)) {
      throw Error('无法确认当前企业和应用的原申请关系')
    }
    // 显示时间会截去小数。只用获准读取的原值识别变化，不能据其相等推定申请轮次。
    const details = ['requested_at', 'review_comment'].filter(field => view.fieldAccess(original, field).read === 'visible')
    const assertOriginal = view.captureReadRow(original, ['id', 'enterprise_id', 'ent_shortname', 'request_type', 'app_id', 'source_ent', 'auth_status', ...details])
    const previousStatus = status(view, original)
    if (!allowed(action)) throw new Error('当前申请状态或权限不允许此操作')
    if (!await confirmAppAuth(`确定要${operation.verb.replace('{name}', appLabel(view, original))}吗？`, operation.title, pageService)) return
    if (!session.isCurrent(runtime) || listView.value !== view) return
    if (!authenticationIsCurrent()) throw Error('原申请会话已失效')
    assertOriginal()
    const resultView = runtime.resolveView(resultKey)
    if (!resultView || resultView.dataTable !== view.dataTable) throw Error('缺少同一场景的正式申请关系视图')
    const submission: ConfirmedAppAuthRequestUpdate = {relationId: id, entShortName, userId, appId, sourceEnt, authenticationIsCurrent, requestUpdate: operation.to}
    await readAppAuthRelation(resultView, {queryContext: {enterpriseId, entShortName, recordId: id},
      target: {id, fields: {enterprise_id: enterpriseId, ent_shortname: entShortName, app_id: appId, source_ent: sourceEnt, request_type: 'REQUEST'}}}, read => {
      if (read.status !== previousStatus) throw Error('原申请状态已变化，请刷新申请列表后重新确认')
      if (!writable(read.view, read.row)) throw Error('当前申请的办理权限已变化，请刷新申请列表后重新确认')
      if (details.some(field => read.view.fieldAccess(read.row, field).read !== 'visible'
        || !Object.is(original[field], read.row[field]))) {
        throw Error('原申请内容已变化或不可读，请刷新申请列表后重新确认')
      }
    })
    if (!session.isCurrent(runtime) || listView.value !== view) return
    assertOriginal()
    if (!authenticationIsCurrent()) throw Error('原申请会话已失效')
    if (runtime.resolveView(resultKey) !== resultView || runtime.resolveView(viewKey.value) !== view) throw Error('原申请视图已失效，请重新打开')
    if (!allowed(action)) throw new Error('当前申请状态或权限不允许此操作')
    if (view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)) throw new Error('当前申请存在另一份待处理的修改')
    confirmedSubmission.value = undefined
    const assertQuery = view.captureReadResult()
    view.updateEditingValue(id, 'auth_status', operation.to)
    view.updateEditingValue(id, 'operator', userId)
    const receipt = await commitAppAuthRecord(view, id, () => {
      if (!authenticationIsCurrent() || !session.isCurrent(runtime) || listView.value !== view) throw Error('原申请会话已失效')
      assertQuery()
      assertAppAuthUpdate(view, id, {auth_status: operation.to, operator: userId})
    }).catch((cause: unknown) => {
      if (view.hasUnconfirmedSaveFor([id])) unconfirmedUpdate = captureAppAuthReceipt(view, id, submission)
      throw cause
    })
    if (!session.isCurrent(runtime) || listView.value !== view || !authenticationIsCurrent()) return
    if (receipt.viewResults[0]?.savedCount !== 1) throw Error('原申请没有已确认的更新回执')
    confirmedSubmission.value = submission
    await reload.refresh(view, '申请变更保存已确认', () => session.isCurrent(runtime) && listView.value === view && authenticationIsCurrent())
  } catch (cause) {
    if (session.isCurrent(runtime)) actionError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false; revision.value++
  }
}
/** 回执未知时只核验原批次；已应用呈现原办理结果，明确未应用可重新办理。 */
async function verifyOriginalReceipt(): Promise<void> {
  const view = listView.value, runtime = session.runtime
  if (!view || !runtime || busy.value || !view.hasUnconfirmedSave) return
  actionError.value = ''
  busy.value = true
  try {
    const pending = unconfirmedUpdate
    if (!pending) throw Error('缺少原申请提交，请核对原请求，不要重复操作')
    const update = pending.target
    if (!update.authenticationIsCurrent()) throw Error('原申请会话已失效')
    const outcome = await pending.verify(view)
    if (!session.isCurrent(runtime) || listView.value !== view || !update.authenticationIsCurrent()) return
    if (outcome.state === 'draft-pending') {
      actionError.value = outcome.message
      return
    }
    if (outcome.state === 'unknown') {
      actionError.value = `原操作仍未确认：${outcome.message}`
      return
    }
    unconfirmedUpdate = undefined
    if (outcome.state === 'applied' && update.relationId === outcome.id) confirmedSubmission.value = update
    const current = () => session.isCurrent(runtime) && listView.value === view && update.authenticationIsCurrent()
    await reload.refresh(view, outcome.state === 'applied' ? '申请变更保存已确认' : '原操作未生效', current)
    if (current() && !reload.blocked.value && outcome.state === 'not-applied') actionError.value = '原操作未生效，可重新办理'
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
  const view = listView.value, runtime = session.runtime
  if (!view || !runtime || !session.isCurrent(runtime)) return
  let login: () => boolean
  try {login = listScope.current().authenticationIsCurrent} catch {return}
  if (submission && !submission.authenticationIsCurrent()) return
  void reload.refresh(view, submission ? '申请已提交' : '申请窗口已关闭',
    () => session.isCurrent(runtime) && listView.value === view && login())
}

// 详情和进入按钮只属于打开时核对的原行。同键重查也必须重新打开核验。
watch(detailReady, (shown, _, onCleanup) => {
  const current = opening.value
  if (!shown || !current) return
  const events = current.view.events
  const expire = () => {
    if (opening.value === current) invalidateDetail('原申请读取已失效，请关闭后重新查询')
  }
  events.on('requestStateChanged', expire)
  events.on('currentRowChanged', expire)
  events.on('configChanged', expire)
  onCleanup(() => {
    events.off('requestStateChanged', expire)
    events.off('currentRowChanged', expire)
    events.off('configChanged', expire)
  })
}, {flush: 'sync'})
</script>
