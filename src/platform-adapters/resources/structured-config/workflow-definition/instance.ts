/**
 * @module app:resources/structured-config/workflow-definition/instance
 * 职责：按当前选中定义和指定实例查询执行情况，核对关联的节点记录。
 * 边界：实例和明细无跨表快照，前后状态变化拒绝旧明细。不查原始业务输入，不运行或重试流程。
 * AI用途：核已运行的步骤及终态，不能从定义版本推断历史运行版本。
 */
import {readWorkflowInstance} from '@spark-appworks/spark-process'
import {DataViewSelectionValue,type DataView} from '@spark-appworks/spark-data'
import {captureRegisteredSource,readRegisteredRecords} from '../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../data-space/runtime'
import {lowcodeApi,lowcodeHttp} from '../../../lowcode-http'

/** 输入原实例键期间也固定当前查询，换选、切域、改动定义或重复装配均须重新开始。 */
export function captureWorkflowInstanceQuery(view: DataView, current: () => void) {
  const definitionId = DataViewSelectionValue.singleString(view)
  const row = view.rows.find(item=>view.getPkKey(item)===definitionId)
  const scenarioId = view.dataSet?.scenarioId
  if (!row || !definitionId || !scenarioId || view.dataTable?.modelBinding?.modelName !== 'Base_WorkflowDefinition') throw Error('请先选择正式流程定义')
  const check = view.captureReadRow(row,['rowid'])
  const execution = readLowcodeExecutionProject()
  const assertCurrent = () => {
    current()
    check()
    execution.assertCurrent()
    if (view.destroyed || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
      || DataViewSelectionValue.singleString(view) !== definitionId || row['rowid'] !== definitionId) throw Error('原定义或选中项已变化')
  }
  assertCurrent()
  return async (instanceId: string) => {
    const {design,runtime} = lowcodeApi.dataSpace
    const lookup = {design,runtime,scenarioId,http:lowcodeHttp,assertCurrent}
    const checkRegistration = captureRegisteredSource()
    const readState = () => readRegisteredRecords(lookup,{
      sourceName:'Base_Workflow_Instance',checkRegistration,fields:['rowid','workflow_id','status'],
      equals:{rowid:instanceId,workflow_id:definitionId},single:true,
    },rows => rows[0]?.['status'])
    const status = await readState()
    const summary = await readRegisteredRecords(lookup,{
      sourceName:'Base_Workflow_NodeInstance',fields:['rowid','workflow_instance_id','node_id','status'],
      equals:{workflow_instance_id:instanceId},single:false,
    },rows=>readWorkflowInstance({rowid:instanceId,workflow_id:definitionId,status},rows,{instanceId,definitionId}))
    if (await readState() !== status) throw Error('运行状态已变化，请重查原实例')
    assertCurrent()
    return summary
  }
}
