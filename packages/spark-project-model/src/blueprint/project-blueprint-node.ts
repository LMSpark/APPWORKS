/**
 * @module @spark-appworks/spark-project-model:blueprint/project-blueprint-node
 * 职责：正式五种节点身份、四组数据与节点实体。
 * 边界：持久组是唯一真源，导航表面只是读投影。
 * AI用途：读取节点能力、导航、场景或原型合同。
 */
import { deepClone, isRecord } from '@spark-appworks/spark-utils'
import type { ProjectBlueprintNodeKind, RuntimeNavigationItemKind } from '@spark-appworks/spark-utils'

/** 业务能力名称、说明与交付责任；不同于导航展示标题。 */
type BlueprintCapability = {
  /** 蓝图中声明的业务能力名称。 */
  name: string;
  /** 供设计与策划读取的文字说明。 */
  description?: string;
  /** 标识该项能力的业务编码。 */
  code?: string;
  /** 能力交付负责人标识，不作为个人授权。 */
  ownerId?: string;
  /** 记录该能力的交付进展。 */
  deliveryStatus?: string
}
/** 数组下标即 Base_NavigationInfo.NavigationType 整数。0 表示嵌入，未配置时不代填。 */
export const BLUEPRINT_NAVIGATION_OPEN_MODES = Object.freeze(['embedded', 'modal', 'new-window', 'current', 'subsystem'] as const)

/** 导航展示、目标与布局，不能反向决定正式业务kind。 */
type BlueprintNavigation = {
  /** 供导航或项目摘要展示的标题。 */
  title: string;
  /** 显示该入口时采用的图标引用。 */
  icon?: string;
  /** 同级展示时的排序值。 */
  order: number;
  /** 子导航在父级界面中的放置位置。 */
  placement?: 'top' | 'left' | 'right' | 'parent' | 'tabs' | 'popup';
  /** 导航声明的页面或外部链接目标。 */
  target?: string;
  /** 移动端打开时采用的目标地址。 */
  mobileTarget?: string;
  /** 指定链接在何种容器中打开。 */
  openMode?: typeof BLUEPRINT_NAVIGATION_OPEN_MODES[number];
  /** 决定子项采用的导航展示方式。 */
  displayMode?: string;
  /** 导航内容在水平方向上的对齐方式。 */
  horizontalAlignment?: string;
  /** 控制节点是否参与菜单投影，独立于个人许可。 */
  publishInMenu: boolean;
  /** 是否展开呈现下级导航。 */
  showChildren: boolean;
  /** 是否从当前导航项开始新的分组。 */
  beginGroup: boolean
}
/** 正式场景绑定；models是后端定义依赖的只读投影，不是导航可写字段。 */
type BlueprintDataSpace = {
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string;
  /** 该场景引用的模型声明。 */
  models: ReadonlyArray<{
  /** 正式模型元数据使用的名称。 */
  metaName: string
}>
}
/** 节点原型的HTML说明，不承载运行页面定义。 */
type BlueprintPrototype = {
  /** 原型的富文本说明内容。 */
  htmlDescription?: string
}
/** 后端原始元数据读投影，写入仅限实际API允许字段。 */
type BlueprintSource = Record<string, unknown>

/** SPARK 节点四组是唯一持久合同；children 仅为树投影。 */
export type ProjectBlueprintTreeNodeData = {
  /** 在所属项目蓝图中定位节点的标识。 */
  nodeId: string
  /** 标明节点挂接的父级。 */
  parentNodeId: string
  /** 标识蓝图所属应用，区别于页面与节点标识。 */
  projectId: string
  /** 区分蓝图节点所表达的业务类别。 */
  kind: ProjectBlueprintNodeKind | 'unknown'
  /** 节点的业务说明、编码与交付信息。 */
  capability: BlueprintCapability
  /** 用于投影应用入口的导航声明。 */
  navigation?: BlueprintNavigation
  /** 节点引用的场景与模型范围。 */
  dataSpace?: BlueprintDataSpace
  /** 节点关联的原型说明。 */
  prototype?: BlueprintPrototype
  /** 用于追溯蓝图节点的原始记录信息。 */
  source: BlueprintSource
  /** 按层级组织的直接子节点。 */
  children?: ProjectBlueprintTreeNodeData[]
}
/** 正式根节点及完整children树；合成展示根不得作为持久资产写入。 */
export type ProjectBlueprintTreeData = ProjectBlueprintTreeNodeData & {
  /** 按层级组织的直接子节点。 */
  children: ProjectBlueprintTreeNodeData[]
}
/** 仅包含业务kind和正式分组的节点更新载荷。 */
export type ProjectBlueprintNodePatch = Pick<ProjectBlueprintTreeNodeData, 'kind' | 'capability' | 'navigation' | 'dataSpace' | 'prototype' | 'source'>
/** 策划交付诊断使用的门禁状态；不能据此推断真实后端写能力。 */
export type ProjectBlueprintImplGate = 'closed' | 'open'
/** 祖先及当前节点能力说明的策划上下文读投影。 */
export type ProjectDescriptionContext = {
  /** 在所属项目蓝图中定位节点的标识。 */
  nodeId: string;
  /** 供导航或项目摘要展示的标题。 */
  title: string;
  /** 决定当前节点支持的设计操作。 */
  nodeKind: string;
  /** 供设计与策划读取的文字说明。 */
  description: string
}
/** 导航交付表面，用于选择工具、原生资源或链接消费者。 */
export type ProjectPageSurface = 'config-files' | 'system-page' | 'link' | 'none'
/** 由正式节点生成的交付摘要，不是独立可写节点真源。 */
export type ProjectPageNodeSummary = Record<string, unknown> & {
  /** 定位页面工具及其文件的标识，独立于调用实例。 */
  pageId: string;
  /** 在应用内定位页面的相对路径。 */
  path: string;
  /** 供导航或项目摘要展示的标题。 */
  title: string;
  /** 在所属项目蓝图中定位节点的标识。 */
  nodeId: string;
  /** 决定当前节点支持的设计操作。 */
  nodeKind: RuntimeNavigationItemKind;
  /** 该节点可进入的设计界面。 */
  designSurface: ProjectPageSurface;
  /** 供设计与策划读取的文字说明。 */
  description: string;
  /** 指向策划附件的引用。 */
  planningAttachmentRef?: string;
  /** 生成节点说明时使用的上下文。 */
  descriptionContext: ProjectDescriptionContext[];
  /** 合并上下文后供下游消费的有效说明。 */
  effectiveDescription: string;
  /** 限制节点进入实施阶段的条件。 */
  implGate?: ProjectBlueprintImplGate;
  /** 标记上游依赖是否已满足实施要求。 */
  upstreamContractsSatisfied?: boolean;
  /** 显示该入口时采用的图标引用。 */
  icon?: string
}
/** 节点在树中的父节点和兄弟位置，移动由Workspace提交。 */
export type ProjectBlueprintTreeNodeLocation = {
  /** 本次定位或编辑所针对的蓝图节点。 */
  node: ProjectBlueprintTreeNodeData;
  /** 定位结果中目标的直接父节点。 */
  parent: ProjectBlueprintTreeNodeData | null;
  /** 用于查找所在子列表的父节点标识。 */
  parentId: string | null;
  /** 节点在同级列表中的位置。 */
  index: number
}
/** 构造节点的正式数据、明确父身份与策划说明上下文。 */
export type ProjectBlueprintNodeModelOptions = {
  /** 本次定位或编辑所针对的蓝图节点。 */
  node: ProjectBlueprintTreeNodeData;
  /** 指向父节点，用于重建树结构。 */
  pid: string;
  /** 生成节点说明时使用的上下文。 */
  descriptionContext?: readonly ProjectDescriptionContext[]
}

export function normalizePid(value: string | null | undefined): string { return value?.trim() ?? '' }
export function readProjectNodeDescription(node: ProjectBlueprintTreeNodeData | null | undefined): string { return node?.capability.description?.trim() ?? '' }
export function formatProjectDescriptionContext(context: readonly ProjectDescriptionContext[]): string { return context.map(item => `${item.title}: ${item.description}`).join('\n') }
export function isProjectBlueprintTreeNodeData(value: unknown): value is ProjectBlueprintTreeNodeData {
  if (!isRecord(value) || typeof value['kind'] !== 'string' || typeof value['nodeId'] !== 'string' || typeof value['parentNodeId'] !== 'string' || typeof value['projectId'] !== 'string' || !isRecord(value['capability']) || typeof value['capability']['name'] !== 'string' || !isRecord(value['source'])) return false
  return value['children'] === undefined || (Array.isArray(value['children']) && value['children'].every(isProjectBlueprintTreeNodeData))
}
/** UI 导航表面从正式 kind/target 投影，不能再反向决定业务种类。 */
export function projectNodeDeliveryKind(node: ProjectBlueprintTreeNodeData): RuntimeNavigationItemKind {
  if (node.kind === 'module') return 'module'
  if (node.kind === 'embedded') return 'link'
  if (node.kind === 'service') return 'system-action'
  return node.navigation?.target?.startsWith('cfg:') === true || node.navigation?.target?.startsWith('/__page/') === true ? 'page' : 'system-page'
}
function snapshot(node: ProjectBlueprintTreeNodeData): ProjectBlueprintTreeNodeData { const result = deepClone(node); delete result.children; return result }

/** 比对入口、发布指针和逻辑数据引用。模型无序，重复次数仍须相等。 */
function sameInvocation(original: ProjectBlueprintTreeNodeData, current: ProjectBlueprintTreeNodeData): boolean {
  const before = original.navigation
  const after = current.navigation
  if ((original.source['VersionId'] ?? '') !== (current.source['VersionId'] ?? '') ||
    before?.target !== after?.target || before?.mobileTarget !== after?.mobileTarget ||
    before?.publishInMenu !== after?.publishInMenu || before?.openMode !== after?.openMode ||
    original.dataSpace?.scenarioId !== current.dataSpace?.scenarioId) return false
  const left = original.dataSpace?.models ?? []
  const right = current.dataSpace?.models ?? []
  if (left.length !== right.length) return false
  if (left.every((model, index) => model.metaName === right[index]?.metaName)) return true
  const names = right.map(model => model.metaName).sort()
  return left.map(model => model.metaName).sort().every((name, index) => name === names[index])
}

/** 正式节点四组数据的唯一内存owner；id/title等仅是UI读投影，不持页面工具。 */
export class ProjectBlueprintNode {
  #node: ProjectBlueprintTreeNodeData
  /** 仅跟踪本节点的策划材料与归属，独立于工作区编辑状态。 */
  #materialRevision = 0
  /** 入口或绑定发生变化后，即使恢复原值，也不复用此前的审查。 */
  #invocationRevision = 0
  #descriptionContext: ProjectDescriptionContext[]
  /** 复制正式节点数据，绑定明确父身份及说明上下文。 */
  constructor(options: ProjectBlueprintNodeModelOptions) { this.#node = snapshot(options.node); this.#node.parentNodeId = normalizePid(options.pid); this.#descriptionContext = [...(options.descriptionContext ?? [])] }
  /** 节点在所属蓝图内的唯一标识。 */
  get id(): string { return this.#node.nodeId }
  /** 指向父节点，用于重建树结构。 */
  get pid(): string { return this.#node.parentNodeId }
  /** 区分蓝图节点所表达的业务类别。 */
  get kind(): ProjectBlueprintTreeNodeData['kind'] { return this.#node.kind }
  /** 节点所代表的能力名称。 */
  get name(): string { return this.#node.capability.name }
  /** 供导航或项目摘要展示的标题。 */
  get title(): string { return this.#node.navigation?.title ?? this.name }
  /** 决定当前节点支持的设计操作。 */
  get nodeKind(): RuntimeNavigationItemKind { return projectNodeDeliveryKind(this.#node) }
  /** 在应用内定位页面的相对路径。 */
  get path(): string | undefined { return this.#node.navigation?.target }
  /** 显示该入口时采用的图标引用。 */
  get icon(): string | undefined { return this.#node.navigation?.icon }
  /** 供设计与策划读取的文字说明。 */
  get description(): string { return readProjectNodeDescription(this.#node) }
  /** 同级展示时的排序值。 */
  get order(): number { return this.#node.navigation?.order ?? 0 }
  /** 节点来源记录的版本。 */
  get version(): string | undefined { return typeof this.#node.source['VersionId'] === 'string' ? this.#node.source['VersionId'] : undefined }
  /** 指向策划附件的引用。 */
  get planningAttachmentRef(): string | undefined { return typeof this.#node.source['planningAttachmentRef'] === 'string' ? this.#node.source['planningAttachmentRef'] : undefined }
  /** 限制节点进入实施阶段的条件。 */
  get implGate(): ProjectBlueprintImplGate { return this.#node.source['implGate'] === 'open' ? 'open' : 'closed' }
  /** 标记上游依赖是否已满足实施要求。 */
  get upstreamContractsSatisfied(): boolean { return this.#node.source['upstreamContractsSatisfied'] === true }
  /** 合并上下文后供下游消费的有效说明。 */
  protected get effectiveDescription(): string { return formatProjectDescriptionContext(this.#descriptionContext) }
  /** 生成节点说明时使用的上下文。 */
  protected get descriptionContext(): ProjectDescriptionContext[] { return [...this.#descriptionContext] }
  /** 导出供蓝图树使用的节点数据。 */
  toNodeData(): ProjectBlueprintTreeNodeData { return snapshot(this.#node) }
  /** 核对正式回读的调用内容，允许本次命令按批准范围修改名称和说明。 */
  captureInvocation(): (current: ProjectBlueprintTreeNodeData) => boolean {
    const original = this.#node
    return current => sameInvocation(original, current)
  }

  /** 固定本实例的策划来源。祖先只贡献路径材料，目标还须保留原入口及场景。 */
  capturePlanningSource(scope: 'ancestor' | 'target'): () => boolean {
    const material = this.#materialRevision
    const invocation = this.#invocationRevision
    return () => material === this.#materialRevision && (scope === 'ancestor' || invocation === this.#invocationRevision)
  }

  /** 局部编辑和整树重绑共用同一比较。相同内容刷新不使审查失效。 */
  private replaceNode(next: ProjectBlueprintTreeNodeData): void {
    const previous = this.#node
    if (previous.nodeId !== next.nodeId || previous.projectId !== next.projectId ||
      previous.parentNodeId !== next.parentNodeId || previous.kind !== next.kind ||
      previous.capability.name !== next.capability.name || this.title !== (next.navigation?.title ?? next.capability.name) ||
      this.description !== readProjectNodeDescription(next) ||
      previous.source['planningAttachmentRef'] !== next.source['planningAttachmentRef'] ||
      (previous.source['VersionId'] ?? '') !== (next.source['VersionId'] ?? '')) this.#materialRevision++
    if (!sameInvocation(previous, next)) this.#invocationRevision++
    this.#node = next
  }

  /** 把已核对的变更合入当前节点。 */
  applyBlueprintPatch(patch: ProjectBlueprintNodePatch): void {
    this.replaceNode(snapshot({ nodeId: this.id, parentNodeId: this.pid, projectId: this.#node.projectId, ...patch }))
  }
  /** 将节点模型重新绑定至当前蓝图数据。 */
  rebindBlueprintNode(node: ProjectBlueprintTreeNodeData, pid: string, context: readonly ProjectDescriptionContext[]): void {
    const next = snapshot(node)
    next.parentNodeId = normalizePid(pid)
    this.replaceNode(next)
    this.#descriptionContext = [...context]
  }
}
