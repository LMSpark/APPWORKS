<!--
@module app:views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog
职责：按企业维护应用授权与已授权应用的模块授权：应用列表为主表，授权状态/时间/说明按 app_id 从授权记录视图查值显示。
边界：授权、撤销经 enterprise_app_auth 视图新增/修改并只提交本次记录；生效模块可经原 enterprise_module_auth 视图取消。
  模块树随所选应用经数据空间查询级联加载，状态和操作权限取自本次正式关系查询。
AI用途：区分应用使用关系与模块授权，撤销后按企业、原关系及同一目标核查生效结果。
-->
<template>
  <RendererDialog :model-value="true" :title="title" :width="1080" :append-to-body="true" :close-disabled="busy || unconfirmed"
    @update:model-value="close">
    <p v-if="loading" role="status">正在读取应用授权…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="ready">
      <RendererTable :data-view-key="appKey" :children="appFields" :actions="appActions" :auto-columns="false" :stripe="true"
        :highlight-current-row="true" :show-data-view-meta="false" :pagination="{pageSizes: [10]}" />
      <RendererSection title="模块授权" :bordered="true" :grid-columns="1">
        <p v-if="!currentApp" role="status">请选择已授权的应用后进行模块授权。</p>
        <p v-else-if="currentAuthorization === '待确认'" role="status">当前应用授权状态待确认。</p>
        <p v-else-if="!currentAuthorized" role="status">请先完成应用授权（生效）后再进行模块授权</p>
        <RendererTable v-else :data-view-key="navigationKey" :children="moduleFields" :actions="moduleActions" :auto-columns="false"
          :show-data-view-meta="false" :show-pagination="false" />
      </RendererSection>
    </template>
    <RendererDialog v-if="revoke" :model-value="true" title="撤销应用授权" :width="480" :append-to-body="true" :close-disabled="busy"
      @update:model-value="cancelRevoke">
      <RendererForm :data-view-key="authKey" :context-row-id="revokeId" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
        <FieldTextarea field="description" label="撤销说明" :rows="3" placeholder="请输入撤销说明" />
      </RendererForm>
      <template #footer>
        <RendererButton label="取消" :disabled="busy" @click="cancelRevoke" />
        <RendererButton label="确定撤销" button-type="danger" :disabled="busy" @click="confirmRevoke" />
      </template>
    </RendererDialog>
    <template #footer>
      <RendererButton v-if="pendingReceipt || authorizationReadback?.relationId !== undefined" label="核验原授权结果" :disabled="busy" @click="verifyOriginalReceipt" />
      <RendererButton label="关闭" :disabled="busy || unconfirmed" @click="close" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw} from 'vue'
import {buildDataViewKey, resolveDataViewKey, type DataRow, type DataSetSaveChangesViewResult, type DataView, type DataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import * as Components from '@spark-appworks/spark-component'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {isAppAuthRelationId, isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {matchesAuthorizationChange, saveAuthorizationRelation} from '@/platform-adapters/resources/system/application-authorization/authorization-relation-save'
import {readOriginalAppAuthorization, type EnterpriseAppAuthorizationTarget} from '../model/enterprise-app-authorization-readback'
import {verifyModuleRevocation, type EnterpriseModuleRevocationTarget} from '../model/enterprise-module-authorization-readback'
const {PAGE_RUNTIME, RendererDialog, RendererSection, RendererTable, RendererForm, RendererButton, FieldTextarea, useSparkComponent, consumeRequiredPageService} = Components
const props = defineProps<{assertEntry: () => void; scenarioId: string; recordId: string; shortName: string; title: string}>()
const emit = defineEmits<{close: []}>()
const {sparkConsume} = useSparkComponent({type: 'enterprise-app-auth-dialog'})
const pageService = consumeRequiredPageService(sparkConsume, 'enterprise-app-auth-dialog')

const appKey = buildDataViewKey('Base_AppSystemList', 'default', props.scenarioId)
const authKey = buildDataViewKey('enterprise_app_auth', 'default', props.scenarioId)
const navigationKey = buildDataViewKey('Base_NavigationInfo', 'default', props.scenarioId)
const moduleKey = buildDataViewKey('enterprise_module_auth', 'default', props.scenarioId)
const ROOT_PARENT = '000000'

function resolve(key: DataViewKey): DataView {
  const view = sparkConsume(PAGE_RUNTIME)?.resolveView(key)
  if (!view) throw new Error(`应用授权缺少数据视图 ${key}`)
  return view
}
const apps = resolve(appKey), auths = resolve(authKey), navigation = resolve(navigationKey), modules = resolve(moduleKey)
const loading = ref(true), ready = ref(false), busy = ref(false), error = ref(''), revision = ref(0)
const originalRuntime = sparkConsume(PAGE_RUNTIME)
const dataSet = originalRuntime?.getDataSet(props.scenarioId)
const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
let active = true
type ApplicationTarget = EnterpriseAppAuthorizationTarget & Readonly<{added: boolean}>
type AuthorizationSave = Readonly<{id: string | number; success: string}> & (
  Readonly<{application: ApplicationTarget; module?: never}> | Readonly<{module: EnterpriseModuleRevocationTarget; application?: never}>
)
type AuthorizationReadback = Readonly<{operation: AuthorizationSave; relationId: string | number | undefined}>
const pendingReceipt = shallowRef<AuthorizationSave & Readonly<{view: DataView; batchId: string}>>()
const authorizationReadback = shallowRef<AuthorizationReadback>()
// 回执未知和已确认待回读都不能用原列表判定目标状态，只允许继续核验原次。
const pendingOperation = computed(() => pendingReceipt.value ?? authorizationReadback.value?.operation)
const revoke = shallowRef<Readonly<{id: string | number; target: ApplicationTarget; originalDescription: unknown; assertOriginal: () => void; assertQuery: () => void}>>()
const revokeId = computed(() => revoke.value?.id ?? '')
const bump = () => {revision.value++}
const watched = [apps, auths, navigation, modules]
const events = ['rowsChanged', 'currentRowChanged', 'editingChanged', 'requestStateChanged'] as const

const authorityColumn = (label: string, displayFormatter: (value: unknown) => string, width?: number): SparkNode => ({type: 'r-text', props: {
  label, displayFormatter, field: 'rowid', readonly: true, valueAlign: 'center', sortable: false,
  ...(width === undefined ? {minWidth: 180, showOverflowTooltip: true} : {width}),
}})
const appFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'displayName', label: '应用名称', readonly: true, minWidth: 260, sortable: false, showOverflowTooltip: true}},
  authorityColumn('授权状态', appAuthorizationLabel, 120),
  authorityColumn('授权时间', value => appRelationDetails(value, 'authorizedAtText'), 170),
  authorityColumn('说明', value => appRelationDetails(value, 'descriptionText')),
]
const moduleFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'FunName', label: '模块/页面名称', readonly: true, minWidth: 320, sortable: false}},
  authorityColumn('授权状态', moduleAuthorizationLabel, 100),
]

function keyText(value: unknown): string {
  return isAppAuthTextKey(value) ? value : ''
}
function displayText(view: DataView, row: DataRow, field: string): string {
  const value = row[field]
  return view.fieldAccess(row, field).read === 'visible' && (typeof value === 'string' || typeof value === 'number') ? String(value).trim() : ''
}
function readText(view: DataView, row: DataRow, field: string): string {
  if (view.fieldAccess(row, field).read !== 'visible') return ''
  const value = row[field]
  if (field === 'authorized' && (value === 0 || value === 1)) return String(value)
  return keyText(value)
}
function pk(view: DataView, row: DataRow): string | number {
  const id = view.getPkKey(row)
  if (!isAppAuthRelationId(id)) throw new Error('授权记录缺少原生身份')
  return id
}
function recordOf(view: DataView, field: string, key: string): DataRow | undefined {
  view.captureReadResult()
  if (!key || view.queryContext['enterpriseId'] !== props.recordId
    || !view.isCompleteResult()) throw new Error('当前企业授权关系尚未完整确认')
  if (view.rows.some(row => readText(view, row, 'enterprise_id') !== props.recordId
    || view.fieldAccess(row, view.primaryKey).read !== 'visible' || !isAppAuthRelationId(row[view.primaryKey])
    || view.getPkKey(row) !== row[view.primaryKey] || !readText(view, row, field))) throw new Error('当前企业授权原关系键不可读或范围不一致')
  const matches = view.rows.filter(row => readText(view, row, field) === key)
  if (matches.length > 1) throw new Error('授权记录不唯一，请联系管理员核对数据')
  return matches[0]
}
function appAuthorizationLabel(value: unknown): string {
  revision.value
  try {
    if (pendingOperation.value?.application?.appId === keyText(value)) return '待确认'
    const record = recordOf(auths, 'app_id', keyText(value))
    if (!record) return '未授权'
    const status = readText(auths, record, 'authorized')
    return status === '1' ? '已授权' : status === '0' ? '未授权' : '待确认'
  } catch {return '待确认'}
}
function appRelationDetails(value: unknown, field: string): string {
  revision.value
  try {
    const record = recordOf(auths, 'app_id', keyText(value))
    return record ? displayText(auths, record, field) || '-' : '-'
  } catch {return '-'}
}
const authOf = (app: DataRow) => recordOf(auths, 'app_id', readText(apps, app, 'rowid'))
const currentApp = computed(() => {
  revision.value
  return apps.currentRow ?? undefined
})
const currentAuthorization = computed(() => currentApp.value ? appAuthorizationLabel(readText(apps, currentApp.value, 'rowid')) : '待确认')
const currentAuthorized = computed(() => currentAuthorization.value === '已授权')
const unconfirmed = computed(() => {
  revision.value
  return !!pendingReceipt.value || auths.hasUnconfirmedSave || modules.hasUnconfirmedSave
})

const canAuthorize = ({row}: {row?: DataRow | null}) => {
  if (pendingOperation.value || unconfirmed.value || !row || !readText(apps, row, 'rowid')) return false
  try {
    const record = authOf(row)
    return record ? readText(auths, record, 'authorized') === '0' && auths.fieldAccess(record, 'authorized').write === 'allowed'
      : auths.addActionState() === 'enabled'
  } catch { return false }
}
const canRevoke = ({row}: {row?: DataRow | null}) => {
  if (pendingOperation.value || unconfirmed.value || !row) return false
  try {
    const record = authOf(row)
    return record !== undefined && readText(auths, record, 'authorized') === '1' && auths.fieldAccess(record, 'authorized').write === 'allowed'
  } catch { return false }
}
function visibleModuleAuthority(node: DataRow) {
  const app = currentApp.value
  if (!app) return undefined
  const appId = readText(apps, app, 'rowid'), parentNavId = readText(navigation, node, 'prowid')
  const pending = pendingOperation.value
  if (pending?.application?.appId === appId || pending?.module?.navId === readText(navigation, node, 'rowid')) return undefined
  if (!appId || !parentNavId || parentNavId === ROOT_PARENT || readText(navigation, node, 'SysId') !== appId
    || navigation.queryContext['applicationId'] !== appId) return undefined
  navigation.captureReadResult()
  const applicationGrant = authOf(app)
  if (!applicationGrant || readText(auths, applicationGrant, 'authorized') !== '1') return undefined
  const relation = recordOf(modules, 'nav_id', readText(navigation, node, 'rowid'))
  if (relation && readText(modules, relation, 'authorized') === '1' && readText(modules, relation, 'parent_nav_id') === parentNavId) {
    return {app, appId, applicationGrant, relation}
  }
  return undefined
}
function moduleAuthorizationLabel(value: unknown): string {
  revision.value
  const key = keyText(value)
  if (!key) return '待确认'
  const node = navigation.rows.find(row => readText(navigation, row, 'rowid') === key)
  try {return node && visibleModuleAuthority(node) ? '已授权' : '待确认'} catch {return '待确认'}
}
const canModuleCancel = ({row}: {row?: DataRow | null}) => {
  if (pendingOperation.value || unconfirmed.value || !row) return false
  try {
    const authority = visibleModuleAuthority(row)
    return authority !== undefined && modules.deleteActionState(authority.relation) === 'enabled'
  } catch { return false }
}
const appActions = computed(() => {
  revision.value
  return {wrap: false, gap: 4, children: [
    {type: 'r-button', props: {dataViewKey: appKey, label: '授权', link: true, buttonType: 'primary', onBeforeRender: canAuthorize, onClick: authorize}},
    {type: 'r-button', props: {dataViewKey: appKey, label: '撤销', link: true, buttonType: 'danger', onBeforeRender: canRevoke, onClick: beginRevoke}},
  ]}
})
const moduleActions = computed(() => {
  revision.value
  return {wrap: false, gap: 4, children: [
    {type: 'r-button', props: {dataViewKey: navigationKey, label: '取消授权', link: true, buttonType: 'danger', onBeforeRender: canModuleCancel, onClick: cancelModule}},
  ]}
})

/** 改写查询条件前及读取返回后，四个视图仍须是本人入口下原运行实例数据空间登记的视图。 */
function assertDialogViews(): void {
  props.assertEntry()
  const bindings = [[appKey, apps], [authKey, auths], [navigationKey, navigation], [moduleKey, modules]] as const
  if (!active || !authenticationIsCurrent() || !originalRuntime || originalRuntime.destroyed
    || sparkConsume(PAGE_RUNTIME) !== originalRuntime || !dataSet || originalRuntime.getDataSet(props.scenarioId) !== dataSet
    || bindings.some(([key, view]) => view.destroyed || resolveDataViewKey(key, dataSet) !== view
      || originalRuntime.resolveView(key) !== view)) throw Error('应用授权视图绑定已变化')
}
onMounted(async () => {
  for (const view of watched) for (const event of events) view.events.on(event, bump)
  try {
    assertDialogViews()
    if ([auths, modules].some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges() || view.hasUnconfirmedSave)) {
      throw new Error('上一次应用授权尚未保存或取消')
    }
    auths.queryContext = {...auths.queryContext, enterpriseId: props.recordId}
    assertDialogViews()
    modules.queryContext = {...modules.queryContext, enterpriseId: props.recordId}
    assertDialogViews()
    apps.page = 1
    await Promise.all([apps.refresh(), auths.refresh(), modules.refresh()])
    assertDialogViews()
    const failed = [apps, auths, modules].find(view => view.loadingError)
    if (failed?.loadingError) throw failed.loadingError
    ready.value = true
  } catch (cause) {
    error.value = `应用授权读取失败：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    loading.value = false
  }
})
onBeforeUnmount(() => {
  active = false
  for (const view of watched) for (const event of events) view.events.off(event, bump)
})

async function confirmed(message: string, title: string): Promise<boolean> {
  let accepted: boolean
  try {
    accepted = await pageService.showConfirm(message, title, {type: 'warning', confirmText: '确定', cancelText: '取消'})
  } catch {
    return false
  }
  if (accepted && (!active || !authenticationIsCurrent() || sparkConsume(PAGE_RUNTIME) !== originalRuntime)) throw new Error('原企业授权入口已失效')
  if (accepted) props.assertEntry()
  return accepted
}
/** 目录按原查询核字段。另一行即使仍可读，也不能共用原键。 */
function captureDirectoryRow(view: DataView, row: DataRow, fields: readonly string[]): () => void {
  const read = view.captureReadRow(row, fields)
  const key = readText(view, row, 'rowid')
  const assertCurrent = () => {
    read()
    if (!key || view.getPkKey(row) !== key || view.rows.filter(item => item['rowid'] === key).length !== 1) {
      throw Error('授权目标身份不唯一，请重新办理')
    }
  }
  assertCurrent()
  return assertCurrent
}

/** 首派前确认应用仍来自原目录。已发操作沿原关系回读，不依赖当前目录。 */
function captureApplication(row: DataRow): () => void {
  const read = captureDirectoryRow(apps, row, ['rowid'])
  return () => {
    if (originalRuntime?.resolveView(appKey) !== apps) throw Error('应用目录已变化，请重新办理')
    read()
  }
}
function assertAuthorizationOwner(view: DataView, enterpriseId: string): void {
  if (!authenticationIsCurrent()) throw Error('原企业授权会话已失效')
  if (!active || !originalRuntime || originalRuntime.destroyed || sparkConsume(PAGE_RUNTIME) !== originalRuntime
    || originalRuntime.resolveView(view === auths ? authKey : moduleKey) !== view || view.destroyed
    || props.recordId !== enterpriseId || view.queryContext['enterpriseId'] !== enterpriseId) throw Error('原企业授权入口已失效')
}

async function readConfirmedAuthorization(pending: AuthorizationReadback): Promise<void> {
  const {operation, relationId} = pending
  const view = operation.application ? auths : modules
  const assertCurrent = () => {
    assertAuthorizationOwner(view, (operation.application ?? operation.module).enterpriseId)
    if (authorizationReadback.value !== pending) throw Error('原授权回读已失效')
  }
  try {
    if (relationId === undefined) throw Error('新增回执缺少可确认的正式授权关系主键')
    if (operation.application) await readOriginalAppAuthorization(view, {...operation.application, relationId}, assertCurrent)
    else await verifyModuleRevocation(view, {...operation.module, relationId, phase: 'after'}, assertCurrent)
    assertCurrent()
  } catch (cause) {
    const subject = operation.application ? '应用' : '模块'
    if (active) error.value = `保存已确认，原${subject}授权回读未完成：` + (cause instanceof Error ? cause.message : String(cause))
    return
  }
  authorizationReadback.value = undefined
  pageService.showMessage(operation.success, 'success')
  await refreshAuthorizationList(view)
}

async function completeAuthorizationSave(operation: AuthorizationSave, receipt?: DataSetSaveChangesViewResult): Promise<void> {
  if (!active) return
  const {application, id} = operation
  const identities = receipt?.createdIdentities
  const created = identities?.length === 1 ? identities[0] : undefined
  const savedId = receipt?.createdCount === 1 && created?.submittedId === id && isAppAuthRelationId(created.savedId) ? created.savedId : undefined
  const relationId = application?.added ? savedId : id
  const pending = {operation, relationId}
  authorizationReadback.value = pending
  await readConfirmedAuthorization(pending)
}

/** 应用暂存后只允许原关系对应原目标。模块删除已移出视图，两种键均不得再命中。 */
function assertUniqueRelation(view: DataView, operation: AuthorizationSave): void {
  const {application, id} = operation
  const matches = view.rows.filter(row => row[view.primaryKey] === id
    || (application ? row['app_id'] === application.appId : row['nav_id'] === operation.module.navId))
  const row = matches[0]
  if (application ? matches.length !== 1 || !row || row[view.primaryKey] !== id
    || row['app_id'] !== application.appId || row['enterprise_id'] !== application.enterpriseId : matches.length !== 0) {
    throw Error('原企业的授权关系不唯一，请重新办理')
  }
}

async function commit(view: DataView, operation: AuthorizationSave, assertTarget: () => void): Promise<boolean> {
  const {id} = operation
  const dataSet = view.dataSet
  if (!dataSet) throw new Error('授权视图未接入数据空间')
  const unchangedGrant = operation.application?.authorized === '1' ? view.captureDiscardTarget(id) : undefined
  let refused = false
  const deletion = operation.module && view.dirtyTracking.getPendingDeleteSnapshot(id)
  let receipt: DataSetSaveChangesViewResult | undefined
  try {
    const result = await saveAuthorizationRelation(view, id, () => {
      // 仅首派要求原企业列表仍有效，已发回执继续由原授权视图核验。
      try {
        props.assertEntry()
        assertAuthorizationOwner(view, (operation.application ?? operation.module).enterpriseId)
        assertTarget()
        assertUniqueRelation(view, operation)
        if (unchangedGrant && !unchangedGrant()) throw Error('原授权草稿已更换')
      } catch (cause) {
        refused = true
        throw cause
      }
    })
    if (!authenticationIsCurrent()) {error.value = '原企业授权会话已失效'; return false}
    receipt = result.viewResults[0]
    if (result.followUpError) error.value = '保存已确认，后续处理失败：' + result.followUpError.message
  } catch (cause) {
    if (view.hasUnconfirmedSaveFor([id])) {
      const batchId = dataSet.saveJournal.batchId
      if (batchId) pendingReceipt.value = {...operation, view, batchId}
      error.value = '保存结果未知，请核验原授权结果'
    } else {
      error.value = '保存失败：' + (cause instanceof Error ? cause.message : String(cause))
      // 原次守卫拒绝时只清理未变的自动授权，用户输入的撤销说明留待本人处理。
      if (refused && unchangedGrant?.() && view.rows.filter(row => row[view.primaryKey] === id).length === 1) {
        view.discardPendingChanges([id])
      }
      if (deletion && view.dirtyTracking.getPendingDeleteSnapshot(id) === deletion
        && !view.rows.some(row => row[view.primaryKey] === id)) view.discardPendingChanges([id])
      await refreshRejectedAuthorization(view, operation)
    }
    return false
  }
  await completeAuthorizationSave(operation, receipt)
  return true
}

// 明确未生效只说明原次未写入。收起已被丢弃的撤销草稿，重读后才展示当前可办关系。
async function refreshRejectedAuthorization(view: DataView, operation: AuthorizationSave): Promise<void> {
  try {
    const enterpriseId = (operation.application ?? operation.module).enterpriseId
    await refreshAfterConflict(view, enterpriseId, operation.application?.authorized === '0' ? operation.id : undefined)
  } catch (cause) {
    error.value += `。授权列表尚未重新读取：${cause instanceof Error ? cause.message : String(cause)}`
  }
}

async function refreshAuthorizationList(view: DataView): Promise<void> {
  try {
    const readback = await view.requestRefresh()
    if (readback.refreshStatus !== 'read') error.value = '保存已确认，授权列表读取失败：' + (readback.message ?? '')
  } catch (cause) {
    error.value = '保存已确认，授权列表读取失败：' + (cause instanceof Error ? cause.message : String(cause))
  }
}

async function verifyOriginalReceipt(): Promise<void> {
  const pending = pendingReceipt.value
  const readback = authorizationReadback.value
  const dataSet = pending?.view.dataSet
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (readback) {await readConfirmedAuthorization(readback); return}
    if (!pending || !dataSet) return
    const {view,id,batchId} = pending
    const enterpriseId = (pending.application ?? pending.module).enterpriseId
    assertAuthorizationOwner(view, enterpriseId)
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews:[view],
      readbackViews:[], discardNotApplied:true})
    assertAuthorizationOwner(view, enterpriseId)
    const receipt = result.journal.views.find(item => item.tableName===view.tableName && item.viewId===view.viewId
      && item.ids.length===1 && item.ids[0]===id)
    if (receipt?.state==='applied') {
      pendingReceipt.value = undefined
      const confirmed = result.confirmedViewResults?.find(item => item.tableName === view.tableName && item.viewId === view.viewId)
      await completeAuthorizationSave(pending, confirmed)
    } else if (receipt?.state==='not-applied') {
      pendingReceipt.value = undefined
      error.value = '原授权提交未生效'
      await refreshRejectedAuthorization(view, pending)
    } else error.value = receipt?.originalError?.message ?? '原授权结果仍未知'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
    bump()
  }
}
const flag = (original: unknown, value: 0 | 1) => typeof original === 'string' ? String(value) : value
async function run(action: () => Promise<void>): Promise<void> {
  if (busy.value || unconfirmed.value || pendingOperation.value) return
  error.value = ''
  busy.value = true
  try {
    props.assertEntry()
    await action()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
    bump()
  }
}

// 只刷新原企业的干净列表，保留尚未处理的编辑和回执。
async function refreshAfterConflict(checked: DataView, enterpriseId: string, rejectedRevokeId?: string | number): Promise<void> {
  assertAuthorizationOwner(checked, enterpriseId)
  if (!checked.hasEditingChanges() && !checked.dirtyTracking.hasPendingChanges() && !checked.hasUnconfirmedSave) {
    if (rejectedRevokeId !== undefined && revoke.value?.id === rejectedRevokeId) revoke.value = undefined
    const result = await checked.requestRefresh({defer: false}).catch(() => undefined)
    if (!result?.success || result.refreshStatus !== 'read') {
      if (active) ready.value = false
      throw Error('授权列表刷新失败，请重新打开核对')
    }
  }
}

function authorize(app: DataRow): Promise<void> {
  return run(async () => {
    const original = toRaw(app)
    const appId = readText(apps, original, 'rowid'), name = displayText(apps, original, 'displayName')
    if (!appId) throw new Error('应用身份不可读')
    const readApp = captureApplication(original)
    const readRelations = auths.captureReadResult()
    const record = authOf(original)
    const readRelation = record && auths.captureReadRow(record, [auths.primaryKey, 'enterprise_id', 'app_id', 'authorized'])
    const shortName = props.shortName
    const application = {enterpriseId: props.recordId, appId, authorized: '1', added: !record,
      ...(record ? {} : {submittedShortName: shortName})} as const
    if (!await confirmed(`确定授权应用"${name || appId}"给本企业吗？`, '应用授权确认')) return
    const assertGrant = () => {
      props.assertEntry()
      readApp()
      readRelations()
      readRelation?.()
      assertAuthorizationOwner(auths, application.enterpriseId)
      if (authOf(original) !== record || !canAuthorize({row: original})) throw new Error('原应用授权关系已变化或不可写入')
    }
    try {
      await readOriginalAppAuthorization(auths, {beforeGrant: true, enterpriseId: application.enterpriseId, appId,
        ...(record ? {relationId: pk(auths, record)} : {})}, assertGrant)
    } catch (cause) {
      assertGrant()
      await refreshAfterConflict(auths, application.enterpriseId)
      throw cause
    }
    assertGrant()
    if (auths.commitMode !== 'staged') throw Error('应用授权需要暂存后按原关系提交')
    const authorized = flag(record?.['authorized'], 1)
    const values = record ? {authorized} : {enterprise_id: application.enterpriseId, ent_shortname: shortName, app_id: appId, authorized}
    let id: string | number
    if (record) {
      id = pk(auths, record)
      if (auths.hasEditingChanges(id) || auths.dirtyTracking.hasPendingChanges(id)
        || await auths.editRowById(id, {authorized}) !== true) throw Error('原应用关系无法暂存授权')
    } else {
      id = pk(auths, await auths.addRow({...values}))
    }
    await commit(auths, {id, success: '应用授权成功', application}, () => {
      readApp()
      readRelations()
      if (!matchesAuthorizationChange(auths, id, {added: application.added, values})) throw Error('原应用授权草稿已变化，请重新办理')
    })
  })
}
function beginRevoke(app: DataRow): Promise<void> {
  return run(async () => {
    const original = toRaw(app)
    const assertApp = captureApplication(original)
    const readRelations = auths.captureReadResult()
    const record = authOf(original)
    if (!record || !canRevoke({row: original})) throw new Error('原应用授权关系未生效或不可撤销')
    const assertRelation = auths.captureReadRow(record, [auths.primaryKey, 'enterprise_id', 'app_id', 'authorized'])
    const id = pk(auths, record)
    const target = {enterpriseId: props.recordId, appId: readText(apps, original, 'rowid'), authorized: '0', added: false} as const
    const assertQuery = () => {assertApp(); readRelations()}
    const assertOriginal = () => {assertAuthorizationOwner(auths, target.enterpriseId); assertQuery(); assertRelation()}
    assertOriginal()
    auths.updateEditingValue(id, 'authorized', flag(record['authorized'], 0))
    const originalDescription = auths.fieldAccess(record, 'description').read === 'visible' ? record['description'] : undefined
    refreshOnCancel = false
    revoke.value = {id, target, originalDescription, assertOriginal, assertQuery}
  })
}
// 撤销复核失败后先保留用户说明，主动取消该草稿时再读取最新关系。
let refreshOnCancel = false
function cancelRevoke(): void {
  if (busy.value || !revoke.value) return
  const pending = revoke.value
  auths.discardPendingChanges([revokeId.value])
  revoke.value = undefined
  bump()
  if (refreshOnCancel) {
    refreshOnCancel = false
    void run(async () => {
      pending.assertQuery()
      await refreshAfterConflict(auths, pending.target.enterpriseId)
    })
  }
}
function confirmRevoke(): Promise<void> {
  return run(async () => {
    const pending = revoke.value
    if (!pending) return
    const {id, target, assertOriginal} = pending
    assertOriginal()
    const draft = auths.getEditingRow(id)
    const authorized = draft?.['authorized']
    if (authorized !== 0 && authorized !== target.authorized) throw Error('原撤销草稿已变化，请重新办理')
    const values = {authorized, description: draft?.['description']}
    const changedDescription = Object.hasOwn(auths.getDirtyChanges(id), 'description')
      || Object.hasOwn(auths.getEditingPatch(id) ?? {}, 'description')
    const application = changedDescription ? {...target, description: values.description} : target
    const assertRevoke = () => {
      pending.assertQuery()
      if (!matchesAuthorizationChange(auths, id, {added: false, values})) throw Error('原撤销草稿已变化，请重新办理')
    }
    const assertPending = () => {
      props.assertEntry()
      assertOriginal()
      assertRevoke()
    }
    try {
      await readOriginalAppAuthorization(auths, {enterpriseId: target.enterpriseId, appId: target.appId,
        relationId: id, authorized: '1', beforeRevoke: true, ...(changedDescription ? {description: pending.originalDescription} : {})}, assertPending)
    } catch (cause) {
      if (revoke.value === pending) refreshOnCancel = true
      throw cause
    }
    assertPending()
    if (await commit(auths, {id, success: '已撤销应用授权', application}, assertRevoke) || auths.hasUnconfirmedSaveFor([id])) revoke.value = undefined
  })
}
function cancelModule(node: DataRow): Promise<void> {
  return run(async () => {
    const original = toRaw(node)
    const name = displayText(navigation, original, 'FunName')
    const authority = visibleModuleAuthority(original)
    if (!authority || modules.deleteActionState(authority.relation) !== 'enabled') throw new Error('原模块授权状态待确认或不可取消')
    const {app, appId, applicationGrant, relation} = authority
    const module = {enterpriseId: props.recordId, navId: readText(navigation, original, 'rowid')}
    const readApp = captureApplication(app)
    const readParent = auths.captureReadRow(applicationGrant, [auths.primaryKey, 'enterprise_id', 'app_id', 'authorized'])
    const readNode = captureDirectoryRow(navigation, original, ['rowid', 'SysId', 'prowid'])
    const readModules = modules.captureReadResult()
    const readRelation = modules.captureReadRow(relation, [modules.primaryKey, 'enterprise_id', 'nav_id', 'parent_nav_id', 'authorized'])
    const assertParent = () => {
      props.assertEntry()
      assertAuthorizationOwner(auths, module.enterpriseId)
      if (originalRuntime?.resolveView(navigationKey) !== navigation) throw Error('模块导航已变化，请重新办理')
      if (currentApp.value !== app || navigation.queryContext['applicationId'] !== appId || modules.queryContext['enterpriseId'] !== props.recordId
        || authOf(app) !== applicationGrant) throw new Error('原企业或父应用授权已变化')
      readApp()
      readParent()
      readNode()
    }
    if (!await confirmed(`确定取消模块"${name}"的授权吗？`, '取消模块授权')) return
    assertParent()
    readRelation()
    if (visibleModuleAuthority(original)?.relation !== relation || modules.deleteActionState(relation) !== 'enabled') {
      throw new Error('原模块授权关系已变化或不可删除')
    }
    const id = pk(modules, relation)
    const parentId = relation['parent_nav_id'], authorized = relation['authorized']
    const assertOriginal = () => {
      assertParent()
      readRelation()
      if (modules.deleteActionState(relation) !== 'enabled') throw Error('原模块授权不可取消')
    }
    let checked = auths
    try {
      await readOriginalAppAuthorization(auths, {enterpriseId: module.enterpriseId, appId,
        relationId: pk(auths, applicationGrant), authorized: '1'}, assertOriginal)
      checked = modules
      await verifyModuleRevocation(modules, {...module, phase: 'before', relationId: id,
        parentId: readText(navigation, original, 'prowid')}, assertOriginal)
    } catch (cause) {
      assertOriginal()
      await refreshAfterConflict(checked, module.enterpriseId)
      throw cause
    }
    assertOriginal()
    await modules.removeRow(id)
    const deletion = modules.dirtyTracking.getPendingDeleteSnapshot(id)
    const assertDeletion = () => {
      assertParent()
      readModules()
      if (!deletion || !modules.dirtyTracking.isPendingDelete(id) || modules.dirtyTracking.getPendingDeleteSnapshot(id) !== deletion
        || deletion[modules.primaryKey] !== id || deletion['enterprise_id'] !== module.enterpriseId || deletion['nav_id'] !== module.navId
        || deletion['parent_nav_id'] !== parentId || deletion['authorized'] !== authorized) throw Error('原模块授权删除目标已变化，请重新办理')
    }
    try {assertDeletion()} catch (cause) {
      if (deletion && modules.dirtyTracking.getPendingDeleteSnapshot(id) === deletion) modules.discardPendingChanges([id])
      throw cause
    }
    await commit(modules, {id, success: '已取消模块授权', module}, assertDeletion)
  })
}
function close(): void {
  if (busy.value || unconfirmed.value) return
  emit('close')
}
</script>
