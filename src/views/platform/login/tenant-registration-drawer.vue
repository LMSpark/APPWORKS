<!--
@module app:views/platform/login/tenant-registration-drawer
职责：右侧抽屉内以标准组件编辑注册租户命令行；保存、取消与结果未知时的管理员待核状态复用公共单记录生命周期。
边界：不创建数据实例、不直接调用认证接口；结果未知时可收起但不能重提；明确失败后通知宿主改开新命令行，回执由宿主读取。
AI用途：区分企业注册的管理员待核状态与可重新发起的明确失败。
-->
<template>
  <RendererDrawer :model-value="!minimized" :data-view-key="dataViewKey" title="注册租户" :close-disabled="busy || ownUnconfirmed" @update:model-value="cancel">
    <RendererForm :data-view-key="dataViewKey" data-member="currentRow" :context-row-id="recordId" :grid-columns="1" :auto-columns="false"
      :show-data-view-meta="false" :form-props="{labelPosition: 'top'}">
      <FieldText field="domainKey" label="企业英文简称（登录标识）" placeholder="如 Acme" prefix-icon="Postcard" :readonly="locked" />
      <FieldText field="englishName" label="企业英文名称" placeholder="企业英文名称" prefix-icon="OfficeBuilding" :readonly="locked" />
      <FieldText field="chineseName" label="企业中文名称" placeholder="企业中文名称" :readonly="locked" />
      <FieldText field="chineseShortName" label="企业中文简称" placeholder="企业中文简称" :readonly="locked" />
      <FieldText field="administratorAccount" label="管理员账号" placeholder="管理员账号" prefix-icon="User" :readonly="locked" />
      <FieldText field="administratorPassword" label="管理员密码" placeholder="至少 6 位" prefix-icon="Lock" :show-password="true" :readonly="locked" />
      <FieldSelect field="channel" label="验证方式" :options="channelOptions" :clearable="false" :readonly="locked" />
      <FieldText field="verificationAccount" label="验证账号" :placeholder="mobile ? '管理员手机号' : '管理员邮箱'" prefix-icon="Message" :readonly="locked" />
      <FieldText field="verificationCode" label="验证码" placeholder="验证码" :readonly="locked" />
    </RendererForm>
    <VerificationCodeButton :data-view-key="codeDataViewKey" :disabled="locked" :applicant-short-name="value('domainKey')"
      :request="{channel: value('channel'), account: value('verificationAccount'), scene: 'REGISTER_ENT'}" />
    <p v-if="error || shownRejection" class="registration-drawer__error" role="alert">{{ error || shownRejection }}</p>
    <p v-if="ownUnconfirmed" role="status">租户注册结果尚未确认。请联系平台核对原申请。返回登录不会重新提交，也无法确认原注册。</p>
    <template #footer>
      <RendererButton label="取消" :disabled="busy || ownUnconfirmed" @click="cancel" />
      <RendererButton v-if="ownUnconfirmed" label="返回登录" :disabled="busy" @click="emit('minimize')" />
      <RendererButton v-else label="注册租户" button-type="primary"
        :disabled="busy || foreignRecovery || recoveryEnded" @click="submit" />
    </template>
  </RendererDrawer>
</template>
<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed, ref} from 'vue'
import * as Components from '@spark-appworks/spark-component'
import type {DataViewRecordEditingFinish} from '@spark-appworks/spark-component'
import VerificationCodeButton from './verification-code-button.vue'
const {PAGE_RUNTIME, FieldSelect, FieldText, RendererButton, RendererDrawer, RendererForm, useDataViewRecordEditing, useSparkComponent} = Components

/** dataViewKey/recordId 为注册租户命令行；codeDataViewKey 为发送验证码命令视图；rejection 为上一命令行的明确失败。 */
const props = defineProps<{minimized: boolean; dataViewKey: DataViewKey; recordId: string | number; codeDataViewKey: DataViewKey; rejection?: string}>()
const emit = defineEmits<{minimize: []; finish: [result: DataViewRecordEditingFinish]; rejected: [reason: string]}>()
const channelOptions = [{label: '手机号', value: 'MOBILE'}, {label: '邮箱', value: 'EMAIL'}]
const shownRejection = ref(props.rejection ?? '')
const {sparkConsume} = useSparkComponent({type: 'tenant-registration-drawer'})
const {busy, current, error, locked, ownUnconfirmed, foreignRecovery, recoveryEnded, row, save, cancel} = useDataViewRecordEditing({mode: 'edit', created: () => true,
  editableFields: ['domainKey', 'englishName', 'chineseName', 'chineseShortName', 'administratorAccount', 'administratorPassword', 'channel', 'verificationAccount', 'verificationCode'],
  runtime: () => sparkConsume(PAGE_RUNTIME), dataViewKey: () => props.dataViewKey, recordId: () => props.recordId, onFinish: result => emit('finish', result)})
const mobile = computed(() => value('channel') === 'MOBILE')
function value(field: string): string {
  const raw = row.value?.[field]
  return typeof raw === 'string' ? raw : ''
}
async function submit(): Promise<void> {
  shownRejection.value = ''
  await save()
  if (error.value && !ownUnconfirmed.value && !current.value) emit('rejected', error.value)
}
</script>
<style scoped>
.registration-drawer__error {
  color: var(--el-color-danger);
  font-size: 13px;
}
</style>
