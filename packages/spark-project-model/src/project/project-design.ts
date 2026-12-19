/**
 * @module @spark-appworks/spark-project-model:project/project-design
 * 职责：项目身份、节点索引和独立页面工具owner。
 * 边界：蓝图节点与工具不互相继承，工具dirty不随树重载丢弃。
 * AI用途：经ProjectBlueprint编辑节点或打开明确pageId工具。
 */
import { deepClone } from '@spark-appworks/spark-utils'
import { ProjectBlueprintNode } from '../blueprint/project-blueprint-node'
import type { ProjectDescriptionContext, ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData, ProjectBlueprintTreeNodeLocation, ProjectPageNodeSummary } from '../blueprint/project-blueprint-node'
import type { BlueprintNodeDraftApplyResult, BlueprintNodeDraft } from '../blueprint/project-blueprint-edit'
import { applyBlueprintNodeDraftToNode } from '../blueprint/project-blueprint-edit'
import { PageTool } from '../page/page-tool'
import { appendProjectDescriptionContext, buildProjectPageSummaries, flattenProjectBlueprintTree, normalizeBlueprintTree } from '../blueprint/project-blueprint-tree'
import { ProjectBlueprintIndex } from '../blueprint/project-blueprint-index'
import type { ProjectInfo, ProjectInfoInput, ProjectBlueprintInitOptions } from './project-types'
export type { ProjectInfo, ProjectInfoInput } from './project-types'
/** 实际编辑节点实体及其分组补丁诊断。 */
export type ProjectBlueprintDesignNodeEditResult = {
  /** 本次定位或编辑所针对的蓝图节点。 */
  node: ProjectBlueprintNode;
  /** 本次节点编辑所得的变更和提示。 */
  result: BlueprintNodeDraftApplyResult
}

/** 固定项目身份下持有节点索引与独立PageTool集合，蓝图重载保留工具编辑态。 */
export class ProjectBlueprintDesign {
  readonly #projectId: string
  #info: ProjectInfo
  readonly #tools = new Map<string,PageTool>()
  readonly #nodes = new Map<string,ProjectBlueprintNode>()
  readonly #index = new ProjectBlueprintIndex(this.#nodes)
  /** 绑定明确项目身份，不捏造可保存蓝图根；节点由真实装载提供。 */
  constructor(options: ProjectBlueprintInitOptions) {
    const id = options.projectId.trim(); if (!id) throw new Error('projectId 不能为空')
    this.#projectId = id; this.#info = { projectId: id, name: id, projectType: 'app', description: '', order: 0 }; this.replaceProjectInfo(options.project ?? {})
  }
  /** 标识蓝图所属应用，区别于页面与节点标识。 */
  get projectId(): string { return this.#projectId }
  /** 项目或节点在来源记录中的名称。 */
  get name(): string { return this.#info.name }
  /** 区分应用所属的项目类型。 */
  get projectType(): string { return this.#info.projectType }
  /** 显示该入口时采用的图标引用。 */
  get icon(): string | undefined { return this.#info.icon }
  /** 供设计与策划读取的文字说明。 */
  get description(): string { return this.#info.description }
  /** 指定应用首页节点的蓝图标识。 */
  get homeNodeId(): string | undefined { return this.#info.homeNodeId }
  /** 按首页引用解析得到的节点。 */
  get homeNode(): ProjectBlueprintNode | null { return this.homeNodeId ? this.findNodeById(this.homeNodeId) : null }
  /** 作为树遍历起点的根节点。 */
  get rootNode(): ProjectBlueprintNode | null { return this.getChildNodes('')[0] ?? null }
  /** 项目在设计目录中的排序。 */
  get order(): number { return this.#info.order }
  /** 当前项目首次建立的时间。 */
  get createdAt(): string | undefined { return this.#info.createdAt }
  /** 项目最近更新的时间。 */
  get updatedAt(): string | undefined { return this.#info.updatedAt }
  /** 描述应用基本信息的项目记录。 */
  get projectInfo(): ProjectInfo { return deepClone(this.#info) }
  /** 当前设计使用的完整节点树。 */
  get blueprintTree(): ProjectBlueprintTreeData {
    const root = this.#index.buildTree()[0]
    if (!root) throw new Error('项目蓝图根节点未加载')
    return { ...deepClone(root), children: deepClone(root.children ?? []) }
  }
  /** 从蓝图提取的页面摘要列表。 */
  get pages(): Iterable<PageTool> { return this.#tools.values() }
  /** 将树节点展开供列表逐项读取。 */
  get flatRows(): ProjectBlueprintNode[] { return [...this.#nodes.values()] }
  /** 列出指定父级的直接子节点。 */
  getChildNodes(nodeId=''): ProjectBlueprintNode[] { return [...this.#index.getChildren(nodeId)] }
  /** 按蓝图结构遍历节点。 */
  forEachNode(callback: (node:ProjectBlueprintNode)=>void): void { this.#nodes.forEach(callback) }
  /** 采用新的项目记录更新应用信息。 */
  replaceProjectInfo(input: ProjectInfoInput): ProjectInfo { if (input.projectId && input.projectId !== this.projectId) throw new Error('项目ID不匹配'); this.#info = { ...this.#info, ...deepClone(input), projectId:this.projectId }; return this.projectInfo }
  /** 用已装载的完整蓝图更新节点树。 */
  replaceBlueprintTree(input: ProjectBlueprintTreeData): ProjectBlueprintTreeData {
    const root = normalizeBlueprintTree(input)
    if (root.projectId !== this.projectId) throw new Error('项目蓝图属于其他项目')
    const entries = flattenProjectBlueprintTree(root)
    for (const entry of entries) if (entry.node.projectId !== this.projectId) throw new Error(`蓝图节点属于其他项目: ${entry.node.nodeId}`)
    const previous = new Map(this.#nodes); this.#nodes.clear()
    for (const entry of entries) {
      if (entry.node.projectId !== this.projectId) throw new Error(`蓝图节点属于其他项目: ${entry.node.nodeId}`)
      const node = previous.get(entry.node.nodeId) ?? this.#instantiate(entry.node,entry.pid)
      node.rebindBlueprintNode(entry.node,entry.pid,[]); this.#nodes.set(node.id,node)
    }
    this.#index.rebuild(); this.refreshNavRefs(); return this.blueprintTree
  }
  /** 仅替换目标节点的下级内容。 */
  replaceBlueprintChildren(children: ProjectBlueprintTreeNodeData[]): ProjectBlueprintTreeData { return this.replaceBlueprintTree({ ...this.blueprintTree, children }) }
  /** 按蓝图标识查找节点。 */
  findNodeById(id:string): ProjectBlueprintNode|null { return this.#nodes.get(id.trim()) ?? null }
  /** 按节点标识定位父级与同级位置。 */
  findNodeLocation(id:string): ProjectBlueprintTreeNodeLocation|null { return this.#index.findNodeLocation(id) }
  /** 按工具标识定位已关联的页面工具。 */
  findPageTool(pageId:string): PageTool|null { return this.#tools.get(pageId.trim()) ?? null }
  /** 开启目标页面的设计上下文。 */
  openPageDesign(pageId:string): PageTool { const id=pageId.trim(); if(!id) throw new Error('pageId不能为空'); const existing=this.#tools.get(id); if(existing)return existing; const tool=new PageTool({pageId:id}); this.#tools.set(id,tool); return tool }
  /** 结束指定页面的设计会话。 */
  closePageDesign(pageId:string): void { const id=pageId.trim();if(this.#tools.get(id)?.isDirty())throw new Error('PAGE_TOOL_DIRTY: 页面工具仍有未保存编辑');this.#tools.delete(id) }
  /** 对指定节点应用已核对的编辑内容。 */
  applyBlueprintNodeEdit(input:BlueprintNodeDraft): ProjectBlueprintDesignNodeEditResult { const node=this.findNodeById(input.node.nodeId); if(!node)throw new Error(`项目节点未找到: ${input.node.nodeId}`); const result=applyBlueprintNodeDraftToNode(node,input); this.#index.rebuild(); this.refreshNavRefs(); return {node,result} }
  /** 提取供策划检查的节点信息。 */
  readPlanningProjection(): ProjectPageNodeSummary[] { return buildProjectPageSummaries(this.#index.buildTree(),{descriptionContext:this.#projectContext()}) }
  /** 在根层插入模块节点。 */
  addRootModule(createId:()=>string): ProjectBlueprintTreeNodeData { return this.#add(createId(),'module','新模块',this.rootNode?.id ?? '') }
  /** 在指定父节点下建立页面。 */
  addChildPage(createId:()=>string,parent:ProjectBlueprintTreeNodeData|null=null): ProjectBlueprintTreeNodeData { return this.#add(createId(),'page','新页面',parent?.nodeId ?? this.rootNode?.id ?? '') }
  /** 按节点标识从设计树移除目标。 */
  removeNode(id:string): ProjectBlueprintTreeNodeData|null { const node=this.findNodeById(id); if(!node)throw new Error(`项目节点未找到: ${id}`); const data=node.toNodeData(); for(const child of this.#index.collectDescendants(id))this.#nodes.delete(child.id); this.#nodes.delete(id); this.#index.rebuild(); return data }
  /** 按当前蓝图重新解析导航引用。 */
  refreshNavRefs():void {
    const visit=(pid:string,context:ProjectDescriptionContext[]):void=>{ for(const node of this.#index.getChildren(pid)){const data=node.toNodeData();const next=appendProjectDescriptionContext(context,data);node.rebindBlueprintNode(data,pid,next);visit(node.id,next)} }
    visit('',this.#projectContext());this.#index.invalidateTree()
  }
  /** 导出保留父子关系的蓝图树。 */
  toTree():ProjectBlueprintTreeNodeData[] { return deepClone(this.#index.buildTree()) }
  #projectContext():ProjectDescriptionContext[] { return this.description ? [{nodeId:this.projectId,title:this.name,nodeKind:'project',description:this.description}] : [] }
  #instantiate(data:ProjectBlueprintTreeNodeData,pid:string):ProjectBlueprintNode { return new ProjectBlueprintNode({node:data,pid}) }
  #add(nodeId:string,kind:'module'|'page',name:string,pid:string):ProjectBlueprintTreeNodeData { if(!pid)throw new Error('项目蓝图根节点未加载');if(this.#nodes.has(nodeId))throw new Error('节点ID重复');const data:ProjectBlueprintTreeNodeData={nodeId,parentNodeId:pid,projectId:this.projectId,kind,capability:{name},navigation:{title:name,order:this.#index.nextChildOrder(pid),publishInMenu:true,showChildren:true,beginGroup:false},source:{}};this.#nodes.set(nodeId,this.#instantiate(data,pid));this.#index.rebuild();this.refreshNavRefs();return data }
}
