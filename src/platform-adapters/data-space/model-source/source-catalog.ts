/**
 * @module app:lowcode/data-space/model-source/source-catalog
 * 职责：七类正式来源的输出字段合同及当前候选取值。
 * 边界：只消费正式DataView和当次字段权限，不查询、不缓存候选、不保存定义。
 * AI用途：来源选择器以配置绑定真实字段，确认后交原owner精确重读。
 */
import {RequestState, type DataSet, type DataView, type DataRow} from '@spark-appworks/spark-data'
import {visible} from './model-source-shared'
/** 区分表、视图、两类接口、字典和 JSON 等来源的目录配置。 */
export type PageDataSpaceModelSourceType = 'table' | 'dict' | 'interface' | 'platformApi' | 'json' | 'logicView' | 'databaseView'
/** 选中来源的正式身份、显示字段和可选平台接口路由说明。 */
export type PageDataSpaceModelSource = Readonly<{
  /** 区分该来源采用的模型或字段类型。 */
  type: PageDataSpaceModelSourceType;
    /** 在本次元数据查询中定位目标记录的键。 */
    id: string;
    /** 在当前设计范围内识别模型、字段或来源的名称。 */
    name: string;
    /** 用于说明模型或字段用途的描述。 */
    description: string
  /** 目标来源所在数据库的标识。 */
  dbid: string;
    /** 数据库在来源目录中的名称。 */
    databaseName: string;
    /** 定位提供当前来源的服务或驱动。 */
    providerId: string
  /** 目标接口所采用的路由声明。 */
  routeSpec?: unknown
  /** 从接口结果中取得输出记录的路径。 */
  outputPath?: string
}>
/** 按来源类型筛选目录，页码从一开始，单页最多一百项。 */
export type PageDataSpaceModelSourceQuery = Readonly<{
  /** 区分该来源采用的模型或字段类型。 */
  type: PageDataSpaceModelSourceType;
    /** 限定来源目录的检索范围。 */
    keyword?: string;
    /** 用于说明模型或字段用途的描述。 */
    description?: string
  /** 数据库在来源目录中的名称。 */
  databaseName?: string;
    /** 当前检索的页码。 */
    page?: number;
    /** 每次从目录请求的记录数。 */
    pageSize?: number
}>
/** 待建模型的字段投影，区分输入参数、输出列与主键标记。 */
export type PageDataSpaceModelSourceField = Readonly<{
  /** 区分该来源采用的模型或字段类型。 */
  type: 'dataModel' | 'inputParams';
    /** 来源模型声明的字段名称。 */
    Name: string;
    /** 用于说明模型或字段用途的描述。 */
    description: string;
    /** 正式记录使用的字段类型。 */
    FieldType: string
  /** 标记来源字段是否参与主键。 */
  IsPKey: number;
    /** 控制字段是否进入输出结果。 */
    IsOutput: number;
    /** 字段在输出中使用的别名。 */
    AsName: string;
    /** 声明字段如何从来源取值。 */
    ValueFun: string
  /** 字段的计算或投影表达式。 */
  Expression: string;
    /** 来源记录中保留的智能新增约束。 */
    allowAIAdd: number;
    /** 字段采用的排序方向。 */
    OrderType: string;
    /** 指定多字段排序的优先次序。 */
    Order: number;
    /** 字段参与分组的配置值。 */
    Group: number
}>
/** 复核成功后供模型设计使用的来源快照、模型配置与字段定义。 */
export type PageDataSpaceModelSourcePrepared = Readonly<{
  /** 为本次映射提供原始字段的来源。 */
  source: PageDataSpaceModelSource
  /** 本次字段或来源操作所属的模型记录。 */
  model: Readonly<{ Type: string; MetaName: string; description: string; DbId: string; DbName: string;
    JoinType: string; ForeignKeyFields: string; JoinFilter: string; PId: string }>
  /** 本次设计引用的模型字段及其约束。 */
  fields: readonly PageDataSpaceModelSourceField[]
  /** 仅供发布复核的正式来源成员身份，不写入待建模型字段。 */
  memberKeys?: ReadonlyArray<readonly [kind: 'dataModel'|'inputParams', name: string, id: string]>
}>
/** 在原元数据空间查询候选并复核选中项，使用方负责后续提交。 */
export type PageDataSpaceModelSourceReader = Readonly<{
  /** 按给定模型与条件读取来源记录。 */
  query(input: PageDataSpaceModelSourceQuery, dataSet: DataSet): Promise<Readonly<{rows: readonly PageDataSpaceModelSource[]; total: number}>>
  /** 模型创建沿既有字符串缺省；逻辑视图及工作流输入定义可显式保留未发布的类型。两者均不把隐藏/脱敏值当默认值。 */
  prepare(source: PageDataSpaceModelSource, dataSet: DataSet, options?:Readonly<{missingInputType?:'string-default'|'preserve';purpose?:'operation-target';includeMemberKeys?:boolean}>): Promise<PageDataSpaceModelSourcePrepared>
}>
/** 正式来源的输出字段映射，不重新定义来源模型。 */
type SourceConfig = Readonly<{
  /** 正式模型名称。 */
  metaName: string
  /** 来源类型显示名。 */
  label: string
  /** 来源名称输出字段。 */
  name: string
  /** 说明输出字段；未声明时不提供说明筛选。 */
  description?: string
  /** 数据库身份输出字段。 */
  dbid?: string
  /** 数据库显示名输出字段。 */
  databaseName?: string
  /** 接口提供方身份输出字段。 */
  providerId?: string
}>
const sourceConfigs: Record<PageDataSpaceModelSourceType, SourceConfig> = {
  table: { metaName: 'View_TblList', label: '数据库表', name: 'tblname', description: 'tbldesc', dbid: 'dbid', databaseName: 'DbName' },
  dict: { metaName: '_Base_DictType', label: '字典', name: 'TypeName', description: 'functiondesc' },
  interface: { metaName: 'Base_DataServiceInterface', label: '接口', name: 'Name', description: 'Desc', providerId: 'ProviderID' },
  platformApi: { metaName: 'base_platform_api_resource', label: '平台接口', name: 'display_name', description: 'description', databaseName: 'module_code' },
  json: { metaName: 'Base_JsonData', label: 'JSON', name: 'name' },
  logicView: { metaName: 'Base_DataViewList', label: '视图', name: 'name' },
  databaseView: { metaName: 'View_ViewList', label: '数据库视图', name: 'vewname', description: 'vewdesc', dbid: 'dbid', databaseName: 'DbName' },
}


/** 正式来源合同目录，与精确读取共用。 */
export class LowcodeDataSpaceSourceCatalog {
  /** 来源类型目录；控件值保持正式枚举。 */
  static readonly types = Object.freeze(([
    'table', 'dict', 'interface', 'json', 'logicView', 'databaseView',
  ] satisfies readonly PageDataSpaceModelSourceType[]).map(value => ({
    value,
    label: sourceConfigs[value].label,
  })))
  /** 校验来源类型并返回既有模型字段映射。 */
  static config(type: PageDataSpaceModelSourceType): SourceConfig {
    const value = Object.hasOwn(sourceConfigs, type) ? sourceConfigs[type] : undefined
    if (!value) throw new Error('模型来源类型不受支持')
    return value
  }
  /** 当前查询行转换为来源身份；隐藏的必要字段明确拒绝。 */
  static source(type: PageDataSpaceModelSourceType, context: DataView,
  row: DataRow): PageDataSpaceModelSource {
  const spec = this.config(type)
  const id = visible({context, row, fieldName: 'rowid'})
  const name = visible({context, row, fieldName: spec.name})
  if (!id || !name) throw new Error('模型来源缺少稳定身份或名称')
  const dbid = spec.dbid ? visible({context, row, fieldName: spec.dbid}) : ''
  const databaseName = spec.databaseName ? visible({context, row, fieldName: spec.databaseName}) : ''
  const providerId = spec.providerId ? visible({context, row, fieldName: spec.providerId}) : ''
  return Object.freeze({ type, id, name, description: spec.description ? visible({context, row, fieldName: spec.description, optionalPresentation: true}) : '',
    dbid, databaseName, providerId })
}

  /** 以列表的唯一选择值确认来源，不以指针行取代选择；不复用旧查询或隐藏身份。 */
  static selected(type: PageDataSpaceModelSourceType, view: DataView): PageDataSpaceModelSource {
    if (view.destroyed || view.dataSet?.destroyed || view.requestState !== RequestState.Loaded
      || view.dataTable?.modelBinding?.modelName !== this.config(type).metaName
      || view.dataTable.getView(view.viewId) !== view) throw new Error('来源候选已失效，请重新选择')
    const values = view.getSelectedValues(), row = view.selectedRows[0]
    if (values.length !== 1 || !row) throw new Error('请在来源列表选择一个模型')
    return this.source(type, view, row)
  }
}
