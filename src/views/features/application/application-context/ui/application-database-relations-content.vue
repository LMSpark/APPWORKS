<!--
@module app:views/features/application/application-context/ui/application-database-relations-content
职责：应用关联数据库的业务内容：列出所给应用已关联的数据库，从可选数据库中添加关联，删除非默认关联。
边界：消费宿主提供的PageRuntime中93DF场景正式DataView；新增与删除经DataSet保存，默认数据库(isRef=0)不可删除。应用身份只来自sysid属性。
AI用途：关联数据库页与应用管理弹窗复用本组件；迁移时核对sysid来源、候选视图输入参数与关联记录写入字段。
-->
<template>
  <div class="database-relations-content">
    <p v-if="message && !choosing" role="alert">{{ message }}</p>
    <p v-if="directoryIssue && !choosing" role="alert">{{ directoryIssue }}
      <RendererButton v-if="!directoryRestricted" label="重读数据库信息" :disabled="busy" @click="loadDatabases(true)" />
    </p>
    <RendererButton v-if="receiptBatch" label="核验原提交" :disabled="busy" @click="verifyOriginal" />
    <RendererButton v-if="pendingRead" label="重读原关联" :disabled="busy" @click="retryRead" />
    <RendererTable v-if="currentTarget && !pendingRead" :data-view-key="relationKey" :children="relationFields" :toolbar="toolbar" :stripe="true"
      :highlight-current-row="true" :show-data-view-meta="false" />
    <DataViewEntityPickerDialog v-if="choosing" :key="choosing.context.sysid" :data-view-key="candidateKey" title="选择数据库"
      :fields="candidateFields" :filter-fields="candidateFilterFields" :required-fields="candidateRequiredFields"
      :is-target-current="choosing.isCurrent" :query-context="choosing.context" :pending="writeBlocked" :issue="message" @close="choosing = null" @choose="choose" />
  </div>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue'
import {buildDataViewKey, RequestState, type DataRow, type DataSetSaveChangesViewResult, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {DataViewEntityPickerDialog, PAGE_RUNTIME, RendererButton, RendererTable, useSparkComponent, type DataViewEntityPickerProof, type RToolbarProps, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {isDatabaseReference, checkRelationDirectory, relationReadbacks, type DatabaseRelationReadback, databaseReferenceId, databaseRelationValues, matchesDatabaseDraft, withApplicationDatabaseSelection} from '../../application-manager/model/application-database-selection'

const props = defineProps<{sysid: string}>()
const scenarioId = '93DF05182084B1F0E8DA7283E83BBE0C'
const key = (model: string) => buildDataViewKey(model, 'default', scenarioId)
const databaseKey = key('_base_dbInfo'), relationKey = key('Base_AppAndSource_Relation'), candidateKey = key('db_relation_sel')
const readbackKey = buildDataViewKey('Base_AppAndSource_Relation', 'readback', scenarioId)
const {sparkConsume} = useSparkComponent({type: 'application-database-relations-content'})
const pageService = consumeRequiredPageService(sparkConsume, 'application-database-relations-content')

type RelationPicker = Readonly<{
  context: Readonly<{sysid: string; database: 'database'; conidsArray: readonly (string | number)[]}>
  assertRelations: () => void
  isCurrent: () => boolean
}>
const busy = ref(false), choosing = shallowRef<RelationPicker | null>(null), message = ref(''), revision = ref(0)
const view = (dataViewKey: DataViewKey): DataView => {
  const found = sparkConsume(PAGE_RUNTIME)?.resolveView(dataViewKey)
  if (!found) throw new Error(`关联数据库缺少正式视图 ${dataViewKey}`)
  return found
}
const text = (row: DataRow | null | undefined, field: string) => {
  const raw = row?.[field]
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
}
const failure = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)
/** 关联行不持有数据库详情。仅当前完整目录可证明原引用唯一，筛选后的子集不能代替目录。 */
const directoryRestricted = computed(() => {
  revision.value
  const databases = view(databaseKey)
  return !!databases.filterExpression || !!databases.scopeFilter || databases.queryConfig.allPages !== true
})
const directoryIssue = computed(() => {
  revision.value
  const databases = view(databaseKey)
  if (directoryRestricted.value) return '数据库目录范围已变化，请重新打开关联数据库'
  if (databases.requestState === RequestState.Preparing || databases.requestState === RequestState.Loading) return ''
  if (databases.loadingError) return `获取数据库信息失败：${databases.loadingError.message}`
  if (databases.requestState === RequestState.Failed) return '获取数据库信息失败'
  return databases.isCompleteResult() ? '' : '数据库目录尚未完整读取'
})
const databaseDetail = (conid: unknown, field: string) => {
  revision.value
  const databases = view(databaseKey)
  if (typeof conid === 'string' ? !conid.trim() : typeof conid !== 'number' || !Number.isFinite(conid)) return ''
  if (databases.requestState !== RequestState.Loaded || directoryIssue.value || !databases.isCompleteResult()) return ''
  const matches = databases.rows.filter(row => row['Id'] === conid)
  const row = matches[0]
  if (!row || matches.length !== 1 || databases.fieldAccess(row, 'Id').read !== 'visible'
    || databases.fieldAccess(row, field).read !== 'visible') return ''
  return text(row, field)
}
const fromDatabase = (field: string, label: string, minWidth = 120): SparkNode => ({type: 'r-text', props: {
  field: 'conid', label, readonly: true, minWidth, sortable: false, showOverflowTooltip: true,
  displayFormatter: (conid: unknown) => databaseDetail(conid, field)}})
const relationFields: SparkNode[] = [
  {type: 'r-checkbox', props: {field: 'isRef', label: '是否引用', readonly: true, width: 90, trueValue: 1, falseValue: 0}},
  {type: 'r-text', props: {field: 'conName', label: '数据库名', readonly: true, minWidth: 160, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'cnName', label: '数据库中文名', readonly: true, minWidth: 180, showOverflowTooltip: true}},
  fromDatabase('ServerName', '服务器地址', 180), fromDatabase('Port', '端口', 100), fromDatabase('Type', '类型', 100),
  fromDatabase('SchemaName', '架构名称', 120), fromDatabase('Remark', '备注', 200),
]
const candidateRequiredFields = ['Id', 'Name', 'Remark'] as const
const candidateColumns = [
  {field: 'Name', label: '数据库名', minWidth: 180},
  {field: 'Remark', label: '描述', minWidth: 220},
  {field: 'Port', label: '端口', minWidth: 100},
  {field: 'Type', label: '类型', minWidth: 100},
]
const candidateFields: SparkNode[] = candidateColumns.map(column =>
  ({type: 'r-text', props: {...column, readonly: true, sortable: false, showOverflowTooltip: true}}))
const candidateFilterFields: SparkNode[] = candidateColumns.map(({field, label}) =>
  ({type: 'r-text', props: {field, label, filterTrim: true}}))

const current = computed(() => {revision.value; return view(relationKey).currentRow})
let active = true

function isCurrentTarget(relations: DataView, sysid = props.sysid): boolean {
  return active && !relations.destroyed && !!sysid && props.sysid === sysid && relations.queryContext['sysid'] === sysid
}

const currentTarget = computed(() => {revision.value; return isCurrentTarget(view(relationKey))})
const pendingRead = computed(() => {
  revision.value
  return currentTarget.value ? relationReadbacks(view(relationKey)).get(props.sysid) : undefined
})
const writeBlocked = computed(() => {
  revision.value
  const relations = view(relationKey)
  return busy.value || !!pendingRead.value || relations.mutating || relations.hasUnconfirmedSave || !currentTarget.value
})
const receiptBatch = computed(() => {
  revision.value
  const relations = view(relationKey), journal = relations.dataSet?.saveJournal
  const [record] = journal?.views ?? []
  return currentTarget.value && relations.hasUnconfirmedSave && journal?.currentRecoverableAction === 'verify-original-receipt'
    && journal.views.length === 1 && record?.state === 'unknown' && record.ids.length === 1
    && record.tableName === relations.tableName && record.viewId === relations.viewId ? journal.batchId : null
})
const toolbar = computed<RToolbarProps>(() => ({children: [
  {type: 'r-button', props: {label: '添加', buttonType: 'primary', disabled: writeBlocked.value, onClick: openChoose}},
  {type: 'r-button', props: {label: '删除', buttonType: 'danger', onClick: remove,
    disabled: writeBlocked.value || !isDatabaseReference(current.value?.['isRef'])}},
]}))

let stops: (() => void)[] = []
function unbind(): void { for (const stop of stops) stop(); stops = [] }
function listen(target: DataView): void {
  const bump = () => {revision.value++}
  for (const event of ['currentRowChanged', 'rowsChanged', 'cleared', 'configChanged', 'requestStateChanged', 'mutatingChanged'] as const) {
    target.events.on(event, bump); stops.push(() => target.events.off(event, bump))
  }
}
async function loadRelations(): Promise<void> {
  const relations = view(relationKey), sysid = props.sysid
  message.value = ''
  if (!sysid) { message.value = '缺少应用系统身份，无法读取关联数据库'; return }
  if (busy.value || relations.mutating || relations.hasUnconfirmedSave) {
    message.value = !isCurrentTarget(relations) ? '请返回原应用核验关联提交'
      : relations.hasUnconfirmedSave ? '原关联提交结果未知，待核验' : '原关联提交正在处理'
    return
  }
  relations.queryContext = {sysid}
  if (relationReadbacks(relations).has(sysid)) {
    revision.value++
    message.value = '原关联提交已确认，请重读原关联'
    return
  }
  try {
    await relations.refresh()
    if (isCurrentTarget(relations, sysid) && relations.loadingError) throw relations.loadingError
  } catch (cause) {
    if (isCurrentTarget(relations, sysid)) message.value = `获取已关联数据库列表失败：${failure(cause)}`
  }
}
/** 嵌入其他页时宿主未装载数据库信息，首次使用时读取；已装载则复用。 */
async function loadDatabases(retry = false): Promise<void> {
  const databases = view(databaseKey)
  if (directoryRestricted.value || (retry ? !directoryIssue.value : databases.requestState !== RequestState.Idle)) return
  await databases.requestRefresh({defer: false})
}
onMounted(() => {
  try {
    listen(view(relationKey)); listen(view(databaseKey))
    void loadDatabases()
    void loadRelations()
  } catch (cause) { message.value = failure(cause) }
})
watch(() => props.sysid, () => {
  choosing.value = null
  void loadRelations()
}, {flush: 'sync'})
onBeforeUnmount(() => {active = false; unbind()})

function openChoose(): void {
  if (writeBlocked.value || choosing.value) return
  message.value = ''
  try {
    const relations = view(relationKey), sysid = props.sysid, assertResult = relations.captureReadResult()
    if (!relations.isCompleteResult()) {
      throw new Error('未能确认当前应用的数据库关联已读全')
    }
    const original = relations.rows.map(row => {
      const assertRow = relations.captureReadRow(row, ['sysid', 'type', 'conid'])
      if (row['sysid'] !== sysid || row['type'] !== 'database') throw new Error('数据库关联与原应用查询范围不一致')
      return {id: databaseReferenceId(row['conid']), assertRow}
    })
    const assertRelations = () => {
      if (!isCurrentTarget(relations, sysid) || view(relationKey) !== relations) throw new Error('原应用关联办理对象已变化')
      assertResult()
      for (const item of original) item.assertRow()
    }
    choosing.value = {
      context: {conidsArray: original.map(item => item.id), database: 'database', sysid}, assertRelations,
      isCurrent() {
        if (choosing.value?.assertRelations !== assertRelations) return false
        try {assertRelations(); return true} catch {return false}
      },
    }
  } catch (cause) { message.value = failure(cause) }
}

type RelationSubmission = Readonly<{sysid: string; id: string | number; databaseId?: string | number}>
type RelationReadback = Readonly<{
  submission: RelationSubmission
  operation: '关联' | '删除' | '原关联提交'
  receipt: DataSetSaveChangesViewResult | undefined
}>

/** 应用关联使用同一个暂存视图。明确拒绝只清理与原捕获匹配的草稿。 */
async function commit(relations: DataView, submission: RelationSubmission): Promise<DataSetSaveChangesViewResult | undefined> {
  const dataSet = relations.dataSet
  if (!dataSet) throw new Error('关联视图缺少DataSet')
  if (!isCurrentTarget(relations, submission.sysid)) {
    if (!relations.destroyed && !relations.hasUnconfirmedSave) relations.discardPendingChanges([submission.id])
    throw new Error('原应用关联办理对象已变化')
  }
  const accepted = await dataSet.saveRecord(relations, submission.id, {discardNotApplied: true})
  return accepted.viewResults[0]
}

function acceptedRelationId(submission: RelationSubmission, receipt: DataSetSaveChangesViewResult | undefined): string | number {
  if (submission.databaseId === undefined && receipt?.deletedCount === 1) return submission.id
  const created = receipt?.createdIdentities?.[0]
  if (submission.databaseId !== undefined && receipt?.createdCount === 1 && receipt.createdIdentities?.length === 1
    && created?.submittedId === submission.id && created.savedId !== '') return created.savedId
  throw new Error('原关联回执缺少对应的正式关系键')
}

/** 解除前和保存后均按原应用、关系键与数据库引用核验。删除回执后只接受完整空结果。 */
async function readRelation(relations: DataView, target: RelationSubmission) {
  const {sysid, id: relationId, databaseId} = target
  const readback = view(readbackKey)
  readback.queryContext = {sysid, relationId}
  const exact = await readback.requestRefresh({defer: false})
  if (!isCurrentTarget(relations, sysid) || readback.queryContext['relationId'] !== relationId
    || readback.queryContext['sysid'] !== sysid) throw Error('原应用关联办理对象已变化')
  if (exact.refreshStatus !== 'read') throw exact.error ?? new Error(exact.message ?? '原关系未完成读取')
  readback.captureReadResult()()
  const expectedCount = databaseId === undefined ? 0 : 1
  if (!readback.isCompleteResult(expectedCount)) {
    throw new Error(databaseId === undefined ? '原关系仍可读或未确认消失' : '回读未返回唯一原关联')
  }
  if (databaseId !== undefined) {
    const [row] = readback.rows
    if (!row || readback.getPkKey(row) !== relationId || row[readback.primaryKey] !== relationId
      || row['sysid'] !== sysid || row['type'] !== 'database' || row['conid'] !== databaseId || !isDatabaseReference(row['isRef'])) {
      throw new Error('回读与原应用或数据库关联不一致')
    }
    const assertRow = readback.captureReadRow(row, [readback.primaryKey, 'sysid', 'type', 'conid', 'isRef'])
    assertRow()
    return {readback, row, assertRow}
  }
  return {readback, row: undefined, assertRow: readback.captureReadResult()}
}

async function reportReadback(relations: DataView, request: RelationReadback): Promise<void> {
  const {submission, operation, receipt} = request
  const {sysid, databaseId} = submission
  try {
    const id = acceptedRelationId(submission, receipt)
    const target = {sysid, id, operation, ...(databaseId === undefined ? {} : {databaseId})}
    relationReadbacks(relations).set(sysid, target)
    await reconcile(relations, target)
  } catch (cause) {
    if (isCurrentTarget(relations, sysid)) message.value = `${operation}已确认，关联列表回读失败：${failure(cause)}`
  }
}

async function reconcile(relations: DataView, target: DatabaseRelationReadback): Promise<void> {
  const {sysid, operation} = target
  const pending = relationReadbacks(relations)
  const currentRequest = () => isCurrentTarget(relations, sysid) && pending.get(sysid) === target
  if (!currentRequest()) return
  try {
    const exact = await readRelation(relations, target)
    if (!currentRequest()) return
    const check = exact.assertRow
    const result = await relations.requestRefresh({defer: false})
    if (!currentRequest()) return
    if (result.refreshStatus !== 'read') throw new Error(result.message ?? '目录未完成读取')
    check()
    checkRelationDirectory(relations, target)
    pending.delete(sysid)
    message.value = operation === '原关联提交' ? '原关联提交已确认' : `${operation}成功`
  } catch (cause) {
    if (currentRequest()) message.value = `${operation}已确认，关联列表回读失败：${failure(cause)}`
  }
}

async function retryRead(): Promise<void> {
  const target = pendingRead.value
  if (!target || busy.value) return
  busy.value = true
  try { await reconcile(view(relationKey), target) }
  finally { busy.value = false; revision.value++ }
}

async function verifyOriginal(): Promise<void> {
  const relations = view(relationKey), dataSet = relations.dataSet
  const batchId = receiptBatch.value, sysid = props.sysid
  const id = dataSet?.saveJournal.views[0]?.ids[0]
  if (busy.value || !dataSet || !batchId || id === undefined || !isCurrentTarget(relations, sysid)) return
  const deleting = relations.dirtyTracking.isPendingDelete(id)
  const originalDatabase = relations.getEditingRow(id)?.['conid']
  busy.value = true
  try {
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [relations], readbackViews: [], discardNotApplied: true})
    if (!isCurrentTarget(relations, sysid)) return
    if (result.settlement === 'confirmed') {
      const receipt = result.confirmedViewResults?.find(item => item.tableName === relations.tableName && item.viewId === relations.viewId)
      try {
        const submission = {sysid, id, ...(deleting ? {} : {databaseId: databaseReferenceId(originalDatabase)})}
        await reportReadback(relations, {submission, receipt, operation: '原关联提交'})
      } catch (cause) {
        if (isCurrentTarget(relations, sysid)) message.value = `原关联提交已确认，关联列表回读失败：${failure(cause)}`
      }
    }
    else if (result.settlement === 'not-applied') {
      message.value = result.draftCleanup === 'discarded' ? '原关联提交未生效，已撤销原草稿' : '原关联提交未生效，草稿仍保留'
    } else message.value = result.verificationError ? `原关联提交仍待核验：${result.verificationError.message}` : '原关联提交仍待核验'
  } catch (cause) {
    if (isCurrentTarget(relations, sysid)) message.value = `原关联提交核验失败：${failure(cause)}`
  } finally {
    busy.value = false
    revision.value++
  }
}

async function choose(row: DataRow, proof: DataViewEntityPickerProof): Promise<void> {
  const relations = view(relationKey), picker = choosing.value
  if (!picker || writeBlocked.value || !isCurrentTarget(relations, picker.context.sysid)) return
  if (relations.addActionState() !== 'enabled') { message.value = '当前无新增数据库关联的权限'; return }
  const {sysid, conidsArray} = picker.context
  let discardDraft: (() => void) | undefined
  busy.value = true; message.value = ''
  try {
    proof.assertCurrent()
    picker.assertRelations()
    const fields = databaseRelationValues(row), {conid} = fields
    if (conidsArray.includes(conid)) throw new Error('原数据库候选已关联')
    const values = {...fields, type: 'database', sysid, isRef: 1}
    const created = await relations.addRow(values)
    const pk = relations.getPkKey(created)
    if (pk === undefined) throw new Error('关联记录新增缺少正式行身份')
    const originalDraft = relations.dirtyTracking.getPendingCreateSnapshot(pk)
    if (!originalDraft || !matchesDatabaseDraft(relations.getEditingRow(pk), values)) throw new Error('缺少原数据库关联草稿')
    const draftCurrent = () => !relations.destroyed && relations.dirtyTracking.getPendingCreateSnapshot(pk) === originalDraft
      && matchesDatabaseDraft(relations.getEditingRow(pk), values)
    discardDraft = () => {
      if (draftCurrent() && !relations.hasUnconfirmedSave) relations.discardPendingChanges([pk])
    }
    const assertCurrent = () => {
      if (choosing.value !== picker || !draftCurrent()) throw new Error('原数据库关联草稿已变化')
      picker.assertRelations()
      proof.assertCurrent()
    }
    assertCurrent()
    await proof.verify()
    const submission = {sysid, id: pk, databaseId: conid}
    const receipt = await withApplicationDatabaseSelection(relations, assertCurrent, () => commit(relations, submission))
    choosing.value = null
    await reportReadback(relations, {submission, receipt, operation: '关联'})
  } catch (cause) {
    discardDraft?.()
    if (relations.hasUnconfirmedSave) choosing.value = null
    if (isCurrentTarget(relations, sysid)) message.value = relations.hasUnconfirmedSave ? '关联结果未知，原提交待核验' : `添加数据库关联失败：${failure(cause)}`
  } finally {
    busy.value = false
    revision.value++
  }
}

async function remove(): Promise<void> {
  const relations = view(relationKey), row = relations.currentRow, sysid = props.sysid
  const id = row ? relations.getPkKey(row) : undefined
  if (writeBlocked.value || !row || id === undefined) return
  if (row['sysid'] !== sysid || row['type'] !== 'database' || !isDatabaseReference(row['isRef'])) {
    message.value = '只能解除当前应用的引用数据库'
    return
  }
  if (relations.deleteActionState(row) !== 'enabled') { message.value = '当前无删除该关联的权限'; return }
  busy.value = true; message.value = ''
  try {
    const nameReadable = relations.fieldAccess(row, 'conName').read === 'visible'
    const originalRead = relations.captureReadRow(row, [relations.primaryKey, 'sysid', 'type', 'isRef', 'conid',
      ...(nameReadable ? ['conName'] : [])])
    const databaseId = databaseReferenceId(row['conid'])
    const assertSelection = () => {
      originalRead()
      if (relations.currentRow !== row || relations.deleteActionState(row) !== 'enabled') throw Error('当前关联选择或删除权限已变化')
    }
    const label = nameReadable ? text(row, 'conName') || String(id) : String(id)
    const confirmed = await pageService.showConfirm(`确定要删除数据库关联"${label}"吗？`, '删除确认', {type: 'warning'})
    if (!confirmed || !isCurrentTarget(relations, sysid)) return
    assertSelection()
    const checked = await readRelation(relations, {sysid, id, databaseId})
    assertSelection()
    if (!checked.row || checked.readback.deleteActionState(checked.row) !== 'enabled') throw Error('当前无删除该关联的权限')
    checked.assertRow()
    if (relations.hasEditingChanges(id) || relations.dirtyTracking.hasPendingChanges(id)) throw Error('原关联尚有待处理的修改')
    if (await relations.removeRow(id) !== true) throw Error('原关联未能暂存删除')
    const snapshot = relations.dirtyTracking.getPendingDeleteSnapshot(id)
    if (!snapshot || snapshot['sysid'] !== sysid || snapshot['conid'] !== databaseId
      || snapshot['type'] !== 'database' || !isDatabaseReference(snapshot['isRef'])) throw Error('原关联删除目标已变化')
    const assertRemoval = () => {
      checked.assertRow()
      if (!isCurrentTarget(relations, sysid) || relations.dirtyTracking.getPendingDeleteSnapshot(id) !== snapshot
        || checked.readback.deleteActionState(checked.row) !== 'enabled') throw Error('原关联删除范围已变化')
    }
    const submission = {sysid, id}
    try {
      const receipt = await withApplicationDatabaseSelection(relations, assertRemoval, () => commit(relations, submission))
      await reportReadback(relations, {submission, receipt, operation: '删除'})
    } catch (cause) {
      if (!relations.destroyed && !relations.hasUnconfirmedSave && relations.dirtyTracking.getPendingDeleteSnapshot(id) === snapshot) {
        relations.discardPendingChanges([id])
      }
      throw cause
    }
  } catch (cause) {
    if (isCurrentTarget(relations, sysid)) message.value = relations.hasUnconfirmedSave ? '删除结果未知，原提交待核验' : `删除数据库关联失败：${failure(cause)}`
  } finally {
    busy.value = false
    revision.value++
  }
}

</script>

<style scoped>
.database-relations-content {display: grid; gap: 16px}
</style>
