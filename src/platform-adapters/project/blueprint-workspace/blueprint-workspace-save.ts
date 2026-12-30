/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-save
 * 职责：已选节点与多节点编辑的 DataSet 保存、未确认提交的原请求核验与逐字段正式回读，以及已保存节点的只读读取与当前节点重读；
 * 独占“已收到回执但回读未完成”与“发布指针等待权威回执”两个标记。
 * 边界：只经同一蓝图 DataView 与 DataSet 保存；共享状态经 BlueprintSaveHost 与未确认账本读写；unknown 只核验原提交，不自动重发。
 * AI用途：保存节点后按原键逐字段核对正式值，结果未知时先追查原请求。
 */
import {DictionaryChoiceDraft, type DictionaryChoiceCheck, type DictionaryChoiceField} from '@spark-appworks/spark-reference-data'
import * as SparkData from '@spark-appworks/spark-data'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {captureBlueprintUpdates,readBlueprintBatch,type BlueprintBatchTarget,type BlueprintBatchReadback,type BlueprintUpdateBatch,type BlueprintReceiptCheck,type BlueprintCandidateCommand} from '@spark-appworks/spark-project-model'
import {describeBlueprintBatch} from './blueprint-workspace-child-batch'
import {LowcodeApiError} from '@/platform-adapters/api'
import type {BlueprintWorkspaceHost} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-host'
import type {BlueprintUnconfirmedLedger} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-ledger'
import {assertBlueprintBatchSaveCounts,type BlueprintSaveResult} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt'
import {assertBlueprintBindingChanges, captureBlueprintBindingChanges, readOriginalBlueprintBindings} from './blueprint-binding-preflight'
import {verifyBlueprintBindingCandidates} from './blueprint-binding-catalog'

/** 单节点交付进度。accepted 只在一条更新的回执已核对后通知，随后仍需正式回读。 */
export type SelectedNodeSaveProgress = Readonly<{
  /** 提交前核对目标及实际变更。 */
  beforeSubmit(): void;
  /** 记录本次已被接受的变更。 */
  accepted(): void;
  /** 登记本次被明确拒绝的修改。 */
  rejected(): void
}>

/** 保存协作者的宿主：刷新、懒加载等待与根模块待核验标记仍由主类及其他协作者提供。 */
export type BlueprintSaveHost = BlueprintWorkspaceHost & Readonly<{
  /** 确认延迟装载过程所处的空闲状态。 */
  lazyIdle: () => Promise<void>
  /** 按当前项目刷新原蓝图视图。 */
  refreshView: () => Promise<void>
  /** 取得蓝图视图当前行。 */
  currentRow: () => DataRow
  /** 按原查询取得正式行键，缺失则中止。 */
  requireRowKey: (row:DataRow) => string|number
  /** 编辑工作区提供其已装配的正式场景目录。 */
  dataSpaceCatalog: () => DataView | undefined
  /** 恢复路径确认原根模块已读回后撤销其待核验标记。 */
  hasPendingRoot: () => boolean
  /** 清除已经处理的根节点创建记录。 */
  clearPendingRoot: () => void
}>

/** 一次人工采纳的完整修改范围。只核本次原回执，逐节点与整树另读。 */
export type BlueprintUpdateApproval=Readonly<{
  /** 原批准的命令，不能从暂存值重新生成。 */
  commands:readonly BlueprintCandidateCommand[]
  /** 仅执行中的策划请求接收，不能跨刷新保存为结论。 */
  receipt:BlueprintReceiptCheck|undefined
}>

/** 更新捕获或移动行数均与原次接收方绑定。 */
type BlueprintWriteScope=Readonly<{
  /** 纯修改逐字段核对，移动核实际行数。 */
  expected:number|BlueprintUpdateBatch
  /** 手工编辑没有策划接收方。 */
  receipt:BlueprintReceiptCheck|undefined
}>

/** 蓝图节点保存与回读协作者。 */
export class BlueprintWorkspaceSave {
  /** 通用字段回读不能为待核发布指针确认原请求。 */
  #publicationAwaitingReceipt = false
  #acceptedReceiptPending = false

  readonly #reviewedRows=new WeakSet<DataRow>()
  #navigation: DictionaryChoiceDraft | undefined
  #choiceFields: readonly DictionaryChoiceField[] = []
  #choiceState: Awaited<ReturnType<DictionaryChoiceCheck['readback']>> | undefined

  /** 只有编辑工作区装配正式字典。 */
  trackNavigation(fields: readonly DictionaryChoiceField[]): void {
    if (this.#navigation) throw Error('导航字典重复装配')
    this.#navigation = new DictionaryChoiceDraft(this.view,fields)
    this.#choiceFields = fields
  }

  /** 页面工作区退役时解除编辑监听。 */
  releaseNavigation(): void {this.#navigation?.dispose()}

  /** 由本次保存实际读到的结果，未核实不作当前有效提示。 */
  get navigationChoiceState() {return this.#choiceState}

  private async readNavigationChoices(revision:number, nodeId:string):Promise<void> {
    const read = this.ledger.readChoices
    if (!read) return
    const stillRead = this.view.captureReadResult()
    const check = () => {
      this.host.assertTarget(revision,nodeId)
      if (this.ledger.readChoices!==read) throw Error('原字典回读已失效')
      stillRead()
    }
    try {
      const result = await read(check)
      check()
      this.#choiceState = result
      if (!result.complete) throw Error('原字典选项尚未全部核实')
    } catch (cause) {
      throw Error('蓝图保存已确认，字典回读未完成，请重试回读，勿重新提交',{cause})
    }
  }

  /** 从保存宿主读取原视图，按共享账本中的提交范围核验回执。 */
  constructor(private readonly host: BlueprintSaveHost, private readonly ledger: BlueprintUnconfirmedLedger) {}

  private get view(): DataView {return this.host.view}

  private get dataSet() {return this.host.dataSet}

  private get projectId(): string {return this.host.projectId}

  /** 发布指针原提交尚无权威保存回执。 */
  get publicationAwaitingReceipt(): boolean {return this.#publicationAwaitingReceipt}

  /** 已收到保存回执但正式回读尚未完成。 */
  get acceptedReceiptPending(): boolean {return this.#acceptedReceiptPending}

  /** 已确认的发布在新实例只刷新原视图并重新定位节点，保留已有工作区的懒加载范围。 */
  async rereadSelectedNode():Promise<void>{
    this.host.assertUsable()
    if (this.host.isDirty() || this.host.isBusy()) throw new Error('蓝图 DataView 存在未完成操作，不能刷新当前节点')
    const revision=this.host.currentRevision(), nodeId=this.host.currentNodeId()
    await this.host.refreshView()
    this.host.assertTarget(revision,nodeId)
    this.host.synchronizeCurrentRow()
    this.host.currentRow()
  }

  /** Save exactly the requested preflighted rows through this DataSet and verify every changed field. */
  async saveNodes(nodeIds:readonly string[],approval?:BlueprintUpdateApproval):Promise<void>{
    this.host.assertWritable()
    if(this.ledger.updates){
      if(approval)throw Error('原蓝图批次尚未确认，不能接收新的采纳命令')
      const original=this.ledger.updates
      if(original.nodeIds.length!==nodeIds.length||original.nodeIds.some(id=>!nodeIds.includes(id)))throw Error('核验须包含原提交全部节点')
      if(this.host.isBusy())throw Error('蓝图 DataView 正在查询或保存')
      return this.confirmUpdates(original)
    }
    if(this.host.hasUnconfirmedSave()||this.ledger.ids.length)throw Error('请先核验原蓝图提交')
    if(approval){
      const ids=new Set(nodeIds)
      for(const row of this.view.rows)if(typeof row['rowid']==='string'&&ids.has(row['rowid']))this.#reviewedRows.add(row)
    }
    const updates=captureBlueprintUpdates({projectId:this.projectId,view:this.view,nodeIds,...(approval?{approved:approval.commands}:{})})
    await this.saveIds([...updates.nodeIds],{expected:updates,receipt:approval?.receipt})
  }

  /** 只核原批，已释放的旧按钮不能接管下一批同键修改。 */
  captureVerification():(()=>Promise<BlueprintBatchReadback>)|undefined {
    const updates=this.ledger.updates
    if(!updates)return undefined
    return async()=>{
      this.host.assertUsable()
      if(this.host.isBusy()||this.ledger.updates!==updates)throw Error('原蓝图批次已变化或正在核验')
      return this.readUpdates(updates)
    }
  }

  /** 新增与修改同批时，子行已准备，修改尚未暂存。按被修改的原行复核父键和原字段。 */
  async assertMixedOriginals(targets: readonly BlueprintBatchTarget[]):Promise<void>{
    const nodeIds=targets.map(item=>item.nodeId)
    const fields=[...new Set(['rowid','SysId','prowid',...targets.flatMap(item=>Object.keys(item.fields))])]
    await this.probeUpdates({nodeIds,fields},view=>{
      const result=readBlueprintBatch({projectId:this.projectId,view,targets,receipt:'unconfirmed'})
      const changed=result.items.filter(item=>item.state!=='matched')
      if(changed.length)throw Error(`蓝图节点 ${changed.map(item=>item.nodeId).join('、')} 原值已变化或身份不可核验，请重新读取后办理`)
    })
  }

  /** 原值预检与缺回执时的观察均使用原表派生的独立视图，不清空主视图草稿。 */
  private async probeUpdates<T>(updates:Pick<BlueprintUpdateBatch,'nodeIds'|'fields'>,use:(probe:DataView)=>T):Promise<T>{
    return SparkData.withQueryView(this.view,'blueprintUpdateReadback',async probe=>{
      probe.queryContext={...this.view.queryContext,projectId:this.projectId}
      probe.filterExpression={logic:'and',filters:[
        {field:'SysId',operator:'eq',value:this.projectId},
        {field:'rowid',operator:'in',value:[...updates.nodeIds]},
      ]}
      probe.queryConfig={...probe.queryConfig,fields:[...updates.fields],cacheType:'none',allPages:true,
        distinct:false,maxRows:updates.nodeIds.length+1}
      const result=await probe.requestRefresh({defer:false})
      this.host.assertUsable()
      if(!result.success||result.refreshStatus!=='read')throw result.error??Error('蓝图原批节点读取未完成')
      return use(probe)
    })
  }

  /** 采纳未应用后结束原命令。旧指令不得接管新日志或代交后来编辑。 */
  private retireRejectedApproval(receipt:BlueprintReceiptCheck):void{
    if(this.ledger.receipt!==receipt)return
    const outcome=receipt.discardRejectedDraft(this.view)
    if(outcome==='unresolved')return
    this.ledger.clear()
    if(outcome==='retained'){
      this.ledger.blockStage()
      throw Error('原蓝图命令明确未应用，草稿已变化或未能撤销，已保留，请人工核对')
    }
  }

  /** 仅当原日志中的唯一视图和行集均匹配时查询原回执。失败或计数异常只能观察现值。 */
  private async verifyUpdateReceipt(updates:BlueprintUpdateBatch):Promise<void>{
    const receipt=this.ledger.receipt
    if(receipt){
      const state=await receipt.verify(this.view)
      if(this.ledger.updates!==updates)throw Error('原蓝图修改批次已变化')
      if(state==='not-applied'){
        this.retireRejectedApproval(receipt)
        throw Error('蓝图修改明确未应用，请重新核对后办理')
      }
      if(state==='confirmed')this.#acceptedReceiptPending=true
      return
    }
    const {views}=this.dataSet.saveJournal
    const [entry]=views
    if(views.length!==1||entry?.state!=='unknown'||entry.tableName!==this.view.tableName||entry.viewId!==this.view.viewId
      ||entry.ids.length!==updates.nodeIds.length||updates.nodeIds.some(id=>!entry.ids.includes(id))){
      throw Error('原蓝图修改批次与保存日志不符')
    }
    const verified=await this.dataSet.verifyViewSave(this.view,{requireOriginalReceipt:true})
    if(this.ledger.updates!==updates)throw Error('原蓝图修改批次已变化')
    if(verified.settlement==='not-applied'){
      this.ledger.clear()
      throw Error('蓝图修改明确未应用，请重新核对后办理')
    }
    const receipts=verified.confirmedViewResults,item=receipts?.[0]
    if(verified.settlement==='confirmed'&&verified.journal.currentRecoverableAction==='none'&&receipts?.length===1
      &&item?.tableName===this.view.tableName&&item.viewId===this.view.viewId&&item.savedCount===updates.nodeIds.length
      &&item.appliedEditingRows===0&&item.createdCount===0&&item.deletedCount===0&&item.failedCount===0
      &&item.failedEditingRows===0&&item.failedIds.length===0&&Object.keys(item.failedErrors).length===0){
      this.#acceptedReceiptPending=true
    }
  }

  private async readUpdates(updates:BlueprintUpdateBatch):Promise<BlueprintBatchReadback>{
    const revision=this.host.currentRevision(),node=this.host.currentNodeId()
    const check=()=>{
      this.host.assertTarget(revision,node)
      if(this.ledger.updates!==updates)throw Error('原蓝图修改批次已变化')
    }
    if(this.host.hasUnconfirmedSave())await this.verifyUpdateReceipt(updates)
    check()
    if(!this.#acceptedReceiptPending){
      const observed=await this.probeUpdates(updates,probe=>updates.read(probe,'unconfirmed'))
      check()
      return observed
    }
    await this.host.refreshView()
    check()
    this.host.synchronizeCurrentRow()
    const result=updates.read(this.view,'accepted')
    if(result.complete){
      if(this.ledger.readChoices)await this.readNavigationChoices(revision,node)
      check()
      this.ledger.clear()
      this.#acceptedReceiptPending=false
    }
    return result
  }

  private async confirmUpdates(updates:BlueprintUpdateBatch):Promise<void>{
    const result=await this.readUpdates(updates)
    if(!result.complete)throw Error(describeBlueprintBatch(result))
  }

  /** Save only the selected node; any staged changes on other rows remain untouched. */
  async saveSelectedNode(progress?:SelectedNodeSaveProgress):Promise<void>{
    this.host.assertWritable()
    if(this.host.hasUnconfirmedSave()||this.ledger.ids.length>0){
      if(this.ledger.ids.length!==1||this.ledger.ids[0]!==this.host.currentNodeId())throw new Error('蓝图 DataView 核验须包含原提交全部节点')
      await this.saveIds([this.host.currentNodeId()],progress ? 1 : undefined,progress)
      return
    }
    const id=this.host.requireRowKey(this.host.currentRow())
    const dirtyIds=this.view.rows.map(row=>this.view.getPkKey(row)).filter((key):key is string|number=>key!==undefined)
      .filter(key=>this.view.hasEditingChanges(key)||this.view.dirtyTracking.hasPendingChanges(key))
    if(dirtyIds.some(key=>key!==id))throw new Error('蓝图 DataView 存在其他节点的待保存修改，请先单独保存或取消')
    await this.saveIds([id],progress ? 1 : undefined,progress)
  }

  /** 首次发布只允许原查询的单项版本覆盖。等待期间的其他编辑留在原编辑层。 */
  private capturePublicationEdit() {
    const row = this.host.currentRow()
    const id = this.host.requireRowKey(row)
    const revision = this.host.currentRevision()
    const nodeId = this.host.currentNodeId()
    const verifyRead = this.view.captureReadResult()
    const submitted = this.view.getEditingPatch(id)?.['VersionId']
    const original = row['VersionId']
    return () => {
      verifyRead()
      if (this.host.hasUnconfirmedSave() || this.ledger.ids.length) throw new Error('发布期间出现待核验的蓝图提交')
      const patch = this.view.getEditingPatch(id)
      const same = typeof submitted === 'string' && patch?.['VersionId'] === submitted
      // 拒绝切换也会推进选择代次。仅当原查询与原行仍在时，释放本次未发出的覆盖。
      if (this.host.currentRevision() !== revision && same && this.host.currentNodeId() === nodeId
        && this.host.currentRow() === row && row['VersionId'] === original) {
        this.view.updateEditingValue(id, 'VersionId', original)
      }
      this.host.assertTarget(revision, nodeId)
      const other = this.view.rows.some(candidate => {
        const key = this.view.getPkKey(candidate)
        return key !== undefined && (this.view.dirtyTracking.hasPendingChanges(key) || (key !== id && this.view.hasEditingChanges(key)))
      })
      if (same && Object.keys(patch).length === 1 && !other && this.view.editActionState(row) === 'enabled'
        && this.view.fieldAccess(row,'VersionId').write === 'allowed') return
      if (same && row['VersionId'] === original) this.view.updateEditingValue(id, 'VersionId', original)
      throw new Error('发布指针编辑已变化或当前查询不再允许写入，请重新核对')
    }
  }

  /** 仅提交本次明确指定的行键。 */
  async saveIds(targetIds?:Array<string|number>,scope?:number|BlueprintWriteScope,progress?:SelectedNodeSaveProgress): Promise<void> {
    this.host.assertWritable()
    const expected=typeof scope==='object'?scope.expected:scope
    const receipt=typeof scope==='object'?scope.receipt:undefined
    const updates=typeof expected==='object'?expected:undefined
    const expectedSavedCount=typeof expected==='number'?expected:undefined
    this.#choiceState = undefined
    const verifyEdit = progress && !this.host.hasUnconfirmedSave() && !this.ledger.ids.length
      ? this.capturePublicationEdit() : undefined
    await this.host.lazyIdle()
    verifyEdit?.()
    if(this.ledger.stageBlocked)throw new Error('蓝图 DataView 批量暂存回滚未确认，保存已阻断')
    if (this.host.isBusy()) throw new Error('蓝图 DataView 正在查询或保存')
    const targetNodeId=this.host.currentNodeId(), revision=this.host.currentRevision()
    if (this.host.hasUnconfirmedSave() || this.ledger.ids.length>0) {
      if(targetIds&&this.ledger.ids.some(id=>!targetIds.includes(id)))throw new Error('蓝图 DataView 核验须包含原提交全部节点')
      if(this.ledger.updates)return this.confirmUpdates(this.ledger.updates)
      if(updates)throw Error('请先核验原蓝图提交')
      if (this.#publicationAwaitingReceipt) throw new Error('发布指针原提交缺少权威保存回执，请按原请求核验')
      if(this.host.hasUnconfirmedSave()&&this.ledger.receipt){
        const original=this.ledger.receipt
        const state=await original.verify(this.view)
        if(original!==this.ledger.receipt)throw Error('原移动批次已变化')
        if(state==='not-applied'){
          this.retireRejectedApproval(original)
          throw Error('原移动明确未应用，请重新核对')
        }
        if(state!=='confirmed')throw Error('原移动回执仍待核验')
        this.#acceptedReceiptPending=true
        this.host.assertTarget(revision,targetNodeId)
      } else if (this.host.hasUnconfirmedSave()) {
        const recovered = await this.dataSet.saveChanges({
          ...(this.ledger.applyEditingRows === false ? {applyEditingRows: false} : {}),
          views: [{tableName: this.view.tableName, viewId: this.view.viewId, ids: this.ledger.ids}],
        })
        // 普通节点的核验结果属于原提交。租约空档只保留回执，不触发旧界面的查询。
        if(recovered.success && !progress && !this.host.hasPendingRoot())this.#acceptedReceiptPending=true
        this.host.assertTarget(revision, targetNodeId)
        if (!recovered.success) throw recovered.error ?? new Error(recovered.message ?? '蓝图 DataView 未确认保存仍无法核验')
        if (this.host.hasPendingRoot()) this.acceptRootReceipt(recovered)
        else if (progress) assertBlueprintBatchSaveCounts({result:recovered,view:this.view,expectedCreated:0,expectedSaved:1})
        this.#acceptedReceiptPending=true
      }
      if (!this.#acceptedReceiptPending) throw new Error('蓝图原提交缺少权威保存回执，不能用当前查询代替核验')
      progress?.accepted()
      await this.host.refreshView()
      this.host.assertTarget(revision, targetNodeId)
      this.host.synchronizeCurrentRow()
      const recoveryTargetId=targetNodeId||String(this.ledger.ids[0]??'')
      const recoveredRow = this.view.rows.find(candidate => candidate['rowid'] === recoveryTargetId && candidate['SysId'] === this.projectId)
      if (!recoveredRow) throw new Error('蓝图 DataView 核验后未读回目标行')
      this.verifyReadBack('核验')
      if (this.ledger.readChoices) await this.readNavigationChoices(revision,targetNodeId)
      this.ledger.clear()
      this.#acceptedReceiptPending=false
      this.host.clearPendingRoot()
      return
    }
    if(this.host.currentNodeId())this.host.currentRow()
    const ids=targetIds??this.view.rows.map(candidate=>this.view.getPkKey(candidate)).filter((key):key is string|number=>key!==undefined)
    // 采纳前置查询失败后，原行草稿从选中行或普通保存进入也要重核原值。
    if(!updates&&!progress&&this.view.rows.some(row=>this.#reviewedRows.has(row)&&typeof row['rowid']==='string'
      &&ids.includes(row['rowid'])&&(this.view.hasEditingChanges(row['rowid'])||this.view.dirtyTracking.hasPendingChanges(row['rowid'])))){
      const pending=ids.filter(id=>this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id))
      if(!pending.every((id):id is string=>typeof id==='string'))throw Error('采纳修改存在无效行键')
      return this.saveNodes(pending)
    }
    // 派发前发现旧值冲突会保留原草稿。普通保存也不能绕过同一批的原值复核。
    if(!targetIds){
      const dirty=ids.filter(id=>this.view.hasEditingChanges(id)||this.view.dirtyTracking.hasPendingChanges(id))
      if(dirty.length>1&&dirty.every((id):id is string=>typeof id==='string'
        &&!this.view.dirtyTracking.isPendingCreate(id)&&!this.view.dirtyTracking.isPendingDelete(id))){
        // 拖动树节点只改父键和同级顺序，沿移动命令核验，不能要求仍在原父节点下。
        const positionsOnly=dirty.every(id=>{
          const staged=this.view.dirtyTracking.isDirty(id)?this.view.getDirtyChanges(id):{}
          const fields=[...Object.keys(staged),...Object.keys(this.view.getEditingPatch(id)??{})]
          return fields.length>0&&fields.every(field=>field==='prowid'||field==='FunOrderValue')
        })
        if(!positionsOnly)return this.saveNodes(dirty)
      }
    }
    // 普通保存不得代交发布指针。检查编辑覆盖与已暂存差异，原请求核验已在上方独立处理。
    const assertOrdinaryChanges = () => {
      if (progress) return
      for (const id of ids) {
        const patch = this.view.getEditingPatch(id)
        const staged = this.view.dirtyTracking.hasPendingChanges(id)
        if ((patch && Object.hasOwn(patch, 'VersionId')) || (staged && this.view.getDirtyChanges(id)['VersionId'])) {
          throw new Error('发布指针只能通过正式发布提交')
        }
      }
    }
    assertOrdinaryChanges()
    const bindings = captureBlueprintBindingChanges(this.view, ids)
    if (bindings.size > 0) {
      const verifyOriginalRead = this.view.captureReadResult()
      const assertCurrent = () => {
        this.host.assertTarget(revision, targetNodeId)
        verifyOriginalRead()
      }
      await readOriginalBlueprintBindings(this.view, {projectId: this.projectId, changes: bindings, assertCurrent})
      assertCurrent()
      assertBlueprintBindingChanges(this.view, ids, bindings)
      const candidates = new Set([...bindings.values()].flatMap(({desired}) => desired ? [desired] : []))
      if (candidates.size > 0) {
        const catalog = this.host.dataSpaceCatalog()
        await verifyBlueprintBindingCandidates(catalog, candidates)
        assertCurrent()
        if (!catalog || catalog.destroyed || this.host.dataSpaceCatalog() !== catalog) throw Error('原数据空间目录实例已变化')
        assertBlueprintBindingChanges(this.view, ids, bindings)
      }
    }
    if (bindings.size > 0) assertOrdinaryChanges()
    const checkNavigation = this.#navigation?.verify(ids,()=>this.host.assertTarget(revision,targetNodeId))
    const choices = checkNavigation ? await checkNavigation : undefined
    choices?.assertCurrent()
    if(updates){
      updates.assertCurrent()
      await this.probeUpdates(updates,updates.assertOriginal)
      this.host.assertTarget(revision,targetNodeId)
      if(this.ledger.ids.length||this.host.hasUnconfirmedSave()||this.host.isBusy())throw Error('蓝图工作区出现其他提交')
      updates.assertCurrent()
      choices?.assertCurrent()
    }
    const patches=new Map(ids.map(key=>[key,this.view.getEditingPatch(key)]).filter((entry):entry is [string|number,Record<string,unknown>]=>entry[1]!==undefined))
    if ([...patches].some(([key,patch])=>{const target=this.view.rows.find(candidate=>this.view.getPkKey(candidate)===key);return !target||this.view.editActionState(target)!=='enabled'||Object.keys(patch).some(field=>this.view.fieldAccess(target,field).write!=='allowed')})) throw new Error('蓝图编辑包含当前查询不允许写入的字段')
    if (patches.size > 0) {
      const applied = await this.view.applyEditingRows([...patches.keys()])
      this.host.assertTarget(revision, targetNodeId)
      if (!applied.success || !applied.data || applied.data.failedCount > 0) throw new Error(Object.values(applied.data?.failedErrors ?? {})[0] ?? '蓝图 DataView 编辑应用失败')
    }
    assertBlueprintBindingChanges(this.view, ids, bindings)
    assertOrdinaryChanges()
    const changedIds=ids.filter(key=>this.view.dirtyTracking.hasPendingChanges(key))
    if(updates){
      if(changedIds.length!==updates.nodeIds.length||changedIds.some(id=>this.view.hasEditingChanges(id))
        ||this.ledger.ids.length||this.host.hasUnconfirmedSave())throw Error('蓝图待提交节点与原批不符')
      updates.assertCurrent()
    }
    if (changedIds.length===0) {
      if (progress) throw new Error('发布指针缺少本次节点更新')
      return
    }
    if (progress) {
      const id = changedIds[0]
      const pointer = id === undefined ? undefined : this.view.getDirtyChanges(id)['VersionId']
      try {
        progress.beforeSubmit()
      } catch (error) {
        // 尚未发出提交。只还原原查询中本次暂存的指针，保留并发编辑覆盖。
        if (id !== undefined && pointer && pointer.to === patches.get(id)?.['VersionId']) {
          this.host.assertTarget(revision, targetNodeId)
          const changes = this.view.getDirtyChanges(id)
          const current = changes['VersionId']
          if (current && current.from === pointer.from && current.to === pointer.to) {
            // 只写回旧值会留下空的待提交记录，阻止下一次发布。
            const tracking = this.view.dirtyTracking
            if (Object.keys(changes).length === 1 && !this.view.hasEditingChanges(id)
              && !tracking.isPendingCreate(id) && !tracking.pendingDeleteIds.has(id)) {
              this.view.discardPendingChanges([id])
            } else this.view.updateRowById(id, {VersionId: pointer.from})
          }
        }
        throw error
      }
    }
    const verification = new Map([...patches].filter(([key])=>changedIds.includes(key)))
    for (const [id, binding] of bindings) verification.set(id, {...verification.get(id), conid: binding.desired})
    choices?.assertCurrent()
    for (const id of changedIds) {
      if (!this.view.dirtyTracking.isDirty(id)) continue
      const diff = this.view.getDirtyChanges(id)
      for (const {field} of this.#choiceFields) {
        const change = diff[field]
        if (change) verification.set(id,{...verification.get(id),[field]:change.to})
      }
    }
    this.ledger.stage([...changedIds], verification, {
      updates,receipt,readChoices: choices?.readback,
      originalDataSpaceBindings: new Map([...bindings].map(([id, binding]) => [id, binding.previous])),
      applyEditingRows: false,
    })
    this.#publicationAwaitingReceipt = progress !== undefined
    const save = () => this.dataSet.saveChanges({applyEditingRows: false,
      views: [{tableName: this.view.tableName, viewId: this.view.viewId, ids: changedIds}]})
    const result = await (receipt?receipt.observe(this.view,changedIds,save)
      .finally(()=>this.retireRejectedApproval(receipt)):save()).catch(error => {
      if (!this.host.hasUnconfirmedSave() && (error instanceof SparkData.DataSetSavePreflightError
        || (progress && (error instanceof SparkData.DataSpaceApiError || (error instanceof LowcodeApiError && error.code !== 0))))) {
        this.#publicationAwaitingReceipt = false
        this.ledger.clear()
        progress?.rejected()
      }
      throw error
    })
    // 已接受的写入不能因工作区释放而转成拒绝。回读与界面更新仍要求当前目标。
    if(updates){
      if(!result.success&&!this.host.hasUnconfirmedSave()&&!(result.data?.createdCount||result.data?.savedCount||result.data?.deletedCount)){
        this.ledger.clear()
        throw result.error??Error(result.message??'蓝图 DataView 保存失败')
      }
      if(this.ledger.updates!==updates)throw Error('原蓝图修改批次已变化')
      assertBlueprintBatchSaveCounts({result,view:this.view,expectedCreated:0,expectedSaved:updates.nodeIds.length})
      this.#acceptedReceiptPending=true
      this.host.assertTarget(revision,targetNodeId)
      return this.confirmUpdates(updates)
    }
    if(!progress && (result.success||!receipt&&((result.data?.createdCount??0)>0||(result.data?.savedCount??0)>0||(result.data?.deletedCount??0)>0)))this.#acceptedReceiptPending=true
    this.host.assertTarget(revision, targetNodeId)
    if (!result.success) {
      if (!this.host.hasUnconfirmedSave() && !this.#acceptedReceiptPending && !this.#publicationAwaitingReceipt) {
        this.ledger.clear()
      }
      throw result.error ?? new Error(result.message ?? '蓝图 DataView 保存失败')
    }
    if(expectedSavedCount!==undefined)assertBlueprintBatchSaveCounts({result,view:this.view,expectedCreated:0,expectedSaved:expectedSavedCount})
    if (progress) {
      this.#publicationAwaitingReceipt = false
      this.#acceptedReceiptPending=true
      progress.accepted()
    }
    await this.host.refreshView()
    this.host.assertTarget(revision, targetNodeId)
    this.host.synchronizeCurrentRow()
    const verificationId=targetNodeId||String(changedIds[0])
    const saved = this.view.rows.find(candidate => candidate['rowid'] === verificationId && candidate['SysId'] === this.projectId)
    if (!saved) throw new Error('蓝图 DataView 保存后未读回目标行')
    this.verifyReadBack('保存后')
    if (this.ledger.readChoices) await this.readNavigationChoices(revision,targetNodeId)
    this.ledger.clear()
    this.#acceptedReceiptPending=false
  }

  private verifyReadBack(operation: '保存后' | '核验'): void {
    for (const [key, patch] of this.ledger.patches) {
      const row = this.view.rows.find(candidate => this.view.getPkKey(candidate) === key
        && candidate['rowid'] === String(key) && candidate['SysId'] === this.projectId)
      if (!row) throw new Error(`蓝图行 ${String(key)} ${operation}未读回`)
      if (Object.hasOwn(patch, 'conid')) this.view.captureReadRow(row, ['rowid', 'SysId', 'conid'])()
      for (const [field, value] of Object.entries(patch)) {
        if (this.#choiceFields.some(binding=>binding.field===field)) this.view.captureReadRow(row,['rowid','SysId',field])()
        if (!Object.is(row[field], value)) {
          const detail = operation === '保存后' ? '保存后读回不一致' : '核验回读不一致'
          throw new Error(`蓝图字段 ${field} ${detail}`)
        }
      }
    }
  }

  /**
   * 经场景声明的 savedProjectNodes 视图完整读取本项目已保存的全部蓝图节点，只读，不改变当前树、草稿与当前行。
   * 行数与总数不一致或返回跨项目行即拒绝，不以部分结果核验；hidden 为该行不可读的请求字段。
   */
  async readSavedProjectNodes(fields:readonly string[],assertCurrent:()=>void):Promise<ReadonlyArray<Readonly<{row:Readonly<DataRow>;hidden:readonly string[]}>>>{
    this.host.assertUsable()
    const identity=['rowid','SysId','prowid']
    for(const field of identity)if(!this.host.hasOutput(field))throw new Error(`蓝图 DataView 未正式输出树字段 ${field}`)
    const nodes=this.dataSet.getView(this.view.tableName,'savedProjectNodes')
    if(!nodes)throw new Error('蓝图运行时缺少 savedProjectNodes 视图')
    nodes.queryContext={projectId:this.projectId}
    await nodes.refresh()
    assertCurrent()
    if(nodes.loadingError)throw nodes.loadingError
    nodes.captureReadResult()()
    if(!nodes.isCompleteResult())throw new Error(`蓝图节点读取不完整：total=${nodes.total} rows=${nodes.rows.length}`)
    const projection=[...new Set([...identity,...fields])]
    return nodes.rows.map(row=>{
      const hidden=projection.filter(field=>!this.host.hasOutput(field)||nodes.fieldAccess(row,field).read!=='visible')
      if(identity.some(field=>hidden.includes(field)))throw new Error('蓝图节点的项目、节点或父级身份不可读取')
      if(row['SysId']!==this.projectId||typeof row['rowid']!=='string'||!row['rowid'].trim())throw new Error('蓝图节点读取返回了跨项目或缺少 rowid 的行')
      const visible=Object.fromEntries(projection.filter(field=>!hidden.includes(field)).map(field=>[field,row[field]]))
      return Object.freeze({row:Object.freeze(visible),hidden:Object.freeze(hidden)})
    })
  }

  /** 根模块新增只接受本视图一条新增回执，此后沿原账本回读。 */
  acceptRootReceipt(result:BlueprintSaveResult):void {
    assertBlueprintBatchSaveCounts({result,view:this.view,expectedCreated:1})
    this.#acceptedReceiptPending=true
  }
}
