<!--
@module app:views/features/data-platform/structured-config/workflow-definition/ui/workflow-run-dialog
职责：分页选择当前定义下本人可见的执行，按实例键核节点结果。
边界：只读实例和步骤，不以最新一行定位某次触发，不触发重跑。
AI用途：由运行人员主动选择待核实例，失败时刷新原列表。
-->
<template>
  <DataViewEntityPickerDialog v-if="viewKey" title="运行记录" :data-view-key="viewKey"
    :fields="fields" :filter-fields="filters" :required-fields="workflowRunFields" :is-target-current="isCurrent"
    :pending="pending" :issue="issue" show-refresh choose-label="查看步骤" @close="emit('close')" @choose="inspect" />
  <RendererDialog v-else title="运行记录" :model-value="true" @update:model-value="emit('close')">
    <RendererSection :bordered="false" :status="issue ? '' : '正在读取运行记录…'" :error="issue" />
  </RendererDialog>
</template>
<script setup lang="ts">
import {onBeforeUnmount,onMounted,ref} from 'vue'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {buildDataViewKey,type DataViewKey,type DataRow,type SparkNode} from '@spark-appworks/spark-data'
import {DataViewEntityPickerDialog,PAGE_RUNTIME,RendererDialog,RendererSection,useSparkComponent,type DataViewEntityPickerProof} from '@spark-appworks/spark-component'
import {workflowRunFields,type captureWorkflowInstanceQuery} from '@/platform-adapters/resources/structured-config/workflow-definition/instance'

const props = defineProps<{source:ReturnType<typeof captureWorkflowInstanceQuery>}>()
const emit = defineEmits<{close:[]; result:[text:string]}>()
const {sparkProvide,sparkRemove} = useSparkComponent({type:'workflow-run-dialog'})
const session = new NativePageRuntimeSession({
  provide:runtime=>sparkProvide(PAGE_RUNTIME,runtime),remove:()=>sparkRemove(PAGE_RUNTIME),
})
const fields: SparkNode[] = [
  {type:'r-text',props:{field:'rowid',label:'实例 ID',readonly:true,minWidth:250}},
  {type:'r-text',props:{field:'status',label:'执行状态',readonly:true,minWidth:140}},
]
const filters: SparkNode[] = [
  {type:'r-text',props:{field:'rowid',label:'实例 ID',filterTrim:true}},
  {type:'r-text',props:{field:'status',label:'执行状态',filterTrim:true,placeholder:'READY / RUNNING / SUCCESS / FAILED'}},
]
const viewKey = ref<DataViewKey>(), issue = ref(''), pending = ref(false)
const source = props.source
let active = true

function isCurrent() {
  if (!active || source !== props.source || !session.runtime || session.runtime.destroyed) return false
  try {source.assertCurrent();return true} catch {return false}
}

onMounted(async()=>{
  try {
    const id = source.scenarioId
    const page = session.acquire({pageId:'workflow-run-dialog',scenarioIds:[id],loadScenario:source.load})
    await page.load()
    if (!isCurrent()) throw Error('原定义已变化')
    const model = page.getDataSet(id)?.getView('original')?.dataTable?.modelBinding?.modelName
    if (!model) throw Error('未取得运行记录的正式模型')
    viewKey.value = buildDataViewKey(model,'default',id)
  } catch (error) {
    if (active) issue.value = error instanceof Error ? error.message : '读取运行记录失败'
  }
})

async function inspect(row: DataRow, proof: DataViewEntityPickerProof) {
  if (pending.value || !isCurrent()) return
  pending.value = true
  issue.value = ''
  try {
    proof.assertCurrent()
    const result = await source.inspect(row,()=>proof.verify())
    proof.assertCurrent()
    if (isCurrent()) emit('result',result.summary)
  } catch (error) {
    if (active) issue.value = '步骤核对失败。' + (error instanceof Error ? error.message : String(error))
  } finally {
    if (active) pending.value = false
  }
}
onBeforeUnmount(()=>{active=false;session.dispose()})
</script>
