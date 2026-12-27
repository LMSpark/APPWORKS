<!--
@module app:views/features/data-platform/semi-structured/excel-import/ui/excel-import-history-dialog
职责：独立装配应用内的 Excel 导入批次，按原选择复核可见分表记录。
边界：不继承配置目录的选择或编辑态，只有日志原键和状态二次核对一致才交付。
AI用途：运行人员从正式日志查原批，不能以同名文件或最新一次替代。
-->
<template>
  <DataViewEntityPickerDialog v-if="viewKey" title="Excel 导入批次" :data-view-key="viewKey"
    :fields="fields" :filter-fields="filters" :required-fields="importLogFields" :is-target-current="isCurrent"
    :pending="pending" :issue="issue" show-refresh choose-label="核对批次" @close="emit('close')" @choose="inspect" />
  <RendererDialog v-else title="Excel 导入批次" :model-value="true" @update:model-value="emit('close')">
    <RendererSection :bordered="false" :status="issue ? '' : '正在装配导入记录…'" :error="issue" />
  </RendererDialog>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {onBeforeUnmount,onMounted,ref} from 'vue'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {buildDataViewKey,type DataRow,type SparkNode} from '@spark-appworks/spark-data'
import {DataViewEntityPickerDialog,PAGE_RUNTIME,RendererDialog,RendererSection,useSparkComponent,type DataViewEntityPickerProof} from '@spark-appworks/spark-component'
import type {ExcelImportOrigin} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/import-target'
import {captureExcelImportHistory,importLogFields} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger'

const props = defineProps<{scenarioId:string;business?:ExcelImportOrigin|undefined}>()
const emit = defineEmits<{close:[]; result:[text:string]}>()
const {sparkProvide,sparkRemove} = useSparkComponent({type:'excel-import-history-dialog'})
const session = new NativePageRuntimeSession({
  provide:runtime=>sparkProvide(PAGE_RUNTIME,runtime),remove:()=>sparkRemove(PAGE_RUNTIME),
})
const fields: SparkNode[] = [
  {type:'r-text',props:{field:'batch_id',label:'批次 ID',readonly:true,minWidth:260}},
  {type:'r-text',props:{field:'uploadFileName',label:'原文件名',readonly:true,minWidth:220}},
  {type:'r-text',props:{field:'import_status',label:'日志状态',readonly:true,width:130}},
]
const filters: SparkNode[] = [
  {type:'r-text',props:{field:'batch_id',label:'批次 ID',filterTrim:true}},
  {type:'r-text',props:{field:'uploadFileName',label:'原文件名',filterTrim:true}},
]
const viewKey = ref<DataViewKey | undefined>(), issue = ref(''), pending = ref(false)
let active = true
let history: ReturnType<typeof captureExcelImportHistory> | undefined

function isCurrent() {
  if (!active || !history || !session.runtime || session.runtime.destroyed) return false
  try {history.assertCurrent();return true} catch {return false}
}

onMounted(async()=>{
  try {
    const id = props.scenarioId, business = props.business
    const source = captureExcelImportHistory(id,()=>{
      if (!active || id !== props.scenarioId || props.business !== business) throw Error('原导入目录已失效')
    },business)
    history = source
    const page = session.acquire({pageId:'excel-import-history-dialog',scenarioIds:[id],loadScenario:source.load})
    await page.load()
    source.assertCurrent()
    const model = page.getDataSet(id)?.getView('original')?.dataTable?.modelBinding?.modelName
    if (!model) throw Error('未读到导入批次的正式模型')
    viewKey.value = buildDataViewKey(model,'default',id)
  } catch (error) {
    if (active) issue.value = error instanceof Error ? error.message : '读取导入批次失败'
  }
})

async function inspect(file: DataRow, proof: DataViewEntityPickerProof) {
  if (!active || !history || pending.value) return
  pending.value = true
  issue.value = ''
  try {
    const summary = await history.inspect(file,proof.assertCurrent)
    history.assertCurrent()
    await proof.verify()
    history.assertCurrent()
    emit('result',summary.text + (summary.visibility === 'not-visible' ? '。明细可见性待核' : '。已核分表 ' + summary.details.length + ' 项')
      + (summary.target?`。已按主键核对 ${summary.target.model} / ${summary.target.key}，分表 ${summary.target.detailKey}`:'')
      + '。逐行结果未知，未授权重放。')
  } catch (error) {
    if (active) issue.value = '批次核对失败。' + (error instanceof Error ? error.message : String(error))
  } finally {
    if (active) pending.value = false
  }
}

onBeforeUnmount(()=>{active=false;session.dispose()})
</script>
