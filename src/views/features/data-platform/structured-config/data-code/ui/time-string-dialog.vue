<!--
@module app:views/features/data-platform/structured-config/data-code/ui/time-string-dialog
职责：用 JSON 字段编辑日期编码段的规则。
边界：日期配置写回原段编辑状态，取消恢复原字段。
AI用途：将日期规则绑定到当前编码段，通过共用命令核对目标。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" title="日期" :width="560" :close-disabled="state.closing.value"
    @update:model-value="state.cancel">
    <p v-if="state.loading.value" role="status">正在读取业务表字段…</p>
    <p v-if="state.error.value" role="alert">{{ state.error.value }}</p>
    <RendererForm v-if="state.ready.value" :data-view-key="dataViewKey" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
      <FieldJson field="CodeNodeDesignJson" label="日期规则" mode="form" :schema="schema" :on-change="state.guardWrite"
        :on-editing-change="value => state.pendingInput.value = value" />
    </RendererForm>
    <template #footer>
      <RendererButton label="取消" :disabled="state.closing.value" @click="state.cancel" />
      <RendererButton label="保存" :disabled="state.confirmDisabled.value" @click="state.confirm" />
    </template>
  </RendererDialog>
</template>
<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {FieldJson, RendererDialog, RendererForm, RendererButton} from '@spark-appworks/spark-component'
import type {JsonSchemaObject} from '@spark-appworks/spark-json-document'
import {useCodeNodeRuleDialog} from './dialogs/use-code-node-rule-dialog'
const props = defineProps<{dataViewKey: DataViewKey; nodeId: string | number; busTableRowid: string}>()
const emit = defineEmits<{close: []}>()
const state = useCodeNodeRuleDialog(props, 'time', () => emit('close'))
const schema: JsonSchemaObject = {type: 'object', required: ['DateFormat'], properties: {
  DateFormat: {type: 'string', title: '日期格式'},
  RefBusTableField: {type: 'string', title: '业务表字段', 'x-optionDataViewKey': state.fieldOptionsKey},
}}
</script>
