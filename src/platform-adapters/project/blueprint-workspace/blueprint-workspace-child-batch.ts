/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-child-batch
 * 职责：多个叶节点新增、新增加更新的单批 DataSet 提交，以及未知/未应用/阻断回执的原批核验；独占原批命令快照 `#pendingChildBatch`。
 * 边界：只经同一蓝图 DataView 与 DataSet 保存；共享状态经 BlueprintChildBatchHost 与未确认账本读写；
 * unknown 只核验原提交且不自动重发，AI 批明确未应用后退回人工决定，普通批重试须核原快照与权限，blocked 不放行任何重放。
 * AI用途：多个叶子一起提交时冻结原命令；结果未知时核验原批，避免重复新增。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {readBlueprintBatch,type BlueprintBatchReadback,type BlueprintBatchTarget} from '@spark-appworks/spark-project-model'
import {newBlueprintBindingId} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import {assertUnpublishedChild, type BlueprintChildNodeCreateAtParent} from '@/platform-adapters/project/blueprint-workspace/blueprint-child-node'
import type {BlueprintNodeDataBatchItem, BlueprintNodeFormData} from '@/platform-adapters/project/blueprint-workspace/blueprint-node-form'
import type {PendingChildCreateBatch} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-receipt'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-ledger'
import {assertBlueprintBatchSaveCounts} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt'
import {assertChildDispatchAccess, stageBlueprintChild, type BlueprintChildReview} from './blueprint-workspace-child-nodes'
import {sameWireValue} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-shared'

/** 批量协作者的宿主：单节点预检、已有节点更新暂存与树重读仍经主类及其他协作者调用，保证覆盖与间谍有效。 */
export type BlueprintChildBatchHost = BlueprintWorkspaceHost & Readonly<{
  /** 核对添加目标仍是当前父节点。 */
  requireCurrentParent: (parentNodeId:string) => DataRow
  /** 取得蓝图视图当前行。 */
  currentRow: () => DataRow
  /** 按原查询取得正式行键，缺失则中止。 */
  requireRowKey: (row:DataRow) => string|number
  /** 读取当前应用范围内的蓝图记录。 */
  queryProjectRows: (revision:number,selectedNodeId:string) => Promise<DataRow[]>
  /** 单节点新增的回执或回读尚未确认。 */
  hasPendingChildNode: () => boolean
  /** 对应公开 `preflightChildNode()`。 */
  preflightChildNode: (parentNodeId:string,input:Record<string,unknown>) => Record<string,unknown>
  /** 本批新增中的非空空间引用共用一次正式目录读取。 */
  verifyChildBindings: (fields: Iterable<Readonly<DataRow>>) => Promise<void>
  /** 对应公开 `load()`。 */
  load: (nodeId:string) => Promise<void>
  /** 对应公开 `preflightNodeData()`。 */
  preflightNodeData: (next:BlueprintNodeFormData) => Record<string,unknown>
  /** 在新增准备完毕后独立复核原父级及更新前的字段。 */
  assertMixedOriginals: (targets:readonly BlueprintBatchTarget[])=>Promise<void>
  /** 对应公开 `preflightNodeDataBatch()`。 */
  preflightNodeDataBatch: (nodes:readonly BlueprintNodeFormData[]) => Promise<readonly BlueprintNodeDataBatchItem[]>
  /** 对应公开 `updateNodeDataBatch()`。 */
  updateNodeDataBatch: (prepared:readonly BlueprintNodeDataBatchItem[]) => void
}>

/** 蓝图多节点批量新增/更新协作者。 */
export class BlueprintWorkspaceChildBatch {
  #pendingChildBatch:PendingChildCreateBatch|undefined

  /** 通过批量宿主提交子项，共用工作区账本追查原批。 */
  constructor(private readonly host: BlueprintChildBatchHost, private readonly ledger: BlueprintUnconfirmedLedger) {}

  private get view(): DataView {return this.host.view}

  private get dataSet() {return this.host.dataSet}

  private get projectId(): string {return this.host.projectId}

  /** 存在尚未核验完成的批量原命令。 */
  get hasPendingBatch(): boolean {return this.#pendingChildBatch!==undefined}

  /** Preflight and submit stable leaf IDs under multiple existing parents in one DataSet batch. */
  async addChildNodesAcrossParents(requestedChildren:readonly BlueprintChildNodeCreateAtParent[],review?:BlueprintChildReview):Promise<ReadonlyArray<string|number>>{
    this.host.assertWritable()
    const children = Object.freeze(requestedChildren.map(child => Object.freeze({...child, fields: Object.freeze({...child.fields})})))
    if(!children.length||children.length===1&&!review?.receipt)throw new Error('蓝图 DataView 批量新增至少需要两个叶节点')
    if(this.host.isBusy()||this.host.hasUnconfirmedSave()||this.host.hasPendingChildNode()||this.#pendingChildBatch!==undefined)throw new Error('蓝图 DataView 正在保存或存在原子节点命令待核验')
    if(this.host.isDirty())throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    if(!this.host.isTreeQueryLoaded())throw new Error('蓝图 DataView 尚未加载完整项目树，不能批量新增')
    const verifyRead=this.view.captureReadResult()
    const parents=new Map<string,DataRow>()
    for(const child of children){
      const parentId=child.parentNodeId.trim()
      if(!parentId||parentId!==child.parentNodeId)throw new Error('蓝图 DataView 批量新增父节点身份无效')
      if(parents.has(parentId))continue
      const parent=this.host.requireCurrentParent(parentId)
      if(parent['SysId']!==this.projectId||this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible')throw new Error(`蓝图 DataView 未返回可识别的所选父节点 ${parentId}`)
      if(this.view.createChildActionState(parent)!=='enabled')throw new Error(`蓝图 DataView 当前查询不允许在父节点 ${parentId} 下新增子节点`)
      parents.set(parentId,parent)
    }

    const existingIds=new Set(this.view.rows.filter(row=>row['SysId']===this.projectId).map(row=>String(row['rowid']??'').trim()))
    const seen=new Set<string>()
    const expectedEntries=children.map(child=>{
      const parentId=child.parentNodeId
      const parent=parents.get(parentId)
      if(!parent)throw new Error(`蓝图 DataView 批量新增父节点不在原查询行集中：${parentId}`)
      const id=child.nodeId.trim()
      if(!id||id!==child.nodeId||existingIds.has(id)||seen.has(id))throw new Error(`蓝图 DataView 批量新增稳定 rowid 缺失或重复：${child.nodeId}`)
      seen.add(id)
      const checked=this.host.preflightChildNode(parentId,{...child.fields})
      if(!this.host.hasOutput('rowid')||this.view.fieldAccess(parent,'rowid').read!=='visible')throw new Error('蓝图 DataView 未正式输出可读的稳定 rowid')
      const expected:Record<string,unknown>={...checked,rowid:id}
      if(expected['rowid']!==id||expected['SysId']!==this.projectId||expected['prowid']!==parentId)throw new Error(`蓝图 DataView 批量新增目标身份或父节点不匹配：${id}`)
      return {id,parentId,parent,expected}
    })
    const ids=expectedEntries.map(item=>item.id)
    const expected=new Map(expectedEntries.map(item=>[item.id,Object.freeze({...item.expected})]))
    if ([...expected.values()].some(fields => newBlueprintBindingId(fields) !== undefined)) {
      await this.host.verifyChildBindings(expected.values())
      verifyRead()
      for (const child of children) this.host.preflightChildNode(child.parentNodeId, {...child.fields})
    }
    review?.beforeStage()
    const owned=new Map<string,DataRow>()
    const preparedRows=new Map<string,Readonly<DataRow>>()
    try{
      for(const item of expectedEntries){
        const created=await stageBlueprintChild(this.view,owned,{parentRow:item.parent,parentField:'rowid',childForeignKey:'prowid',
          identity:{field:'rowid',value:item.id},data:Object.fromEntries(Object.entries(item.expected).filter(([field])=>field!=='prowid'&&field!=='rowid'))})
        verifyRead()
        if('success' in created)throw new Error(`蓝图 DataView 未准备批量新增行 ${item.id}`)
        review?.afterCreate()
        const actualId=this.view.getPkKey(created)
        assertUnpublishedChild(created)
        if(actualId!==item.id||created['rowid']!==item.id||created['SysId']!==this.projectId||created['prowid']!==item.parentId
          ||Object.entries(item.expected).some(([field,value])=>!sameWireValue(created[field],value))){
          throw new Error(`蓝图 DataView owner 未准备身份匹配的批量新增行 ${item.id}`)
        }
        preparedRows.set(item.id,this.snapshotFields(created))
      }
      this.assertPreparedRows(preparedRows,owned)
      for(const item of expectedEntries)assertChildDispatchAccess(this.host,item.parentId,item.expected)
    }catch(error){
      verifyRead()
      let rollbackError:unknown
      for(const [id,tracked] of [...owned].reverse())try{
        verifyRead()
        if(this.view.dirtyTracking.getPendingCreateSnapshot(id)!==tracked)continue
        const result=await this.view.removeRow(id)
        const succeeded=typeof result==='boolean'?result:result.success&&result.data!==false
        if(!succeeded||this.view.rows.some(row=>this.view.getPkKey(row)===id)
          ||this.view.dirtyTracking.hasPendingChanges(String(id))){
          rollbackError=new Error(`DataView removeRow 未确认清除新增草稿 ${id}`)
        }
      }catch(cause){rollbackError=cause}
      if(rollbackError!==undefined){
        this.#pendingChildBatch=Object.freeze({children,updates:Object.freeze([]),
          ids:Object.freeze(ids),expected,outgoing:new Map(),state:'blocked',submitted:false})
        throw new Error(`蓝图批量新增暂存失败且草稿回滚未确认；原命令已锁定：${String(rollbackError)}`)
      }
      throw error
    }

    this.#pendingChildBatch=Object.freeze({
      children,
      updates:Object.freeze([]),
      ids:Object.freeze(ids),expected,receipt:review?.receipt,outgoing:this.capturePendingChildBatchOutgoing(ids),state:'unknown',submitted:true})
    await this.dispatchPendingChildBatch(this.#pendingChildBatch)
    await this.verifyPendingChildBatch()
    return ids
  }

  /** 同批新增及修改既有节点的文字，分别核对新增权、字段权限和独立原值。 */
  async addAndUpdateChildNodes(requestedChildren:readonly BlueprintChildNodeCreateAtParent[],updates:readonly BlueprintNodeFormData[],review?:BlueprintChildReview):Promise<ReadonlyArray<string|number>>{
    this.host.assertWritable()
    const children = Object.freeze(requestedChildren.map(child => Object.freeze({...child, fields: Object.freeze({...child.fields})})))
    if(children.length===0||updates.length===0)throw new Error('蓝图 DataView 混合命令必须同时包含新增和更新')
    if(this.host.isBusy()||this.host.hasUnconfirmedSave()||this.host.hasPendingChildNode()||this.#pendingChildBatch!==undefined)throw new Error('蓝图 DataView 正在保存或存在原子节点命令待核验')
    if(this.host.isDirty()||!this.host.isTreeQueryLoaded())throw new Error('蓝图 DataView 混合命令要求干净且已完整加载的项目树')
    const verifyRead=this.view.captureReadResult()
    const createIds=new Set<string>(), existingIds=new Set(this.view.rows.filter(row=>row['SysId']===this.projectId).map(row=>String(row['rowid']??'').trim()))
    const createExpected=new Map<string,Record<string,unknown>>()
    for(const child of children){
      const id=child.nodeId.trim(),parentId=child.parentNodeId.trim()
      if(!id||id!==child.nodeId||existingIds.has(id)||createIds.has(id))throw new Error(`蓝图 DataView 混合新增稳定 rowid 缺失或重复：${child.nodeId}`)
      if(!parentId||parentId!==child.parentNodeId)throw new Error('蓝图 DataView 混合新增父节点身份无效')
      const parent=this.host.requireCurrentParent(parentId)
      if(parent['SysId']!==this.projectId||this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible'
        ||this.view.createChildActionState(parent)!=='enabled')throw new Error(`蓝图 DataView 当前查询不允许在父节点 ${parentId} 下新增子节点`)
      const fields=this.host.preflightChildNode(parentId,{...child.fields})
      if(!this.host.hasOutput('rowid'))throw new Error('蓝图 DataView 未正式输出可读的稳定 rowid')
      createIds.add(id);createExpected.set(id,{...fields,rowid:id})
    }
    const prepared=updates.length>1?await this.host.preflightNodeDataBatch(updates):await (async()=>{
      const node=updates.at(0)
      if(node===undefined)throw new Error('蓝图 DataView 混合命令更新目标缺失')
      await this.host.load(node.nodeId)
      const patch=this.host.preflightNodeData(node),row=this.host.currentRow(),key=this.host.requireRowKey(row)
      return [{nodeId:node.nodeId,key,patch,node}]
    })()
    verifyRead()
    const updateIds=new Set(prepared.map(item=>item.nodeId))
    if(prepared.some(item=>createIds.has(item.nodeId))||[...createIds].some(id=>updateIds.has(id)))throw new Error('蓝图 DataView 混合命令新增和更新身份重复')
    const originals:BlueprintBatchTarget[]=[]
    const verifyOriginals:Array<()=>void>=[]
    for(const item of prepared){
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===item.key)
      const parentNodeId=item.node.parentNodeId
      if(row?.['SysId']!==this.projectId||row['rowid']!==item.nodeId||!parentNodeId||row['prowid']!==parentNodeId){
        throw Error(`蓝图 DataView 混合更新缺少同项目原行或父键 ${item.nodeId}`)
      }
      const fields=Object.keys(item.patch)
      if(!fields.length||fields.some(field=>field!=='name'&&field!=='memo'))throw new Error(`蓝图 DataView 混合更新只允许非空 name/memo：${item.nodeId}`)
      verifyOriginals.push(this.view.captureReadRow(row,['rowid','SysId','prowid',...fields]))
      originals.push({nodeId:item.nodeId,parentNodeId,kind:'update',fields:Object.fromEntries(fields.map(field=>[field,row[field]]))})
      createExpected.set(item.nodeId,{...item.patch})
    }
    if ([...createExpected.values()].some(fields => newBlueprintBindingId(fields) !== undefined)) {
      await this.host.verifyChildBindings(createExpected.values())
      verifyRead()
      for (const child of children) this.host.preflightChildNode(child.parentNodeId, {...child.fields})
    }
    review?.beforeStage()
    verifyRead()
    const ids=[...children.map(child=>child.nodeId),...prepared.map(item=>item.key)]
    const pendingUpdates=prepared.map(item=>Object.freeze({nodeId:item.nodeId,parentNodeId:item.node.parentNodeId,patch:Object.freeze({...item.patch})}))
    const pending:PendingChildCreateBatch=Object.freeze({children,updates:Object.freeze(pendingUpdates),ids:Object.freeze(ids),
      expected:createExpected,outgoing:new Map(),state:'blocked',submitted:false})
    const singlePrepared=prepared.at(0)
    const owned=new Map<string,DataRow>()
    const preparedRows=new Map<string,Readonly<DataRow>>()
    let stagingUpdates=false
    try{
      for(const child of children){
        const parent=this.host.requireCurrentParent(child.parentNodeId),expected=createExpected.get(child.nodeId)
        if(expected===undefined)throw new Error(`蓝图 DataView 混合命令新增字段快照缺失 ${child.nodeId}`)
        const row=await stageBlueprintChild(this.view,owned,{parentRow:parent,parentField:'rowid',childForeignKey:'prowid',identity:{field:'rowid',value:child.nodeId},
          data:Object.fromEntries(Object.entries(expected).filter(([field])=>field!=='prowid'&&field!=='rowid'))})
        verifyRead()
        if('success' in row)throw new Error(`蓝图 DataView 未准备混合新增行 ${child.nodeId}`)
        review?.afterCreate()
        assertUnpublishedChild(row)
        if(this.view.getPkKey(row)!==child.nodeId||row['rowid']!==child.nodeId||row['SysId']!==this.projectId||row['prowid']!==child.parentNodeId)throw new Error(`蓝图 DataView 混合新增身份不匹配 ${child.nodeId}`)
        if (newBlueprintBindingId(expected) !== undefined && row['conid'] !== expected['conid']) {
          throw Error(`蓝图混合新增 ${child.nodeId} 暂存的数据空间与已核候选不一致`)
        }
        if(Object.entries(expected).some(([field,value])=>!sameWireValue(row[field],value)))throw new Error(`蓝图混合新增字段不匹配 ${child.nodeId}`)
        preparedRows.set(child.nodeId,this.snapshotFields(row))
      }
      const revision=this.host.currentRevision(),selected=this.host.currentNodeId()
      await this.host.assertMixedOriginals(originals)
      verifyRead()
      this.host.assertTarget(revision,selected)
      review?.afterCreate()
      for(const verify of verifyOriginals)verify()
      // 新增准备会异步让出控制。已有行保持原样，直至所有新增就绪并确认没有后来的编辑。
      if(prepared.some(({key})=>this.view.hasEditingChanges(key)||this.view.dirtyTracking.hasPendingChanges(key))){
        throw new Error('蓝图 DataView 混合更新目标已有其他修改，请先核对')
      }
      stagingUpdates=true
      if(prepared.length>1)this.host.updateNodeDataBatch(prepared)
      else if(singlePrepared)for(const [field,value] of Object.entries(singlePrepared.patch))this.view.updateEditingValue(singlePrepared.key,field,value)
      else throw new Error('蓝图 DataView 混合命令更新目标缺失')
      this.assertPreparedRows(preparedRows,owned)
      for(const child of children){
        const fields=createExpected.get(child.nodeId)
        if(!fields)throw new Error(`蓝图 DataView 混合命令新增字段快照缺失 ${child.nodeId}`)
        assertChildDispatchAccess(this.host,child.parentNodeId,fields)
      }
      for(const {key,patch} of prepared){
        const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===key)
        if(!row||this.view.editActionState(row)!=='enabled'||Object.keys(patch).some(field=>this.view.fieldAccess(row,field).write!=='allowed')){
          throw new Error(`蓝图混合更新派发前权限已变化：${key}`)
        }
      }
    }catch(error){
      verifyRead()
      const rollbackErrors:string[]=[]
      if(stagingUpdates){
        try{this.view.discardPendingChanges(prepared.map(item=>item.key))}catch(cause){rollbackErrors.push(`更新 overlay 清理失败：${cause instanceof Error?cause.message:String(cause)}`)}
        const unclearedUpdates=prepared.filter(item=>this.view.getEditingPatch(item.key)!==undefined||this.view.dirtyTracking.hasPendingChanges(item.key))
        if(unclearedUpdates.length)rollbackErrors.push(`更新 ${unclearedUpdates.map(item=>item.nodeId).join(',')} 仍有 overlay/pending`)
      }
      for(const [id,tracked] of [...owned].reverse())try{
        verifyRead()
        if(this.view.dirtyTracking.getPendingCreateSnapshot(id)!==tracked)continue
        const result=await this.view.removeRow(id)
        const succeeded=typeof result==='boolean'?result:result.success&&result.data!==false
        if(!succeeded||this.view.rows.some(row=>this.view.getPkKey(row)===id)||this.view.dirtyTracking.hasPendingChanges(id))rollbackErrors.push(`新增 ${id} 未确认移除`)
      }catch(cause){rollbackErrors.push(`新增 ${id} 移除失败：${cause instanceof Error?cause.message:String(cause)}`)}
      if(rollbackErrors.length){this.#pendingChildBatch=pending;this.ledger.blockStage()}
      if(rollbackErrors.length)throw new Error(`蓝图混合暂存失败且清理未确认；原 IDs/patch 已锁定：${rollbackErrors.join('；')}`)
      throw error
    }
    this.#pendingChildBatch=Object.freeze({...pending,receipt:review?.receipt,outgoing:this.capturePendingChildBatchOutgoing(ids),state:'unknown',submitted:true})
    await this.dispatchPendingChildBatch(this.#pendingChildBatch)
    await this.verifyPendingChildBatch()
    return children.map(child=>child.nodeId)
  }

  /** 按原提交键核对子节点批次结果。 */
  async verifyPendingChildBatch():Promise<void>{
    const pending=this.#pendingChildBatch
    if(!pending)throw new Error('蓝图 DataView 批量新增原命令缺失')
    if(pending.state==='not-applied'){
      if ([...pending.expected.values()].some(fields => newBlueprintBindingId(fields) !== undefined)) {
        await this.host.verifyChildBindings(pending.expected.values())
        if (this.#pendingChildBatch !== pending) throw Error('原蓝图新增批次已变化')
      }
      this.assertPendingChildBatchReadyForRetry(pending)
      // 明确未应用后的另一次人工提交不能补签原策划请求。
      this.#pendingChildBatch=Object.freeze({...pending,receipt:undefined,state:'unknown'})
      await this.dispatchPendingChildBatch(this.#pendingChildBatch)
      return this.verifyPendingChildBatch()
    }
    const result=await this.readPendingBatch(pending)
    if(!result.complete)throw Error(describeBlueprintBatch(result))
  }

  /** 只核验原命令。已明确未应用的批次需另行人工决定，不能由查证按钮派发。 */
  captureVerification():(()=>Promise<BlueprintBatchReadback>)|undefined {
    const pending=this.#pendingChildBatch
    if(!pending?.submitted||pending.state==='not-applied')return undefined
    return async()=>{
      this.host.assertUsable()
      if(this.host.isBusy()||this.#pendingChildBatch!==pending)throw Error('原蓝图批次已变化或正在核验')
      return this.readPendingBatch(pending)
    }
  }

  private async readPendingBatch(original:PendingChildCreateBatch):Promise<BlueprintBatchReadback>{
    if(!original.submitted||original.state==='not-applied')throw Error('蓝图 DataView 原批次未派发或已明确未应用')
    if(original.state==='unknown'){
      if(!this.host.hasUnconfirmedSave())throw Error('蓝图 DataView 批量新增未知回执已失去原查询捕获；拒绝重放')
      // DataSet 持有原日志和精确键。只有原请求仍在待核验时才可经该入口复查。
      if(original.receipt){
        const state=await original.receipt.verify(this.view)
        if(this.#pendingChildBatch!==original)throw Error('原蓝图批次已变化')
        if(state==='unknown')throw Error('原批新增回执待核验')
        if(state==='not-applied'){
          this.retireRejectedBatch(original)
          throw Error('原批新增明确未应用，请重新核对')
        }
        this.#pendingChildBatch=Object.freeze({...original,state:'accepted'})
      }else await this.dispatchPendingChildBatch(original)
    }
    const pending=this.#pendingChildBatch
    if(pending?.ids!==original.ids||this.host.hasUnconfirmedSave())throw Error('原蓝图批次已变化或回执待核验')
    const revision=this.host.currentRevision(),node=this.host.currentNodeId()
    await this.host.queryProjectRows(revision,node)
    if(this.#pendingChildBatch!==pending)throw Error('原蓝图批次已变化')
    this.host.setTreeQueryLoaded(true)
    this.host.treeProjection()
    const targets:BlueprintBatchTarget[]=[]
    const creates=new Set(pending.children.map(child=>child.nodeId))
    for(const item of [...pending.children,...pending.updates]){
      const fields=pending.expected.get(item.nodeId)
      if(!fields)throw Error('原蓝图批次缺少目标字段')
      targets.push({nodeId:item.nodeId,parentNodeId:item.parentNodeId,kind:creates.has(item.nodeId)?'create':'update',fields})
    }
    if(targets.length!==pending.ids.length||targets.some((item,i)=>item.nodeId!==pending.ids[i]))throw Error('原批目标与派发键不符')
    const result=readBlueprintBatch({view:this.view,projectId:this.projectId,targets,
      receipt:pending.state==='accepted'?'accepted':'unconfirmed'})
    this.host.assertTarget(revision,node)
    if(this.#pendingChildBatch!==pending)throw Error('原蓝图批次已变化')
    if(result.complete)this.#pendingChildBatch=undefined
    return result
  }

  private snapshotFields(row:DataRow):Readonly<DataRow>{
    const fields=this.view.columns.filter(column=>!column.isComputed&&!column.computeExpression).map(column=>column.name)
    return Object.freeze(Object.fromEntries(fields.filter(field=>Object.hasOwn(row,field))
      .map(field=>[field,structuredClone(row[field])])))
  }

  /** 后续行异步准备期间，不得将早先行的新增字段或编辑覆盖并入原命令。 */
  private assertPreparedRows(prepared:ReadonlyMap<string,Readonly<DataRow>>,owned:ReadonlyMap<string,DataRow>):void{
    for(const [id,original] of prepared){
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===id)
      const current=row&&this.snapshotFields(row)
      if(!current||!owned.has(id)||owned.get(id)!==this.view.dirtyTracking.getPendingCreateSnapshot(id)||this.view.hasEditingChanges(id)
        ||Object.keys(current).length!==Object.keys(original).length
        ||Object.entries(original).some(([field,value])=>!Object.hasOwn(current,field)||!Object.is(current[field],value))){
        throw new Error(`蓝图新增行在批次准备期间已变化：${id}`)
      }
    }
  }

  private capturePendingChildBatchOutgoing(ids:ReadonlyArray<string|number>):ReadonlyMap<string|number,Readonly<Record<string,unknown>>>{
    return new Map(ids.map(id=>{
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===id)
      if(!row)throw new Error(`蓝图 DataView 批次派发行缺失：${String(id)}`)
      return [id,this.snapshotFields(this.view.getEditingRow(id)??row)]
    }))
  }

  private retireRejectedBatch(pending:PendingChildCreateBatch):boolean{
    const outcome=pending.receipt?.discardRejectedDraft(this.view)
    if(!outcome||outcome==='unresolved')return false
    this.#pendingChildBatch=undefined
    if(outcome==='retained'){
      this.ledger.blockStage()
      throw Error('原批新增明确未应用，草稿已变化或未能撤销，已保留，请人工核对')
    }
    return true
  }

  private async dispatchPendingChildBatch(pending:PendingChildCreateBatch):Promise<void>{
    const captured=this.#pendingChildBatch
    if(captured!==pending)throw new Error('蓝图 DataView 原批次在派发前已变化')
    try{
      const save=()=>this.dataSet.saveChanges({views:[{tableName:this.view.tableName,viewId:this.view.viewId,ids:[...pending.ids]}]})
      const result=await (pending.receipt?pending.receipt.observe(this.view,pending.ids,save):save())
      assertBlueprintBatchSaveCounts({result,view:this.view,expectedCreated:pending.children.length,expectedSaved:pending.updates.length})
      if(this.#pendingChildBatch!==pending)throw new Error('蓝图 DataView 原批次回执身份已变化')
      this.#pendingChildBatch=Object.freeze({...pending,state:'accepted'})
    }catch(error){
      if(this.#pendingChildBatch===pending&&!this.retireRejectedBatch(pending)){
        const state=!pending.receipt&&error instanceof Error&&error.message.includes('SPARK_SAVE_NOT_APPLIED')?'not-applied'
          :error instanceof Error&&error.message.startsWith('蓝图 DataView 批次回执计数不完整')?'blocked'
            :this.host.hasUnconfirmedSave()?'unknown':'blocked'
        this.#pendingChildBatch=Object.freeze({...pending,state})
      }
      throw error
    }
  }

  private assertPendingChildBatchReadyForRetry(pending:PendingChildCreateBatch):void{
    if(this.host.isBusy()||this.host.hasUnconfirmedSave())throw new Error('蓝图 DataView 原批次重试前必须先核验任何未知回执')
    const parents=new Map<string,DataRow>()
    for(const child of pending.children){
      if(parents.has(child.parentNodeId))continue
      const parent=this.host.requireCurrentParent(child.parentNodeId)
      if(parent['SysId']!==this.projectId||this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible'
        ||this.view.createChildActionState(parent)!=='enabled')throw new Error(`蓝图 DataView 原批次重试的父身份或当次新增权限不可确认：${child.parentNodeId}`)
      parents.set(child.parentNodeId,parent)
    }
    const targetIds=new Set(pending.ids)
    for(const row of this.view.rows){
      const id=this.view.getPkKey(row)
      if(id!==undefined&&(this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id))&&!targetIds.has(id)){
        throw new Error('蓝图 DataView 原批次重试不得夹带其他草稿')
      }
    }
    for(const id of pending.ids){
      const command=pending.children.find(child=>child.nodeId===String(id))
      const update=pending.updates.find(item=>item.nodeId===String(id))
      const parent=command===undefined?undefined:parents.get(command.parentNodeId)
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===id)
      const effective=row===undefined?undefined:this.view.getEditingRow(id)??row
      const patch=this.view.getEditingPatch(id)
      const expected=pending.expected.get(id)
      const originalOutgoing=pending.outgoing.get(id)
      const outgoing=this.capturePendingChildBatchOutgoing([id]).get(id)
      if(!row)throw new Error(`蓝图 DataView 原批次重试的稳定ID不存在：${String(id)}`)
      if(command&&!parent)throw new Error(`蓝图 DataView 原批次新增父节点缺失：${String(id)}`)
      if((!command&&!update)||(command&&!parent)||!expected||!this.view.dirtyTracking.hasPendingChanges(id)
        ||(update&&row['prowid']!==update.parentNodeId)
        ||!effective||!originalOutgoing||!outgoing
        ||Object.entries(patch??{}).some(([field,value])=>!Object.hasOwn(expected,field)||!sameWireValue(expected[field],value))
        ||Object.entries(expected).some(([field,value])=>!Object.hasOwn(effective,field)||!sameWireValue(effective[field],value))
        ||Object.keys(originalOutgoing).length!==Object.keys(outgoing).length
        ||Object.entries(originalOutgoing).some(([field,value])=>!Object.hasOwn(outgoing,field)||!sameWireValue(outgoing[field],value))){
        throw new Error(`蓝图 DataView 原批次重试的稳定ID或字段快照已变化：${String(id)}`)
      }
      const validation=this.view.validator?.validateColumns(row,new Set(Object.keys(expected)))
      if(validation&&!validation.valid)throw new Error(validation.errors[0]?.message??`蓝图 DataView 原批次字段校验失败：${String(id)}`)
      if(command&&parent)for(const field of Object.keys(expected))if(field!=='rowid'&&this.view.fieldAccess(parent,field).write!=='allowed'){
        throw new Error(`蓝图 DataView 原批次重试权限已失效：${field}`)
      }
      if(update&&Object.keys(expected).some(field=>!this.host.hasOutput(field)||this.view.fieldAccess(row,field).read!=='visible'||this.view.fieldAccess(row,field).write!=='allowed'))throw new Error(`蓝图 DataView 原批次更新权限已失效：${String(id)}`)
    }
  }
}

/** 核对仅展示原命令身份和可见性结论，不将原字段数据写入工作台记录。 */
export function describeBlueprintBatch(result:BlueprintBatchReadback):string {
  const labels={matched:'已对上',unreadable:'不可读取',identity:'身份不符',missing:'未查到',duplicate:'不唯一',different:'字段不符'}
  const summary=result.complete?'原提交已确认':result.receipt==='accepted'?'原批已受理，部分节点待核':'原批回执未确认'
  const items=result.items.map(item=>`${item.kind==='create'?'新增':'修改'} ${item.nodeId} ${labels[item.state]}`)
  return `${summary}。${items.join('，')}`
}
