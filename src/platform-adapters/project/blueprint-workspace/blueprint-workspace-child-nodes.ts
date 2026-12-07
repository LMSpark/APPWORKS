/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-child-nodes
 * 职责：在已存在父节点下新增单个子节点（含默认模块节点）、预检与未知回执恢复；独占单节点新增的待核验身份与回执阶段。
 * 边界：只经同一蓝图 DataView 新增并保存；共享状态经 BlueprintChildNodesHost 与未确认账本读写；未知回执只核验原新增，不创建第二条。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {assertBlueprintNavigationTargetScope} from '@/platform-adapters/resources/system/project-blueprint/model-rules'
import {childCreateFields, moduleChildFields, nextSiblingOrder} from '@/platform-adapters/project/blueprint-workspace/blueprint-child-node'
import {assertExplicitCandidateId, unsupportedModuleOverride} from '@/platform-adapters/project/blueprint-workspace/blueprint-module-candidate'
import {assertNewBlueprintBindingReadback, newBlueprintBindingId} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import type {BlueprintChildReceiptState} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-receipt'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-ledger'
import {discardRejectedBlueprintSave} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt'
import {isBlueprintRootParent, sameWireValue} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-shared'

/** 单子节点协作者的宿主：刷新、懒加载登记与公开命令仍经主类调用，保证覆盖与间谍有效。 */
export type BlueprintChildNodesHost = BlueprintWorkspaceHost & Readonly<{
  lazyIdle: () => Promise<void>
  refreshView: () => Promise<void>
  requireCurrentParent: (parentNodeId:string) => DataRow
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
  settleDispatchedModuleCandidate: (id:string|number) => void
}>

/** 蓝图单子节点新增协作者。 */
export class BlueprintWorkspaceChildNodes {
  #unconfirmedChildId: string | number | undefined
  #childReceiptState: BlueprintChildReceiptState

  constructor(private readonly host: BlueprintChildNodesHost, private readonly ledger: BlueprintUnconfirmedLedger) {}

  private get view(): DataView {return this.host.view}

  private get dataSet() {return this.host.dataSet}

  private get projectId(): string {return this.host.projectId}

  /** 单节点新增的回执或回读尚未确认。 */
  get hasPendingChild(): boolean {return this.#unconfirmedChildId!==undefined}

  /** 待核验的单节点新增身份。 */
  get pendingChildId(): string | number | undefined {return this.#unconfirmedChildId}

  assertCanAddChild(parentNodeId:string):void{
    this.host.assertWritable()
    if(this.host.isBusy()||this.host.hasUnconfirmedSave())throw new Error('蓝图 DataView 正在保存或回执待核验')
    if(this.host.isDirty())throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    const parent=this.host.requireCurrentParent(parentNodeId)
    if(this.view.fieldAccess(parent,'rowid').read!=='visible'||this.view.fieldAccess(parent,'SysId').read!=='visible')throw new Error('蓝图 DataView 未返回可识别的所选父节点')
    if(this.view.createChildActionState(parent)!=='enabled')throw new Error('蓝图 DataView 当前查询不允许在该父节点下新增子节点')
  }

  preflightChildNode(parentNodeId:string,input:Record<string,unknown>):Record<string,unknown>{
    this.host.assertCanAddChild(parentNodeId)
    if(!this.view.supportsExplicitIdentityCreate||this.view.primaryKey!=='rowid')throw new Error('蓝图 DataView 当前查询不支持显式正式身份新增')
    const parent=this.host.requireCurrentParent(parentNodeId)
    const expected=childCreateFields({fields:input,projectId:this.projectId,parentNodeId})
    for(const field of Object.keys(expected)){
      if(!this.host.hasOutput(field))throw new Error(`蓝图 DataView 未正式输出子节点新增字段 ${field}`)
      const access=this.view.fieldAccess(parent,field)
      if(access.write!=='allowed')throw new Error(`蓝图 DataView 当前查询不允许新增字段 ${field}`)
    }
    const validation=this.view.validator?.validateColumns(expected,new Set(Object.keys(expected)))
    if(validation&&!validation.valid)throw new Error(validation.errors[0]?.message??'蓝图子节点字段校验失败')
    assertBlueprintNavigationTargetScope(expected['NavigationUrl'])
    return expected
  }

  async addChildNode(parentNodeId:string,input:Record<string,unknown>,explicitNodeId?:string):Promise<string|number>{
    this.host.assertWritable()
    await this.host.lazyIdle()
    if(this.host.hasPendingChildCreate()){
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
    const expected=this.host.preflightChildNode(parentNodeId,input)
    const scenarioId = newBlueprintBindingId(expected)
    if (scenarioId !== undefined) {
      await this.host.verifyChildBindings([expected])
      this.host.preflightChildNode(parentNodeId, expected)
    }
    const nodeId=explicitNodeId??crypto.randomUUID().replaceAll('-','').toUpperCase()
    const parent=this.host.requireCurrentParent(parentNodeId)
    const created=await this.view.addChildRow({parentRow:parent,parentField:'rowid',childForeignKey:'prowid',
      identity:{field:'rowid',value:nodeId},
      data:Object.fromEntries(Object.entries(expected).filter(([field])=>field!=='rowid'&&field!=='prowid'))})
    if('success' in created)throw new Error('蓝图 DataView 未准备出正式新增行')
    const id=this.view.getPkKey(created)
    if((typeof id!=='string'&&typeof id!=='number')||!String(id).trim()||created['rowid']!==id||created['SysId']!==this.projectId||created['prowid']!==parentNodeId){
      if((typeof id==='string'||typeof id==='number')&&this.view.rows.some(row=>this.view.getPkKey(row)===id&&this.view.dirtyTracking.hasPendingChanges(id)))await this.view.removeRow(id)
      throw new Error('蓝图 DataView owner 未准备有效子节点身份或父级绑定')
    }
    if (scenarioId !== undefined && created['conid'] !== scenarioId) {
      await this.view.removeRow(id)
      throw Error('蓝图子节点暂存的数据空间与已核候选不一致')
    }
    const validation=this.view.validator?.validateColumns(created,new Set(Object.keys(expected)))
    if(validation&&!validation.valid){await this.view.removeRow(id);throw new Error(validation.errors[0]?.message??'蓝图子节点字段校验失败')}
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
