import { nextTick } from 'vue'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { createAiRunAdapter, createAiToolApprovalBridge } from '@spark-appworks/spark-app'
import type { PageDesignAiRunOptions } from '@/services/page-design/page-design-ai-runner'
import { runPageDesignAiSession } from '@/services/page-design/page-design-ai-runner'
import { runProjectPlanningAiSession } from '@/services/project-planning/project-planning-ai-runner'
import {
  isProjectPlanningDocumentFile,
  uploadProjectPlanningAttachment,
} from '@/services/project-planning/project-planning-attachments'
import type { BlueprintOwnerLease } from '@/platform-adapters/project/blueprint-workspace/blueprint-owner-lease'
import type { BlueprintOwnerSession } from '@/services/project/blueprint-owner-session'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { DataView } from '@spark-appworks/spark-data'
import type * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { StatusMessage } from './dev-state-shared'

export type DevStateAiWorkflowOptions = Readonly<{
  projectId: ComputedRef<string>
  activePageId: ComputedRef<string>
  currentEditor: ShallowRef<ProjectBlueprintDomain.ProjectWorkspace>
  editor: ProjectBlueprintDomain.ProjectWorkspace
  project: ProjectBlueprintDomain.ProjectBlueprint
  pageFileNames: readonly ProjectBlueprintDomain.PageToolFileName[]
  ownerSession: BlueprintOwnerSession
  nodeSelectionRevision: { value: number }
  pageDesignAiAdapter: ReturnType<typeof createAiRunAdapter>
  pageDesignAiRunRevision: Ref<number>
  projectPlanningAdapter: ReturnType<typeof createAiRunAdapter>
  projectPlanningAiRunning: Ref<boolean>
  projectPlanningAiRunRevision: Ref<number>
  projectPlanningDocumentImportDialogVisible: Ref<boolean>
  projectPlanningDocumentUploading: Ref<boolean>
  projectPlanningDocumentFileName: Ref<string>
  projectPlanningAttachmentRef: Ref<string>
  aiToolApprovals: ReturnType<typeof createAiToolApprovalBridge>
  addStatus: (text: string, type?: StatusMessage['type']) => void
  currentScopeKey: () => string
  loadBlueprintWorkspaceDataView: () => Promise<BlueprintWorkspaceDataView>
  loadPageToolFileDataView: (input: { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName }) => Promise<DataView>
  savePageToolFile: (input: { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName; submittedText?: string }) => Promise<unknown>
}>

export function createDevStateAiWorkflows(options: DevStateAiWorkflowOptions) {
  async function hydrateActivePageToolFromDataViews(pageId: string): Promise<void> {
    const workspace = options.currentEditor.value, scope = options.currentScopeKey(), page = workspace.project.getActivePage()
    if (page?.pageId !== pageId || options.activePageId.value !== pageId) throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: AI 编辑页面已切换')
    for (const fileName of options.pageFileNames) {
      const view = await options.loadPageToolFileDataView({ pageId, fileName })
      if (options.currentEditor.value !== workspace || options.currentScopeKey() !== scope || options.activePageId.value !== pageId || workspace.project.getActivePage() !== page)
        throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑期间页面或项目已切换')
      const row = view.currentRow
      if (row?.['pageId'] !== pageId || row['fileName'] !== fileName)
        throw new Error(`PAGE_TOOL_FILE_VIEW_ROW: ${fileName} 的 DataView 身份或文本无效`)
    }
    page.markLoaded()
  }

  async function runPageDesignAi(runOptions: PageDesignAiRunOptions): Promise<void> {
    const pageId = options.activePageId.value.trim()
    const description = runOptions.description.trim()
    if (!pageId) {
      options.addStatus('请先选择一个配置页面', 'warning')
      return
    }
    if (!description) {
      options.addStatus('请先输入 AI 编辑需求', 'warning')
      return
    }
    if (options.pageDesignAiAdapter.isRunning()) return

    const workspace = options.currentEditor.value, scope = options.currentScopeKey(), page = workspace.project.findPageTool(pageId), selectionRevision = options.nodeSelectionRevision.value
    if (!page || workspace.project.getActivePage() !== page) { options.addStatus('AI 编辑页面身份不可用', 'warning'); return }
    let runOwner: BlueprintOwnerLease | undefined
    let runLeaseGeneration: number | undefined
    let runEnded = false
    const assertAiTarget = () => {
      if (options.currentEditor.value !== workspace || options.currentScopeKey() !== scope || options.activePageId.value !== pageId
        || options.nodeSelectionRevision.value !== selectionRevision || workspace.project.findPageTool(pageId) !== page || workspace.project.getActivePage() !== page
        || runEnded || runOwner !== undefined && (options.ownerSession.lease !== runOwner || options.ownerSession.generation !== runLeaseGeneration)) throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑目标或工作区已切换')
      if (runOwner) options.ownerSession.assertCurrent(runOwner)
    }

    options.pageDesignAiRunRevision.value += 1
    await nextTick()

    try {
      options.addStatus(`AI 开始编辑页面 ${pageId}`, 'info')
      await hydrateActivePageToolFromDataViews(pageId)
      runOwner = options.ownerSession.lease
      if (!runOwner) throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: AI 编辑缺少正式 DataView owner租约')
      runLeaseGeneration = options.ownerSession.generation
      assertAiTarget()
      const result = await runPageDesignAiSession({
        ...runOptions,
        pageId,
        editor: workspace,
        assertCurrent: assertAiTarget,
        savePageFile: async (targetPageId, name, text) => {
          assertAiTarget()
          if (targetPageId !== pageId) throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑不能改写其他页面')
          await options.savePageToolFile({ pageId: targetPageId, fileName: name, submittedText: text })
        },
        adapter: options.pageDesignAiAdapter,
        beforeFunctionCall: options.aiToolApprovals.beforeFunctionCall,
        onAbort: options.aiToolApprovals.cancelPending,
        events: {
          onToolCall: (record) => {
            const type: StatusMessage['type'] = record.status === 'success' ? 'info' : 'warning'
            options.addStatus(`AI 工具 ${record.toolName} ${record.status === 'success' ? '完成' : '失败'}`, type)
          },
        },
      })
      assertAiTarget()
      options.addStatus(
        result.sawToolCall
          ? `AI 已修改页面 ${pageId}，请保存`
          : `AI 已完成页面 ${pageId} 的编辑会话`,
        result.sawToolCall ? 'success' : 'info',
      )
    } catch (error) {
      if (options.currentEditor.value === workspace && options.currentScopeKey() === scope) options.addStatus(`AI 编辑失败: ${String(error)}`, 'error')
    } finally {
      runEnded = true
      options.aiToolApprovals.cancelPending('AI 编辑会话已结束。')
      options.pageDesignAiRunRevision.value += 1
    }
  }

  function openProjectPlanningDocumentImportDialog(): void {
    options.projectPlanningAttachmentRef.value = options.project.projectInfo.planningAttachmentRef ?? ''
    options.projectPlanningDocumentImportDialogVisible.value = true
  }

  function closeProjectPlanningDocumentImportDialog(): void {
    options.projectPlanningDocumentImportDialogVisible.value = false
    options.projectPlanningDocumentFileName.value = ''
  }

  function bindProjectPlanningAttachmentRef(attachmentRef: string): Promise<void> {
    void attachmentRef
    return Promise.reject(new Error('lowcode 项目附件绑定接口不满足写前镜像、journal、readback 与补偿门禁'))
  }

  async function handleProjectPlanningDocumentFileSelected(file: File): Promise<void> {
    if (!isProjectPlanningDocumentFile(file)) {
      options.addStatus('请选择 .docx 格式的项目策划文档', 'warning')
      return
    }
    options.projectPlanningDocumentUploading.value = true
    options.projectPlanningDocumentFileName.value = file.name
    try {
      const result = await uploadProjectPlanningAttachment({
        projectId: options.projectId.value,
        file,
      })
      options.projectPlanningAttachmentRef.value = result.planningAttachmentRef
      await bindProjectPlanningAttachmentRef(result.planningAttachmentRef)
      options.addStatus(`项目策划文档已上传并绑定: ${result.originalFilename}`, 'success')
    } catch (error) {
      options.projectPlanningAttachmentRef.value = options.project.projectInfo.planningAttachmentRef ?? ''
      options.addStatus(`项目策划文档上传失败: ${String(error)}`, 'error')
    } finally {
      options.projectPlanningDocumentUploading.value = false
    }
  }

  async function runProjectPlanningDocumentImportAi(): Promise<void> {
    const localAttachmentRef = options.projectPlanningAttachmentRef.value.trim()
    const modelAttachmentRef = options.project.projectInfo.planningAttachmentRef?.trim() ?? ''
    const attachmentRef = localAttachmentRef.length > 0 ? localAttachmentRef : modelAttachmentRef
    if (!attachmentRef) {
      options.addStatus('请先上传并绑定项目策划文档', 'warning')
      return
    }
    if (options.projectPlanningAdapter.isRunning()) return

    options.projectPlanningAiRunning.value = true
    options.projectPlanningAiRunRevision.value += 1
    await nextTick()

    try {
      options.addStatus('AI 开始读取项目策划附件并生成项目蓝图...', 'info')
      const planningDataView = await options.loadBlueprintWorkspaceDataView()
      await planningDataView.loadProjectTree()
      const result = await runProjectPlanningAiSession({
        planningAttachmentRef: attachmentRef,
        editor: options.editor,
        blueprintDataView: planningDataView,
        adapter: options.projectPlanningAdapter,
        beforeFunctionCall: options.aiToolApprovals.beforeFunctionCall,
        onAbort: options.aiToolApprovals.cancelPending,
        saveBlueprintAfterRun: true,
        events: {
          onToolCall: (record) => {
            const type: StatusMessage['type'] = record.status === 'success' ? 'info' : 'warning'
            options.addStatus(`AI 工具 ${record.toolName} ${record.status === 'success' ? '完成' : '失败'}`, type)
          },
        },
      })
      options.addStatus(
        result.savedBlueprint
          ? '项目策划完成，项目蓝图已保存'
          : '项目策划完成，请手动保存项目蓝图',
        result.savedBlueprint ? 'success' : 'warning',
      )
      closeProjectPlanningDocumentImportDialog()
    } catch (error) {
      options.addStatus(`项目策划失败: ${String(error)}`, 'error')
    } finally {
      options.aiToolApprovals.cancelPending('项目策划会话已结束。')
      options.projectPlanningAiRunning.value = false
      options.projectPlanningAiRunRevision.value += 1
    }
  }

  return {
    runPageDesignAi,
    openProjectPlanningDocumentImportDialog,
    closeProjectPlanningDocumentImportDialog,
    handleProjectPlanningDocumentFileSelected,
    runProjectPlanningDocumentImportAi,
  }
}