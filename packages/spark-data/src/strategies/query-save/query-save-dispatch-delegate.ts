/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-dispatch-delegate
 * 职责：同一运行实例内跨视图的查询保存派发——引用预检批、按原 owner 分批、未确认提交的原批核验与回执接纳顺序。
 * 边界：不持有任何视图状态；对每个目标视图只经其 QuerySaveDelegate（状态与宿主）读写，不读取其他 DataView 的 `#private`。
 * AI用途：检查引用预检后视图是否仍属于原执行域，以及多个目标如何按原执行器派发。
 */

import { queryContextIdentity } from '../../data-view/data-view-query-replacement'
import { assertSourceWriteAllowed } from '../../dataset/preview'
import { hasConfirmedFileDeletion } from '../../core/save-recovery-evidence'
import { toError, toErrorMessage } from '@spark-appworks/spark-utils'
import type { DataView } from '../../data-view/data-view'
import type { DataTable, DataTableQuerySaveRuleGroup } from '../../data-table'
import type { DataSetSaveResolution, DataViewSaveResolution } from '../../data-view/data-view-save-resolution'
import type { CrudResult } from '../../types'
import type {
  DataViewDomainDispatchCheck, DataViewDomainPreflight, DataViewDomainPreflightInput, DataViewDomainReferenceGroup,
  DataViewQueryExecutor, DataViewQueryResult, DataViewQuerySaveCapture, DataViewQuerySaveChange,
  DataViewQuerySaveTarget, DataViewSaveDispatchState,
} from '../../data-view/data-view-query-save-types'
import type { SaveChangesData } from '../crud/dirty-tracking-delegate'
import type { QuerySaveDelegate } from './query-save-delegate'

/** 跨视图派发宿主：把 DataView 映射到其委托，并复用 DataViewSaveNotAppliedError 的来源证明。 */
type QuerySaveDispatchHost = Readonly<{
  /** 由 DataView 读取自身私有懒委托；派发代码据此取得目标视图的状态与宿主。 */
  readonly resolve: (view: DataView) => QuerySaveDelegate
  /** 失败对象是 DataViewSaveNotAppliedError 且证明适用于该次派发的 change 时返回它，否则返回 undefined。 */
  readonly notAppliedProof: (failure: Error, change: object) => Error | undefined
}>

/** 核验入口：期望的原捕获，以及逐视图落定回调。 */
type QuerySaveResolutionInput = {
  expected: ReadonlyMap<DataView, DataViewQuerySaveCapture>
  requireOriginalReceipt: boolean
  settle(view: DataView, outcome: DataViewSaveResolution, receipt?: SaveChangesData): void
}

/** 跨视图查询保存派发委托。 */
export class QuerySaveDispatchDelegate {
  /** 接入本次运行的视图解析入口，按目标取得各自的保存委托。 */
  constructor(private readonly host: QuerySaveDispatchHost) {}

  /** 同一运行实例先捕获请求配置并校验全部变更，再按原查询owner串行提交；有未知提交时本轮仅核验原捕获，各来源独立确认。 */
  async saveQueryViews(targets: readonly DataViewQuerySaveTarget[]): Promise<Array<CrudResult<SaveChangesData>>> {
    const captured = targets.map(target => ({ ...target, ...(target.ids === undefined ? {} : { ids: [...target.ids] }) }))
    const checking=this.prepareQuerySaveDomainReferences({targets:captured,includeEditingRows:false})
    if(checking!==undefined)return (await checking).save(captured)
    return this.savePreparedQueryViews(captured)
  }

  /** 按原派发批核验已有捕获；不提交后来编辑，不将来源失去pending当作未生效证明。 */
  async resolveQuerySaves(views: readonly DataView[], receipts?: Map<DataView, SaveChangesData>,
    requireOriginalReceipt = false): Promise<DataSetSaveResolution> {
    const expected = new Map(views.flatMap(view => {
      const delegate = this.host.resolve(view)
      if (!delegate.hasUnconfirmedSave()) return []
      const capture = delegate.state.unconfirmed
      return capture ? [[view, capture] as const] : []
    }))
    const settled = new Map<DataView, DataViewSaveResolution>()
    const previousErrors = new Map([...expected.keys()].map(view => [view, this.host.resolve(view).state.failure?.latest]))
    let failure: Error | undefined
    let verifyingViews: ReadonlySet<DataView> = new Set()
    try {
      const batches=[...new Set([...expected.keys()].map(view=>this.host.resolve(view).state.batch))]
      for(const batch of batches){
        verifyingViews = new Set([...expected.keys()].filter(view => this.host.resolve(view).state.batch === batch))
        if(!batch||batch.some(({view,capture})=>expected.get(view)!==capture))throw new Error('DATA_VIEW_SAVE_RECOVERY: 缺少原批次完整捕获')
        await this.savePreparedQueryViews(batch.map(({view})=>({view})),undefined,
          {expected,requireOriginalReceipt,settle:(view,outcome,receipt)=>{
            settled.set(view,outcome)
            if(receipt)receipts?.set(view,receipt)
          }})
      }
    } catch (error) {failure = toError(error)}
    const outcomes = [...expected.keys()].map(view => {
      const latest = this.host.resolve(view).state.failure?.latest
      const error = verifyingViews.has(view) && latest === previousErrors.get(view) ? failure ?? latest : latest
      return settled.get(view)??{tableName:view.tableName,viewId:view.viewId,state:'unknown' as const,...(error?{error}:{})}
    })
    const states = new Set(outcomes.map(outcome => outcome.state))
    return {state: states.size > 1 ? 'partial' : outcomes[0]?.state ?? 'none', views: outcomes}
  }

  /** 在首次应用编辑之前按DataTable合并只读引用预检；恢复原捕获不重跑。 */
  prepareQuerySaveDomainReferences(input: DataViewDomainPreflightInput): Promise<DataViewDomainPreflight> | undefined {
    if(input.targets.some(target=>this.host.resolve(target.view).hasUnconfirmedSave())||!input.targets.some(target=>this.host.resolve(target.view).host.getDataTable()?.querySaveRule?.groups.some(group=>group.references)))return undefined
    if(input.targets.some(target=>this.host.resolve(target.view).host.getMutating()))throw new Error('DATA_VIEW_SAVE_BUSY: 原视图保存仍在执行')
    return this.prepareDomainReferenceBatch(input)
  }

  /** 预检与实际派发共用的原owner顺序；独立视图不被包装成事务。 */
  private querySaveDispatchBatches<T extends {view:DataView;executor:DataViewQueryExecutor}>(items:readonly T[]):T[][] {
    const groups=new Map<DataViewQueryExecutor,T[]>()
    for(const item of items){const group=groups.get(item.executor)??[];group.push(item);groups.set(item.executor,group)}
    return [...groups.values()].flatMap(group=>group[0]?.executor.saveIndependently?group.map(item=>[item]):[group])
  }

  private async prepareDomainReferenceBatch(input: DataViewDomainPreflightInput): Promise<DataViewDomainPreflight> {
    const snapshots=input.targets.map(target=>{
      const view=target.view,delegate=this.host.resolve(view),viewHost=delegate.host,validation={...(target.ids===undefined?{}:{ids:[...target.ids]}),includeEditingRows:input.includeEditingRows}
      const preview=delegate.getQuerySaveRowKeys(validation).length?delegate.capture.previewQuerySave(validation):undefined
      if(preview)delegate.assertQuerySaveColumns(validation)
      return {target,validation,view,delegate,preview,version:delegate.state.nextDomainSaveRevision(),signature:preview?structuredClone(delegate.capture.domainSaveSignature(preview)):[],context:viewHost.currentQueryResult(),queryContext:queryContextIdentity(viewHost.getQueryContext()),identity:viewHost.getQueryExecutor()?structuredClone(viewHost.queryIdentity()):undefined,table:viewHost.getDataTable(),rule:viewHost.getDataTable()?.querySaveRule,executor:viewHost.getQueryExecutor(),save:viewHost.getQueryExecutor()?.save,independent:Boolean(viewHost.getQueryExecutor()?.saveIndependently)}
    })
    const activeSnapshots=snapshots.flatMap(snapshot=>{
      if(!snapshot.signature.length)return []
      if(!snapshot.executor)throw new Error('DATA_VIEW_SAVE_OWNER: 引用预检缺少原查询owner')
      return [{...snapshot,executor:snapshot.executor}]
    })
    const partitions=this.querySaveDispatchBatches(activeSnapshots).map(batch=>{
      const groups=new Map<DataTableQuerySaveRuleGroup,DataViewDomainReferenceGroup>()
      for(const snapshot of batch){
        if(!snapshot.preview||!snapshot.table)continue
        for(const projected of snapshot.delegate.validation.domainReferenceChanges(snapshot.preview)){
          const group=groups.get(projected.rule)??{rule:projected.rule,changes:[]}
          group.changes.push(...projected.changes);groups.set(projected.rule,group)
        }
      }
      const ordered=new Map<DataTableQuerySaveRuleGroup,DataViewDomainReferenceGroup>()
      for(const snapshot of batch)for(const rule of snapshot.rule?.groups??[]){
        const group=groups.get(rule)
        if(group)ordered.set(rule,group)
      }
      return ordered
    })
    const assertSnapshot=(includeEditingRows:boolean):void=>{
      for(const snapshot of snapshots){
        const {delegate,validation}=snapshot
        const viewHost=delegate.host
        if(delegate.state.domainSaveRevision!==snapshot.version||viewHost.getDataTable()!==snapshot.table||viewHost.getDataTable()?.querySaveRule!==snapshot.rule||viewHost.getQueryExecutor()!==snapshot.executor
          ||viewHost.getQueryExecutor()?.save!==snapshot.save||Boolean(viewHost.getQueryExecutor()?.saveIndependently)!==snapshot.independent
          ||queryContextIdentity(viewHost.getQueryContext())!==snapshot.queryContext||viewHost.getQueryExecutor()&&!delegate.sameQuerySaveValue(viewHost.queryIdentity(),snapshot.identity)
          || !delegate.sameQuerySaveValue(snapshot.target.ids,validation.ids))throw new Error('DATA_VIEW_SAVE_STALE: 引用预检的目标或规则已变化')
        const current=delegate.getQuerySaveRowKeys({...validation,includeEditingRows}).length?delegate.capture.previewQuerySave({...validation,includeEditingRows}):undefined
        if(viewHost.currentQueryResult()!==snapshot.context||!delegate.sameQuerySaveValue(current?delegate.capture.domainSaveSignature(current):[],snapshot.signature))throw new Error('DATA_VIEW_SAVE_STALE: 引用预检期间编辑或查询身份已变化')
        if(current){delegate.assertQuerySaveColumns({...validation,includeEditingRows});delegate.validation.domainReferenceChanges(current)}
      }
    }
    const cumulative=new Map<DataTableQuerySaveRuleGroup,DataViewDomainReferenceGroup>()
    for(const partition of partitions)for(const [rule,group]of partition){
      const changes=[...cumulative.get(rule)?.changes??[],...group.changes]
      cumulative.set(rule,{rule:group.rule,changes})
      const isolated=changes.map(change=>Object.freeze({...change,values:Object.freeze(structuredClone(change.values)),
        ...(change.originalValues===undefined?{}:{originalValues:Object.freeze(structuredClone(change.originalValues))})}))
      await group.rule.references?.validate(Object.freeze({changes:Object.freeze(isolated)}))
      assertSnapshot(input.includeEditingRows)
    }
    assertSnapshot(input.includeEditingRows)
    let consumed=false
    return {
      assertCurrent:()=>assertSnapshot(input.includeEditingRows),
      save:async targets=>{
        if(consumed)throw new Error('DATA_VIEW_SAVE_STALE: 引用预检批次已消费')
        consumed=true;assertSnapshot(false)
        for(const target of targets)if(!snapshots.some(snapshot=>snapshot.view===target.view&&snapshot.delegate.sameQuerySaveValue(snapshot.validation.ids,target.ids)))throw new Error('DATA_VIEW_SAVE_STALE: 实际提交扩大了原引用预检范围')
        for(const snapshot of snapshots)if(snapshot.signature.length&&!targets.some(target=>target.view===snapshot.view))throw new Error('DATA_VIEW_SAVE_STALE: 应用失败改变了原引用预检组合')
        const ordered=targets.flatMap(target=>snapshots.filter(snapshot=>snapshot.view===target.view&&snapshot.signature.length>0))
        if(ordered.length!==activeSnapshots.length||ordered.some((snapshot,index)=>snapshot.view!==activeSnapshots[index]?.view))throw new Error('DATA_VIEW_SAVE_STALE: 实际提交改变了原引用预检顺序')
        return this.savePreparedQueryViews(targets,captures=>{
          for(const {view,capture}of captures){
            const snapshot=snapshots.find(candidate=>candidate.view===view)
            if(snapshot===undefined)throw new Error('DATA_VIEW_SAVE_STALE: 实际捕获扩大了原引用预检范围')
            const delegate=snapshot.delegate,viewHost=delegate.host
            if(delegate.state.domainSaveRevision!==snapshot.version||viewHost.currentQueryResult()!==snapshot.context||capture.context!==snapshot.context||viewHost.getQueryExecutor()!==snapshot.executor||viewHost.getQueryExecutor()?.save!==snapshot.save||Boolean(viewHost.getQueryExecutor()?.saveIndependently)!==snapshot.independent||viewHost.getDataTable()!==snapshot.table||viewHost.getDataTable()?.querySaveRule!==snapshot.rule||queryContextIdentity(viewHost.getQueryContext())!==snapshot.queryContext||!delegate.sameQuerySaveValue(capture.identity,snapshot.identity))throw new Error('DATA_VIEW_SAVE_STALE: 实际捕获身份与已验证引用组合不一致')
            if(!delegate.sameQuerySaveValue(delegate.capture.domainSaveSignature(capture),snapshot.signature))throw new Error('DATA_VIEW_SAVE_STALE: 实际捕获变化与已验证引用组合不一致')
            delegate.validation.validateQuerySaveColumns(capture);delegate.validation.domainReferenceChanges(capture)
          }
        })
      },
    }
  }

  private async savePreparedQueryViews(targets: readonly DataViewQuerySaveTarget[], checkDomain?: DataViewDomainDispatchCheck,
    resolution?: QuerySaveResolutionInput): Promise<Array<CrudResult<SaveChangesData>>> {
    for (const {view} of targets) assertSourceWriteAllowed(view.getDataSet())
    if (resolution && targets.some(({view}) => !this.host.resolve(view).hasUnconfirmedSave() || this.host.resolve(view).state.unconfirmed !== resolution.expected.get(view))) {
      throw new Error('DATA_VIEW_SAVE_RECOVERY: 入口原提交捕获已接纳或替换，不能派发新提交')
    }
    const recovering = resolution !== undefined || targets.some(target => this.host.resolve(target.view).hasUnconfirmedSave())
    const selected = recovering ? targets.filter(target => this.host.resolve(target.view).hasUnconfirmedSave()) : targets
    for (const target of selected) if (!recovering) this.host.resolve(target.view).validation.assertQuerySaveColumns({ ...(target.ids === undefined ? {} : { ids: target.ids }),
      includeEditingRows: false })
    const captures = selected.map(target => {
      const delegate = this.host.resolve(target.view)
      const capture = recovering ? delegate.state.unconfirmed : delegate.capture.captureQuerySave(target.ids)
      if (!capture) throw new Error('DATA_VIEW_SAVE_RECOVERY: 原提交捕获已失效')
      if (recovering && delegate.state.unverifiable && delegate.querySavePendingState(capture) !== true) {
        throw delegate.state.failure?.latest ?? new Error('DATA_VIEW_SAVE_RECOVERY: 原回执未接纳且来源没有核验入口，不能重新派发')
      }
      const ids = target.ids
      if (recovering && ids !== undefined && [...capture.added, ...capture.changed, ...capture.deleted].some(row => !ids.includes(row.id))) {
        throw new Error('DATA_VIEW_SAVE_RECOVERY: 核验须包含原提交的全部记录')
      }
      const {view} = target
      const hasChanges = capture.added.length + capture.changed.length + capture.deleted.length > 0
      // 同一资源可能排队到实例释放之后。只拦截尚未派发的新写入，原次核验由原 owner 继续负责。
      const assertModel = !recovering && hasChanges ? view.dataTable?.formalSaveGuard?.(view) : undefined
      const assertSourceCurrent = !recovering && hasChanges ? () => {
        if (view.destroyed || view.dataSet?.destroyed) throw new Error('DATA_VIEW_SAVE_STALE: 保存派发前原视图已释放')
        assertModel?.()
      } : undefined
      return {view, capture, assertSourceCurrent}
    })
    for (const { view, capture } of captures) this.host.resolve(view).validation.validateQuerySaveColumns(capture)
    if (!recovering) for (const { view, capture } of captures) this.host.resolve(view).validation.validateQuerySaveDomain(capture)
    if (!recovering) for (const { view, capture } of captures) await this.host.resolve(view).validation.validateQuerySaveReferences(capture)
    if(!recovering)checkDomain?.(captures)
    const active = captures.filter(({ capture }) => capture.added.length + capture.changed.length + capture.deleted.length > 0)
    if(active.some(({view})=>this.host.resolve(view).host.getMutating()))throw new Error('DATA_VIEW_SAVE_BUSY: 原视图提交仍在执行')
    const first = active[0]
    if (first === undefined) return captures.map(() => ({ success: true, message: '没有待提交的变更',
      data: { createdCount: 0, savedCount: 0, deletedCount: 0, failedCount: 0, failedIds: [], failedErrors: {} } }))
    const models = new Map<string, {table: DataTable | null; keys: Set<string>}>()
    for (const { view, capture } of active) {
      const delegate = this.host.resolve(view)
      if (delegate.host.getDataSet() !== this.host.resolve(first.view).host.getDataSet() || capture.identity.scenarioId !== first.capture.identity.scenarioId) {
        throw new Error('DATA_VIEW_SAVE_OWNER: 批量保存必须属于同一场景运行实例')
      }
      const previous = models.get(capture.identity.metaName)
      const keys = [...capture.added, ...capture.changed, ...capture.deleted]
        .map(item => delegate.capture.querySaveKey(capture.context, item.row)).filter(key => key !== '')
      if (previous && (previous.table !== delegate.host.getDataTable() || keys.some(key => previous.keys.has(key)))) {
        throw new Error('DATA_VIEW_SAVE_MODEL_CONFLICT: 同批模型身份不一致或记录重复')
      }
      models.set(capture.identity.metaName, {table: delegate.host.getDataTable(), keys: new Set([...previous?.keys ?? [], ...keys])})
    }
    const dispatchItems=active.map(item=>({...item,executor:item.capture.executor}))
    const batches=recovering ? [...new Set(active.map(({view})=>this.host.resolve(view).state.batch))].map(original=>{
      if(!original)throw new Error('DATA_VIEW_SAVE_RECOVERY: 缺少原派发批次')
      return original.map(({view,capture})=>{
        const item=dispatchItems.find(candidate=>candidate.view===view&&candidate.capture===capture)
        if(!item)throw new Error('DATA_VIEW_SAVE_RECOVERY: 核验必须保留原批次全部上下文及顺序')
        return item
      })
    }) : this.querySaveDispatchBatches(dispatchItems)
    const readOnly = new Map<DataView, () => void>()
    if (recovering) {
      for (const batch of batches) {
        const requiresOriginalReceipt = resolution?.requireOriginalReceipt === true
          || batch.some(({capture}) => capture.tableConfig?.crudConfig?.requireOriginalReceipt === true)
        const detached = resolution !== undefined && batch.some(({view}) => this.host.resolve(view).host.isResultStale())
        if (!requiresOriginalReceipt && !detached) continue
        if (!batch[0]?.executor.verifyPendingSave) throw new Error('DATA_VIEW_SAVE_RECOVERY: 原来源缺少只读核验能力')
        for (const {view, capture} of batch) readOnly.set(view, this.host.resolve(view).capturePendingVerification(capture))
      }
    }
    const dispatchObservers = new Map(targets.map(target => [target.view, target.recordDispatch]))
    const previousErrors=new Map(active.map(({view})=>[view,this.host.resolve(view).host.getMutatingError()]))
    const started = new Set<DataView>()
    const results = new Map<DataView, CrudResult<SaveChangesData>>()
    const dispatched = new Set<DataView>()
    const returned = new Set<DataView>()
    const dispatchedChanges = new Map<DataView,DataViewQuerySaveChange>()
    const dispatchOutcomes = new Map<DataView, {state: DataViewSaveDispatchState; receipt?: SaveChangesData}>()
    let failure: Error | null = null
    let detachedReceiptError: Error | undefined
    try {
      for (const {view} of active) {
        const viewHost = this.host.resolve(view).host
        const previousCount = viewHost.getMutatingCount()
        try {
          if (readOnly.has(view)) viewHost.startPendingSaveVerification()
          else viewHost.trackMutating(1)
        }
        finally {if (viewHost.getMutatingCount() > previousCount) started.add(view)}
      }
      for (const [batchIndex, batch] of batches.entries()) {
        const executor=batch[0]?.executor
        if(!executor)throw new Error('DATA_VIEW_SAVE_OWNER: 实际派发批次缺少原owner')
        const readOnlyBatch = batch.some(({view}) => readOnly.has(view))
        const save = readOnlyBatch ? executor.verifyPendingSave : executor.save
        if (save === undefined) throw new Error('DATA_VIEW_SAVE_OWNER: 保存需要原查询 owner')
          if(!recovering)checkDomain?.(batch)
          for (const {view, capture} of batch) {
            const delegate = this.host.resolve(view)
            if(recovering&&(delegate.state.unconfirmed!==capture||delegate.querySavePendingState(capture)!==true))throw new Error('DATA_VIEW_SAVE_RECOVERY: 原未确认提交已结束，停止本次核验')
            const assertPending = readOnly.get(view)
            if (assertPending) assertPending()
            else delegate.host.assertResultWritable()
            if (delegate.host.currentQueryResult() !== capture.context || delegate.host.getQueryExecutor() !== capture.executor) {
              throw new Error('DATA_VIEW_SAVE_OWNER: 保存期间查询身份已变化')
            }
          }
          const changes = batch.map(({ view, capture }) => {
            const recovery = this.host.resolve(view).capture.captureQuerySaveRecovery(capture)
            return { identity: structuredClone(capture.identity),
            ...(capture.tableConfig === undefined ? {} : {tableConfig: {
              ...(capture.tableConfig.api === undefined ? {} : {api: structuredClone(capture.tableConfig.api)}),
              ...(capture.tableConfig.crudConfig === undefined ? {} : {crudConfig: { ...capture.tableConfig.crudConfig }}),
            }}),
            context: capture.context, ...(recovery === undefined ? {} : {recovery: structuredClone(recovery)}),
            changes: { added: capture.added.map(item => structuredClone(item.row)),
              changed: capture.changed.map(item => structuredClone(item.row)), deleted: capture.deleted.map(item => structuredClone(item.row)) } }
          })
          const formalGuard = batch[0]?.view.dataSet?.formalQueryGuard
          const assertDispatchCurrent = readOnlyBatch ? () => {
            formalGuard?.()
            for (const {view} of batch) readOnly.get(view)?.()
          } : formalGuard
          const writeGuards = batch.flatMap(({assertSourceCurrent}) => assertSourceCurrent ? [assertSourceCurrent] : [])
          const assertFirstDispatch = batchIndex === 0 && !recovering ? targets[0]?.assertFirstDispatch : undefined
          const assertNewWriteCurrent = writeGuards.length || assertFirstDispatch ? () => {
            writeGuards.forEach(assertSource => assertSource())
            assertFirstDispatch?.()
          } : undefined
          assertDispatchCurrent?.()
          assertNewWriteCurrent?.()
          batch.forEach(({view},index)=>{
            const change=changes[index]
            if(!change)throw new Error('DATA_VIEW_SAVE_CAPTURE: 缺少本次派发输入')
            dispatchedChanges.set(view,change)
          })
          for (const { view, capture } of batch) {
            const delegate = this.host.resolve(view)
            dispatched.add(view)
            if (!recovering) delegate.state.recordBatch(batch)
            const observer = dispatchObservers.get(view)
            if (observer) {
              const change = dispatchedChanges.get(view)
              const status: {state: DataViewSaveDispatchState; receipt?: SaveChangesData} = {state: 'unknown'}
              dispatchOutcomes.set(view, status)
              observer({
                matchesUnconfirmed: candidate => candidate === view && !delegate.host.isDestroyed()
                  && delegate.state.unconfirmed === capture && delegate.hasUnconfirmedSave(),
                outcome: () => status.state === 'unknown' && delegate.host.isDestroyed() && change && hasConfirmedFileDeletion(change)
                  ? 'applied' : status.state,
                receipt: () => status.receipt,
              })
            }
          }
          const receipts = await save.call(executor, {changes,
            ...(assertDispatchCurrent === undefined ? {} : {assertDispatchCurrent}),
            ...(assertNewWriteCurrent === undefined ? {} : {assertNewWriteCurrent})})
          batch.forEach(({view})=>returned.add(view))
          if (receipts.length !== batch.length) throw new Error('DATA_VIEW_SAVE_RECEIPT: 模型回执不完整')
          const acceptances = batch.map(({ view, capture }, index) => {
            const delegate = this.host.resolve(view)
            const detached = delegate.receiptProjectionIsDetached(capture)
            const receipt = receipts[index]
            if (receipt?.metaName !== capture.identity.metaName) throw new Error('DATA_VIEW_SAVE_RECEIPT: 缺少唯一模型回执')
            const command = { ...capture, receipt, recovered: recovering }
            delegate.receipt.validateQuerySaveReceipt(command, detached)
            return { view, command }
          })
          for (const {view, command} of acceptances) {
            const delegate = this.host.resolve(view)
            const detached = delegate.receiptProjectionIsDetached(command)
            const accepted = detached ? delegate.receipt.confirmDetachedQuerySaveReceipt(command) : delegate.receipt.acceptQuerySaveReceipt(command)
            results.set(view, accepted)
            const outcome = dispatchOutcomes.get(view)
            if (outcome) {
              outcome.state = 'applied'
              if (accepted.data) outcome.receipt = accepted.data
            }
            resolution?.settle(view,{tableName:view.tableName,viewId:view.viewId,state:'confirmed'},accepted.data)
            if (detached) {
              try {if (!delegate.host.isDestroyed()) delegate.receipt.retireDetachedSaveDrafts(command, accepted.data)}
              catch (cause) {detachedReceiptError ??= Error(`原保存已确认，原草稿处理失败：${toErrorMessage(cause)}`, {cause})}
              detachedReceiptError ??= Error('DATA_VIEW_RESULT_STALE: 原保存已确认，当前查询已失效')
            }
            try {
              const notify: ((context: DataViewQueryResult) => unknown) | undefined = command.executor.acknowledgeSave
              const notification = notify?.call(command.executor, command.context)
              if (notification !== undefined) {
                delegate.host.logError('DATA_VIEW_SAVE_ACK: 接纳通知必须同步返回undefined')
                void Promise.resolve(notification).catch(error => delegate.host.logError(`DATA_VIEW_SAVE_ACK: ${toErrorMessage(error)}`))
              }
            } catch (error) {
              delegate.host.logError(`DATA_VIEW_SAVE_ACK: ${toErrorMessage(error)}`)
            }
            delegate.state.clearUnconfirmed()
          }
      }
      if (detachedReceiptError) throw detachedReceiptError
      return targets.map(({ view }) => results.get(view) ?? { success: true, message: recovering ? '本轮仅核验原提交，此视图未派发' : '没有待提交的变更',
        data: { createdCount: 0, savedCount: 0, deletedCount: 0, failedCount: 0, failedIds: [], failedErrors: {} } })
    } catch (error) {
      failure = toError(error)
      throw failure
    } finally {
      active.forEach(({ view, capture }) => {
        const delegate = this.host.resolve(view)
        if (delegate.host.isDestroyed() || !started.has(view)) return
        if(dispatched.has(view) && !results.has(view)){
          const originalFailure = delegate.state.unconfirmed === capture
            ? delegate.state.failure?.original
            : undefined
          const sourcePending = delegate.querySavePendingState(capture)
          const change=dispatchedChanges.get(view)
          const notApplied = failure !== null && change!==undefined ? this.host.notAppliedProof(failure, change) : undefined
          const next = !notApplied && (sourcePending !== false || returned.has(view) || recovering) ? capture : undefined
          delegate.state.replaceUnconfirmed(next, {
            unverifiable: next !== undefined && sourcePending !== true,
            failure: next !== undefined && failure !== null
              ? { original: originalFailure ?? failure, latest: failure }
              : undefined,
          })
          const outcome = dispatchOutcomes.get(view)
          if (outcome && delegate.state.unconfirmed === undefined) outcome.state = 'not-applied'
          if(notApplied){delegate.state.clearBatch()
            resolution?.settle(view,{tableName:view.tableName,viewId:view.viewId,state:'not-applied',error:notApplied})}
        }
        const sourceError = dispatched.has(view) ? failure : previousErrors.get(view)
        delegate.host.trackMutating(-1, results.has(view) ? null : sourceError)
      })
    }
  }
}
