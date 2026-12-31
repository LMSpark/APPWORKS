<!--
@module app:views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content
职责：独立页和内嵌页共用申请工具，在本次调用读取已发布应用和提交申请。
边界：导航仍校验 47DA，候选归 C06D，新增申请归本调用的 0221。关闭仅撤销尚未提交的原草稿。
AI用途：复用同一个申请宿主接入入口，保存和核验均保留原 DataView 和原记录键。
-->
<template>
  <div class="apply-app-auth" :class="{'apply-app-auth--embedded': embedded}">
    <AppAuthSubmissionResult v-if="ready && confirmedSubmission" :submission="confirmedSubmission" />
    <SparkPageRenderer v-if="rendererHost" :page-runtime="rendererHost.runtime" :route-snapshot="routeSnapshot" :host="rendererHost" :auto-load="false" />
    <template v-else>
      <p v-if="loading" role="status">正在读取已发布应用…</p>
      <p v-if="loadError" role="alert">{{ loadError }}</p>
      <RendererButton v-if="loadError && !loading" label="重试" @click="loadCurrentRoute" />
    </template>
  </div>
</template>

<script setup lang="ts">
import {computed, ref, shallowRef, toRaw, watch, watchEffect} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, withQueryView, isDataRow, type DataRow, type DataSetSaveChangesViewResult, type DataView} from '@spark-appworks/spark-data'
import {capturePageRoute, RendererButton, SparkPageRenderer} from '@spark-appworks/spark-component'
import {PageTool} from '@spark-appworks/spark-project-model'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {matchesAuthorizationChange} from '@/platform-adapters/resources/system/application-authorization/authorization-relation-save'
import {isAppAuthRelationId, isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {APP_AUTH_SCENARIOS, createAppAuthListScope, refreshAppAuthView, commitAppAuthRecord, captureAppAuthReceipt, type PendingAppAuthReceipt,
  type ConfirmedAppAuthSubmission} from '../model/enterprise-app-auth-application-model'
import AppAuthSubmissionResult from './app-auth-submission-result.vue'
import rule from './apply-tool/rule.json?raw'
import script from './apply-tool/script.js?raw'
import style from './apply-tool/style.css?raw'

const props = defineProps<{
  /** Enables the embedded container size and delegates success to the parent request list. */
  embedded?: boolean
}>()
const emit = defineEmits<{applied: [submission: ConfirmedAppAuthSubmission]; busyChange: [value: boolean]}>()
const publishedKey = buildDataViewKey('Base_AppSystemList', 'published', APP_AUTH_SCENARIOS.review)
const authKey = buildDataViewKey('enterprise_app_auth', 'default', APP_AUTH_SCENARIOS.apply)
const route = useRoute()
const routeSnapshot = computed(() => capturePageRoute(route))
const tool = PageTool.fromBundledFiles('apply-app-auth-page', {rule, script, style})
const listScope = createAppAuthListScope()
const {session, ready, loading, error: loadError, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId: APP_AUTH_SCENARIOS.myRequests,
  modelName: 'enterprise_app_auth',
  componentType: 'apply-app-auth-content',
  title: '申请应用授权',
  tool,
  peerScenarioIds: [APP_AUTH_SCENARIOS.apply, APP_AUTH_SCENARIOS.review],
  optionModels: props.embedded ? [] : ['app_auth_status'],
  optionViews: [publishedKey, authKey],
  queryContext: () => {
    const {enterpriseId, entShortName} = listScope.load()
    return {enterpriseId, entShortName}
  },
})

const applyId = ref<string | number>(), appName = ref(''), revision = ref(0)
const busy = ref(false), error = ref(''), applyError = ref('')
const confirmedSubmission = shallowRef<ConfirmedAppAuthSubmission>()
let applicationTarget: {submission: ConfirmedAppAuthSubmission; assertSource: () => void} | undefined
/** 回执未知的原申请目标，只用于核验确认后沿原成功路径呈现。 */
let unconfirmedTarget: PendingAppAuthReceipt<Omit<ConfirmedAppAuthSubmission, 'relationId'>> | undefined
let failedFormRefresh: {view: DataView; authenticationIsCurrent: () => boolean} | undefined
const published = computed(() => ready.value ? session.runtime?.resolveView(publishedKey) : undefined)
const auths = computed(() => ready.value ? session.runtime?.resolveView(authKey) : undefined)
const bump = () => {revision.value++}
watch(busy, value => emit('busyChange', value), {flush: 'sync'})
watch(ready, value => {if (!value) confirmedSubmission.value = undefined})
watchEffect(onCleanup => {
  const view = auths.value
  if (!view) return
  const events = ['rowsChanged', 'editingChanged', 'requestStateChanged'] as const
  for (const event of events) view.events.on(event, bump)
  onCleanup(() => {
    for (const event of events) view.events.off(event, bump)
  })
})

const rendererHost = computed(() => {
  const runtime = ready.value ? session.runtime : undefined
  if (!runtime) return undefined
  const assertCurrent = () => {
    if (!ready.value || !session.isCurrent(runtime)) throw new Error('申请应用授权运行实例已失效')
  }
  return {runtime, assertCurrent, invoke(command: string) {
    assertCurrent()
    return command === 'apply.connect' ? {state, canApply, open, cancel, submit, verifyOriginalReceipt} : undefined
  }}
})
function state() {
  return {id: applyId.value, appName: appName.value, busy: busy.value, error: error.value,
    applyError: applyError.value, unconfirmed: unconfirmed(), pendingReceipt: unconfirmed()}
}
function unconfirmed(): boolean {
  revision.value
  return auths.value?.hasUnconfirmedSave === true
}
function publishedApplicationId(view: DataView, row: DataRow): string | undefined {
  const id = row['rowid']
  return view.primaryKey === 'rowid' && view.fieldAccess(row, 'rowid').read === 'visible'
    && isAppAuthTextKey(id) && view.getPkKey(row) === id ? id : undefined
}
function canApply(row: unknown): boolean {
  const view = published.value
  return Boolean(view && isDataRow(row) && publishedApplicationId(view, toRaw(row)) && !unconfirmed()
    && failedFormRefresh?.view !== auths.value && auths.value?.addActionState() === 'enabled')
}
async function open(row: unknown): Promise<void> {
  const runtime = session.runtime, source = published.value, view = auths.value
  if (!runtime || !source || !view || failedFormRefresh?.view === view || !isDataRow(row) || busy.value || applyId.value !== undefined) return
  busy.value = true
  error.value = ''
  applyError.value = ''
  try {
    const original = toRaw(row)
    const assertPublished = source.captureReadRow(original, ['rowid'])
    const assertForm = view.captureReadResult()
    const appId = publishedApplicationId(source, original)
    if (!appId || !canApply(original)) throw new Error('当前应用不可申请')
    // 目录分页只证明本次可见的目标，提交前仍需核对两端的原视图。
    const assertSource = () => {
      if (runtime.resolveView(publishedKey) !== source || runtime.resolveView(authKey) !== view) {
        throw Error('应用目录或申请表单已变化，请重新打开申请')
      }
      assertPublished()
      assertForm()
      const matches = source.rows.filter(item => source.getPkKey(item) === appId)
      if (matches.length !== 1 || toRaw(matches[0]) !== original) throw Error('申请目标不唯一，请刷新应用目录')
    }
    assertSource()
    const actor = listScope.current()
    const name = original['displayName']
    const label = source.fieldAccess(original, 'displayName').read === 'visible' && typeof name === 'string' && name.trim() ? name.trim() : appId
    const added = await view.addRow({app_id: appId, operator: actor.userId})
    if (!session.isCurrent(runtime)) return
    const id = view.getPkKey(added)
    if (id === undefined || id === '') throw new Error('新增申请缺少原生身份')
    appName.value = label
    applicationTarget = {submission: {appId, ...actor}, assertSource}
    applyId.value = id
  } catch (cause) {
    if (session.isCurrent(runtime)) error.value = `申请无法打开：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    busy.value = false
  }
}
function cancel(): boolean {
  if (busy.value) return false
  const id = applyId.value
  const view = auths.value
  if (id === undefined || !view) return true
  if (view.hasUnconfirmedSaveFor([id])) error.value = applyError.value
  else view.discardPendingChanges([id])
  applyId.value = undefined
  applicationTarget = undefined
  applyError.value = ''
  return true
}
async function submit(): Promise<void> {
  const runtime = session.runtime, view = auths.value, id = applyId.value
  const target = applicationTarget
  if (!runtime || !view || id === undefined || !target || busy.value || unconfirmed()) return
  busy.value = true
  applyError.value = ''
  try {
    const {submission} = target
    // 首次派发只接受点击确认时的申请内容。后续输入留给用户重新确认。
    const values = {app_id: submission.appId, operator: submission.userId, review_comment: view.getEditingRow(id)?.['review_comment']}
    const source = published.value
    if (!source || !submission.authenticationIsCurrent()) throw Error('原申请目录已失效')
    target.assertSource()
    // 仅复核原键，不复制权限或刷新当前目录。候选仍须可读且仍在原企业的可申请范围内。
    await withQueryView(source, 'publishedApplicationPreflight', async probe => {
      probe.queryContext = {...source.queryContext, entShortName: submission.entShortName}
      probe.queryConfig = {...probe.queryConfig, cacheType: 'none'}
      probe.pageSize = 2
      probe.filterExpression = {field: 'rowid', operator: 'eq', value: submission.appId}
      const result = await probe.requestRefresh({defer: false})
      const row = probe.rows[0]
      if (!result.success || result.refreshStatus !== 'read' || probe.readDenial || !probe.isCompleteResult(1)
        || !row || probe.rows.length !== 1 || publishedApplicationId(probe, row) !== submission.appId) {
        throw Error('原申请应用不在可申请范围，请重新选择')
      }
      probe.captureReadRow(row, ['rowid'])()
    })
    const result = await commitAppAuthRecord(view, id, () => {
      target.assertSource()
      if (!submission.authenticationIsCurrent() || !session.isCurrent(runtime) || auths.value !== view
        || applicationTarget !== target || applyId.value !== id || !view.dirtyTracking.isPendingCreate(id)) {
        throw Error('原申请目标或会话已变化，请重新打开申请')
      }
      if (!matchesAuthorizationChange(view, id, {added: true, values})) {
        throw Error('申请内容已变化，未提交。请核对后重新提交')
      }
    })
    if (!session.isCurrent(runtime) || !submission.authenticationIsCurrent()) return
    applyId.value = undefined
    applicationTarget = undefined
    await confirmSubmission({view, target: submission, id, receipt: result.viewResults[0]})
  } catch (cause) {
    if (!session.isCurrent(runtime)) return
    const message = cause instanceof Error ? cause.message : String(cause)
    if (view.hasUnconfirmedSaveFor([id])) unconfirmedTarget = captureAppAuthReceipt(view, id, target.submission)
    if (view.hasUnconfirmedSaveFor([id]) || view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)) applyError.value = message
    else {
      applyId.value = undefined
      applicationTarget = undefined
      error.value = message
    }
  } finally {
    busy.value = false
    bump()
  }
}
/** 已确认新增的原视图、申请目标、提交键与本次接纳的原回执。 */
type ConfirmedApply = Readonly<{
  view: DataView
  target: Omit<ConfirmedAppAuthSubmission, 'relationId'>
  id: string | number
  receipt: DataSetSaveChangesViewResult | undefined
}>
/** 已确认的新增申请：按回执的正式关系键呈现结果，并重读原申请表。 */
async function confirmSubmission({view, target, id, receipt}: ConfirmedApply): Promise<void> {
  const identities = receipt?.createdIdentities
  const identity = identities?.length === 1 ? identities[0] : undefined
  const savedId = receipt?.createdCount === 1 && identity?.submittedId === id ? identity.savedId : undefined
  const relationId = isAppAuthRelationId(savedId) ? savedId : undefined
  const submission = relationId === undefined ? target : {...target, relationId}
  if (props.embedded) emit('applied', submission)
  else confirmedSubmission.value = submission
  if (await refreshConfirmedForm(view, target.authenticationIsCurrent) && target.authenticationIsCurrent() && !props.embedded) await published.value?.refresh()
}
/** 回执未知时只核验原批次；已应用沿原成功路径呈现，明确未应用且原草稿已清理可重新申请。 */
async function verifyOriginalReceipt(): Promise<void> {
  const runtime = session.runtime, view = auths.value, pending = unconfirmedTarget
  if (!runtime || !view || busy.value || !unconfirmed()) return
  busy.value = true
  error.value = ''
  applyError.value = ''
  const report = (message: string) => {
    if (applyId.value !== undefined) applyError.value = message
    else error.value = message
  }
  try {
    if (!pending) throw Error('缺少原申请提交，请核对原请求，不要重复操作')
    const target = pending.target
    const login = target.authenticationIsCurrent
    if (!login()) throw Error('原申请的会话范围已失效')
    const outcome = await pending.verify(view)
    if (!session.isCurrent(runtime) || auths.value !== view || !login()) return
    if (outcome.state === 'draft-pending') {
      report(outcome.message)
      return
    }
    if (outcome.state === 'unknown') {
      report(`原申请仍未确认：${outcome.message}`)
      return
    }
    unconfirmedTarget = undefined
    applyId.value = undefined
    applicationTarget = undefined
    if (outcome.state === 'not-applied') error.value = '原申请提交未生效，可重新申请'
    else await confirmSubmission({view, target, id: outcome.id, receipt: outcome.receipt})
  } catch (cause) {
    if (session.isCurrent(runtime)) report(cause instanceof Error ? cause.message : String(cause))
  } finally {
    busy.value = false
    bump()
  }
}
async function refreshConfirmedForm(view: DataView, authenticationIsCurrent: () => boolean): Promise<boolean> {
  const runtime = session.runtime
  if (!runtime || auths.value !== view || !session.isCurrent(runtime) || !authenticationIsCurrent()) return false
  const failure = await refreshAppAuthView(view)
  if (!session.isCurrent(runtime) || auths.value !== view || !authenticationIsCurrent()) return false
  if (failure === undefined) {
    if (failedFormRefresh?.view === view) error.value = ''
    failedFormRefresh = undefined
  } else {
    failedFormRefresh = {view, authenticationIsCurrent}
    error.value = `申请已提交，申请表单刷新失败：${failure}。请重新打开页面后继续`
    return false
  }
  return true
}

/** Reopen the retained form and retry only its failed post-confirmation read. */
async function reopen(): Promise<void> {
  const failed = failedFormRefresh
  if (!failed || auths.value !== failed.view || busy.value || failed.view.hasUnconfirmedSave) return
  busy.value = true
  try {
    await refreshConfirmedForm(failed.view, failed.authenticationIsCurrent)
  } finally {
    busy.value = false
    bump()
  }
}

/** Close or reopen the embedded window while retaining its original save owner. */
defineExpose({closeDraft: cancel, reopen})
</script>

<style scoped>
.apply-app-auth--embedded {min-height: 480px}
</style>
