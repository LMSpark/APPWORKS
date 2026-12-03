/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-module-creation
 * 职责：未挂载根模块的新增与未知回执恢复，以及 AI 候选行的稳定身份分配、提交与已确认候选登记；独占根模块待核验身份与候选登记。
 * 边界：只经同一蓝图 DataView 新增并保存；共享状态经 BlueprintModuleCreationHost 与未确认账本读写；未知回执只核验原提交，不重复新增。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {
  assertExplicitCandidateId, captureModuleCandidate as freezeModuleCandidate, rootModuleFields, sameModuleCandidate, unsupportedModuleOverride,
  type BlueprintModuleCreateCandidate,
} from '@/platform-adapters/project/blueprint-module-candidate'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-ledger'
import {isBlueprintRootParent, sameWireValue} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-shared'

/** 模块新增协作者的宿主：保存、刷新与公开命令仍经主类调用，保证覆盖与间谍有效。 */
export type BlueprintModuleCreationHost = BlueprintWorkspaceHost & Readonly<{
  lazyIdle: () => Promise<void>
  refreshView: () => Promise<void>
  saveIds: (targetIds?:Array<string|number>) => Promise<void>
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
    if (this.host.hasUnconfirmedSave()) {
      if (this.#unconfirmedRootId === undefined) throw new Error('蓝图 DataView 存在其他未确认保存')
      const id=this.#unconfirmedRootId
      if(explicitNodeId!==undefined&&String(id)!==explicitNodeId)throw new Error('蓝图根模块原始候选身份与本次请求不一致')
      await this.host.saveIds([id])
      await this.host.refreshView()
      this.host.synchronizeCurrentRow()
      this.host.treeProjection()
      return id
    }
    if (this.#unconfirmedRootId !== undefined) {
      const id=this.#unconfirmedRootId
      if(explicitNodeId!==undefined&&String(id)!==explicitNodeId)throw new Error('蓝图根模块原始候选身份与本次请求不一致')
      const row=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===id)
      if (!row || !this.view.dirtyTracking.hasPendingChanges(id)) throw new Error('蓝图根模块已核验但当前没有可安全重试的原新增草稿')
      for (const field of Object.keys(this.ledger.patches.get(id)??{})) if (this.view.fieldAccess(row,field).write !== 'allowed') {
        throw new Error(`蓝图 DataView 当前查询不允许重试新增字段 ${field}`)
      }
      await this.commitRootModule(id,this.ledger.patches.get(id)??{})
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
    const created = explicitNodeId===undefined
      ? await this.view.addRow(input)
      : await this.view.addRowWithIdentity({field:'rowid',value:explicitNodeId},input)
    if ('success' in created) throw new Error('蓝图 DataView 未准备出正式新增行')
    const row = created
    const id = this.view.getPkKey(row)
    if ((typeof id !== 'string' && typeof id !== 'number') || !String(id).trim() || row['rowid'] !== id
      || row['SysId'] !== this.projectId || row['prowid'] !== '000000') throw new Error('蓝图 DataView owner 未准备有效根模块身份')
    if (this.view.rows.some(candidate => candidate !== row && this.view.getPkKey(candidate) === id)) throw new Error('蓝图 DataView owner 准备的根模块身份已存在')
    for (const field of Object.keys(input)) {
      const access = this.view.fieldAccess(row, field)
      if (access.read !== 'visible' || access.write !== 'allowed') throw new Error(`蓝图 DataView 新增行字段权限拒绝 ${field}`)
    }
    const validation = this.view.validator?.validateColumns(row, new Set(Object.keys(input)))
    if (validation && !validation.valid) throw new Error(validation.errors[0]?.message ?? '蓝图根模块字段校验失败')

    await this.commitRootModule(id,input)
    return id
  }

  /** Allocate a stable formal node identity before rendering one page candidate DataView row. */
  createModuleCandidateId():string{
    this.host.assertWritable()
    return this.nextModuleCandidateId()
  }

  /** Submit the exact candidate row proof, retaining only its dispatched identity and wire payload for unknown recovery. */
  async saveModuleCandidate(proof:BlueprintModuleCreateCandidate):Promise<string>{
    const candidate=freezeModuleCandidate(proof,isBlueprintRootParent)
    const confirmed=this.#confirmedModuleCandidates.get(candidate.candidateId)
    if(confirmed&&sameModuleCandidate(confirmed,candidate)
      &&this.view.rows.some(row=>String(row['rowid']??'')===candidate.candidateId&&row['SysId']===this.projectId)){
      this.#confirmedModuleCandidates.delete(candidate.candidateId)
      return candidate.candidateId
    }
    const dispatched=this.#dispatchedModuleCandidate
    if(dispatched&&sameModuleCandidate(dispatched,candidate)
      &&!this.host.hasPendingBlueprintCommand()
      &&this.view.rows.some(row=>String(row['rowid']??'')===candidate.candidateId&&row['SysId']===this.projectId)){
      this.#dispatchedModuleCandidate=undefined
      return candidate.candidateId
    }
    if(dispatched&&!sameModuleCandidate(dispatched,candidate))throw new Error('蓝图 AI 候选 DataView 行与原提交身份或字段不一致')
    if(!dispatched&&this.host.hasPendingBlueprintCommand())throw new Error('蓝图 DataView 仍有其他待核验操作，不能暂存 AI 候选')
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

  private async commitRootModule(id:string|number,expected:Record<string,unknown>):Promise<void>{
    this.ledger.stage([id],new Map([[id,{...expected}]]))
    this.#unconfirmedRootId = id
    const saved = await this.dataSet.saveChanges({views: [{tableName: this.view.tableName, viewId: this.view.viewId, ids: [id]}]})
    if (!saved.success) throw saved.error ?? new Error(saved.message ?? '蓝图根模块保存失败')
    await this.host.refreshView()
    const confirmed = this.view.rows.find(candidate => this.view.getPkKey(candidate) === id && candidate['SysId'] === this.projectId)
    if (!confirmed || Object.entries(expected).some(([field, value]) => !sameWireValue(confirmed[field], value))) {
      throw new Error('蓝图根模块保存后未通过 DataView 正式回读')
    }
    this.host.synchronizeCurrentRow()
    this.ledger.clear()
    this.#unconfirmedRootId = undefined
  }

  private nextModuleCandidateId():string{
    let candidateId=''
    do{candidateId=crypto.randomUUID().replaceAll('-','').toUpperCase()}
    while(this.view.rows.some(row=>String(row['rowid']??'')===candidateId)
      ||candidateId===this.#dispatchedModuleCandidate?.candidateId)
    return candidateId
  }
}
