/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-child-nodes
 * 职责：在已存在父节点下新增单个子节点（含默认模块节点）、预检与未知回执恢复；独占单节点新增的待核验身份与回执阶段。
 * 边界：只经同一蓝图 DataView 新增并保存；共享状态经 BlueprintChildNodesHost 与未确认账本读写；未知回执只核验原新增，不创建第二条。
 * AI用途：在现有父节点下新增一项时保留本次身份，以便按原键核验未知结果。
 */
import type {BlueprintReceiptCheck} from '@spark-appworks/spark-project-model'
import type {DataRow, DataView, DataViewChildRowInput} from '@spark-appworks/spark-data'
import {assertBlueprintNavigationTargets} from '@/platform-adapters/resources/system/project-blueprint/model-rules'
import {assertUnpublishedChild, childCreateFields, moduleChildFields, nextSiblingOrder} from '@/platform-adapters/project/blueprint-workspace/blueprint-child-node'
import {assertExplicitCandidateId, unsupportedModuleOverride} from '@/platform-adapters/project/blueprint-workspace/blueprint-module-candidate'
import {assertNewBlueprintBindingReadback, newBlueprintBindingId} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import type {BlueprintChildReceiptState} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-receipt'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-ledger'
import {discardRejectedBlueprintSave} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt'
import {isBlueprintRootParent, sameWireValue} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-shared'

/** 人工已采纳的新增命令必须在等待结束后复核原会话，不能接管其他待核验命令。 */
export type BlueprintChildReview = Readonly<{
  /** 在变更进入待提交区之前复核操作条件。 */
  beforeStage: () => void
  /** 每行异步准备返回后复核会话。此时本次草稿已存在，不能再要求视图无修改。 */
  afterCreate: () => void
  /** 原策划命令的接收方。非策划新增不记录。 */
  receipt?:BlueprintReceiptCheck|undefined
}>

/** 人工采纳的单节点新增命令。固定目标节点 ID，暂存前与创建草稿后分别复核原会话，不接管已有待核验命令。 */
export type ReviewedChildCreate = BlueprintChildReview & Readonly<{
  /** 在应用蓝图中定位原始节点。 */
  nodeId: string
}>

/** 单子节点协作者的宿主：刷新、懒加载登记与公开命令仍经主类调用，保证覆盖与间谍有效。 */
export type BlueprintChildNodesHost = BlueprintWorkspaceHost & Readonly<{
  /** 确认延迟装载过程所处的空闲状态。 */
  lazyIdle: () => Promise<void>
  /** 按当前项目刷新原蓝图视图。 */
  refreshView: () => Promise<void>
  /** 核对添加目标仍是当前父节点。 */
  requireCurrentParent: (parentNodeId:string) => DataRow
  /** 确定目标节点的同级排序值。 */
  orderValue: (order:number,field?:string) => number|string
  /** 写入懒加载登记：子节点新增确认后其父节点已装载直接子行。 */
  markLazyParentLoaded: (parentNodeId:string) => void
  /** 对应公开 `hasPendingChildCreate`（含批量原命令）。 */
  hasPendingChildCreate: () => boolean
  /** 对应公开 `loadChildren()`。 */
  loadChildren: (nodeId:string) => Promise<void>
  /** 对应公开 `assertCanAddChild()`。 */
  assertCanAddChild: (parentNodeId:string) => void
  /** 对应公开 `preflightChildNode()`。 */
  preflightChildNode: (parentNodeId:string,input:Record<string,unknown>) => Record<string,unknown>
  /** 首次新增前按本次蓝图查询验证非空空间引用。 */
  verifyChildBindings: (fields: Iterable<Readonly<DataRow>>) => Promise<void>
  /** 对应公开 `addChildNode()`。 */
  addChildNode: (parentNodeId:string,input:Record<string,unknown>,explicitNodeId?:string) => Promise<string|number>
  /** 核对已派发模块候选的创建结果。 */
  settleDispatchedModuleCandidate: (id:string|number) => void
}>

/** 蓝图单子节点新增协作者。 */
export class BlueprintWorkspaceChildNodes {
  #unconfirmedChildId: string | number | undefined
  #childReceiptState: BlueprintChildReceiptState

  /** 通过单节点宿主准备新增，并在共享账本核对未确认行。 */
  constructor(private readonly host: BlueprintChildNodesHost, private readonly ledger: BlueprintUnconfirmedLedger) {}

  private get view(): DataView {return this.host.view}

  private get dataSet() {return this.host.dataSet}

  private get projectId(): string {return this.host.projectId}

  /** 单节点新增的回执或回读尚未确认。 */
  get hasPendingChild(): boolean {return this.#unconfirmedChildId!==undefined}

  /** 待核验的单节点新增身份。 */
  get pendingChildId(): string | number | undefined {return this.#unconfirmedChildId}

  /** 按原父行核验新增子节点的许可。 */
  assertCanAddChild(parentNodeId:string):void{
    this.host.assertWritable()
    if(this.host.isBusy()||this.host.hasUnconfirmedSave())throw new Error('蓝图 DataView 正在保存或回执待核验')
    if(this.host.isDirty())throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    const parent=this.host.requireCurrentParent(parentNodeId)
    if(this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible')throw new Error('蓝图 DataView 未返回可识别的所选父节点')
    if(this.view.createChildActionState(parent)!=='enabled')throw new Error('蓝图 DataView 当前查询不允许在该父节点下新增子节点')
  }

  /** 在新增前校验父节点、字段与目标身份。 */
  preflightChildNode(parentNodeId:string,input:Record<string,unknown>):Record<string,unknown>{
    this.host.assertCanAddChild(parentNodeId)
    if(!this.view.supportsExplicitIdentityCreate||this.view.primaryKey!=='rowid')throw new Error('蓝图 DataView 当前查询不支持显式正式身份新增')
    const parent=this.host.requireCurrentParent(parentNodeId)
    const expected=childCreateFields({fields:input,projectId:this.projectId,parentNodeId})
    // 蓝图编码器输出数字，排序和导航标志按当前正式列的类型提交。
    for (const field of ['FunOrderValue', 'IsShowAtNav', 'IsShowChildItem', 'BeginGroup']) {
      const value = expected[field]
      if (typeof value === 'number' && Number.isFinite(value)) expected[field] = this.host.orderValue(value, field)
    }
    for(const field of Object.keys(expected)){
      if(!this.host.hasOutput(field))throw new Error(`蓝图 DataView 未正式输出子节点新增字段 ${field}`)
      const access=this.view.fieldAccess(parent,field)
      if(access.write!=='allowed')throw new Error(`蓝图 DataView 当前查询不允许新增字段 ${field}`)
    }
    const validation=this.view.validator?.validateColumns(expected,new Set(Object.keys(expected)))
    if(validation&&!validation.valid)throw new Error(validation.errors[0]?.message??'蓝图子节点字段校验失败')
    assertBlueprintNavigationTargets(expected)
    return expected
  }

  /** 在已核对的父节点下新增正式子项。 */
  async addChildNode(parentNodeId:string,input:Record<string,unknown>,target?:string | ReviewedChildCreate):Promise<string|number>{
    const reviewed = typeof target === 'object' ? target : undefined
    const explicitNodeId = typeof target === 'string' ? target : reviewed?.nodeId
    this.host.assertWritable()
    const verifyOriginal = reviewed ? this.view.captureReadResult() : undefined
    await this.host.lazyIdle()
    verifyOriginal?.()
    if(this.host.hasPendingChildCreate()){
      if (reviewed) throw new Error('原新增待核验，不能沿用新策划命令')
      const id=this.#unconfirmedChildId
      if(id===undefined)throw new Error('蓝图子节点待核验身份缺失')
      if(explicitNodeId!==undefined&&explicitNodeId!==id)throw new Error('蓝图子节点待核验身份与本次稳定节点ID不一致')
      const patch=this.ledger.patches.get(id)??{}
      const staged=this.view.rows.find(row=>this.view.getPkKey(row)===id&&row['SysId']===this.projectId)
      if(!staged||this.view.fieldAccess(staged,'prowid').read!=='visible'||staged['prowid']!==parentNodeId
        ||Object.entries(patch).some(([field,value])=>this.view.fieldAccess(staged,field).read!=='visible'||!sameWireValue(staged[field],value))){
        throw new Error('蓝图子节点原始身份、父级或字段回读无法确认')
      }
      if(this.#childReceiptState!=='accepted'){
        try{
          const recovered=await this.dataSet.saveChanges({views:[{tableName:this.view.tableName,viewId:this.view.viewId,ids:[id]}]})
          if(!recovered.success)throw recovered.error??new Error(recovered.message??'蓝图子节点回执仍未确认')
          this.#childReceiptState='accepted'
        }catch(error){if(this.host.hasUnconfirmedSave())this.#childReceiptState='unknown';else if(this.#childReceiptState==='pending')await this.clearPendingChildCreate(id);throw error}
      }
      this.host.markLazyParentLoaded(parentNodeId);await this.host.refreshView()
      this.host.synchronizeCurrentRow()
      const row=this.view.rows.find(item=>this.view.getPkKey(item)===id&&item['SysId']===this.projectId&&item['prowid']===parentNodeId)
      if(!row||Object.entries(patch).some(([field,value])=>!sameWireValue(row[field],value)))throw new Error('蓝图子节点未知回执核验回读不一致')
      assertNewBlueprintBindingReadback(this.view, row, patch)
      this.host.settleDispatchedModuleCandidate(id)
      this.ledger.clear();this.#unconfirmedChildId=undefined;this.#childReceiptState=undefined;return id
    }
    const verifyRead=this.view.captureReadResult()
    const expected=this.host.preflightChildNode(parentNodeId,input)
    const scenarioId = newBlueprintBindingId(expected)
    if (scenarioId !== undefined) {
      await this.host.verifyChildBindings([expected])
      verifyRead()
      this.host.preflightChildNode(parentNodeId, expected)
    }
    reviewed?.beforeStage()
    const id=explicitNodeId??crypto.randomUUID().replaceAll('-','').toUpperCase()
    const parent=this.host.requireCurrentParent(parentNodeId)
    const owned=new Map<string,DataRow>()
    try {
      const created=await stageBlueprintChild(this.view,owned,{parentRow:parent,parentField:'rowid',childForeignKey:'prowid',
        identity:{field:'rowid',value:id},
        data:Object.fromEntries(Object.entries(expected).filter(([field])=>field!=='rowid'&&field!=='prowid'))})
      verifyRead()
      if('success' in created)throw new Error('蓝图 DataView 未准备出正式新增行')
      reviewed?.afterCreate()
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===id)
      if(!owned.has(id)||owned.get(id)!==this.view.dirtyTracking.getPendingCreateSnapshot(id)
        ||row?.['rowid']!==id||row['SysId']!==this.projectId||row['prowid']!==parentNodeId){
        throw new Error('蓝图 DataView owner 未准备有效子节点身份或父级绑定')
      }
      assertUnpublishedChild(row)
      assertChildDispatchAccess(this.host, parentNodeId, expected)
      if (scenarioId !== undefined && row['conid'] !== scenarioId) throw Error('蓝图子节点暂存的数据空间与已核候选不一致')
      if(this.view.hasEditingChanges(id)||Object.entries(expected).some(([field,value])=>!sameWireValue(row[field],value))){
        throw Error('蓝图子节点暂存字段与原命令不一致')
      }
      const validation=this.view.validator?.validateColumns(row,new Set(Object.keys(expected)))
      if(validation&&!validation.valid)throw new Error(validation.errors[0]?.message??'蓝图子节点字段校验失败')
    } catch (error) {
      verifyRead()
      const tracked=owned.get(id)
      if(tracked&&this.view.dirtyTracking.getPendingCreateSnapshot(id)===tracked){
        try {
          await this.view.removeRow(id)
          if(this.view.dirtyTracking.getPendingCreateSnapshot(id)===tracked)throw Error('原新增登记仍在')
        } catch (cause) {
          this.ledger.blockStage()
          throw new Error('蓝图子节点暂存回滚未确认，保存已阻断',{cause})
        }
      }
      throw error
    }
    this.ledger.stage([id],new Map([[id,expected]]));this.#unconfirmedChildId=id;this.#childReceiptState='pending'
    let saved
    try{saved=await this.dataSet.saveChanges({views:[{tableName:this.view.tableName,viewId:this.view.viewId,ids:[id]}]})}
    catch(error){if(this.host.hasUnconfirmedSave())this.#childReceiptState='unknown';else await this.clearPendingChildCreate(id);throw error}
    if(!saved.success){await this.clearPendingChildCreate(id);throw saved.error??new Error(saved.message??'蓝图子节点保存失败')}
    this.#childReceiptState='accepted'
    this.host.markLazyParentLoaded(parentNodeId);await this.host.refreshView()
    this.host.synchronizeCurrentRow()
    const confirmed=this.view.rows.find(row=>this.view.getPkKey(row)===id&&row['SysId']===this.projectId&&row['prowid']===parentNodeId)
    if(!confirmed||Object.entries(expected).some(([field,value])=>!sameWireValue(confirmed[field],value)))throw new Error('蓝图子节点保存后未通过 DataView 正式回读')
    assertNewBlueprintBindingReadback(this.view, confirmed, expected)
    this.ledger.clear();this.#unconfirmedChildId=undefined;this.#childReceiptState=undefined
    return id
  }

  /**
   * 在已存在父节点下新增一个默认模块节点（同级/子级新增共用），排序值取已装载同级最大值 + 1。
   * 存在子节点未知回执时只核验原新增，不创建第二条（此时忽略 fields）。
   * fields 只允许覆盖内容字段（名称/能力名/描述/阶段/类型），父级、排序与身份字段仍由 owner 决定。
   */
  async addModuleNode(parentNodeId:string,fields?:Readonly<Record<string,unknown>>,explicitNodeId?:string):Promise<string|number>{
    const parentId=parentNodeId.trim()
    if(!parentId||isBlueprintRootParent(parentId))throw new Error('蓝图 DataView 新增模块父节点身份无效')
    if(explicitNodeId!==undefined)assertExplicitCandidateId(explicitNodeId)
    const unsupported=unsupportedModuleOverride(fields)
    if(unsupported)throw new Error(`蓝图新增模块不允许覆盖字段 ${unsupported}`)
    if(this.host.hasPendingChildCreate())return this.host.addChildNode(parentId,{},explicitNodeId)
    await this.host.loadChildren(parentId)
    const orders=this.view.rows.filter(row=>String(row['prowid']??'').trim()===parentId).map(row=>Number(row['FunOrderValue']??0))
    const order=nextSiblingOrder(orders)
    return this.host.addChildNode(parentId,moduleChildFields({
      order,overrides:fields??{},includeBeginGroup:this.host.hasOutput('BeginGroup'),orderValue:(value,field)=>this.host.orderValue(value,field),
    }),explicitNodeId)
  }

  private async clearPendingChildCreate(id:string|number):Promise<void>{
    if(!discardRejectedBlueprintSave({dataSet:this.dataSet,view:this.view,ids:[id]})&&this.view.rows.some(row=>this.view.getPkKey(row)===id&&this.view.dirtyTracking.hasPendingChanges(id)))await this.view.removeRow(id)
    this.ledger.forget(id)
    if(this.#unconfirmedChildId===id){this.#unconfirmedChildId=undefined;this.#childReceiptState=undefined}
  }
}

/** 暂存后仍须按原父行核对新增动作与提交字段。仅用于新写入，不阻断原回执核验。 */
export function assertChildDispatchAccess(
  host: Pick<BlueprintChildNodesHost,'assertWritable'|'requireCurrentParent'|'view'>,
  parentNodeId: string,
  fields: Readonly<DataRow>,
): void {
  host.assertWritable()
  const parent = host.requireCurrentParent(parentNodeId)
  const view = host.view
  if (view.fieldAccess(parent,'rowid').read !== 'visible' || view.fieldAccess(parent,'SysId').read !== 'visible'
    || view.createChildActionState(parent) !== 'enabled'
    || Object.keys(fields).some(field => field !== 'rowid' && view.fieldAccess(parent,field).write !== 'allowed')) {
    throw new Error(`蓝图新增派发前权限已变化：${parentNodeId}`)
  }
}

/** DataView 在暂存模式下同步登记新增，异步返回前保留原登记以区分同键新稿。 */
export function stageBlueprintChild(view:DataView,owned:Map<string,DataRow>,input:DataViewChildRowInput){
  const id=input.identity?.value
  if(typeof id!=='string'||!id.trim())throw new Error('蓝图新增缺少正式节点身份')
  if(view.rows.some(row=>view.getPkKey(row)===id)||view.dirtyTracking.hasPendingChanges(id)){
    throw new Error(`蓝图新增目标已被占用：${id}`)
  }
  const pending=view.addChildRow(input)
  const tracked=view.dirtyTracking.getPendingCreateSnapshot(id)
  if(tracked)owned.set(id,tracked)
  return pending
}
