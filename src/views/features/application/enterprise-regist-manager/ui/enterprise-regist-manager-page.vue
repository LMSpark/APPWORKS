<!--
@module app:views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page
职责：按入驻正式场景筛选企业，提供应用授权、审核与企业配置入口。
边界：读写均经同一PageRuntime的DataView与命令视图；审核按钮只依据本行CheckState写权限，不按身份放行。
AI用途：追踪原企业行、弹窗运行实例和个人操作许可，办理后重新读取列表。
-->
<template>
  <RendererSection class="enterprise-regist" title="企业审核" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取入驻企业…' : ''" :error="error">
    <template v-if="error && !loading && !ready" #header-actions>
      <RendererButton label="重试" @click="loadCurrentRoute" />
    </template>
    <template v-if="ready" #header-actions>
      <RendererButton :data-view-key="viewKey" label="刷新" icon="Refresh" action="refresh" />
    </template>
    <template v-if="ready">
      <DisplayAlert v-if="openError" alert-type="error" :closable="false" :show-icon="true" :title="openError" />
      <RendererTable :data-view-key="viewKey" :children="fields" :filter="filter" :actions="actions"
        :auto-columns="false" :stripe="true" :border="true" :show-row-index="true" :highlight-current-row="true"
        :show-data-view-meta="false" :pagination="{pageSizes: [20], showJumper: true}" />
    </template>
    <EnterpriseAppAuthDialog v-if="dialog?.kind === 'auth'" :assert-entry="dialog.assertEntry" :scenario-id="scenarioId" :record-id="dialog.recordId"
      :short-name="dialog.shortName" :title="dialog.title" @close="closeDialog" />
    <EnterpriseAuditDialog v-if="dialog?.kind === 'audit'" :assert-entry="dialog.assertEntry" :list-key="viewKey" :command-key="commandKey"
      :rejection-readback-key="rejectionReadbackKey" :record-id="dialog.recordId"
      :title="dialog.title" @close="closeDialog" />
    <EnterpriseConfigDialog :assert-entry="dialog.assertEntry" v-if="dialog?.kind === 'config'" :key="dialog.recordId" :data-view-key="configKey" :policy-key="policyKey"
      :application-key="applicationKey" :resolve-qualification="resolveQualification" :record-id="dialog.recordId" :title="dialog.title" @close="closeDialog" />
  </RendererSection>
</template>

<script setup lang="ts">
import {onBeforeUnmount, ref, shallowRef, toRaw} from 'vue'
import {buildDataViewKey, resolveDataViewKey, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {DisplayAlert, RendererButton, RendererSection, RendererTable, useSparkComponent, consumeRequiredPageService, type RFilterProps} from '@spark-appworks/spark-component'

const {sparkConsume} = useSparkComponent({type: 'enterprise-regist-manager-page'})
consumeRequiredPageService(sparkConsume, 'enterprise-regist-manager-page')
import {isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {uniqueEnterpriseRow} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback'
import {readEnterpriseConfigRow} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {assertEnterpriseCandidates} from '../model/enterprise-default-candidate'
import EnterpriseAppAuthDialog from './enterprise-app-auth-dialog.vue'
import EnterpriseAuditDialog from './enterprise-audit-dialog.vue'
import EnterpriseConfigDialog from './enterprise-config-dialog.vue'

const scenarioId = '5914FF981A7DF228ED88BBDB71353470'
const modelName = 'Base_Enterprise_Info'
const {viewKey, session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId, modelName, componentType: 'enterprise-regist-manager-page', title: '入驻管理', optionModels: ['entCheckState', 'login_policy'],
})
const checkStateKey = buildDataViewKey('entCheckState', 'default', scenarioId)
const policyKey = buildDataViewKey('login_policy', 'default', scenarioId)
const commandKey = buildDataViewKey('EnterpriseInitializationRequest', 'default', scenarioId)
const rejectionReadbackKey = buildDataViewKey(modelName, 'rejectionReadback', scenarioId)
const configKey = buildDataViewKey(modelName, 'currentEnterprise', scenarioId)
const applicationKey = buildDataViewKey('Base_AppSystemList', 'enterpriseApplications', scenarioId)
const applicationCheckKey = buildDataViewKey('Base_AppSystemList', 'availableDefaultApplication', scenarioId)
type DialogKind = 'auth' | 'audit' | 'config'
const dialog = shallowRef<Readonly<{kind: DialogKind; recordId: string; shortName: string; title: string; assertEntry: () => void}> | null>(null)
const openError = ref('')
const titles: Readonly<Record<DialogKind, string>> = {auth: '应用授权', audit: '企业审核', config: '企业配置'}
let dialogIntent = 0
onBeforeUnmount(() => {dialogIntent++})

const fields: SparkNode[] = [
  {type: 'r-text', props: {field: 'CName', label: '企业中文名', readonly: true, width: 180, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'Name', label: '企业英文名', readonly: true, width: 160, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'ShortName', label: '企业英文简称', readonly: true, width: 140, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'createtime', label: '申请入驻日期', readonly: true, width: 140, valueAlign: 'center',
    emptyText: '-', displayFormatter: (value: unknown) => String(value ?? '').trim().slice(0, 10) || '-'}},
  {type: 'r-text', props: {field: 'industry_type', label: '行业类型', readonly: true, width: 140, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'contact_person', label: '联系人', readonly: true, width: 80, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'entInfoUserPhone', label: '联系号码', readonly: true, width: 130, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'EntUrl', label: '企业门户地址', readonly: true, width: 160, showOverflowTooltip: true, emptyText: '-'}},
  {type: 'r-select', props: {field: 'CheckState', label: '审核状态', readonly: true, width: 120, valueAlign: 'center',
    optionDataViewKey: checkStateKey, optionValueField: 'val', optionLabelField: 'txt'}},
]
const filter: RFilterProps = {
  autoQuery: false, queryOnReset: true, firstPageOnSearch: true, showExpressionEditor: false, showDataViewMeta: false,
  children: [
    {type: 'r-text', props: {field: 'CName', label: '企业中文名', placeholder: '请输入企业中文名', filterTrim: true, clearable: true,
      filterAlternatives: [{field: 'CName', operator: 'contains'}]}},
    {type: 'r-select', props: {field: 'CheckState', label: '审核状态', placeholder: '请选择审核状态', clearable: true,
      optionDataViewKey: checkStateKey, optionValueField: 'val', optionLabelField: 'txt'}},
  ],
}

const canAudit = ({row, dataSource}: {row?: DataRow | null; dataSource?: DataView | null}) =>
  Boolean(row && dataSource && dataSource.fieldAccess(row, 'CheckState').write === 'allowed')
const action = (label: string, kind: DialogKind, extra: Record<string, unknown> = {}) => ({type: 'r-button', props: {
  dataViewKey: viewKey.value, label, link: true, ...extra, onClick: (row: DataRow) => {if (!dialog.value) void openDialog(kind, row)},
}})
const actions = {wrap: true, gap: 4, children: [
  action('应用授权', 'auth'),
  action('审核', 'audit', {buttonType: 'warning', onBeforeRender: canAudit}),
  action('配置', 'config'),
]}

function readIdentity(row: DataRow, view: DataView): string {
  const id = row['rowid']
  if (view.fieldAccess(row, 'rowid').read !== 'visible' || !isAppAuthTextKey(id) || view.getPkKey(row) !== id) {
    throw new Error('企业记录身份不可读')
  }
  return id
}
function displayName(row: DataRow): string {
  const view = resolveManagementList()
  for (const field of ['CName', 'ShortName']) {
    const value = row[field]
    if (view?.fieldAccess(row, field).read === 'visible' && typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}
async function openDialog(kind: DialogKind, candidate: DataRow): Promise<void> {
  const intent = ++dialogIntent
  openError.value = ''
  try {
    const runtime = session.runtime, view = resolveManagementList()
    const row = view?.rows.find(item => toRaw(item) === toRaw(candidate))
    if (!runtime || !view || !row || !session.isCurrent(runtime)) throw Error('企业列表查询已更新，请重新选择企业')
    const recordId = readIdentity(row, view), name = displayName(row)
    const assertTarget = () => {
      if (uniqueEnterpriseRow(view, recordId) !== row || displayName(row) !== name) throw Error('企业列表查询已更新，请重新选择企业')
    }
    assertTarget()
    const title = name ? `${titles[kind]} - ${name}` : titles[kind]
    const shortName = kind === 'auth' ? readShortName(row) : ''
    const assertOriginalQuery = view.captureReadRow(row, kind === 'auth' ? ['rowid', 'ShortName'] : ['rowid'])
    let assertConfig: (() => void) | undefined
    const assertEntry = () => {
      if (resolveManagementList() !== view || !session.isCurrent(runtime)) throw Error('企业列表查询已更新，请重新选择企业')
      assertTarget()
      assertConfig?.()
      try {assertOriginalQuery()} catch {throw Error('企业列表查询已更新，请重新选择企业')}
    }
    if (kind === 'config') {
      try {
        assertConfig = await prepareConfig({recordId, assertEntry: () => {
          if (intent !== dialogIntent) throw Error('办理目标已切换')
          assertEntry()
          return undefined
        }})
      } finally {if (intent === dialogIntent) assertEntry()}
    }
    if (intent !== dialogIntent) return
    dialog.value = {kind, recordId, shortName, title, assertEntry}
  } catch (cause) {
    if (intent === dialogIntent) openError.value = `${titles[kind]}无法打开：${cause instanceof Error ? cause.message : String(cause)}`
  }
}
function readShortName(row: DataRow): string {
  const shortName = row['ShortName']
  if (resolveManagementList()?.fieldAccess(row, 'ShortName').read !== 'visible' || !isAppAuthTextKey(shortName)) throw new Error('企业英文简称不可读或格式无效')
  return shortName
}
/** 资格查询有独立筛选条件，不能覆盖同模型的自有应用列表或其他实例的查询。 */
function resolveQualification(): DataView {
  const current = session.runtime
  const dataSet = current?.getDataSet(scenarioId)
  const qualification = current?.resolveView(applicationCheckKey)
  if (!current || !session.isCurrent(current) || !dataSet || qualification?.viewId !== 'availableDefaultApplication'
    || qualification.destroyed || resolveDataViewKey(applicationCheckKey, dataSet) !== qualification) {
    throw Error('默认应用资格视图绑定已变化')
  }
  return qualification
}
/** 同一次列表操作签发的原键与只读检查，只在打开配置期间使用。 */
type ConfigurationTarget = Readonly<{recordId: string; assertEntry: () => undefined}>

/** 正式配置原行和自有应用候选使用所选企业同一个原键。 */
async function prepareConfig({recordId, assertEntry}: ConfigurationTarget): Promise<() => void> {
  const current = session.runtime
  const config = current?.resolveView(configKey), applications = current?.resolveView(applicationKey)
  if (!current || !config || !applications) throw new Error('入驻管理缺少企业配置视图')
  // 受管企业和运行租户共用正式模型，写入目标前核对本实例的两个管理视图。
  const dataSet = current.getDataSet(scenarioId)
  const assertBindings = () => {
    if (!dataSet || !session.isCurrent(current) || current.getDataSet(scenarioId) !== dataSet
      || config.viewId !== 'currentEnterprise' || applications.viewId !== 'enterpriseApplications'
      || resolveDataViewKey(configKey, dataSet) !== config || resolveDataViewKey(applicationKey, dataSet) !== applications
      || current.resolveView(configKey) !== config || current.resolveView(applicationKey) !== applications) {
      throw Error('受管企业配置或应用候选视图绑定已变化')
    }
  }
  assertBindings()
  if (config.hasEditingChanges() || config.dirtyTracking.hasPendingChanges() || config.hasUnconfirmedSave) throw new Error('上一次企业配置尚未保存或取消')
  // 第一项刷新可能同步触发换人、换绑或改选。第二项在修改查询目标之前先核对第一项的企业。
  const assertOpening = (view: DataView) => {
    assertEntry()
    assertBindings()
    if (view === applications && config.queryContext['enterpriseId'] !== recordId) throw Error('企业配置读取目标已变化')
  }
  const readTarget = async (view: DataView) => {
    assertOpening(view)
    view.queryContext = {...view.queryContext, enterpriseId: recordId}
    assertOpening(view)
    if (view.queryContext['enterpriseId'] !== recordId) throw Error('企业配置读取目标已变化')
    await view.refresh()
  }
  await Promise.all([readTarget(config), readTarget(applications)])
  assertBindings()
  if (config.queryContext['enterpriseId'] !== recordId
    || applications.queryContext['enterpriseId'] !== recordId) throw new Error('企业配置读取目标已变化')
  const failed = [config, applications].find(view => view.loadingError)
  if (failed?.loadingError) throw failed.loadingError
  const row = readEnterpriseConfigRow(config, recordId)
  if (!row) throw new Error('未读取到唯一的企业配置记录')
  config.captureReadRow(row, ['rowid'])()
  assertEnterpriseCandidates(applications, recordId)
  return assertBindings
}
function closeDialog(): void {
  dialogIntent++
  dialog.value = null
}

/** 入口及办理复核时均核对当前运行实例的正式管理列表，避免沿用已换绑的缓存。 */
function resolveManagementList(): DataView | undefined {
  const runtime = session.runtime
  if (!ready.value || !runtime || !session.isCurrent(runtime)) return undefined
  const dataSet = runtime.getDataSet(scenarioId), view = runtime.resolveView(viewKey.value)
  if (!dataSet || !view || view.destroyed || view.viewId !== 'default'
    || resolveDataViewKey(viewKey.value, dataSet) !== view) return undefined
  return view
}
</script>

<style scoped>
.enterprise-regist {padding: 8px}
</style>
