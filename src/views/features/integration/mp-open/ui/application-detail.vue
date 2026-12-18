<!--
@module app:views/features/integration/mp-open/ui/application-detail
职责：按申请键读取小程序申请详情，核对目录传入的原字段。
边界：使用详情自身的授权视图，核对失败时保留错误和重试入口。
AI用途：从原申请行取得目标与预期字段，核对后再显示详情。
-->
<template>
  <p v-if="loading" role="status">正在读取申请详情…</p>
  <p v-if="error || proofError" role="alert">{{ error || proofError }}</p>
  <RendererButton v-if="(error || proofError) && !loading" label="重试" @click="loadCurrentRoute" />
  <RendererForm v-if="ready && !proofError" :data-view-key="viewKey" :children="fields" :auto-columns="false"
    :show-data-view-meta="false" />
</template>

<script setup lang="ts">
import {ref, watch} from 'vue'
import {DataViewFilter, type DataView} from '@spark-appworks/spark-data'
import {RendererButton, RendererForm} from '@spark-appworks/spark-component'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {applicationPageScope, detailFields} from './application-fields'
import {readonlyTextFields} from '@/views/features/shared/record/readonly-text-fields'

const props = defineProps<{applicationKey: number; expected: Readonly<Record<string,unknown>>}>()
const fields = readonlyTextFields(detailFields)
const proofError = ref('')
const {viewKey, session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  ...applicationPageScope,
  componentType: 'mp-template-application-detail',
  title: '申请详情',
  prepareView(view: DataView) {
    view.queryConfig = {fields: Object.keys(detailFields), pagination: 'paged', allPages: false, autoQuery: false}
    view.page = 1
    view.pageSize = 2
    view.filterExpression = DataViewFilter.condition({field: 'id', operator: 'eq', value: props.applicationKey}).toJSON()
  },
})
watch(ready, (value, _, onCleanup) => {
  proofError.value = ''
  if (!value) return
  const source = session.runtime?.resolveView(viewKey.value)
  if (!source) {proofError.value='缺少本次申请详情视图';return}
  const verify=()=>verifyDetail(source)
  const events=['requestStateChanged','rowsChanged','cleared','configChanged'] as const
  for(const event of events)source.events.on(event,verify)
  onCleanup(()=>{for(const event of events)source.events.off(event,verify)})
  verify()
}, {flush: 'sync'})

function verifyDetail(source: DataView): void {
  const row = source.rows[0]
  try {
    if (!row || source.primaryKey !== 'id' || !source.isCompleteResult(1) ||
      row['id'] !== props.applicationKey) {
      throw new Error('无法按原申请键确认唯一详情')
    }
    const fields=Object.keys(props.expected).filter(field=>source.fieldAccess(row,field).read==='visible')
    source.captureReadRow(row, ['id',...fields])()
    if(fields.some(field=>row[field]!==props.expected[field]))throw Error('无法按原申请键确认唯一详情，账号或版本已变化')
    if(source.currentRow!==row)source.setCurrentRow(row)
    proofError.value=''
  } catch (cause) {
    proofError.value = cause instanceof Error ? cause.message : '无法读取当前申请详情'
  }
}
</script>
