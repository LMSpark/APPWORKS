<!--
@module app:views/features/governance/desensitization-rule/ui/desensitization-rule-delete
职责：将当前脱敏规则的删除与回执核验交给标准记录编辑能力。
边界：操作限定在原视图和记录键，其他批次的待核状态阻止提交。
AI用途：依据原记录的恢复动作区分首次删除和仅核验原回执。
-->
<template>
  <slot />
</template>
<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {PAGE_RUNTIME, useSparkComponent, useDataViewRecordEditing} from '@spark-appworks/spark-component'
const props = defineProps<{dataViewKey: DataViewKey; recordId: string | number}>()
const emit = defineEmits<{close: []}>()
const {sparkConsume} = useSparkComponent({type: 'desensitization-rule-delete'})
const {busy, error, ownUnconfirmed, foreignRecovery, recoveryEnded, recoverableAction, save, close, verifyOriginalReceipt} =
  useDataViewRecordEditing({mode: 'delete', runtime: () => sparkConsume(PAGE_RUNTIME), dataViewKey: () => props.dataViewKey,
    recordId: () => props.recordId, onFinish: () => emit('close')})
async function submit(): Promise<void> {
  if (recoverableAction.value === 'verify-original-receipt') await verifyOriginalReceipt()
  else await save()
}
const state = () => ({recordId: props.recordId, busy: busy.value, error: error.value, ownUnconfirmed: ownUnconfirmed.value,
  verify: recoverableAction.value === 'verify-original-receipt', submitDisabled: busy.value || foreignRecovery.value || recoveryEnded.value})
defineExpose({state, close, submit})
</script>
