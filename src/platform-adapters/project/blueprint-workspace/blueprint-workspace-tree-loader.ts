/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-tree-loader
 * 职责：蓝图项目树的完整/懒加载读取、按父节点增量装载、节点定位、数据空间影响范围与刷新；独占懒加载父节点登记与排队状态。
 * 边界：只经同一蓝图 DataView 读取；共享状态（代次、树已加载标记、选中节点）只经 BlueprintWorkspaceTreeHost 读写。
 */
import {DataViewFilter, type DataRow, type DataViewFilterTree} from '@spark-appworks/spark-data'
import type {ProjectBlueprintRecord, ProjectBlueprintTreeData} from '@spark-appworks/spark-project-model'
import {ancestorNodePath, boundImpactNodeIds, freezeImpactRecords, type BlueprintDataSpaceImpact} from '@/platform-adapters/project/blueprint-data-space-impact'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import {
  BLUEPRINT_WORKSPACE_LAZY_PARENT_BATCH, BLUEPRINT_WORKSPACE_MAX_DEPTH, BLUEPRINT_WORKSPACE_MAX_ROWS, isBlueprintRootParent,
} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-shared'

/** 树读取协作者的宿主：在通用宿主之外需要主类的树行投影。 */
export type BlueprintWorkspaceTreeHost = BlueprintWorkspaceHost & Readonly<{
  /** 对应私有 `projectedRecords()`。 */
  projectedRecords: () => readonly ProjectBlueprintRecord[]
}>

/** 蓝图项目树读取协作者。 */
export class BlueprintWorkspaceTreeLoader {
  /** 懒加载模式下已装载直接子行的父节点；undefined 表示当前 DataView 不是按父节点懒加载的项目树。 */
  #lazyParents: Set<string> | undefined
  #lazyFlight: Promise<unknown> = Promise.resolve()

  constructor(private readonly host: BlueprintWorkspaceTreeHost) {}

  private get view() {return this.host.view}

  private get projectId(): string {return this.host.projectId}

  /** 是否处于按父节点懒加载的项目树模式。 */
  get isLazy(): boolean {return this.#lazyParents!==undefined}

  /** 懒加载模式下某节点的直接子行是否已由原 DataView 装载；完整树模式恒为 true。 */
  childrenLoaded(nodeId: string): boolean {
    return this.#lazyParents===undefined||this.#lazyParents.has(nodeId)
  }

  /** 退出懒加载模式（单目标查询或完整树查询改写了结果集）。 */
  resetLazy(): void {this.#lazyParents=undefined}

  /** 懒加载模式下登记父节点已装载直接子行；非懒加载模式无操作。 */
  markParentLoaded(parentId: string): void {this.#lazyParents?.add(parentId)}

  /** 懒加载模式下撤销父节点的已装载登记；非懒加载模式无操作。 */
  forgetParent(parentId: string): void {this.#lazyParents?.delete(parentId)}

  /** Load the displayed tree through the same bound DataView owner used by edits. */
  async loadProjectTree(): Promise<ProjectBlueprintTreeData> {
    this.host.assertUsable()
    if (this.host.isBusy() || this.host.hasUnconfirmedSave()) throw new Error('蓝图 DataView 正在保存或回执待核验，不能加载项目树')
    if (this.host.isDirty()) throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    for (const field of ['prowid', 'FunOrderValue']) if (!this.host.hasOutput(field)) throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const revision=this.host.advanceRevision(), selectedNodeId=this.host.currentNodeId()
    try{
      await this.queryProjectRows(revision,selectedNodeId,false)
      this.host.setTreeQueryLoaded(true)
      this.host.synchronizeCurrentRow()
      return this.host.treeProjection()
    }catch(error){this.host.setTreeQueryLoaded(false);throw error}
  }

  /**
   * 沿同一 DataView owner 只读取根层与根节点的直接子行（下一层预读用于判定可展开），后续按父节点增量装载。
   * @returns 当前已装载行的树投影；项目没有可读根节点时返回 undefined。
   */
  async loadProjectTreeLazy(): Promise<ProjectBlueprintTreeData | undefined> {
    this.host.assertUsable()
    if (this.host.isBusy() || this.host.hasUnconfirmedSave()) throw new Error('蓝图 DataView 正在保存或回执待核验，不能加载项目树')
    if (this.host.isDirty()) throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    for (const field of ['rowid', 'SysId', 'prowid', 'FunOrderValue']) if (!this.host.hasOutput(field)) throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const revision=this.host.advanceRevision(), selectedNodeId=this.host.currentNodeId()
    return this.runLazy(async()=>{
      this.host.setTreeQueryLoaded(false)
      const lazy=new Set<string>()
      this.#lazyParents=lazy
      try{
        await this.reloadLazyRows(revision,selectedNodeId)
        // 根层默认展开：与展开节点同口径装载根的直接子行并预读其下一层，避免可展开子节点显示为叶子。
        const roots=this.view.rows.map(row=>String(row['rowid']))
        await this.appendLazyChildren(roots,lazy)
        const rootSet=new Set(roots)
        await this.appendLazyChildren(this.view.rows.filter(row=>rootSet.has(String(row['prowid']??'').trim())).map(row=>String(row['rowid'])),lazy)
        this.host.setTreeQueryLoaded(true)
        this.host.synchronizeCurrentRow()
        return this.view.rows.length>0?this.host.treeProjection():undefined
      }catch(error){this.host.setTreeQueryLoaded(false);this.#lazyParents=undefined;throw error}
    })
  }

  /** 懒加载一个节点的直接子行，并预读这些子行的下一层以判定是否可展开；已装载的父节点不会重复查询。 */
  async loadChildren(nodeId: string): Promise<void> {
    this.host.assertUsable()
    const parentId=nodeId.trim()
    if(!parentId)throw new Error('蓝图 DataView 懒加载父节点身份无效')
    const lazy=this.#lazyParents
    if(lazy===undefined)return
    await this.runLazy(async()=>this.loadChildrenNow(parentId,lazy))
  }

  /**
   * 按 nodeId 沿父链定位：缺失的祖先逐级按 rowid 读取，再自顶向下装载各祖先的直接子行。
   * @returns 自根到目标的节点身份链。
   */
  async locateNode(nodeId: string): Promise<readonly string[]> {
    this.host.assertUsable()
    const targetId=nodeId.trim()
    if(!targetId)throw new Error('蓝图 DataView 定位节点身份无效')
    const lazy=this.#lazyParents
    if(lazy===undefined){
      if(!this.view.rows.some(row=>row['rowid']===targetId&&row['SysId']===this.projectId))throw new Error(`当前应用蓝图中未找到 nodeId=${targetId}`)
      return [targetId]
    }
    return this.runLazy(async()=>{
      const path=await ancestorNodePath({
        targetId,maxDepth:BLUEPRINT_WORKSPACE_MAX_DEPTH,isRootParent:isBlueprintRootParent,findRow:id=>this.findProjectRow(id),
        loadMissingRow:async id=>{await this.appendLazyRows(DataViewFilter.condition({field:'rowid',operator:'eq',value:id}).toJSON(),lazy)},
      })
      for(const ancestor of path.slice(0,-1))await this.loadChildrenNow(ancestor,lazy)
      return path
    })
  }

  /**
   * 数据空间影响范围：沿原 DataView 读取当前项目中正式 conid 等于目标的全部节点及其完整父链（懒加载模式增量装载，
   * 与 locateNode 同口径补齐祖先的直接子行）；conid 不可读即失败，不以缺失字段推断“未绑定”。
   * @returns 按功能路径排序的节点身份、功能路径与导航地址。
   */
  async readDataSpaceImpact(dataSpaceId: string): Promise<readonly BlueprintDataSpaceImpact[]> {
    this.host.assertUsable()
    const targetId=dataSpaceId.trim()
    if(!targetId)throw new Error('查询数据空间影响范围需要正式数据空间身份')
    if(!this.host.isTreeQueryLoaded())throw new Error('蓝图 DataView 尚未加载项目树')
    if(!this.host.hasOutput('conid'))throw new Error('蓝图 DataView 未正式输出 conid，无法判断影响范围')
    const lazy=this.#lazyParents
    const collect=async():Promise<readonly BlueprintDataSpaceImpact[]>=>{
      if(lazy!==undefined)await this.appendLazyRows(DataViewFilter.condition({field:'conid',operator:'eq',value:targetId}).toJSON(),lazy)
      const bound=boundImpactNodeIds({rows:this.view.rows,projectId:this.projectId,targetId,conidReadable:row=>this.view.fieldAccess(row,'conid').read==='visible'})
      const paths=new Map<string,readonly string[]>()
      for(const nodeId of bound)paths.set(nodeId,await ancestorNodePath({
        targetId:nodeId,maxDepth:BLUEPRINT_WORKSPACE_MAX_DEPTH,isRootParent:isBlueprintRootParent,findRow:id=>this.findProjectRow(id),
        ...(lazy===undefined?{}:{loadMissingRow:async id=>{await this.appendLazyRows(DataViewFilter.condition({field:'rowid',operator:'eq',value:id}).toJSON(),lazy)}}),
      }))
      if(lazy!==undefined){
        const ancestors=new Set([...paths.values()].flatMap(path=>path.slice(0,-1)))
        for(const ancestor of ancestors)await this.loadChildrenNow(ancestor,lazy)
      }
      return freezeImpactRecords({paths,title:id=>this.impactTitle(id),navigationTarget:id=>this.visibleText(id,'NavigationUrl')})
    }
    return lazy===undefined?collect():this.runLazy(collect)
  }

  /** Load the same permission-filtered records for consumers that need rows instead of a tree. */
  async loadProjectRecords(): Promise<readonly ProjectBlueprintRecord[]> {
    this.host.assertUsable()
    if (this.host.isBusy() || this.host.hasUnconfirmedSave()) throw new Error('蓝图 DataView 正在保存或回执待核验，不能加载项目记录')
    if (this.host.isDirty()) throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    for (const field of ['rowid', 'SysId', 'prowid', 'FunOrderValue']) if (!this.host.hasOutput(field)) throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const revision = this.host.advanceRevision(), selectedNodeId = this.host.currentNodeId()
    await this.queryProjectRows(revision, selectedNodeId, false)
    this.host.setTreeQueryLoaded(true)
    return this.host.projectedRecords()
  }

  /** 结构写命令在本地新增/暂存前等待进行中的展开或定位完成，避免增量结果与本地新增行交错导致总数口径失配。 */
  async lazyIdle():Promise<void>{
    if(this.#lazyParents!==undefined)await this.#lazyFlight.catch(()=>undefined)
  }

  /** 原 DataView 刷新后恢复懒加载已展开的父节点；懒加载模式与进行中的展开/定位排队串行，完整树或单目标模式下只刷新。 */
  async refreshView():Promise<void>{
    const refresh=async():Promise<void>=>{
      if(this.view.hasPendingSavedRowPermissions)await this.view.refreshSavedRowPermissions()
      await this.view.refresh()
      if(this.view.loadingError)throw this.view.loadingError
      if(this.#lazyParents!==undefined){this.assertLazyRows(this.view.rows);await this.appendLoadedLazyParents()}
    }
    if(this.#lazyParents===undefined)return refresh()
    return this.runLazy(refresh)
  }

  /** 结构命令所需的树行：完整树模式重读全项目；懒加载模式重读根层与已展开父节点（可附加需展开的父节点）。 */
  async readTreeRows(revision:number,selectedNodeId:string,parents:readonly string[]=[]):Promise<DataRow[]>{
    const lazy=this.#lazyParents
    if(lazy===undefined)return this.queryProjectRows(revision,selectedNodeId)
    for(const parent of parents)if(!isBlueprintRootParent(parent))lazy.add(parent)
    await this.runLazy(async()=>this.reloadLazyRows(revision,selectedNodeId))
    this.host.synchronizeCurrentRow()
    return [...this.view.rows]
  }

  /** Read paths accept stored orphan rows; structural writes keep requireParentClosure so they never act on an incomplete tree. */
  async queryProjectRows(revision:number,selectedNodeId:string,requireParentClosure=true):Promise<DataRow[]> {
    const projectId=this.projectId
    this.#lazyParents=undefined
    this.view.filterExpression=DataViewFilter.condition({field:'SysId',operator:'eq',value:projectId}).toJSON()
    this.view.queryConfig={...this.view.queryConfig,allPages:true,maxRows:BLUEPRINT_WORKSPACE_MAX_ROWS}
    await this.view.refresh();this.host.assertTarget(revision,selectedNodeId)
    if(this.view.loadingError)throw this.view.loadingError
    const rows=this.view.rows.filter(row=>row['SysId']===projectId&&typeof row['rowid']==='string')
    const ids=new Set(rows.map(row=>String(row['rowid']).trim()))
    if(rows.length!==this.view.rows.length)throw new Error('蓝图 DataView 返回了跨项目或缺少 rowid 的树行')
    if(!Number.isSafeInteger(this.view.total)||this.view.total<0||this.view.total!==rows.length)throw new Error(`蓝图 DataView 项目树总数与行数不一致或未确认：total=${this.view.total} rows=${rows.length}`)
    if(rows.some(row=>['rowid','SysId','prowid','FunOrderValue'].some(field=>this.view.fieldAccess(row,field).read!=='visible'))){
      throw new Error('蓝图 DataView 不可读取完整树结构或排序字段，拒绝使用项目树')
    }
    if(requireParentClosure)for(const row of rows){const parent=String(row['prowid']??'000000').trim()||'000000';if(parent!=='000000'&&parent!=='0'&&!ids.has(parent))throw new Error(`蓝图 DataView 父节点闭包缺失：${String(row['rowid'])} -> ${parent}`)}
    this.host.synchronizeCurrentRow()
    return [...rows]
  }

  /** 影响范围路径段：导航标题优先，其次能力名称，均不可读时用节点身份。 */
  private impactTitle(nodeId:string):string{
    return this.visibleText(nodeId,'FunName')||this.visibleText(nodeId,'name')||nodeId
  }

  private visibleText(nodeId:string,field:string):string{
    const row=this.findProjectRow(nodeId)
    if(!row||!this.host.hasOutput(field)||this.view.fieldAccess(row,field).read!=='visible')return ''
    const value=row[field]
    return typeof value==='string'||typeof value==='number'?String(value).trim():''
  }

  private async loadChildrenNow(parentId:string,lazy:Set<string>):Promise<void>{
    if(!lazy.has(parentId))await this.appendLazyChildren([parentId],lazy)
    const children=this.view.rows.filter(row=>String(row['prowid']??'').trim()===parentId).map(row=>String(row['rowid']))
    await this.appendLazyChildren(children.filter(id=>!lazy.has(id)),lazy)
  }

  private async runLazy<T>(operation:()=>Promise<T>):Promise<T>{
    const run=this.#lazyFlight.catch(()=>undefined).then(operation)
    this.#lazyFlight=run
    return run
  }

  private findProjectRow(nodeId:string):DataRow|undefined{
    return this.view.rows.find(row=>row['rowid']===nodeId&&row['SysId']===this.projectId)
  }

  /** 懒加载模式：根层查询替换结果，再把已登记父节点的直接子行一次并入。 */
  private async reloadLazyRows(revision:number,selectedNodeId:string):Promise<void>{
    const projectId=this.projectId
    this.view.filterExpression=DataViewFilter.group({logic:'and',filters:[
      DataViewFilter.condition({field:'SysId',operator:'eq',value:projectId}).toJSON(),
      DataViewFilter.group({logic:'or',filters:[
        DataViewFilter.condition({field:'prowid',operator:'in',value:['000000','0']}).toJSON(),
        DataViewFilter.condition({field:'prowid',operator:'is-empty'}).toJSON(),
      ]}).toJSON(),
    ]}).toJSON()
    this.view.queryConfig={...this.view.queryConfig,allPages:true,maxRows:BLUEPRINT_WORKSPACE_MAX_ROWS}
    await this.view.refresh();this.host.assertTarget(revision,selectedNodeId)
    if(this.view.loadingError)throw this.view.loadingError
    this.assertLazyRows(this.view.rows)
    await this.appendLoadedLazyParents()
  }

  private async appendLoadedLazyParents():Promise<void>{
    const lazy=this.#lazyParents
    if(!lazy?.size)return
    const parents=[...lazy]
    lazy.clear()
    const appended=await this.appendLazyChildren(parents,lazy)
    if(!appended)for(const parent of parents)lazy.add(parent)
  }

  private async appendLazyChildren(parentIds:readonly string[],lazy:Set<string>):Promise<boolean>{
    if(this.view.mutating||this.view.hasUnconfirmedSave||this.view.hasPendingSavedRowPermissions
      ||this.view.dirtyTracking.pendingCreateIds.size>0||this.view.dirtyTracking.pendingDeleteIds.size>0)return false
    const ids=[...new Set(parentIds.map(id=>id.trim()).filter(id=>id.length>0&&!isBlueprintRootParent(id)))]
    for(let index=0;index<ids.length;index+=BLUEPRINT_WORKSPACE_LAZY_PARENT_BATCH){
      const batch=ids.slice(index,index+BLUEPRINT_WORKSPACE_LAZY_PARENT_BATCH)
      await this.appendLazyRows(DataViewFilter.condition({field:'prowid',operator:'in',value:batch}).toJSON(),lazy)
      for(const id of batch)lazy.add(id)
    }
    return true
  }

  /** 通过公共 DataView 增量查询并入当前项目的指定行；保持原 owner 行权限、草稿与刷新身份。 */
  private async appendLazyRows(selector:DataViewFilterTree,lazy:Set<string>):Promise<void>{
    if(this.#lazyParents!==lazy)throw new Error('蓝图 DataView 懒加载树已失效')
    const appended=await this.view.appendQueryRows({filter:DataViewFilter.group({logic:'and',filters:[
      DataViewFilter.condition({field:'SysId',operator:'eq',value:this.projectId}).toJSON(),selector]}).toJSON()})
    this.host.assertUsable()
    if(this.#lazyParents!==lazy)throw new Error('蓝图 DataView 懒加载树已失效')
    this.assertLazyRows(appended)
    this.host.synchronizeCurrentRow()
  }

  private assertLazyRows(rows:readonly DataRow[]):void{
    if(!Number.isSafeInteger(this.view.total)||this.view.total!==this.view.rows.length)throw new Error(`蓝图 DataView 懒加载树总数与行数不一致：total=${this.view.total} rows=${this.view.rows.length}`)
    for(const row of rows){
      if(row['SysId']!==this.projectId||typeof row['rowid']!=='string'||!row['rowid'].trim())throw new Error('蓝图 DataView 返回了跨项目或缺少 rowid 的树行')
      if(['rowid','SysId','prowid','FunOrderValue'].some(field=>this.view.fieldAccess(row,field).read!=='visible'))throw new Error('蓝图 DataView 不可读取树结构或排序字段')
    }
  }
}
