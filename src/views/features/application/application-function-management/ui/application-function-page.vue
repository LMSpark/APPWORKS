<!--
@module app:views/features/application/application-function-management/ui/application-function-page
职责：组织当前应用的蓝图树、节点表单、需求原型、页面设计和 AI 候选审查。
边界：界面消费工作区视图，写入与回读经各自节点或文件流程。
AI用途：从选中节点追踪设计目标，区分预览、人工决定与已回读的结果。
-->
<template>
  <main class="application-function-page">
    <header class="application-function-page__header">
      <div>
        <h1>项目蓝图</h1>
        <p>应用 {{ state.projectId }} · 节点 {{ selectedNodeId || '未选择' }}</p>
      </div>
      <div class="application-function-page__tabs">
        <RendererButton label="基本信息" :button-type="activeTab === 'basic' ? 'primary' : 'default'" @click="selectTab('basic')" />
        <RendererButton label="导航配置" :button-type="activeTab === 'navAttr' ? 'primary' : 'default'" @click="selectTab('navAttr')" />
        <RendererButton label="数据空间" :button-type="activeTab === 'dataSpace' ? 'primary' : 'default'" @click="selectTab('dataSpace')" />
        <RendererButton label="需求原型" :button-type="activeTab === 'prototype' ? 'primary' : 'default'" @click="selectTab('prototype')" />
        <RendererButton v-if="isSelectedNodeReady && treeBinding.dataViewKey" label="AI 策划"
          :disabled="loading || state.hasAnyDirty.value || state.blueprintSaving.value || state.pageDesignAiRunning.value"
          @click="state.openProjectPlanningDocumentImportDialog" />
        <RendererButton label="页面工具" :button-type="activeTab === 'pageDesign' ? 'primary' : 'default'" @click="selectTab('pageDesign')" />
        <RendererButton
          v-if="canSaveChanges || state.blueprintSaving.value"
          :label="treeContext?.owner.pendingNavigationChoices ? (treeContext.owner.hasUnconfirmedSave ? '核验保存结果' : '重试回读') : '保存蓝图修改'"
          button-type="primary"
          :disabled="state.blueprintSaving.value"
          :loading="state.blueprintSaving.value"
          @click="saveBlueprintChanges"
        />
        <RendererButton v-if="canCancelChanges" label="取消修改" @click="cancelBlueprintChanges" />
      </div>
    </header>

    <ProjectPlanningDocumentImportDialog
      v-if="treeBinding.dataViewKey"
      :state="state" :model-value="state.projectPlanningDocumentImportDialogVisible.value"
      :data-view-key="treeBinding.dataViewKey"
    />

    <DisplayAlert v-if="error && (activeTab !== 'prototype' || error !== historyMessage)" :description="error" alert-type="error" />
    <DisplayAlert v-if="!state.projectPlanningDocumentImportDialogVisible.value && state.planningFeedback.value"
      :description="state.planningFeedback.value.text" :alert-type="state.planningFeedback.value.type" />
    <DisplayAlert v-if="blueprintSaveHint" :description="blueprintSaveHint" alert-type="info" />
    <DisplayAlert v-if="notice" :description="notice" alert-type="success" />
    <DisplayAlert v-if="loading" description="正在读取当前应用蓝图…" alert-type="info" />
    <DisplayAlert v-if="aiGenerating" description="AI 正在生成，完成后先预览，确认后才写入" alert-type="info" />

    <section v-if="treeContext" class="application-function-page__workspace">
      <aside class="application-function-page__tree">
        <div class="application-function-page__tree-toolbar">
          <RendererButton label="新增根模块" button-type="primary" :disabled="!canAddRoot" @click="addRootNode" />
          <RendererButton label="新增同级" :disabled="!canAddSibling" @click="addSiblingNode" />
          <RendererButton label="新增子级" :disabled="!canAddChild" @click="addChildNode" />
          <RendererButton :label="receiptOnly ? '核验原 AI 候选' : 'AI 生成下一级'" :disabled="aiGenerating || treeAiConfirming" @click="openTreeAi" />
          <RendererButton v-if="aiGenerating" label="取消生成" @click="cancelAi" />
          <RendererButton icon="Download" :circle="true" title="导出需求说明书" aria-label="导出需求说明书" :loading="exporting"
            :disabled="exporting" @click="exportRequirements" />
        </div>
        <RendererTree
          :key="treeContext.key"
          v-bind="treeBinding"
          node-key="rowid"
          :current-key="selectedNodeId || null"
          :tree-props="treeProps"
          :on-node-click="onNodeClick"
          :on-node-expand="onNodeExpand"
          :on-node-collapse="onNodeCollapse"
          :on-node-drop="onNodeDrop"
          class="application-function-page__tree-body"
        >
          <template #default="{ data }">
            <span class="application-function-page__tree-node">
              <FieldText v-bind="treeBinding" data-member="currentRow" data-field="FunName" :display-fallback-fields="['name']" :readonly="true" />
              <span class="application-function-page__tree-actions">
                <RendererButton
                  v-if="state.childCreateActionState(String(data.rowid)) === 'enabled'"
                  v-bind="treeBinding"
                  label="添加子节点"
                  button-size="small"
                  @click="addChildFromRow(data)"
                />
                <RendererButton
                  v-if="canDeleteRow(data)"
                  v-bind="treeBinding"
                  label="删除"
                  button-size="small"
                  button-type="danger"
                  @click="beginDelete(data)"
                />
              </span>
            </span>
          </template>
        </RendererTree>
      </aside>

      <section class="application-function-page__details">
        <template v-if="isSelectedNodeReady && activeTab === 'basic'">
          <div class="application-function-page__details-toolbar">
            <h2>基本信息</h2>
            <RendererButton label="保存名称" :disabled="!canSaveName" @click="saveNodeName" />
            <RendererButton label="AI 回填" :disabled="aiGenerating" @click="generateFormAi" />
          </div>
          <DisplayAlert v-if="optionsError" :description="optionsError" alert-type="warning" />
          <RendererForm v-bind="treeBinding" context-data-member="currentRow" :auto-columns="false"
            :show-data-view-meta="false" :grid-columns="1" label-width="120px">
            <FieldText v-bind="treeBinding" data-member="currentRow" data-field="rowid" label="节点 ID" :readonly="true" />
            <FieldText v-bind="treeBinding" data-member="currentRow" data-field="FunName" label="导航名称"
              @update:model-value="state.notifyExternalDataViewChanged" />
            <FieldSelect v-if="optionsReady" v-bind="treeBinding" data-member="currentRow" data-field="status" label="阶段"
              :option-data-view-key="statusOptionViewKey" option-value-field="val" option-label-field="txt"
              :readonly="stageLocked" @update:model-value="onStageChange" />
            <FieldText v-else v-bind="treeBinding" data-member="currentRow" data-field="status" label="阶段" :readonly="true" />
            <FieldText v-bind="treeBinding" data-member="currentRow" data-field="name" label="能力名称"
              @update:model-value="state.notifyExternalDataViewChanged" />
            <FieldSelect v-bind="treeBinding" data-member="currentRow" data-field="conType" label="节点类型"
              :options="[...nodeTypeOptions]" @update:model-value="state.notifyExternalDataViewChanged" />
            <FieldSelect v-if="optionsReady && peopleAvailable" v-bind="treeBinding" data-member="currentRow" data-field="personCharge" label="负责人"
              :option-data-view-key="personOptionViewKey" option-value-field="rowid" option-label-field="UserName"
              @update:model-value="state.notifyExternalDataViewChanged" />
            <FieldText v-else v-bind="treeBinding" data-member="currentRow" data-field="personCharge" label="负责人" :readonly="true" />
            <FieldText v-bind="treeBinding" data-member="currentRow" data-field="funCode" label="功能编码"
              @update:model-value="state.notifyExternalDataViewChanged" />
            <FieldTextarea v-bind="treeBinding" data-member="currentRow" data-field="memo" label="功能描述"
              :autosize="{minRows: 4, maxRows: 12}" @update:model-value="state.notifyExternalDataViewChanged" />
          </RendererForm>
        </template>
        <template v-else-if="isSelectedNodeReady && activeTab === 'navAttr'">
          <div class="application-function-page__details-toolbar">
            <h2>导航信息</h2>
            <RendererButton :label="desktop.readbackPending.value ? '重试桌面回读' : desktop.exists.value ? '取消桌面显示' : '+桌面'" :disabled="!desktop.view.value || desktop.busy.value"
              :loading="desktop.loading.value" @click="desktop.toggle" />
            <RendererButton label="刷新字典选项" :loading="navigation.dictionaryLoading.value"
              :disabled="state.blueprintSaving.value || treeContext.owner.pendingNavigationChoices" @click="navigation.refreshOptions" />
            <RendererButton v-for="action in navigationDiscards" :key="action.field" :label="action.label" @click="action.run" />
            <RendererButton label="核验当前节点" :disabled="verifying || !!verifyBlockedReason" :title="verifyBlockedReason"
              :loading="verifying" @click="verifyCurrentNode" />
          </div>
          <DisplayAlert v-if="desktop.unavailable.value" :description="desktop.unavailable.value" alert-type="warning" />
          <DisplayAlert v-if="verifyBlockedReason" :description="verifyBlockedReason" alert-type="info" />
          <DisplayAlert v-if="verifyError" :description="verifyError" alert-type="error" />
          <DisplayAlert v-if="verifyResult" :alert-type="verifyResult.ok ? 'success' : 'error'"
            :description="verifyResult.ok ? `核验通过：共核验 ${verifyResult.visitedNodeIds.length} 个节点` : formatBlueprintNodeVerifyFailure(verifyResult)" />
          <BlueprintNavigationConfig :navigation="navigation" :binding="treeBinding" :changed="state.notifyExternalDataViewChanged" />
          <BlueprintNavHostDialog :host="navHost" :navigation="navigation" />
          <BlueprintDesktopDialog :desktop="desktop" :navigation="navigation" />
        </template>
        <template v-else-if="isSelectedNodeReady && activeTab === 'dataSpace'">
          <div class="application-function-page__details-toolbar">
            <h2>数据空间</h2>
            <RendererButton label="查询影响范围" :disabled="!canQueryImpact" :loading="impactLoading" @click="openImpact" />
            <RendererButton label="内容设计" :disabled="!canOpenDesign" @click="openDesign" />
            <RendererButton label="维度来源设计" :disabled="!canOpenDimensionSource" :title="dimensionSourceReason"
              @click="openDimensionSource" />
          </div>
          <DisplayAlert
            description="每个蓝图节点只绑定一个主数据空间；选择后若当前节点没有其他未保存修改会立即保存并回读核验，改绑前请先查询影响范围。"
            alert-type="info"
          />
          <DisplayAlert v-if="dimensionSourceReason" :description="dimensionSourceReason" alert-type="info" />
          <NodeDataSpaceBinding :state="state" @scene-chosen="bindDataSpace" />
          <DisplayAlert v-if="bindingSaving" description="正在保存数据空间绑定…" alert-type="info" />
        </template>
        <PageDesignPane v-else-if="isSelectedNodeReady && activeTab === 'pageDesign'" :state="state" :binding="treeBinding"
          :register-leave-guard="registerToolLeaveGuard" />
        <template v-else-if="isSelectedNodeReady && activeTab === 'prototype'">
          <div class="application-function-page__details-toolbar">
            <h2>需求原型</h2>
            <RendererButton label="保存原型" button-type="primary" :disabled="!canSavePrototype || uploadBlocked" @click="savePrototype" />
            <RendererButton label="预览当前原型" @click="openPreview" />
            <RendererButton label="保存为历史版本" :disabled="!canCreateVersion" @click="beginCreateVersion" />
            <RendererButton v-if="canVerifyOriginalVersion" label="核验原版本提交" :disabled="versionBusy" @click="verifyOriginalVersion" />
          </div>
          <DisplayAlert v-if="versionCommitPending && !canVerifyOriginalVersion" description="请返回原节点核验版本提交" alert-type="warning" />
          <DisplayAlert v-if="uploadState.pending > 0" description="图片正在上传，完成前不能保存或切换节点" alert-type="info" />
          <DisplayAlert v-else-if="uploadState.error" :description="`图片上传失败：${uploadState.error}`" alert-type="error" />
          <RendererForm v-bind="treeBinding" context-data-member="currentRow" :auto-columns="false"
            :show-data-view-meta="false" :grid-columns="1" label-width="120px">
            <FieldHtmlEditor
              :key="selectedNodeId"
              v-bind="treeBinding"
              data-member="currentRow"
              data-field="htmlDesc"
              label="原型描述"
              :image-uploader="imageUploader"
              :on-image-upload-state="onImageUploadState"
              @update:model-value="state.notifyExternalDataViewChanged"
            />
          </RendererForm>
          <div class="application-function-page__versions">
            <h3>历史版本</h3>
            <DisplayAlert v-if="historyStatus === 'loading'" description="正在读取当前节点的历史版本" alert-type="info" />
            <DisplayAlert v-else-if="historyStatus === 'failed'" :description="historyMessage" alert-type="error" />
            <DisplayAlert v-else-if="historyStatus === 'blocked' && !versionCommitPending" description="历史版本有待核验的提交" alert-type="warning" />
            <RendererList
              v-if="versionViewKey"
              :data-view-key="versionViewKey"
              row-key="rowid"
              :show-data-view-meta="false"
              :show-pagination="false"
              empty-text="暂无历史版本"
              :on-item-click="selectVersion"
            >
              <template #default="{ row }">
                <span :class="['application-function-page__version', { 'is-selected': isSelectedVersion(row) }]">
                  {{ versionLabel(row) }}
                </span>
              </template>
            </RendererList>
            <div class="application-function-page__details-toolbar">
              <RendererButton v-if="historyStatus === 'failed'" label="重读历史版本" :disabled="versionBusy || versionCommitPending" @click="loadVersions" />
              <RendererButton label="预览选中版本" :disabled="!canPreviewVersion || versionBusy || versionCommitPending" @click="openVersionPreview" />
              <RendererButton label="设为当前版本" :disabled="!canApplyVersion || versionBusy || versionCommitPending" @click="applySelectedVersion" />
              <RendererButton label="删除版本" button-type="danger" :disabled="!canDeleteVersion || versionBusy || versionCommitPending" @click="beginDeleteVersion" />
            </div>
          </div>
        </template>
        <DisplayEmpty v-else description="请选择蓝图节点" />
      </section>
    </section>

    <RendererDialog
      v-if="deletingTarget"
      :model-value="true"
      title="确认删除蓝图节点"
      width="420px"
      @update:model-value="cancelDelete"
    >
      <DisplayAlert description="只允许删除当前 DataView 权限认可且没有子节点的叶子。" alert-type="warning" />
      <template #footer>
        <RendererButton label="取消" @click="cancelDelete" />
        <RendererButton label="确认删除" button-type="danger" @click="confirmDelete" />
      </template>
    </RendererDialog>

    <RendererDialog v-if="treeAiOpen" :model-value="true" title="AI 生成下一级蓝图节点" width="560px" @update:model-value="cancelAi">
      <RendererForm v-if="inputViewKey" :data-view-key="inputViewKey" :context-row-id="inputRowId" :auto-columns="false"
        :show-data-view-meta="false" :grid-columns="1">
        <FieldTextarea
          data-member="currentRow"
          data-field="requirement"
          label="需求描述"
          :autosize="{minRows: 4, maxRows: 10}"
          @update:model-value="touchInput"
        />
      </RendererForm>
      <template #footer>
        <RendererButton label="取消" @click="cancelAi" />
        <RendererButton label="生成" button-type="primary" :disabled="aiGenerating || !treeAiRequirement.trim()" :loading="aiGenerating" @click="generateTreeAi" />
      </template>
    </RendererDialog>

    <RendererDialog v-if="treeAiPreview" :model-value="true" :title="receiptOnly ? '核验原 AI 候选' : '确认写入 AI 蓝图节点'" width="760px" @update:model-value="cancelAi">
      <DisplayAlert :description="`生成时的需求：${treeAiPreview.requirement}`" alert-type="info" />
      <DisplayAlert v-if="receiptOnly" alert-type="info"
        :description="`原候选：${pendingCandidateId} · 父节点：${treeAiPreview.parentNodeId ?? '应用根层'}。仅核验原提交，剩余节点已取消。`" />
      <DisplayAlert v-else :description="`“${treeAiPreview.parentLabel}”下共 ${treeAiCandidateRows.length} 个候选节点，已回读确认 ${treeAiCreated} 个，已拒绝 ${rejectedIds.size} 项。取消不会写入剩余节点。`" alert-type="info" />
      <DisplayAlert v-if="error" :description="error" alert-type="error" />
      <template v-if="!receiptOnly && aiCandidateViewKey">
        <details v-for="(id,index) in treeAiPreview.candidateIds" :key="id" :data-candidate-order="index+1" :open="id===nextCandidate">
          <summary>第 {{ index+1 }} 项 · AI 建议 {{ treeAiCandidateRows[index]?.['candidateLabel'] }}{{ rejectedIds.has(id) ? '（已拒绝）' : '' }}</summary>
          <RendererButton v-if="!confirmedIds.has(id) && !pendingCandidateId" :disabled="treeAiConfirming"
            :label="rejectedIds.has(id) ? '恢复此项' : '拒绝此项'" @click="toggleCandidate(id)" />
          <p>父节点 {{ treeAiPreview.parentNodeId ?? '应用根层' }} · 候选 {{ id }}</p>
          <div v-if="treeAiChanges[index]?.length">
            <strong>{{ confirmedIds.has(id) || id === pendingCandidateId ? '原提交与 AI 建议的差异' : '人工修改' }}</strong>
            <p v-for="change in treeAiChanges[index]" :key="change.field" :data-change-field="change.field">
              {{ change.label }}：{{ change.before || '（空）' }} → {{ change.after || '（空）' }}
            </p>
          </div>
          <details>
            <summary>查看 AI 原始建议</summary>
            <p v-for="[field,label] in formFields" :key="field">{{ label }}：{{ treeAiCandidateRows[index]?.[field] }}</p>
          </details>
          <RendererForm v-if="!confirmedIds.has(id) && !rejectedIds.has(id) && id !== pendingCandidateId"
            :data-view-key="aiCandidateViewKey" :context-row-id="id" :auto-columns="false"
            :show-data-view-meta="false" :grid-columns="2">
            <FieldTextarea v-for="[field,label] in formFields" :key="field"
              data-member="currentRow" :data-field="field" :label="label"
              :readonly="field === 'deliveryStatus' || treeAiConfirming" />
          </RendererForm>
        </details>
      </template>
      <h3>写入进度</h3>
      <RendererTable v-if="aiResultViewKey" :data-view-key="aiResultViewKey" :children="[...resultColumns]"
        :auto-columns="false" :show-data-view-meta="false" :show-pagination="false" max-height="220px" />
      <template #footer>
        <RendererButton label="取消" :disabled="treeAiConfirming" @click="cancelAi" />
        <RendererButton :label="receiptOnly ? '核验原提交' : nextCandidate ? '确认写入' : '完成审查'" button-type="primary" :loading="treeAiConfirming" @click="confirmTreeAi" />
      </template>
    </RendererDialog>

    <RendererDialog v-if="formAiPreview" :model-value="true" title="确认 AI 回填" width="840px" @update:model-value="cancelAi">
      <DisplayAlert v-if="error" :description="error" alert-type="error" />
      <template v-if="aiCandidateViewKey">
        <section v-for="[field,label] in formFields" :key="field" :data-review-field="field">
          <h3>{{ label }}{{ retainedFields.has(field) ? '（保留原值）' : '' }}</h3>
          <RendererButton :label="retainedFields.has(field) ? '恢复回填' : '保留原值'" @click="toggleFormField(field)" />
          <RendererForm :data-view-key="aiCandidateViewKey" :context-row-id="`FORM:${formAiPreview.nodeId}:${field}`"
            :auto-columns="false" :show-data-view-meta="false" :grid-columns="3">
            <FieldTextarea data-member="currentRow" data-field="originalValue" label="生成前" :readonly="true" />
            <FieldTextarea data-member="currentRow" data-field="suggestedValue" label="AI 原始建议" :readonly="true" />
            <FieldTextarea data-member="currentRow" data-field="value" :label="retainedFields.has(field) ? '暂不回填' : '拟回填值'"
              :readonly="retainedFields.has(field) || field === 'deliveryStatus'" />
          </RendererForm>
        </section>
      </template>
      <template #footer>
        <RendererButton label="取消" @click="cancelAi" />
        <RendererButton :label="retainedFields.size === formFields.length ? '完成审查' : '回填到表单'" button-type="primary" @click="confirmFormAi" />
      </template>
    </RendererDialog>

    <RendererDialog v-if="previewHtml !== undefined" :model-value="true" title="需求原型预览" width="860px" @update:model-value="closePreview">
      <!-- previewHtml 已经 sanitizeRichTextHtml 白名单清洗 -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div v-if="previewHtml" class="application-function-page__prototype-preview" v-html="previewHtml" />
      <DisplayEmpty v-else description="当前节点没有原型描述" />
    </RendererDialog>

    <RendererDialog v-if="versionDialogOpen" :model-value="true" title="保存为历史版本" width="480px" @update:model-value="cancelCreateVersion">
      <DisplayAlert v-if="blueprintSaveHint && !canCreateVersion" :description="blueprintSaveHint" alert-type="info" />
      <RendererForm v-if="inputViewKey" :data-view-key="inputViewKey" :context-row-id="inputRowId" :auto-columns="false"
        :show-data-view-meta="false" :grid-columns="1">
        <FieldTextarea
          data-member="currentRow"
          data-field="versionDescription"
          label="版本描述"
          :autosize="{minRows: 2, maxRows: 6}"
          @update:model-value="touchInput"
        />
      </RendererForm>
      <template #footer>
        <RendererButton label="取消" @click="cancelCreateVersion" />
        <RendererButton label="保存" button-type="primary" :disabled="!canCreateVersion" :loading="versionBusy" @click="confirmCreateVersion" />
      </template>
    </RendererDialog>

    <RendererDialog v-if="impactOpen" :model-value="true" title="数据空间影响范围" width="760px" @update:model-value="closeImpact">
      <DisplayAlert :description="impactTitle" alert-type="info" />
      <DisplayAlert v-if="impactError" :description="impactError" alert-type="error" />
      <DisplayAlert v-else-if="impactLoading" description="正在查询绑定该数据空间的蓝图节点…" alert-type="info" />
      <RendererTable v-if="impactViewKey && !impactError" :data-view-key="impactViewKey" :children="[...impactColumns]"
        :show-data-view-meta="false" :show-pagination="false" />
    </RendererDialog>

    <RendererDialog v-if="designOpen" :model-value="true" title="数据空间内容设计" width="92vw" @update:model-value="closeDesign">
      <DataPlanningPane :state="state" :field-access="state.blueprintNodeFieldAccess('conid')" />
    </RendererDialog>

    <BlueprintDimensionSource v-if="dimensionSourceOpen" :source="dimensionSource" />

    <RendererDialog v-if="deletingVersion" :model-value="true" title="删除确认" width="420px" @update:model-value="cancelDeleteVersion">
      <DisplayAlert :description="`确定要删除版本“${deletingVersion.versionName}”吗？`" alert-type="warning" />
      <template #footer>
        <RendererButton label="取消" @click="cancelDeleteVersion" />
        <RendererButton label="确定" button-type="danger" @click="confirmDeleteVersion" />
      </template>
    </RendererDialog>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import * as SparkComponent from '@spark-appworks/spark-component'
import type { DataRow } from '@spark-appworks/spark-data'
import { useApplicationFunctionPage } from './use-application-function-page'
import ProjectPlanningDocumentImportDialog from './blueprint-planning/ProjectPlanningDocumentImportDialog.vue'
import PageDesignPane from './page-design/page-design-pane.vue'
import NodeDataSpaceBinding from './blueprint-data-space/NodeDataSpaceBinding.vue'
import DataPlanningPane from './blueprint-data-space/DataPlanningPane.vue'
import BlueprintDimensionSource from './blueprint-dimension-source.vue'
import BlueprintNavigationConfig from './blueprint-navigation/blueprint-navigation-config.vue'
import BlueprintNavHostDialog from './blueprint-navigation/blueprint-nav-host-dialog.vue'
import BlueprintDesktopDialog from './blueprint-navigation/blueprint-desktop-dialog.vue'
import { formatBlueprintNodeVerifyFailure } from './blueprint-navigation/blueprint-node-verify'

const {DisplayAlert, DisplayEmpty, FieldHtmlEditor, FieldSelect, FieldText, FieldTextarea, RendererButton, RendererDialog, RendererForm, RendererList, RendererTable, RendererTree} = SparkComponent

const {
  state,
  loading,
  error,
  activeTab,
  treeBinding,
  registerToolLeaveGuard,
  treeContext,
  selectedNodeId,
  isSelectedNodeReady,
  canAddRoot,
  canAddSibling,
  canAddChild,
  canSaveChanges,
  blueprintSaveHint,
  canSaveName,
  stageLocked,
  canCancelChanges,
  deletingTarget,
  expandedKeys,
  optionsReady,
  peopleAvailable,
  statusOptionViewKey,
  personOptionViewKey,
  optionsError,
  nodeTypeOptions,
  canMove,
  onNodeClick,
  onNodeExpand,
  onNodeCollapse,
  onNodeDrop,
  addRootNode,
  addSiblingNode,
  addChildNode,
  addChildFromRow,
  beginDelete,
  cancelDelete,
  confirmDelete,
  selectTab,
  saveBlueprintChanges,
  saveNodeName,
  onStageChange,
  cancelBlueprintChanges,
  notice,
  inputViewKey,
  inputRowId,
  touchInput,
  ai,
  prototype,
  dataSpace,
  dimensionSource,
  navigation, navigationDiscards,
  desktop,
  navHost,
  verifyResult,
  verifyError,
  verifying,
  verifyBlockedReason,
  verifyCurrentNode,
  exporting,
  exportRequirements,
} = useApplicationFunctionPage()

const {
  bindingSaving, canQueryImpact, canOpenDesign, impactOpen, impactLoading, impactError, impactTitle, impactViewKey, impactColumns,
  designOpen, bindDataSpace, openImpact, closeImpact, openDesign, closeDesign,
} = dataSpace
const {canOpen: canOpenDimensionSource, disabledReason: dimensionSourceReason, open: dimensionSourceOpen, openEditor: openDimensionSource} = dimensionSource

const {
  confirmedIds, rejectedIds, nextCandidate, toggleCandidate,
  receiptOnly, treeAiOpen, treeAiRequirement, treeAiPreview, treeAiCandidateRows, treeAiChanges, treeAiCreated, treeAiConfirming, formAiPreview, aiGenerating,
  retainedFields, toggleFormField, aiCandidateViewKey, aiResultViewKey, pendingCandidateId, formFields, resultColumns,
  openTreeAi, generateTreeAi, confirmTreeAi, generateFormAi, confirmFormAi, cancelAi,
} = ai
const {
  uploadState, uploadBlocked, canSavePrototype, previewHtml, versionViewKey, historyStatus, historyMessage, canCreateVersion, versionDialogOpen,
  canPreviewVersion, canApplyVersion, canDeleteVersion,
  deletingVersion, versionBusy, versionCommitPending, canVerifyOriginalVersion, verifyOriginalVersion,
  onImageUploadState, imageUploader, savePrototype, openPreview, openVersionPreview, closePreview, loadVersions, selectVersion,
  isSelectedVersion, versionLabel, beginCreateVersion, cancelCreateVersion, confirmCreateVersion, applySelectedVersion, beginDeleteVersion, cancelDeleteVersion,
  confirmDeleteVersion,
} = prototype

const treeProps = computed(() => {
  const context = treeContext.value
  return {
    defaultExpandedKeys: expandedKeys.value,
    highlightCurrent: true,
    expandOnClickNode: false,
    draggable: true,
    allowDrag: (node: { data?: DataRow }) => !!context && canMove(node.data, context),
    allowDrop: (dragged: { data?: DataRow }, target: { data?: DataRow }) =>
      !!context && canMove(dragged.data, context) && canMove(target.data, context),
  }
})

function canDeleteRow(value: DataRow): boolean {
  const context = treeContext.value
  if (!context) return false
  const nodeId = String(value['rowid'] ?? '')
  const rows = context.owner.view.rows.filter(row => String(row['rowid']) === nodeId)
  return rows.length === 1 && rows[0] !== undefined
    && context.owner.view.deleteActionState(rows[0]) === 'enabled'
    && !context.owner.view.rows.some(row => String(row['prowid'] ?? '') === nodeId)
}
</script>

<style src="./application-function-page.css"></style>
