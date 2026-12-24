<!--
@module app:views/features/data-platform/database-management/table-and-view/ui/register-database-dialog
职责：登记物理库对话框（_base_dbInfo 模型保存）；未登记库名经只读命令视图提示。
边界：绑定当前服务器的数据库登记行，候选库名不代表登记结果。
AI用途：核对当前服务器、物理库候选和本次登记字段。
-->
<template>
  <RendererDialog :model-value="true" :title="editing.mode === 'add' ? '新增数据库' : '编辑数据库'" :width="560" :close-disabled="busy" @update:model-value="emit('cancel')">
    <p v-if="serverLabel">服务器：{{ serverLabel }}</p>
    <p v-if="actionError" role="alert">{{ actionError }}</p>
    <p v-if="unregisteredHint" role="status">{{ unregisteredHint }}</p>
    <p v-if="editing.unconfirmed" role="status">保存结果尚未确认。核验只确认原提交结果，不会再次写入。</p>
    <p v-else-if="editing.readbackFailed" role="status">已保存，但目录尚未重新读取成功，请重新读取。</p>
    <RendererForm :data-view-key="catalogKey" :children="editing.mode === 'add' ? DATABASE_DIRECTORY_FORM_FIELDS : DATABASE_DIRECTORY_EDIT_FORM_FIELDS" :auto-columns="false" context-data-member="currentRow"
      :show-data-view-meta="false" :grid-columns="1"
      :form-props="{disabled: busy || editing.unconfirmed || editing.readbackFailed}" />
    <template #footer>
      <RendererButton v-if="editing.mode === 'add' && !editing.unconfirmed" label="刷新未登记库名" :disabled="busy || !canLoadUnregistered" @click="emit('load-unregistered')" />
      <RendererButton v-if="!editing.unconfirmed" label="取消" :disabled="busy" @click="emit('cancel')" />
      <RendererButton v-if="!editing.unconfirmed && !editing.readbackFailed" :label="editing.mode === 'add' ? '新增' : '保存'" :disabled="busy" @click="emit('save')" />
      <RendererButton v-if="editing.unconfirmed" label="核验保存结果" :disabled="busy" @click="emit('save')" />
      <RendererButton v-if="editing.readbackFailed" label="重新读取" :disabled="busy" @click="emit('save')" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {RendererButton, RendererDialog, RendererForm} from '@spark-appworks/spark-component'
import type {DatabaseCatalogDbEditingUi} from '@/platform-adapters/resources/database/catalog/db-view-ops'
import {DATABASE_DIRECTORY_EDIT_FORM_FIELDS, DATABASE_DIRECTORY_FORM_FIELDS} from '@/platform-adapters/resources/database/directory'

defineProps<{
  catalogKey: DataViewKey
  serverLabel: string
  editing: DatabaseCatalogDbEditingUi
  busy: boolean
  actionError: string
  unregisteredHint: string
  canLoadUnregistered: boolean
}>()

const emit = defineEmits<{
  cancel: []
  save: []
  'load-unregistered': []
}>()
</script>
