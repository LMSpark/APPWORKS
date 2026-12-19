/**
 * @module @spark-appworks/spark-project-model:project/project-types
 * 职责：提供项目模型层 project-types 契约，处理项目蓝图、页面文件、配置内容、工作区与远端 IO。
 * 边界：只表达项目/页面配置领域模型，不直接渲染组件，也不绕过 pageDesign 三文件链路。
 * AI用途：规划项目蓝图、读写 page files 或理解 ProjectBlueprint/ProjectWorkspace 行为时，用本模块定位 project/project-types。
 */
import type { ProjectBlueprintNodeKind } from '@spark-appworks/spark-utils'
import type {
  ProjectBlueprintTreeData,
  ProjectBlueprintTreeNodeData,
  ProjectBlueprintTreeNodeLocation,
  ProjectPageNodeSummary,
} from '../blueprint/project-blueprint-node'
import type { BlueprintNodeDraft } from '../blueprint/project-blueprint-edit'
import type { PageToolFileName } from '../page/page-file'

/** 节点编辑或根结构编辑的保存范围。 */
export type ProjectBlueprintDirtyScope = 'node' | 'root'

/** 按项目和修订号通知蓝图、选择或页面文件的变化，由事件类型区分具体内容。 */
export type ProjectBlueprintEvent =
  | {
      /** 标识蓝图发生变更的通知。 */
      type: 'blueprint.changed'
      /** 标识蓝图所属应用，区别于页面与节点标识。 */
      projectId: string
      /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
      revision: number
      scope: ProjectBlueprintDirtyScope
      nodeId?: string
    }
  | {
      /** 标识蓝图发生变更的通知。 */
      type: 'selection.changed'
      /** 标识蓝图所属应用，区别于页面与节点标识。 */
      projectId: string
      /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
      revision: number
      nodeId: string | null
      pageId: string | null
    }
  | {
      /** 标识蓝图发生变更的通知。 */
      type: 'page.file.changed'
      /** 标识蓝图所属应用，区别于页面与节点标识。 */
      projectId: string
      /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
      revision: number
      pageId: string
      fileName: PageToolFileName
    }
  | {
      /** 标识蓝图发生变更的通知。 */
      type: 'runtime.changed'
      /** 标识蓝图所属应用，区别于页面与节点标识。 */
      projectId: string
      /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
      revision: number
      pageId?: string
    }

/** 项目领域代次事件订阅，用于驱动UI投影更新。 */
export type ProjectBlueprintEventListener = (event: ProjectBlueprintEvent) => void

/** 指定要写入的页面工具文件及完整文本，可明确目标页面标识。 */
export type ProjectPageFileWriteCommand = {
  /** 目标配置页 pageId；省略时使用当前 activePage。 */
  pageId?: string | undefined
  /** 要写入的页面三文件名。 */
  fileName: PageToolFileName
  /** 新的文件文本内容，只写入内存模型，落盘由工作区编排。 */
  text: string
}

/** 正式蓝图及会话选择的读投影，不形成新的可写真源。 */
export type ProjectBlueprintProjection = {
    /** 完整项目蓝图。 */
blueprint: ProjectBlueprintTreeData
    /** 蓝图树节点投影。 */
tree: ProjectBlueprintTreeNodeData[]
    /** 本次设计选中的蓝图节点投影。 */
selectedNode: ProjectBlueprintTreeNodeData | null
    /** 当前选择对应的蓝图节点标识。 */
selectedNodeId: string | null
    /** 当前节点在项目蓝图中的位置。 */
blueprintLocation: ProjectBlueprintTreeNodeLocation | null
    /** 当前项目蓝图节点编辑草稿。 */
blueprintDraft: BlueprintNodeDraft | null
    /** 可交付页面投影。 */
pageDeliveries: ProjectPageNodeSummary[]
}

/** 当前独立PageTool三文件文本与装载状态投影。 */
export type ProjectActivePageProjection = {
    /** 当前页面工具的标识，供页面文件定位。 */
pageId: string
    /** 活动页面的组件规则正文。 */
ruleJson: string
    /** 活动页面工具的脚本正文。 */
script: string
    /** 当前页面调用所用的样式正文。 */
style: string
    /** 读取页面配置时收集的解析错误，供修正原文件。 */
parseErrors: Record<PageToolFileName, string | null>
    /** 当前页面工具的文件是否已加载。 */
isLoaded: boolean
}

/** 活动文件和所有工具、蓝图编辑的dirty投影；场景dirty另由Workspace持有。 */
export type ProjectDirtyProjection = {
    /** 尚有本地修改的页面文件集合。 */
dirtyFiles: Set<PageToolFileName>
    /** 是否至少有一份页面文件尚未保存。 */
hasAnyFileDirty: boolean
    /** 项目蓝图是否存在未保存变更。 */
blueprintDirty: boolean
    /** 蓝图或页面文件等设计内容是否仍有未保存变更。 */
hasAnyDirty: boolean
}

/** 项目级策划输入：短需求 + 可选详细说明附件引用。 */
export type ProjectPlanningInput = Readonly<{
  /** 项目级短需求；优先项目蓝图根节点 description，否则 project.description。 */
  requirement: string
  /** 策划详细说明附件引用；正文由工作区解析后传给 LLM。 */
  planningAttachmentRef?: string
}>

/** 单个项目蓝图节点策划输入：节点 description + 可选附件引用。 */
export type BlueprintPlanningInput = Readonly<{
  /** 目标项目蓝图节点 ID。 */
  nodeId: string
  /** 节点标题；用于 LLM 策划上下文中标识节点语义。 */
  title: string
  /** 蓝图草稿种类；unknown 不得进入正式策划完成结果。 */
  kind: ProjectBlueprintNodeKind | 'unknown'
  /** 节点引用的逻辑场景，不能据此获取数据权限或推断物理来源。 */
  scenarioId?: string
  /** 节点短需求，即项目蓝图节点 description。 */
  requirement: string
  /** 策划详细说明附件引用；省略时仅使用 requirement。 */
  planningAttachmentRef?: string
}>

/** 项目策划完成动作输入；由 agent_complete 转发到领域模型。 */
export type ProjectPlanningCompletionInput = Readonly<{
  /** 策划完成摘要；由 LLM 生成，归纳整个策划过程的结论。 */
  summary?: string
}>

/** 项目策划完成动作结果；失败结果会回灌给 LLM 继续补查/补执行。 */
export type ProjectPlanningCompletionResult = Readonly<{
  /** 说明策划完整性检查是否通过。 */
  ok: true
  completed: true
  summary: string
  nodeCount: number
  blueprintKinds: readonly ProjectBlueprintNodeKind[]
}> | Readonly<{
  /** 说明策划完整性检查是否通过。 */
  ok: false
  code: string
  msg: string
  fix: string
  /** 领域模型需要的业务能力名；由 AI runtime 的知识体系翻译为具体查询和代理执行步骤。 */
  requiredCapabilities?: readonly string[]
  missingFacts?: readonly string[]
  nextStep?: string
}>

/** 固定项目身份及项目信息，不替代正式蓝图节点四组合同。 */
export type ProjectInfo = {
  /** 项目唯一 ID。 */
  projectId: string
  /** 项目名称。 */
  name: string
  /** 项目类型标识。 */
  projectType: string
  /** 项目图标名。 */
  icon?: string | undefined
  /** 项目描述，供项目蓝图、规划和 AI 设计理解项目目标。 */
  description: string
  /** 策划详细说明附件引用（文件 ID / 工作区路径等，由 IO 层约定）。 */
  planningAttachmentRef?: string | undefined
  /** 项目首页交付节点 ID。 */
  homeNodeId?: string | undefined
  /** 项目排序值。 */
  order: number
  /** 项目创建时间。 */
  createdAt?: string | undefined
  /** 项目更新时间。 */
  updatedAt?: string | undefined
}

/** 提供创建或补充项目信息所需的可选字段，可显式指定项目标识。 */
export type ProjectInfoInput = Partial<Omit<ProjectInfo, 'projectId'>> & {
  /** 可选项目 ID；未提供时由 ProjectBlueprint 构造参数补齐。 */
  projectId?: string | undefined
}

/** 纯领域构造参数（无 IO）。 */
export type ProjectBlueprintInitOptions = {
  /** 当前 ProjectBlueprint 绑定的项目 ID。 */
  projectId: string
  /** 可选项目基础信息；缺省字段由 ProjectBlueprint 使用默认值补齐。 */
  project?: ProjectInfoInput | undefined
}
