/**
 * @module app:lowcode/resources/system/workflow/manage/flow-design/flow-design-node-auth
 * 职责：刷新设计场景节点权限视图 queryContext（FunctionNodeAuth@nodeAuth）。
 * 边界：只按选中节点定位权限配置，不由设计权限推导办理资格。
 * AI用途：切换选中节点后按原模型和节点键更新配置范围。
 */
import {buildDataViewKey, type DataSet, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {assertFlowDesignTarget, FLOW_DESIGN_SCENARIO_ID} from '../flow-design-client'

const nodeAuthSelections = new WeakMap<DataView, () => void>()

/** 捕获授权视图正在使用的节点，重新选择也会使其旧保存证明失效。 */
export function captureFlowDesignNodeAuthSelection(view: DataView): () => void {
  const selected = nodeAuthSelections.get(view)
  const assertCurrent = () => {
    if (!selected || nodeAuthSelections.get(view) !== selected) throw new Error('请重新选择原流程节点，再办理节点授权')
    selected()
  }
  assertCurrent()
  return assertCurrent
}

/** 设计场景的授权视图随原节点办理，首次派发经同一模型保存约束。 */
export function bindFlowDesignNodeAuthSaveGuard(dataSet: DataSet): void {
  dataSet.getTable('FunctionNodeAuth')?.bindFormalSaveGuard(captureFlowDesignNodeAuthSelection)
}

function requireView(view: DataView | undefined, modelName: string, viewId: string): DataView {
  if (!view || view.destroyed) throw new Error(`流程设计缺少正式 ${modelName}@${viewId} 视图`)
  return view
}

/** 按当前模型、选中节点及宿主有效性检查刷新权限视图的输入。 */
export type SyncFlowDesignNodeAuthCommand = Readonly<{
  /** 本次实例用于装配视图或执行数据操作的运行环境。 */
  runtime: PageRuntime
  /** 流程实例或节点所属的流程模型标识。 */
  flowModelId: string
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId: string | number
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
}>

/** 按当前可读的正式节点刷新授权视图，并保留同一次节点证明。 */
export async function syncFlowDesignNodeAuthView(command: SyncFlowDesignNodeAuthCommand): Promise<DataViewKey> {
  const targetId = assertFlowDesignTarget({
    flowModelId: command.flowModelId,
    ...(command.assertCurrent ? {assertCurrent: command.assertCurrent} : {}),
  })
  const nodeId = String(command.selectedNodeId).trim()
  command.assertCurrent?.()
  const dataSet = command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)
  if (!dataSet) throw new Error('流程设计场景尚未装配')
  const nodeView = requireView(dataSet.getView('WFM_FLOW_NODE', 'default'), 'WFM_FLOW_NODE', 'default')
  const node = nodeView.rows.find(row => nodeView.getPkKey(row) === command.selectedNodeId)
  if (!node || !nodeId || nodeView.queryContext['FLOWID'] !== targetId) throw new Error('未读取到原流程节点')
  const assertNodeRead = nodeView.captureReadRow(node, [nodeView.primaryKey, 'FLOWID'])
  const assertNodeCurrent = () => {
    command.assertCurrent?.()
    if (command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID) !== dataSet || nodeView.queryContext['FLOWID'] !== targetId
      || node['FLOWID'] !== targetId) throw new Error('原节点配置目标已变化')
    assertNodeRead()
  }
  assertNodeCurrent()
  const optionView = dataSet.getView('_Base_FunctionNode', 'flowDesignOptions')
  if (optionView && !optionView.destroyed) {
    optionView.queryContext = {...optionView.queryContext, FLOWID: targetId}
    await optionView.refresh()
    assertNodeCurrent()
  }
  const view = requireView(dataSet.getView('FunctionNodeAuth', 'nodeAuth'), 'FunctionNodeAuth', 'nodeAuth')
  view.assertResultReplacementAllowed()
  view.queryContext = {
    ...view.queryContext,
    FLOWID: targetId,
    pageID: targetId,
    selectedNodeId: nodeId,
  }
  assertNodeCurrent()
  await view.refresh()
  assertNodeCurrent()
  if (view.loadingError) throw view.loadingError
  view.captureReadResult()
  const assertSelectionCurrent = () => {
    assertNodeCurrent()
    if (view.destroyed || dataSet.getView('FunctionNodeAuth', 'nodeAuth') !== view
      || view.queryContext['FLOWID'] !== targetId || view.queryContext['pageID'] !== targetId
      || view.queryContext['selectedNodeId'] !== nodeId) throw new Error('节点授权的原查询目标已变化')
  }
  assertSelectionCurrent()
  nodeAuthSelections.set(view, assertSelectionCurrent)
  return buildDataViewKey('FunctionNodeAuth', 'nodeAuth', FLOW_DESIGN_SCENARIO_ID)
}

/** 新建节点授权配置时固定归属模型和选中节点的初始值。 */
export type FlowDesignNodeAuthRowSeed = Readonly<{
  /** 流程实例或节点所属的流程模型标识。 */
  flowModelId: string
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId: string
}>

/** 新增节点权限行时的默认字段（保存前仍须走 DataView 编辑链）。 */
export function defaultFlowDesignNodeAuthRow(seed: FlowDesignNodeAuthRowSeed): Record<string, unknown> {
  const pageId = typeof seed.flowModelId === 'string' ? seed.flowModelId.trim() : ''
  const nodeId = typeof seed.selectedNodeId === 'string' ? seed.selectedNodeId.trim() : ''
  if (!pageId || !nodeId) throw new Error('新增节点权限缺少流程或节点身份')
  return {contenttype: 1, pageID: pageId, FunCodeID: nodeId, status: 1}
}
