/**
 * @module @spark-appworks/spark-data:types/request-state-and-dataset-meta
 * 职责：描述数据集的布局和场景元数据。
 * 边界：持久化配置不代表已经装配的运行实例或当前查询结果。
 * AI用途：检查场景定义如何声明模型、视图和保存配置。
 */
import type { TableMetadata } from './table-metadata'
import type { DataResourceRelation, DataViewCascade } from './resource-relation-and-cascade'
import type { DataSetSaveChangesConfig } from './dataset-save-and-journal'

// ═══════════════════════════════════════════════════════
// 12. 数据集元数据
//
// DataSetMetadata 是 DataSet 的序列化形状（对应 DataSet.toJson() 输出）。
// 顶层只承载数据集自身字段；表的默认视图数据继续下沉到 tables.*.views.default。
// ═══════════════════════════════════════════════════════

/**
 * DataSet 级布局元数据。
 *
 * 该结构不参与运行时数据计算，仅用于设计器/编辑器恢复画布布局。
 */
export type DataSetLayoutMetadata = {
  /** 表名 -> 画布位置 */
  tablePositions?: Record<string, { x: number; y: number }>
  /** 正式模型ID -> 设计画布位置；与表绑定及命名视图无关，不参与运行查询。 */
  modelPositions?: Record<string, { x: number; y: number }>
  /** 未绑定模型的设计节点，键为局部唯一ID；仅保存标题和位置，不构成DataTable或查询/保存目标。 */
  unboundNodes?: Record<string, {label: string; x: number; y: number}>
  /** 尚未配置为模型关系的设计连线；端点是正式模型ID或unboundNodes局部ID。只承载布局意图，不参与查询、级联或数据提交。 */
  unboundEdges?: Record<string, {source: string; target: string}>
}

/**
 * 数据集元数据（对应 DataSet.toJson() 输出）
 *
 * 顶层只承载数据集自身字段；表的默认视图数据必须继续下沉到 `tables.*.views.default`。
 */
export type DataSetMetadata = {
  /**
   * Schema 格式版本（用于未来迁移兼容）。
   * 当前 canonical 结构为 2：`tables -> views -> default`。
   */
  schemaVersion?: number
  /** 数据集名称 */
  dataSetName: string
  /** SPARK 场景身份（页面绑定的 formKey）；未绑定场景的本地数据集不声明 */
  scenarioId?: string
  /** 表集合（表名 -> 表元数据） */
  tables: Record<string, TableMetadata>

  /** 数据资源关系 — 以完整过滤表达式声明 DataTable 所对应资源间的稳定关系 */
  resourceRelations?: DataResourceRelation[]
  /** DataView 输入级联 — 显式声明运行时输入图；不从 resourceRelations 自动推导 */
  viewCascades?: DataViewCascade[]
  /** 数据集快照版本，与 schemaVersion 含义不同；本身不提供后端数据写入的乐观锁。 */
  version?: number
  /** 页面 ID */
  pageId?: string
  /** DataSet.saveChanges 的默认提交策略 */
  saveChanges?: DataSetSaveChangesConfig
  /** 可选的设计器布局信息（如画布坐标） */
  layout?: DataSetLayoutMetadata}
