/**
 * @module @spark-appworks/spark-data:types
 * 职责：定义数据行、模型绑定、表与视图元数据、资源关系、输入级联和保存协议。
 * 边界：保持框架和后端无关，查询输入与私有权限保存上下文分离，不承载页面调用生命周期。
 * AI用途：确认数据配置与运行消费的边界，以及单场景多视图的序列化形状。
 */
/**
 * @packageDocumentation
 * SPARK 数据空间类型定义 —— 数据模型、视图、权限、过滤/排序、关系、树的唯一类型源。
 *
 * 类型分组（按数据从底层结构到顶层数据集的消费流顺序）：
 * ┌──────────────────────────────────────────────────────────────┐
 * │ 1. 基础数据行 / 事件发射器   DataRow, SparkEventEmitter        │
 * │ 2. 列类型系统               ColumnType, ColumnTypeMap, DataColumn │
 * │ 3. 表语义元数据             TableResourceType, TableBusinessCategory │
 * │ 4. 权限快照                DataPermissionSnapshot                  │
 * │ 5. 树 API 端点             TreeApi, HttpEndpoint                 │
 * │ 6. 表级元数据              TableMetadata, CrudApi                │
 * │ 7. 过滤 & 排序             DataViewFilterTree, SortExpression      │
 * │ 8. 视图级元数据            ViewMetadata, AggregateType           │
 * │ 9. 树结构配置             TreeConfig, 树节点类型                 │
 * │ 10. 资源关系 & 视图级联    DataResourceRelation, DataViewCascade       │
 * │ 11. 请求状态 & 提交模式     RequestState, CommitMode             │
 * │ 12. 数据集元数据           DataSetMetadata, DataSetLayoutMetadata │
 * │ 13. 数据源契约             DataSource, ViewChangeHandlers         │
 * │ 14. 数据集合同             DataSetContract                       │
 * │ 15. 保存 & 事务类型        DataSetSaveChanges* 系列              │
 * │ 16. CRUD 服务类型          CrudResult, QueryParams, BatchResult, CrudOperationConfig │
 * └──────────────────────────────────────────────────────────────┘
 */

export type { SparkEventEmitter, DataRow, DataPermissionSets } from './types/foundation'
export type { ColumnType, ColumnTypeMap, InferColumnValue, ComputedColumnFn, DataColumnOptionSource, DataColumnOptionsView, DataColumnValueFunction, DataColumn, TableResourceType, TableBusinessCategory, TableModelBinding, TableSemanticMetadata, HttpEndpoint, TreeApi, CrudApi, RetrieveRecordOptions, CrudOperationConfig } from './types/column-and-table'
export type { TableMetadata } from './types/table-metadata'
export type { SortDirection, SortField, SortExpression, AggregateType, AggregateResultRow, AggregateColumnConfig, DataViewFieldProjection, DataViewQueryContext, DataViewFilterLookupConfig, ViewMetadata, CrudResultDetails, CrudSuccess, CrudFailure, CrudResult, DataViewRefreshResult, DataViewQueryChild, QueryParams, BatchResult } from './types/view-and-query'
export type { TreeFieldSelector, TreeConfig, FlatTreeNode, NestedTreeNode, TreePath, NestedTreeSearchResult } from './types/tree'
export type { DataResourceRelationFieldMapping, DataResourceRelation, DataResourceRelationInput, DataViewCascadeFilterBinding, DataViewCascadeInputBinding, DataViewQueryCascade, DataViewFieldCascade, DataViewCascade, DataViewFieldCascadeAddress, DataViewFieldCascadeState, DataViewCascadeSelector } from './types/resource-relation-and-cascade'
export type { CommitMode } from './types/request-state'
export type { DataSetLayoutMetadata, DataSetMetadata } from './types/request-state-and-dataset-meta'
export type { DataSetAppServices, DataSource, DataViewEditingFieldChangeEvent, DataViewApplyEditingRowsResult, ViewChangeHandlers, DataSetContract } from './types/request-and-data-source'
export type { DataSetSaveChangesViewSelector, DataSetSaveChangesMode, DataSetTransactionOperation, DataSetTransactionRequest, DataSetTransactionOperationResult, DataSetTransactionResponse, DataSetSaveChangesTransactionConfig, DataSetSaveChangesTransactionOptions, DataSetSaveChangesConfig, DataSetSaveChangesOptions, DataSetSaveCompletionHandler, DataSetDiscardAndReloadOptions, DataSetPhasedSaveResult, DataSetSaveJournalView, DataSetSaveJournalPhase, DataSetSaveRecoverableAction, DataSetSaveJournal, DataSetSaveJournalReadOptions, DataSetSaveJournalReadResult, DataSetSaveChangesViewResult, DataSetSaveChangesResult, DataSetViewSaveOutcome } from './types/dataset-save-and-journal'
export type { DataSetSaveRecordOptions } from './types/dataset-save-and-journal'
export { TABLE_RESOURCE_TYPE_RECOMMENDED_VALUES, TABLE_BUSINESS_CATEGORY_RECOMMENDED_VALUES, FieldVisibility, ComponentLevel } from './types/column-and-table'
export { RequestState } from './types/request-state'
