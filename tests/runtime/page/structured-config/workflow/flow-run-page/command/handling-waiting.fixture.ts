import {DataViewFilter, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView, type DataSet} from '@spark-appworks/spark-data'
import scenario from '../../../../../../../config/pages/workflow/flow-workbench/pagedata.json'

export function handlingFixture(ds: DataSet, wfid: string, flowId: string) {
  const resource = {resourceType: 'logical-view' as const, resourceId:'handling-waiting'}
  const source = ensureDataSetResourceView({dataSet:ds, tableName:'WFOBJ_FLOW_Waiting', resource,
    columns:[{name:'rowid', primary:true}, ...['wfid','WFOBJID','FlowID','StepID','NodeID','UserID'].map(name => ({name}))]})
  const waiting = source.dataTable!.addView('handlingWaiting')
  const views = scenario.tables.WFOBJ_FLOW_Waiting.views
  const filter = DataViewFilter.parse(views.handlingWaiting.filterExpression)
  if (!filter.ok) throw Error('本人待办过滤声明无效')
  waiting.configure({...views.handlingWaiting, filterExpression: filter.value.toJSON()})
  const rows = [{rowid:'WAIT', wfid, WFOBJID:wfid, FlowID:flowId, StepID:'S1', NodeID:'N2', UserID:'U1'}]
  const waitingPage = {additionalRows:0}
  bindDataSetReadonlyCommandQuery(waiting, {resource, guard:() => {}, loadPage:async () => ({rows,total:rows.length+waitingPage.additionalRows})})
  waiting.queryContext = {wfid, stepId:'S1', currentUserId:'U1'}
  return {waiting, rows, waitingPage}
}
