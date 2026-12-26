<!--
@module app:views/features/data-platform/data-set-management/design/ui/data-set-design-page
职责：在指定数据空间的设计会话中组织模型、视图、关系、级联、布局和历史操作。
边界：目录目标与元数据场景分别定位，切换目标时释放原会话。
AI用途：跟踪设计入口、未完成编辑和共享定义的保存及回读。
-->
<template>
  <main class="data-space-design-page" :aria-busy="loading || busy">
    <RendererSection v-if="!session" class="data-space-design-page__gate" title="数据空间设计" :bordered="false" :grid-columns="1" :grid-gap="12"
      :status="gateStatus" :error="error" :retryable="!loading && !!error" retry-text="重新打开" @retry="load">
      <template #header-actions>
        <RendererButton :disabled="loading || hasPending || parameterOpen" @click="load" label="重新打开" />
      </template>
      <DisplayAlert v-if="removalMessage" alert-type="info" :closable="false" :show-icon="true" :title="removalMessage" />
      <DisplayAlert v-if="selectedId === 'parameters' && actionError" alert-type="error" :closable="false" :show-icon="true" :title="actionError" />
      <DisplayAlert v-if="selectedId === 'parameters' && actionMessage" alert-type="info" :closable="false" :show-icon="true" :title="actionMessage" />
    </RendererSection>
    <template v-else>
    <DisplayAlert v-if="error && !detailOpen" alert-type="error" :closable="false" :show-icon="true" :title="error" />
    <DisplayAlert v-if="removalMessage" alert-type="info" :closable="false" :show-icon="true" :title="removalMessage" />
    <DisplayAlert v-if="selectedId === 'parameters' && actionError" alert-type="error" :closable="false" :show-icon="true" :title="actionError" />
    <DisplayAlert v-if="selectedId === 'parameters' && actionMessage" alert-type="info" :closable="false" :show-icon="true" :title="actionMessage" />
    <template v-if="session">
      <div v-if="runtimePlanState.status !== 'idle'">
        <p role="status" data-runtime-plan-status>{{ runtimePlanLabels[runtimePlanState.status] }}</p>
        <p v-if="runtimePlanState.message" role="alert">{{ runtimePlanState.message }}</p>
        <RendererButton v-if="runtimePlanState.status !== 'pending'" data-action="resume-runtime-dataset-plan"
          :label="runtimePlanState.status === 'unknown' ? '核验原 Plan 提交' : '继续发布 Plan'"
          :disabled="busy || parameterOpen || detailOpen" @click="resumeRuntimeDataSetPlan" />
      </div>
      <section class="space-history-entry" aria-label="空间级场景历史">
        <RendererButton v-if="historyView" label="场景历史" :disabled="historyPending" @click="historyOpen = true" />
        <ScenarioHistoryPanel v-if="historyOpen && historyView" :open="true" :view="historyView" :can-create="historyCanCreate"
          :draft-dirty="historyDraftDirty" :on-restore="restoreHistoryDraft" :on-save="saveHistoryDraft"
          :can-undo="historyDocument?.canUndo === true" :can-redo="historyDocument?.canRedo === true"
          :on-undo="historyDocument ? undoHistoryDraft : undefined" :on-redo="historyDocument ? redoHistoryDraft : undefined"
          @pending="historyPending = $event" @close="historyOpen = false" />
      </section>
      <section v-if="workbenchKey" class="design-workbench" aria-label="空间工作台概览">
        <RendererDetail :data-view-key="workbenchKey" context-data-member="currentRow" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
          <template #default="{row}"><div class="design-workbench__hero">
            <div class="design-workbench__title-block"><div class="design-workbench__title-top"><span class="design-workbench__eyebrow">数据空间设计</span></div>
              <h2>{{ row?.['title'] }}</h2><p>{{ row?.['subtitle'] }}</p>
            </div>
            <div class="design-workbench__summary">
              <article class="design-workbench__primary-stat"><span class="design-workbench__primary-label">主业务表</span>
                <strong class="design-workbench__primary-value">{{ row?.['mainModels'] }}</strong><span class="design-workbench__primary-note">{{ row?.['mainNote'] }}</span></article>
              <div class="design-workbench__secondary-stats">
                <article class="design-workbench__metric-chip"><span class="design-workbench__metric-label">数据模型</span><strong class="design-workbench__metric-value">{{ row?.['modelCount'] }}</strong></article>
                <article class="design-workbench__metric-chip"><span class="design-workbench__metric-label">关系连线</span><strong class="design-workbench__metric-value">{{ definitionLoading ? '读取中' : row?.['relationCount'] }}</strong></article>
              </div>
            </div>
          </div></template>
        </RendererDetail>
        <p v-if="workbenchError" role="alert">{{ workbenchError }}</p>
      </section>
      <p v-for="message in definitionMessages" :key="message" :class="{'definition-status': definitionNotice}" role="status">{{ message }}</p>
      <p v-for="message in treeMessages" :key="message" role="alert" data-tree-warning>{{ message }}</p>
      <RendererButton v-if="treeMessages.length" data-action="show-unplaced" @click="selectNode('unplaced')" label="查看未归类定义" />
      <div class="design-layout" :class="{'design-layout--directory': showDirectory}">
        <nav v-show="showDirectory" id="data-space-directory" aria-label="数据空间层次">
          <RendererTree v-if="navigationViewKey" :data-view-key="navigationViewKey" node-key="id" :current-key="findNode(selectedId)?.id ?? null"
            :tree-props="treeOptions" :on-node-click="selectTreeNode" :show-data-view-meta="false">
            <template #default="{ data }">
            <RendererButton :data-design-node="data.id" :title="data.label" :label="data.label" :disabled="definitionLoading" text
              :on-click="(row, event) => selectDirectoryNode(data.id, row, event)" />
            </template>
          </RendererTree>
        </nav>
        <section v-if="graphBinding" class="design-canvas" aria-label="关系画布">
          <RendererDetail v-if="workbenchKey" :data-view-key="workbenchKey" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
            <template #default="{row}"><div class="design-canvas-panel__header">
              <div class="design-canvas-panel__intro"><h3>关系画布</h3><p>拖拽模型编排关系，双击节点或连线进入详细配置。</p></div>
              <div class="design-canvas-panel__meta">
                <div class="design-canvas-panel__type-list"><template v-for="index in [0,1,2,3]" :key="index">
                  <article v-if="row?.[`type${index}`]" class="design-canvas-panel__type-chip"><span class="design-canvas-panel__type-chip-label">{{ row[`type${index}`] }}</span><strong>{{ row[`typeCount${index}`] }}</strong></article>
                </template></div>
                <div class="design-canvas-panel__legend" aria-label="模型节点图例">
                  <article v-for="item in graphLegendItems" :key="item.key" class="design-canvas-panel__legend-card" :class="`design-canvas-panel__legend-card--${item.key}`">
                    <span class="design-canvas-panel__legend-card-accent" /><div class="design-canvas-panel__legend-card-content">
                      <div class="design-canvas-panel__legend-card-head"><span class="design-canvas-panel__legend-card-type">节点风格</span><span class="design-canvas-panel__legend-card-badge">{{ item.badge }}</span></div>
                      <strong class="design-canvas-panel__legend-card-title">{{ item.label }}</strong><span class="design-canvas-panel__legend-card-note">{{ item.note }}</span>
                    </div>
                  </article>
                </div>
              </div>
            </div></template>
          </RendererDetail>
          <p v-if="apiMessage" role="status">{{ apiMessage }}</p>
          <details v-if="layoutState?.messages.length"><summary>{{ layoutState.messages.length }} 项模型布局提示</summary>
            <p v-for="message in layoutState.messages" :key="message" role="status">{{ message }}</p>
          </details>
          <p v-if="layoutState?.error" role="alert">{{ layoutState.error }}</p>
          <p v-if="layoutError" role="alert">{{ layoutError }}</p>
          <p v-if="layoutMessage" role="status">{{ layoutMessage }}</p>
          <p v-if="layoutState?.status === 'unknown'" role="alert">布局提交结果未知，请核验；不会自动重复提交。</p>
          <RendererSection v-if="layoutState?.rebuildAvailable || rebuildPreview" :data-view-key="graphBinding.nodes" title="布局重建" :grid-columns="1">
            <p v-if="!rebuildPreview">尚未保存布局。可根据正式模型和关系预览重建内容。</p>
            <RendererButton v-if="!rebuildPreview" data-action="prepare-layout-rebuild" label="预览重建内容"
              :disabled="busy || hasPending || parameterOpen || detailOpen" @click="rebuildLayout('prepare')" />
            <template v-if="rebuildPreview && rebuildEdgeViewKey">
              <p>{{ title }} · {{ targetId }}；模型 {{ rebuildPreview.modelCount }} 个，关系 {{ rebuildPreview.relationCount }} 条。</p>
              <p>仅重建布局，无法恢复原有自定义坐标和标签。模型、字段、关系、视图、级联及数据权限配置保持原样。</p>
              <RendererGraph data-layout-rebuild :data-view-key="graphBinding.nodes" :edge-data-view-key="rebuildEdgeViewKey"
                background-pattern="dots" node-appearance="card"
                label-field="Name" description-field="description" node-caption-field="Type" :node-caption-options="DataSpaceWorkbench.sourcePresentation"
                :node-badge-rules="modelBadgeRules" node-default-badge="普通模型" edge-source-field="source" edge-target-field="target"
                :node-positions="rebuildPreview.positions" style="height:420px" disabled />
              <RendererButton data-action="confirm-layout-rebuild" label="确认重建布局" :disabled="busy" @click="rebuildLayout('confirm')" />
              <RendererButton data-action="cancel-layout-rebuild" label="取消预览" :disabled="busy" @click="rebuildLayout('cancel')" />
            </template>
          </RendererSection>
          <details v-if="layoutPreview" open><summary>远端共享配置原文</summary>
            <pre>{{ layoutPreview.text === null ? '远端文件不存在' : layoutPreview.text }}</pre>
            <p>采用后放弃本地布局，刷新为刚预览的远端配置；已提交的服务器写入保持有效。</p>
            <RendererButton data-action="adopt-layout" label="放弃本地布局并采用远端" :disabled="busy" @click="layoutAction('adopt')" />
          </details>
          <RendererGraph ref="graph" :toolbar="graphToolbar" background-pattern="dots" node-appearance="card" :viewport-controls="false" :on-arrange="arrangeLayout" :data-view-key="graphBinding.nodes" :additional-node-sources="graphBinding.sources" v-bind="unboundEdgeViewKey ? {additionalEdgeDataViewKey: unboundEdgeViewKey} : {}" :edge-data-view-key="graphBinding.edges"
            label-field="Name" description-field="description" node-caption-field="Type" :node-caption-options="DataSpaceWorkbench.sourcePresentation"
            :node-badge-rules="modelBadgeRules" node-default-badge="普通模型" edge-source-field="parentTable" edge-target-field="childTable"
            :edge-node-keys="graphBinding.endpoints" :node-positions="graphBinding.positions" :current="graphCurrent"
            :connectable-keys="graphConnectKeys" :on-connect="connectGraph"
            :disabled="busy" :on-select="selectGraph" :draggable-keys="parameterOpen || definitionPending ? [] : layoutState?.draggableKeys ?? []" :on-node-move="moveLayout" />
        </section>
      </div>
            <RendererDialog v-if="selectedId === 'parameters' && parameterViewKey" v-model="parameterVisible" :data-view-key="parameterViewKey" data-member="currentRow"
              title="输入参数设置" width="min(860px, calc(100vw - 32px))" :grid-columns="1" append-to-body :close-on-click-modal="false"
              :close-on-press-escape="canCloseParameters" :show-close="canCloseParameters">
              <p v-if="parameterState.error" role="alert">{{ parameterState.error }}</p>
              <DataSpaceParametersEditor v-else-if="parameterOpen" :data-view-key="parameterViewKey"
                :disabled="!parameterState.writable || busy || parameterState.status !== 'idle'"
                :on-editing-change="value => parameterRowEditing = value" />
              <p v-if="actionError" role="alert">{{ actionError }}</p>
              <p v-if="parameterState.status === 'unknown'" role="alert">提交结果未知，请核验后再编辑；不会自动重复提交。</p>
              <p v-else-if="parameterState.status === 'readback'" role="alert">回读尚未确认，请重新核验。若存在本地新修改，可明确放弃后核验。</p>
              <p v-else-if="parameterState.status === 'unsubmitted'" role="alert">修改尚未提交，请先处理本地修改。</p>
              <details class="references"><summary>参数引用检查</summary>
                <p v-if="inspection.error" role="alert">{{ inspection.error }}</p>
                <template v-if="inspection.result">
                  <p>{{ inspection.result.complete ? '当前可检查的配置已完整读取' : '检查不完整' }}；声明存在不代表调用时已提供值。</p>
                  <ul><li v-for="issue in inspection.result.issues" :key="issue">{{ issue }}</li></ul>
                  <ul><li v-for="reference in inspection.result.references" :key="`${reference.kind}:${reference.recordId}:${reference.path}`">
                    {{ reference.parameterName }} · {{ reference.modelId }} · {{ reference.path }} · {{ reference.declared ? '已声明' : '未声明' }}
                  </li></ul>
                </template>
              </details>
              <template #footer>
                <div class="parameter-dialog-footer">
                <RendererButton data-action="close-parameters" :disabled="!canCloseParameters" @click="closeParameters" label="取消" />
                <RendererButton button-type="primary" data-action="save-parameters" :disabled="busy || layoutPending || parameterRowEditing || !parameterState.writable || parameterState.status !== 'idle'"
                  @click="saveParameters" label="确定" />
                <RendererButton v-if="parameterState.status !== 'idle'" data-action="verify-parameters" :disabled="busy"
                  @click="verifyParameters" :label="parameterState.status === 'unsubmitted' ? '放弃本地修改并重新读取' : parameterState.status === 'unknown' ? '核验提交结果' : parameterState.status === 'readback' && parameterState.pending ? '放弃本地新修改并核验' : '重新核验'" />
                </div>
              </template>
            </RendererDialog>
      <RendererDialog v-if="detailOpen" v-model="definitionVisible" :data-view-key="parameterViewKey" data-member="currentRow"
        :title="selected?.table === 'DataResourceRelationDefinition' ? '节点关系设置' : selected?.label || '空间定义'" width="min(1280px, calc(100vw - 32px))" :grid-columns="1"
        :close-disabled="!canCloseDefinition" :close-on-click-modal="false">
        <section class="design-detail" aria-label="当前定义">
          <p v-if="error" role="alert">{{ error }}</p>
          <template v-if="!graphRemovalOnly">
          <h2 v-show="!viewContext && selected?.table !== 'DataResourceRelationDefinition'">{{ selected?.label || '空间定义' }}</h2>
          <template v-if="unboundEdgeSelectedId">
            <p>先配置连线两端模型及其数据视图，再设置模型关系。当前连线仅保存设计意图。</p>
            <RendererButton data-action="configure-edge-source" label="配置父模型" @click="selectEdgeModel('source')" />
            <RendererButton data-action="configure-edge-target" label="配置子模型" @click="selectEdgeModel('target')" />
            <RendererButton data-action="configure-pending-edge" label="配置模型关系" @click="openPendingEdge(unboundEdgeSelectedId)" />
          </template>
          <template v-else-if="unboundSelectedId && unboundViewKey">
            <RendererTabs :data-view-key="unboundViewKey" data-member="currentRow" model-value="source">
              <RendererTabPane :index="0" name="source" label="1 模型">
                <p>选择模型来源后自动替换</p>
                <DataSpaceModelSource workspace-actions confirm-on-selection :session="session" :revision="revision" :disabled="busy || layoutState?.staged || arrayEditorPending"
                  @changed="changed" @pending="modelCreatePending = $event" @created="selectCreatedModel" />
                <DataSpaceArrayCreate :session="session" :revision="revision" :disabled="busy || layoutState?.staged || modelCreatePending"
                  @changed="changed" @pending="arrayEditorPending = $event" @created="selectCreatedModel" />
              </RendererTabPane>
              <RendererTabPane :index="1" name="process" label="2 数据处理" disabled />
              <RendererTabPane :index="2" name="views" label="数据视图" disabled />
            </RendererTabs>
          </template>
          <template v-else-if="selectedId === 'models'">
            <RendererButton v-if="modelViewKey" :data-view-key="modelViewKey" data-action="add-directory-model" label="新增模型"
              :disabled="definitionPending || parameterOpen || !layoutState?.editable" @click="addModelNode" />
            <RendererButton v-for="resource in availableFileResources" :key="resource.resourceId" v-if="fileBindingKey"
              :data-view-key="fileBindingKey" :data-action="`add-file-resource-${resource.resourceId}`"
              :label="`新增 ${resource.label}`" :disabled="busy || hasPending || definitionPending || parameterOpen || !layoutState?.editable"
              @click="addFileResourceBinding(resource)" />
          </template>
          <template v-else>
            <p v-if="selected?.description">{{ selected.description }}</p>
            <p v-if="selected?.unplacedReason" role="alert" data-unplaced-reason>{{ selected.unplacedReason }} 保留原记录；确认身份、数据权限和归属前仅查看，不自动重挂或删除。</p>
            <template v-if="!selected?.unplacedReason">
            <template v-if="viewContext && modelViewKey">
              <RendererDialog v-model="modelPreviewOpen" :data-view-key="modelViewKey" title="数据预览"
                width="92%" top="4vh" :grid-columns="1" append-to-body destroy-on-close :close-on-click-modal="false">
                <DataSpaceQueryPreview v-if="modelPreviewOpen" :key="`${targetId}:${viewContext.modelId}`" :session="session"
                  :model-id="viewContext.modelId" :model-name="viewContext.modelName" @close="modelPreviewOpen = false" />
              </RendererDialog>
            </template>
            <RendererTabs v-if="viewContext" :key="viewContext.modelId" v-model="activeModelSection" class="node-panel-tabs"
              :data-view-key="modelViewKey" data-member="currentRow" :toolbar="modelToolbar" toolbar-placement="header">
              <RendererTabPane :index="0" name="source" label="1 模型结构" lazy :disabled="processEditor?.interactionLocked === true">
                <RendererSection v-if="modelViewKey" :data-view-key="modelViewKey" data-member="currentRow" title="模型与来源" :bordered="false" :grid-columns="1" class="model-structure-head">
                  <DataSpaceModelRename :key="viewContext.modelId" workspace-actions :session="session" :model-id="viewContext.modelId" :revision="revision"
                    :disabled="busy || arrayEditorPending || computedConfigPending || layoutPending || viewEditorPending || fieldEditorPending || fieldCreatePending || modelRemovalPending || modelEditorPending || modelSourcePending || dataProcessPending || modelRequestPending"
                    @changed="changed" @pending="modelRenamePending = $event" />
                  <div v-if="sourceLabelParts.name" class="meta-source">
                    <span>绑定源: </span>
                    <DisplayText v-if="sourceLabelParts.database" :data-view-key="modelViewKey" data-member="currentRow" data-field="DbName" placeholder="" suffix="." />
                    <DisplayText :data-view-key="modelViewKey" data-member="currentRow" data-field="MetaName" placeholder="" />
                    <DisplayText v-if="sourceLabelParts.type" :data-view-key="modelViewKey" data-member="currentRow" data-field="Type" placeholder="" prefix=" (" suffix=")" />
                  </div>
                  <div class="meta-actions">
                    <DataSpaceModelSource workspace-actions :session="session" :model-id="viewContext.modelId" :revision="revision"
                      :disabled="busy || layoutPending || viewEditorPending || fieldEditorPending || fieldCreatePending || modelRemovalPending || modelConfigPending && !modelSourcePending"
                      @changed="changed" @pending="modelSourcePending = $event" />
                    <DataSpaceArrayCreate :session="session" :revision="revision" :disabled="busy || layoutPending || hasPending && !arrayEditorPending"
                      @changed="changed" @pending="arrayEditorPending = $event" @created="selectCreatedModel" />
                    <DataSpaceArrayEditor :key="`array:${viewContext.modelId}`" :session="session" :model-id="viewContext.modelId" :revision="revision"
                      :disabled="busy || layoutPending || hasPending && !arrayEditorPending" @changed="changed" @pending="arrayEditorPending = $event" />
                  </div>
                </RendererSection>
                <RendererSection :data-view-key="modelViewKey" title="本地计算字段" collapsible default-collapsed lazy data-local-computed :grid-columns="1">
                  <DataSpaceTableConfiguration ref="computedEditor" :key="`computed:${viewContext.modelId}`" section="columns" workspace-actions
                    :session="session" :model-id="viewContext.modelId" :revision="revision"
                    :disabled="busy || arrayEditorPending || layoutPending || viewEditorPending || fieldCreatePending || fieldEditorPending || modelEditorPending || modelSourcePending || modelRemovalPending || modelRenamePending || dataProcessPending"
                    @changed="changed" @pending="computedConfigPending = $event" />
                </RendererSection>
                <DataSpaceModelEditor ref="modelEditor" workspace-actions :session="session" :model-id="viewContext.modelId" :revision="revision"
                  :disabled="busy || arrayEditorPending || workspaceBusy || computedConfigPending || layoutPending || viewEditorPending || fieldCreatePending || modelSourcePending || modelRemovalPending || modelRenamePending || dataProcessPending || modelRequestPending"
                  @changed="changed" @pending="modelEditorPending = $event" />
              </RendererTabPane>
              <RendererTabPane :index="1" name="request" label="2 请求方案" lazy :disabled="processEditor?.interactionLocked === true">
                <DataSpaceModelRequest ref="modelRequestEditor" workspace-actions :session="session" :model-id="viewContext.modelId" :revision="revision"
                  :disabled="busy || arrayEditorPending || workspaceBusy || computedConfigPending || layoutPending || viewEditorPending || fieldCreatePending || modelSourcePending || modelRemovalPending || modelRenamePending || dataProcessPending || modelEditorPending"
                  @changed="changed" @pending="modelRequestPending = $event" />
              </RendererTabPane>
              <RendererTabPane :index="2" name="fields" label="3 字段呈现" lazy :disabled="processEditor?.interactionLocked === true">
                <DataSpaceModelFields ref="metaFieldsEditor" workspace-actions :key="viewContext.modelId" :session="session" :model-id="viewContext.modelId"
                  :revision="revision" :disabled="busy || arrayEditorPending || workspaceBusy || computedConfigPending || layoutPending || viewEditorPending || modelRenamePending || dataProcessPending || modelSourcePending || modelRemovalPending || fieldCreatePending || !!activeFieldRemovalId || modelRequestPending"
                  :create-disabled="busy || computedConfigPending || layoutPending || viewEditorPending || modelRenamePending || arrayEditorPending || dataProcessPending || modelRequestPending
                    || modelSourcePending || modelRemovalPending || workspaceBusy || metaFieldsEditor?.interactionLocked === true || modelEditor?.dialogOpen === true"
                  @changed="changed" @pending="fieldEditorPending = $event" @create-pending="fieldCreatePending = $event"
                  @remove="beginFieldRemoval($event, 'modelFields')" />
              </RendererTabPane>
              <RendererTabPane :index="3" name="dataProcess" label="4 数据处理" lazy>
                <DataSpaceTableConfiguration ref="processEditor" workspace-actions :key="viewContext.modelId" :session="session" :model-id="viewContext.modelId"
                  :revision="revision" :disabled="busy || computedConfigPending || layoutPending || (viewEditorPending && !dataProcessPending) || modelEditorPending || modelRenamePending || modelSourcePending || modelRemovalPending || fieldEditorPending || fieldCreatePending"
                  @changed="changed" @pending="dataProcessPending = $event" />
              </RendererTabPane>
              <RendererTabPane :index="4" name="views" label="5 数据视图" :disabled="processEditor?.interactionLocked === true">
                <DataSpaceViewEditor :session="session" :model-id="viewContext.modelId" :model-name="viewContext.modelName"
                  :row-key="viewContext.rowKey" :revision="revision" :disabled="busy || layoutPending || modelConfigPending || fieldEditorPending || fieldCreatePending || modelSourcePending || modelRemovalPending"
                  @changed="changed" @pending="viewEditorPending = $event" @select="selectView" />
              </RendererTabPane>
            </RendererTabs>
            <template v-else-if="fileContext && fileBindingKey">
            <RendererTabs :key="fileContext.tableName" v-model="activeFileSection" :data-view-key="fileBindingKey" data-member="currentRow">
              <RendererTabPane :index="0" name="source" label="1 模型" :disabled="viewEditorPending || fileFieldEditing" lazy>
                <p>文件模型 {{ fileContext.tableName }} · {{ fileContext.resourceId }}。字段来自此资源的原生 columns 配置。</p>
                <RendererForm :data-view-key="fileBindingKey" context-data-member="currentRow" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
                  <FieldJson :data-view-key="fileBindingKey" data-member="currentRow" field="configuration" label="模型与字段配置"
                    value-format="native" mode="tree" :readonly="busy || fileDefinitionStatus !== 'idle'" :height="400" />
                </RendererForm>

              </RendererTabPane>
              <RendererTabPane :index="1" name="fields" label="字段" :disabled="viewEditorPending" lazy>
                <RendererForm :data-view-key="fileBindingKey" context-data-member="currentRow" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
                  <FieldJson :data-view-key="fileBindingKey" data-member="currentRow" field="configuration" label="字段配置"
                    value-format="native" :value-path="['columns']" mode="rows" :children="fileFieldChildren" reorderable
                    :on-editing-change="value => fileFieldEditing = value" :readonly="busy || fileDefinitionStatus !== 'idle'" :height="400" />
                </RendererForm>
              </RendererTabPane>
              <RendererTabPane :index="2" name="views" label="数据视图" :disabled="fileBindingDirty || fileFieldEditing">
                <DataSpaceViewEditor ref="fileViewEditor" :session="session" :file-resource="fileContext" :row-key="fileContext.rowKey" :revision="revision"
                  :disabled="busy || layoutPending" @changed="changed" @pending="viewEditorPending = $event" @select="selectView" />
              </RendererTabPane>
            </RendererTabs>
            <template v-if="activeFileSection !== 'views'">
                <RendererButton data-action="save-file-model" :disabled="busy || fileFieldEditing || (!fileModelCanVerify && (!fileBindingDirty || fileDefinitionStatus !== 'idle'))" :label="fileModelCanVerify ? '核验文件提交' : '保存模型配置'" @click="saveFileModel" />
                <RendererButton data-action="discard-file-model" :disabled="busy || fileFieldEditing || !fileBindingDirty || fileDefinitionStatus !== 'idle'" label="取消未提交修改" @click="discardFileModel" />
            </template>
            </template>
            <DataSpaceSourceInputEditor v-else-if="sourceFieldId" :key="sourceFieldId" :session="session" :field-id="sourceFieldId"
              :revision="revision" :disabled="busy || layoutPending" @changed="changed" @pending="sourceEditorPending = $event" />
            <template v-else-if="fieldModelId">
              <DataSpaceFieldCreate :key="fieldModelId" :session="session" :model-id="fieldModelId" :revision="revision" :disabled="busy || layoutPending || fieldEditorPending"
                @changed="changed" @pending="fieldCreatePending = $event" />
              <DataSpaceModelFields v-if="!fieldCreatePending && !activeFieldRemovalId" :key="selectedId" :session="session" :model-id="fieldModelId"
                :revision="revision" :disabled="busy || layoutPending" @changed="changed" @pending="fieldEditorPending = $event" @remove="beginFieldRemoval($event, 'modelFields')" />
            </template>
            <DataSpaceFieldEditor v-else-if="fieldEditorId" :key="dataFieldId || selectedId" :session="session" :field-id="fieldEditorId"
              :revision="revision" :disabled="busy || layoutPending" @changed="changed" @pending="fieldEditorPending = $event" @remove="beginFieldRemoval" />
            <DataSpaceRelationEditor v-else-if="selectedId === 'relations' || selectedId === 'native-relations' || selected?.table === 'DataResourceRelationDefinition'" ref="relationEditor"
              :session="session" :row-key="selected?.table === 'DataResourceRelationDefinition' ? selected.rowKey : undefined"
              :revision="revision" :disabled="busy || layoutPending" @changed="changed" @pending="relationEditorPending = $event" @select="selectRelation" />
            <DataSpaceCascadeEditor v-else-if="selectedId === 'cascades' || selected?.table === 'DataViewCascadeDefinition'"
              :session="session" :row-key="selected?.table === 'DataViewCascadeDefinition' ? selected.rowKey : undefined"
              :revision="revision" :disabled="busy || layoutPending" @changed="changed" @pending="cascadeEditorPending = $event" @select="selectCascade" />
            <p v-else-if="!detail.length">在左侧选择具体定义查看，或选择模型、数据视图、原生关系、数据级联和输入参数进行维护。</p>
            </template>
          </template>
            <details v-if="detail.length && selected?.table !== 'DataResourceRelationDefinition' && (!viewContext || viewContext.rowKey !== undefined)" :open="!viewContext && !sourceFieldId && !dataFieldId && selected?.table !== 'DataViewCascadeDefinition'">
              <summary>定义详情</summary>
              <dl data-definition-detail>
                <template v-for="field in detail" :key="field.name"><dt>{{ field.name }}</dt><dd>{{ field.value }}</dd></template>
              </dl>
            </details>
          </template>
          <DataSpaceModelRemoval v-if="removalModelId" ref="modelRemovalEditor" :key="`remove:${removalModelId}`" :session="session" :model-id="removalModelId" :revision="revision"
            :disabled="busy || layoutPending || viewEditorPending || fieldEditorPending || fieldCreatePending || modelConfigPending || modelSourcePending || !!activeFieldRemovalId" @changed="changed" @begin="beginModelRemoval" @ended="endModelRemoval" />
          <DataSpaceFieldRemoval v-if="activeFieldRemovalId" :key="`remove-field:${activeFieldRemovalId}`" :session="session" :field-id="activeFieldRemovalId"
            :field-view-id="activeFieldRemovalViewId" :revision="revision" @changed="changed" @ended="endFieldRemoval" />
        </section>
        <template #footer>
          <RendererButton data-action="close-definition" label="关闭配置"
            :disabled="!canCloseDefinition" @click="closeDefinition" />
        </template>
      </RendererDialog>
    </template>
    </template>
  </main>
</template>

<script setup lang="ts">
import {nextTick, onBeforeUnmount, ref, watch} from 'vue'
import DataSpaceArrayEditor from './node-panel/DataSpaceArrayEditor.vue'
import {NativePageRuntimeSession, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/resources/application/catalog-scenario-identity'
import * as SparkComponent from '@spark-appworks/spark-component'
import type {DataSet} from '@spark-appworks/spark-data'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'
import {loadLowcodeRuntimeScenario, readLowcodeExecutionProject} from '@/platform-adapters/data-space/runtime'
import {BlueprintWorkspaceDataView, isBlueprintViewAttachedToRuntime} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import DataSpaceParametersEditor from '../parameters/DataSpaceParametersEditor.vue'
import DataSpaceViewEditor from '../views/DataSpaceViewEditor.vue'
import DataSpaceQueryPreview from '../views/preview/DataSpaceQueryPreview.vue'
import ScenarioHistoryPanel from './ScenarioHistoryPanel.vue'
import DataSpaceSourceInputEditor from '../source-input/DataSpaceSourceInputEditor.vue'
import DataSpaceFieldEditor from './node-panel/fields/DataSpaceFieldEditor.vue'
import DataSpaceModelFields from './node-panel/fields/DataSpaceModelFields.vue'
import DataSpaceTableConfiguration from './node-panel/configuration/DataSpaceTableConfiguration.vue'
import {DataSpaceWorkbench} from '../workbench/data-space-workbench'
import DataSpaceModelRename from '../model/rename/DataSpaceModelRename.vue'
import DataSpaceFieldCreate from './node-panel/fields/DataSpaceFieldCreate.vue'
import DataSpaceFieldRemoval from './node-panel/fields/DataSpaceFieldRemoval.vue'
import DataSpaceModelEditor from './node-panel/data-set-design-node-panel.vue'
import DataSpaceModelRequest from './node-panel/DataSpaceModelRequest.vue'
import DataSpaceModelSource from '../model/source/DataSpaceModelSource.vue'
import DataSpaceArrayCreate from './node-panel/DataSpaceArrayCreate.vue'
import DataSpaceModelRemoval from '../model/removal/DataSpaceModelRemoval.vue'
import DataSpaceRelationEditor from './edge-panel/data-set-design-edge-panel.vue'
import DataSpaceCascadeEditor from './cascades/DataSpaceCascadeEditor.vue'
import {DataSpaceLayoutEdit} from '../graph/data-space-layout-edit'
import {useDataSetDesignFileModel} from './use-data-set-design-file-model'
import {useDataSetDesignGraph} from './use-data-set-design-graph'
import {useDataSetDesignHierarchy} from './use-data-set-design-hierarchy'
import {useDataSetDesignHistory} from './use-data-set-design-history'
import {useDataSetDesignLayout} from './use-data-set-design-layout'
import {useDataSetDesignModelWorkspace} from './use-data-set-design-model-workspace'
import {useDataSetDesignParameters} from './use-data-set-design-parameters'
import {useDataSetDesignPending} from './use-data-set-design-pending'
import {useDataSetDesignSelection} from './use-data-set-design-selection'
import {useDataSetDesignState} from './use-data-set-design-state'

type RGraphProps = SparkComponent.RGraphProps
const {PAGE_RUNTIME, DisplayAlert, DisplayText, FieldJson, RendererForm, RendererButton, RendererTree, RendererGraph, RendererSection, RendererTabs, RendererTabPane, RendererDialog, RendererDetail, useSparkComponent, consumeRequiredPageService} = SparkComponent
/** 唯一被设计空间 ID 由宿主（数据空间目录对话框）传入；页面不读路由参数，也不接受第二个空间身份。 */
const props = defineProps<{targetId: string}>()
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'data-space-design'})
const pageService = consumeRequiredPageService(sparkConsume, 'data-space-design')
const runtimeSession = new NativePageRuntimeSession({
  // 导航 DataView 接管完成后再提供；释放时由会话撤销。
  provide: () => undefined,
  remove: () => sparkRemove(PAGE_RUNTIME),
})
let blueprintDataSet: DataSet | undefined
let blueprintWorkspace: BlueprintWorkspaceDataView | undefined
let generation = 0
let active = true
let unsubscribe: (() => void) | undefined
const state = useDataSetDesignState({targetId: () => props.targetId, isActive: () => active, currentGeneration: () => generation})
const {
  session, historyDocument, historyOpen, historyPending, loading, definitionLoading, workspaceLoading, busy, error, gateStatus, actionError, actionMessage, apiMessage, selectedId, graphRemovalOnly, treeOptions, navigationView, navigationViewKey, revision, showDirectory, workbench, workbenchError, workbenchKey, layoutEdit, layoutError, layoutMessage, layoutPreview, viewEditorPending, sourceEditorPending, fieldEditorPending, fieldCreatePending, modelEditorPending, modelRequestPending, computedConfigPending, modelRenamePending, dataProcessPending, arrayEditorPending, modelConfigPending, modelCreatePending, modelSourcePending, activeFieldRemovalId, activeFieldRemovalViewId, removalMessage, modelRemovalPending, relationEditorPending, cascadeEditorPending, parameterOpen, parameterRowEditing, modelPreviewOpen, detailOpen, targetId, readError, changed, fileBindingDirty, activeFileSection, fileFieldEditing
} = state
const modelRemovalEditor = ref<InstanceType<typeof DataSpaceModelRemoval>>()
const relationEditor = ref<InstanceType<typeof DataSpaceRelationEditor>>()
const graph = ref<InstanceType<typeof RendererGraph>>()
const fileViewEditor = ref<InstanceType<typeof DataSpaceViewEditor>>()
const modelRequestEditor = ref<InstanceType<typeof DataSpaceModelRequest>>()
const metaFieldsEditor = ref<InstanceType<typeof DataSpaceModelFields>>()
const modelEditor = ref<InstanceType<typeof DataSpaceModelEditor>>()
const processEditor = ref<InstanceType<typeof DataSpaceTableConfiguration>>()
const computedEditor = ref<InstanceType<typeof DataSpaceTableConfiguration>>()
const modelBadgeRules: NonNullable<RGraphProps['nodeBadgeRules']> = [
  ...[1, '1', true].map(value => ({field: 'IsBusinessMain', value, label: '主业务', tone: 'danger' as const})),
  ...[1, '1', true].map(value => ({field: 'IsBusiness', value, label: '业务模型', tone: 'primary' as const})),
]
const graphLegendItems = [
  {key: 'main', badge: '主业务', label: '主业务模型', note: '画布主线，优先关注核心业务表'},
  {key: 'business', badge: '业务层', label: '业务模型', note: '围绕主业务扩展关系和字段语义'},
  {key: 'default', badge: '基础层', label: '普通模型', note: '承载通用来源和补充信息'},
]
const history = useDataSetDesignHistory({state})
const {
  historyView, historyDraftDirty, historyCanCreate, restoreHistoryDraft, saveHistoryDraft, undoHistoryDraft, redoHistoryDraft
} = history
const hierarchy = useDataSetDesignHierarchy({state})
const {
  title, treeMessages, findNode, definitionMessages, definitionNotice
} = hierarchy
const pending = useDataSetDesignPending({state, history})
const {
  isPending, hasPending, definitionPending
} = pending
const layout = useDataSetDesignLayout({state, pending})
const {
  layoutState, layoutPending, unboundViewKey, unboundEdgeViewKey, unboundEdgeSelectedId, unboundSelectedId, rebuildPreview, rebuildEdgeViewKey, addModelNode, moveLayout, arrangeLayout, layoutAction, rebuildLayout, selectCreatedModel
} = layout
const selection = useDataSetDesignSelection({state, hierarchy, pending, layout})
const {
  selectTreeNode, closeDefinition, selectDirectoryNode, selectNode, selected, canCloseDefinition, definitionVisible
} = selection
const parameters = useDataSetDesignParameters({state, pending})
const {
  canCloseParameters, parameterVisible, parameterViewKey, runtimePlanLabels, runtimePlanState, parameterState, inspection, resumeRuntimeDataSetPlan, saveParameters, verifyParameters, closeParameters
} = parameters
const fileModel = useDataSetDesignFileModel({state, hierarchy, pending, selection})
const {
  fileContext, fileBindingKey, availableFileResources, fileDefinitionStatus, fileModelCanVerify, fileFieldChildren, addFileResourceBinding, saveFileModel, discardFileModel
} = fileModel
const workspace = useDataSetDesignModelWorkspace({state, hierarchy, pending, selection, fileModel,
  editors: {modelRequestEditor, metaFieldsEditor, modelEditor, processEditor, computedEditor}})
const {
  sourceFieldId, dataFieldId, fieldModelId, fieldEditorId, viewContext, modelViewKey, sourceLabelParts, activeModelSection, modelToolbar, removalModelId, beginModelRemoval, beginFieldRemoval, endFieldRemoval, endModelRemoval, selectView, selectRelation, selectCascade, detail, workspaceBusy
} = workspace
const graphCluster = useDataSetDesignGraph({state, hierarchy, pending, layout, selection, fileModel, parameters,
  editors: {graph, fileViewEditor, modelRemovalEditor, relationEditor}, load, copyText: text => pageService.copyText(text)})
const {
  graphBinding, graphToolbar, graphCurrent, graphConnectKeys, connectGraph, selectGraph, selectEdgeModel, openPendingEdge
} = graphCluster
defineExpose({hasPending})
useSystemPageDirtySource({get isDirty() {return isPending() || runtimePlanState.value.status !== 'idle'}})

async function load(): Promise<void> {
  if (session.value && (isPending() || parameterOpen.value || runtimePlanState.value.status !== 'idle')) {
    error.value = '请先保存或明确处理本地修改和待核验提交，并关闭输入参数窗口'
    return
  }
  const ownGeneration = ++generation
  definitionLoading.value = false
  workspaceLoading.value = false; busy.value = false
  unsubscribe?.(); unsubscribe = undefined
  layoutEdit.value?.dispose(); layoutEdit.value = undefined
  historyDocument.value?.dispose(); historyDocument.value = null
  historyOpen.value = false; historyPending.value = false
  layoutError.value = ''; layoutMessage.value = ''; layoutPreview.value = undefined
  runtimeSession.dispose()
  blueprintWorkspace?.dispose(); blueprintWorkspace = undefined
  if (blueprintDataSet && !blueprintDataSet.destroyed) blueprintDataSet.destroy()
  blueprintDataSet = undefined
  session.value?.dispose(); session.value = null; navigationView.value = undefined; workbench.value = undefined; workbenchError.value = ''
  error.value = ''; actionError.value = ''; actionMessage.value = ''; apiMessage.value = ''; selectedId.value = 'space'; detailOpen.value = false
  const id = props.targetId
  if (typeof id !== 'string' || !id || id.trim() !== id || id === '.' || id === '..' || /[\\/%@#\u0000-\u001f\u007f]/.test(id)) {
    loading.value = false; error.value = '目标数据空间 ID 无效，请从数据空间目录重新打开设计'; return
  }
  loading.value = true
  try {
    const execution = readLowcodeExecutionProject()
    const projectId = execution.projectId
    const blueprintGeneration = ownGeneration
    const assertBlueprintCurrent = (): void => {
      if (!active || generation !== blueprintGeneration || props.targetId !== id) throw new Error('蓝图 DataView 项目作用域已失效')
      execution.assertCurrent()
    }
    const catalog = await loadLowcodeRuntimeScenario({projectId, scenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY})
    try {assertBlueprintCurrent()} catch (cause) {catalog.destroy(); throw cause}
    blueprintDataSet = catalog
    blueprintWorkspace = new BlueprintWorkspaceDataView(blueprintDataSet, projectId, assertBlueprintCurrent)
    await blueprintWorkspace.loadProjectTree()
    assertBlueprintCurrent()
    const opened = await openLowcodeDataSpaceDesignSession(id, {blueprintTreeProjection: () => {
      assertBlueprintCurrent()
      const runtime = runtimeSession.runtime
      const owner = blueprintWorkspace
      const dataSet = blueprintDataSet
      if (!runtime || !owner || !dataSet || runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY) !== dataSet
        || !isBlueprintViewAttachedToRuntime(runtime, LOWCODE_APPLICATION_CATALOG_FORM_KEY, owner)) throw new Error('PROJECT_TOOL_CATALOG_OWNER: 原导航 DataView 尚未由当前页面 PageRuntime 接管')
      return owner.treeProjection()
    }})
    if (!active || generation !== ownGeneration) {opened.dispose(); return}
    // 页面后续创建的控件输入和投影视图各自响应绑定；不将其变化回灌整个空间。
    // 保留正式表实例身份，其按需创建的命名视图仍属于本次元数据定义。
    const definitionTables = new Set(Object.values(opened.metadataDataSet.tables))
    try {
      assertBlueprintCurrent()
      if (opened.targetId !== id) throw new Error('设计会话目标与目录选择不符')
      const scenarioId = opened.metadataDataSet.scenarioId
      if (!scenarioId) throw new Error('元数据空间缺少正式场景身份')
      const runtime = runtimeSession.acquire({pageId: '/features/data-platform/data-set-management/design/ui/data-set-design-page', scenarioIds: [LOWCODE_APPLICATION_CATALOG_FORM_KEY, scenarioId], targetId: id,
        loadScenario: async requestedScenarioId => {
          if (requestedScenarioId === LOWCODE_APPLICATION_CATALOG_FORM_KEY) return catalog
          if (requestedScenarioId === scenarioId) return opened.metadataDataSet
          throw new Error(`数据空间设计 PageRuntime 未声明场景 ${requestedScenarioId}`)
        }})
      await runtime.load()
      if (!active || generation !== ownGeneration || !runtimeSession.isCurrent(runtime)) {opened.dispose(); return}
      assertBlueprintCurrent()
      if (!blueprintWorkspace || !isBlueprintViewAttachedToRuntime(runtime, LOWCODE_APPLICATION_CATALOG_FORM_KEY, blueprintWorkspace)) {
        throw new Error('PROJECT_TOOL_CATALOG_OWNER: PageRuntime 未接管原导航 DataView')
      }
      sparkProvide(PAGE_RUNTIME, runtime)
    } catch (cause) {
      // 旧调用失败时，新目标可能已占用同一个运行时会话。
      if (active && generation === ownGeneration) runtimeSession.dispose()
      opened.dispose()
      throw cause
    }
    const navigation = opened.metadataDataSet.addTable(`DesignNavigation_${crypto.randomUUID().replaceAll('-', '')}`,
      ['id', 'label', 'parentId'].map(name => ({name, type: 'string', isPrimaryKey: name === 'id'})))
    navigation.resourceType = 'static-data'
    navigationView.value = navigation.getOrCreateView('default')
    navigationView.value.configure({treeConfig: {idField: 'id', parentIdField: 'parentId', textField: 'label', treeMode: 'flat'}})
    session.value = opened
    workbench.value = new DataSpaceWorkbench(opened.metadataDataSet, opened.targetId)
    loading.value = false; definitionLoading.value = true; changed()
    await nextTick()
    assertBlueprintCurrent()
    try {await opened.loadGraphRelations()} catch (cause) {
      if (!active || generation !== ownGeneration) return
      error.value = readError(cause)
    }
    if (!active || generation !== ownGeneration) return
    assertBlueprintCurrent()
    definitionLoading.value = false; changed()
    const layout = new DataSpaceLayoutEdit(opened)
    layoutEdit.value = layout
    try {await layout.initialize()} catch (cause) {
      if (active && generation === ownGeneration) layoutError.value = readError(cause)
    }
    if (!active || generation !== ownGeneration) {layout.dispose(); return}
    assertBlueprintCurrent()
    const metadataChanged = (tableName: string): void => {
      const table = opened.metadataDataSet.getTable(tableName)
      if (session.value === opened && table && definitionTables.has(table)) changed()
    }
    unsubscribe = opened.metadataDataSet.onAnyViewChange({rowsChanged: metadataChanged, editingChanged: metadataChanged,
      editingFieldChanged: metadataChanged, editingDiscarded: metadataChanged, requestStateChanged: metadataChanged})
    changed()
  } catch (cause) {
    if (active && generation === ownGeneration) {
      error.value = readError(cause)
      if (session.value && (isPending() || parameterOpen.value || runtimePlanState.value.status !== 'idle')) return
      runtimeSession.dispose()
      layoutEdit.value?.dispose(); layoutEdit.value = undefined
      navigationView.value = undefined; workbench.value = undefined
      session.value?.dispose(); session.value = null
      blueprintWorkspace?.dispose(); blueprintWorkspace = undefined
      if (blueprintDataSet && !blueprintDataSet.destroyed) blueprintDataSet.destroy()
      blueprintDataSet = undefined
    }
  }
  finally {if (active && generation === ownGeneration) {loading.value = false; definitionLoading.value = false}}
}
watch(() => props.targetId, () => {void load()}, {immediate: true})
onBeforeUnmount(() => {
  active = false; generation++; unsubscribe?.()
  historyDocument.value?.dispose(); historyDocument.value = null
  layoutEdit.value?.dispose()
  runtimeSession.dispose()
  blueprintWorkspace?.dispose(); blueprintWorkspace = undefined
  if (blueprintDataSet && !blueprintDataSet.destroyed) blueprintDataSet.destroy()
  blueprintDataSet = undefined
  session.value?.dispose(); session.value = null
})
</script>

<style scoped src="./data-set-design-page.css"></style>
<style scoped>
.data-space-design-page {
  --spark-primary:color-mix(in srgb, var(--el-color-primary) 50%, var(--el-text-color-primary));
  --spark-primary-hover:var(--spark-primary); --spark-primary-weak:var(--el-color-primary-light-9);
  --spark-danger:color-mix(in srgb, var(--el-color-danger) 50%, var(--el-text-color-primary)); --spark-danger-weak:var(--el-color-danger-light-9);
  --spark-bg-page:var(--el-bg-color); --spark-bg-soft:var(--el-fill-color-lighter); --spark-text-primary:var(--el-text-color-primary);
  --spark-text-regular:var(--el-text-color-regular); --spark-text-secondary:var(--el-text-color-secondary);
  --spark-radius-lg:12px; --spark-radius-md:8px; --spark-radius-pill:999px;
  --spark-space-1:4px; --spark-space-2:8px; --spark-space-3:12px; --spark-space-4:16px;
  --spark-font-size-xs:11px; --spark-font-size-sm:12px; --spark-font-size-base:14px; --spark-font-size-lg:16px; --spark-font-size-xl:18px;
  padding:0; min-width:0; height:100%; box-sizing:border-box; overflow:auto; color:var(--el-text-color-primary);
}
header {display: flex; justify-content: space-between; align-items: center; gap: 1rem; border-bottom: 1px solid var(--el-border-color); margin-bottom: 1rem;}
h1 {font-size: 1.35rem; margin: 0;} h2 {font-size: 1.15rem; margin-top: 0; overflow-wrap: anywhere;}
header p {color: var(--el-text-color-secondary); word-break: break-all;}
.design-workbench {margin-bottom:12px;}
.design-layout {display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.25rem;}
.design-layout--directory {grid-template-columns: minmax(13rem, 20%) minmax(0, 1fr);}
nav {border-right: 1px solid var(--el-border-color); padding-right: 1rem; overflow: auto; max-height: calc(100vh - 16rem);}
.design-canvas {min-width:0; min-height:560px; display:flex; flex-direction:column; gap:10px;}
.design-canvas > .renderer-graph {height:calc(100vh - 340px); min-height:460px;}
.design-canvas > p {color: var(--el-text-color-secondary);}
.definition-status {margin:4px 0; color:var(--el-text-color-secondary); font-size:12px;}
.design-canvas :deep(.data-space-design-graph-toolbar .data-space-design-graph-toolbar) {
  padding:8px 10px;
  border:1px solid var(--el-border-color-light);
  border-radius:8px;
  background:var(--el-fill-color-lighter);
}
nav button {background: transparent; border: 0; color: inherit; cursor: pointer; text-align: left; font: inherit; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;}
.design-detail {min-width: 0; padding: .5rem;}
dl {display: grid; grid-template-columns: minmax(8rem, 25%) minmax(0, 1fr); gap: .75rem;}
dt {font-weight: 600; word-break: break-word;} dd {margin: 0; white-space: pre-wrap; overflow-wrap: anywhere;}
.actions {display: flex; gap: .5rem; flex-wrap: wrap; margin: 1rem 0;}
.references {margin-top: 1.5rem; color: var(--el-text-color-secondary); overflow-wrap: anywhere;}
.parameter-dialog-footer {display: flex; justify-content: flex-end; gap: .75rem; width: 100%;}
[role="alert"] {color: var(--el-color-danger); white-space: pre-wrap;}
@media (max-width: 760px) {.design-layout {grid-template-columns: 1fr;} nav {border-right: 0; border-bottom: 1px solid var(--el-border-color); max-height: 18rem; padding-bottom: 1rem;}}
</style>
