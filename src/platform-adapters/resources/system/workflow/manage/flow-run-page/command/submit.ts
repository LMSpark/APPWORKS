/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/command/submit
 * 职责：审批动作只通过原场景命令视图提交，保留未知输入以供核验。
 */
import type {DataSet, DataRow} from '@spark-appworks/spark-data'
import {FlowRunCommandResource, formSignature, nodeSignature} from './flow-run-command-resource'

/** 只核验原未知捕获；不刷新、不新增命令，也不提交同场景其它视图。 */
export async function verifyApprovalCommand(dataSet: DataSet): Promise<void> {
  const view = dataSet.getView('ApprovalCommand', 'default')
  if (!view || view.destroyed || dataSet.destroyed) throw Error('审批命令视图未装配')
  if (view.mutating) throw Error('原审批命令仍在执行')
  if (!view.hasUnconfirmedSave) throw Error('没有待核验的原审批命令')
  const {batchId, views} = dataSet.saveJournal
  const [original] = views
  if (!batchId || views.length !== 1 || original?.state !== 'unknown' || original.owner !== 'command'
    || original.tableName !== view.tableName || original.viewId !== view.viewId || original.ids.length !== 1
    || !view.hasUnconfirmedSaveFor(original.ids)) throw Error('原审批命令批次无法核验')
  const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: []})
  if (result.settlement !== 'confirmed') {
    throw result.verificationError ?? result.journal.originalError ?? Error('原审批命令结果仍待核验')
  }
}

/** 只从原查询owner预检，不新增命令行；业务回调调用整个DataSet保存也不会提前派发审批。 */
export async function assertApprovalCommandAvailable(dataSet: DataSet, input: Readonly<DataRow>): Promise<void> {
  const view = dataSet.getView('ApprovalCommand', 'default')
  if (!view || view.destroyed || dataSet.destroyed) throw Error('审批命令视图未装配')
  if (view.mutating || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) throw Error('请先处理原审批命令；结果未知时禁止重新提交')
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  FlowRunCommandResource.assertCanPrepare(view, input)
}

/** 只提交本次新增的命令键。撤回本地命令草稿后不得推进审批界面。 */
export async function submitApprovalCommand(dataSet: DataSet, input: Readonly<DataRow>, assertInput?: () => void): Promise<void> {
  const view = dataSet.getView('ApprovalCommand', 'default')
  if (!view) throw Error('原审批命令视图已失效')
  const originalForm = formSignature(input['formParams'])
  const originalNodes = nodeSignature(input['nextNode']), originalReturn = input['isReturn'], originalType = input['type']
  const assertOriginalInput = () => {
    if (nodeSignature(input['nextNode']) !== originalNodes || input['isReturn'] !== originalReturn || input['type'] !== originalType) throw Error('审批分支已变化，请重新确认')
    assertInput?.()
    if (formSignature(input['formParams']) !== originalForm) throw Error('审批表单参数已变化，请重新确认')
  }
  await assertApprovalCommandAvailable(dataSet, input)
  if (dataSet.getView('ApprovalCommand', 'default') !== view) throw Error('原审批命令视图已变化')
  const key = crypto.randomUUID()
  const release = FlowRunCommandResource.registerInputProof(view, key, assertOriginalInput)
  try {
    const command = await view.addRow({...input, [view.primaryKey]: key, ...(view.getColumn('isReturn') ? {isReturn: input['isReturn'] ?? false} : {}),
      ...(view.getColumn('receiveUsers') ? {receiveUsers: input['receiveUsers'] ?? []} : {}), nextNode: input['nextNode'] ?? []})
    if (view.getPkKey(command) !== key) throw Error('原审批命令键已变化')
    const result = await dataSet.saveRecord(view, key)
    if (result.createdCount !== 1) throw Error('审批命令没有已确认的保存回执')
  } finally {release()}
}
