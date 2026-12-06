/**
 * @module app:lowcode/project/blueprint-workspace-dataview
 * 职责：通过当前项目的蓝图 DataView 统一查询、编辑覆盖、取消和 DataSet 保存，并提供同源树投影。
 * 蓝图 DataView owner 租约只由本类签发。
 * 边界：项目蓝图绑定正式 Base_NavigationInfo；不复制业务草稿。页面运行时不进入本类主体。
 * 字段读写只依据当前 DataView 查询结果，不将仓内只读资源解释为数据库权限。
 * 树读取、叶子删除与移动、模块新增、子节点新增、批量新增与保存回读分别由 `blueprint-workspace/` 下的协作者承担；
 * 本类持有共享状态（代次、选中节点、树已加载标记、未确认账本），协作者只经具名宿主读取，并各自独占本簇私有状态。
 */
import {buildDataViewKey, DataViewFilter, RequestState, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import {decodeProjectBlueprintRows, validateProjectBlueprintRecords, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import type {PageRuntime, ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData, ProjectWorkspace} from '@spark-appworks/spark-project-model'
import {BlueprintOwnerLeaseIssuer, type AcquireBlueprintOwnerLeaseInput, type BlueprintOwnerLease, type ResumeBlueprintOwnerLeaseInput} from '@/platform-adapters/project/blueprint-owner-lease'
import type {BlueprintDataSpaceImpact} from '@/platform-adapters/project/blueprint-data-space-impact'
import {diffBlueprintNodeForm, readBlueprintNodeForm, type BlueprintNodeDataBatchItem, type BlueprintNodeFormData} from '@/platform-adapters/project/blueprint-node-form'
import type {BlueprintChildNodeCreate, BlueprintChildNodeCreateAtParent} from '@/platform-adapters/project/blueprint-child-node'
import type {BlueprintModuleCreateCandidate} from '@/platform-adapters/project/blueprint-module-candidate'
import type {BlueprintLeafMoveBatchOptions} from '@/platform-adapters/project/blueprint-leaf-move'
import {newBlueprintBindingId, verifyBlueprintBindingCandidates} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import {BlueprintUnconfirmedLedger} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-ledger'
import {BLUEPRINT_WORKSPACE_MAX_ROWS, BLUEPRINT_WORKSPACE_MODEL_NAME, BLUEPRINT_WORKSPACE_VIEW_NAME} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-shared'
import {discardRejectedBlueprintSave} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt'
import {BlueprintWorkspaceTreeLoader} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-tree-loader'
import {BlueprintWorkspaceLeafCommands, type BlueprintLeafDeleteCommand} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-leaf-commands'
import {BlueprintWorkspaceModuleCreation} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-module-creation'
import {BlueprintWorkspaceChildNodes} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes'
import {BlueprintWorkspaceChildBatch} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch'
import {BlueprintWorkspaceSave, type SelectedNodeSaveProgress} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-save'
export type {BlueprintDataSpaceImpact} from '@/platform-adapters/project/blueprint-data-space-impact'
export type {BlueprintNodeDataBatchItem, BlueprintNodeFormData} from '@/platform-adapters/project/blueprint-node-form'
export type {BlueprintChildNodeCreate, BlueprintChildNodeCreateAtParent} from '@/platform-adapters/project/blueprint-child-node'
export type {BlueprintModuleCreateCandidate} from '@/platform-adapters/project/blueprint-module-candidate'
export type {BlueprintLeafMoveBatchCommand, BlueprintLeafMoveBatchOptions} from '@/platform-adapters/project/blueprint-leaf-move'
export const BLUEPRINT_WORKSPACE_FIELD_NAMES = Object.freeze([
  'rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'funCode', 'FunName', 'memo', 'htmlDesc', 'conid', 'conType', 'NavigationUrl', 'VersionId',
  'DifficultyFactor', 'Manhour', 'Number', 'Sum', 'Total', 'personCharge', 'status', 'IsShowAtNav', 'NavigationType',
  'NavigationImageWxz', 'MobileUrl', 'IsShowChildItem', 'BeginGroup', 'NavigationShowType', 'ChildItemLocation',
  'HorizontalAlignment',
] as const)

const MODEL_NAME = BLUEPRINT_WORKSPACE_MODEL_NAME
const VIEW_NAME = BLUEPRINT_WORKSPACE_VIEW_NAME

/** 一个已查询目标的 DataView 编辑入口；正式元数据和查询权限均由原 DataSpace owner 提供。 */
export class BlueprintWorkspaceDataView {
  static readonly #ownerLeases = new BlueprintOwnerLeaseIssuer()
  /** 创建编辑 owner，场景目录与蓝图视图都属于同一个页面运行实例。 */
  static forEditing(dataSet: DataSet, projectId: string, options: Readonly<{
    assertCurrent: () => void; dataSpaceCatalog: () => DataView | undefined
  }>): BlueprintWorkspaceDataView {
    const owner = new BlueprintWorkspaceDataView(dataSet, projectId, options.assertCurrent)
    owner.#dataSpaceCatalog = options.dataSpaceCatalog
    return owner
  }
  /** 同一工作区与 scope key 上已停放、尚未被接管的租约。 */
  static findOwnerLease(workspace: ProjectWorkspace, key: string): BlueprintOwnerLease | undefined {
    return BlueprintWorkspaceDataView.#ownerLeases.find(workspace, key)
  }
  /** 新建租约并登记。key 已被占用时失败，不覆盖另一工作区持有的 owner。 */
  static acquire(input: AcquireBlueprintOwnerLeaseInput): BlueprintOwnerLease {
    return BlueprintWorkspaceDataView.#ownerLeases.acquire(input)
  }
  /** 续接已停放的同项目租约。另一认证上下文或已被接管时失败。 */
  static resume(input: ResumeBlueprintOwnerLeaseInput): number {
    return BlueprintWorkspaceDataView.#ownerLeases.resume(input)
  }
  /** 解除登记。调用方负责在此之前处置 DataView 与页面运行时会话。 */
  static release(lease: BlueprintOwnerLease): void {
    BlueprintWorkspaceDataView.#ownerLeases.release(lease)
  }
  /** 当前租约仍由同项目工作区持有。 */
  static assertHeld(lease: BlueprintOwnerLease): void {
    BlueprintWorkspaceDataView.#ownerLeases.assertHeld(lease)
  }
  /** 捕获一次文件操作的代次。代次变化后原操作失败。 */
  static captureOwnerLeaseOperation(lease: BlueprintOwnerLease): () => void {
    return BlueprintWorkspaceDataView.#ownerLeases.captureOperation(lease)
  }
  /** 页面文件绑定使用的当前性核验，跟随租约持有者而不是绑定时的工作区实例。 */
  static ownerLeasePageFileScope(lease: BlueprintOwnerLease) {
    return BlueprintWorkspaceDataView.#ownerLeases.pageFileScope(lease)
  }
  readonly view: DataView
  #projectId: string
  #tableName = MODEL_NAME
  #viewId = VIEW_NAME
  #nodeId = ''
  #revision = 0
  #disposed = false
  #treeQueryLoaded = false
  #loadInFlight: Promise<unknown> | undefined
  #queryOutputFields: ReadonlySet<string>
  #dataSpaceCatalog: (() => DataView | undefined) | undefined
  /** 一次原提交的未确认行身份、字段快照与批量暂存阻断；由本类持有，只交给下列协作者。 */
  readonly #ledger = new BlueprintUnconfirmedLedger()
  readonly #tree: BlueprintWorkspaceTreeLoader
  readonly #leaf: BlueprintWorkspaceLeafCommands
  readonly #modules: BlueprintWorkspaceModuleCreation
  readonly #children: BlueprintWorkspaceChildNodes
  readonly #batch: BlueprintWorkspaceChildBatch
  readonly #saves: BlueprintWorkspaceSave

  public constructor(
    public readonly dataSet: DataSet,
    projectId: string,
    private assertCurrent: () => void,
  ) {
    this.#projectId = projectId.trim()
    if (!this.#projectId) throw new Error('蓝图 DataView 缺少项目身份')
    if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY) throw new Error('蓝图 DataView 场景身份不匹配')
    const table = dataSet.getTable(MODEL_NAME)
    const view = dataSet.getView(MODEL_NAME, VIEW_NAME)
    if (!table || !view || table.modelBinding?.modelName !== MODEL_NAME || !table.modelBinding.modelId.trim()) {
      throw new Error('蓝图 DataView 未绑定正式 Base_NavigationInfo 模型')
    }
    this.view = view
    this.view.commitMode = 'staged'
    const queryOutputFields = new Set(this.view.queryColumns.map(column => column.name))
    const queryFields = BLUEPRINT_WORKSPACE_FIELD_NAMES.filter(field => queryOutputFields.has(field))
    this.#queryOutputFields = new Set(queryFields)
    if (!queryOutputFields.has('rowid') || !queryOutputFields.has('SysId')) {
      throw new Error('蓝图 DataView 缺少正式可输出的 rowid 或 SysId')
    }
    this.view.autoLoad = false
    this.view.queryConfig = {...this.view.queryConfig, fields: queryFields, allPages: false, maxRows: BLUEPRINT_WORKSPACE_MAX_ROWS, autoQuery: false}
    const host = this.createHost()
    this.#tree = new BlueprintWorkspaceTreeLoader({...host, projectedRecords: () => this.projectedRecords()})
    this.#leaf = new BlueprintWorkspaceLeafCommands({
      ...host,
      clearNodeId: () => {this.#nodeId = ''},
      readTreeRows: (revision, selectedNodeId, parents) => this.#tree.readTreeRows(revision, selectedNodeId, parents),
      queryProjectRows: (revision, selectedNodeId) => this.#tree.queryProjectRows(revision, selectedNodeId),
      forgetLazyParent: parentId => this.#tree.forgetParent(parentId),
      hasPendingChildBatch: () => this.#batch.hasPendingBatch,
      saveIds: (targetIds, expectedSavedCount) => this.#saves.saveIds(targetIds, expectedSavedCount),
      orderValue: order => this.orderValue(order),
    }, this.#ledger)
    this.#modules = new BlueprintWorkspaceModuleCreation({
      ...host,
      lazyIdle: () => this.#tree.lazyIdle(),
      refreshView: () => this.#tree.refreshView(),
      saveIds: targetIds => this.#saves.saveIds(targetIds),
      orderValue: (order, field) => this.orderValue(order, field),
      hasPendingBlueprintCommand: () => this.hasPendingBlueprintCommand,
      addRootModule: (fields, explicitNodeId) => this.addRootModule(fields, explicitNodeId),
      addModuleNode: (parentNodeId, fields, explicitNodeId) => this.addModuleNode(parentNodeId, fields, explicitNodeId),
    }, this.#ledger)
    this.#children = new BlueprintWorkspaceChildNodes({
      ...host,
      lazyIdle: () => this.#tree.lazyIdle(),
      refreshView: () => this.#tree.refreshView(),
      requireCurrentParent: parentNodeId => this.requireCurrentParent(parentNodeId),
      orderValue: (order, field) => this.orderValue(order, field),
      markLazyParentLoaded: parentNodeId => this.#tree.markParentLoaded(parentNodeId),
      hasPendingChildCreate: () => this.hasPendingChildCreate,
      loadChildren: nodeId => this.loadChildren(nodeId),
      assertCanAddChild: parentNodeId => this.assertCanAddChild(parentNodeId),
      preflightChildNode: (parentNodeId, input) => this.preflightChildNode(parentNodeId, input),
      verifyChildBindings: fields => this.verifyChildBindings(fields),
      addChildNode: (parentNodeId, input, explicitNodeId) => this.addChildNode(parentNodeId, input, explicitNodeId),
      settleDispatchedModuleCandidate: id => this.#modules.settleDispatchedModuleCandidate(id),
    }, this.#ledger)
    this.#batch = new BlueprintWorkspaceChildBatch({
      ...host,
      requireCurrentParent: parentNodeId => this.requireCurrentParent(parentNodeId),
      currentRow: () => this.currentRow(),
      requireRowKey: row => this.requireRowKey(row),
      queryProjectRows: (revision, selectedNodeId) => this.#tree.queryProjectRows(revision, selectedNodeId),
      hasPendingChildNode: () => this.#children.hasPendingChild,
      preflightChildNode: (parentNodeId, input) => this.preflightChildNode(parentNodeId, input),
      verifyChildBindings: fields => this.verifyChildBindings(fields),
      load: nodeId => this.load(nodeId),
      preflightNodeData: next => this.preflightNodeData(next),
      preflightNodeDataBatch: nodes => this.preflightNodeDataBatch(nodes),
      updateNodeDataBatch: prepared => this.updateNodeDataBatch(prepared),
    }, this.#ledger)
    this.#saves = new BlueprintWorkspaceSave({
      ...host,
      lazyIdle: () => this.#tree.lazyIdle(),
      refreshView: () => this.#tree.refreshView(),
      currentRow: () => this.currentRow(),
      requireRowKey: row => this.requireRowKey(row),
      dataSpaceCatalog: () => this.#dataSpaceCatalog?.(),
      clearPendingRoot: () => this.#modules.clearPendingRoot(),
    }, this.#ledger)
  }

  public get projectId(): string {return this.#projectId}
  /** Standard component binding for this owner's formal model view. */
  public get standardComponentBinding(): Readonly<{dataViewKey?: string}> {
    const scenarioId=this.view.dataSet?.scenarioId
    const modelName=this.view.dataTable?.modelBinding?.modelName
    if(scenarioId&&modelName)return {dataViewKey:buildDataViewKey(modelName,this.view.viewId,scenarioId)}
    return {}
  }
  /** Rebind the parked owner to a newly acquired same-project 蓝图 scope. */
  public rebindScope(assertCurrent: () => void): void {
    if (this.#disposed) throw new Error('蓝图 DataView owner 已释放，不能重新绑定作用域')
    this.assertCurrent = assertCurrent
  }
  public get nodeId(): string {return this.#nodeId}
  public get row(): DataRow | undefined {
    const row=this.view.currentRow
    return row?.['rowid']===this.#nodeId&&row['SysId']===this.#projectId?row:undefined
  }
  /** 当前节点可读的已确认空间，以及是否存在待保存或待回读的绑定。 */
  public get dataSpaceBinding(): Readonly<{persistedId: string; pending: boolean}> {
    const row = this.row
    const id = row ? this.requireRowKey(row) : this.#nodeId
    const awaitingReadback = Object.hasOwn(this.#ledger.patches.get(id) ?? {}, 'conid')
    if (!row) return {persistedId: '', pending: awaitingReadback}
    const staged = this.view.dirtyTracking.isDirty(id) ? this.view.getDirtyChanges(id)['conid'] : undefined
    const editing = this.view.getEditingPatch(id)
    const pending = awaitingReadback || staged !== undefined || Object.hasOwn(editing ?? {}, 'conid')
    if (!this.canRead('conid')) return {persistedId: '', pending}
    const original = awaitingReadback ? this.#ledger.originalDataSpaceBinding(id) : staged ? staged.from : row['conid']
    return {persistedId: typeof original === 'string' ? original.trim() : '', pending}
  }
  public get hasTreeProjection(): boolean {return this.#treeQueryLoaded}
  public get dirty(): boolean {
    if(this.#ledger.ids.length>0)return true
    if(this.#ledger.stageBlocked)return true
    if(this.#children.hasPendingChild||this.#batch.hasPendingBatch)return true
    if(this.#leaf.pendingDeleteId!==undefined)return true
    if (this.hasUnconfirmedSave) return true
    return this.view.rows.some(row => {const id=this.view.getPkKey(row);return id!==undefined&&(this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id))})
  }
  public get hasUnconfirmedSave(): boolean {return this.view.hasUnconfirmedSave}
  /** Keep the owner mounted while a write receipt or its required readback is unresolved. */
  public get hasPendingBlueprintCommand(): boolean {
    return this.hasUnconfirmedSave || this.#modules.hasPendingRoot || this.#children.hasPendingChild
      || this.#batch.hasPendingBatch || this.#leaf.pendingDeleteId !== undefined || this.#ledger.ids.length > 0 || this.#ledger.stageBlocked
  }
  public get isBusy(): boolean {return this.view.mutating || this.view.requestState === RequestState.Loading}

  public async load(nodeId: string): Promise<void> {
    this.assertUsable()
    const targetNodeId = nodeId.trim()
    if (!targetNodeId) throw new Error('蓝图 DataView 缺少节点身份')
    // Advance the generation and clear the visible row before checking busy state:
    // even a rejected B selection must fence an in-flight A response.
    const revision = ++this.#revision
    if (this.dirty) throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    this.#nodeId = targetNodeId
    this.view.setCurrentRow(null)
    if(this.#treeQueryLoaded){
      const row=this.view.rows.find(candidate=>candidate['rowid']===targetNodeId&&candidate['SysId']===this.#projectId)
      if(!row)throw new Error(`蓝图 DataView 项目树未返回目标行 ${targetNodeId}`)
      if(this.view.fieldAccess(row,'rowid').read!=='visible'||this.view.fieldAccess(row,'SysId').read!=='visible')throw new Error('蓝图 DataView 当前行身份不可读')
      this.view.setCurrentRow(row)
      return
    }
    if(this.view.mutating)throw new Error('蓝图 DataView 正在保存；旧目标结果已失效')
    if(this.isBusy){
      const pending=this.#loadInFlight
      if(!pending)throw new Error('蓝图 DataView 正在查询且没有可等待的请求；旧目标结果已失效')
      await pending.catch(()=>undefined)
      this.assertTarget(revision,targetNodeId)
    }
    this.#treeQueryLoaded=false
    this.#tree.resetLazy()
    this.view.filterExpression = DataViewFilter.group({logic: 'and', filters: [
      DataViewFilter.condition({field: 'SysId', operator: 'eq', value: this.#projectId}).toJSON(),
      DataViewFilter.condition({field: 'rowid', operator: 'eq', value: targetNodeId}).toJSON(),
    ]}).toJSON()
    const pending=this.view.refresh()
    this.#loadInFlight=pending
    try{await pending}finally{if(this.#loadInFlight===pending)this.#loadInFlight=undefined}
    this.assertTarget(revision, targetNodeId)
    if (this.view.loadingError) throw this.view.loadingError
    if (this.view.rows.length !== 1) throw new Error(`蓝图 DataView 应返回唯一目标，实际返回 ${this.view.rows.length} 行`)
    const row = this.view.rows[0]
    if (row?.['rowid'] !== targetNodeId || row['SysId'] !== this.#projectId
      || this.view.fieldAccess(row, 'rowid').read !== 'visible' || this.view.fieldAccess(row, 'SysId').read !== 'visible') {
      throw new Error('蓝图 DataView 返回了身份不匹配或不可读的目标行')
    }
    this.view.setCurrentRow(row)
  }

  /** Load the displayed tree through the same bound DataView owner used by edits. */
  public loadProjectTree(): Promise<ProjectBlueprintTreeData> {
    return this.#tree.loadProjectTree()
  }

  /** 是否处于按父节点懒加载的项目树模式。 */
  public get isLazyTree(): boolean {return this.#tree.isLazy}

  /** 懒加载模式下某节点的直接子行是否已由原 DataView 装载；完整树模式恒为 true。 */
  public childrenLoaded(nodeId: string): boolean {
    return this.#tree.childrenLoaded(nodeId)
  }

  /**
   * 沿同一 DataView owner 只读取根层与根节点的直接子行（下一层预读用于判定可展开），后续按父节点增量装载。
   * @returns 当前已装载行的树投影；项目没有可读根节点时返回 undefined。
   */
  public loadProjectTreeLazy(): Promise<ProjectBlueprintTreeData | undefined> {
    return this.#tree.loadProjectTreeLazy()
  }

  /** 懒加载一个节点的直接子行，并预读这些子行的下一层以判定是否可展开；已装载的父节点不会重复查询。 */
  public loadChildren(nodeId: string): Promise<void> {
    return this.#tree.loadChildren(nodeId)
  }

  /**
   * 按 nodeId 沿父链定位：缺失的祖先逐级按 rowid 读取，再自顶向下装载各祖先的直接子行。
   * @returns 自根到目标的节点身份链。
   */
  public locateNode(nodeId: string): Promise<readonly string[]> {
    return this.#tree.locateNode(nodeId)
  }

  /**
   * 数据空间影响范围：沿原 DataView 读取当前项目中正式 conid 等于目标的全部节点及其完整父链（懒加载模式增量装载，
   * 与 locateNode 同口径补齐祖先的直接子行）；conid 不可读即失败，不以缺失字段推断“未绑定”。
   * @returns 按功能路径排序的节点身份、功能路径与导航地址。
   */
  public readDataSpaceImpact(dataSpaceId: string): Promise<readonly BlueprintDataSpaceImpact[]> {
    return this.#tree.readDataSpaceImpact(dataSpaceId)
  }

  /** Load the same permission-filtered records for consumers that need rows instead of a tree. */
  public loadProjectRecords(): Promise<readonly ProjectBlueprintRecord[]> {
    return this.#tree.loadProjectRecords()
  }

  /** Delete one ordinary leaf through the current project tree DataView and confirm it by readback. */
  public removeLeafNode(command: BlueprintLeafDeleteCommand):Promise<ProjectBlueprintTreeData>{
    return this.#leaf.removeLeafNode(command)
  }

  /** Temporarily widens this same DataView to project rows and stages a permission-checked move. */
  public moveNode(nodeId: string, parentId: string | null, index: number): Promise<void> {
    return this.#leaf.moveNode(nodeId, parentId, index)
  }

  /** Resolve a renderer drop against fresh rows from this same DataView, then stage its permission-checked move. */
  public moveNodeRelative(command:Readonly<{nodeId:string;targetNodeId:string;position:'before'|'after'|'inner'}>):Promise<void>{
    return this.#leaf.moveNodeRelative(command)
  }

  /** Preflight, stage and save one AI pure leaf-move/reorder command through this DataView. */
  public applyLeafMoveBatch(options:BlueprintLeafMoveBatchOptions):Promise<void>{
    return this.#leaf.applyLeafMoveBatch(options)
  }

  /** Create an unmounted root module through the current formal Base_NavigationInfo query owner; returns its formal row id. */
  public addRootModule(fields?: Readonly<Record<string, unknown>>, explicitNodeId?: string): Promise<string|number> {
    return this.#modules.addRootModule(fields, explicitNodeId)
  }

  public hasOutput(field: string): boolean {
    return this.#queryOutputFields.has(field)
  }

  public get hasPendingRootCreate(): boolean {return this.#modules.hasPendingRoot}
  public get hasPendingChildCreate():boolean{return this.#children.hasPendingChild||this.#batch.hasPendingBatch}

  /** Allocate a stable formal node identity before rendering one page candidate DataView row. */
  public createModuleCandidateId():string{
    return this.#modules.createModuleCandidateId()
  }

  /** Submit the exact candidate row proof, retaining only its dispatched identity and wire payload for unknown recovery. */
  public saveModuleCandidate(proof:BlueprintModuleCreateCandidate):Promise<string>{
    return this.#modules.saveModuleCandidate(proof)
  }

  /** Preflight and submit several stable leaf IDs under one existing parent in one DataSet batch. */
  public async addChildNodes(parentNodeId:string,children:readonly BlueprintChildNodeCreate[]):Promise<ReadonlyArray<string|number>>{
    const parentId=parentNodeId.trim()
    if(!parentId||parentId!==parentNodeId)throw new Error('蓝图 DataView 批量新增父节点身份无效')
    return this.addChildNodesAcrossParents(children.map(child=>({...child,parentNodeId:parentId})))
  }

  /** Preflight and submit stable leaf IDs under multiple existing parents in one DataSet batch. */
  public addChildNodesAcrossParents(children:readonly BlueprintChildNodeCreateAtParent[]):Promise<ReadonlyArray<string|number>>{
    return this.#batch.addChildNodesAcrossParents(children)
  }

  /** Preflight, stage, and save creates plus existing leaf updates as one DataSet view batch. */
  public addAndUpdateChildNodes(children:readonly BlueprintChildNodeCreateAtParent[],updates:readonly BlueprintNodeFormData[],beforeStage?:()=>boolean):Promise<ReadonlyArray<string|number>>{
    return this.#batch.addAndUpdateChildNodes(children,updates,beforeStage)
  }

  public assertCanAddChild(parentNodeId:string):void{
    this.#children.assertCanAddChild(parentNodeId)
  }

  public preflightChildNode(parentNodeId:string,input:Record<string,unknown>):Record<string,unknown>{
    return this.#children.preflightChildNode(parentNodeId,input)
  }

  public addChildNode(parentNodeId:string,input:Record<string,unknown>,explicitNodeId?:string):Promise<string|number>{
    return this.#children.addChildNode(parentNodeId,input,explicitNodeId)
  }

  /**
   * 在已存在父节点下新增一个默认模块节点（同级/子级新增共用），排序值取已装载同级最大值 + 1。
   * 存在子节点未知回执时只核验原新增，不创建第二条（此时忽略 fields）。
   * fields 只允许覆盖内容字段（名称/能力名/描述/阶段/类型），父级、排序与身份字段仍由 owner 决定。
   */
  public addModuleNode(parentNodeId:string,fields?:Readonly<Record<string,unknown>>,explicitNodeId?:string):Promise<string|number>{
    return this.#children.addModuleNode(parentNodeId,fields,explicitNodeId)
  }

  /** Read the selected editable node as a permission-filtered formal node projection. */
  public nodeData(): BlueprintNodeFormData {
    const row=this.currentRow(),key=this.requireRowKey(row),overlay=this.view.getEditingRow(key)??row
    const visible:Record<string,unknown>={}
    for(const field of BLUEPRINT_WORKSPACE_FIELD_NAMES)if(this.hasOutput(field)&&this.view.fieldAccess(row,field).read==='visible'&&Object.hasOwn(overlay,field))visible[field]=overlay[field]
    return readBlueprintNodeForm(visible)
  }

  /** Validate a domain projection without writing, so multi-owner commands can preflight before creating files. */
  public preflightNodeData(next:BlueprintNodeFormData):Record<string,unknown> {
    if(this.isBusy||this.hasUnconfirmedSave)throw new Error('蓝图 DataView 查询/保存期间或回执待核验时不能编辑')
    const row=this.currentRow(),before=this.nodeData()
    if(next.nodeId!==this.#nodeId||next.projectId!==this.#projectId||next.parentNodeId!==before.parentNodeId)throw new Error('蓝图节点编辑不得改变节点身份或父节点')
    if(next.kind!==before.kind&&!this.canWrite('conType'))throw new Error('蓝图 DataView 不允许写入正式字段 conType')
    const wireFields=BLUEPRINT_WORKSPACE_FIELD_NAMES.filter(field=>field!=='conType'||before.kind!=='unknown'||next.kind!=='unknown')
    const changed=diffBlueprintNodeForm({before,next,fields:wireFields})
    for(const [field] of changed){
      if(!this.hasOutput(field)||!Object.hasOwn(row,field)||this.view.fieldAccess(row,field).read!=='visible'||!this.canWrite(field))throw new Error(`蓝图 DataView 不允许读写正式字段 ${field}`)
    }
    const patch=Object.fromEntries(changed)
    const validation=this.view.validator?.validateColumns({...row,...patch},new Set(changed.map(([field])=>field)))
    if(validation&&!validation.valid)throw new Error(validation.errors[0]?.message??'蓝图字段校验失败')
    return patch
  }

  /** Apply a domain projection by diffing through the canonical wire mapper and preflighting every changed field. */
  public updateNodeData(next:BlueprintNodeFormData):void {
    this.assertWritable()
    const patch=this.preflightNodeData(next),row=this.currentRow(),key=this.requireRowKey(row)
    for(const [field,value] of Object.entries(patch))this.view.updateEditingValue(key,field,value)
  }

  /** Preflight every requested existing node before applying any edit overlay. */
  public async preflightNodeDataBatch(nodes:readonly BlueprintNodeFormData[]):Promise<readonly BlueprintNodeDataBatchItem[]>{
    if(nodes.length<2)throw new Error('蓝图 DataView 多节点更新至少需要两个目标')
    const seen=new Set<string>()
    const prepared:BlueprintNodeDataBatchItem[]=[]
    for(const node of nodes){
      if(seen.has(node.nodeId))throw new Error(`蓝图 DataView 重复更新目标 ${node.nodeId}`)
      seen.add(node.nodeId)
      await this.load(node.nodeId)
      const patch=this.preflightNodeData(node),row=this.currentRow(),key=this.requireRowKey(row)
      prepared.push({nodeId:node.nodeId,key,patch,node})
    }
    return prepared
  }

  /** Stage preflighted existing-node updates on their formal DataView row identities. */
  public updateNodeDataBatch(prepared:readonly BlueprintNodeDataBatchItem[]):void{
    this.assertWritable()
    if(prepared.length<2||new Set(prepared.map(item=>item.nodeId)).size!==prepared.length)throw new Error('蓝图 DataView 多节点暂存身份无效')
    for(const item of prepared){const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===item.key);if(row?.['rowid']!==item.nodeId||row['SysId']!==this.#projectId)throw new Error(`蓝图 DataView 多节点暂存身份已变化 ${item.nodeId}`)}
    try{for(const {key,patch} of prepared)for(const [field,value] of Object.entries(patch))this.view.updateEditingValue(key,field,value)}
    catch(error){
      try{
        this.view.discardPendingChanges(prepared.map(item=>item.key))
        const remaining=prepared.filter(({key})=>this.view.getEditingPatch(key)!==undefined||this.view.dirtyTracking.hasPendingChanges(key))
        if(remaining.length>0)throw new Error(`蓝图批量编辑回滚未清理目标 ${remaining.map(item=>String(item.key)).join(', ')}`)
      }catch(rollbackError){
        this.#ledger.blockStage()
        throw new Error(`蓝图批量暂存失败且原 DataView 目标仍待处理：${error instanceof Error?error.message:String(error)}；回滚失败：${rollbackError instanceof Error?rollbackError.message:String(rollbackError)}`)
      }
      throw error
    }
  }

  /** Save exactly the requested preflighted rows through this DataSet and verify every changed field. */
  public saveNodes(nodeIds:readonly string[]):Promise<void>{
    return this.#saves.saveNodes(nodeIds)
  }

  /** Build the display tree strictly from the current DataView rows and their edit overlays. */
  public treeProjection(): ProjectBlueprintTreeData {
    this.assertUsable()
    if(!this.#treeQueryLoaded)throw new Error('蓝图 DataView 尚未加载完整项目树行')
    const records=this.projectedRecords()
    const byParent=new Map<string,Array<typeof records[number]>>()
    for(const record of records){const siblings=byParent.get(record.parentNodeId)??[];siblings.push(record);byParent.set(record.parentNodeId,siblings)}
    const toNode=(record:typeof records[number]):ProjectBlueprintTreeNodeData=>({
      nodeId:record.nodeId,parentNodeId:record.parentNodeId,projectId:record.projectId,kind:record.kind,
      capability:{...record.capability},...(record.navigation===undefined?{}:{navigation:{...record.navigation}}),
      ...(record.dataSpace===undefined?{}:{dataSpace:{...record.dataSpace,models:record.dataSpace.models.map(model=>({...model}))}}),
      ...(record.prototype===undefined?{}:{prototype:{...record.prototype}}),source:{...record.source},
      children:(byParent.get(record.nodeId)??[]).sort((a,b)=>(a.navigation?.order??0)-(b.navigation?.order??0)||a.nodeId.localeCompare(b.nodeId)).map(toNode),
    })
    const recordIds=new Set(records.map(record=>record.nodeId))
    // 完整树模式：已存储孤儿行作为顶层可见，结构写命令仍要求父链闭合。
    // 懒加载模式：父节点尚未装载的行只是增量结果（如定位中途），不提升为根，待父节点装载后挂到原位置。
    const lazy=this.#tree.isLazy
    const roots=records.filter(record=>record.parentNodeId===''||record.parentNodeId==='000000'||record.parentNodeId==='0'||(!lazy&&!recordIds.has(record.parentNodeId)))
      .sort((a,b)=>(a.navigation?.order??0)-(b.navigation?.order??0)||a.nodeId.localeCompare(b.nodeId)).map(toNode)
    const root=roots[0]
    if(!root)throw new Error('蓝图 DataView 没有可展示的正式根节点')
    if(roots.length===1)return {...root,children:root.children??[]}
    return {nodeId:`project-blueprint:${this.#projectId}`,parentNodeId:'',projectId:this.#projectId,kind:'module',capability:{name:this.#projectId},source:{},children:roots}
  }

  private projectedRecords(): readonly ProjectBlueprintRecord[] {
    this.assertUsable()
    if(!this.#treeQueryLoaded)throw new Error('蓝图 DataView 尚未加载完整项目树行')
    for(const field of ['rowid','SysId','prowid','FunOrderValue'])if(!this.hasOutput(field))throw new Error(`蓝图 DataView 未输出树投影字段 ${field}`)
    if(!this.hasOutput('name')&&!this.hasOutput('FunName'))throw new Error('蓝图 DataView 未输出树节点名称')
    const fields=['Manhour','NavigationUrl','funCode','Sum','personCharge','FunName','IsShowChildItem','Number','conid',
      'MobileUrl','status','FunOrderValue','Total','memo','name','ChildItemLocation','SysId','NavigationShowType',
      'NavigationImageWxz','NavigationType','conType','rowid','VersionId','IsShowAtNav','BeginGroup','HorizontalAlignment',
      'DifficultyFactor','prowid','htmlDesc']
    const rows=this.view.rows.map(row=>{
      for(const field of ['rowid','SysId','prowid','FunOrderValue'])if(this.view.fieldAccess(row,field).read!=='visible')throw new Error(`蓝图 DataView 无权读取树投影字段 ${field}`)
      if(!['name','FunName'].some(field=>this.hasOutput(field)&&this.view.fieldAccess(row,field).read==='visible'))throw new Error('蓝图 DataView 无权读取树节点名称')
      const key=this.view.getPkKey(row)
      const overlay=key===undefined?undefined:this.view.getEditingRow(key)
      const source=overlay??row
      const visible:Record<string,unknown>={}
      for(const field of fields)if(this.hasOutput(field)&&this.view.fieldAccess(row,field).read==='visible'&&Object.hasOwn(source,field))visible[field]=source[field]
      return visible
    })
    for(const row of rows)if(!String(row['rowid']??'').trim())throw new Error('蓝图 DataView 返回了缺少 rowid 的树行')
    return validateProjectBlueprintRecords(this.#projectId,decodeProjectBlueprintRows(rows))
  }

  public childCreateActionState(parentNodeId:string):'enabled'|'hidden'|'disabled'|'unknown'{
    this.assertUsable()
    if(!this.#treeQueryLoaded)return 'unknown'
    const parent=this.view.rows.find(row=>row['rowid']===parentNodeId&&row['SysId']===this.#projectId)
    if(!parent)return 'unknown'
    if(this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible')return 'unknown'
    return this.view.createChildActionState(parent)
  }

  public canRead(field: string): boolean {
    this.assertUsable()
    const row = this.row
    if (!row || !this.view.rows.includes(row) || row['rowid'] !== this.#nodeId || row['SysId'] !== this.#projectId) return false
    return this.hasOutput(field) && Object.hasOwn(row, field) && this.view.fieldAccess(row, field).read === 'visible'
  }

  public canWrite(field: string): boolean {
    if (!this.canRead(field)) return false
    const row = this.row
    if (!row) return false
    const column = this.view.dataTable?.columns.find(candidate => candidate.name === field)
    return column !== undefined && !column.isComputed && !column.computeExpression
      && this.view.editActionState(row) === 'enabled' && this.view.fieldAccess(row, field).write === 'allowed'
  }

  public canWriteFields(fields:readonly string[]):boolean{return fields.length>0&&fields.every(field=>this.canWrite(field))}

  /** 按正式列类型表示新增节点的排序或标志：数值列写 number，其余列写字符串。 */
  private orderValue(order:number,field='FunOrderValue'):number|string{
    const type=this.view.dataTable?.columns.find(column=>column.name===field)?.type.toLowerCase()
    return type!==undefined&&['number','int','integer','decimal','float','double'].includes(type)?order:String(order)
  }

  public value(field: string): unknown {
    const row = this.row
    if (!row || !this.canRead(field)) return undefined
    return this.canRead(field) ? this.view.getEditingRow(this.requireRowKey(row))?.[field] : undefined
  }

  public update(field: string, value: unknown): void {
    this.assertWritable()
    if (this.isBusy) throw new Error('查询或保存期间不能编辑蓝图字段')
    if (this.hasUnconfirmedSave) throw new Error('蓝图 DataView 保存结果未确认，请先通过原 DataSet 保存入口核验')
    const row = this.currentRow()
    if (!this.canWrite(field)) throw new Error(`蓝图字段 ${field} 不存在于正式输出或当前查询权限不允许写入`)
    this.view.updateEditingValue(this.requireRowKey(row), field, value)
  }

  /** 丢弃 DataView 编辑覆盖或已暂存行修改；没有页面副本需要清空。 */
  public cancel(): void {
    this.assertUsable()
    if (this.isBusy) throw new Error('保存或查询期间不能取消蓝图修改')
    if (this.hasUnconfirmedSave || this.#saves.publicationAwaitingReceipt) throw new Error('保存结果未确认，不能取消；请先沿原 DataSet 保存入口核验')
    if(this.#saves.acceptedReceiptPending)throw new Error('蓝图 DataView 已收到保存回执但正式回读未完成，不能取消；请沿原 DataSet 查询与保存入口核验')
    if(this.#leaf.pendingDeleteId!==undefined)throw new Error('蓝图 DataView 删除结果待核验，不能取消')
    if (!this.dirty) return
    const ids=this.view.rows.map(row=>this.view.getPkKey(row)).filter((id):id is string|number=>id!==undefined)
      .filter(id=>this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id))
    if(!discardRejectedBlueprintSave({dataSet:this.dataSet,view:this.view,ids}))this.view.discardPendingChanges(ids)
    if(ids.some(id=>this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id)))throw new Error('蓝图 DataView 取消后仍有待提交修改')
    this.#ledger.clear()
    if(this.#ledger.stageBlocked){
      const blockedIds=this.view.rows.map(row=>this.view.getPkKey(row)).filter((id):id is string|number=>id!==undefined)
      if(blockedIds.some(id=>this.view.getEditingPatch(id)!==undefined||this.view.dirtyTracking.hasPendingChanges(id)))throw new Error('蓝图 DataView 批量失败状态仍有未清理目标')
      this.#ledger.releaseStageBlock()
    }
    this.synchronizeCurrentRow()
  }

  public async save(): Promise<void> {
    this.assertWritable()
    if(this.isBusy)throw new Error('蓝图 DataView 正在查询或保存')
    if(this.#leaf.pendingDeleteId!==undefined){
      const id=String(this.#leaf.pendingDeleteId),parentId=this.#leaf.pendingDeleteParentId
      if(!parentId)throw new Error('蓝图 DataView 删除待核验缺少原父节点身份')
      await this.removeLeafNode({nodeId:id,projectId:this.#projectId,parentNodeId:parentId})
      return
    }
    if(this.#batch.hasPendingBatch){await this.#batch.verifyPendingChildBatch();return}
    if(this.#children.pendingChildId!==undefined){
      const id=this.#children.pendingChildId
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===id)
      const expected=this.#ledger.patches.get(id)
      if(!row||!expected)throw new Error('蓝图 DataView 子节点待核验缺少原命令行或字段快照')
      if(['rowid','SysId','prowid'].some(field=>this.view.fieldAccess(row,field).read!=='visible'))throw new Error('蓝图 DataView 子节点待核验身份字段不可读')
      const parentId=typeof expected['prowid']==='string'?expected['prowid'].trim():''
      if(!parentId||row['rowid']!==id||row['SysId']!==this.#projectId||row['prowid']!==parentId)throw new Error('蓝图 DataView 子节点待核验目标或父身份不匹配')
      const parent=this.view.rows.find(candidate=>candidate['rowid']===parentId&&candidate['SysId']===this.#projectId)
      if(!parent||this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible')throw new Error('蓝图 DataView 子节点待核验父节点不可识别')
      const recovered=await this.addChildNode(parentId,{})
      this.#modules.settleDispatchedModuleCandidate(recovered)
      return
    }
    await this.#saves.saveIds()
  }

  /** 已确认的发布在新实例只刷新原视图并重新定位节点，保留已有工作区的懒加载范围。 */
  public rereadSelectedNode():Promise<void>{
    return this.#saves.rereadSelectedNode()
  }

  /** Save only the selected node; any staged changes on other rows remain untouched. */
  public saveSelectedNode(progress?:SelectedNodeSaveProgress):Promise<void>{
    return this.#saves.saveSelectedNode(progress)
  }

  /**
   * 经场景声明的 savedProjectNodes 视图完整读取本项目已保存的全部蓝图节点，只读，不改变当前树、草稿与当前行。
   * 行数与总数不一致或返回跨项目行即拒绝，不以部分结果核验；hidden 为该行不可读的请求字段。
   */
  public readSavedProjectNodes(fields:readonly string[],assertCurrent:()=>void):Promise<ReadonlyArray<Readonly<{row:Readonly<DataRow>;hidden:readonly string[]}>>>{
    return this.#saves.readSavedProjectNodes(fields,assertCurrent)
  }

  public dispose(): void {
    this.#disposed = true
    this.#revision++
    this.#nodeId = ''
    this.view.setCurrentRow(null)
  }

  /** 共享状态与生命周期入口；协作者只经此读取，写入各限一个窄方法（advanceRevision、setTreeQueryLoaded、clearNodeId）。 */
  private createHost(): BlueprintWorkspaceHost {
    return {
      view: this.view,
      dataSet: this.dataSet,
      projectId: this.#projectId,
      currentNodeId: () => this.#nodeId,
      currentRevision: () => this.#revision,
      advanceRevision: () => ++this.#revision,
      isTreeQueryLoaded: () => this.#treeQueryLoaded,
      setTreeQueryLoaded: loaded => {this.#treeQueryLoaded = loaded},
      assertUsable: () => this.assertUsable(),
      assertWritable: () => this.assertWritable(),
      assertTarget: (revision, nodeId) => this.assertTarget(revision, nodeId),
      synchronizeCurrentRow: () => this.synchronizeCurrentRow(),
      hasOutput: field => this.hasOutput(field),
      isBusy: () => this.isBusy,
      isDirty: () => this.dirty,
      hasUnconfirmedSave: () => this.hasUnconfirmedSave,
      treeProjection: () => this.treeProjection(),
    }
  }

  private requireCurrentParent(parentNodeId:string):DataRow{
    const parent=this.view.rows.find(row=>row['rowid']===parentNodeId&&row['SysId']===this.#projectId)
    if(!parent)throw new Error('蓝图 DataView 未返回可识别的所选父节点')
    return parent
  }

  private async verifyChildBindings(fields: Iterable<Readonly<DataRow>>): Promise<void> {
    const candidates = new Set<string>()
    for (const row of fields) {
      const key = newBlueprintBindingId(row)
      if (key !== undefined) candidates.add(key)
    }
    if (candidates.size === 0) return
    const revision = this.#revision, nodeId = this.#nodeId
    const assertQuery = this.view.captureReadResult()
    const catalog = this.#dataSpaceCatalog?.()
    await verifyBlueprintBindingCandidates(catalog, candidates)
    this.assertTarget(revision, nodeId)
    this.assertWritable()
    assertQuery()
    if (!catalog || catalog.destroyed || this.#dataSpaceCatalog?.() !== catalog) throw Error('原数据空间目录实例已变化')
  }

  private currentRow(): DataRow {
    this.assertUsable()
    const row = this.view.currentRow
    if (!row || !this.view.rows.includes(row) || row['rowid'] !== this.#nodeId || row['SysId'] !== this.#projectId) {
      throw new Error('蓝图 DataView 当前目标已失效')
    }
    return row
  }

  /** Align the selected project node with the DataView currentRow consumed by standard fields. */
  private synchronizeCurrentRow(): void {
    this.assertUsable()
    const targetNodeId=this.#nodeId
    if(!targetNodeId){this.view.setCurrentRow(null);return}
    const row=this.view.rows.find(candidate=>candidate['rowid']===targetNodeId&&candidate['SysId']===this.#projectId)
    if(row&&String(this.view.getPkKey(row))!==targetNodeId)throw new Error('蓝图 DataView 当前行主键与目标节点身份不匹配')
    this.view.setCurrentRow(row??null)
    const current=this.view.currentRow
    if(row
      ? current?.['rowid']!==targetNodeId||current['SysId']!==this.#projectId
      : current!==null)throw new Error('蓝图 DataView 当前行未同步到同一目标')
  }

  private requireRowKey(row: DataRow): string | number {
    const id = this.view.getPkKey(row)
    if ((typeof id !== 'string' && typeof id !== 'number') || String(id) !== this.#nodeId) throw new Error('蓝图 DataView 正式主键与节点身份不匹配')
    return id
  }

  private assertTarget(revision: number, nodeId: string): void {
    this.assertUsable()
    if (revision !== this.#revision || this.#nodeId !== nodeId) throw new Error('蓝图 DataView 查询结果已过期')
  }

  private assertUsable(): void {
    if (this.#disposed) throw new Error('蓝图 DataView 已释放')
    this.assertCurrent()
    const table=this.dataSet.getTable(this.#tableName)
    const tableValid=table?.modelBinding?.modelName===MODEL_NAME&&Boolean(table.modelBinding.modelId.trim())
    if (this.dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || !tableValid
      || this.dataSet.getView(this.#tableName, this.#viewId) !== this.view) {
      throw new Error('蓝图 DataView 场景或视图身份已变化')
    }
  }

  private assertWritable():void{
    this.assertUsable()
  }
}

/** Confirm this exact workspace DataView is hosted by the PageRuntime DataSet for its scenario. */
export function isBlueprintViewAttachedToRuntime(runtime: PageRuntime, scenarioId: string, workspace: BlueprintWorkspaceDataView): boolean {
  const dataSet = runtime.getDataSet(scenarioId)
  const view = workspace.view
  return dataSet === workspace.dataSet && dataSet.getView(view.tableName, view.viewId) === view
}
