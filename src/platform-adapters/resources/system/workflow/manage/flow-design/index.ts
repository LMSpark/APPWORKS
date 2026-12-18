/**
 * @module app:platform-adapters/resources/system/workflow/manage/flow-design/index
 * 职责：汇集审批设计的图编辑、节点权限和分项保存入口。
 * 边界：复用设计域实现，禁止以图布局代替正式记录提交。
 * AI用途：在设计器中共享原图编辑与保存能力，先核目标再变更。
 */
export {saveFlowDesignInfo,flowDesignWorkspaceViews,flowDesignGraphLayout,stageFlowDesignGraph,cancelFlowDesignChanges,hasFlowDesignChanges,type SaveFlowDesignCommand} from './flow-design-save'
export {
  addFlowDesignEdge,
  addFlowDesignNode,
  removeFlowDesignGraphSelection,
  type AddFlowDesignEdgeCommand,
  type AddFlowDesignNodeCommand,
  type RemoveFlowDesignGraphSelectionCommand,
} from './flow-design-graph-edit'
export {
  captureFlowDesignNodeAuthSelection,
  defaultFlowDesignNodeAuthRow,
  syncFlowDesignNodeAuthView,
  type FlowDesignNodeAuthRowSeed,
  type SyncFlowDesignNodeAuthCommand,
} from './flow-design-node-auth'
