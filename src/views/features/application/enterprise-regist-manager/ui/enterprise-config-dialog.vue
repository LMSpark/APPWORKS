<!--
@module app:views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog
职责：维护企业登录策略与 ent_config 中的注册审核、密码规则、默认密码、验证码位数、默认应用及 Login Token。
边界：标准字段的 valuePath 编辑原企业配置成员，保留已读取的未编辑成员。公共记录编辑提交，保存前后独立核验本次修改字段。
AI用途：按原企业回读实际提交的配置字段，默认应用变化时单独核验候选资格。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" :title="title" :width="680" :append-to-body="true"
    :close-disabled="busy || ownUnconfirmed" @update:model-value="close">
    <p v-if="hint || error" role="alert">{{ hint || error }}</p>
    <p v-if="!current && !receiptConfirmed" role="status">原企业配置已变化，请关闭并保留原修改。</p>
    <RendererForm v-if="!receiptConfirmed" :data-view-key="dataViewKey" :context-row-id="recordId" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1" label-width="140px">
      <FieldSelect field="loginPolicy" label="登录策略" placeholder="请选择登录策略" :option-data-view-key="policyKey" :clearable="true" :readonly="locked" />
      <FieldSwitch field="ent_config" :value-path="['user_audit']" label="用户注册审核" active-text="需要审核" inactive-text="无需审核" :readonly="locked" />
      <FieldSelect :field="ENTERPRISE_DEFAULT_APPLICATION.field" :value-path="defaultApplicationPath" label="默认应用" placeholder="未设置时登录后进入应用列表"
        :option-data-view-key="applicationKey" :filterable="true" :clearable="true" :readonly="locked" />
      <RendererDivider content="密码规则" content-position="left" />
      <FieldNumber field="ent_config" :value-path="['pwd_min_length']" label="密码最小长度" :min="4" :max="32" placeholder="沿用服务默认" :readonly="locked" />
      <FieldNumber field="ent_config" :value-path="['pwd_max_length']" label="密码最大长度" :min="6" :max="64" placeholder="沿用服务默认" :readonly="locked" />
      <FieldSwitch field="ent_config" :value-path="['pwd_require_letter']" label="必须包含字母" :readonly="locked" />
      <FieldSwitch field="ent_config" :value-path="['pwd_require_digit']" label="必须包含数字" :readonly="locked" />
      <FieldSwitch field="ent_config" :value-path="['pwd_require_special']" label="必须包含特殊字符" :readonly="locked" />
      <FieldText v-if="member('pwd_require_special') !== false" field="ent_config" :value-path="['pwd_special_chars']" label="允许的特殊字符"
        placeholder="!@#$%^&amp;*()_+-=[]{}:;,.?" :readonly="locked" />
      <RendererDivider content="默认密码" content-position="left" />
      <FieldText field="ent_config" :value-path="['mini_program_default_pwd']" label="小程序注册默认密码" placeholder="留空则由系统自动生成强密码"
        :show-password="true" :readonly="locked" />
      <RendererDivider content="验证码" content-position="left" />
      <FieldNumber field="ent_config" :value-path="['verification_code_length']" label="验证码位数" :min="4" :max="8"
        placeholder="沿用服务默认" :readonly="locked" />
      <RendererDivider content="统一登录 UI" content-position="left" />
      <FieldJson v-if="hasLoginToken" field="ent_config" :value-path="['loginToken']" label="Login Token" mode="text" :height="280" :readonly="locked" />
    </RendererForm>
    <p v-if="!receiptConfirmed" class="enterprise-config__hint">Login Token 由主应用登录前按租户读取；只能控制完整认证组件的结构、显隐和视觉。</p>
    <RendererButton v-if="!receiptConfirmed && !hasLoginToken" label="添加 Login Token" :disabled="locked || busy" @click="addLoginToken" />
    <template #footer>
      <RendererButton :label="closeLabel" :disabled="busy || ownUnconfirmed" @click="close" />
      <RendererButton :label="submitLabel" button-type="primary" :disabled="submitDisabled" @click="submit" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import type {DataView, DataViewKey} from '@spark-appworks/spark-data'
import * as Components from '@spark-appworks/spark-component'
import type {DataViewRecordEditingFinish} from '@spark-appworks/spark-component'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {saveEnterpriseConfiguration} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-config-dispatch'
import {captureDefaultCandidate, verifyEnterpriseDefaultCandidate} from '../model/enterprise-default-candidate'
import {assertDefaultApplicationTarget, assertEnterpriseConfigDraft, captureEnterpriseConfigSubmission, ENTERPRISE_CONFIG_FIELDS, ENTERPRISE_DEFAULT_APPLICATION,
  verifyEnterpriseConfig, type EnterpriseConfigSubmission} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback'
const {PAGE_RUNTIME, RendererDialog, RendererForm, RendererButton, RendererDivider, FieldText, FieldNumber, FieldSwitch, FieldSelect, FieldJson,
  useSparkComponent, useDataViewRecordEditing, consumeRequiredPageService} = Components
const props = defineProps<{dataViewKey: DataViewKey; policyKey: DataViewKey; applicationKey: DataViewKey; resolveQualification: () => DataView; assertEntry: () => void; recordId: string; title: string}>()
const emit = defineEmits<{close: [result: DataViewRecordEditingFinish]}>()
const {sparkConsume} = useSparkComponent({type: 'enterprise-config-dialog'})
const pageService = consumeRequiredPageService(sparkConsume, 'enterprise-config-dialog')
const runtime = sparkConsume(PAGE_RUNTIME)
const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
const receiptConfirmed = ref(false)
let submitted: EnterpriseConfigSubmission | undefined
const {view, row, originalRow, busy: editingBusy, current, locked: editingLocked, error, ownUnconfirmed, foreignRecovery, recoveryEnded, hasStaged, save, cancel} = useDataViewRecordEditing({
  mode: 'edit', runtime: () => sparkConsume(PAGE_RUNTIME), dataViewKey: () => props.dataViewKey, recordId: () => props.recordId,
  editableFields: ENTERPRISE_CONFIG_FIELDS, onFinish: result => {
    if (result === 'saved') receiptConfirmed.value = true
    else emit('close', result)
  },
})
const hint = ref('')
const defaultApplicationPath = [...ENTERPRISE_DEFAULT_APPLICATION.path]
const checking = ref(false)
const busy = computed(() => editingBusy.value || checking.value)
const locked = computed(() => editingLocked.value || checking.value)
const closeLabel = computed(() => receiptConfirmed.value ? '关闭' : foreignRecovery.value || recoveryEnded.value || hasStaged.value ? '关闭并保留修改' : '取消')
const submitLabel = computed(() => receiptConfirmed.value ? '核对保存后的配置' : ownUnconfirmed.value ? '核验原保存结果' : '保存配置')
const submitDisabled = computed(() => busy.value || !receiptConfirmed.value && (foreignRecovery.value || recoveryEnded.value || !current.value && !ownUnconfirmed.value))
const hasLoginToken = computed(() => member('loginToken') !== undefined)
let active = true
onBeforeUnmount(() => {active = false})

function member(name: string): unknown {
  const source = row.value
  if (!source) return undefined
  try {
    return view.readFieldMember(source, {field: 'ent_config', path: [name]})
  } catch {
    return undefined
  }
}
function addLoginToken(): void {
  hint.value = ''
  try {
    view.updateEditingMember(props.recordId, {field: 'ent_config', path: ['loginToken'], value: {}})
  } catch (cause) {
    hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}
function changedDefaultApplication(): string | null {
  const edited = row.value
  const original = view.dirtyTracking.getOriginal(props.recordId) ?? originalRow
  if (!edited || Object.is(edited['ent_config'], original['ent_config'])) return null
  if (view.fieldAccess(originalRow, 'ent_config').read !== 'visible') throw Error('原企业配置不可读，无法比对默认项目')
  const desired = view.readFieldMember(edited, ENTERPRISE_DEFAULT_APPLICATION)
  if (desired === undefined || desired === null || desired === '' || desired === view.readFieldMember(original, ENTERPRISE_DEFAULT_APPLICATION)) return null
  assertDefaultApplicationTarget(desired)
  return desired
}

function close(): void {
  if (busy.value || ownUnconfirmed.value) return
  if (receiptConfirmed.value) emit('close', 'preserved')
  else cancel()
}

function assertOriginalScope(enterpriseId: string): undefined {
  if (!active || !authenticationIsCurrent() || sparkConsume(PAGE_RUNTIME) !== runtime || view.destroyed
    || props.recordId !== enterpriseId || view.queryContext['enterpriseId'] !== enterpriseId
    || runtime?.resolveView(props.dataViewKey) !== view) throw Error('原企业配置办理范围已失效')
}

async function verifyReadback(): Promise<void> {
  checking.value = true
  hint.value = '配置保存已确认，正在回读原企业配置…'
  try {
    if (!submitted) throw Error('缺少原提交字段的比较依据')
    const {enterpriseId} = submitted
    await verifyEnterpriseConfig(view, submitted, {against: 'submitted', assertCurrent: () => assertOriginalScope(enterpriseId)})
    assertOriginalScope(enterpriseId)
    pageService.showMessage('配置保存成功', 'success')
    emit('close', 'saved')
  } catch (cause) {
    if (active) hint.value = `配置保存已确认，原企业回读未完成：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    if (active) checking.value = false
  }
}

async function submit(): Promise<void> {
  if (busy.value) return
  hint.value = ''
  if (receiptConfirmed.value) {await verifyReadback(); return}
  if (ownUnconfirmed.value) {
    try {
      assertOriginalScope(props.recordId)
      await save()
      if (receiptConfirmed.value) await verifyReadback()
    } catch (cause) {if (active) hint.value = cause instanceof Error ? cause.message : String(cause)}
    return
  }
  const edited = row.value
  if (!current.value || !edited) return
  try {
    const enterpriseId = props.recordId
    // 原列表只约束首次派发。已发出的提交仍按原配置视图和会话核验。
    let checkCandidate: (() => void) | undefined
    const assertDispatch = () => {
      props.assertEntry()
      assertOriginalScope(enterpriseId)
      checkCandidate?.()
    }
    assertDispatch()
    const submission = captureEnterpriseConfigSubmission(view, enterpriseId, {opening: originalRow, edited})
    // 只校验本次提交字段，未获读取许可的其他配置不能参与判断。
    if (submission?.fields.some(item => item.field === 'loginPolicy')) {
      const policy = edited['loginPolicy']
      if (typeof policy !== 'string' || !policy.trim()) throw Error('请选择登录策略')
    }
    const changesConfig = submission?.fields.some(item => item.field === 'ent_config')
    if (changesConfig) {
      const min = member('pwd_min_length'), max = member('pwd_max_length')
      if (typeof min === 'number' && typeof max === 'number' && max <= min) throw Error('密码最大长度必须大于最小长度')
    }
    const applicationId = changesConfig ? changedDefaultApplication() : null
    checking.value = true
    if (applicationId !== null) {
      const choices = runtime?.resolveView(props.applicationKey)
      const qualification = props.resolveQualification()
      if (!choices) throw Error('入驻管理缺少原项目资格核验视图')
      const target = {enterpriseId, applicationId}
      const checkSelection = captureDefaultCandidate(choices, target)
      const assertSelection = () => {
        if (runtime?.resolveView(props.applicationKey) !== choices || props.resolveQualification() !== qualification) {
          throw Error('默认应用候选视图已变化')
        }
        checkSelection()
      }
      const checkQualification = await verifyEnterpriseDefaultCandidate({
        view: qualification, target, assertCurrent: () => {
          assertDispatch()
          assertSelection()
          if (submission) assertEnterpriseConfigDraft(view, submission, row.value)
          return undefined
        },
      })
      checkCandidate = () => {
        assertSelection()
        checkQualification()
      }
    }
    if (submission) {
      const assertCurrent = (): undefined => {
        assertDispatch()
        if (!current.value) throw Error('原企业配置编辑已失效，请重新打开')
        assertEnterpriseConfigDraft(view, submission, row.value)
      }
      await verifyEnterpriseConfig(view, submission, {against: 'original', assertCurrent})
      assertCurrent()
    }
    submitted = submission
    if (submission) await saveEnterpriseConfiguration(view, assertDispatch, save)
    else await save()
    if (receiptConfirmed.value) await verifyReadback()
  } catch (cause) {
    if (active) hint.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active) checking.value = false
  }
}
</script>

<style scoped>
.enterprise-config__hint {margin: 0; color: var(--el-text-color-secondary); font-size: 12px}
</style>
