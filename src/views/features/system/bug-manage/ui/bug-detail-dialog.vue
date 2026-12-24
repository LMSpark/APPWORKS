<!--
@module app:views/features/system/bug-manage/ui/bug-detail-dialog
职责：固定一条BUG记录，编辑简述、系统、反馈类型、处理人、状态、表单路径及详情。
边界：读写与保存使用原DataView及公共记录编辑能力；处理人姓名由所选用户行同步，不另建草稿。
AI用途：追踪缺陷处理人选择、姓名同步与原记录保存。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" title="BUG详情" :width="960" :append-to-body="true" :close-disabled="busy || ownUnconfirmed || reading" @update:model-value="closeDialog">
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="phase" role="status">{{ phase === 'confirmed' ? '保存已确认' : '已核对原提交字段现态，未取得原保存回执' }}{{ reading ? '，正在回读原 BUG' : '' }}</p>
    <p v-else-if="ownUnconfirmed" role="alert">保存结果未知。请核验原保存结果，不要重复提交。核验仅检查原提交字段的现态。</p>
    <p v-else-if="!current" role="status">原BUG记录已变化，请关闭并保留原修改，重开详情后核对。</p>
    <p v-else-if="pending && !ownUnconfirmed" role="status">正在核对本条暂存修改，可重新保存或放弃本条修改。</p>
    <RendererForm v-if="!phase" :data-view-key="dataViewKey" :context-row-id="recordId" :auto-columns="false" :show-data-view-meta="false">
      <FieldText field="Title" label="BUG简述" :readonly="locked" />
      <FieldSelect field="SystemID" label="系统名称" :option-data-view-key="systemKey" :readonly="locked" />
      <FieldRadio field="FkType" label="反馈类型" :option-data-view-key="typeKey" :readonly="locked" />
      <FieldSelect field="CompleteUserID" label="处理人" :option-data-view-key="userKey" :filterable="true" :clearable="true" :readonly="locked" />
      <FieldRadio field="State" label="处理状态" :option-data-view-key="stateKey" :readonly="locked" />
      <FieldText field="FormPath" label="表单路径" :readonly="locked" />
      <FieldHtmlEditor field="Content" label="BUG详情" :readonly="locked" />
    </RendererForm>
    <template #footer>
      <template v-if="phase">
        <RendererButton label="关闭" :disabled="reading" @click="closeDialog" />
        <RendererButton v-if="phase === 'confirmed'" label="重新回读" :disabled="reading" @click="reread" />
      </template>
      <template v-else>
      <RendererButton v-if="pending" label="放弃本条暂存修改" :disabled="busy || !current || ownUnconfirmed || foreignRecovery || recoveryEnded" @click="discard" />
      <RendererButton :label="foreignRecovery || recoveryEnded || hasStaged ? '关闭并保留修改' : '取消'" :disabled="busy || ownUnconfirmed" @click="cancel" />
      <RendererButton :label="ownUnconfirmed ? '核验原保存结果' : '保存'" button-type="primary" :disabled="busy || foreignRecovery || recoveryEnded || !current && !ownUnconfirmed" @click="submit" />
      </template>
    </template>
  </RendererDialog>
</template>
<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed,ref,onBeforeUnmount} from 'vue'
import type {BugReadback} from '../model/bug-save-readback'
import {saveBugAssignment} from '../model/bug-handler-assignment'
import * as Components from '@spark-appworks/spark-component'
import type {DataViewRecordEditingFinish} from '@spark-appworks/spark-component'
const {PAGE_RUNTIME,RendererDialog,RendererForm,RendererButton,FieldText,FieldSelect,FieldRadio,FieldHtmlEditor,useSparkComponent,useDataViewRecordEditing}=Components
const props=defineProps<{dataViewKey:DataViewKey;recordId:string|number;systemKey:DataViewKey;typeKey:DataViewKey;stateKey:DataViewKey;userKey:DataViewKey}>()
const emit=defineEmits<{close:[result:DataViewRecordEditingFinish | 'recovered']; deferRead:[task:BugReadback]}>()
const {sparkConsume}=useSparkComponent({type:'bug-detail-dialog'})
const runtime=()=>sparkConsume(PAGE_RUNTIME)
const phase = ref<'confirmed' | 'recovered'>()
const reading = ref(false)
let verifying = false
let readback: BugReadback | undefined
let ownerCurrent: (() => boolean) | undefined
function finish(result: DataViewRecordEditingFinish): void {
  if (result === 'saved') phase.value = verifying ? 'recovered' : 'confirmed'
  else emit('close', result)
}
const base = {runtime, dataViewKey: () => props.dataViewKey, recordId: () => props.recordId,
  onFinish: finish}
const pending = runtime()?.resolveView(props.dataViewKey)?.dirtyTracking.isDirty(props.recordId) === true
const {view,row,busy,current,locked,error:recordError,ownUnconfirmed,foreignRecovery,recoveryEnded,hasStaged,save,cancel,discard} =
  useDataViewRecordEditing(pending ? {...base, mode: 'pending'} : {...base, mode: 'edit',
    editableFields: ['Title','SystemID','FkType','CompleteUserID','CompleteUserName','State','FormPath','Content']})
const submitError=ref('')
const error=computed(()=>submitError.value||recordError.value)

let active = true
onBeforeUnmount(() => { active = false })

function closeDialog(): void {
  if (!active || reading.value || busy.value || ownUnconfirmed.value) return
  if (phase.value === 'confirmed' && readback && ownerCurrent?.()) emit('deferRead', readback)
  if (phase.value) emit('close', phase.value === 'recovered' && ownerCurrent?.() ? 'recovered' : 'preserved')
  else cancel()
}

async function reread(): Promise<void> {
  if (!active || reading.value || phase.value !== 'confirmed') return
  reading.value = true
  submitError.value = ''
  try {
    if (!readback) throw Error('缺少原 BUG 回读依据')
    await readback.read(() => {
      if (!ownerCurrent?.()) throw Error('原 BUG 执行域已变化')
    })
    if (active) emit('close', 'saved')
  } catch (cause) {
    if (active) submitError.value = cause instanceof Error ? cause.message : String(cause)
  } finally { reading.value = false }
}

async function submit(): Promise<void> {
  if (!active || phase.value || busy.value) return
  submitError.value = ''
  try {
    if (ownUnconfirmed.value) {
      verifying = true
      try { await save() } finally { verifying = false }
      return
    }
    if (!current.value || !row.value) throw Error('原 BUG 已失效')
    const source = runtime()
    const key = props.dataViewKey
    const id = props.recordId
    const userKey = props.userKey
    const isCurrent = () => active && runtime() === source && props.userKey === userKey
      && props.dataViewKey === key && props.recordId === id && source?.resolveView(key) === view
    ownerCurrent = isCurrent
    await saveBugAssignment({
      view, id, row: row.value, save,
      onCapture: read => { readback = read },
      readUsers: () => source?.resolveView(userKey) ?? undefined,
      isCurrent,
    })
    await reread()
  } catch (cause) {
    submitError.value = cause instanceof Error ? cause.message : String(cause)
  }
}
</script>
