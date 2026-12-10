import type {DataView} from '@spark-appworks/spark-data'

type PanelPendingState = Readonly<{pendingKeys: ReadonlySet<string>}>

/** 节点和连线面板在渲染时核对原宿主的待处理子项及当前正式视图的原提交状态。 */
export function workflowPanelSaveState(state: PanelPendingState, view: (table: string) => DataView | undefined) {
  function pendingPart(prefix: string): boolean {
    for (const key of state.pendingKeys) if (key.startsWith(`${prefix}.`)) return true
    return false
  }
  function isUnconfirmed(table: string): boolean {
    return view(table)?.hasUnconfirmedSave === true
  }
  return {pendingPart, isUnconfirmed}
}
