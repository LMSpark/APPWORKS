/**
 * @module @/platform-adapters/api:platform/data-space/data-space
 * 职责：保留后端资源类型及关系记录合同，供正式元数据读取与存储适配使用。
 * 边界：页面模型、列与视图归SPARK data；此处不建立另一套可编辑模型实体。
 * AI用途：核对持久化资源类型及关系记录如何交给正式元数据适配器。
 */
/** 数据资源 wire 类型；仅 table/view 可在设计态解析稳定目录身份。 */
export type DataSpaceResourceType = 'table' | 'view' | 'dictionary' | 'interface' | 'platform-interface' | 'json' | 'file'

/** 目录可解析的物理资源子集。 */
export type DataSpaceDatabaseResourceType = Extract<DataSpaceResourceType, 'table' | 'view'>

/** lowcode Base_DataModel_Relation 的只读原始合同。 */
export type LowcodeModelRelationRecord = Readonly<{
  /** 追溯本条关系对应的来源标识。 */
  sourceRelationId: string
  /** 定位目标数据空间，独立于页面运行实例。 */
  dataSpaceId: string
  /** 关系中提供关联值的父模型标识。 */
  parentModelId: string
  /** 关系中接收匹配条件的子模型标识。 */
  childModelId: string
  /** 父模型绑定的资源名称。 */
  parentResourceName: string
  /** 子模型绑定的资源名称。 */
  childResourceName: string
  /** 按服务记录保存的完整关系过滤条件。 */
  filterExpression: string
  /** 说明父子资源的依赖类型。 */
  dependencyType: string
  /** 声明删除父项时是否联动子项。 */
  cascadeDelete: boolean
}>
