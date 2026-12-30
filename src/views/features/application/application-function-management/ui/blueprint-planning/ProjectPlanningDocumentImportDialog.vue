<!--
@module app:views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog
职责：在当前蓝图工作区使用已绑定的策划附件并审批节点差异。
边界：个人资料登记与项目绑定分开，模型只使用正式项目输入。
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
      <DisplayAlert v-if="pendingWrite" alert-type="warning"
        :description="dialogActions.verify ? '请核验原批节点，勿重复提交。本次只查原命令。' : '请关闭策划窗口，在工作台核验原提交后再开始策划。'" />
      <RendererButton v-if="dialogActions.verify" v-bind="bindingProps" label="只核原批节点"
        :disabled="state.allSaving.value || state.blueprintSaving.value || state.pageIoBusy.value || state.projectPlanningAiRunning.value || state.projectPlanningDocumentUploading.value"
        @click="dialogActions.verify" />
      <section v-for="item in state.planningToolChecks.value" :key="item.source" class="project-planning-import__files">
        <h3>工具回传核验</h3>
        <p>{{ item.source }}</p>
        <p>{{ item.detail }}</p>
        <RendererButton v-bind="bindingProps" label="只核工具回传" :loading="item.checking"
          :disabled="item.checking || state.projectPlanningAiRunning.value" @click="dialogActions.verifyTool(item.check)" />
      </section>
      <section v-if="state.planningRequirement.value">
        <h3>项目需求</h3>
        <pre class="project-planning-import__changes">{{ state.planningRequirement.value }}</pre>
      </section>
      <DisplayAlert v-if="!state.projectPlanningAttachmentRef.value && !state.planningRequirement.value.trim()" alert-type="warning"
        title="未绑定策划附件，且项目需求为空。请先维护项目需求。个人文件登记不会自动绑定。" />
      <div v-if="state.projectPlanningAttachmentRef.value" class="project-planning-import__ref">
        <span class="project-planning-import__ref-label">策划附件</span>
        <code>{{ state.projectPlanningAttachmentRef.value }}</code>
      </div>

      <RendererButton v-if="state.planningTargets.value.length" v-bind="bindingProps" :disabled="fileBusy"
        :label="selected ? '返回项目策划' : '指定节点重新生成'" @click="dialogActions.changeScope" />
      <section v-if="displayedNodes.length" class="project-planning-import__files">
        <h3>{{ selected ? '可选节点' : '本轮节点材料' }}（{{ displayedNodes.length }}）</h3>
        <p v-if="selected">只修改所选节点的名称和说明。选择父节点不会选中子节点。保存前可逐项修改、采纳或拒绝。</p>
        <p>开始时会重读蓝图。材料有变化时，请重新打开窗口确认。附件引用只标识来源，正文和版本需另行核对。</p>
        <div v-for="node in displayedNodes" :key="node.nodeId">
          <RendererButton v-if="selected" v-bind="bindingProps" :disabled="fileBusy"
            :label="(selected.includes(node.nodeId) ? '移除 ' : '选入 ') + node.nodeId"
            @click="dialogActions.toggle(node.nodeId)" />
          <strong>{{ node.title }}</strong> · {{ node.kind }} · <code>{{ node.nodeId }}</code>
          <p v-if="node.scenarioId">场景 {{ node.scenarioId }}</p>
          <pre v-if="node.requirement" class="project-planning-import__changes">{{ node.requirement }}</pre>
          <p v-if="node.planningAttachmentRef">节点附件 <code>{{ node.planningAttachmentRef }}</code></p>
        </div>
      </section>

      <section class="project-planning-import__files">
        <h3>我的 AI 文件</h3>
        <p>登记 DOCX 会上传到当前企业下的个人 AI 文件库并启动处理。核对时只读下载并在本地比对原件。核对结果仅供本人查看，不会绑定到项目或送交 AI。</p>
        <RendererButton v-bind="bindingProps" label="登记 DOCX" :disabled="fileBusy || !!state.planningFileReview.value?.pending"
          @click="dialogActions.register" />
        <RendererButton v-bind="bindingProps" label="核对已有文件" :disabled="fileBusy || !!state.planningFileReview.value?.pending"
          @click="dialogActions.check" />
        <RendererButton v-if="state.planningFileReview.value?.canCheck" v-bind="bindingProps" label="只核原件" :disabled="fileBusy"
          @click="dialogActions.retry" />
        <RendererButton v-if="state.planningFileReview.value?.fileId" v-bind="bindingProps" label="复制文件 ID"
          :disabled="fileBusy" @click="dialogActions.copy" />
        <DisplayAlert v-if="state.planningFileReview.value" :alert-type="state.planningFileReview.value.verified ? 'success' : 'warning'"
          :description="state.planningFileReview.value.text" />
        <DisplayAlert v-if="fileIssue" alert-type="error" :description="fileIssue" />
      </section>
      <section v-if="state.aiToolApprovalPending.value.length">
        <h3>策划审批</h3>
        <p v-if="reviews.length">逐项选择允许或拒绝。移动和两侧排序一起决定。多项变更须再确认最终清单，中止会放弃本次全部选择。</p>
        <p v-else>允许执行工具不会自动保存蓝图。保存前还需审查节点差异。</p>
        <pre v-for="item in reviews" :key="item.id" class="project-planning-import__changes">{{ item.argsPreview }}</pre>
        <section v-if="reviews.length === 1 && adjustment?.fields.length" class="project-planning-import__files">
          <DisplayAlert v-if="editIssue" alert-type="error" :description="editIssue" />
          <h3>拟采纳内容 · {{ adjustment.nodeId }}</h3>
          <p>可修改下方文字。允许后若有修订，将再次展示提交清单。拒绝会丢弃本项修订。</p>
          <div v-for="item in adjustment.fields" :key="item.field">
            <RendererButton v-bind="bindingProps" :label="item.field === 'name' ? '修订名称' : '修订说明'"
              :disabled="editing" @click="revise(item.field)" />
            <pre class="project-planning-import__changes">{{ item.value || '（空）' }}</pre>
          </div>
        </section>
        <AiToolApprovalPanel v-if="!editing" :pending="state.aiToolApprovalPending.value"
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
        :label="state.projectPlanningAiRunning.value ? 'AI 正在策划...' : selected ? `重新生成所选节点（${selected.length}）` : '开始项目策划'"
        button-type="primary"
        :loading="state.projectPlanningAiRunning.value"
        :disabled="fileBusy || selected?.length === 0 || (!state.projectPlanningAttachmentRef.value && !state.planningRequirement.value.trim())"
        @click="dialogActions.runImport"
      />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import { computed, shallowRef, watch } from 'vue'
import {AiToolApprovalPanel,DisplayAlert,DisplayTag,RendererButton,RendererDialog,consumeRequiredPageService,useSparkComponent} from '@spark-appworks/spark-component'
import { BLUEPRINT_REVIEW } from '../blueprint-state/dev-state-ai-tool-display'
import type { DevState } from '../blueprint-state/useDevState'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { PageRuntime } from '@spark-appworks/spark-project-model'

const props = defineProps<{
  state: DevState
  modelValue: boolean
  dataViewKey: DataViewKey
}>()

const pendingWrite = computed(() => {
  if (!props.modelValue) return false
  void props.state.externalDataViewRevision.value
  return props.state.hasUnconfirmedBlueprintWrite()
})

const reviews = computed(() => props.state.aiToolApprovalPending.value.filter(item => item.toolName === BLUEPRINT_REVIEW))

type ImportContext=Readonly<{owner:BlueprintWorkspaceDataView;runtime:PageRuntime;projectId:string;nodeId:string;dataViewKey:DataViewKey}>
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
  return isCurrentDialogSession(session)?session.context.dataViewKey:undefined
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

const {sparkConsume}=useSparkComponent({type:'project-planning-import'})
const adjustment = computed(() => props.state.planningAdjustment.value)
const editing = shallowRef(false), editIssue = shallowRef('')
watch(adjustment, () => { editIssue.value = '' })

async function revise(field: 'name' | 'memo') {
  const captured = dialogSession.value, draft = adjustment.value
  const item = draft?.fields.find(entry => entry.field === field)
  if (editing.value || !isCurrentDialogSession(captured) || !draft || !item || reviews.value.length !== 1) return
  const current = () => isCurrentDialogSession(captured) && draft === adjustment.value
  editIssue.value = ''
  editing.value = true
  try {
    const title = field === 'name' ? '修订名称' : '修订说明'
    const service = consumeRequiredPageService(sparkConsume,'project-planning-import')
    const value = await service.showPrompt(`节点 ${draft.nodeId}，修订后仍需确认最终清单。`,title,{defaultValue:item.value})
    if (value === null || !current()) return
    if (field === 'name' && !value.trim()) {
      service.showMessage('名称不能为空，已保留原稿','warning')
      return
    }
    item.value = value
  } catch {
    if (current()) editIssue.value = '修订未完成，请重新核对后再决定。'
  } finally { editing.value = false }
}

const picking=shallowRef(false), fileIssue=shallowRef('')
// 未进入选区与已进入但尚未选择不同，后者不能回退为整项策划。
const selected = shallowRef<readonly string[]>()
const displayedNodes = computed(() => selected.value ? props.state.planningTargets.value : props.state.planningNodes.value)
watch(dialogSession,()=>{fileIssue.value=''; selected.value=undefined}, {flush:'sync'})
const fileBlocked=computed(()=>pendingWrite.value || props.state.projectPlanningDocumentUploading.value ||
  props.state.projectPlanningAiRunning.value || props.state.allSaving.value || props.state.blueprintSaving.value ||
  props.state.pageIoBusy.value || !!props.state.planningFeedback.value?.requiresReopen)
const fileBusy=computed(()=>picking.value || fileBlocked.value)

async function chooseDocument(captured:ImportDialogSession|undefined, existing:boolean) {
  if(fileBusy.value || !isCurrentDialogSession(captured) || props.state.planningFileReview.value?.pending)return
  const valid=()=>isCurrentDialogSession(captured) && !fileBlocked.value
  picking.value=true
  fileIssue.value=''
  try{
    const service=consumeRequiredPageService(sparkConsume,'project-planning-import')
    const id=existing ? await service.showPrompt('请输入本人 AI 文件 ID。随后选择本地原件比对。','核对已有文件') : undefined
    if(!valid() || (existing && !id?.trim()))return
    const files=await service.browseFiles({title:'选择 DOCX 原件',accept:'.docx',multiple:false})
    if(!valid() || !files.length)return
    const file=files[0]?.file
    if(!file || files.length!==1 || !file.name.toLowerCase().endsWith('.docx') || !file.size)throw Error('请选择一个非空 DOCX 文件')
    if(!existing && !await service.showConfirm(`将“${file.name}”上传到我的 AI 文件并启动处理。不会绑定到项目。已有登记或上次结果未知时请取消并核对原文件。`,'登记 DOCX'))return
    if(valid())await props.state.handleProjectPlanningDocumentFileSelected(file,existing ? id?.trim() ?? '' : undefined)
  }catch(error){
    if(valid())fileIssue.value=error instanceof Error ? error.message : '选择文件失败'
  }finally{picking.value=false}
}

async function copyFileId(captured:ImportDialogSession|undefined) {
  if(!isCurrentDialogSession(captured) || fileBusy.value)return
  const record=props.state.planningFileReview.value
  if(!record?.verified || !record.fileId)return
  try{
    const service=consumeRequiredPageService(sparkConsume,'project-planning-import')
    await service.copyText(record.fileId)
    if(isCurrentDialogSession(captured) && props.state.planningFileReview.value===record)service.showMessage('已复制文件 ID','success')
  }catch{
    if(isCurrentDialogSession(captured))fileIssue.value='复制未完成，请从核对结果中手动复制文件 ID。'
  }
}

function runImport(captured:ImportDialogSession|undefined):void{
  if(!isCurrentDialogSession(captured)){props.state.addStatus('项目或节点 DataView 已切换，不能开始项目策划','warning');return}
  if (fileBusy.value) return
  const ids = selected.value
  if (ids === undefined) {
    void props.state.runProjectPlanningDocumentImportAi()
    return
  }
  const ordered = displayedNodes.value.filter(node => ids.includes(node.nodeId)).map(node => node.nodeId)
  if (ordered.length && ordered.length === ids.length) void props.state.runProjectPlanningDocumentImportAi(ordered)
}
const dialogActions=computed(()=>{
  const captured=dialogSession.value
  const check=pendingWrite.value?props.state.capturePlanningBatchCheck():undefined
  return {
    verifyTool:(inspect:()=>Promise<void>)=>{
      if(isCurrentDialogSession(captured)&&!props.state.projectPlanningAiRunning.value)void inspect()
    },
    verify:check?async()=>{
      if(!isCurrentDialogSession(captured))return
      const result=await check()
      if(result&&isCurrentDialogSession(captured))props.state.planningFeedback.value={...result,requiresReopen:true}
    }:undefined,
    close:()=>handleClose(captured),
    changeScope: () => {
      if (isCurrentDialogSession(captured) && !fileBusy.value) selected.value = selected.value ? undefined : []
    },
    toggle: (id:string) => {
      const ids = selected.value
      if (!ids || !isCurrentDialogSession(captured) || fileBusy.value) return
      selected.value = ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]
    },
    runImport:()=>runImport(captured),
    register:()=>chooseDocument(captured,false),
    check:()=>chooseDocument(captured,true),
    copy:()=>copyFileId(captured),
    retry:()=>{if(isCurrentDialogSession(captured)&&!fileBusy.value)void props.state.recheckPlanningFile()},
  }
})
</script>

<style scoped>
.project-planning-import {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.project-planning-import__files {
  overflow-wrap: anywhere;
}
.project-planning-import__files p {
  line-height: 1.6;
  color: var(--el-text-color-secondary);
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
