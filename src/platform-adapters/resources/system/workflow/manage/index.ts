/**
 * @module app:platform-adapters/resources/system/workflow/manage/index
 * 职责：汇集流程模型管理、设计、办理、运行详情及工作台的公共入口。
 * 边界：只汇集已有公开能力，设计和运行各自保留执行域与保存合同。
 * AI用途：按设计或办理场景选用入口，保持模型、实例和步骤键独立。
 */
export {WorkflowFlowModelManager, type FlowModelListResult} from './flow-model-manager'
export {FLOW_DESIGN_SCENARIO_ID, assertFlowDesignTarget} from './flow-design-client'
export {FLOW_RELATION_EDGE_MARKERS, prepareFlowDesignViews, type FlowDesignPreparedViews} from './flow-design-runtime'
export {
  buildFlowDesignGraphLayout,
  parseFlowDesignGraphJson,
  type FlowDesignGraphLayout,
  type FlowDesignLayoutOverride,
} from './flow-design-graph-projection'
export {
  FLOW_MONITOR_SCENARIO_ID,
  FLOW_WORKBENCH_SCENARIO_ID,
  FLOW_RUN_DETAIL_PATH,
  FLOW_RUN_PAGE_PATH,
  buildFlowRunDetailRoute,
  buildFlowRunPageRoute,
  readFlowRuntimeRouteQuery,
  type FlowRunPageRoute,
  type FlowRuntimeRouteQuery,
} from './flow-runtime-client'
export {
  normalizeFlowAppendUserContext,
  type FlowAppendUserContext,
} from './flow-append-user'
export {
  buildAppendUserContext,
  captureFlowWorkbenchInstance,
  createFlowRunPageClient,
  FlowRunPageClient,
  prepareFlowRunPage,
  type FlowRunFormRecord,
  type FlowRunPreparedPage,
  type FlowRunSubmitParams,
} from './flow-run-page'
export {resolveFlowDesignFileContext, type FlowDesignFileContext} from './flow-design-file-context'
export {
  saveFlowDesignInfo,flowDesignWorkspaceViews,flowDesignGraphLayout,stageFlowDesignGraph,cancelFlowDesignChanges,hasFlowDesignChanges,
  addFlowDesignEdge,
  addFlowDesignNode,
  removeFlowDesignGraphSelection,
  captureFlowDesignNodeAuthSelection,
  defaultFlowDesignNodeAuthRow,
  syncFlowDesignNodeAuthView,
  type FlowDesignNodeAuthRowSeed,
  type SaveFlowDesignCommand,
  type SyncFlowDesignNodeAuthCommand,
} from './flow-design'
export {serializeFlowDesignGraphJson} from './flow-design-graph-projection'
export {prepareFlowRunDetailPage, assertFlowStepDrilldown, type FlowRunDetailPreparedPage} from './flow-run-detail/flow-run-detail-runtime'
export {
  FLOW_RUN_GRAPH_NODE_BADGE_FIELD,
  applyFlowRunGraphNodeBadges,
  buildFlowRunGraphNodeBadges,
  type FlowRunGraphNodeBadges,
} from './flow-run-detail/flow-run-detail-graph-projection'
export {
  buildFlowWorkbenchTabFilterExpression,
  flowWorkbenchMetaName,
  flowWorkbenchTabBinding,
  flowWorkbenchTabViewId,
  FLOW_WORKBENCH_WAITING_META,
  FLOW_WORKBENCH_PROCESSED_META,
  FLOW_WORKBENCH_FLOW_META,
  type FlowWorkbenchTab,
} from './flow-workbench/flow-workbench-filters'
export {readFlowWorkbenchRowRoute, type FlowWorkbenchRowRoute} from './flow-workbench/flow-workbench-row'
