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
import {buildDataViewKey, isDataRow, type DataRow, type DataSetSaveChangesViewResult, type DataView} from '@spark-appworks/spark-data'
import {RendererButton, SparkPageRenderer} from '@spark-appworks/spark-component'
import {PageTool} from '@spark-appworks/spark-project-model'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {APP_AUTH_SCENARIOS, commitAppAuthRecord, readAppAuthSession, type ConfirmedAppAuthSubmission} from '../model/enterprise-app-auth-application-model'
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
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
const tool = new PageTool({pageId: 'apply-app-auth-page'})
tool.hydrateFileText('rule.json', rule)
tool.hydrateFileText('script.js', script)
tool.hydrateFileText('style.css', style)
tool.markLoaded()
const {session, ready, loading, error: loadError, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId: APP_AUTH_SCENARIOS.myRequests,
  modelName: 'enterprise_app_auth',
  componentType: 'apply-app-auth-content',
  title: '申请应用授权',
  tool,
  peerScenarioIds: [APP_AUTH_SCENARIOS.apply, APP_AUTH_SCENARIOS.review],
  optionModels: props.embedded ? [] : ['app_auth_status'],
  optionViews: [publishedKey, authKey],
  queryContext: () => ({entShortName: readAppAuthSession().entShortName}),
})

const applyId = ref<string | number>(), appName = ref(''), revision = ref(0)
const busy = ref(false), error = ref(''), applyError = ref('')
const confirmedSubmission = shallowRef<ConfirmedAppAuthSubmission>()
type ApplicationTarget = Omit<ConfirmedAppAuthSubmission, 'relationId'>
/** 原新增在申请表单关闭后仍由同一个运行实例和原回执批次持有。 */
type PendingApplicationReceipt = Readonly<{
  view: DataView
  id: string | number
  target: ApplicationTarget
  authenticationIsCurrent: () => boolean
  batchId: string
}>
const pendingReceipt = shallowRef<PendingApplicationReceipt>()
let applicationTarget: ApplicationTarget | undefined
let failedFormRefresh: DataView | undefined
const published = computed(() => ready.value ? session.runtime?.resolveView(publishedKey) : undefined)
const auths = computed(() => ready.value ? session.runtime?.resolveView(authKey) : undefined)
const bump = () => {revision.value++}
watch(busy, value => emit('busyChange', value), {flush: 'sync'})
watch(ready, value => {
  if (value) return
  confirmedSubmission.value = undefined
  pendingReceipt.value = undefined
})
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
    applyError: applyError.value, unconfirmed: unconfirmed(), pendingReceipt: pendingReceipt.value !== undefined}
}
function unconfirmed(): boolean {
  revision.value
  return auths.value?.hasUnconfirmedSave === true
}
function readText(view: DataView, row: DataRow, field: string): string {
  const value = row[field]
  if (view.fieldAccess(row, field).read !== 'visible' || (typeof value !== 'string' && typeof value !== 'number')) return ''
  return String(value).trim()
}
function canApply(row: unknown): boolean {
  const view = published.value
  return Boolean(view && isDataRow(row) && readText(view, toRaw(row), 'rowid') && !unconfirmed()
    && auths.value?.addActionState() === 'enabled')
}
async function open(row: unknown): Promise<void> {
  const runtime = session.runtime, source = published.value, view = auths.value
  if (!runtime || !source || !view || !isDataRow(row) || busy.value || applyId.value !== undefined) return
  busy.value = true
  error.value = ''
  applyError.value = ''
  try {
    const original = toRaw(row)
    source.captureReadRow(original, ['rowid'])()
    if (!canApply(original)) throw new Error('当前应用不可申请')
    const appId = readText(source, original, 'rowid')
    const {userId, entShortName} = readAppAuthSession()
    const label = readText(source, original, 'displayName') || appId
    const added = await view.addRow({app_id: appId, operator: userId})
    if (!session.isCurrent(runtime)) return
    const id = view.getPkKey(added)
    if (id === undefined || id === '') throw new Error('新增申请缺少原生身份')
    appName.value = label
    applicationTarget = {appId, entShortName, userId}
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
  const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
  try {
    const {entShortName, userId} = readAppAuthSession()
    const draft = view.getEditingRow(id) ?? view.rows.find(row => view.getPkKey(row) === id)
    if (target.entShortName !== entShortName || target.userId !== userId || draft?.['app_id'] !== target.appId
      || !view.dirtyTracking.isPendingCreate(id)) throw Error('原申请目标或会话已变化，请重新打开申请')
    const result = await commitAppAuthRecord(view, id)
    if (!session.isCurrent(runtime) || !authenticationIsCurrent()) return
    await finishConfirmed(view, {id, target}, result.viewResults[0])
  } catch (cause) {
    if (!session.isCurrent(runtime) || !authenticationIsCurrent()) return
    const message = cause instanceof Error ? cause.message : String(cause)
    const journal = view.dataSet?.saveJournal, record = journal?.views[0]
    if (view.hasUnconfirmedSaveFor([id]) && journal?.batchId && journal.views.length === 1
      && record?.tableName === view.tableName && record.viewId === view.viewId && record.state === 'unknown'
      && record.ids.length === 1 && record.ids[0] === id) {
      pendingReceipt.value = {view, id, target, authenticationIsCurrent, batchId: journal.batchId}
    }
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

async function finishConfirmed(view: DataView, original: Pick<PendingApplicationReceipt, 'id' | 'target'>,
  receipt?: Readonly<DataSetSaveChangesViewResult>): Promise<void> {
  const {id, target} = original
  applyId.value = undefined
  applicationTarget = undefined
  pendingReceipt.value = undefined
  applyError.value = ''
  error.value = ''
  const identities = receipt?.createdIdentities
  const identity = identities?.length === 1 ? identities[0] : undefined
  const savedId = receipt?.createdCount === 1 && identity?.submittedId === id ? identity.savedId : undefined
  const hasRelationId = typeof savedId === 'string' ? Boolean(savedId.trim()) : typeof savedId === 'number' && Number.isFinite(savedId)
  const relationId = hasRelationId ? savedId : undefined
  const submission = relationId === undefined ? target : {...target, relationId}
  if (props.embedded) emit('applied', submission)
  else confirmedSubmission.value = submission
  if (await refreshConfirmedForm(view) && !props.embedded) await published.value?.refresh()
}

async function verifyOriginalReceipt(): Promise<void> {
  const original = pendingReceipt.value, runtime = session.runtime
  if (!original || !runtime || busy.value) return
  const {view, id, target, batchId, authenticationIsCurrent} = original
  const current = () => session.isCurrent(runtime) && auths.value === view && pendingReceipt.value === original
  const feedback = applyId.value === id ? applyError : error
  busy.value = true
  feedback.value = ''
  try {
    const dataSet = view.dataSet
    if (!current() || !authenticationIsCurrent() || !dataSet || dataSet.saveJournal.batchId !== batchId
      || !view.hasUnconfirmedSaveFor([id])) throw Error('原申请批次或会话已失效')
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [],
      discardNotApplied: true, requireOriginalReceipt: true})
    if (!current() || !authenticationIsCurrent()) return
    const record = result.journal.views[0]
    if (result.journal.batchId !== batchId || result.journal.views.length !== 1
      || record?.tableName !== view.tableName || record.viewId !== view.viewId || record.ids.length !== 1 || record.ids[0] !== id) {
      throw Error('原申请批次已失效')
    }
    if (record.state === 'applied' && record.confirmedCount === 1) {
      if (!result.journalReleased) dataSet.releaseSettledSaveJournal(batchId)
      const receipt = result.confirmedViewResults?.find(item => item.tableName === view.tableName && item.viewId === view.viewId)
      await finishConfirmed(view, original, receipt)
    } else if (record.state === 'not-applied') {
      pendingReceipt.value = undefined
      error.value = '原申请未生效'
      const hasDraft = view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)
      applyId.value = hasDraft ? id : undefined
      applicationTarget = hasDraft ? target : undefined
      applyError.value = hasDraft ? '原申请未生效，当前草稿已保留' : ''
    } else {
      const detail = result.verificationError?.message
      feedback.value = detail ? `原申请结果仍待核验：${detail}` : '原申请结果仍待核验'
    }
  } catch (cause) {
    if (current()) feedback.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
    bump()
  }
}
async function refreshConfirmedForm(view: DataView): Promise<boolean> {
  const runtime = session.runtime
  if (!runtime || auths.value !== view || !session.isCurrent(runtime)) return false
  const readback = await view.requestRefresh({defer: false})
  if (!session.isCurrent(runtime) || auths.value !== view) return false
  if (readback.refreshStatus === 'read') {
    if (failedFormRefresh === view) error.value = ''
    failedFormRefresh = undefined
  } else {
    failedFormRefresh = view
    error.value = `申请已提交，申请表单刷新失败：${readback.message ?? '读取未完成'}。请重新打开页面后继续`
  }
  return true
}

/** Reopen the retained form and retry only its failed post-confirmation read. */
async function reopen(): Promise<void> {
  const view = failedFormRefresh
  if (!view || auths.value !== view || busy.value || view.hasUnconfirmedSave) return
  busy.value = true
  try {
    await refreshConfirmedForm(view)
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
