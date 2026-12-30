/**
 * @module @spark-appworks/spark-project-model:project/project-blueprint
 * 职责：提供项目蓝图和页面配置域的 ProjectBlueprint 门面，支撑 blueprint、page content、project session 与远程 IO。
 * 边界：只描述配置和项目结构，不渲染 Vue 组件，也不直接操作 spark-data 运行态。
 * AI用途：读取、生成或同步项目页面配置时，用本模块确认项目模型字段和 IO 边界。
 */
/**
 * ProjectBlueprint — 软件项目根 class。
 *
 * 组合 design（设计内容 class 树）与 session（编辑状态）。
 */
import type { NavigationRootPlacement, ProjectBlueprintNodeKind } from '@spark-appworks/spark-utils'
import { isProjectBlueprintNodeKind } from '@spark-appworks/spark-utils'
import type { SparkNodeTree } from '@spark-appworks/spark-data'
import type { ProjectBlueprintNode } from '../blueprint/project-blueprint-node'
import { planBlueprintRevisions, type BlueprintRevisions, type BlueprintRevisionResult } from '../io/blueprint-adoption'
import { ProjectBlueprintDesign } from './project-design'
import {
  createBlueprintNodeDraft,
  blueprintDraftContentKey,
  type BlueprintNodeDraft,
  type BlueprintNodeDraftApplyResult,
} from '../blueprint/project-blueprint-edit'
import {
  readProjectNodeDescription,
} from '../blueprint/project-blueprint-node'
import type {
  ProjectBlueprintTreeData,
  ProjectBlueprintTreeNodeData,
  ProjectBlueprintTreeNodeLocation,
  ProjectPageNodeSummary,
} from '../blueprint/project-blueprint-node'
import type { PageTool } from '../page/page-tool'
import type { PageToolFileName } from '../page/page-file'
import { tryParseRuleTextError } from '../page/page-file'
import { ProjectSession } from './project-session'
import type {
  ProjectInfo,
  ProjectInfoInput,
  ProjectBlueprintEventListener,
  ProjectBlueprintInitOptions,
  ProjectActivePageProjection,
  ProjectDirtyProjection,
  ProjectBlueprintProjection,
  ProjectPageFileWriteCommand,
  BlueprintPlanningInput,
  ProjectPlanningInput,
  ProjectPlanningCompletionInput,
  ProjectPlanningCompletionResult,
} from './project-types'

export type {
  ProjectInfo,
  ProjectInfoInput,
  ProjectBlueprintEvent,
  ProjectBlueprintEventListener,
  ProjectBlueprintInitOptions,
  ProjectActivePageProjection,
  ProjectDirtyProjection,
  ProjectBlueprintProjection,
  ProjectBlueprintDirtyScope,
} from './project-types'

/** 正式项目蓝图根，组合五种节点的四组领域、独立页面工具与编辑会话；远程保存归 Workspace。 */
export class ProjectBlueprint {
    /** 管理当前应用蓝图节点、设计引用和页面工具的设计对象。 */
readonly design: ProjectBlueprintDesign
    /** 维护选中节点、活动页面及未保存标记的本次设计会话。 */
readonly session: ProjectSession

  /** 项目资料实际参与策划时的修订，独立于选择、页面编辑及整树重载。 */
  private materialRevision = 0
  private revisionCounter = 0
  private readonly listeners = new Set<ProjectBlueprintEventListener>()

  /**
   * 创建项目根模型实例。
   *
   * @param options 项目蓝图、页面三文件与会话初始化参数。
   */
  constructor(options: ProjectBlueprintInitOptions) {
    this.design = new ProjectBlueprintDesign(options)
    this.session = new ProjectSession({
      findNodeById: (nodeId) => this.design.findNodeById(nodeId),
      findPageTool: (pageId) => this.design.findPageTool(pageId),
    })
  }

  /** 区分尚未装载蓝图与已加载的空树。 */
  get hasLoadedBlueprint(): boolean { return this.design.rootNode !== null }
  /** 标明该对象代表项目蓝图。 */
  get family(): 'project' { return 'project' }
  /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
  get revision(): number { return this.revisionCounter }
  /** 项目级备用需求或附件生效并发生变化的次数，节点自身的材料由各节点跟踪。 */
  get planningMaterialRevision(): number { return this.materialRevision }
  /** 项目唯一标识，作为工作区存储锚点。 */
  get projectId(): string { return this.design.projectId }
  /** 当前应用蓝图的项目标识。 */
  get id(): string { return this.projectId }
  /** 项目或节点在来源记录中的名称。 */
  get name(): string { return this.design.name }
  /** 供导航或项目摘要展示的标题。 */
  get title(): string { return this.design.name }
  /** 区分应用所属的项目类型。 */
  get projectType(): string { return this.design.projectType }
  /** 显示该入口时采用的图标引用。 */
  get icon(): string | undefined { return this.design.icon }
  /** 供设计与策划读取的文字说明。 */
  get description(): string { return this.design.description }
  /** 指定应用首页节点的蓝图标识。 */
  get homeNodeId(): string | undefined { return this.design.homeNodeId }
  /** 按首页引用解析得到的节点。 */
  get homeNode(): ProjectBlueprintNode | null { return this.design.homeNode }
  /** 作为树遍历起点的根节点。 */
  get rootNode(): ProjectBlueprintNode | null { return this.design.rootNode }
  /** 项目在同级目录中的展示次序。 */
  get order(): number { return this.design.order }
  /** 当前项目首次建立的时间。 */
  get createdAt(): string | undefined { return this.design.createdAt }
  /** 项目最近更新的时间。 */
  get updatedAt(): string | undefined { return this.design.updatedAt }
  /** 描述应用基本信息的项目记录。 */
  get projectInfo(): ProjectInfo { return this.design.projectInfo }

  /** 项目蓝图根 DTO，含子节点树与输出布局元数据。
   *
   */
  get blueprintTree(): ProjectBlueprintTreeData { return this.design.blueprintTree }
  /** 本次编辑持有的蓝图草稿。 */
  get blueprintDraft(): BlueprintNodeDraft | null { return this.session.blueprintDraft }
  /** 指示是否正处于草稿编辑过程。 */
  get isBlueprintEditing(): boolean { return this.session.isBlueprintEditing }
  /** 检查蓝图编辑是否仍有待保存内容。 */
  get blueprintDirty(): boolean { return this.session.blueprintDirty }

/** 订阅本实例的变更通知。 */
subscribe(listener: ProjectBlueprintEventListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

    /** 按父节点标识返回直接子节点的列表副本，省略标识时读取顶层节点。 */
getChildNodes(nodeId?: string): ProjectBlueprintNode[] { return this.design.getChildNodes(nodeId) }
  /** 项目蓝图扁平节点列表，按遍历顺序排列。 */
  get flatRows(): ProjectBlueprintNode[] { return this.design.flatRows }

  /**
   * 当前活动配置页；需先 openPageDesign(pageId) 才有值。
   *
   */
  get activePage(): PageTool | null {
    return this.getActivePage()
  }
/** 按蓝图结构遍历节点。 */
forEachNode(callback: (node: ProjectBlueprintNode) => void): void { this.design.forEachNode(callback) }

  /** 采用新的项目记录更新应用信息。 */
  replaceProjectInfo(project: ProjectInfoInput): ProjectInfo {
    // 根节点未提供材料时，项目资料才是策划输入。每次有效变化均使旧审批失效，但不产生待保存的节点编辑。
    const previous = this.hasLoadedBlueprint && ('description' in project || 'planningAttachmentRef' in project)
      ? this.readProjectPlanningInput() : undefined
    const info = this.design.replaceProjectInfo(project)
    if (previous) {
      const current = this.readProjectPlanningInput()
      if (previous.requirement !== current.requirement || previous.planningAttachmentRef !== current.planningAttachmentRef) {
        this.materialRevision++
        this.emitBlueprintChanged({scope: 'root'})
      }
    }
    return info
  }

  /**
   * 替换项目蓝图根节点的 children，返回更新后的蓝图根数据。
   *
   * @param input 新的蓝图 children 树，或 `{ children }` 命令对象（与 ClassModel script 对齐）。
   */
  replaceBlueprintChildren(
    input: ProjectBlueprintTreeNodeData[] | Readonly<{ children: ProjectBlueprintTreeNodeData[] }>,
  ): ProjectBlueprintTreeData {
    const children = Array.isArray(input) ? input : input.children
    const root = this.design.replaceBlueprintChildren(children)
    this.session.markBlueprintDirty('root')
    this.emitBlueprintChanged({ scope: 'root' })
    return root
  }

/** 按蓝图标识查找节点。 */
findNodeById(nodeId: string): ProjectBlueprintNode | null { return this.design.findNodeById(nodeId) }
/** 按节点标识定位父级与同级位置。 */
findNodeLocation(nodeId: string): ProjectBlueprintTreeNodeLocation | null { return this.design.findNodeLocation(nodeId) }
/** 按工具标识定位已关联的页面工具。 */
findPageTool(pageId: string): PageTool | null {
    return this.design.findPageTool(pageId)
  }

  /**
   * 按 pageId 打开配置页设计上下文，返回 PageTool 三文件子模型。
   *
   * @param pageId 目标配置页 pageId，必须来自输入。
   */
  openPageDesign(pageId: string): PageTool { return this.design.openPageDesign(pageId) }
/** 结束指定页面的设计会话。 */
closePageDesign(pageId: string): void { this.design.closePageDesign(pageId) }

  /**
   * 读取策划轴投影：各 page/sub-page 的 description 与 descriptionContext。
   */
  readPlanningProjection(): ProjectPageNodeSummary[] { return this.design.readPlanningProjection() }

  /**
   * 读取项目级策划输入：项目蓝图根 description（短需求）+ 可选策划附件引用。
   *
   */
  readProjectPlanningInput(): ProjectPlanningInput {
    const blueprintTree = toBlueprintTreeNodeData(this.blueprintTree)
    const rootRequirement = readProjectNodeDescription(blueprintTree)
    const requirement = rootRequirement.length > 0 ? rootRequirement : this.description
    const planningAttachmentRef = resolvePlanningAttachmentRef(
      typeof blueprintTree.source['planningAttachmentRef'] === 'string' ? blueprintTree.source['planningAttachmentRef'] : undefined,
      this.projectInfo.planningAttachmentRef,
    )
    return {
      requirement,
      ...(planningAttachmentRef === undefined ? {} : { planningAttachmentRef }),
    }
  }

  /**
   * 读取单个项目蓝图节点策划输入。
   *
   * @param nodeId 目标蓝图节点 id。
   */
  readBlueprintNodePlanningInput(nodeId: string): BlueprintPlanningInput {
    const model = this.findNodeById(nodeId)
    if (model === null) throw new Error(`项目节点未找到: ${nodeId}`)
    return toBlueprintPlanningInput(model.toNodeData())
  }

  /**
   * 读取全部项目蓝图节点策划输入（扁平遍历顺序）。
   *
   */
  readBlueprintPlanningInputs(): readonly BlueprintPlanningInput[] {
    return this.flatRows.map(model => toBlueprintPlanningInput(model.toNodeData()))
  }

  /**
   * 修改本地蓝图草稿中指定非根节点的名称或说明。策划脚本由宿主限定选区并等待逐项采纳和回读。
   * @param input 一组按原节点键定位的文字修改，不能包含层级或排序。
   */
  revisePlanningNodes(input: BlueprintRevisions): BlueprintRevisionResult {
    const tree = this.blueprintTree
    const ids = this.flatRows.map(node => node.id).filter(id => id !== tree.nodeId)
    const plan = planBlueprintRevisions(tree, ids, input)
    this.replaceBlueprintChildren(plan.expectedTree.children)
    return {nodeIds: plan.commands.map(command => command.nodeId)}
  }

  /**
   * 项目策划完成动作；agent_complete 会调用它，而不是只在协议层标记结束。
   */
  completeProjectPlanning(
    input: ProjectPlanningCompletionInput = {},
  ): ProjectPlanningCompletionResult {
    const blueprintTree = this.blueprintTree
    const children = blueprintTree.children
    if (!this.blueprintDirty) {
      return {
        ok: false,
        code: 'PROJECT_PLANNING_BLUEPRINT_NOT_WRITTEN',
        msg: 'projectPlanning: blueprint children 尚未写入，不能完成。',
        fix: '需要先读取项目策划输入和蓝图策划输入，再写入具有明确 kind 的项目蓝图节点。',
        requiredCapabilities: [
          'readProjectPlanningInput',
          'readBlueprintPlanningInputs',
          'replaceBlueprintChildren',
        ],
        missingFacts: ['blueprintTree.children'],
        nextStep: '补齐项目蓝图 children，并为每个节点声明真实 kind。',
      }
    }

    const nodes = flattenProjectBlueprintNodes(children)
    if (nodes.length === 0) {
      return {
        ok: false,
        code: 'PROJECT_PLANNING_BLUEPRINT_NODES_MISSING',
        msg: 'projectPlanning: 项目蓝图没有业务节点。',
        fix: '需要写入至少一个真实业务节点，正式种类为 module/page/embedded/service/content。',
        requiredCapabilities: [
          'replaceBlueprintChildren',
        ],
        missingFacts: ['blueprintTree.children'],
        nextStep: '补齐蓝图节点后再次请求完成。',
      }
    }

    const unresolvedNodeIds = nodes
      .filter(node => !isProjectBlueprintNodeKind(node.kind))
      .map(node => node.nodeId)
    if (unresolvedNodeIds.length > 0) {
      return {
        ok: false,
        code: 'PROJECT_PLANNING_BLUEPRINT_KIND_UNRESOLVED',
        msg: 'projectPlanning: 项目蓝图包含未解析业务类型的节点。',
        fix: '根据真实产品语义为节点声明 kind；不得按 URL、层级或是否有 children 猜测。',
        requiredCapabilities: ['replaceBlueprintChildren'],
        missingFacts: unresolvedNodeIds.map(nodeId => `kind:${nodeId}`),
        nextStep: '补齐节点 kind 后再次请求完成。',
      }
    }

    const blueprintKinds = [...new Set(nodes.map(readResolvedProjectBlueprintKind))]
    const summary = input.summary?.trim()
    return {
      ok: true,
      completed: true,
      summary: summary !== undefined && summary.length > 0 ? summary : '项目策划已完成。',
      nodeCount: nodes.length,
      blueprintKinds,
    }
  }

  /**
   * 更新根模块 childPlacement（项目级 header / sidebar 布局）。
   *
   */
  applyProjectLayoutEdit(childPlacement: NavigationRootPlacement): BlueprintNodeDraftApplyResult {
    const root = this.design.rootNode
    if (!root) throw new Error('项目蓝图根节点未加载')
    const beforeKey = blueprintDraftContentKey(createBlueprintNodeDraft(root.toNodeData()))
    const draft = createBlueprintNodeDraft(root.toNodeData())
    if (!draft.node.navigation) throw new Error('节点缺少导航配置'); draft.node.navigation.placement = childPlacement === 'sidebar' ? 'left' : 'top'
    const { node, result } = this.design.applyBlueprintNodeEdit(draft)
    const nextDraft = createBlueprintNodeDraft(node.toNodeData())
    if (blueprintDraftContentKey(nextDraft) !== beforeKey) {
      this.session.markBlueprintDirty('root')
    }
    this.emitBlueprintChanged({ scope: 'root', nodeId: node.id })
    return result
  }

/** 在根层插入模块节点。 */
addRootModule(createId: () => string): ProjectBlueprintTreeNodeData {
    const node = this.design.addRootModule(createId)
    this.session.markBlueprintDirty('root')
    this.emitBlueprintChanged({ scope: 'root', nodeId: node.nodeId })
    return node
  }
/** 在指定父节点下建立页面。 */
addChildPage(createId: () => string, parent?: ProjectBlueprintTreeNodeData | null): ProjectBlueprintTreeNodeData {
    const node = this.design.addChildPage(createId, parent ?? null)
    this.session.markBlueprintDirty('root')
    this.emitBlueprintChanged({ scope: 'root', nodeId: node.nodeId })
    return node
  }
    /** 移除指定节点并同步会话选择，返回移除的节点数据或空值。 */
removeNode(nodeId: string): ProjectBlueprintTreeNodeData | null {
    const removed = this.design.removeNode(nodeId)
    this.session.syncWithModel()
    this.session.markBlueprintDirty('root')
    this.emitBlueprintChanged({ scope: 'root', nodeId })
    return removed
  }
/** 按当前蓝图重新解析导航引用。 */
refreshNavRefs(): void { this.design.refreshNavRefs() }
/** 导出保留父子关系的蓝图树。 */
toTree(): ProjectBlueprintTreeNodeData[] { return this.design.toTree() }

/** 用已装载的完整蓝图更新节点树。 */
replaceBlueprintTree(
    root: ProjectBlueprintTreeData,
    options: { selectedNodeId?: string | null; dirty?: boolean } = {},
  ): ProjectBlueprintTreeData {
    const result = this.design.replaceBlueprintTree(root)
    const selectedNodeId = options.selectedNodeId ?? null
    if (selectedNodeId && this.design.findNodeById(selectedNodeId)) {
      this.session.setSelectedNodeId(selectedNodeId)
    } else {
      this.session.setSelectedNodeId(null)
    }
    this.session.syncWithModel()
    if (options.dirty === true) this.session.markBlueprintDirty('root')
    else this.session.markBlueprintClean()
    this.design.refreshNavRefs()
    this.emitBlueprintChanged({ scope: 'root' })
    this.emitSelectionChanged()
    return result
  }

/** 更新设计会话当前定位的节点。 */
selectNode(nodeId: string | null): void {
    this.session.setSelectedNodeId(nodeId)
    this.session.setBlueprintDraft(null)
    this.emitSelectionChanged()
  }

    /** 打开并激活指定页面工具，空标识清除当前选择，可要求重开同页。 */
setActivePage(pageId: string, options: { forceReset?: boolean } = {}): void {
    const normalizedPageId = pageId.trim()
    if (!normalizedPageId) {
      this.clearActivePage()
      return
    }
    if (options.forceReset === true && this.getActivePage()?.pageId === normalizedPageId) {
      this.closePageDesign(normalizedPageId)
    }
    this.openPageDesign(normalizedPageId)
    this.session.setActivePageId(normalizedPageId)
    this.emitSelectionChanged()
  }

    /** 清除本次会话的活动页面标识并通知选择变化，保留已打开的页面工具。 */
clearActivePage(): void {
    this.session.setActivePageId(null)
    this.emitSelectionChanged()
  }

    /** 按本次会话的活动页面标识查找已打开工具，无活动页面或未命中返回 null。 */
getActivePage(): PageTool | null {
    const activePageId = this.session.session.activePageId
    if (!activePageId) return null
    return this.design.findPageTool(activePageId)
  }

/** 建立本次蓝图编辑使用的草稿。 */
beginBlueprintDraft(): BlueprintNodeDraft {
    const node = this.requireSelectedNode('未选中蓝图节点，无法开始蓝图编辑')
    return this.session.beginBlueprintDraft(createBlueprintNodeDraft(node))
  }

/** 丢弃尚未提交的蓝图修改。 */
discardBlueprintDraft(): void {
    this.session.discardBlueprintDraft()
    this.emitBlueprintChanged({ scope: 'node' })
  }

/** 清除已确认的蓝图变更标记。 */
markBlueprintClean(scope: 'root' | 'node' = 'node'): void {
    this.session.markBlueprintClean()
    this.emitBlueprintChanged({ scope })
  }

/** 对指定节点应用已核对的编辑内容。 */
applyBlueprintNodeEdit(draft: BlueprintNodeDraft): BlueprintNodeDraftApplyResult {
    const selected = this.requireSelectedNode('未选中蓝图节点，无法编辑蓝图属性')
    if (selected.nodeId !== draft.node.nodeId) {
      throw new Error(`蓝图编辑节点不匹配: ${draft.node.nodeId} != ${selected.nodeId}`)
    }
    const beforeKey = blueprintDraftContentKey(createBlueprintNodeDraft(selected))
    const { node, result } = this.design.applyBlueprintNodeEdit(draft)
    this.session.setSelectedNodeId(node.id)
    const nextDraft = createBlueprintNodeDraft(node.toNodeData())
    this.session.setBlueprintDraft(nextDraft)
    if (blueprintDraftContentKey(nextDraft) !== beforeKey) {
      this.session.markBlueprintDirty('node')
    }
    this.emitBlueprintChanged({ scope: 'node', nodeId: node.id })
    return result
  }

  /**
   * 写入指定配置页三文件文本到内存模型。
   *
   * @param command 页面文件写入命令，包含目标 pageId、文件名和新文本。
   */
  writePageFile(command: ProjectPageFileWriteCommand): void {
    const page = this.requirePageDesign(command.pageId)
    page.setFileText(command.fileName, command.text)
  }

  /**
   * 读取指定配置页三文件文本。
   *
   * @param fileName 三文件名。
   * @param pageId 可选 pageId；省略时使用当前 activePage。
   */
  readPageFileText(fileName: PageToolFileName, pageId?: string): string {
    return this.findPageDesign(pageId)?.getFileText(fileName) ?? ''
  }

    /** 当前活动页面工具已存在且标记为加载完成时才返回真。 */
isActivePageLoaded(): boolean {
    return this.getActivePage()?.isLoaded === true
  }

    /** 读取当前 rule.json 的独立树快照；修改快照不会改写 DataView。 */
getNodeTree(): SparkNodeTree | null {
    return this.getActivePage()?.getNodeTree() ?? null
  }

  /**
   * 通过 SparkNodeTree 修改当前 active 页的 rule.json 节点树。
   *
   */
  async editNodeTree(run: (tree: SparkNodeTree) => void | Promise<void>): Promise<void> {
    const page = this.requireActivePageDesign()
    await page.editNodeTree(run)
  }

/** 登记页面工具文件的内容变化。 */
markPageFileChanged(pageId: string, fileName: PageToolFileName): void {
    this.emitPageFileChanged(pageId, fileName)
  }

/** 同步页面工具的加载状态。 */
markPageLoadedChanged(pageId: string, loaded: boolean): void {
    const page = this.design.findPageTool(pageId)
    if (page) {
      if (loaded) page.markLoaded()
      else page.markUnloaded()
    }
    this.emitRuntimeChanged({ pageId })
  }

  /**
   * 读取承载轴投影：项目蓝图、选中节点与 pageDeliveries。
   *
   */
  readBlueprintProjection(): ProjectBlueprintProjection {
    const blueprintTree = this.design.blueprintTree
    const tree = blueprintTree.children
    const selectedNodeId = this.session.session.selectedNodeId
    const selectedNode = selectedNodeId
      ? this.design.findNodeById(selectedNodeId)?.toNodeData() ?? null
      : null
    const blueprintLocation = selectedNode
      ? this.design.findNodeLocation(selectedNode.nodeId)
      : null
    const blueprintDraft = selectedNode
      ? this.session.blueprintDraft ?? createBlueprintNodeDraft(selectedNode)
      : null
    const pageDeliveries = this.design.readPlanningProjection()

    return {
      blueprint: blueprintTree,
      tree,
      selectedNode,
      selectedNodeId,
      blueprintLocation,
      blueprintDraft,
      pageDeliveries,
    }
  }

/** 读取当前设计页面的摘要。 */
readActivePageProjection(): ProjectActivePageProjection {
    const activePage = this.getActivePage()
    const pageId = activePage?.pageId ?? ''
    const parseErrors: Record<PageToolFileName, string | null> = {
      'rule.json': null,
      'script.js': null,
      'style.css': null,
    }

    if (activePage) {
      parseErrors['rule.json'] = tryParseRuleTextError(activePage.getFileText('rule.json'))

    }

    return {
      pageId,
      ruleJson: activePage?.getFileText('rule.json') ?? '',
      script: activePage?.getFileText('script.js') ?? '',
      style: activePage?.getFileText('style.css') ?? '',
      parseErrors,
      isLoaded: activePage?.isLoaded === true,
    }
  }

/** 汇总项目与页面未保存内容的状态。 */
readDirtyProjection(): ProjectDirtyProjection {
    const activePage = this.getActivePage()
    const dirtyFiles = new Set<PageToolFileName>()
    if (activePage) {
      for (const name of activePage.getDirtyFileNames()) dirtyFiles.add(name)
    }
    const hasAnyFileDirty = dirtyFiles.size > 0
    const blueprintDirty = this.session.blueprintDirty
    return {
      dirtyFiles,
      hasAnyFileDirty,
      blueprintDirty,
      hasAnyDirty: [...this.design.pages].some(page=>page.isDirty()) || blueprintDirty,
    }
  }

  private requireSelectedNode(message: string): ProjectBlueprintTreeNodeData {
    const selectedNodeId = this.session.session.selectedNodeId
    if (!selectedNodeId) throw new Error(message)
    const node = this.design.findNodeById(selectedNodeId)?.toNodeData() ?? null
    if (!node) throw new Error(message)
    return node
  }

  private requirePageDesign(pageId: string | undefined): PageTool {
    const normalized = pageId?.trim() ?? this.session.session.activePageId ?? ''
    if (!normalized) throw new Error('无活动页面')
    return this.openPageDesign(normalized)
  }

  private requireActivePageDesign(): PageTool {
    const page = this.getActivePage()
    if (!page) throw new Error('无活动页面')
    return page
  }

  private findPageDesign(pageId?: string): PageTool | null {
    const normalized = pageId?.trim() ?? ''
    return normalized ? this.design.findPageTool(normalized) : this.getActivePage()
  }

  private emitBlueprintChanged(event: { scope: 'root' | 'node'; nodeId?: string }): void {
    const revision = this.nextRevision()
    const modelEvent = {
      type: 'blueprint.changed' as const,
      projectId: this.projectId,
      revision,
      scope: event.scope,
      ...(event.nodeId === undefined ? {} : { nodeId: event.nodeId }),
    }
    this.publish(modelEvent)
  }

  private emitSelectionChanged(): void {
    const revision = this.nextRevision()
    this.publish({
      type: 'selection.changed',
      projectId: this.projectId,
      revision,
      nodeId: this.session.session.selectedNodeId,
      pageId: this.session.session.activePageId,
    })
  }

  private emitPageFileChanged(pageId: string, fileName: PageToolFileName): void {
    const revision = this.nextRevision()
    this.publish({
      type: 'page.file.changed',
      projectId: this.projectId,
      revision,
      pageId,
      fileName,
    })
  }

  private emitRuntimeChanged(event: { pageId?: string }): void {
    const revision = this.nextRevision()
    this.publish({
      type: 'runtime.changed',
      projectId: this.projectId,
      revision,
      ...(event.pageId === undefined ? {} : { pageId: event.pageId }),
    })
  }

  private nextRevision(): number {
    this.revisionCounter += 1
    return this.revisionCounter
  }

  private publish(event: Parameters<ProjectBlueprintEventListener>[0]): void {
    for (const listener of this.listeners) listener(event)
  }

  /** 按选中节点定位配置页。没有选中节点时，仅允许唯一的配置入口。 */
  resolvePageDesignEntry(pageId: string): ProjectPageNodeSummary | undefined {
    const { selectedNodeId, pageDeliveries } = this.readBlueprintProjection()
    const entries = pageDeliveries.filter(item => item.pageId === pageId && item.designSurface === 'config-files'
      && (selectedNodeId === null || item.nodeId === selectedNodeId))
    return entries.length === 1 ? entries[0] : undefined
  }
}

function toBlueprintTreeNodeData(root: ProjectBlueprintTreeData): ProjectBlueprintTreeNodeData { return root }

function flattenProjectBlueprintNodes(
  nodes: readonly ProjectBlueprintTreeNodeData[],
): ProjectBlueprintTreeNodeData[] {
  const flattened: ProjectBlueprintTreeNodeData[] = []
  for (const node of nodes) {
    flattened.push(node)
    if (Array.isArray(node.children)) {
      flattened.push(...flattenProjectBlueprintNodes(node.children))
    }
  }
  return flattened
}

function readResolvedProjectBlueprintKind(node: ProjectBlueprintTreeNodeData): ProjectBlueprintNodeKind {
  const kind = node.kind
  if (!isProjectBlueprintNodeKind(kind)) {
    throw new Error(`项目蓝图节点业务类型未解析: ${node.nodeId}`)
  }
  return kind
}

function resolvePlanningAttachmentRef(
  primaryRef: string | undefined,
  fallbackRef: string | undefined,
): string | undefined {
  const primary = primaryRef?.trim()
  if (primary !== undefined && primary.length > 0) return primary
  const fallback = fallbackRef?.trim()
  return fallback === undefined || fallback.length === 0 ? undefined : fallback
}

function toBlueprintPlanningInput(node: ProjectBlueprintTreeNodeData): BlueprintPlanningInput {
  const requirement = readProjectNodeDescription(node)
  const planningAttachmentRef = resolvePlanningAttachmentRef(typeof node.source['planningAttachmentRef'] === 'string' ? node.source['planningAttachmentRef'] : undefined, undefined)
  return {
    nodeId: node.nodeId,
    title: node.navigation?.title ?? node.capability.name,
    ...(node.dataSpace?.scenarioId === undefined ? {} : {scenarioId: node.dataSpace.scenarioId}),
    kind: node.kind,
    requirement,
    ...(planningAttachmentRef === undefined ? {} : { planningAttachmentRef }),
  }
}
