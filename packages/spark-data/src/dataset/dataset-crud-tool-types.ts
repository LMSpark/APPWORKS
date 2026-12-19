/**
 * @module @spark-appworks/spark-data:dataset-crud-tool-types
 * 职责：定义表、列、视图和级联维护方法的参数。
 * 边界：参数仅描述操作目标和选项，不能证明资源存在或调用人获权。
 * AI用途：选择维护操作所需的最小输入和引用范围。
 */
import type {
  AggregateColumnConfig,
  CrudApi,
  CrudOperationConfig,
  DataColumn,
  DataRow,
  ViewMetadata,
  DataResourceRelation,
  DataViewQueryCascade,
  DataViewCascade,
  DataViewCascadeSelector,
  TableSemanticMetadata,
  TableResourceType,
  TableBusinessCategory,
} from '../types'

/**
 * 创建数据表时的输入参数。
 */
export type DataSetCrudToolCreateTableOptions = TableSemanticMetadata & {
  /**
     * 表名。
     * 在同一个 DataSet 内必须唯一，后续所有表级 CRUD 都以它为入口。
     */
    tableName: string
    /**
     * 初始列定义。
     */
    columns: DataColumn[]
    /**
     * 可选的 CRUD API 配置。
     * 传入后，表及其视图可直接走远端 CRUD 能力。
     */
    api?: CrudApi | string | boolean
    /**
     * 可选的 CRUD 运行配置。
     */
    crudConfig?: CrudOperationConfig
    /**
     * 需要一起创建或初始化的视图配置。
     * 其中 default 视图不会新建，只会复用建表时自动创建的实例并应用配置。
     */
    views?: Record<string, ViewMetadata>}

/**
 * 字段更新项。
 */
export type DataSetCrudToolColumnUpdate = {
  /** 要更新的列名。 */
  columnName: string
  /** 要合并到列定义上的字段更新；不应包含 name 重命名。 */
  updates: Partial<DataColumn>
}

/**
 * 更新数据表时的输入参数。
 */
export type DataSetCrudToolUpdateTableOptions = {
  /**
   * 需要新增的列。
   * 内部统一走 DataTable.addColumns，保证 validator 与 DataView 列缓存同步刷新。
   */
  columnsToAdd?: DataColumn[]
  /**
   * 需要更新的列定义。
   */
  columnUpdates?: DataSetCrudToolColumnUpdate[]
  /**
   * 需要删除的列名列表。
   */
  columnsToRemove?: string[]
  /**
   * 新的 CRUD API 配置。
   */
  api?: CrudApi | string | boolean
  /**
   * 新的 CRUD 运行配置。
   * 传入 null 表示显式移除已有 crudConfig。
   */
  crudConfig?: CrudOperationConfig | null
  /**
   * 新的资源类型。
   * 传入 null 表示显式清空已有 resourceType。
   */
  resourceType?: TableResourceType | null
  /**
   * 新的资源 ID。
   * 传入 null 表示显式清空已有 resourceId。
   */
  resourceId?: string | null
  /**
   * 新的业务分类。
   * 传入 null 表示显式清空已有 businessCategory。
   */
  businessCategory?: TableBusinessCategory | null
  /**
   * default 视图需要替换的整批行数据。
   */
  defaultRows?: DataRow[]}

/**
 * 关系选择器。
 *
 * 默认可用 parentTable + childTable 定位；当同一父子表之间存在多条关系时，
 * 需要继续提供 parentField / childField 做字段级消歧。
 */
export type ResourceRelationSelector = {
  /** 父表表名。 */
  parentTable: string
  /** 子表表名。 */
  childTable: string
  /** 稳定关系 ID；存在多条同端点关系时用于精确定位。 */
  relationId?: string
  /** 父表关联字段；同一父子表存在多条关系时用于消歧。 */
  parentField?: string
  /** 子表关联字段；同一父子表存在多条关系时用于消歧。 */
  childField?: string}

/** 表名参数对象。 */
export type DataSetCrudToolTableNameParams = {
  /** 表名。 */
  tableName: string
}

/** 外部快照替换选项。 */
export type DataSetCrudToolReplaceFromJsonOptions = {
  /** 是否将替换结果写入历史栈，默认 true。 */
  commitHistory?: boolean
}

/** 表字段定位参数。 */
export type DataSetCrudToolColumnSelectorParams = DataSetCrudToolTableNameParams & {
  /** 列名。 */
  columnName: string
}

/** 新增字段参数。 */
export type DataSetCrudToolCreateColumnParams = DataSetCrudToolTableNameParams & {
  /** 新列定义。 */
  column: DataColumn
}

/** 更新字段参数。 */
export type DataSetCrudToolUpdateColumnParams = DataSetCrudToolColumnSelectorParams & {
  /** 要合并到现有列定义上的更新内容。 */
  updates: Partial<DataColumn>
}

/** 重命名字段参数。 */
export type DataSetCrudToolRenameColumnParams = DataSetCrudToolColumnSelectorParams & {
  /** 新列名。 */
  newColumnName: string
}

/** 更新表参数。 */
export type DataSetCrudToolUpdateTableParams = DataSetCrudToolTableNameParams & DataSetCrudToolUpdateTableOptions

/** 重命名表参数。 */
export type DataSetCrudToolRenameTableParams = DataSetCrudToolTableNameParams & {
  /** 新表名。 */
  newTableName: string
}

/** 视图定位参数。 */
export type DataSetCrudToolViewSelectorParams = DataSetCrudToolTableNameParams & {
  /** 视图 ID；省略时使用 default 视图。 */
  viewId?: string
}

/** 创建视图参数。 */
export type DataSetCrudToolCreateViewParams = DataSetCrudToolTableNameParams & {
  /** 新视图 ID。 */
  viewId: string
  /** 可选视图配置。 */
  config?: ViewMetadata
}

/** 更新视图参数。 */
export type DataSetCrudToolUpdateViewParams = DataSetCrudToolViewSelectorParams & {
  /** 要合并到视图配置上的更新内容。 */
  updates: Partial<ViewMetadata>
}

/** 删除视图参数。 */
export type DataSetCrudToolDeleteViewParams = DataSetCrudToolTableNameParams & {
  /** 要删除的视图 ID。 */
  viewId: string
}

/** 聚合配置定位参数。 */
export type DataSetCrudToolAggregateSelectorParams = DataSetCrudToolViewSelectorParams & {
  /** 聚合配置 key，即 aggregateResult 的输出字段名。 */
  key: string
}

/** 新增聚合参数。 */
export type DataSetCrudToolAddAggregateParams = DataSetCrudToolAggregateSelectorParams & {
  /** 聚合列配置。 */
  config: AggregateColumnConfig
}

/** 更新聚合参数。 */
export type DataSetCrudToolUpdateAggregateParams = DataSetCrudToolAggregateSelectorParams & {
  /** 要合并到聚合配置上的更新内容。 */
  updates: Partial<AggregateColumnConfig>
}

/** 设置计算表达式参数。 */
export type DataSetCrudToolSetComputeExpressionParams = DataSetCrudToolColumnSelectorParams & {
  /** 新计算表达式。 */
  expression: string
}

/** 行定位参数。 */
export type DataSetCrudToolRowSelectorParams = DataSetCrudToolViewSelectorParams & {
  /** 行主键值。 */
  id: string | number
}

/** 新增行参数。 */
export type DataSetCrudToolCreateRowParams = DataSetCrudToolViewSelectorParams & {
  /** 新行数据。 */
  data: Partial<DataRow>
}

/** 批量新增行参数。 */
export type DataSetCrudToolCreateRowsParams = DataSetCrudToolViewSelectorParams & {
  /** 待新增的行数据列表。 */
  items: Array<Partial<DataRow>>
}

/** 更新行参数。 */
export type DataSetCrudToolUpdateRowParams = DataSetCrudToolRowSelectorParams & {
  /** 要合并到目标行上的字段更新。 */
  data: Partial<DataRow>
}

/** 批量更新行的单条输入。 */
export type DataSetCrudToolUpdateRowsItem = {
  /** 目标行主键值。 */
  id: string | number
  /** 要合并到目标行上的字段更新。 */
  data: Partial<DataRow>
}

/** 批量更新行参数。 */
export type DataSetCrudToolUpdateRowsParams = DataSetCrudToolViewSelectorParams & {
  /** 待更新的行列表。 */
  items: DataSetCrudToolUpdateRowsItem[]
}

/** 批量删除行参数。 */
export type DataSetCrudToolDeleteRowsParams = DataSetCrudToolViewSelectorParams & {
  /** 待删除行的主键值列表。 */
  ids: Array<string | number>
}

/** 更新表关系参数。 */
export type DataSetCrudToolUpdateResourceRelationParams = {
  /** 用于定位原关系的选择器。 */
  selector: ResourceRelationSelector
  /** 要合并到关系定义上的更新内容。 */
  updates: Partial<DataResourceRelation>
}

/** 创建 DataView 输入级联参数。 */
export type DataSetCrudToolCreateCascadeParams = {
  /** 新 DataView 输入级联定义。 */
  cascade: DataViewCascade
}

/** 更新 DataView 输入级联参数。 */
export type DataSetCrudToolUpdateCascadeParams = DataViewCascadeSelector & {
  /** 要合并到级联定义上的更新内容。 */
  updates: Partial<DataViewCascade>
}

/** 按查询级联来源和目标筛选定义的可选条件。 */
export type DataSetCrudToolCascadeFilter = Partial<Pick<DataViewQueryCascade, 'parentTable' | 'childTable'>> & {
  /** 按查询级联或字段级联筛选配置。 */
  kind?: DataViewCascade['kind']
}