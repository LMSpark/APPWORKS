<!--
@module app:views/features/application/application-manager/ui/application-manager-page
职责：应用系统列表：0C70 正式应用目录的筛选分页，新增/编辑/删除应用系统，应用链接与进入应用，企业默认应用，项目管理，文档任务及关联数据库。
边界：列表、表单、负责人、关联与导航根都绑定同一 PageRuntime 的正式 DataView，写入经应用记录编排分阶段保存；默认应用只写本企业 ent_config 成员。
AI用途：恢复应用管理入口时复用本地正式场景、标准组件与 DataView 绑定；导出与报价管理尚未交付。
-->
<template>
  <RendererSection class="application-manager" title="应用系统列表" :header="header" :bordered="false" :grid-columns="1">
    <p v-if="loading" role="status">正在读取应用目录…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <RendererButton v-if="error && !loading && !ready" label="重试" @click="loadCurrentRoute" />
    <p v-if="documentSubmitting" role="status">正在提交文档任务，请勿重复操作…</p>
    <p v-if="message" role="alert">{{ message }}</p>
    <RendererSection v-if="(ready && defaultApplicationId) || defaultRecoveryAction" title="企业默认项目" :bordered="false" :grid-columns="1">
      <p v-if="ready && defaultApplicationId">{{ defaultApplicationId }}</p>
      <RendererButton v-if="ready && defaultWritable && !defaultRecoveryAction" label="清除默认项目" :disabled="defaultSaving || mutationBlocked"
        @click="saveDefaultApplication(null)" />
      <RendererButton v-if="defaultRecoveryAction && !record" :disabled="defaultSaving"
        :label="defaultRecoveryAction === 'receipt' ? '核验原默认项目提交' : '核对默认项目回读'" @click="recoverDefaultApplication" />
    </RendererSection>
    <RendererButton v-if="ready && deleteAction === 'verify'" label="核验原应用删除" :disabled="busy" @click="recoverDeletion('verify')" />
    <RendererButton v-if="ready && deleteAction === 'finish'" label="结束原删除办理" :disabled="busy" @click="recoverDeletion('finish')" />
    <RendererTable v-if="ready" :data-view-key="viewKey" :children="fields" :filter="filter"
      :actions="actions" :auto-columns="false" :stripe="true" :show-row-index="true" :highlight-current-row="true"
      :show-data-view-meta="false" :pagination="{pageSizes: [10, 20, 50, 100], showJumper: true}" />
    <ApplicationManagerFormDialog v-if="record" :key="record.appId" :record="record" :portal="defaultApplication"
      @close="record = null" @saved="afterSaved" />
    <ApplicationRelationDialogs v-if="relationTarget" :sysid="relationTarget.id" :title="relationTarget.title" @close="relationTarget = null" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {isNavigationFailure, NavigationFailureType, onBeforeRouteLeave, onBeforeRouteUpdate, useRouter} from 'vue-router'
import {SYSTEM_PAGE_NAVIGATION_ID_QUERY, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {buildDataViewKey, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {RendererButton, RendererSection, RendererTable, useSparkComponent, type RFilterProps, type RToolbarProps, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {lowcodeApi, readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {submitBlueprintDocument} from '@/platform-adapters/resources/application/project-blueprint-document'
import {buildApplicationPath} from '@/platform-adapters/application-access/application-scope'
import {isCommittedApplicationPage} from '@/platform-adapters/project/project-shell'
import {PROJECT_MANAGEMENT_PATH, readProjectManagementNavigationId} from '@/services/project/navigation/project-management-target'
import {pushApplicationHome} from '@/services/project/navigation/project-navigation-guard'
import {EnterpriseDefaultApplication} from '@/services/tenant/enterprise-landing'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import type {ApplicationDeletion} from '../model/application-delete-settlement'
import * as Model from '../model/application-manager-model'
import {ApplicationOwnerCandidates, PERSON_SCENARIO} from '../model/application-owner-candidates'
import ApplicationManagerFormDialog from './application-manager-form-dialog.vue'
import ApplicationRelationDialogs from './application-relation-dialogs.vue'

const {APPLICATION_MANAGER_SCENARIO: scenarioId, ApplicationManagerRecord, readApplicationId, readText} = Model
const modelName = 'Base_AppSystemList'
const {sparkConsume} = useSparkComponent({type: 'application-manager-page'})
const pageService = consumeRequiredPageService(sparkConsume, 'application-manager-page')
const deletion = shallowRef<ApplicationDeletion | null>(null)
const deleteAction = ref<'verify' | 'finish' | 'none'>('none'), deleting = ref(false)
let deleteSession: ReturnType<typeof lowcodeApi.session.get> | undefined
const ownsPendingDelete = () => deleteSession !== undefined && lowcodeApi.session.get() === deleteSession
  && (deleting.value || deletion.value !== null)
const defaultApplication = shallowRef<EnterpriseDefaultApplication | null>(null)
const ownsPendingDefault = () => defaultApplication.value?.blocksDeparture === true
useSystemPageDirtySource({get isDirty() {return ownsPendingDefault()}}, false)
const {viewKey, session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId,
  modelName,
  componentType: 'application-manager-page',
  title: '应用系统列表',
  optionModels: ['应用系统状态'],
  peerScenarioIds: [Model.DATABASE_RELATIONS_SCENARIO, PERSON_SCENARIO],
  preserveRuntime: () => ownsPendingDelete() || ownsPendingDefault(),
})
const statusViewKey = buildDataViewKey('应用系统状态', 'default', scenarioId)
/** 项目管理进入目标应用的应用功能管理页，导航身份为该页正式节点。 */
const router = useRouter()
const record = shallowRef<Model.ApplicationManagerRecord | null>(null)
const relationTarget = ref<{id: string; title: string} | null>(null)
const busy = ref(false), message = ref(''), documentSubmitting = ref(false)
const defaultApplicationId = ref(''), defaultWritable = ref(false), defaultSaving = ref(false)
const defaultRecoveryAction = ref<EnterpriseDefaultApplication['recoveryAction']>(null)
const dataSet = () => {
  const found = ready.value ? session.runtime?.getDataSet(scenarioId) : undefined
  if (!found) throw new Error('应用目录尚未就绪')
  return found
}
const pageView = () => {
  const found = ready.value ? session.runtime?.resolveView(viewKey.value) : undefined
  if (!found) throw new Error('应用目录缺少正式列表视图')
  return found
}
const failure = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)
const notDelivered = (label: string) => () => pageService.showMessage(`${label}尚未交付`, 'info')
const refreshing = ref(false)
const mutationBlocked = computed(() => busy.value || refreshing.value || deletion.value !== null)
const refreshBlocked = computed(() => mutationBlocked.value || !!record.value || defaultSaving.value || !!defaultRecoveryAction.value)

const header = computed(() => ({children: [
  {type: 'r-button', props: {label: '新增', buttonType: 'primary', disabled: !ready.value || mutationBlocked.value, onClick: openCreate}},
  {type: 'r-button', props: {label: '导出', onClick: notDelivered('导出')}},
  ...(ready.value ? [{type: 'r-button', props: {dataViewKey: viewKey.value, label: '刷新', onClick: refreshDirectory, disabled: refreshBlocked.value}}] : []),
]}))
const column = (field: string, label: string, props: Record<string, unknown>): SparkNode =>
  ({type: 'r-text', props: {field, label, readonly: true, showOverflowTooltip: true, ...props}})
const fields: SparkNode[] = [
  column('AppDesc', '简称', {minWidth: 200, cellAction: (row: Readonly<DataRow>) => void openEdit(row),
    cellActionEnabled: (row: Readonly<DataRow>) => canEdit(row)}),
  column('AppName', '系统名称', {minWidth: 180}),
  column('WebUrl', 'WebUrl', {minWidth: 200}),
  column('DeveloperName', '开发商名称', {minWidth: 160}),
  column('CreateTime', '创建时间', {minWidth: 120, displayFormatter: (value: unknown) => String(value ?? '').slice(0, 10)}),
  {type: 'r-select', props: {field: 'AppType', label: '状态', readonly: true, minWidth: 120,
    optionDataViewKey: statusViewKey, optionValueField: 'val', optionLabelField: 'txt'}},
]
const filter: RFilterProps = {
  autoQuery: false,
  queryOnReset: true,
  firstPageOnSearch: true,
  showExpressionEditor: false,
  showDataViewMeta: false,
  children: [
    {type: 'r-text', props: {field: 'AppDesc', label: '关键词', placeholder: '搜索简称或系统名称', filterTrim: true,
      filterAlternatives: [{field: 'AppDesc', operator: 'contains'}, {field: 'AppName', operator: 'contains'}]}},
  ],
}
type RowGuard = (row: DataRow, view: DataView) => boolean
type RowButtonOptions = Readonly<{visible?: RowGuard; buttonType?: string; disabled?: boolean}>
type ApplicationTarget = Readonly<{path: string; query?: Record<string, string>}>
type RowRenderContext = Readonly<{row?: DataRow | null; dataSource?: DataView | null}>
const rowButton = (label: string, onClick: (row: DataRow) => unknown, options: RowButtonOptions = {}) =>
  ({type: 'r-button', props: {dataViewKey: viewKey.value, label, link: true, onClick,
    ...(options.buttonType ? {buttonType: options.buttonType} : {}), ...(options.disabled ? {disabled: true} : {}),
    ...(options.visible ? {onBeforeRender: ({row, dataSource}: RowRenderContext) =>
      Boolean(row && dataSource && options.visible?.(row, dataSource))} : {})}})
const hasId: RowGuard = (row, view) => Boolean(readApplicationId(row, view))
const isDefault: RowGuard = (row, view) => Boolean(defaultApplicationId.value && readApplicationId(row, view) === defaultApplicationId.value)
const actions = computed<RToolbarProps>(() => ({wrap: true, gap: 4, children: [
  rowButton('编辑', row => openEdit(row), {disabled: mutationBlocked.value, visible: row => canEdit(row)}),
  rowButton('删除', row => removeApplication(row), {buttonType: 'danger', disabled: mutationBlocked.value, visible: (row, view) =>
    readText(row, 'AppType') === Model.APPLICATION_DELETABLE_STATUS && view.deleteActionState(row) === 'enabled'}),
  rowButton('应用链接', openApplicationLink),
  rowButton('打开应用', openApplicationLink),
  rowButton('进入应用', openApplication, {visible: hasId}),
  rowButton('默认', () => undefined, {buttonType: 'success', disabled: true, visible: isDefault}),
  rowButton('设为默认', row => saveDefaultApplication(row), {disabled: defaultSaving.value || Boolean(defaultRecoveryAction.value) || mutationBlocked.value,
    visible: (row, view) => defaultWritable.value && hasId(row, view) && !isDefault(row, view)}),
  rowButton('取消默认', row => saveDefaultApplication(null, row), {buttonType: 'danger', disabled: defaultSaving.value || Boolean(defaultRecoveryAction.value) || mutationBlocked.value,
    visible: (row, view) => defaultWritable.value && isDefault(row, view)}),
  rowButton('项目管理', openProjectManagement, {visible: hasId}),
  rowButton('需求说明书', row => submitApplicationDocument(row, 'requirements-specification'), {disabled: documentSubmitting.value, visible: hasId}),
  rowButton('功能设计说明书', row => submitApplicationDocument(row, 'system-detailed-design'), {disabled: documentSubmitting.value, visible: hasId}),
  rowButton('报价管理', notDelivered('报价管理')),
  rowButton('关联数据库', openRelations, {disabled: mutationBlocked.value, visible: (row, view) => hasId(row, view) && view.editActionState(row) === 'enabled'}),
]}))

function canEdit(row: Readonly<DataRow>): boolean {
  if (deletion.value) return false
  try {
    const view = pageView()
    return Boolean(readApplicationId(row, view)) && view.editActionState(row) === 'enabled'
  } catch { return false }
}

function recordSource() {
  const runtime = session.runtime
  if (!runtime) throw Error('应用管理尚未就绪')
  return {dataSet: dataSet(), ownerCandidates: new ApplicationOwnerCandidates(runtime)}
}

async function openRecord(open: () => Promise<Model.ApplicationManagerRecord>): Promise<void> {
  if (mutationBlocked.value || record.value) return
  const runtime = session.runtime
  if (!runtime) return
  busy.value = true; message.value = ''
  try {
    const opened = await open()
    if (session.isCurrent(runtime)) record.value = opened
  } catch (cause) { if (session.isCurrent(runtime)) message.value = failure(cause) } finally { busy.value = false }
}
function openCreate(): Promise<void> {
  return openRecord(() => {
    const status = session.runtime?.resolveView(statusViewKey)
    return ApplicationManagerRecord.openCreate(recordSource(), readText(status?.rows[0], 'val') || '0')
  })
}
function openEdit(row: Readonly<DataRow>): Promise<void> {
  return openRecord(() => {
    const id = readApplicationId(row, pageView())
    if (!id) throw new Error('应用目录缺少可读的应用身份')
    return ApplicationManagerRecord.openEdit(recordSource(), id, checkDefaultReference)
  })
}
async function afterSaved(): Promise<void> {
  if (defaultApplication.value) reflectDefaultApplication(defaultApplication.value)
  if (ready.value) await pageView().refresh()
}

async function removeApplication(row: DataRow): Promise<void> {
  if (mutationBlocked.value) return
  busy.value = true; deleting.value = true; message.value = ''
  try {
    const source = pageView(), original = dataSet(), login = lowcodeApi.session.get()
    if (!login) throw new Error('未登录，无法删除应用')
    deleteSession = login
    const titleField = ['AppDesc', 'AppName'].find(field => source.fieldAccess(row, field).read === 'visible' && readText(row, field)) ?? 'rowid'
    const title = readText(row, titleField)
    const assertRow = source.captureReadRow(row, [...new Set(['rowid', 'AppType', titleField])])
    const assertCurrent = () => {
      try {
        if (lowcodeApi.session.get() !== login || source !== pageView() || original !== dataSet()) throw new Error('原应用页已离开')
        assertRow()
      } catch {throw new Error('原应用列表已变化，请重新选择应用')}
    }
    if (!await pageService.showConfirm(`确认删除应用系统“${title}”吗？`, '删除确认', {type: 'warning'})) return
    assertCurrent()
    const operation = await Model.deleteApplication(original, row, {assertCallerCurrent: assertCurrent, checkDefaultReference})
    if (lowcodeApi.session.get() !== login || original.destroyed || !ready.value || source !== pageView()) return
    deletion.value = operation
    deleteAction.value = 'verify'
    await settleDeletion(operation, 'initial')
  } catch (cause) { message.value = `删除应用系统失败：${failure(cause)}` } finally {
    busy.value = false; deleting.value = false
    if (!deletion.value) deleteSession = undefined
  }
}

async function checkDefaultReference(appId: string): Promise<void> {
  const config = defaultApplication.value
  if (!config) throw Error('无法读取本企业默认项目，请刷新后重办')
  try {await config.assertNotReferenced(appId)} finally {
    if (defaultApplication.value === config) reflectDefaultApplication(config)
  }
}

async function settleDeletion(operation: ApplicationDeletion, step: 'initial' | 'verify' | 'finish'): Promise<void> {
  const source = pageView()
  const outcome = step === 'finish' ? await operation.finish() : await operation.inspect(step === 'verify')
  if (deletion.value !== operation || !ready.value || source !== pageView()) return
  deleteAction.value = outcome.action
  message.value = outcome.message
  if (outcome.action !== 'none') return
  deletion.value = null
  deleteSession = undefined
  if (step !== 'finish') pageService.showMessage(outcome.message, 'success')
  const listed = await source.requestRefresh({defer: false})
  if (ready.value && source === pageView() && listed.refreshStatus !== 'read') {
    message.value = `${outcome.message}，列表刷新未完成。`
  }
}

async function recoverDeletion(action: 'verify' | 'finish'): Promise<void> {
  const operation = deletion.value
  if (!operation || busy.value || deleteAction.value !== action) return
  busy.value = true
  try {await settleDeletion(operation, action)}
  catch (cause) {if (deletion.value === operation && ready.value) message.value = `原应用删除办理未完成：${failure(cause)}`}
  finally {busy.value = false}
}

function keepPendingOperations(): boolean {
  if (ownsPendingDefault()) {
    message.value = '原默认项目提交待确认，请在当前页面完成核验'
    return false
  }
  if (!ready.value || !ownsPendingDelete()) return true
  message.value = '原应用删除待处理，请先在当前页面完成办理'
  return false
}
onBeforeRouteLeave(keepPendingOperations)
onBeforeRouteUpdate(keepPendingOperations)

function openRelations(row: DataRow): void {
  if (mutationBlocked.value) return
  const id = readApplicationId(row, pageView())
  if (!id) { pageService.showMessage('关联数据库缺少可读的应用身份', 'error'); return }
  relationTarget.value = {id, title: readText(row, 'AppDesc') || readText(row, 'AppName')}
}

let defaultGeneration = 0
function reflectDefaultApplication(config: EnterpriseDefaultApplication, reportReadFailure = false): void {
  defaultRecoveryAction.value = config.recoveryAction
  defaultApplicationId.value = ''
  defaultWritable.value = false
  if (defaultRecoveryAction.value) return
  try {
    defaultApplicationId.value = config.applicationId
    defaultWritable.value = config.writable
  } catch (cause) {
    if (reportReadFailure) message.value = `企业默认应用读取失败：${failure(cause)}`
  }
}

function releaseDefaultApplication(): void {
  defaultGeneration++
  defaultApplication.value?.destroy()
  defaultApplication.value = null
  defaultApplicationId.value = ''
  defaultWritable.value = false
  defaultSaving.value = false
  defaultRecoveryAction.value = null
}
/** 同步刷新列表与企业配置。待核验的原配置实例不能被手动刷新替换。 */
async function refreshDirectory(): Promise<void> {
  if (!ready.value || refreshBlocked.value || ownsPendingDefault() || defaultApplication.value?.recoveryAction) return
  const source = pageView(), matches = source.captureRefreshTarget()
  refreshing.value = true
  message.value = ''
  const config = loadDefaultApplication()
  const generation = defaultGeneration
  try {
    const [listed] = await Promise.allSettled([source.requestRefresh({defer: false}), config])
    if (generation !== defaultGeneration || !ready.value || source !== pageView() || source.destroyed || !matches()) return
    if (listed.status === 'rejected') throw listed.reason
    const result = listed.value
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '列表刷新未完成')
    if (!message.value) pageService.showMessage('刷新完成', 'success')
  } catch (cause) {
    if (generation === defaultGeneration) pageService.showMessage(failure(cause), 'error')
  } finally {
    if (generation === defaultGeneration) refreshing.value = false
  }
}

async function loadDefaultApplication(): Promise<void> {
  releaseDefaultApplication()
  const own = defaultGeneration
  try {
    const config = await EnterpriseDefaultApplication.load(() => {
      if (own !== defaultGeneration) throw new Error('应用目录已切换')
    })
    if (own !== defaultGeneration) {config.destroy(); return}
    defaultApplication.value = config
    reflectDefaultApplication(config, true)
  } catch (cause) {
    if (own === defaultGeneration) message.value = `企业默认应用读取失败：${failure(cause)}`
  }
}
async function saveDefaultApplication(row: DataRow | null, clearingRow?: DataRow): Promise<void> {
  const config = defaultApplication.value
  if (!config || defaultSaving.value || config.recoveryAction || mutationBlocked.value) return
  const expectedApplicationId = defaultApplicationId.value
  message.value = ''
  defaultSaving.value = true
  try {
    const id = row ? readApplicationId(row, pageView()) : ''
    if (row && !id) throw new Error('应用目录缺少可读的应用身份')
    if (clearingRow && readApplicationId(clearingRow, pageView()) !== expectedApplicationId) throw Error('默认项目已变化，请按当前配置重新办理')
    await config.save(row ? id : null, expectedApplicationId)
    if (defaultApplication.value !== config) return
    pageService.showMessage(row ? '已设为企业默认应用' : '已取消企业默认应用', 'success')
  } catch (cause) {
    if (defaultApplication.value === config) message.value = config.recoveryAction === 'receipt' ? `默认应用保存未确认：${failure(cause)}` : failure(cause)
  } finally {
    if (defaultApplication.value === config) {
      reflectDefaultApplication(config)
      defaultSaving.value = false
    }
  }
}

async function recoverDefaultApplication(): Promise<void> {
  const config = defaultApplication.value
  if (!config?.recoveryAction || defaultSaving.value || record.value) return
  defaultSaving.value = true
  message.value = ''
  try {
    await config.verifyOriginalSave()
    if (defaultApplication.value === config) pageService.showMessage('原默认项目提交已核对', 'success')
  } catch (cause) {
    if (defaultApplication.value === config) message.value = failure(cause)
  } finally {
    if (defaultApplication.value === config) {
      reflectDefaultApplication(config)
      defaultSaving.value = false
      if (!ready.value && !ownsPendingDefault() && !defaultRecoveryAction.value) void loadCurrentRoute()
    }
  }
}

/** 由正式路由守卫核未保存状态并切换应用，取消导航不会预先更换应用会话。 */
async function enterApplication(row: DataRow, target?: ApplicationTarget): Promise<boolean> {
  const source = pageView(), assertCurrent = source.captureReadRow(row, ['rowid'])
  const projectId = readApplicationId(row, source)
  if (!projectId) throw new Error('应用目录缺少可读的应用身份')
  if (!readLowcodePrincipal()) throw new Error('未登录，无法切换应用')
  assertCurrent()
  const failed = target
    ? await router.push({path:buildApplicationPath({projectId},target.path), ...(target.query ? {query:target.query} : {})})
    : await pushApplicationHome(router, projectId, assertCurrent)
  if (failed) {
    if (isNavigationFailure(failed, NavigationFailureType.cancelled)) return false
    throw new Error('应用页面导航未完成')
  }
  return isCommittedApplicationPage(router.currentRoute.value, projectId)
}
async function openApplication(row: DataRow): Promise<void> {
  try {
    if (await enterApplication(row)) pageService.showMessage('已进入应用', 'success')
  } catch (cause) { pageService.showMessage(`进入应用失败：${failure(cause)}`, 'error') }
}
async function openProjectManagement(row: DataRow): Promise<void> {
  try {
    await enterApplication(row, {path: PROJECT_MANAGEMENT_PATH, query: {[SYSTEM_PAGE_NAVIGATION_ID_QUERY]: readProjectManagementNavigationId()}})
  } catch (cause) { pageService.showMessage(`进入项目管理失败：${failure(cause)}`, 'error') }
}

// 在目录装载开始时固定登录范围，防止旧目录的动作在新企业会话下打开地址。
let linkScopeIsCurrent: (() => boolean) | undefined
watch(loading, active => {
  if (active) linkScopeIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
}, {immediate: true, flush: 'sync'})

function openApplicationLink(row: DataRow): void {
  let url: string
  try {
    if (!linkScopeIsCurrent?.()) throw Error('原应用目录的登录范围已变化，请重新打开')
    const source = pageView(), id = readApplicationId(row, source)
    source.captureReadRow(row, ['rowid', 'WebUrl'])()
    if (!id || row['rowid'] !== id || source.getPkKey(row) !== id) throw Error('应用目录缺少原应用键')
    url = Model.resolveApplicationWebUrl(row, source)
  } catch (cause) {
    pageService.showMessage(`应用链接不可用：${failure(cause)}`, 'error')
    return
  }
  try {
    window.open(url, '_blank', 'noopener,noreferrer')
    pageService.showMessage('已请求打开应用链接；浏览器打开状态无法确认。', 'info')
  } catch (cause) {
    pageService.showMessage(`请求打开应用链接时浏览器报错：${failure(cause)}；打开状态无法确认。`, 'warning')
  }
}

let documentGeneration = 0
async function submitApplicationDocument(row: DataRow, kind: 'requirements-specification' | 'system-detailed-design'): Promise<void> {
  if (documentSubmitting.value) {
    pageService.showMessage('文档任务正在提交，请勿重复操作。', 'warning')
    return
  }
  const current = session.runtime
  const generation = documentGeneration
  const label = kind === 'requirements-specification' ? '需求说明书' : '功能设计说明书'
  documentSubmitting.value = true
  try {
    if (!current || !session.isCurrent(current)) throw new Error('应用页面作用域已失效')
    const projectId = readApplicationId(row, pageView())
    if (!projectId) throw new Error('应用目录缺少可读的项目身份')
    if (!readLowcodePrincipal()) throw new Error('未登录，无法提交文档任务')
    const receipt = await submitBlueprintDocument(projectId, kind)
    if (generation !== documentGeneration || !session.isCurrent(current)) return
    if (receipt.status !== 'submitted' || receipt.coverage !== 'legacy-menu-scope') throw new Error('文档提交回执格式未知')
    pageService.showMessage(`${label}请求已收到提交回执；文件生成状态未知。`, 'info')
  } catch (cause) {
    if (generation !== documentGeneration || (current && !session.isCurrent(current))) return
    pageService.showMessage(`${label}提交结果未确认：${failure(cause)}`, 'error')
  } finally {
    if (generation === documentGeneration) documentSubmitting.value = false
  }
}

watch(ready, value => {
  refreshing.value = false
  documentGeneration++
  documentSubmitting.value = false
  record.value = null
  relationTarget.value = null
  message.value = ''
  if (!value && !ownsPendingDelete()) {
    deletion.value = null
    deleteAction.value = 'none'
    deleteSession = undefined
  }
  if (!ownsPendingDefault()) {
    if (value) void loadDefaultApplication()
    else releaseDefaultApplication()
  }
}, {flush: 'sync'})
onBeforeUnmount(() => {
  documentGeneration++
  releaseDefaultApplication()
})
</script>

<style scoped>
.application-manager {padding: 24px}
</style>
