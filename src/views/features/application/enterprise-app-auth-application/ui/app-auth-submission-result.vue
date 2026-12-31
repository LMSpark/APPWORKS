<!--
@module app:views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result
职责：按已确认提交中的正式关系键核对当前可读关系。
边界：分别消费申请方和审核方的正式视图，保持各自的原执行范围及目标。
AI用途：按原关系键核对决定或申请结果，区分审核方所在企业和被审核企业。
-->
<template>
  <RendererSection class="app-auth-submission-result" :title="title" :bordered="false" :grid-columns="1"
    :status="status" :error="error">
    <p v-if="loading" role="status">正在读取申请关系…</p>
    <RendererDetail v-if="ready" :data-view-key="resultKey" context-data-member="currentRow"
      :children="fields" :auto-columns="false" :show-data-view-meta="false" />
    <AppAuthApplicationEntry v-if="!review && ready && view" :view="view" :authentication-is-current="submission.authenticationIsCurrent"
      @inactive="invalidateResult" />
    <RendererButton v-if="!scopeExpired && (error || ready) && submission.relationId !== undefined && !loading"
      label="重新核对关系" @click="read" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererDetail, RendererSection, useSparkComponent} from '@spark-appworks/spark-component'
import {APP_AUTH_SCENARIOS, readAppAuthSession, verifyAppAuthRelationRead, type ConfirmedAppAuthDecision,
  type ConfirmedAppAuthRequestUpdate, type ConfirmedAppAuthSubmission} from '../model/enterprise-app-auth-application-model'
import {isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import AppAuthApplicationEntry from './app-auth-application-entry.vue'

const props = defineProps<{submission: ConfirmedAppAuthSubmission | ConfirmedAppAuthDecision | ConfirmedAppAuthRequestUpdate}>()
const review = 'decision' in props.submission
const requestUpdate = computed(() => 'requestUpdate' in props.submission ? props.submission.requestUpdate : undefined)
const title = computed(() => review ? '审核提交结果' : requestUpdate.value ? '申请办理结果' : '申请提交结果')
const {sparkConsume} = useSparkComponent({type: 'app-auth-submission-result'})
const runtime = sparkConsume(PAGE_RUNTIME)
const scenarioId = review ? APP_AUTH_SCENARIOS.review : APP_AUTH_SCENARIOS.myRequests
const resultKey = buildDataViewKey('enterprise_app_auth', review ? 'byDecisionId' : 'bySubmittedId', scenarioId)
const statusKey = buildDataViewKey('app_auth_status', 'default', scenarioId)
const view = runtime?.resolveView(resultKey)
const status = ref('已收到保存回执'), error = ref(''), ready = ref(false), loading = ref(false)
const scopeExpired = ref(false)
let generation = 0, receipt = ''
// 新增回执只有关系键，首次正式回读确定来源，后续初始化或重试不得换源。
let originalSource: string | undefined
const baseFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'id', label: '申请关系键', readonly: true}},
  {type: 'r-select', props: {field: 'auth_status', label: '当前关系状态', readonly: true,
    optionDataViewKey: statusKey, optionValueField: 'val', optionLabelField: 'txt'}},
]

// 申请方只展示本次失败关系中获准读取的原因，后续状态不沿用旧错误。
const fields = computed<SparkNode[]>(() => {
  const row = ready.value ? view?.currentRow : undefined
  if (review || !view || !row) return baseFields
  // 申请说明和审核意见共用字段，不能仅凭拒绝状态断言备注作者。
  if (row['auth_status'] === 'REJECTED' && view.fieldAccess(row, 'review_comment').read === 'visible') {
    return [...baseFields, {type: 'r-text', props: {field: 'review_comment', label: '记录备注', readonly: true}}]
  }
  if (row['auth_status'] !== 'FAILED'
    || view.fieldAccess(row, 'init_error').read !== 'visible') return baseFields
  return [...baseFields, {type: 'r-text', props: {field: 'init_error', label: '初始化失败信息', readonly: true}}]
})

function invalidateResult(message: string): void {
  ready.value = false
  error.value = message
}

async function read(): Promise<void> {
  const submission = props.submission, id = submission.relationId, own = ++generation
  const decision = 'decision' in submission ? submission : undefined
  error.value = ''; ready.value = false; loading.value = false; scopeExpired.value = false
  status.value = id === undefined ? '已收到保存回执，未取得可核对的关系键' : '已收到保存回执'
  if (decision) status.value = `已收到「${decision.decision === 'approve' ? '通过' : '不通过'}」的保存回执`
  if (requestUpdate.value) status.value = `已收到「${requestUpdate.value === 'CANCELLED' ? '取消申请' : '重新申请'}」的保存回执`
  receipt = status.value
  const assertScope = () => {
    const {entShortName, userId} = readAppAuthSession()
    if (!submission.authenticationIsCurrent() || runtime?.destroyed || props.submission !== submission || Boolean(decision) !== review
      || entShortName !== submission.entShortName || userId !== submission.userId) {
      throw Error('原申请的会话范围已失效')
    }
    if (id !== undefined && view && runtime?.resolveView(resultKey) !== view) {
      throw Error('原申请结果视图已失效，请重新核对关系')
    }
  }
  loading.value = true
  try {
    assertScope()
    if (id === undefined) return
    if (!view || view.primaryKey !== 'id') throw Error('缺少正式申请关系查询')
    const {enterpriseId} = readAppAuthSession()
    view.queryContext = {...(review ? {} : {enterpriseId}), entShortName: submission.entShortName, [review ? 'decisionRecordId' : 'recordId']: id}
    assertScope()
    const result = await view.requestRefresh({defer: false})
    if (own !== generation) return
    assertScope()
    if (!result.success || result.refreshStatus !== 'read') throw view.loadingError ?? Error('申请关系读取未完成')
    const scope = decision
      ? {source_ent: decision.entShortName, enterprise_id: decision.targetEnterpriseId, ent_shortname: decision.targetEntShortName}
      : {enterprise_id: enterpriseId, ent_shortname: submission.entShortName, ...('requestUpdate' in submission ? {source_ent: submission.sourceEnt} : {})}
    const {row, assertRow} = verifyAppAuthRelationRead(view, {id, fields: {...scope, app_id: submission.appId, request_type: 'REQUEST'}})
    const source = view.fieldAccess(row, 'source_ent').read === 'visible' ? row['source_ent'] : undefined
    if (!isAppAuthTextKey(source)
      || (originalSource !== undefined && originalSource !== source)) throw Error('无法核对原申请的来源企业')
    const assertSource = view.captureReadRow(row, ['source_ent'])
    view.setCurrentRow(row)
    assertScope(); assertRow(); assertSource()
    originalSource = source
    if (decision?.submittedComment !== undefined) {
      if (row['auth_status'] === 'REJECTED' && decision.requestedAt !== null
        && view.fieldAccess(row, 'requested_at').read === 'visible' && row['requested_at'] === decision.requestedAt
        && view.fieldAccess(row, 'review_comment').read === 'visible'
        && row['review_comment'] === decision.submittedComment) {
        status.value += '，当前拒绝意见与本次提交一致'
      } else error.value = '未能核对本次拒绝意见，请按原关系重新核对'
    }
    ready.value = true
  } catch (cause) {
    if (own === generation) {
      scopeExpired.value = !submission.authenticationIsCurrent()
      if (scopeExpired.value) status.value = ''
      error.value = cause instanceof Error ? cause.message : String(cause)
    }
  } finally {if (own === generation) loading.value = false}
}

// 保存回执属于原提交，决定和详情只对本次读取有效。
function expireResult(): void {
  if (!ready.value) return
  status.value = receipt
  invalidateResult('原申请读取已失效，请重新核对关系')
}
view?.events.on('requestStateChanged', expireResult)
view?.events.on('currentRowChanged', expireResult)
view?.events.on('configChanged', expireResult)

watch(() => props.submission, () => {
  originalSource = undefined
  void read()
}, {immediate: true})
onBeforeUnmount(() => {
  generation++
  view?.events.off('requestStateChanged', expireResult)
  view?.events.off('currentRowChanged', expireResult)
  view?.events.off('configChanged', expireResult)
  if (view && !view.destroyed) view.resetState()
})
</script>
