<!--
@module app:views/features/organization/master-directory/ui/department-parent-check
职责：用本次机构详情的登记编号查询同一场景中可见的机构。
边界：Prowid 引用 DepID。结果仅描述本次查询的可见范围，不能认定企业唯一父边。
AI用途：用上级编号查可见父机构，缺失或重号时保留未确认状态。
-->
<template>
  <RendererSection title="上级编号查询" :bordered="false" :grid-columns="1"
    :status="loading ? '正在核对上级编号…' : status" :error="error">
    <RendererButton v-if="canCheck" label="核对上级编号" :disabled="loading" @click="read" />
    <RendererDetail v-if="ready" :data-view-key="parentKey" context-data-member="currentRow"
      :children="fields" :auto-columns="false" :show-data-view-meta="false" />
  </RendererSection>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {onBeforeUnmount, ref} from 'vue'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererDetail, RendererSection, useSparkComponent} from '@spark-appworks/spark-component'

const props = defineProps<{detailKey: DataViewKey}>()
const {sparkConsume} = useSparkComponent({type: 'department-parent-check'})
const runtime = sparkConsume(PAGE_RUNTIME)
const detail = runtime?.resolveView(props.detailKey), dataSet = detail?.getDataSet()
const parentKey = dataSet ? buildDataViewKey('Base_DepartInfo', 'byParentCode', dataSet.scenarioId) : undefined
const parent = parentKey ? runtime?.resolveView(parentKey) : undefined
const record = detail?.currentRow
const status = ref(''), error = ref(''), loading = ref(false), ready = ref(false)
const fields: SparkNode[] = [
  {type: 'r-text', props: {field: 'DepName', label: '匹配机构名称', readonly: true}},
  {type: 'r-text', props: {field: 'DepID', label: '匹配机构编号', readonly: true}},
]
let active = true

function captureReference(): {rowId: string; code: string; assertOriginal: () => void} | undefined {
  if (!detail || !record || detail.primaryKey !== 'rowid') {
    error.value = '缺少本次机构原档案'
    return
  }
  if (detail.fieldAccess(record, 'Prowid').read !== 'visible') {
    status.value = '上级机构编号不可读取'
    return
  }
  try {
    const assertRow = detail.captureReadRow(record, ['rowid', 'Prowid'])
    const rowId = record['rowid'], code = record['Prowid']
    if (typeof rowId !== 'string' || !rowId.trim() || detail.getPkKey(record) !== rowId) {
      throw Error('无法确认原机构档案键')
    }
    if (code === '000000') {status.value = '本档案登记为顶级机构'; return}
    if (code === undefined) {status.value = '本次查询未返回上级机构编号'; return}
    if (code === null || typeof code === 'string' && !code.trim()) {status.value = '本档案没有登记上级编号'; return}
    if (typeof code !== 'string') throw Error('登记的上级编号格式不符')
    if (detail.fieldAccess(record, 'DepID').read !== 'visible') throw Error('本机构编号不可读取，无法核对上级编号')
    const assertNumber = detail.captureReadRow(record, ['DepID'])
    if (record['DepID'] === code) {status.value = '登记的上级编号与本机构编号相同'; return}
    if (!parent || !detail.dataTable || parent.dataTable !== detail.dataTable || parent.primaryKey !== 'rowid') {
      throw Error('缺少本场景的正式上级编号视图')
    }
    return {rowId, code, assertOriginal() {
      if (detail.currentRow !== record) throw Error('原机构档案已变化，请重新打开详情')
      assertRow()
      assertNumber()
    }}
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
    return undefined
  }
}

const reference = captureReference(), canCheck = ref(reference !== undefined)

function invalidateOriginal(): void {
  if (!reference || !canCheck.value) return
  try {reference.assertOriginal()} catch {
    canCheck.value = false
    loading.value = false
    ready.value = false
    status.value = ''
    error.value = '原机构档案已变化，请重新打开详情'
    if (parent && !parent.destroyed) parent.resetState()
  }
}

async function read(): Promise<void> {
  if (!active || !canCheck.value || loading.value || !runtime || !parent || !reference) return
  invalidateOriginal()
  if (!canCheck.value) return
  ready.value = false; status.value = ''; error.value = ''; loading.value = true
  try {
    parent.queryContext = {...parent.queryContext, parentCode: reference.code}
    const result = await parent.requestRefresh({defer: false})
    if (!active || !canCheck.value || runtime.destroyed) return
    reference.assertOriginal()
    if (!result.success || result.refreshStatus !== 'read') throw parent.loadingError ?? Error('上级编号查询未完成')
    const assertResult = parent.captureReadResult()
    if (parent.countReported === true && parent.total > 1 && parent.total >= parent.rows.length) {
      status.value = '当前可见范围内存在同编号机构，无法区分'
      return
    }
    if (!parent.isCompleteResult()) throw Error('无法确认上级编号查询的完整结果')
    const match = parent.rows[0]
    if (!match) {status.value = '当前查询未返回可见的同编号机构'; return}
    const assertMatch = parent.captureReadRow(match, ['rowid', 'DepID'])
    const pk = match['rowid']
    if (typeof pk !== 'string' || !pk.trim() || parent.getPkKey(match) !== pk || pk === reference.rowId || match['DepID'] !== reference.code) {
      throw Error('返回的同编号机构无法按原行键确认')
    }
    if (parent.fieldAccess(match, 'DepName').read !== 'visible') {status.value = '同编号机构的名称不可读取'; return}
    parent.setCurrentRow(match)
    reference.assertOriginal(); assertResult(); assertMatch()
    status.value = '按登记编号找到 1 条可见机构'
    ready.value = true
  } catch (cause) {
    if (active && canCheck.value) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {if (active) loading.value = false}
}

detail?.events.on('currentRowChanged', invalidateOriginal)
detail?.events.on('requestStateChanged', invalidateOriginal)
detail?.events.on('configChanged', invalidateOriginal)
onBeforeUnmount(() => {
  active = false
  detail?.events.off('currentRowChanged', invalidateOriginal)
  detail?.events.off('requestStateChanged', invalidateOriginal)
  detail?.events.off('configChanged', invalidateOriginal)
  if (parent && !parent.destroyed) parent.resetState()
})
</script>
