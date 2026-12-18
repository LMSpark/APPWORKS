/**
 * @module app:lowcode/resources/structured-config/logic-view/verification
 * 职责：目录、参数和输出登记退出待核时只处理原视图的原批次，保留其他视图的编辑。
 * 边界：退出不确认原次，也不撤销远端操作。当前值由原视图另行读取。
 * AI用途：用户决定退出待核时核对原批次、查询、行键和草稿，另行读取当前值。
 */
import {queryContextIdentity,RequestState,type DataView} from '@spark-appworks/spark-data'


/** 仅由原派发失败处捕获，复核身份后才能按用户决定退出。 */
export function captureLogicViewExit(view:DataView,ids:ReadonlyArray<string|number>):()=>void {
 const dataSet=view.dataSet,batchId=dataSet?.saveJournal.batchId,keys=new Set(ids)
 const scope=()=>queryContextIdentity([view.queryContext,view.filterExpression,view.queryConfig,view.fieldProjection])
 const signature=()=>queryContextIdentity(ids.map(id=>{
  const row=view.dirtyTracking.getPendingDeleteSnapshot(id)??view.getEditingRow(id)
  return [id,view.getEditingPatch(id),row&&view.dirtyTracking.getDiff(id,row),
   view.dirtyTracking.isPendingCreate(id),view.dirtyTracking.isPendingDelete(id)]
 }))
 const query=scope(),draft=signature()
 return ()=>{
  const journal=dataSet?.saveJournal,target=journal?.views[0]
  if(!dataSet||!batchId||journal?.batchId!==batchId||journal.views.length!==1||target?.state!=='unknown'
   ||target.owner!=='database'||target.tableName!==view.tableName||target.viewId!==view.viewId
   ||!keys.size||keys.size!==ids.length||keys.size!==new Set(target.ids).size||keys.size!==target.ids.length||target.ids.some(id=>!keys.has(id))
   ||dataSet.getView(view.tableName,view.viewId)!==view||view.destroyed||view.mutating||view.requestState===RequestState.Loading
   ||!view.hasUnconfirmedSave||query!==scope()||draft!==signature())throw Error('原保存批次、查询或编辑已变化，不能退出核验')
  if(view.hasEditingChanges()||view.rows.some(row=>{
   const id=view.getPkKey(row)
   return id!==undefined&&!keys.has(id)&&view.dirtyTracking.hasPendingChanges(id)
  })||[...view.dirtyTracking.pendingDeleteIds].some(id=>!keys.has(id)))throw Error('存在其他草稿，不能退出并重读')
  dataSet.formalQueryGuard?.()
  if(!view.abandonUnconfirmedSave())throw Error('原提交仍需核验')
  dataSet.abandonPreparedSaveJournal(batchId)
  view.discardPendingChanges(ids)
 }
}
