<!--
@module app:views/features/application/application-function-management/ui/page-design/DevFileEditor
职责：蓝图页“页面设计”的工具文件编辑器（rule.json / script.js / style.css）与版本历史。
边界：工具文件读写、编辑与回执均由绑定的 SPARK DataView/DataSet 承接。
AI用途：需要理解页面设计如何编辑工具文件时，用本模块定位。
-->
<template>
  <div :key="fileViewComponentKey" class="dev-file-editor">
    <template v-if="state.activePageId.value">
      <div class="file-header">
        <div class="file-header__meta">
          <span class="file-page-id"><SparkComponent.DisplayIcon icon="Tickets" :icon-size="14" /> {{ state.activePageId.value }}</span>
        </div>
        <div class="file-header__actions">
          <template v-if="fileViewKey">
            <SparkComponent.RendererButton :data-view-key="fileViewKey" label="重新加载" icon="Refresh" button-size="small" :disabled="!state.activePageId.value || state.pageIoBusy.value || fileDataViewLoading" @click="refreshFile" />
            <SparkComponent.RendererButton v-if="fileDataViewReady && fileViewKey" :data-view-key="fileViewKey" :label="fileEditor.isUnconfirmed.value ? '核验原提交' : '保存'" icon="DocumentChecked" button-type="primary" button-size="small" :disabled="ruleEditing || !fileEditor.isDirty.value && !fileEditor.isUnconfirmed.value" :loading="state.pageIoBusy.value" @click="saveFile" />
            <SparkComponent.RendererButton v-if="fileDataViewReady && fileViewKey && fileEditor.retryableUnconfirmed.value" :data-view-key="fileViewKey" label="同内容补偿重试" icon="RefreshRight" button-type="warning" button-size="small" :disabled="ruleEditing || state.pageIoBusy.value" :loading="state.pageIoBusy.value" @click="retryFile" />
            <span class="action-divider" />
            <SparkComponent.RendererButton v-if="fileDataViewReady && fileViewKey"
              :data-view-key="fileViewKey"
              label="版本"
              icon="Clock"
              button-size="small"
              :button-type="showVersionPanel ? 'primary' : 'default'"
              :disabled="!state.activePageId.value"
              @click="toggleVersionPanel"
            />
          </template>
        </div>
      </div>

      <SparkComponent.RendererTabs v-if="showTabs && fileViewKey" v-model="localActiveFile" :data-view-key="fileViewKey" data-member="currentRow" class="file-tab-bar">
        <SparkComponent.RendererTabPane v-for="(f,index) in props.state.pageFileNames" :key="f" :name="f" :label="`${fileEditor.isFileDirty(f) ? '● ' : ''}${f}`" :index="index" />
      </SparkComponent.RendererTabs>

      <div class="editor-body" v-loading="!fileEditor.isReady.value || fileDataViewLoading">
        <div class="editor-area">
          <SparkComponent.DisplayAlert v-if="fileDataViewReady && fileViewErrorMessage" title="文件 DataView 加载失败" :description="fileViewErrorMessage" alert-type="error" />
          <SparkComponent.RendererForm
            v-if="fileDataViewReady && fileViewKey && resolvedActiveFile === 'rule.json'"
            :data-view-key="fileViewKey"
            :auto-columns="false"
            :show-data-view-meta="false"
            context-data-member="currentRow"
            class="code-input code-input--json"
          >
            <SparkComponent.FieldJson :data-view-key="fileViewKey" data-member="currentRow" data-field="text" label="页面规则" mode="tree" :schema="RULE_JSON_SCHEMA" :tree-policy="rulePolicy" height="100%" @update:model-value="stageFile" @editing-change="ruleEditing=$event" />
          </SparkComponent.RendererForm>
          <SparkComponent.RendererForm
            v-else-if="fileDataViewReady && fileViewKey && isCodeFile(resolvedActiveFile)"
            :data-view-key="fileViewKey"
            :auto-columns="false"
            :show-data-view-meta="false"
            context-data-member="currentRow"
            class="code-input code-input--code"
          >
            <SparkComponent.FieldCodeEditor :data-view-key="fileViewKey" data-member="currentRow" data-field="text" :label="resolvedActiveFile" :language="resolveCodeLanguage(resolvedActiveFile)" height="100%" @update:model-value="stageFile" />
          </SparkComponent.RendererForm>
          <SparkComponent.DisplayAlert v-else-if="fileViewErrorMessage" title="文件 DataView 加载失败" :description="fileViewErrorMessage" alert-type="error" />
          <SparkComponent.DisplayAlert v-else-if="fileDataViewLoading || !fileDataViewReady" title="正在载入文件 DataView…" alert-type="info" />
          <SparkComponent.DisplayAlert v-else title="不支持的工具文件类型" :description="fileViewErrorMessage || `没有可供 ${resolvedActiveFile} 使用的文件 DataView`" alert-type="error" />
        </div>

        <!-- ── 版本侧栏（内联） ── -->
        <transition name="slide-version">
          <div v-if="showVersionPanel" class="version-side">
            <div class="vs-header">
              <span class="vs-title">版本历史</span>
              <SparkComponent.RendererButton v-if="fileDataViewReady && fileViewKey" :data-view-key="fileViewKey" label="存档" icon="Plus" button-type="primary" button-size="small" :disabled="versionBusy" :loading="creatingVersion" @click="createVersion" />
            </div>
            <div class="vs-file">{{ resolvedActiveFile }}</div>
            <div v-loading="remoteVersionLoading" class="vs-list">
              <p v-if="remoteVersionLoading" role="status">正在读取版本…</p>
              <p v-else-if="versionQueryError" role="alert">读取版本失败：{{ versionQueryError }}</p>
              <SparkComponent.RendererTable v-else-if="versionQueryLoaded && versionRowCount > 0" :data-view-key="versionViewKey" :auto-columns="false"
                :show-data-view-meta="false" :show-selection-summary="false" :show-aggregate-summary="false"
                :show-pagination="false" :actions="versionActions">
                <SparkComponent.FieldText data-member="currentRow" data-field="version" label="版本" readonly />
                <SparkComponent.FieldText data-member="currentRow" data-field="lastModified" label="更新时间" readonly :display-formatter="formatVersionTime" />
              </SparkComponent.RendererTable>
              <SparkComponent.DisplayEmpty v-else-if="versionQueryLoaded" description="暂无版本" />
            </div>
          </div>
        </transition>
      </div>
    </template>
    <SparkComponent.DisplayEmpty v-else description="请从左侧树中选择一个配置页面开始编辑" class="empty-hint" />
  </div>
</template>

<script setup lang="ts">
import { computed,onBeforeUnmount,ref,shallowRef,toRaw,watch } from 'vue'
import * as SparkComponent from '@spark-appworks/spark-component'
import type { RToolbarProps } from '@spark-appworks/spark-component'
import type {DataView, DataViewKey} from '@spark-appworks/spark-data'
import { buildDataViewKey } from '@spark-appworks/spark-data'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/resources/application/catalog-scenario-identity'
import { createRuleJsonSchema, createRuleTreePolicy } from '@/services/project-model-artifacts'
import { useDevFileEditor } from './useDevFileEditor'
import type { DevState } from '../blueprint-state/useDevState'
import type { DataRow } from '@spark-appworks/spark-data'
import type { PageToolFileName } from '@spark-appworks/spark-project-model'
import { formatFileSnapshotName } from '@spark-appworks/spark-files'
const rulePolicy = createRuleTreePolicy()
const RULE_JSON_SCHEMA = createRuleJsonSchema()
const {sparkProvide, sparkRemove} = SparkComponent.useSparkComponent({type: 'dev-file-editor'})

const props = withDefaults(defineProps<{
  state: DevState
  activeFile?: PageToolFileName
  showTabs?: boolean
}>(), {
  showTabs: true,
})

const emit = defineEmits<{
  (e: 'active-file-change', file: PageToolFileName): void
}>()

const localActiveFile = ref<PageToolFileName>('rule.json')
const showVersionPanel = ref(false)
const remoteVersionLoading = ref(false)
const versionQueryError = ref('')
const versionQueryLoaded = ref(false)
const versionRowCount = ref(0)
const restoringVersion = ref<number | null>(null)
const creatingVersion = ref(false)
const versionBusy = computed(() => creatingVersion.value || restoringVersion.value !== null || props.state.pageIoBusy.value)
let versionRevision = 0
let disposed = false
onBeforeUnmount(() => {fileDataView.value=undefined;disposed = true; versionRevision++; fileViewRevision++; sparkRemove(SparkComponent.PAGE_RUNTIME) })
const resolvedActiveFile = computed<PageToolFileName>(() => props.activeFile ?? localActiveFile.value)
const showTabs = computed(() => props.showTabs)
const fileEditor = useDevFileEditor(props.state, resolvedActiveFile)
const fileDataView=shallowRef<DataView>()
const fileDataViewLoading=ref(false)
const fileDataViewReady=ref(false)
const fileViewKey=computed(()=>fileDataView.value?resolveCurrentFileViewKey(fileDataView.value):undefined)
const fileViewComponentKey=computed(()=>`${props.state.blueprintPageRuntime.value?.instanceId??'runtime-unbound'}:${fileViewKey.value??'file-view-unbound'}`)
const ruleEditing=ref(false)
const fileViewError=ref('')
const fileViewErrorMessage=computed(()=>fileViewError.value||(fileDataView.value&&!fileViewKey.value?'当前文件 DataView 不属于已加载的 PAGE_RUNTIME':''))
let fileViewRevision=0
let fileRuntimeBootstrapPending=false
const project = computed(() => props.state.project)
const versionViewKey = buildDataViewKey('ProjectToolVersion', 'default', LOWCODE_APPLICATION_CATALOG_FORM_KEY)
const versionActions = computed<RToolbarProps>(() => ({children: [{type: 'r-button', props: {
  label: '恢复', disabled: versionBusy.value || fileEditor.isDirty.value || fileEditor.isUnconfirmed.value,
  onClick: (row: DataRow) => restoreVersion(row),
}}]}))

watch(() => props.state.blueprintPageRuntime.value, runtime => {
  if (runtime?.isLoaded) sparkProvide(SparkComponent.PAGE_RUNTIME, runtime)
  else sparkRemove(SparkComponent.PAGE_RUNTIME)
}, {immediate: true})

function alignActivePage(): boolean {
  const pageId = props.state.activePageId.value.trim()
  if (!pageId) return false
  if (project.value.getActivePage()?.pageId !== pageId) {
    project.value.setActivePage(pageId)
  }
  return true
}

watch(() => props.activeFile, (nextFile) => {
  if (nextFile && nextFile !== localActiveFile.value) {
    localActiveFile.value = nextFile
  }
}, { immediate: true })

watch(resolvedActiveFile, (nextFile) => {
  emit('active-file-change', nextFile)
}, { immediate: true })

watch([resolvedActiveFile, () => props.state.activePageId.value, () => props.state.blueprintPageRuntime.value], () => {
  versionRevision++
  remoteVersionLoading.value = false
  versionQueryError.value = ''
  versionQueryLoaded.value = false
  versionRowCount.value = 0
  showVersionPanel.value = false
})

watch([()=>props.state.activePageId.value,()=>fileEditor.isReady.value,resolvedActiveFile,()=>props.state.blueprintPageRuntime.value],async([pageId,ready,fileName,runtimeAtChange],oldValue)=>{
  const ownerDataSet=props.state.blueprintWorkspaceDataView.value?.dataSet
  const ownerScenarioId=ownerDataSet?.scenarioId
  const sameFileTarget=oldValue!==undefined&&pageId===oldValue[0]&&ready===oldValue[1]&&fileName===oldValue[2]
  if(runtimeAtChange!==oldValue?.[3]&&oldValue?.[3]==null&&sameFileTarget&&fileRuntimeBootstrapPending&&runtimeAtChange?.isLoaded&&ownerDataSet
    &&typeof ownerScenarioId==='string'&&runtimeAtChange.getDataSet(ownerScenarioId)===ownerDataSet){
    return
  }
  fileRuntimeBootstrapPending=false
  const current=++fileViewRevision
  fileDataView.value=undefined;fileDataViewReady.value=false;fileDataViewLoading.value=false;fileViewError.value='';ruleEditing.value=false
  if(!pageId||!ready)return
  fileDataViewLoading.value=true
  try{
    let runtime=props.state.blueprintPageRuntime.value
    if(!runtime?.isLoaded){
      fileRuntimeBootstrapPending=true
      await props.state.loadBlueprintWorkspaceDataView()
      if(current!==fileViewRevision||props.state.activePageId.value!==pageId||resolvedActiveFile.value!==fileName)return
      runtime=props.state.blueprintPageRuntime.value
      if(!runtime?.isLoaded)throw new Error('当前页面的 PAGE_RUNTIME 尚未就绪')
    }
    const view=props.state.getPageToolFileDataView(pageId,fileName)
    if(!resolveCurrentFileViewKey(view))throw new Error('文件 DataView 不属于当前 PAGE_RUNTIME')
    if(current!==fileViewRevision||props.state.activePageId.value!==pageId||resolvedActiveFile.value!==fileName||props.state.blueprintPageRuntime.value!==runtime)return
    fileDataView.value=view
    const loadedView=await props.state.loadPageToolFileDataView({pageId,fileName})
    if(loadedView!==view)throw new Error('文件 DataView loader 替换了当前正式视图')
    if(current===fileViewRevision&&props.state.activePageId.value===pageId&&resolvedActiveFile.value===fileName&&props.state.blueprintPageRuntime.value===runtime){
      if(!resolveCurrentFileViewKey(view))throw new Error('文件 DataView 不属于当前 PAGE_RUNTIME')
      const row=view.currentRow
      if(row?.['pageId']!==pageId||row['fileName']!==fileName)throw new Error('文件 DataView 查询未返回当前目标文件')
      fileDataViewReady.value=true
    }
  }catch(error){if(current===fileViewRevision)fileViewError.value=error instanceof Error?error.message:String(error)}
  finally{if(current===fileViewRevision){fileRuntimeBootstrapPending=false;fileDataViewLoading.value=false}}
},{immediate:true})

function resolveCurrentFileViewKey(view:DataView):DataViewKey|undefined{
  const runtime=props.state.blueprintPageRuntime.value,dataSet=view.dataSet
  if(!runtime?.isLoaded||!dataSet||typeof dataSet.scenarioId!=='string'||runtime.getDataSet(dataSet.scenarioId)!==dataSet)return undefined
  const key=buildDataViewKey(view.tableName,view.viewId,dataSet.scenarioId)
  try{return runtime.resolveView(key)===view?key:undefined}catch{return undefined}
}

function isCodeFile(name: string): boolean {
  return name.endsWith('.js') || name.endsWith('.css')
}

function resolveCodeLanguage(name: string): 'javascript' | 'css' {
  return name.endsWith('.css') ? 'css' : 'javascript'
}

function saveFile() {
  void fileEditor.save().catch(() => undefined)
}

function retryFile() {
  void fileEditor.retryUnconfirmed().catch(() => undefined)
}

async function refreshFile() {
  const pageId=props.state.activePageId.value
  const fileName=resolvedActiveFile.value
  const revision=fileViewRevision
  const isCurrentTarget=()=>revision===fileViewRevision&&props.state.activePageId.value===pageId&&resolvedActiveFile.value===fileName
  let expectedView:DataView|undefined
  try{
  if(!pageId||!isCurrentTarget())return
    expectedView=props.state.getPageToolFileDataView(pageId,fileName)
    if(!resolveCurrentFileViewKey(expectedView))throw new Error('文件 DataView 不属于当前 PAGE_RUNTIME')
    fileDataView.value=expectedView;fileViewError.value='';fileDataViewLoading.value=true
    const refreshedView=await props.state.loadPageToolFileDataView({pageId,fileName,discardPending:true,forceReload:true})
    if(!isCurrentTarget())return
    if(refreshedView!==expectedView)throw new Error('文件 DataView loader 替换了当前正式视图')
    if(isCurrentTarget()){
      const row=expectedView.currentRow
      if(row?.['pageId']!==pageId||row['fileName']!==fileName)throw new Error('文件 DataView 查询未返回当前目标文件')
      fileDataView.value=expectedView;fileDataViewReady.value=true
    }
  }catch(error){if(isCurrentTarget())fileViewError.value=error instanceof Error?error.message:String(error)}
  finally{if(isCurrentTarget())fileDataViewLoading.value=false}
}

function stageFile(value:string):void{
  const pageId=props.state.activePageId.value
  if(!pageId)return
  try{props.state.stagePageToolFileDataView({pageId,fileName:resolvedActiveFile.value,text:value});fileViewError.value=''}
  catch(error){fileViewError.value=error instanceof Error?error.message:String(error)}
}

async function loadVersions() {
  if (!alignActivePage()) return
  const revision = ++versionRevision
  const pageId = props.state.activePageId.value
  const fileName = resolvedActiveFile.value
  remoteVersionLoading.value = true
  versionQueryError.value = ''
  versionQueryLoaded.value = false
  versionRowCount.value = 0
  try {
    await props.state.loadBlueprintWorkspaceDataView()
    const runtime = props.state.blueprintPageRuntime.value
    const dataSet = runtime?.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)
    const view = dataSet?.getView('ProjectToolVersion', 'default')
    if (!runtime?.isLoaded || runtime !== props.state.blueprintPageRuntime.value || !dataSet || !view
      || dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY) throw new Error('正式工具版本 DataView 未装载')
    view.queryContext = {pageId, fileName}
    await view.refresh()
    if (view.loadingError) throw view.loadingError
    if (disposed || revision !== versionRevision || !showVersionPanel.value || pageId !== props.state.activePageId.value
      || fileName !== resolvedActiveFile.value || runtime !== props.state.blueprintPageRuntime.value) return
    sparkProvide(SparkComponent.PAGE_RUNTIME, runtime)
    versionRowCount.value = view.rows.length
    versionQueryLoaded.value = true
  } catch (e) {
    if (disposed || revision !== versionRevision) return
    versionQueryError.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (!disposed && revision === versionRevision) remoteVersionLoading.value = false
  }
}

function toggleVersionPanel() {
  showVersionPanel.value = !showVersionPanel.value
  versionRevision++
  remoteVersionLoading.value = false
  versionQueryError.value = ''
  versionQueryLoaded.value = false
  versionRowCount.value = 0
  if (showVersionPanel.value) {
    void loadVersions()
  }
}

async function restoreVersion(row: DataRow) {
  if (!showVersionPanel.value || !versionQueryLoaded.value || versionBusy.value
    || fileEditor.isDirty.value || fileEditor.isUnconfirmed.value) return
  const pageId = props.state.activePageId.value
  const projectId = props.state.projectId
  const fileName = resolvedActiveFile.value
  const originalRow = toRaw(row)
  const version=originalRow['version']
  if (!pageId || !alignActivePage()) return
  if(originalRow['pageId']!==pageId||originalRow['fileName']!==fileName||typeof version!=='number'||!Number.isSafeInteger(version)||version<0
    ||originalRow['snapshotFileName']!==formatFileSnapshotName(version,fileName)
    ||originalRow['versionKey']!==JSON.stringify([pageId,fileName,version]))return
  const runtime = props.state.blueprintPageRuntime.value
  const selectedNode=props.state.selectedNode.value,nodeId=selectedNode?.nodeId,navigationTarget=selectedNode?.navigation?.target
  const customPath=`${projectId}/${pageId}`
  const isCurrentTarget=()=>!disposed&&pageId===props.state.activePageId.value&&projectId===props.state.projectId
    &&runtime===props.state.blueprintPageRuntime.value&&fileName===resolvedActiveFile.value&&nodeId===props.state.selectedNode.value?.nodeId
    &&navigationTarget===props.state.selectedNode.value?.navigation?.target
  const assertCurrent=()=>{
    const currentNode=props.state.selectedNode.value
    if(!isCurrentTarget()
      ||nodeId!==currentNode?.nodeId||navigationTarget!==currentNode?.navigation?.target)throw new Error('恢复期间编辑目标已切换')
  }
  restoringVersion.value = version
  try {
    const view = runtime?.resolveView(versionViewKey)
    if (!runtime?.isLoaded || !view) throw new Error('正式工具版本 DataView 未装载')
    const assertVersion = view.captureReadRow(originalRow, ['versionKey', 'pageId', 'fileName', 'version', 'snapshotFileName'])
    assertVersion()
    const restoredText=await props.state.restorePageToolVersion({projectId,pageId,customPath,fileName,version,assertCurrent,assertVersion})
    assertCurrent()
    if(restoredText===undefined){
      props.state.addStatus(`工作文件 ${fileName} 已与快照 v${version} 一致，本轮未提交`,'info')
      return
    }
    if(fileEditor.text.value!==restoredText)throw new Error('恢复命令已确认，但当前工具文件尚未同步')
    props.state.addStatus(`页面 ${pageId} 已将 ${fileName} 快照 v${version} 恢复为工作文件`, 'success')
    if (!disposed && pageId === props.state.activePageId.value && fileName === resolvedActiveFile.value && showVersionPanel.value) await loadVersions()
  } catch (e) {
    if(isCurrentTarget())props.state.addStatus(`恢复版本失败: ${String(e)}`, 'error')
  } finally {
    restoringVersion.value = null
  }
}

async function createVersion() {
  if (versionBusy.value) return
  if (!alignActivePage()) return
  const pageId = props.state.activePageId.value
  const projectId = props.state.projectId
  const fileName = resolvedActiveFile.value
  const selectedNode = props.state.selectedNode.value
  const nodeId = selectedNode?.nodeId
  const navigationTarget = selectedNode?.navigation?.target
  const runtime = props.state.blueprintPageRuntime.value
  const original = fileDataView.value
  const revision = fileViewRevision
  if (!original || !resolveCurrentFileViewKey(original)) return
  creatingVersion.value = true
  try {
    if (!await fileEditor.save()) return
    const assertCurrent = () => {
      const currentNode = props.state.selectedNode.value
      if (disposed || runtime !== props.state.blueprintPageRuntime.value || revision !== fileViewRevision
        || original !== fileDataView.value || !resolveCurrentFileViewKey(original)
        || pageId !== props.state.activePageId.value || projectId !== props.state.projectId
        || fileName !== resolvedActiveFile.value || nodeId !== currentNode?.nodeId
        || navigationTarget !== currentNode?.navigation?.target) throw new Error('快照期间编辑目标已切换')
    }
    assertCurrent()
    if (fileEditor.isFileDirty(fileName)) throw new Error('保存期间文件已修改，请先保存最新修改')
    const view=await props.state.loadPageToolFileDataView({pageId,fileName})
    assertCurrent()
    if (view !== original) throw new Error('存档的工作文件视图已更换')
    let attempted: number | undefined
    const receipt = await view.createSourceVersion(attempt => {
      assertCurrent()
      const version = attempt.version
      if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1
        || attempt.fileName !== formatFileSnapshotName(version, fileName)) throw new Error('快照提交身份无效')
      attempted = version
    }, assertCurrent)
    assertCurrent()
    const version = receipt.version
    if (receipt.state !== 'confirmed' || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1
      || receipt.fileName !== formatFileSnapshotName(version, fileName)
      || (attempted !== undefined && attempted !== version)) throw new Error('来源未确认原文件快照回执')
    view.acknowledgeSourceHistoryAttempt()
    if (attempted === undefined) props.state.addStatus(`${fileName} 原快照 v${version} 已核验，本轮未新建`, 'info')
    else props.state.addStatus(`${fileName} 已创建新版本快照 v${version}`, 'success')
    if (!disposed && pageId === props.state.activePageId.value && fileName === resolvedActiveFile.value && showVersionPanel.value) await loadVersions()
  } catch (e) {
    props.state.addStatus(`创建版本快照失败: ${String(e)}`, 'error')
  } finally {
    creatingVersion.value = false
  }
}

function formatVersionTime(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-'
  try {
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) return '-'
    const pad = (part: number) => String(part).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  } catch {
    return '-'
  }
}

</script>

<style scoped>
.dev-file-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

/* ── Header ─────────────────────────────────────── */
.file-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.file-header__meta,
.file-header__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.file-header__meta {
  min-width: 0;
  flex: 1;
}

.file-header__actions {
  justify-content: flex-end;
  gap: 6px;
}

.action-group {
  display: inline-flex;
}

.action-divider {
  display: inline-block;
  width: 1px;
  height: 20px;
  background: var(--el-border-color-lighter);
  margin: 0 2px;
  flex-shrink: 0;
}

.file-page-id {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
}

/* ── Tabs ────────────────────────────────────────── */
.file-tab-bar {
  padding: 0 12px;
  flex-shrink: 0;
}

.file-tab-bar :deep(.el-tabs__header) {
  margin: 0;
}

.file-tab-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/* ── Editor Body (flex row) ──────────────────── */
.editor-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}

/* ── Editor ────────────────────────────────── */
.editor-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  padding: 8px 12px 12px;
}



.code-input {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.code-input--json,
.code-input--code {
  min-height: 0;
}



.code-input :deep(textarea) {
  font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
  font-size: 13px;
  line-height: 1.6;
}

.file-dirty {
  color: var(--el-color-warning);
  font-weight: 600;
}

.file-dirty::after {
  content: ' \2022';
}

/* ── Version Side Panel ───────────────────── */
.version-side {
  width: 280px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  overflow: hidden;
}

.vs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  flex-shrink: 0;
}

.vs-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vs-file {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  padding: 4px 12px;
  flex-shrink: 0;
}

.vs-list {
  flex: 1;
  overflow-y: auto;
  padding: 0 8px 8px;
}

.vs-empty {
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  padding: 24px 0;
}

.vs-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 4px;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}

.vs-time {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.vs-spacer {
  flex: 1;
}

.version-badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  font-family: 'Cascadia Code', 'Fira Code', monospace;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

/* slide transition */
.slide-version-enter-active,
.slide-version-leave-active {
  transition: width 0.25s ease, opacity 0.25s ease;
  overflow: hidden;
}

.slide-version-enter-from,
.slide-version-leave-to {
  width: 0;
  opacity: 0;
}

.empty-hint {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
