<!--
@module app:views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog
职责：只读展示入驻申请的账号与企业信息；待审核企业可审核通过（企业初始化命令）或不通过（审核状态改为未通过）。
边界：通过经原命令视图提交，分别展示受理、原企业审核状态及开通待核。不通过沿原列表视图保存，独立回读同一企业。
AI用途：区分初始化命令受理、原企业审核结果和实际开通，核验未知结果时不重发。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="listKey" :title="title" :width="960" :append-to-body="true"
    :close-disabled="busy || approving || ownUnconfirmed || checkingRejection" @update:model-value="close">
    <p v-if="error || hint" role="alert">{{ error || hint }}</p>
    <p v-if="checkingRejection" role="status">正在核验原企业审核状态。</p>
    <p v-else-if="!current && !rejectionSaved" role="status">原企业记录已变化，请关闭后刷新列表。</p>
    <p v-if="admissionObserved && actionable" role="status">原企业已入驻，列表仍显示待审核。请刷新列表核对开通状态。</p>
    <p v-if="pendingApproval" role="status">原初始化请求待核验。可重新读取原企业审核状态，请勿重复提交。</p>
    <RendererSection title="账号信息" :bordered="true" :grid-columns="1">
      <RendererForm :data-view-key="listKey" :context-row-id="recordId" :auto-columns="false" :show-data-view-meta="false" :grid-columns="4">
        <FieldImage field="personUrl" label="账号图标" :readonly="true" />
        <FieldText field="entadminAccount" label="企业账号" :readonly="true" />
        <FieldText field="contact_person" label="联系人" :readonly="true" />
        <FieldText field="entInfoUserPhone" label="联系号" :readonly="true" />
        <FieldText field="entMailbox" label="邮箱" :readonly="true" />
        <FieldText field="createtime" label="创建时间" :readonly="true" />
      </RendererForm>
    </RendererSection>
    <RendererSection title="企业信息" :bordered="true" :grid-columns="1">
      <RendererForm :data-view-key="listKey" :context-row-id="recordId" :auto-columns="false" :show-data-view-meta="false" :grid-columns="4">
        <FieldImage field="EnterpriseIcon" label="企业图标" :readonly="true" />
        <FieldText field="CName" label="企业中文名" :readonly="true" />
        <FieldText field="ShortCName" label="企业中文简称" :readonly="true" />
        <FieldText field="Name" label="企业英文名" :readonly="true" />
        <FieldText field="ShortName" label="企业英文简称" :readonly="true" />
        <FieldText field="entBusReg" label="营业执照注册号" :readonly="true" />
        <FieldText field="entOrgCer" label="机构代码证号" :readonly="true" />
        <FieldText field="domain_name" label="平台地址" :readonly="true" />
        <FieldImage field="entScanBusLicen" label="营业执照扫描件" :readonly="true" />
        <FieldImage field="entScanOrgCer" label="机构代码证扫描件" :readonly="true" />
      </RendererForm>
    </RendererSection>
    <template #footer>
      <RendererButton label="关闭" :disabled="busy || approving || ownUnconfirmed || checkingRejection" @click="close" />
      <template v-if="rejectionSaved">
        <RendererButton label="重新核验审核状态" button-type="primary" :disabled="checkingRejection" @click="verifyRejection" />
      </template>
      <template v-else-if="pendingApproval">
        <RendererButton label="核验初始化结果" button-type="primary" :disabled="approving" @click="verifyApproval" />
      </template>
      <template v-else-if="ownUnconfirmed">
        <RendererButton label="核验原保存结果" button-type="primary" :disabled="busy" @click="save" />
      </template>
      <template v-else-if="actionable && !admissionObserved">
        <RendererButton label="通过" button-type="success" :disabled="busy || approving || !current || foreignRecovery || recoveryEnded" @click="approve" />
        <RendererButton label="不通过" button-type="danger" :disabled="busy || approving || !current || foreignRecovery || recoveryEnded" @click="reject" />
      </template>
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, toRaw} from 'vue'
import {hasObservedAdmission} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource'
import {readEnterpriseAuditState, uniqueEnterpriseRow} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback'
import {submitDataSetCommand, type DataSetSaveJournal, type DataViewKey} from '@spark-appworks/spark-data'
import * as Components from '@spark-appworks/spark-component'
import type {DataViewRecordEditingFinish} from '@spark-appworks/spark-component'
const {PAGE_RUNTIME, RendererDialog, RendererSection, RendererForm, RendererButton, FieldText, FieldImage, useSparkComponent, useDataViewRecordEditing, consumeRequiredPageService} = Components
const props = defineProps<{assertEntry: () => void; listKey: DataViewKey; commandKey: DataViewKey; rejectionReadbackKey: DataViewKey; recordId: string; title: string}>()
const emit = defineEmits<{close: [result: DataViewRecordEditingFinish]}>()
const {sparkConsume} = useSparkComponent({type: 'enterprise-audit-dialog'})
const pageService = consumeRequiredPageService(sparkConsume, 'enterprise-audit-dialog')

const runtime = () => sparkConsume(PAGE_RUNTIME)
const owner = runtime()
const rejectionReadback = owner?.resolveView(props.rejectionReadbackKey)
const rejectionSaved = ref(false), checkingRejection = ref(false)
const rejectedState = 2
const reviewedEnterpriseId = props.recordId
let active = true
onBeforeUnmount(() => {active = false})
const {view, originalRow, busy, current, error, ownUnconfirmed, foreignRecovery, recoveryEnded, save, cancel} = useDataViewRecordEditing({
  mode: 'edit', runtime, dataViewKey: () => props.listKey, recordId: () => props.recordId, editableFields: ['CheckState'],
  onFinish: result => {
    if (result !== 'saved') {
      emit('close', result)
      return
    }
    rejectionSaved.value = true
    void verifyRejection()
  },
})
const command = runtime()?.resolveView(props.commandKey)
const approving = ref(false), admissionObserved = ref(command && hasObservedAdmission(command, reviewedEnterpriseId)), hint = ref('')
/** 打开或提交后固定原命令。核验失败时保留原批次，不能自动改认后继日志。 */
function capturePendingApproval() {
  const row = command?.rows.find(item => item['enterpriseId'] === reviewedEnterpriseId
    && typeof item['commandId'] === 'string' && command.hasUnconfirmedSaveFor([item['commandId']]))
  const id = row?.['commandId']
  return typeof id === 'string' ? {id, batchId: command?.dataSet?.saveJournal.batchId} : null
}
const pendingApproval = ref(capturePendingApproval())

function originalReceipt(journal: DataSetSaveJournal) {
  const pending = pendingApproval.value
  const item = journal.views[0]
  if (!pending?.batchId || journal.batchId !== pending.batchId || journal.views.length !== 1
    || !item || item.owner !== 'command' || item.tableName !== command?.tableName || item.viewId !== command.viewId
    || item.ids.length !== 1 || item.ids[0] !== pending.id) throw Error('原初始化批次与命令不匹配，请核对原提交')
  return item
}
const actionable = computed(() => String(originalRow['CheckState']) === '0' && view.fieldAccess(originalRow, 'CheckState').write === 'allowed')
const displayName = computed(() => props.title.replace(/^企业审核 - /u, ''))

function close(): void {
  if (busy.value || approving.value || ownUnconfirmed.value || checkingRejection.value) return
  if (rejectionSaved.value) emit('close', 'saved')
  else cancel()
}
async function confirmed(message: string, title: string): Promise<boolean> {
  try {
    if (!await pageService.showConfirm(message, title, {type: 'warning', confirmText: '确定', cancelText: '取消'})) return false
    return true
  } catch {
    return false
  }
}
/** 确认与实际派发必须基于打开时的同一企业行。 */
async function confirmAudit(message: string, title: string): Promise<(() => void) | undefined> {
  const read = view.captureReadRow(toRaw(originalRow), [view.primaryKey, 'CheckState'])
  const assertCurrent = () => {
    if (command && hasObservedAdmission(command, reviewedEnterpriseId)) {
      admissionObserved.value = true
      throw Error('原企业已入驻，不能重复审核')
    }
    if (!sameReview() || !current.value || !actionable.value || toRaw(uniqueEnterpriseRow(view, reviewedEnterpriseId)) !== toRaw(originalRow)
      || view.fieldAccess(originalRow, 'CheckState').write !== 'allowed') throw new Error('原企业审核入口已失效')
    read(); props.assertEntry()
  }
  assertCurrent()
  if (!await confirmed(message, title)) return undefined
  assertCurrent()
  return assertCurrent
}
function sameReview(): boolean {
  return active && owner?.destroyed === false && runtime() === owner && props.recordId === reviewedEnterpriseId
}

/** 命令回执仍归原批次，只有派发时的列表查询可以触发界面更新。 */
function captureApprovalDisplay(): () => boolean {
  const check = view.captureReadResult()
  return () => {
    if (!sameReview() || !command || owner?.resolveView(props.commandKey) !== command) return false
    try {check(); return true} catch {return false}
  }
}

async function showObservedAdmission(): Promise<void> {
  admissionObserved.value = true
  pageService.showMessage('初始化任务已受理，原企业审核状态为已入驻。企业开通仍待核验。', 'info')
  try {
    const result = await view.requestRefresh()
    if (!sameReview()) return
    if (result.refreshStatus !== 'read') throw Error(result.message ?? '企业列表未完成读取')
    cancel()
  } catch (cause) {
    if (sameReview()) hint.value = `原企业为已入驻。${cause instanceof Error ? cause.message : String(cause)}`
  }
}
async function approve(): Promise<void> {
  hint.value = ''
  if (!command || admissionObserved.value || approving.value || busy.value) return
  approving.value = true
  let display = sameReview
  try {
    display = captureApprovalDisplay()
    const assertOriginal = await confirmAudit(`确定要审核通过"${displayName.value}"吗？通过后将初始化企业，不能撤销。`, '审核通过确认')
    if (!assertOriginal) return
    await submitDataSetCommand(command, {enterpriseId: props.recordId}, {assertCurrent: () => {
      assertOriginal()
      if (runtime()?.resolveView(props.commandKey) !== command) throw Error('原企业审核入口已失效')
    }})
    if (display()) await showObservedAdmission()
  } catch (cause) {
    if (display()) hint.value = `审核通过未确认：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    approving.value = false
    pendingApproval.value = capturePendingApproval()
  }
}
async function verifyApproval(): Promise<void> {
  const pending = pendingApproval.value
  const dataSet = command?.dataSet
  if (!pending || !command || !dataSet || approving.value) return
  hint.value = ''
  approving.value = true
  let display = sameReview
  try {
    display = captureApprovalDisplay()
    const journal = dataSet.saveJournal
    const item = originalReceipt(journal)
    if (!display() || !pending.batchId || capturePendingApproval()?.id !== pending.id
      || item.state !== 'unknown' || journal.currentRecoverableAction !== 'verify-original-receipt') {
      throw Error('原初始化批次已变化，请核对原提交')
    }
    const result = await dataSet.verifySaveJournalAndRead({batchId: pending.batchId, receiptViews: [command], readbackViews: []})
    const receipt = originalReceipt(result.journal)
    if (receipt.state !== 'applied') throw result.verificationError ?? receipt.originalError ?? Error('原企业初始化仍未确认')
    if (!receipt.completed || receipt.confirmedCount !== 1
      || result.settlement !== 'confirmed' || !result.journal.completed) {
      throw Error('原初始化批次尚未完整确认，请核对原提交')
    }
    pendingApproval.value = null
    if (display()) await showObservedAdmission()
  } catch (cause) {
    if (display()) hint.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    approving.value = false
  }
}
/** A confirmed save permits only a fresh read of the same enterprise within the original page instance. */
async function verifyRejection(): Promise<void> {
  if (!active || !rejectionSaved.value || checkingRejection.value) return
  checkingRejection.value = true
  hint.value = ''
  try {
    if (!rejectionReadback || rejectionReadback.dataSet !== view.dataSet || !sameReview()) {
      throw Error('原企业审核回读入口已失效')
    }
    const assertList = view.captureReadResult()
    const readState = await readEnterpriseAuditState(rejectionReadback, reviewedEnterpriseId, () => {
      if (!sameReview() || owner?.resolveView(props.rejectionReadbackKey) !== rejectionReadback) {
        throw Error('原企业审核回读入口已失效')
      }
      assertList()
    })
    if (!sameReview()) return
    if (readState().state !== String(rejectedState)) throw Error('原企业当前状态尚未确认为未通过')
    pageService.showMessage('已核实该企业审核状态为未通过', 'success')
    emit('close', 'saved')
  } catch (cause) {
    if (sameReview()) hint.value = `审核保存已确认，${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    checkingRejection.value = false
  }
}
async function reject(): Promise<void> {
  if (approving.value || busy.value || rejectionSaved.value) return
  hint.value = ''
  approving.value = true
  try {
    const assertOriginal = await confirmAudit(`确定要审核不通过"${displayName.value}"吗？`, '审核不通过确认')
    if (!assertOriginal) return
    assertOriginal()
    const original = originalRow['CheckState']
    view.updateEditingValue(props.recordId, 'CheckState', typeof original === 'number' ? rejectedState : String(rejectedState))
    await save()
  } catch (cause) {
    hint.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    approving.value = false
  }
}
</script>
