/**
 * @module app:lowcode/resources/system/workflow/manage/flow-design/flow-design-save
 * 职责：编排当前设计工作区DataView的图变更、取消和保存。
 * 边界：无HTTP/文件上传旁路、无第二份图草稿；数据库和文件分别消费原owner回执。
 * AI用途：分别判断数据库和布局文件结果，保留仍待回读的原批次。
 */
import {RequestState,type DataSetSaveJournal,type DataView} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {FLOW_DESIGN_SCENARIO_ID,assertFlowDesignTarget} from '../flow-design-client'
import {captureFlowDesignModel} from '../flow-design-file-context'
import {buildFlowDesignGraphLayout,serializeFlowDesignGraphJson,type FlowDesignLayoutOverride} from '../flow-design-graph-projection'
import {FLOW_DESIGN_DOCUMENT_TABLE} from './flow-design-document-resource'
import {captureFlowDesignNodeAuthSelection} from './flow-design-node-auth'
import {captureDesignRecords,acceptDesignReceipts,takeDesignReadback} from './flow-design-record-readback'

/** 本次设计保存的原实例、模型键、范围守卫及可选的待回读处理。 */
export type SaveFlowDesignCommand=Readonly<{
 /** 本次实例用于装配视图或执行数据操作的运行环境。 */
 runtime:PageRuntime
 /** 流程实例或节点所属的流程模型标识。 */
 flowModelId:string
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent?:()=>void
 /** 保留独立回读结果供后续核对。 */
 retainReadback?:(verify:(assertCurrent:()=>void)=>Promise<void>)=>void
}>

/** 保留原次文件键和已确认文本，重读失败不得用新内容覆盖比对依据。 */
function captureDocumentReadback(document: DataView, command: SaveFlowDesignCommand): () => void {
 const dataSet = document.dataSet
 const saved = document.rows[0]
 const key = saved && document.getPkKey(saved)
 const content = saved?.['content']
 return () => {
  const row = document.rows[0]
  if (!dataSet || command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID) !== dataSet ||
   dataSet.getView(document.tableName,document.viewId) !== document ||
   document.queryContext['flowModelId'] !== command.flowModelId || document.rows.length !== 1 ||
   !row || typeof key !== 'string' || document.getPkKey(row) !== key ||
   typeof content !== 'string' || row['content'] !== content) {
   throw Error('流程设计文件回读不一致，请核对原文件后重试')
  }
  document.captureReadRow(row,[document.primaryKey,'content'])()
 }
}
/** 只定位当前工作区，不装载未展示数据或收集其他空间的草稿。 */
export function flowDesignWorkspaceViews(command:SaveFlowDesignCommand):DataView[]{
 const id=assertFlowDesignTarget(command),dataSet=command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)
 if(!dataSet)throw Error('流程设计场景尚未装配')
 const file=dataSet.getView(FLOW_DESIGN_DOCUMENT_TABLE,`document-${id}`)
 const views=[file,...['WFM_FLOW_MODLE','WFM_FLOW_NODE','WFM_NODE_REALATION','WFM_WORKFORM'].map(name=>dataSet.getView(name))]
 if(views.some(view=>!view||view.destroyed||view.dataSet!==dataSet))throw Error('FLOW_DESIGN_WORKSPACE: 设计工作区未完整打开')
 const known=views.filter((view):view is DataView=>view!==undefined)
 const auth=dataSet.getView('FunctionNodeAuth','nodeAuth')
 if(auth&&!auth.destroyed&&auth.queryContext['FLOWID']===id)known.push(auth)
 return known
}
function dirty(view:DataView):boolean{return view.hasUnconfirmedSave||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()}
/** 同一DataView脏状态供关闭与导航守卫消费。 */
export function hasFlowDesignChanges(command:SaveFlowDesignCommand):boolean{return flowDesignWorkspaceViews(command).some(dirty)}
/** 原查询行、编辑覆盖与待删除快照都必须属于本次打开的流程。 */
function assertGraphOwnership(view: DataView, flowModelId: string): void {
 for (const row of view.rows) {
  const key = view.getPkKey(row)
  const edited = key === undefined ? undefined : view.getEditingRow(key)
  if (key === undefined || view.fieldAccess(row,'FLOWID').read !== 'visible' ||
   row['FLOWID'] !== flowModelId || (edited && edited['FLOWID'] !== flowModelId)) {
   throw Error('FLOW_DESIGN_WORKSPACE: 图记录不属于目标流程')
  }
 }
 for (const key of view.dirtyTracking.pendingDeleteIds) {
  const snapshot = view.dirtyTracking.getPendingDeleteSnapshot(key)
  if (!snapshot || view.getPkKey(snapshot) !== key || snapshot['FLOWID'] !== flowModelId ||
   view.fieldAccess(snapshot,'FLOWID').read !== 'visible') {
   throw Error('FLOW_DESIGN_WORKSPACE: 待删除图记录不属于目标流程')
  }
 }
}
function context(command:SaveFlowDesignCommand){
 const views=flowDesignWorkspaceViews(command),[document,modelView,nodeView,edgeView]=views
 if(!document||!modelView||!nodeView||!edgeView)throw Error('FLOW_DESIGN_WORKSPACE: 缺少设计视图')
 const dataSet=modelView.dataSet
 if(!dataSet)throw Error('FLOW_DESIGN_WORKSPACE: 原实例已释放')
 const original=captureFlowDesignModel(dataSet,command.flowModelId,'fileTarget'),modelRow=modelView.rows[0]
 if(modelRow?.['rowid'] !== command.flowModelId||modelRow['sysid']!==original.row['sysid'])throw Error('FLOW_DESIGN_TARGET: 编辑模型与文件目标不一致')
 for(const view of [nodeView,edgeView]){
  view.captureReadResult()()
  if(view.queryContext['FLOWID']!==command.flowModelId||view.countReported===false||view.rows.length+view.dirtyTracking.pendingDeleteIds.size-view.dirtyTracking.pendingCreateIds.size!==view.total)throw Error('FLOW_DESIGN_WORKSPACE: 图定义未完整读取或归属已变化')
  assertGraphOwnership(view,command.flowModelId)
 }
 for(const view of views.filter(candidate=>['WFM_WORKFORM','FunctionNodeAuth'].includes(candidate.tableName)&&dirty(candidate))){
  view.captureReadResult()()
  if(view.queryContext['FLOWID']!==command.flowModelId)throw Error('FLOW_DESIGN_WORKSPACE: 关联工作区不属于目标流程')
  const field=view.tableName==='WFM_WORKFORM'?'FlowID':'pageID'
  const rows=[...view.rows,...[...view.dirtyTracking.pendingDeleteIds].map(key=>view.dirtyTracking.getPendingDeleteSnapshot(key)).filter((row):row is NonNullable<typeof row>=>row!==undefined)]
  for(const row of rows){const key=view.getPkKey(row),edited=key===undefined?row:view.getEditingRow(key)??row
   if(view.fieldAccess(row,field).read!=='visible'||edited[field]!==command.flowModelId)throw Error('FLOW_DESIGN_WORKSPACE: 关联记录归属不符')
  }
 }
 document.captureReadResult()()
 if(document.queryContext['flowModelId']!==command.flowModelId)throw Error('FLOW_DESIGN_WORKSPACE: 原文件目标不符')
 const documentRow=document.rows[0],key=documentRow&&document.getPkKey(documentRow),editing=key!==undefined?document.getEditingRow(key):undefined
 const text=String(editing?.['content']??documentRow?.['content']??'')
 return {dataSet,views,document,nodeView,edgeView,text}
}
/** 根据原文件和当前DataView编辑覆盖即时投影；不维护页面布局副本。 */
export function flowDesignGraphLayout(command:SaveFlowDesignCommand){
 const [document,,nodeView,edgeView]=flowDesignWorkspaceViews(command)
 if(!document||!nodeView||!edgeView)throw Error('流程设计视图缺失')
 const row=document.rows[0],key=row&&document.getPkKey(row),text=String((key!==undefined?document.getEditingRow(key):undefined)?.['content']??row?.['content']??'')
 return buildFlowDesignGraphLayout({nodeView,edgeView,documentText:text})
}
/** 单次图交互把布局写回原文件DataView，新增身份由文件owner准备。 */
export async function stageFlowDesignGraph(command:SaveFlowDesignCommand&Readonly<{layoutOverride?:FlowDesignLayoutOverride}>):Promise<void>{
 const current=context(command)
 if (current.document.rows.length && !current.text.trim()) throw Error('流程设计原文件内容为空，不能覆盖')
 if(current.views.some(view=>view.hasUnconfirmedSave||view.mutating))throw Error('FLOW_DESIGN_WORKSPACE: 请先核验原提交')
 const text=serializeFlowDesignGraphJson({nodeView:current.nodeView,edgeView:current.edgeView,documentText:current.text,...(command.layoutOverride?{layoutOverride:command.layoutOverride}:{})})
 if(text===current.text)return
 const row=current.document.rows[0],key=row&&current.document.getPkKey(row)
 if(key===undefined)await current.document.addRow({content:text})
 else current.document.updateEditingValue(key,'content',text)
 command.assertCurrent?.()
}
/** 显式取消只还原本工作区；任何未决或在途结果都不得借取消清空。 */
export function cancelFlowDesignChanges(command:SaveFlowDesignCommand):void{
 const views=flowDesignWorkspaceViews(command)
 if(views.some(view=>view.hasUnconfirmedSave||view.mutating||view.requestState===RequestState.Loading))throw Error('FLOW_DESIGN_WORKSPACE: 原保存结果未确认，不能取消')
 const active=views.filter(dirty),checks=active.map(view=>view.captureReadResult())
 for(const check of checks)check()
 command.assertCurrent?.()
 for(const view of active)view.discardPendingChanges()
}
/** 按原批次显示已确认分项，保留原因供待核验或未派发的来源继续办理。 */
function flowDesignSaveFailure(journal: DataSetSaveJournal, error: unknown): Error {
 const cause = error instanceof Error ? error : Error(String(error))
 const confirmed = journal.views.reduce((count, view) => count + view.confirmedCount, 0)
 if (confirmed === 0) return cause
 const intended = journal.views.reduce((count, view) => count + view.ids.length, 0)
 if (confirmed === intended && journal.completed) return cause
 return Error(`流程设计部分确认（${confirmed}/${intended}）：${cause.message}`, {cause})
}

/** 数据库阶段完整确认后才开始文件阶段。未知结果只核验原提交，保留其余草稿。 */
export async function saveFlowDesignInfo(command: SaveFlowDesignCommand): Promise<Readonly<{complete:boolean}>> {
 command.assertCurrent?.()
 const views = flowDesignWorkspaceViews(command)
 const dataSet = views[0]?.dataSet
 if (!dataSet) throw Error('流程设计原实例已释放')
 const original = dataSet.saveJournal
 let batchId = original.batchId
 try {
  if (views.some(view => view.hasUnconfirmedSave)) {
   const originalViews = original.views.map(target => {
    const view = dataSet.getView(target.tableName, target.viewId)
    if (!view || !views.includes(view)) throw Error('原保存批次超出当前流程设计工作区')
    return {target, view}
   })
   const receiptViews = originalViews.filter(({target}) => target.state === 'unknown').map(({view}) => view)
   if (!batchId || !receiptViews.length) throw Error('流程设计缺少原保存批次')
   const verified = await dataSet.verifySaveJournalAndRead({batchId, receiptViews, readbackViews: []})
   acceptDesignReceipts(dataSet,batchId,verified.confirmedViewResults ?? [])
   command.assertCurrent?.()
   if (verified.settlement === 'unknown') throw verified.verificationError ?? Error('流程设计原提交仍待核验')
   if (verified.settlement === 'pending') {
    dataSet.abandonPreparedSaveJournal(batchId)
    return {complete: false}
   }
   if (verified.settlement !== 'confirmed') throw Error('流程设计原提交存在明确未生效的变更')
  } else {
   // 在准备新批次前，检查冻结的目标仍属于本次正式查询。
   batchId = null
   const [document,,nodes,edges] = views
   if (!document || !nodes || !edges) throw Error('FLOW_DESIGN_WORKSPACE: 缺少设计视图')
   if (dirty(nodes) || dirty(edges) || dirty(document)) await stageFlowDesignGraph(command)
   command.assertCurrent?.()
   const current = context(command)
   if (current.views.length !== views.length || current.views.some((view,index) => view !== views[index])) {
    throw Error('FLOW_DESIGN_WORKSPACE: 原设计工作区已变化')
   }
   if (dirty(nodes) || dirty(edges) || dirty(document)) {
    const projected = serializeFlowDesignGraphJson({nodeView:nodes,edgeView:edges,documentText:current.text})
    if (projected !== current.text) throw Error('FLOW_DESIGN_WORKSPACE: 暂存后图定义已变化，请核对后重新保存')
   }
   const authorization = views.find(view => view.tableName === 'FunctionNodeAuth' && dirty(view))
   if (authorization) captureFlowDesignNodeAuthSelection(authorization)
   const selected = views.filter(dirty)
   if (selected.length === 0) return {complete: true}
   const phases = [selected.filter(view => view !== current.document), selected.filter(view => view === current.document)]
    .filter(phase => phase.length > 0)
    .map(phase => ({views: phase.map(view => ({tableName: view.tableName, viewId: view.viewId})), requireCompletePhase: true}))
   const prepared = dataSet.prepareSaveJournalPhases(phases)
   batchId = prepared.batchId
   if (!batchId) throw Error('流程设计缺少原保存批次')
   captureDesignRecords(dataSet,batchId)
   // 文件阶段可能抛错。数据库回执在其阶段结算时即交接，不能等全部阶段返回。
   const id = batchId
   const release = dataSet.setSaveCompletionHandler(
    result => acceptDesignReceipts(dataSet,id,result.data?.viewResults ?? []),
    result => { acceptDesignReceipts(dataSet,id,result.viewResults); return undefined },
   )
   let result
   try { result = await dataSet.saveChangesInPhases(phases) }
   finally { release() }
   command.assertCurrent?.()
   if (!result.success) {
    const last = result.results.at(-1)
    throw last?.error ?? Error(last?.message ?? '流程设计保存未全部确认')
   }
  }
  const settled = dataSet.saveJournal
  if (settled.batchId !== batchId || !settled.completed ||
   !settled.views.every(view => view.state === 'applied' && view.confirmedCount === view.ids.length)) {
   throw Error('流程设计缺少完整保存回执')
  }
  const complete = !views.some(dirty)
  const document = views[0]
  if (complete && batchId) {
   const verifyRecords = takeDesignReadback(dataSet,batchId)
   const verifyFile = document && settled.views.some(item => item.owner === 'file' &&
    item.tableName === document.tableName && item.viewId === document.viewId)
    ? captureDocumentReadback(document,command) : undefined
   command.retainReadback?.(async assertCurrent => {
    await verifyRecords(assertCurrent)
    assertCurrent()
    verifyFile?.()
   })
  }
  return {complete}
 } catch (cause) {
  const settled = dataSet.saveJournal
  if (!batchId || settled.batchId !== batchId) throw cause
  if (!settled.completed && settled.views.every(view => view.state !== 'unknown' &&
   views.some(candidate => candidate.tableName === view.tableName && candidate.viewId === view.viewId))) {
   // 未派发或明确拒绝的草稿留在原 DataView，等待下一次显式保存。
   try {dataSet.abandonPreparedSaveJournal(batchId)} catch { /* 在途批次仍由执行器持有。 */ }
  }
  throw flowDesignSaveFailure(settled, cause)
 }
}
