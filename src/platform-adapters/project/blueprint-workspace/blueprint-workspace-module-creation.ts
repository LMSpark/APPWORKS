/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-module-creation
 * 职责：未挂载根模块的新增与未知回执恢复，以及 AI 候选行的稳定身份分配、提交与已确认候选登记；独占根模块待核验身份与候选登记。
 * 边界：只经同一蓝图 DataView 新增并保存；共享状态经 BlueprintModuleCreationHost 与未确认账本读写；未知回执只核验原提交，不重复新增。
 * AI用途：生成模块时保留候选身份和已确认登记，核验原提交后再决定能否新增。
 */
import {assertUnpublishedChild} from './blueprint-child-node'
import {discardRejectedBlueprintSave,type BlueprintSaveResult} from './blueprint-workspace-receipt'
import type {DataView} from '@spark-appworks/spark-data'
import {
  assertExplicitCandidateId, captureModuleCandidate as freezeModuleCandidate, rootModuleFields, sameModuleCandidate, unsupportedModuleOverride,
  type BlueprintModuleCreateCandidate, type BlueprintModuleCommand,
} from './blueprint-module-candidate'
import type {BlueprintWorkspaceHost} from './blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from './blueprint-workspace-ledger'
import {isBlueprintRootParent, sameWireValue} from './blueprint-workspace-shared'

/** 模块新增协作者的宿主：保存、刷新与公开命令仍经主类调用，保证覆盖与间谍有效。 */
export type BlueprintModuleCreationHost = BlueprintWorkspaceHost & Readonly<{
  /** 确认延迟装载过程所处的空闲状态。 */
  lazyIdle: () => Promise<void>
  /** 按新根节点身份接纳创建回执。 */
  acceptRootReceipt: (result:BlueprintSaveResult) => void
  /** 仅提交本次明确指定的行键。 */
  saveIds: (targetIds?:Array<string|number>) => Promise<void>
  /** 确定目标节点的同级排序值。 */
  orderValue: (order:number,field?:string) => number|string
  /** 对应公开 `hasPendingBlueprintCommand`。 */
  hasPendingBlueprintCommand: () => boolean
  /** 对应公开 `addRootModule()`。 */
  addRootModule: (fields?:Readonly<Record<string,unknown>>,explicitNodeId?:string) => Promise<string|number>
  /** 对应公开 `addModuleNode()`。 */
  addModuleNode: (parentNodeId:string,fields?:Readonly<Record<string,unknown>>,explicitNodeId?:string) => Promise<string|number>
}>

/** 蓝图根模块与 AI 候选新增协作者。 */
export class BlueprintWorkspaceModuleCreation {
  #unconfirmedRootId: string | number | undefined
  #dispatchedModuleCandidate:BlueprintModuleCreateCandidate|undefined
  #confirmedModuleCandidates = new Map<string,BlueprintModuleCreateCandidate>()

  /** 注入模块宿主和共享账本，保留候选在本工作区的提交身份。 */
  constructor(private readonly host: BlueprintModuleCreationHost, private readonly ledger: BlueprintUnconfirmedLedger) {}

  private get view(): DataView {return this.host.view}

  private get dataSet() {return this.host.dataSet}

  private get projectId(): string {return this.host.projectId}

  /** 根模块新增的回执或回读尚未确认。 */
  get hasPendingRoot(): boolean {return this.#unconfirmedRootId!==undefined}

  /** 保存恢复路径确认原根模块已读回后撤销待核验标记。 */
  clearPendingRoot(): void {this.#unconfirmedRootId=undefined}

  /** Create an unmounted root module through the current formal Base_NavigationInfo query owner; returns its formal row id. */
  async addRootModule(fields?: Readonly<Record<string, unknown>>, explicitNodeId?: string): Promise<string|number> {
    this.host.assertWritable()
    if(explicitNodeId!==undefined)assertExplicitCandidateId(explicitNodeId)
    const overrides = Object.entries(fields ?? {})
    const unsupported = unsupportedModuleOverride(fields)
    if (unsupported) throw new Error(`蓝图新增模块不允许覆盖字段 ${unsupported}`)
    await this.host.lazyIdle()
    if (this.host.isBusy()) throw new Error('蓝图 DataView 正在查询或保存')
    if (this.host.hasUnconfirmedSave() || this.#unconfirmedRootId !== undefined) {
      const id=this.#unconfirmedRootId
      if (id === undefined) throw new Error('蓝图 DataView 存在其他未确认保存')
      if(explicitNodeId!==undefined&&String(id)!==explicitNodeId)throw new Error('蓝图根模块原始候选身份与本次请求不一致')
      const expected=this.ledger.patches.get(id)
      if(!expected||overrides.some(([field,value])=>!sameWireValue(expected[field],value)))throw new Error('蓝图根模块原始候选字段与本次请求不一致')
      await this.host.saveIds([id])
      this.host.treeProjection()
      return id
    }
    if (this.host.isDirty()) throw new Error('蓝图 DataView 有未保存修改，请先保存或取消')
    if (!this.host.isTreeQueryLoaded()) throw new Error('蓝图 DataView 尚未加载项目树，不能新增根模块')
    if (this.view.addActionState() !== 'enabled') throw new Error('蓝图 DataView 当前查询不允许新增根模块')

    const input = rootModuleFields({
      projectId: this.projectId, overrides: Object.fromEntries(overrides), includeBeginGroup: this.host.hasOutput('BeginGroup'),
      orderValue: (order, field) => this.host.orderValue(order, field),
    })
    for (const field of Object.keys(input)) {
      if (!this.host.hasOutput(field)) throw new Error(`蓝图 DataView 未正式输出根模块新增字段 ${field}`)
      const access = this.view.newRowFieldAccess(field)
      if (access.read !== 'visible' || access.write !== 'allowed') throw new Error(`蓝图 DataView 当前查询不允许新增字段 ${field}`)
    }
    const verifyRead = this.view.captureReadResult()
    const tracking = this.view.dirtyTracking
    const before = new Set(tracking.pendingCreateIds)
    if (explicitNodeId !== undefined && this.view.rows.some(row => this.view.getPkKey(row) === explicitNodeId)) {
      throw new Error('蓝图 DataView owner 准备的根模块身份已存在')
    }
    // 暂存同步登记，手工新增仍由查询 owner 分配正式键。
    const pending = explicitNodeId === undefined
      ? this.view.addRow(input)
      : this.view.addRowWithIdentity({field:'rowid',value:explicitNodeId},input)
    const added = [...tracking.pendingCreateIds].filter(key => !before.has(key))
    const id = added.length === 1 ? added[0] : undefined
    const original = id === undefined ? undefined : tracking.getPendingCreateSnapshot(id)
    try {
      const row = await pending
      verifyRead()
      this.host.assertWritable()
      if ('success' in row) throw new Error('蓝图 DataView 未准备出正式新增行')
      if (id === undefined || !original || tracking.getPendingCreateSnapshot(id) !== original
        || !String(id).trim() || (explicitNodeId !== undefined && id !== explicitNodeId)
        || this.view.getPkKey(row) !== id || row['rowid'] !== id || row['SysId'] !== this.projectId || row['prowid'] !== '000000'
        || !this.view.rows.includes(row) || this.view.rows.some(other => other !== row && this.view.getPkKey(other) === id)) {
        throw new Error('蓝图 DataView owner 未准备有效根模块身份')
      }
      assertUnpublishedChild(row)
      if (this.view.addActionState() !== 'enabled') throw new Error('蓝图 DataView 当前查询不允许新增根模块')
      if (this.view.hasEditingChanges(id) || Object.entries(input).some(([field,value]) => !sameWireValue(row[field],value))) {
        throw new Error('蓝图根模块暂存字段与原命令不一致')
      }
      for (const field of Object.keys(input)) {
        const access = this.view.fieldAccess(row, field)
        if (access.read !== 'visible' || access.write !== 'allowed') throw new Error(`蓝图 DataView 新增行字段权限拒绝 ${field}`)
      }
      const validation = this.view.validator?.validateColumns(row, new Set(Object.keys(input)))
      if (validation && !validation.valid) throw new Error(validation.errors[0]?.message ?? '蓝图根模块字段校验失败')
    } catch (error) {
      verifyRead()
      if (id !== undefined && original && tracking.getPendingCreateSnapshot(id) === original) {
        try {
          await this.view.removeRow(id)
          if (tracking.getPendingCreateSnapshot(id) === original) throw new Error('原新增登记仍在')
        } catch (cause) {
          this.ledger.blockStage()
          throw new Error('蓝图根模块暂存回滚未确认，保存已阻断',{cause})
        }
      }
      throw error
    }
    await this.commitRootModule(id,input)
    return id
  }

  /** Allocate a stable formal node identity before rendering one page candidate DataView row. */
  createModuleCandidateId():string{
    this.host.assertWritable()
    return this.nextModuleCandidateId()
  }

  /** Submit the exact candidate row proof, retaining only its dispatched identity and wire payload for unknown recovery. */
  async saveModuleCandidate(proof:BlueprintModuleCommand):Promise<string>{
    const verifying='verifyOnly' in proof
    const candidate=verifying
      ?this.#confirmedModuleCandidates.get(proof.candidateId)??this.#dispatchedModuleCandidate
      :freezeModuleCandidate(proof,isBlueprintRootParent)
    if(candidate?.candidateId!==proof.candidateId||candidate.parentNodeId!==proof.parentNodeId){
      throw new Error('未找到原蓝图候选提交，不能重新新增')
    }
    const confirmed=this.#confirmedModuleCandidates.get(candidate.candidateId)
    if(confirmed){
      if(!sameModuleCandidate(confirmed,candidate))throw new Error('蓝图 AI 原候选字段已变化')
      this.assertCandidateReadback(confirmed)
      this.#confirmedModuleCandidates.delete(candidate.candidateId)
      return candidate.candidateId
    }
    const dispatched=this.#dispatchedModuleCandidate
    if(dispatched&&sameModuleCandidate(dispatched,candidate)&&!this.host.hasPendingBlueprintCommand()){
      this.assertCandidateReadback(dispatched)
      this.#dispatchedModuleCandidate=undefined
      return candidate.candidateId
    }
    if(dispatched&&!sameModuleCandidate(dispatched,candidate))throw new Error('蓝图 AI 候选 DataView 行与原提交身份或字段不一致')
    if(!dispatched&&this.host.hasPendingBlueprintCommand())throw new Error('蓝图 DataView 仍有其他待核验操作，不能暂存 AI 候选')
    if(verifying&&(!dispatched||!this.host.hasPendingBlueprintCommand()
      ||(candidate.parentNodeId===null&&!this.hasPendingRoot))){
      throw new Error('原候选已无可核验的提交，不能重新新增')
    }
    this.#dispatchedModuleCandidate??=candidate
    try{
      const id=candidate.parentNodeId===null
        ?await this.host.addRootModule(candidate.fields,candidate.candidateId)
        :await this.host.addModuleNode(candidate.parentNodeId,candidate.fields,candidate.candidateId)
      if(String(id)!==candidate.candidateId)throw new Error('蓝图 AI 候选回执身份与稳定候选不一致')
      this.#confirmedModuleCandidates.delete(candidate.candidateId)
      this.#dispatchedModuleCandidate=undefined
      return String(id)
    }catch(error){
      if(!this.host.hasPendingBlueprintCommand())this.#dispatchedModuleCandidate=undefined
      throw error
    }
  }

  /** 原候选的子节点新增已确认：登记为已确认，下次同一候选提交可直接返回。 */
  settleDispatchedModuleCandidate(id:string|number):void{
    const candidate=this.#dispatchedModuleCandidate
    if(candidate?.candidateId!==String(id))return
    this.#confirmedModuleCandidates.set(candidate.candidateId,candidate)
    this.#dispatchedModuleCandidate=undefined
  }

  /** 独立保存已核验的候选须与本次正式查询逐字段相符，失败保留原确认记录。 */
  private assertCandidateReadback(candidate:BlueprintModuleCreateCandidate):void{
    const parentId=candidate.parentNodeId??'000000'
    const matches=this.view.rows.filter(row=>this.view.getPkKey(row)===candidate.candidateId)
    const row=matches[0]
    if(matches.length!==1||!row)throw new Error('蓝图原候选缺少唯一回读记录')
    this.view.captureReadRow(row,['rowid','SysId','prowid',...Object.keys(candidate.fields)])()
    if(row['rowid']!==candidate.candidateId||row['SysId']!==this.projectId||row['prowid']!==parentId
      ||Object.entries(candidate.fields).some(([field,value])=>!sameWireValue(row[field],value))){
      throw new Error('蓝图原候选父级或字段与当前回读不一致')
    }
  }

  private async commitRootModule(id:string|number,expected:Record<string,unknown>):Promise<void>{
    this.ledger.stage([id],new Map([[id,{...expected}]]))
    this.#unconfirmedRootId = id
    try {
      const saved = await this.dataSet.saveChanges({views: [{tableName: this.view.tableName, viewId: this.view.viewId, ids: [id]}]})
      if (!saved.success) throw saved.error ?? new Error(saved.message ?? '蓝图根模块保存失败')
      this.host.acceptRootReceipt(saved)
    } catch (error) {
      if (!this.host.hasUnconfirmedSave() && discardRejectedBlueprintSave({dataSet:this.dataSet,view:this.view,ids:[id]})) {
        this.ledger.clear()
        this.clearPendingRoot()
      }
      throw error
    }
    await this.host.saveIds([id])
  }

  private nextModuleCandidateId():string{
    let candidateId=''
    do{candidateId=crypto.randomUUID().replaceAll('-','').toUpperCase()}
    while(this.view.rows.some(row=>String(row['rowid']??'')===candidateId)
      ||candidateId===this.#dispatchedModuleCandidate?.candidateId)
    return candidateId
  }
}
