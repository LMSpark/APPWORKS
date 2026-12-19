/**
 * @module app:views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-panel-save-state
 * 职责：供工作流面板检查待处理输入和未确认保存。
 * 边界：按宿主键前缀和当前视图读取状态，不代为提交。
 * AI用途：分别提示尚未处理的字段输入和需要核验的保存结果。
 */
import type {DataView} from '@spark-appworks/spark-data'

/** 工作流宿主传入的待处理输入键集合，供节点和连线面板按前缀查找。 */
type PanelPendingState = Readonly<{
  /** 跟踪当前面板中尚未结束的操作键。 */
  pendingKeys: ReadonlySet<string>
}>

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
