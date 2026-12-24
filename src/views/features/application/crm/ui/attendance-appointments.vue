<!--
@module app:views/features/application/crm/ui/attendance-appointments
职责：按原签到中的可读人员引用查看当前获准任职。
边界：同一人可有多条记录，历史签到姓名仍由原签到提供。
AI用途：沿原签到人员键读取任职，保留多岗结果，不把首行当成签到时的任职。
-->
<template>
  <RendererSection v-if="canRead" title="当前可见任职" :bordered="false" :grid-columns="1"
    :status="loading ? '正在读取任职…' : ''" :error="error">
    <RendererButton v-if="error && !loading" label="重试读取任职" @click="read" />
    <RendererTable v-if="ready" :data-view-key="viewKey" :children="fields" :auto-columns="false" :show-data-view-meta="false" />
  </RendererSection>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {onBeforeUnmount, ref} from 'vue'
import {buildDataViewKey, RequestState, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererSection, RendererTable, useSparkComponent} from '@spark-appworks/spark-component'
import {assertMasterDataRelationPage} from '@/views/features/shared/runtime/master-data-relationship-page'

const props = defineProps<{detailKey: DataViewKey}>()
const {sparkConsume} = useSparkComponent({type: 'crm-attendance-appointments'})
const runtime = sparkConsume(PAGE_RUNTIME), detail = runtime?.resolveView(props.detailKey)
const dataSet = detail?.getDataSet(), record = detail?.currentRow
if (!runtime || !detail || !dataSet || !record) throw Error('缺少本次正式签到详情')
const personId = record['visitor_user_id']
const canRead = typeof personId === 'string' && Boolean(personId.trim())
  && detail.fieldAccess(record, 'visitor_user_id').read === 'visible'
  && detail.fieldAccess(record, 'visitor_user_name').read === 'visible'
const viewKey = buildDataViewKey('Base_User_DJ', 'default', dataSet.scenarioId)
const loading = ref(false), ready = ref(false), error = ref('')
let active = true
let release: (() => void) | undefined
const fields: SparkNode[] = [
  {type: 'r-text', props: {field: 'UserName', label: '任职姓名', readonly: true}},
  {type: 'r-text', props: {field: 'DepName', label: '任职部门', readonly: true}},
  {type: 'r-text', props: {field: 'JobName', label: '岗位', readonly: true}},
]

async function read(): Promise<void> {
  if (!active || loading.value || !canRead || typeof personId !== 'string' || !runtime || !detail || !record) return
  const view = runtime.resolveView(viewKey)
  if (!view || view.getDataSet() !== dataSet || view.primaryKey !== 'rowid') {
    error.value = '缺少本场景的正式任职视图'
    return
  }
  const firstRead = release === undefined
  release?.()
  loading.value = true
  ready.value = false
  error.value = ''
  try {
    const assertOriginal = detail.captureReadRow(record, ['id', 'visitor_user_id', 'visitor_user_name'])
    const assertCurrent = () => {
      if (!active || view.destroyed || runtime.destroyed) throw Error('原签到已失效')
      assertOriginal()
    }
    const previous = view.validateQueryResult, originalContext = view.queryContext
    const validate: NonNullable<DataView['validateQueryResult']> = async result => {
      await previous?.(result)
      assertCurrent()
      assertMasterDataRelationPage({
        view, result, title: '任职', primaryKey: 'rowid', scopeFields: ['UserID'],
        matchesScope: row => row['UserID'] === personId, invalidRowMessage: '任职结果包含无法核对的正式人员引用',
      })
    }
    const onRequestState = (state: RequestState) => {
      if (state !== RequestState.Failed || !active) return
      ready.value = false
      error.value = view.loadingError?.message ?? '任职读取未完成'
    }
    view.validateQueryResult = validate
    if (firstRead) view.page = 1
    view.events.on('requestStateChanged', onRequestState)
    release = () => {
      view.events.off('requestStateChanged', onRequestState)
      if (view.destroyed || view.validateQueryResult !== validate) return
      view.validateQueryResult = previous
      view.resetState()
      view.queryContext = originalContext
    }
    view.queryContext = {visitorId: personId}
    const result = await view.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw view.loadingError ?? Error('任职读取未完成')
    view.captureReadResult()()
    ready.value = true
  } catch (cause) {
    if (active) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {if (active) loading.value = false}
}

onBeforeUnmount(() => {active = false; release?.()})
void read()
</script>
