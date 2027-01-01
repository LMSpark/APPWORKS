/**
 * @module @spark-appworks/spark-data:index
 * 职责：提供 spark-data 数据管线中的 index 能力，支撑 DataSet、DataTable、DataView、树或 CRUD 状态协作。
 * 边界：保持框架无关，只维护数据模型和操作协议，不导入 Vue、Element Plus 或应用路由。
 * AI用途：处理页面数据绑定、DataViewKey、行状态、树结构或 CRUD 行为时，用本模块确认数据层语义。
 */
/**
 * @spark-appworks/spark-data
 * SPARK 数据空间 — 数据模型 + CRUD + 树结构 + 权限
 *
 * **推荐入口**：`SparkData` 命名空间（工厂方法 + 解析工具）
 *
 * 精简公共 API，只暴露外部消费者实际需要的最小集合：
 * - 命名空间：`SparkData`
 * - 核心类：`DataSet`、`DataView`（纯 TS，无框架依赖）
 * - DataViewKey / DataMember 解析工具函数
 * - 权限渲染常量
 * - 数据配置所需的类型
 */

// ===== 命名空间 API（推荐入口）=====

export { SparkData } from './spark-data'

// ===== 核心类（框架层必要直接引用）=====

export { DataSet, DataSetSavePreflightError } from './dataset/dataset'
export { captureSaveReceiptCheck, pendingSaveIds, compareSaveTargets, hasConsistentSaveTotals, readSingleViewSaveReceipt } from './dataset/dataset-save-journal-support'
export { restrictPreviewDataSet } from './dataset/preview'
export { hasDetachedCreateDrafts } from './strategies/query-save/detached-create-drafts'
export { DataTable, type DataTableQuerySaveRule, type DataTableQuerySaveRuleGroup, type DataTableQuerySaveRuleInput, type DataTableQueryReferenceChange, type DataTableQuerySaveReferences } from './data-table'
export { DataView, DataViewSaveNotAppliedError, type DataViewNewRowIdentity, type DataViewChildRowInput,
  type DataViewSaveResolution, type DataSetSaveResolution } from './data-view/data-view'
export { queryRecordPresence, withQueryView } from './data-view/data-view-query-scope'
export type {DataViewSourceHistoryStatus, DataViewSourceHistoryAttempt, DataViewSourceVersion, DataViewSourceWriteAttemptStatus} from './query/data-view-source'
export {bindFileDirectoryQueryAdapter, bindFileResourceAdapter, createFileResourceAdapterExecutor, getOrCreateFileResourceView,isFileResourceReadbackConfirmed,listDetachedFileResourceDeletionTargets,listPendingFileResourceHistoryTargets,verifyDetachedFileResourceDeletion} from './query/file-resource-adapter'
export type {BindFileDirectoryQueryAdapterOptions, BindFileResourceAdapterOptions, FileResourceHistoryAttempt, FileResourceSnapshot, FileResourceTarget, FileResourceTransport} from './query/file-resource-adapter'
export { DataViewFilter } from './query/filter/data-view-filter'
export { DataViewFilterLocal } from './query/filter/data-view-filter-local'
export { DataViewFilterCodec } from './query/filter/data-view-filter-codec'
export type { DataViewFilterWire } from './query/filter/data-view-filter-codec'
export { DataViewQuery } from './query/data-view-query'
export { DataViewParentResult } from './query/data-view-parent-result'
export { DataViewQueryCache } from './query/data-view-query-cache'
export type {
  DataSpaceQueryField,
  DataSpaceQueryIdentity,
  DataSpaceQueryInput,
  DataSpaceQueryNestedNode,
  DataSpaceQueryOptions,
  DataSpaceQueryPage,
  DataSpaceQueryProjection,
  DataSpaceQueryTree,
  DataSpaceRequestScope,
  DataSpaceWireQueryOptions,
  DataSpaceWireQueryRequest,
} from './query/formal-table-contract'
export { DataSpaceRowPermission } from './query/formal-owner/model/row-permission'
export type { DataSpaceFieldAccess, DataSpaceMissingAuthPolicy } from './query/formal-owner/model/row-permission'
export { snapshotDataSpaceSaveActionOrder } from './query/formal-owner/save/save-order'
export type { DataSpaceSaveAction } from './query/formal-owner/save/save-order'
export { assertDataSpaceSaveSuccess, readDataSpaceSaveReceipt } from './query/formal-owner/save/save-result'
export type { DataSpaceSavePlan, DataSpaceSaveReceipt } from './query/formal-owner/save/save-result'
export { collectDataSpaceQueryPages, requireDataSpaceQueryPage } from './query/formal-owner/query/pagination'
export { failDataSpaceMutationWithoutEffect, requireDataSpaceMutationInput } from './query/formal-owner/save/save-guard'
export { parseDataSpaceValueFunction, parseOptionalDataSpaceValueFunction } from './query/formal-owner/query/value-function'
export { encodeDataSpaceQueryTree } from './query/formal-owner/query/query-tree'
export { captureDataSpaceViewQuery, encodeDataSpaceQueryOptions } from './query/formal-owner/query/query-options'
export { DataSpaceQueryTable } from './query/formal-owner/query/query-table'
export { DataSpaceRequestConfig } from './query/formal-owner/request/request-config'
export { DataSpaceQueryContext } from './query/formal-owner/query/query-context'
export { DataSpaceQueryNested } from './query/formal-owner/query/query-nested'
export { DataSpaceApiError, DataSpaceRequest, DataSpaceSaveUnconfirmedError } from './query/formal-owner/request/request'
export { DataSpaceQueryResource } from './query/formal-owner/query/query-resource'
export { DataSpaceQueryCache } from './query/formal-owner/query/query-cache'
export type { DataSpaceModelBindingOptions, DataSpaceModelReadAdapter } from './query/formal-owner/model/model-binding'
export { DataSpaceModelCommandNotDispatchedError } from './query/formal-owner/model/model-command-error'
export { DataSpaceSourceInput } from './query/formal-owner/request/source-input'
export { DataSpaceQueryAggregation } from './query/formal-owner/query/query-aggregation'
export { DataSpaceQueryGraph } from './query/formal-owner/query/query-graph'
export { DataSpaceRuntimeApi } from './query/formal-owner/request/runtime-api'
export {
  createFormalFieldProjection,
  resolveFormalFields,
  formalSourcePrimaryKey,
  resolveFormalReadProjection,
  resolveFormalNewRowFields,
  resolveFormalOutputFields,
  resolveFormalPrimaryKey,
  resolveFormalTableResource,
} from './query/formal-owner/model/formal-model'
export type {
  FormalReadProjection,
  FormalKeyBinding,
  FormalModelDescriptor,
  FormalModelField,
  DataSpaceSourceInputBinding,
} from './query/formal-owner/model/formal-model'
export { DataViewArrayQuery } from './query/data-view-array-query'
export { sortDataRowsByExpression } from './query/sort-expression'
export { DataViewLocalQuery } from './query/data-view-local-query'
export {
  bindDataSetCommandSubmit,
  bindDataSetReadonlyCommandQuery,
  dataSetCommandQueryResultFromLocalRows,
  ensureDataSetResourceView,
  ensureDataSetStaticInputTable,
  prepareDataSetReadonlyCommandQuery,
  submitDataSetCommand,
} from './data-set-command/data-set-command-view'
export type {
  BindCommandSubmitOptions,
  BindReadonlyCommandQueryOptions,
  DataSetCommandColumnSpec,
  DataSetCommandExecution,
  DataSetCommandRequestProof,
  DataSetCommandResourceIdentity,
  DataSetCommandRowsLoader,
  DataSetCommandPageLoader,
  DataSetCommandScopeGuard,
  DataSetReadonlyCommandBinding,
  EnsureDataSetResourceViewInput,
} from './data-set-command/data-set-command-view'
export { queryContextIdentity, sameQueryReplacementValue } from './data-view/data-view-query-replacement'
export { DataViewQueryCascadeInputs } from './strategies/cascade/query-cascade-inputs'
export { FormalTableRequestConfig } from './core/formal-table-request-config'
export type { DataViewFilterTree, DataViewFilterOperator, DataViewFilterJsonValue } from './query/filter/data-view-filter-contract'
export type {
  DataViewFilterField, DataViewFilterFunctionContext, DataViewFilterValueFunction,
  DataViewFilterFunctionField, DataViewFilterIssue, DataViewFilterValidationContext,
} from './query/filter/data-view-filter-contract'
export {
  getDataViewFilterFieldOperators, getDataViewFilterFunctionDefinitions, isUnaryDataViewFilterOperator,
} from './query/filter/data-view-filter-catalog'
export { isDataRow } from './core/data-row-guards'
export { DataFieldMember } from './core/data-field-member'
export { DataTreeField } from './core/tree-field'
export type {TreeFieldSelector} from './types'
export type { DataFieldMemberEdit, DataFieldMemberFormat, DataFieldMemberPath, DataFieldMemberRef } from './core/data-field-member'

export type { FieldRenderState, PermissionActionContext } from './script-types'

export { TreeManager } from './node-tree/tree-manager'
export { DataSetCrudTool } from './dataset/dataset-crud-tool'
export { DataSetCommandAttempt } from './data-set-command/data-set-command-attempt'
export {resolveDataSetCommandStatus, type DataSetCommandStatus} from './data-set-command/data-set-command-status'
export { DataViewFieldCascadeDefinition } from './strategies/cascade/field-cascade-definition'
export { DataViewSelectionValue } from './strategies/selection/data-view-selection-value'
export { parseRuntimeDataSetPlanFile } from './runtime-data-set-plan/parser'
export { compileRuntimeDataSetPlan } from './runtime-data-set-plan/compiler'
export { assertRuntimeDataSetPlanViewDefaults, buildRuntimeDataSetPlan, buildRuntimeDataSetPlanText, hashRuntimeDataSetPlanContent, stableRuntimeDataSetPlanText } from './runtime-data-set-plan/builder'
export type {BuildRuntimeDataSetPlanInput} from './runtime-data-set-plan/builder'
export type {
  CompileRuntimeDataSetPlanOptions,
  CompiledRuntimeDataSetPlan,
  RuntimeDataSetPlanModelResource,
} from './runtime-data-set-plan/compiler'
export type {
  RuntimeDataSetPlanDependency,
  RuntimeDataSetPlanDependencyEmptyValueMode,
  RuntimeDataSetPlanFile,
  RuntimeDataSetPlanInputParam,
  RuntimeDataSetPlanModel,
  RuntimeDataSetPlanModelField,
  RuntimeDataSetPlanPersistStatus,
  RuntimeDataSetPlanRelation,
  RuntimeDataSetPlanView,
  RuntimeDataSetPlanViewField,
  RuntimeDataSetPlanViewFieldDisplay,
} from './runtime-data-set-plan/types'

// ===== Node Tree（页面节点树模型，从 spark-project-model 迁入）=====

export {
  SPARK_NODE_STRUCT_KEYS,
  SPARK_PAGE_NODE_TYPE,
  SPARK_PAGE_ROOT_ID,
  SparkNodeTree,
  visitSparkNodeDataViewBindings,
  isSparkNode,
  normalizeSparkNode,
  getSparkNodeChildren,
  nodeId,
  nodeInputProp,
  nodeInputProps,
} from './node-tree'

export type {
  SparkNode,
  SparkNodeChildren,
  SparkNodeFindByTypeMatch,
  SparkNodeFindByTypeParams,
  SparkNodeFindByTypeResult,
  SparkNodeLocation,
  SparkNodeTreeChildrenParams,
  SparkNodeTreeLookupParams,
  SparkNodeAddResult,
  SparkNodeMoveResult,
  SparkNodeRemoveResult,
  SparkNodeReplaceResult,
  SparkNodeSetPropsResult,
  SparkNodeAddNodesResult,
  SparkNodeRemoveNodesResult,
  SparkNodeReplaceNodesResult,
  SparkNodeSetPropsBatchResult,
  SparkNodeTreeAddNodesParams,
  SparkNodeTreeAddParams,
  SparkNodeTreeMoveParams,
  SparkNodeTreeRemoveNodesParams,
  SparkNodeTreeRemoveParams,
  SparkNodeTreeReplaceNodesParams,
  SparkNodeTreeReplaceParams,
  SparkNodeTreeSetPropsParams,
  SparkNodeTreeReplaceNodesItem,
  SparkNodeTreeSetPropsBatchItem,
  SparkNodeTreeSetPropsBatchParams,
  SparkNodeTreeFromJsonOptions,
  SparkNodeTreeJsonInput,
  SparkNodeTreeMethodKey,
  SparkNodeTreeRootParams,
  SparkNodeTreeRuleJsonInput,
} from './node-tree'
export {
  commitDataSetSnapshot,
  createLocalStorageHistoryAdapter,
  formatPageDataSnapshot,
  getDataSetSnapshot,
  listDataSetSnapshots,
  resolveDataSetHistoryKey,
} from './dataset/dataset-history'
export type {
  DataSetCommitSnapshotOptions,
  DataSetHistorySnapshot,
  DataSetHistoryListOptions,
  DataSetHistoryScope,
  DataSetSnapshotSelector,
  DataSetHistoryStorageAdapter,
} from './dataset/dataset-history'

// ===== DataViewKey / DataMember 统一解析 =====

export {
  DataMember,
  isDataViewKey,
  readDataViewKey,
  parseDataViewKey,
  diagnoseDataViewKey,
  resolveDataViewKey,
  buildDataViewKey,
  resolveDataViewMember,
  diagnoseDataViewMember,
  resolveDataViewMemberBinding,
  getDataViewIdentity,
  resolveDataViewCapabilities,
} from './core/data-view-key'
export type {
  DataViewKey,
  DataViewKeyDescriptor,
  DataViewKeyDiagnostic,
  DataViewKeyDiagnosticStatus,
  DataViewMemberBinding,
  DataViewMemberDescriptor,
  DataViewMemberDiagnostic,
  DataViewMemberDiagnosticStatus,
  DataViewMemberInput,
  DataViewMemberValue,
  ResolvedDataViewCapabilities,
} from './core/data-view-key'

// ===== 核心类型 =====

export type {
  // 基础数据行 / 数据源契约
  DataRow,
  DataSource,
  DataViewEditingFieldChangeEvent,
  DataViewApplyEditingRowsResult,
  DataViewRefreshResult,
  DataSetSaveChangesOptions,
  DataSetSaveRecordOptions,
  DataSetSaveChangesResult,
  DataSetViewSaveOutcome,
  DataSetPhasedSaveResult,
  DataSetSaveJournal,
  DataSetSaveJournalPhase,
  DataSetSaveJournalView,
  DataSetSaveJournalReadOptions,
  DataSetSaveJournalReadResult,
  DataSetSaveRecoverableAction,
  DataSetSaveChangesViewResult,
  DataSetSaveChangesViewSelector,
  DataSetSaveChangesMode,
  DataSetSaveChangesConfig,
  DataSetSaveChangesTransactionConfig,
  DataSetSaveChangesTransactionOptions,
  DataSetTransactionOperation,
  DataSetTransactionRequest,
  DataSetTransactionResponse,
  DataSetTransactionOperationResult,
  DataSetContract,

  // DataSet 配置（createDataSet / fromJson 参数类型）
  DataSetMetadata,
  TableMetadata,
  DataColumn,
  ColumnType,
  DataResourceRelation,
  DataResourceRelationInput,
  DataResourceRelationFieldMapping,
  DataViewCascade,
  DataViewQueryCascade,
  DataViewCascadeInputBinding,
  DataViewFieldCascade,
  DataViewFieldCascadeAddress,
  DataViewFieldCascadeState,
  DataViewCascadeFilterBinding,
  DataViewCascadeSelector,
  TableResourceType,
  TableBusinessCategory,
  TableModelBinding,
  TableSemanticMetadata,
  CrudApi,
  CrudResultDetails,
  CrudSuccess,
  CrudFailure,
  CrudResult,
  HttpEndpoint,
  QueryParams,
  DataViewQueryChild,

  // 视图配置
  ViewMetadata,
  SortExpression,
  SortDirection,
  SortField,
  TreeConfig,
  TreePath,
  FlatTreeNode,
  NestedTreeNode,
  NestedTreeSearchResult,
  AggregateType,
  AggregateColumnConfig,

  // 提交模式
  CommitMode,

  // 事件订阅
  ViewChangeHandlers,

  // lowcode 后端最终权限快照
  DataPermissionSets,
  DataViewFieldProjection,
  DataViewQueryContext,
} from './types'

// ===== 枚举 & 权限渲染常量 =====

export {
  TABLE_RESOURCE_TYPE_RECOMMENDED_VALUES,
  TABLE_BUSINESS_CATEGORY_RECOMMENDED_VALUES,
  RequestState,
  FieldVisibility,
  ComponentLevel,
} from './types'

// ===== 列验证规则 =====

export { extractColumnRules, isColumnRequired } from './validation/column-validation'
export type { ColumnValidationRule, ValidationRuleType } from './validation/column-validation'

// ===== 事件发射器（spark-data 是 SSoT；spark-component 等下游 re-export） =====

export { createEventEmitter } from './core/event-emitter'
export {DataViewOptionCatalog, type DataViewOptionCatalogOptions, type DataViewOptionCatalogItem} from './query/data-view-option-catalog'
export type { SparkEventEmitter } from './types'

export {settleViewSave} from './dataset/settle-view-save'
