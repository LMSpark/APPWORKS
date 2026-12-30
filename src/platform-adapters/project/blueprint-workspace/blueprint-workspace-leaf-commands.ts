/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-leaf-commands
 * 职责：蓝图普通叶子的删除（保存并回读确认）与节点移动/重排（暂存与 AI 纯移动批次）；独占删除待核验目标的登记。
 * 边界：只经同一蓝图 DataView 与 DataSet 保存；共享状态经 BlueprintLeafCommandsHost 与未确认账本读写；已有删除待核验时只核验原目标，不创建第二次删除。
 * AI用途：删除叶子后按原目标确认结果，移动或重排时区分暂存和整批提交。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import type {ProjectBlueprintTreeData} from '@spark-appworks/spark-project-model'
import {assertLeafMoveReadback, planMoveWrites, prepareLeafMoveBatch, resolveRelativeMove, type BlueprintLeafMoveBatchOptions} from './blueprint-leaf-move'
import type {BlueprintWorkspaceHost} from './blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from './blueprint-workspace-ledger'

/** Exact tree target and a final upstream precondition before a fresh local deletion is staged. */
export type BlueprintLeafDeleteCommand=Readonly<{
  /** 在应用蓝图中定位原始节点。 */
  nodeId:string
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId:string
  /** 标识所属树结构中的直接父级。 */
  parentNodeId:string
  /** 在变更进入待提交区之前复核操作条件。 */
  beforeStage?():void
}>

type StageMoveFromRowsCommand=Readonly<{
  nodeKey:string
  parentId:string|null
  index:number
  rows:readonly DataRow[]
  projectId:string
}>

/** 叶子命令的宿主：树行读取、保存入口与排序值格式化仍由主类及其他协作者提供。 */
export type BlueprintLeafCommandsHost = BlueprintWorkspaceHost & Readonly<{
  /** 写入 `#nodeId`：删除确认后若选中节点正是被删目标则清空。 */
  clearNodeId: () => void
  /** 读取当前用于树投影的已装载记录。 */
  readTreeRows: (revision:number,selectedNodeId:string,parents?:readonly string[]) => Promise<DataRow[]>
  /** 读取当前应用范围内的蓝图记录。 */
  queryProjectRows: (revision:number,selectedNodeId:string) => Promise<DataRow[]>
  /** 撤销懒加载父节点的已装载登记。 */
  forgetLazyParent: (parentId:string) => void
  /** 是否存在尚未核验的子节点批次原命令。 */
  hasPendingChildBatch: () => boolean
  /** 仅提交本次明确指定的行键。 */
  saveIds: (targetIds:Array<string|number>,expectedSavedCount:number,receipt:BlueprintLeafMoveBatchOptions['receipt']) => Promise<void>
  /** 确定目标节点的同级排序值。 */
  orderValue: (order:number) => number|string
}>

/** 蓝图叶子删除与移动协作者。 */
export class BlueprintWorkspaceLeafCommands {
  #unconfirmedDeleteId: string | number | undefined
  #unconfirmedDeleteParentId: string | undefined

  /** 注入叶子操作宿主与原提交账本，用于移动和删除核验。 */
  constructor(private readonly host: BlueprintLeafCommandsHost, private readonly ledger: BlueprintUnconfirmedLedger) {}

  private get view(): DataView {return this.host.view}

  private get dataSet() {return this.host.dataSet}

  private get projectId(): string {return this.host.projectId}

  /** 删除结果待核验的原目标；没有待核验删除时为 undefined。 */
  get pendingDeleteId(): string | number | undefined {return this.#unconfirmedDeleteId}

  /** 删除结果待核验的原父节点身份。 */
  get pendingDeleteParentId(): string | undefined {return this.#unconfirmedDeleteParentId}

  /** Delete one ordinary leaf through the current project tree DataView and confirm it by readback. */
  async removeLeafNode(command: BlueprintLeafDeleteCommand):Promise<ProjectBlueprintTreeData>{
    this.host.assertWritable()
    const targetId=command.nodeId.trim(),projectId=command.projectId.trim(),parentId=command.parentNodeId.trim()
    if(!targetId||!projectId||!parentId)throw new Error('蓝图 DataView 删除目标身份不完整')
    if(projectId!==this.projectId)throw new Error('蓝图 DataView 删除目标项目身份不匹配')
    if(this.host.isBusy())throw new Error('蓝图 DataView 正在查询或保存，不能删除节点')
    if(this.#unconfirmedDeleteId!==undefined){
      if(this.#unconfirmedDeleteId!==targetId||this.#unconfirmedDeleteParentId!==parentId)throw new Error('蓝图 DataView 存在其他删除待核验目标')
      const id=this.#unconfirmedDeleteId
      if(this.host.hasUnconfirmedSave()||this.view.dirtyTracking.hasPendingChanges(id)){
        const recovered=await this.dataSet.saveChanges({views:[{tableName:this.view.tableName,viewId:this.view.viewId,ids:[id]}]})
        if(!recovered.success)throw recovered.error??new Error(recovered.message??'蓝图 DataView 删除保存仍未确认')
      }
      return this.confirmLeafDelete({targetId,selectedNodeId:this.host.currentNodeId(),stillPresentMessage:'蓝图 DataView 删除结果回读后目标仍存在'})
    }
    if(this.host.hasUnconfirmedSave())throw new Error('蓝图 DataView 存在其他未确认保存')
    if(this.host.isDirty())throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    for(const field of ['prowid','FunOrderValue'])if(!this.host.hasOutput(field))throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)

    const revision=this.host.advanceRevision(),selectedNodeId=this.host.currentNodeId()
    const rows=await this.host.readTreeRows(revision,selectedNodeId,[targetId,parentId])
    this.host.setTreeQueryLoaded(true)
    this.host.synchronizeCurrentRow()
    this.host.treeProjection()

    const target=rows.find(row=>row['rowid']===targetId&&row['SysId']===this.projectId)
    if(!target)throw new Error('蓝图 DataView 项目树未返回身份匹配的删除目标')
    if(target['rowid']!==targetId||target['SysId']!==projectId||String(target['prowid']??'').trim()!==parentId){
      throw new Error('蓝图 DataView 删除目标身份或父节点不匹配')
    }
    if(rows.some(row=>String(row['prowid']??'').trim()===targetId))throw new Error('蓝图 DataView 仅允许删除无子节点的普通叶子')
    if(this.view.deleteActionState(target)!=='enabled')throw new Error('蓝图 DataView 当前查询不允许删除目标节点')
    const id=this.view.getPkKey(target)
    if((typeof id!=='string'&&typeof id!=='number')||String(id)!==targetId)throw new Error('蓝图 DataView 正式主键与删除目标身份不匹配')

    command.beforeStage?.()
    const removed=await this.view.removeRow(id)
    if(removed!==true)throw new Error('蓝图 DataView 未准备目标删除变更')
    this.#unconfirmedDeleteId=id
    this.#unconfirmedDeleteParentId=parentId
    const saved=await this.dataSet.saveChanges({views:[{tableName:this.view.tableName,viewId:this.view.viewId,ids:[id]}]})
    if(!saved.success)throw saved.error??new Error(saved.message??'蓝图 DataView 删除保存失败')

    return this.confirmLeafDelete({targetId,selectedNodeId,stillPresentMessage:'蓝图 DataView 删除保存后目标仍存在'})
  }

  /** Temporarily widens this same DataView to project rows and stages a permission-checked move. */
  async moveNode(nodeId: string, parentId: string | null, index: number): Promise<void> {
    this.host.assertWritable()
    if (this.host.isBusy() || this.host.hasUnconfirmedSave()) throw new Error('蓝图 DataView 正在保存或回执待核验，不能移动节点')
    if (this.host.isDirty()) throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    if (!Number.isSafeInteger(index) || index < 0) throw new Error('蓝图节点位置无效')
    for (const field of ['prowid', 'FunOrderValue']) if (!this.host.hasOutput(field)) throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const nodeKey=nodeId.trim(), revision=this.host.advanceRevision(), projectId=this.projectId, selectedNodeId=this.host.currentNodeId()
    const rows=await this.host.readTreeRows(revision,selectedNodeId,parentId===null||parentId.trim()===`project-blueprint:${projectId}`?[]:[parentId.trim()])
    this.host.setTreeQueryLoaded(true)
    this.host.synchronizeCurrentRow()
    try{this.host.treeProjection()}catch(error){this.host.setTreeQueryLoaded(false);throw error}
    this.stageMoveFromRows({nodeKey,parentId,index,rows,projectId})
  }

  /** Resolve a renderer drop against fresh rows from this same DataView, then stage its permission-checked move. */
  async moveNodeRelative(command:Readonly<{nodeId:string;targetNodeId:string;position:'before'|'after'|'inner'}>):Promise<void>{
    this.host.assertWritable()
    if(this.host.isBusy()||this.host.hasUnconfirmedSave())throw new Error('蓝图 DataView 正在保存或回执待核验，不能移动节点')
    if(this.host.isDirty())throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    for(const field of ['prowid','FunOrderValue'])if(!this.host.hasOutput(field))throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const nodeKey=command.nodeId.trim(),targetKey=command.targetNodeId.trim(),projectId=this.projectId
    if(!nodeKey||!targetKey||nodeKey===targetKey)throw new Error('蓝图节点相对位置命令身份无效')
    const revision=this.host.advanceRevision(),selectedNodeId=this.host.currentNodeId()
    const rows=await this.host.readTreeRows(revision,selectedNodeId,command.position==='inner'?[targetKey]:[])
    this.host.setTreeQueryLoaded(true)
    this.host.synchronizeCurrentRow()
    try{this.host.treeProjection()}catch(error){this.host.setTreeQueryLoaded(false);throw error}
    const relative=resolveRelativeMove({rows,nodeId:nodeKey,targetNodeId:targetKey,position:command.position})
    this.stageMoveFromRows({nodeKey,parentId:relative.parentId,index:relative.index,rows,projectId})
  }

  /** Preflight, stage and save one AI pure leaf-move/reorder command through this DataView. */
  async applyLeafMoveBatch(options:BlueprintLeafMoveBatchOptions):Promise<void>{
    const {beforeTree,commands,expectedTree,beforeStage}=options
    this.host.assertWritable()
    if(!commands.length || commands.some(item=>!['move','reorder'].includes(item.kind)))throw Error('蓝图 DataView 仅接受非空的移动或排序批次')
    if(this.host.isBusy()||this.host.hasUnconfirmedSave()||this.ledger.ids.length>0||this.host.hasPendingChildBatch()||this.#unconfirmedDeleteId!==undefined)throw new Error('蓝图 DataView 正在保存或原命令待核验')
    if(this.host.isDirty()||!this.host.isTreeQueryLoaded())throw new Error('蓝图 DataView 移动批次要求干净且已完整加载的项目树')
    for(const field of ['rowid','SysId','prowid','FunOrderValue'])if(!this.host.hasOutput(field))throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const revision=this.host.advanceRevision(),selectedNodeId=this.host.currentNodeId()
    const rows=await this.host.queryProjectRows(revision,selectedNodeId)
    this.host.setTreeQueryLoaded(true)
    this.host.synchronizeCurrentRow()
    const patches=prepareLeafMoveBatch({
      projectId:this.projectId,beforeTree,current:this.host.treeProjection(),expectedTree,commands,rows,
      orderValue:value=>this.host.orderValue(value),
      identifyRow:(row,id)=>{if(String(this.view.getPkKey(row))!==id||this.view.fieldAccess(row,'rowid').read!=='visible'||this.view.fieldAccess(row,'SysId').read!=='visible')throw new Error(`蓝图 DataView 移动目标身份无效：${id}`)},
      acceptRow:(row,id,patch)=>{
        const key=this.view.getPkKey(row),keys=Object.keys(patch)
        if((typeof key!=='string'&&typeof key!=='number')||String(key)!==id||this.view.editActionState(row)!=='enabled'||keys.some(field=>!this.host.hasOutput(field)||this.view.fieldAccess(row,field).read!=='visible'||this.view.fieldAccess(row,field).write!=='allowed'))throw new Error(`蓝图 DataView 权限拒绝移动行 ${id}`)
        const validation=this.view.validator?.validateColumns({...row,...patch},new Set(keys))
        if(validation&&!validation.valid)throw new Error(validation.errors[0]?.message??`蓝图 DataView 移动字段校验失败：${id}`)
        return key
      },
    })
    if(beforeStage&&!beforeStage())throw new Error('one DataView command per AI run is allowed; the additional blueprint plan change was rejected before staging')
    const ids=patches.map(item=>item.key)
    try{for(const item of patches)for(const [field,value] of Object.entries(item.patch))this.view.updateEditingValue(item.key,field,value)}catch(error){
      try{this.view.discardPendingChanges(ids);if(ids.some(id=>this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id)))throw new Error('批量暂存回滚后仍有编辑覆盖');}
      catch(rollbackError){this.ledger.blockStage();throw new Error(`蓝图移动批次暂存失败且回滚未确认，保存已阻断：${String(rollbackError)}`)}
      throw error
    }
    await this.host.saveIds(ids,ids.length,options.receipt)
    assertLeafMoveReadback(this.host.treeProjection(),expectedTree)
  }

  private async confirmLeafDelete(input:Readonly<{
    targetId:string
    selectedNodeId:string
    stillPresentMessage:string
  }>):Promise<ProjectBlueprintTreeData>{
    const rows=await this.host.readTreeRows(this.host.advanceRevision(),input.selectedNodeId)
    this.host.setTreeQueryLoaded(true)
    if(rows.some(row=>row['rowid']===input.targetId&&row['SysId']===this.projectId))throw new Error(input.stillPresentMessage)
    this.#unconfirmedDeleteId=undefined
    this.#unconfirmedDeleteParentId=undefined
    this.host.forgetLazyParent(input.targetId)
    if(this.host.currentNodeId()===input.targetId)this.host.clearNodeId()
    this.host.synchronizeCurrentRow()
    return this.host.treeProjection()
  }

  private stageMoveFromRows(command:StageMoveFromRowsCommand):void{
    const plan=planMoveWrites(command)
    if(plan.mode==='append'){
      const moving=command.rows.find(row=>String(row['rowid'])===plan.rowid)
      const id=moving&&this.view.getPkKey(moving)
      if(!moving||!Number.isSafeInteger(plan.order)||id===undefined||this.view.editActionState(moving)!=='enabled'
        ||this.view.fieldAccess(moving,'prowid').write!=='allowed'||this.view.fieldAccess(moving,'FunOrderValue').write!=='allowed'){
        throw new Error(`蓝图 DataView 权限或排序合同拒绝移动行 ${command.nodeKey}`)
      }
      this.view.updateEditingValue(id,'prowid',plan.parent)
      this.view.updateEditingValue(id,'FunOrderValue',this.host.orderValue(plan.order))
      this.host.synchronizeCurrentRow()
      return
    }
    const writes=plan.writes.map(write=>{
      const row=command.rows.find(candidate=>String(candidate['rowid'])===write.rowid)
      const id=row&&this.view.getPkKey(row)
      if(!row||id===undefined||this.view.editActionState(row)!=='enabled'||Object.keys(write.fields).some(field=>this.view.fieldAccess(row,field).write!=='allowed'))throw new Error(`蓝图 DataView 权限拒绝移动行 ${write.rowid}`)
      return {id,fields:write.fields}
    })
    for(const write of writes)for(const [field,value] of Object.entries(write.fields))this.view.updateEditingValue(write.id,field,value)
    this.host.synchronizeCurrentRow()
  }
}
