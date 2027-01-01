<!--
@module app:views/features/integration/report/ui/report-management-page
职责：业务报表管理：按名称、描述、使用状态、应用系统查询报表，新增（报表头与初始版本同批提交）、编辑、删除，维护历史版本及版本绑定模型。
边界：列表、选项与编辑都绑定FB29数据空间的正式DataView，经DataSet提交；报表设计/预览依赖报表引擎，模板上传依赖设计文件区，均未在本页承接。
AI用途：迁移参考仓 integration/report 页面时，核对报表头与版本双表写入、启用版本切换及模型绑定。
-->
<template>
  <RendererSection title="报表列表" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取报表列表…' : reloadBlocked ? '当前仍显示原报表，请处理原操作后切换。' : ''" :error="error || message" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererButton v-if="reloadBlocked" label="切换到当前导航" :disabled="hasPending()" @click="loadCurrentRoute" />
    <DisplayAlert v-if="lookupIssue" alert-type="warning" :closable="false" :title="`创建人姓名读取失败：${lookupIssue}`" />
    <DisplayAlert v-else-if="unresolvedCreators" alert-type="info" :closable="false" title="部分报表创建人姓名不可用，已保留可读的原编号。" />
    <RendererButton v-if="lookupIssue" label="重试姓名读取" @click="retryCreators" />
    <DisplayAlert v-if="sourceNote && sourceNote.page === runtime" alert-type="info" :closable="false" :title="sourceNote.text" />
    <RendererButton v-if="sourceNote?.delivery && sourceNote.page === runtime" :disabled="locked()"
      :label="sourceNote.delivery.reopen ? '复核原成果' : '按原业务行出件'" @click="deliver" />
    <SparkPageRenderer v-if="runtime && host" :page-runtime="runtime" :route-snapshot="routeSnapshot" :host="host" :auto-load="false" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, ref, shallowRef} from 'vue'
import {onBeforeRouteLeave, onBeforeRouteUpdate, useRoute} from 'vue-router'
import {PageTool, type PageRuntime} from '@spark-appworks/spark-project-model'
import {useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {buildDataViewKey, withQueryView, isDataRow, type DataRow, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {capturePageRoute, DisplayAlert, RendererButton, RendererSection, SparkPageRenderer, useSparkComponent, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import FeatureRecordDialog from '@/views/features/shared/record/feature-record-dialog.vue'
import ReportCreateDialog from './report-create-dialog.vue'
import ReportVersionDialog from './report-version-dialog.vue'
import ReportModelDialog from './report-model-dialog.vue'
import {prepareReportDelivery} from '@/platform-adapters/resources/integration/report/output-command'
import {captureReportScope} from '@/platform-adapters/resources/integration/report/output-scope'
import * as Report from '@spark-appworks/spark-report'
import {useCreatorReferenceLookup} from '@/views/features/shared/runtime/use-creator-reference-lookup'

import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'

import {reportScenarioId as scenarioId} from '@/platform-adapters/resources/integration/report/business-output'
const key = (model: string, view = 'default') => buildDataViewKey(model, view, scenarioId)
const {sparkConsume} = useSparkComponent({type: 'report-management-page'})
const pageService = consumeRequiredPageService(sparkConsume, 'report-management-page')
const {viewKey, session, ready, loading, error, reloadBlocked, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId, modelName: 'Base_ReportInfo', componentType: 'report-management-page', title: '业务报表管理',
  tool: pageId => PageTool.fromBundledFiles(pageId, {rule, script, style}),
  preserveRuntime: () => hasPending(),
  optionModels: ['Base_Report', 'Base_AppSystemList', 'Base_DataSet', '功能导航状态字典'],
})
const reportKey = key('Base_Report'), appKey = key('Base_AppSystemList')

type Dialog = Readonly<{kind: 'create' | 'edit' | 'version' | 'model'; infoId: string | number; reportId?: string | number; epoch: number}>
type DialogCloseResult = 'abandoned' | Readonly<{modelReadbackError: string | undefined}>
type DialogControls = Readonly<{invoke: (command: string, row?: DataRow) => void | Promise<void>}>
const busy = ref(false), message = ref(''), revision = ref(0)
const props = defineProps<{output?:Report.ReportOutputOrder}>()
const sourceNote = shallowRef<{page: PageRuntime; text: string; delivery?:ReturnType<typeof prepareReportDelivery>}>()
async function deliver() {
  const note = sourceNote.value, delivery = note?.delivery
  if (!note || !delivery || note.page !== runtime.value || locked()) return
  await guarded(async()=>{
    const text = await delivery.execute()
    if (session.isCurrent(note.page)) sourceNote.value = {page:note.page,text}
  })
}
const dialog = shallowRef<Dialog>()
let controls: {owner: Dialog; target: DialogControls} | undefined
let epoch = 0

function hasPending(): boolean {
  return busy.value || dialog.value?.kind === 'create' || session.runtime?.isDirty === true
}
useSystemPageDirtySource({get isDirty() {return hasPending()}})
onBeforeRouteLeave(() => !hasPending())
onBeforeRouteUpdate(() => !hasPending())

function view(target: DataViewKey): DataView {
  const found = session.runtime?.resolveView(target)
  if (!found) throw new Error(`业务报表管理缺少正式视图 ${target}`)
  return found
}
const failure = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)
async function guarded(action: () => Promise<void>): Promise<void> {
  if (busy.value) return
  sourceNote.value = undefined
  busy.value = true; message.value = ''
  try { await action() } catch (cause) { message.value = failure(cause) } finally { busy.value = false; revision.value++ }
}
const versionsKey = key('Base_Report', 'byReport')
function reportViews(): DataView[] {
  return session.runtime && !session.runtime.destroyed ? [viewKey.value, reportKey, versionsKey].map(view) : []
}
const unconfirmed = computed(() => {void revision.value; return !dialog.value && reportViews().some(item => item.hasUnconfirmedSave)})
function assertSettled(): void {
  const reason = Report.reportPendingReason(reportViews())
  if (reason) throw new Error(reason)
}
/** 删除回执与只读核验共享原实例和当时确认的键，不从当前行重新取目标。 */
type Deletion = Readonly<{page: PageRuntime; check: ReturnType<typeof Report.captureReportDeletionReadback>}>
let awaitingReceipt: Readonly<{batchId: string; target: Deletion}> | undefined
const pendingRead = shallowRef<Deletion>()
const deletionRead = computed(() => pendingRead.value && session.isCurrent(pendingRead.value.page) ? pendingRead.value : undefined)
const locked = () => reloadBlocked.value || busy.value || !!dialog.value || unconfirmed.value || !!deletionRead.value

async function finishDeletion(target: Deletion, mode: 'refreshed' | 'retry', issue?: string): Promise<void> {
  if (!session.isCurrent(target.page)) return
  pendingRead.value = target
  if (issue) {
    message.value = `已收到删除成功回执。${issue}，请重读删除结果，勿重复提交`
    return
  }
  try {
    await target.check(mode)
  } catch (cause) {
    if (session.isCurrent(target.page)) message.value = `删除回执已确认。${failure(cause)}，请重读删除结果，勿重复提交`
    return
  }
  if (!session.isCurrent(target.page) || pendingRead.value !== target) return
  pendingRead.value = undefined
  pageService.showMessage(mode === 'retry' ? '原报表和版本已从当前查询范围移除' : '删除成功', 'success')
}
const verify = () => guarded(async () => {
  if (deletionRead.value) return finishDeletion(deletionRead.value, 'retry')
  const page = session.runtime
  const views = reportViews()
  const [directory, reports] = views
  const dataSet = directory?.dataSet
  const batchId = dataSet?.saveJournal.batchId
  if (!page || !directory || !reports || !dataSet || !batchId) throw new Error('缺少报表原保存批次')
  let outcome: Awaited<ReturnType<typeof dataSet.verifySaveJournalAndRead>>
  try {
    outcome = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: views,
      readbackViews: [directory, reports], discardNotApplied: true})
  } catch (cause) {
    if (session.isCurrent(page)) throw new Error(`核验原保存结果：${failure(cause)}；${Report.REPORT_UNCONFIRMED_HINT}`)
    return
  }
  if (!session.isCurrent(page)) return
  if (outcome.settlement === 'unknown') {
    const detail = outcome.verificationError?.message ?? outcome.journal.originalError?.message
    throw new Error(`原保存结果仍未确认${detail ? `：${detail}` : ''}；${Report.REPORT_UNCONFIRMED_HINT}`)
  }
  if (outcome.settlement === 'pending') {
    throw new Error(`原保存仍有阶段待处理，请按 SPARK Data 恢复动作继续；${Report.REPORT_UNCONFIRMED_HINT}`)
  }
  const label = outcome.settlement === 'confirmed' ? '原保存结果已确认'
    : outcome.settlement === 'partial' ? '原保存结果部分已确认生效' : '原保存结果已确认未生效'
  const readbackErrors = outcome.readbacks.filter(result => !result.success)
    .map(result => result.message ?? '读取视图已失效')
  if (awaitingReceipt?.batchId === batchId && awaitingReceipt.target.page === page) {
    const {target} = awaitingReceipt
    awaitingReceipt = undefined
    if (outcome.settlement === 'confirmed') {
      const issue = readbackErrors.length ? `目录回读失败：${readbackErrors.join('；')}`
        : outcome.readbacks.some(result => result.refreshStatus === 'deferred') ? '目录读取已延期' : undefined
      return finishDeletion(target, 'refreshed', issue)
    }
  }
  if (readbackErrors.length > 0) throw new Error(`${label}。目录回读失败：${readbackErrors.join('；')}`)
  if (outcome.draftCleanup === 'retained') {
    const next = outcome.journalReleased ? '可发起新的明确保存' : '原批次仍待处理'
    const errors = [outcome.cleanupError, outcome.releaseError].flatMap(error => error ? [error.message] : [])
    throw new Error(`${label}。原草稿已保留，${next}${errors.length ? `：${errors.join('；')}` : ''}`)
  }
  const detail = outcome.readbacks.some(result => result.refreshStatus === 'deferred') ? '，目录读取已延期'
    : outcome.draftCleanup === 'discarded' ? '，明确未生效的原草稿已撤销' : ''
  pageService.showMessage(label + detail, outcome.settlement === 'confirmed' ? 'success' : 'warning')
})

const runtime = computed(() => ready.value ? session.runtime : undefined)
const {lookupIssue, unresolvedCreators, retryCreators} = useCreatorReferenceLookup({runtime: () => runtime.value,
  sourceKey: () => viewKey.value, lookupKey: key('Base_UserInfo'), referenceField: 'createuser'})
const route = useRoute()
const routeSnapshot = computed(() => capturePageRoute(route))
function captureDialog(page: PageRuntime, kind: Dialog['kind']) {
  const opened = dialog.value
  if (!opened || opened.kind !== kind) return undefined
  const isCurrent = () => session.isCurrent(page) && dialog.value === opened
  const infoKey = viewKey.value
  return {
    key: opened.epoch, infoKey, reportKey, appKey, infoId: opened.infoId, reportId: opened.reportId, scenarioId,
    validate: (row: Readonly<DataRow>) => isCurrent()
      ? Report.syncReportAppName({info: view(infoKey), apps: view(appKey), id: opened.infoId, row})
      : '原报表编辑实例已失效',
    bind: (target: DialogControls | null) => {
      if (isCurrent()) controls = target ? {owner: opened, target} : undefined
    },
    invoke: (action: string, row: unknown) => {
      if (!isCurrent() || controls?.owner !== opened) return undefined
      return controls.target.invoke(action, isDataRow(row) ? row : undefined)
    },
    onReadbackIssue: (detail: string) => {
      if (isCurrent() && kind === 'model') message.value = `绑定模型已确认，${detail}`
    },
    onClose: (reason?: DialogCloseResult) => {
      if (isCurrent()) return closeDialog(reason)
      return undefined
    },
  }
}
const host = computed(() => {
  const current = runtime.value
  if (!current) return undefined
  const assertCurrent = () => {
    if (!session.isCurrent(current)) throw new Error('报表列表运行实例已失效')
  }
  return {runtime: current, assertCurrent, async invoke(command: string, input: unknown) {
    assertCurrent()
    if (command === 'reports.connect') return {
      components: {create: ReportCreateDialog, edit: FeatureRecordDialog, version: ReportVersionDialog, model: ReportModelDialog},
      capture: (kind: Dialog['kind']) => captureDialog(current, kind),
      locked,
      verification: () => ({visible: unconfirmed.value || !!deletionRead.value, disabled: busy.value,
        label: deletionRead.value ? '重读删除结果' : '核验原保存结果'}),
      formatDay: Report.formatReportDay,
    }
    if (command === 'reports.verify') {
      if (unconfirmed.value || deletionRead.value) await verify()
      return undefined
    }
    if (command === 'reports.create') {
      if (!locked()) await create()
      return undefined
    }
    if (locked() || !isDataRow(input)) return undefined
    const row = input
    if (!view(viewKey.value).rows.includes(row)) return undefined
    if (command === 'reports.source') await guarded(async () => {
      const original = view(viewKey.value).captureReadRow(row,['rowid','modid','version_id','version_dataid'])
      const order = props.output
      const check = () => {
        assertCurrent()
        assertSettled()
        original()
        if (order !== props.output) throw Error('原业务调用已变化')
        order?.assertCurrent()
      }
      const scope = captureReportScope(check)
      const read = async () => {
        check()
        const source = await Report.readReportOutputSource({info:view(viewKey.value),head:row,versions:view(versionsKey),models:view(key('Base_DataSet')),apps:view(appKey),check})
        check()
        const range = await scope(source.model)
        check()
        return {source,scope:range}
      }
      const initial = await read()
      const {source,scope:{model,key:businessKey,details}} = initial
      const delivery = order ? prepareReportDelivery(order,initial,read) : undefined
      sourceNote.value = {page:current,...(delivery ? {delivery} : {}),text:'本次核对报表 ' + source.id + '，启用版本 ' + source.version + '，模型 ' + source.name
        + '（' + source.model + '），所属应用系统 ' + source.appName + '（' + source.appId + '）。'
        + '主表 ' + model + '，业务主键 ' + businessKey + '，关联明细 ' + (details.join('、') || '无')
        + (order && delivery ? `。业务行 ${order.rowId}，格式 ${order.format}，存储目录 ${delivery.savePath}。` : '。未执行出件，仍需一条获准的业务记录和存储位置。')}
    })
    if (command === 'reports.remove') await remove(row)
    if (command === 'reports.edit') open('edit', row)
    if (command === 'reports.version') open('version', row)
    if (command === 'reports.model') open('model', row)
    return undefined
  }}
})
function idOf(target: DataView, row: DataRow): string | number {
  const id = target.getPkKey(row)
  if (id === undefined) throw new Error('记录缺少原生身份')
  return id
}
function open(kind: Dialog['kind'], row: DataRow): void {
  sourceNote.value = undefined
  try {
    const reason=Report.reportPendingReason(reportViews(),kind==='model')
    if(reason)throw new Error(reason)
    if (kind === 'model' && !Report.reportFieldText(row, 'version_id')) throw new Error('该报表没有启用版本，请先在历史版本中启动一个版本')
    dialog.value = {kind, infoId: idOf(view(viewKey.value), row), epoch: ++epoch}
  } catch (cause) { message.value = failure(cause) }
}
const create = () => guarded(async () => {
  const info = view(viewKey.value), report = view(reportKey)
  assertSettled()
  const infoId = idOf(info, await info.addRow({}))
  let reportId: string | number | undefined
  try {
    reportId = idOf(report, await report.addRow({RptID: String(infoId), State: '1', Version: '0', isMerg: '0', isDashboards: '0'}))
    info.updateEditingValue(infoId, 'version_id', String(reportId))
    dialog.value = {kind: 'create', infoId, reportId, epoch: ++epoch}
  } catch (cause) {
    if (reportId !== undefined) report.discardPendingChanges([reportId])
    info.discardPendingChanges([infoId])
    throw cause
  }
})
async function closeDialog(reason?: DialogCloseResult): Promise<void> {
  const original = reason === 'abandoned' ? dialog.value : undefined
  dialog.value = undefined
  controls = undefined
  if (typeof reason === 'object') {
    message.value = reason.modelReadbackError ? `绑定模型已确认，${reason.modelReadbackError}` : ''
    return
  }
  await guarded(async () => {
    if (reportViews().some(item => item.hasUnconfirmedSave)) throw new Error(`存在${Report.REPORT_UNCONFIRMED_HINT}`)
    await Promise.all([view(viewKey.value).refresh(), view(reportKey).refresh()])
  })
  if (original) {
    const warning = `已放弃原新增核验，服务端可能已部分或全部生效；请核对报表ID ${String(original.infoId)}、版本ID ${String(original.reportId)}`
    message.value = message.value ? `${warning}；刷新失败：${message.value}` : warning
  }
}
const remove = (row: DataRow) => guarded(async () => {
  const info = view(viewKey.value), id = idOf(info, row)
  assertSettled()
  const nameReadable = info.fieldAccess(row, 'RptName').read === 'visible'
  const fields = [...info.effectivePkFields, 'modid', 'version_id', 'version_dataid', ...(nameReadable ? ['RptName'] : [])]
  const assertReport = info.captureReadRow(row, fields)
  const originalHead = fields.map(field => row[field])
  const page = session.runtime, versions = view(versionsKey), reports = view(reportKey)
  const assertScope = () => {
    if (info.commitMode !== 'staged' || versions.commitMode !== 'staged'
      || reloadBlocked.value || !page || !session.isCurrent(page) || view(viewKey.value) !== info
      || view(versionsKey) !== versions || view(reportKey) !== reports || versions.queryContext['reportId'] !== String(id)) {
      throw Error('原报表已失效，请重新查询')
    }
  }
  // 确认前列明范围，确认后重新查询。仅比较原生键集合，排序不能改变删除目标。
  const readVersions = async () => {
    assertReport()
    assertScope()
    assertSettled()
    await versions.refresh()
    if (versions.loadingError) throw versions.loadingError
    assertReport()
    assertScope()
    assertSettled()
    const current = versions.captureReadResult()
    current()
    Report.assertReportVersionScope(versions, id)
    const proofs = new Map<string | number, () => void>()
    for (const version of versions.rows) {
      const check = versions.captureReadRow(version, [...versions.effectivePkFields, 'RptID'])
      const owner = version['RptID'], versionId = idOf(versions, version)
      if ((typeof owner !== 'string' && typeof owner !== 'number') || String(owner) !== String(id)) throw Error('版本与当前报表不一致')
      if (proofs.has(versionId)) throw Error('报表版本键重复，不能删除报表')
      proofs.set(versionId, check)
    }
    const ids = [...proofs.keys()]
    const active = Report.reportReference(row['version_id'])
    if (row['version_id'] === undefined || (active !== '' && ids.filter(key => Report.reportReference(key) === active).length !== 1)) {
      throw Error('未读到启用版本，不能删除报表')
    }
    return {proofs, current}
  }
  versions.queryContext = {reportId: String(id)}
  const original = await readVersions()
  const label = nameReadable ? Report.reportFieldText(row, 'RptName') : ''
  if (!await pageService.showConfirm(`确定删除报表${label ? `“${label}”` : ''}（报表编号 ${id}）及其 ${original.proofs.size} 个版本吗？`, '删除确认', {type: 'warning'})) return
  original.current()
  const latest = await readVersions()
  // 版本键集合未变时，报表所属应用、启用关系或本人的删除许可仍可能改变。
  await withQueryView(info, 'deleteReportHeader', async probe => {
    probe.filterExpression = {field:'rowid', operator:'eq', value:id}
    probe.sortExpression = []
    probe.queryConfig = {fields, allPages:true, cacheType:'none'}
    await probe.refresh()
    if (probe.loadingError) throw probe.loadingError
    const fresh = probe.rows[0]
    if (!fresh || probe.rows.length !== 1 || !probe.isCompleteResult(1) || probe.getPkKey(fresh) !== id) {
      throw Error('未读到唯一的原报表，请重新查询')
    }
    probe.captureReadRow(fresh, fields)()
    if (fields.some((field, index) => fresh[field] !== originalHead[index]) || probe.deleteActionState(fresh) !== 'enabled') {
      throw Error('报表信息或删除许可已变化，请重新核对')
    }
  })
  assertReport()
  assertScope()
  assertSettled()
  latest.current()
  const versionIds = [...latest.proofs.keys()]
  const staged: Array<{target: DataView; key: string | number; snapshot: DataRow}> = []
  const stage = async (target: DataView, key: string | number) => {
    assertScope()
    latest.current()
    if (target.dirtyTracking.hasPendingChanges(key) || target.hasEditingChanges(key)) throw Error('原删除目标已有其他修改')
    const removed = await target.removeRow(key)
    const snapshot = target.dirtyTracking.getPendingDeleteSnapshot(key)
    if (removed !== true || !snapshot) throw Error('报表及版本未完整标记，已停止删除')
    staged.push({target, key, snapshot})
  }
  if (original.proofs.size !== latest.proofs.size || versionIds.some(key => !original.proofs.has(key))) {
    throw Error('报表版本范围已变化，请重新核对后再删除')
  }
  if (!page) throw Error('原报表已失效，请重新查询')
  const target = {page, check: Report.captureReportDeletionReadback({directory: info, reports, id, versionIds})}
  let dispatched = false
  let readback: string | undefined
  try {
    for (const [versionId, check] of latest.proofs) {
      check()
      await stage(versions, versionId)
    }
    assertReport()
    await stage(info, id)
    assertScope()
    latest.current()
    if (staged.some(({target, key, snapshot}) => target.dirtyTracking.getPendingDeleteSnapshot(key) !== snapshot)) {
      throw Error('报表及版本未完整标记，已停止删除')
    }
    dispatched = true
    readback = await Report.commitReportChangesAndRead(
      {label: '删除报表', kind: 'delete', targets: [{view: versions, ids: versionIds}, {view: info, ids: [id]}]},
      {views: [info, reports], scope: '目录'},
    )
  } catch (cause) {
    if (dispatched && (info.hasUnconfirmedSave || versions.hasUnconfirmedSave)) {
      const batchId = info.dataSet?.saveJournal.batchId
      if (batchId) awaitingReceipt = {batchId, target}
    }
    if (!dispatched) {
      for (const {target, key, snapshot} of staged) {
        if (!target.destroyed && target.dirtyTracking.getPendingDeleteSnapshot(key) === snapshot) target.discardPendingChanges([key])
      }
    }
    throw cause
  }
  await finishDeletion(target, 'refreshed', readback)
})
</script>
