<!--
@module app:views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog
职责：在当前蓝图工作区使用已绑定的策划附件并审批节点差异。
边界：上传与绑定服务未就绪，不提供新附件写入。
AI用途：排查需求文档到 projectPlanning 的导入链路时，用本模块定位前端交互入口。
-->
<template>
  <RendererDialog
    v-if="bindingKey"
    :data-view-key="bindingKey"
    :model-value="modelValue"
    title="AI 项目策划"
    width="640px"
    :close-on-click-modal="false"
    @close="dialogActions.close"
  >
    <div class="project-planning-import">
      <DisplayAlert v-if="state.planningFeedback.value" :alert-type="state.planningFeedback.value.type"
        :description="state.planningFeedback.value.text" />
      <p v-if="state.planningFeedback.value?.requiresReopen && !pendingWrite">本次确认已失效。请关闭窗口，核对当前需求与蓝图后重新打开。</p>
      <DisplayAlert v-if="pendingWrite" alert-type="warning" description="请关闭策划窗口，在工作台核验原提交后再开始策划。" />
      <section v-if="state.planningRequirement.value">
        <h3>项目需求</h3>
        <pre class="project-planning-import__changes">{{ state.planningRequirement.value }}</pre>
      </section>
      <DisplayAlert v-if="!state.projectPlanningAttachmentRef.value && !state.planningRequirement.value.trim()" alert-type="warning"
        title="未绑定策划附件，且项目需求为空。请先维护项目需求，暂不能上传新附件。" />
      <div v-if="state.projectPlanningAttachmentRef.value" class="project-planning-import__ref">
        <span class="project-planning-import__ref-label">策划附件</span>
        <code>{{ state.projectPlanningAttachmentRef.value }}</code>
      </div>

      <section v-if="state.aiToolApprovalPending.value.length">
        <h3>策划审批</h3>
        <p>工具执行和蓝图保存分别审批。允许保存将提交下方列出的全部节点变更。</p>
        <pre v-for="item in reviews" :key="item.id" class="project-planning-import__changes">{{ item.argsPreview }}</pre>
        <AiToolApprovalPanel :pending="state.aiToolApprovalPending.value"
          @allow="state.approveAiTool" @reject="state.rejectAiTool" @abort="state.abortAiTool" />
      </section>

      <div v-if="state.projectPlanningAiRunning.value && state.projectPlanningAiTimeline.value.length > 0" class="project-planning-import__timeline">
        <div class="project-planning-import__timeline-header">
          <span>AI 进度</span>
          <DisplayTag :content="String(state.projectPlanningAiTimeline.value.length)" tag-type="info" size="small" />
        </div>
        <div
          v-for="event in state.projectPlanningAiTimeline.value"
          :key="event.sequence"
          class="project-planning-import__timeline-row"
        >
          <DisplayTag :content="event.type" size="small" effect="plain" />
          <span class="project-planning-import__timeline-text">{{ event.payloadPreview }}</span>
        </div>
      </div>
    </div>

    <template #footer>
      <RendererButton v-bind="bindingProps" label="取消" @click="dialogActions.close" />
      <RendererButton
        v-bind="bindingProps"
        :label="state.projectPlanningAiRunning.value ? 'AI 正在策划...' : '开始项目策划'"
        button-type="primary"
        :loading="state.projectPlanningAiRunning.value"
        :disabled="state.planningFeedback.value?.requiresReopen || pendingWrite || state.allSaving.value || state.blueprintSaving.value || state.pageIoBusy.value || (!state.projectPlanningAttachmentRef.value && !state.planningRequirement.value.trim()) || state.projectPlanningDocumentUploading.value"
        @click="dialogActions.runImport"
      />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import {AiToolApprovalPanel,DisplayAlert,DisplayTag,RendererButton,RendererDialog} from '@spark-appworks/spark-component'
import { BLUEPRINT_REVIEW } from '../blueprint-state/dev-state-ai-tool-display'
import type { DevState } from '../blueprint-state/useDevState'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { PageRuntime } from '@spark-appworks/spark-project-model'

const props = defineProps<{
  state: DevState
  modelValue: boolean
  dataViewKey: string
}>()

const pendingWrite = computed(() => {
  if (!props.modelValue) return false
  void props.state.externalDataViewRevision.value
  return props.state.hasUnconfirmedBlueprintWrite()
})

const reviews = computed(() => props.state.aiToolApprovalPending.value.filter(item => item.toolName === BLUEPRINT_REVIEW))

type ImportContext=Readonly<{owner:BlueprintWorkspaceDataView;runtime:PageRuntime;projectId:string;nodeId:string;dataViewKey:string}>
const currentContext=computed<ImportContext|undefined>(()=>{
  const owner=props.state.blueprintWorkspaceDataView.value,runtime=props.state.blueprintPageRuntime.value
  const nodeId=props.state.selectedNode.value?.nodeId??''
  if(!owner||!runtime?.isLoaded||runtime.destroyed||owner.projectId!==props.state.projectId
    ||typeof owner.dataSet.scenarioId!=='string'||runtime.getDataSet(owner.dataSet.scenarioId)!==owner.dataSet)return undefined
  const key=owner.standardComponentBinding.dataViewKey
  if(!key||key!==props.dataViewKey||runtime.resolveView(key)!==owner.view)return undefined
  return {owner,runtime,projectId:props.state.projectId,nodeId,dataViewKey:key}
})
type ImportDialogSession=Readonly<{context:ImportContext}>
const dialogSession=shallowRef<ImportDialogSession>()
function isCurrentDialogSession(captured:ImportDialogSession|undefined):captured is ImportDialogSession{
  const current=currentContext.value,context=captured?.context
  return !!captured&&dialogSession.value===captured&&!!current&&!!context
    &&context.owner===current.owner&&context.runtime===current.runtime&&context.projectId===current.projectId
    &&context.nodeId===current.nodeId&&context.dataViewKey===current.dataViewKey
}
const bindingKey=computed(()=>{
  const session=dialogSession.value
  return isCurrentDialogSession(session)?session.context.dataViewKey:''
})
const bindingProps=computed(()=>bindingKey.value?{dataViewKey:bindingKey.value}:{})
watch([() => props.modelValue,currentContext],([isVisible,current])=>{
  if(!isVisible){dialogSession.value=undefined;return}
  if(!dialogSession.value&&current){dialogSession.value={context:current};return}
  const captured=dialogSession.value?.context
  if(captured&&(!current||captured.owner!==current.owner||captured.runtime!==current.runtime
    ||captured.projectId!==current.projectId||captured.nodeId!==current.nodeId||captured.dataViewKey!==current.dataViewKey)){
    dialogSession.value=undefined
    props.state.closeProjectPlanningDocumentImportDialog()
  }
},{immediate:true,flush:'sync'})

function handleClose(captured:ImportDialogSession|undefined): void {
  if(!isCurrentDialogSession(captured))return
  dialogSession.value=undefined
  props.state.closeProjectPlanningDocumentImportDialog()
}

function runImport(captured:ImportDialogSession|undefined):void{
  if(!isCurrentDialogSession(captured)){props.state.addStatus('项目或节点 DataView 已切换，不能开始项目策划','warning');return}
  void props.state.runProjectPlanningDocumentImportAi()
}
const dialogActions=computed(()=>{
  const captured=dialogSession.value
  return {
    close:()=>handleClose(captured),
    runImport:()=>runImport(captured),
  }
})
</script>

<style scoped>
.project-planning-import {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.project-planning-import__changes {
  max-height: 35vh;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.project-planning-import__ref {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 13px;
}

.project-planning-import__timeline-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-planning-import__ref-label {
  color: var(--el-text-color-secondary);
}

.project-planning-import__ref code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-color-primary);
}

.project-planning-import__timeline {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.project-planning-import__timeline-header,
.project-planning-import__timeline-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.project-planning-import__timeline-header {
  justify-content: space-between;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-regular);
}

.project-planning-import__timeline-row {
  min-height: 28px;
  padding: 6px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  font-size: 12px;
}
</style>
