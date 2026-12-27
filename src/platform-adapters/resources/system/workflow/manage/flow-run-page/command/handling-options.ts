/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/command/handling-options
 * 职责：普通办理命令仅消费原步骤、模型、业务行和表单的可读选项。
 * 边界：只限定可选目标，不生成接收人或加签权限。
 * AI用途：准备办理选项时核对原业务行与所选表单。
 */
import type {DataRow, DataSet} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {assertFlowRunBranches, assertFlowRunCurrentNode, assertFlowRunReturn} from '@spark-appworks/spark-approval'

export function captureHandlingOptions(ds: DataSet, step: DataRow, input: Readonly<DataRow>): () => void {
  const view = ds.getView('ApprovalOptions'), row = view?.rows[0]
  if (!view || view.loadingError || view.dataTable?.resourceId !== 'workflow:approval-options'
    || view.rows.length !== 1 || !row || !isRecord(row['payload'])) throw Error('办理命令缺少原办理选项')
  const assertResult = view.captureReadResult(), assertRow = view.captureReadRow(row, ['payload'])
  const payload = row['payload']
  return () => {
    assertResult(); assertRow()
    const context = view.queryContext
    if (ds.getView('ApprovalOptions') !== view || context['stepId'] !== input['stepId']
      || context['modelId'] !== input['flowId'] || context['busRowId'] !== (input['busRowid'] ?? '')
      || context['formid'] !== (input['formKey'] ?? '')) throw Error('命令与原办理选项目标不符')
    assertFlowRunCurrentNode(payload, step['ReceiveNodeModelId'])
    if (input['action'] === 'submit') {
      const returning=input['isReturn']===true
      if (input['type'] !== undefined && input['type'] !== '' && input['type']!==(returning?'10':'0')) throw Error('审批提交类型与原路返回选择冲突')
      assertFlowRunBranches(payload, input['nextNode'], returning)
    }
    assertFlowRunReturn(payload, input['action'], input['nodeId'])
  }
}
