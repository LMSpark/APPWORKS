<!--
@module app:views/features/organization/master-directory/ui/appointment-record-detail
职责：任职详情的等待、错误及正式记录维护界面。原范围由机构、人员或岗位入口绑定。
边界：任职关系与修改资格取原入口和正式详情视图。
AI用途：按原人员、机构和岗位核对任职后再维护字段。
-->
<template>
  <template v-if="details.opening.value">
    <OrganizationRecordEditor v-if="details.detailReady.value" :spec="spec"
      :data-view-key="dataViewKey" :record-id="details.opening.value.id"
      :assert-entry="details.opening.value.assertCurrent" @finish="details.closeDetail(false)" />
    <RendererDialog v-else :model-value="true" title="任职详情" :append-to-body="true"
      @update:model-value="details.closeDetail">
      <p v-if="details.detailLoading.value" role="status">正在读取任职详情…</p>
      <p v-else-if="details.detailError.value" role="alert">{{ details.detailError.value }}</p>
      <template #footer><RendererButton label="关闭" @click="details.closeDetail(false)" /></template>
    </RendererDialog>
  </template>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {RendererButton, RendererDialog} from '@spark-appworks/spark-component'
import type {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'
import {appointmentRecordEditor} from './hr-record-maintenance'
import OrganizationRecordEditor from './organization-record-editor.vue'

const props = defineProps<{details: ReturnType<typeof useScopedRecordDetail>; dataViewKey: DataViewKey; viewId: string}>()
const spec = appointmentRecordEditor(props.viewId)
</script>
