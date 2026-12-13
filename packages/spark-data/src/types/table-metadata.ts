/**
 * @module @spark-appworks/spark-data:types/table-metadata
 * 职责：声明表级资源绑定、列、视图和执行配置。
 * 边界：表描述不包含特定登录人的实时许可或本次编辑结果。
 * AI用途：检查正式模型身份与接口、保存配置的归属。
 */
import type { DataColumn, CrudApi, CrudOperationConfig, TableSemanticMetadata } from './column-and-table'
import type { ViewMetadata } from './view-and-query'

/**
 * 表级元数据（对应 DataTable 核）
 *
 * 表级关注点：表名、列定义、CRUD API、CRUD 配置和视图集合。
 * 以实体序列化结果 `DataTable.toJson()` 为准：
 * - 所有默认视图字段均必须进入 `views.default`
 * - 表级不再承载 `rows / autoCurrentFirst / autoSelectFirst / page / pageSize` 等视图字段
 */
export type TableMetadata = TableSemanticMetadata & {
  /** 表名 */
  tableName: string
  /** 列定义数组 */
  columns: DataColumn[]
  /**
   * CRUD API 配置。支持三种形式：
   * - 完整对象 `CrudApi`
   * - 字符串简写（RESTful 基础路径）：`"/api/users"` → 自动展开为完整 CRUD 端点
   * - `true`：从 tableName 按约定生成路径（`/api/${kebab-case(tableName)}`）
   */
  api?: CrudApi | string | boolean | undefined
  /** 表级 CRUD 配置（超时、重试、权限等） */
  crudConfig?: CrudOperationConfig | undefined
  /**
   * 视图集合；canonical 结构中必须包含 `default` 视图。
   * 视图级字段（rows, page, pageSize, filter, sort 等）全部下沉到 ViewMetadata。
   */
  views: {
    /** canonical default 视图；表序列化结构必须包含该视图 */
    default: ViewMetadata
  } & Record<string, ViewMetadata>}
