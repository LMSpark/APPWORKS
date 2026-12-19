/**
 * @module @spark-appworks/spark-project-model:project/project-session
 * 职责：提供项目模型层 project-session 能力，围绕 ProjectSessionState、ProjectSessionOwner、ProjectSession 处理导航、页面文件、配置内容、工作区或远端 IO 契约。
 * 边界：只表达项目/页面配置领域模型，不直接渲染组件，也不绕过 pageDesign 三文件链路。
 * AI用途：规划导航、读写 page files 或理解 ProjectBlueprint/ProjectWorkspace 行为时，用本模块定位 project/project-session。
 */
import type { BlueprintNodeDraft } from '../blueprint/project-blueprint-edit'
import type { ProjectBlueprintNode } from '../blueprint/project-blueprint-node'
import type { PageTool } from '../page/page-tool'
import type { ProjectBlueprintDirtyScope } from './project-types'

/** 记录本次编辑会话的选中节点、活动页面及蓝图尚未保存的变更范围。 */
export type ProjectSessionState = {
    /** 设计会话当前选中的蓝图节点标识，未选中时为空。 */
selectedNodeId: string | null
    /** 当前活动页面工具的标识，与蓝图节点标识分别维护。 */
activePageId: string | null
    /** 当前设计会话是否仍有未保存的蓝图变更，页面文件另行记录。 */
blueprintDirty: boolean
    /** 蓝图修改涉及根结构还是局部节点，清除修改标记时重置为空。 */
blueprintDirtyScope: ProjectBlueprintDirtyScope | null
}

/** 会话只查询既有节点及独立工具，不拥有持久IO或运行数据。 */
type ProjectSessionOwner = {
  /** 按 nodeId 在导航树中查找项目节点；未找到返回 null */
  findNodeById(nodeId: string): ProjectBlueprintNode | null
  /** 按 pageId 查找已加载的配置页节点；仅返回已 hydrate 的 PageTool，未找到返回 null */
  findPageTool(pageId: string): PageTool | null
}

/**
 * ProjectBlueprint 持有的设计过程态：选中、活动页、dirty 与导航草稿（不落盘）。
 */
export class ProjectSession {
  private readonly state: ProjectSessionState = {
    selectedNodeId: null,
    activePageId: null,
    blueprintDirty: false,
    blueprintDirtyScope: null,
  }

  private blueprintDraftValue: BlueprintNodeDraft | null = null
  /** 绑定项目领域查询owner，初始化选中、活动工具与dirty会话。 */

constructor(private readonly owner: ProjectSessionOwner) {}

  /** 当前项目正在使用的编辑会话。 */
  get session(): Readonly<ProjectSessionState> {
    return this.state
  }

  /** 本次编辑持有的蓝图草稿。 */
  get blueprintDraft(): BlueprintNodeDraft | null {
    return this.blueprintDraftValue
  }

  /** 指示是否正处于草稿编辑过程。 */
  get isBlueprintEditing(): boolean {
    return this.blueprintDraftValue !== null
  }

  /** 检查蓝图编辑是否仍有待保存内容。 */
  get blueprintDirty(): boolean {
    return this.state.blueprintDirty
  }

    /** 设置 Navigation Draft。 */
setBlueprintDraft(draft: BlueprintNodeDraft | null): void {
    this.blueprintDraftValue = draft
  }

/** 建立本次蓝图编辑使用的草稿。 */
beginBlueprintDraft(draft: BlueprintNodeDraft): BlueprintNodeDraft {
    this.blueprintDraftValue = draft
    return this.blueprintDraftValue
  }

/** 丢弃尚未提交的蓝图修改。 */
discardBlueprintDraft(): void {
    this.blueprintDraftValue = null
    this.markBlueprintClean()
  }

/** 登记本地蓝图已有待保存修改。 */
markBlueprintDirty(scope: ProjectBlueprintDirtyScope): void {
    this.state.blueprintDirty = true
    this.state.blueprintDirtyScope = scope === 'root'
      ? 'root'
      : (this.state.blueprintDirtyScope ?? 'node')
  }

/** 清除已确认的蓝图变更标记。 */
markBlueprintClean(): void {
    this.state.blueprintDirty = false
    this.state.blueprintDirtyScope = null
    this.blueprintDraftValue = null
  }

    /** 规范化并核对蓝图节点标识后更新本次选择，空输入清除选择。 */
setSelectedNodeId(
    nodeId: string | null | undefined,
    options?: { silentIfMissing?: boolean },
  ): void {
    const normalized = nodeId?.trim() ?? ''
    if (!normalized) {
      this.state.selectedNodeId = null
      return
    }
    const exists = this.owner.findNodeById(normalized)
    if (!exists) {
      if (options?.silentIfMissing === true) {
        this.state.selectedNodeId = null
        return
      }
      throw new Error(`项目节点未找到: ${normalized}`)
    }
    this.state.selectedNodeId = normalized
  }

    /** 更新活动页面工具的标识，空输入清除当前活动页面。 */
setActivePageId(pageId: string | null | undefined): void {
    const normalized = pageId?.trim() ?? ''
    if (!normalized) {
      this.state.activePageId = null
      return
    }
    const existing = this.owner.findPageTool(normalized)
    if (!existing) {
      throw new Error(`配置页面节点未找到: ${normalized}`)
    }
    this.state.activePageId = normalized
  }

/** 按当前项目模型同步编辑状态。 */
syncWithModel(): void {
    const selectedNodeId = this.state.selectedNodeId
    if (selectedNodeId && !this.owner.findNodeById(selectedNodeId)) {
      this.state.selectedNodeId = null
    }
    const activePageId = this.state.activePageId
    if (activePageId && !this.owner.findPageTool(activePageId)) {
      this.state.activePageId = null
    }
  }
}
