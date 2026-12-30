/**
 * @module @/platform-adapters/api:platform/data-space/design/data-space-design-api
 * 职责：读取场景正式模型与关系，提供元数据的纯解析和投影。
 * 边界：活动设计读取使用原元数据SparkData.DataView，初始化读取复用runtime query；不执行设计写入。
 * AI用途：装配场景视图或创建草稿时核对真实模型 Name、输出字段和关系归属。
 */
import type { HttpClientBase } from '@spark-appworks/spark-utils'
import * as SparkData from '@spark-appworks/spark-data'
import {captureApplicationDictionaryQuery} from '../../resources/structured-config/dictionary/application-query'
import { DataSpaceInputParameters, type InputParameterRowAdapter } from './data-space-input-parameters.js'

import { LowcodeApiError } from '../../../core/lowcode-api-error.js'
import {DataSpaceModelNotFoundError} from './data-space-model-not-found-error.js'
import type { LowcodeModelRelationRecord } from '../data-space.js'
import { parseNativeDataSpaceResourceType } from '../data-space-resource-type-wire.js'

/** 设计态 GetData 固定 FormKey；与权限/目录等设计读共用，变更须全链路回归。 */
export const DATA_SPACE_DESIGN_FORM_KEY = '8D1AB14DD8277F3E7017CD38F77B09FD'

const DATA_SPACE_TABLE = 'Base_DataSet'
const MODEL_TABLE = 'Base_DataModel'
const FIELD_TABLE = 'Base_DataModel_Field'
const RELATION_TABLE = 'Base_DataModel_Relation'
const RELATION_DEPENDENCY_DICTIONARY = '数据关系依赖'

/** 正式元数据查询的消费行；保留字段原值，不包含可由调用方替换的查询凭据。 */
type DataSpaceFormalRow = Readonly<Record<string, unknown>>
/** 按服务实际返回的类型字段限制主键绑定，动态行仍须核验物理登记。 */
type ModelSourceLabel<Row extends DataSpaceFormalRow> = Row extends {Type: infer Label} ? Label : Row['type']
/** designScenarioId 查询元数据，dataSpaceId 校验模型归属；二者不从菜单或请求应用推导。 */
type DataSpaceFormalReadInput = Readonly<{
  /** 为设计查询提供正式定义的场景。 */
  designScenarioId: string
  /** 定位目标数据空间，独立于页面运行实例。 */
  dataSpaceId: string
  /** 装配查询视图所用的正式模型名。 */
  metaName: string
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
}>
/** name 是正式字段 Name，canonicalName 是输出别名；type 是原 FieldType，未知时保持空值。
 * computed 仅表示 ValueFun 派生输出；Expression 是脱敏规则ID，原值保留在raw，不产生计算或写入权限。
 */
/** 正式模型输出合同；来源名与查询模型 Name 分离，primaryKey 空字符串表示无键只读。 */
type DataSpaceFormalTableResource = Readonly<{
  /** 标识来源对象的资源种类。 */
  resourceType: SparkData.TableResourceType;
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId: string
}>
/** 按物理表发现本空间已登记的模型。 */
type TableModelInput = Omit<DataSpaceFormalReadInput, 'metaName'> & Readonly<{
  /** 正式表来源名，仅用于元数据发现，不用作请求的模型名。 */
  sourceName: string
}>
/** 单场景模型目录或关系读取身份；调用方 guard 与请求 scope 共同拒绝迟到结果。 */
type DataSpaceFormalScenarioReadInput = Omit<DataSpaceFormalReadInput, 'metaName'>
/** 同一空间中明确命名的正式模型集合；空集合不查询，返回顺序按名称排序。 */
type DataSpaceFormalBatchReadInput = DataSpaceFormalScenarioReadInput & Readonly<{
  /** 已绑定模型的注册Name集合，去重后查询，不按来源名或表别名匹配。 */
  metaNames: readonly string[]
}>
/** 正式场景标识与名称等定义字段，供元数据投影使用。 */
type DataSpaceFormalSpaceDefinition = Readonly<{
  /** 定位目标数据空间，独立于页面运行实例。 */
  dataSpaceId: string;
    /** 服务登记并用于定位对象的名称。 */
    name: string
  }>
/** 正式关系消费合同；过滤由唯一 codec 解码，视图和字段引用由场景装配验证。 */
type DataSpaceFormalRelation = Omit<LowcodeModelRelationRecord, 'filterExpression'> & Readonly<{
  /** 按服务记录保存的完整关系过滤条件。 */
  filterExpression: SparkData.DataViewFilter
}>
/** 注入既有 HTTP、共享 query/save owner 与实时应用登录 scope，不另造身份来源。 */
type DataSpaceDesignApiOptions = Readonly<{
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http: HttpClientBase
  /** 将服务合同装配到数据表的运行能力。 */
  runtime: SparkData.DataSpaceRuntimeApi
  /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
  readScope: () => SparkData.DataSpaceRequestScope
}>
type DataSpaceFormalQueryCommand = Readonly<{
  designScenarioId: string
  metaName: string
  filter: SparkData.DataViewFilter
  assertCurrent: () => void
  metadata?: SparkData.DataSet | undefined
}>
type FormalQueryResult = Parameters<NonNullable<SparkData.DataView['validateQueryResult']>>[0]
type FormalQueryOptions = Pick<SparkData.DataSpaceQueryOptions, 'filter' | 'sort' | 'page' | 'allPages'> & Readonly<{fields?: readonly string[]}>

function formalText(row: DataSpaceFormalRow, keys: readonly string[]): string {
  for (const key of keys) {
    if (typeof row[key] === 'boolean') continue
    const value = text(row[key])
    if (value) return value
  }
  return ''
}

type PhysicalKey = Readonly<{
  /** 此次目录和模型共同确认的库，不从设计草稿或上级节点推导。 */
  databaseId: string
  /** View_TblList 的正式行键，不是数据库、模型或企业标识。 */
  tableId: string
  /** 来源明确标记的非租户主键字段名。 */
  name: string
}>

/** 仅核本次用于绑定的列。别名大小写沿用服务原列名核权，说明等未使用列不参与放行。 */
function requireEvidence(result: FormalQueryResult, table: string, columns: readonly string[]): void {
  for (const row of result.rows) {
    if (Object.keys(row).some(field => columns.includes(field.toLowerCase()) && result.readFieldAccess(row, field) !== 'visible')) {
      throw new LowcodeApiError(0, `${table} 正式绑定存在不可读取或脱敏字段`)
    }
  }
}

/** 服务登记键可有大小写差异，不能用普通 id、结构值或冲突的第二列补足。 */
function formalIdentity(row: DataSpaceFormalRow, column: string): string {
  const label = column === 'dbid' ? '来源数据库 ID' : `正式绑定 ${column}`
  let identity: string | undefined
  for (const key of Object.keys(row)) {
    if (key.toLowerCase() !== column) continue
    const raw = row[key]
    if (typeof raw !== 'string' && !Number.isSafeInteger(raw)) throw new LowcodeApiError(0, `${label} 无效`)
    const value = String(raw).trim()
    if (!value || (identity !== undefined && identity !== value)) throw new LowcodeApiError(0, `${label} 缺失或冲突`)
    identity = value
  }
  return requiredText(identity, label)
}

function formalRowId(row: DataSpaceFormalRow): string {
  return formalIdentity(row, 'rowid')
}

function physicalPrimaryFlag(row: DataSpaceFormalRow): boolean {
  const flags = Object.keys(row).filter(key => key.toLowerCase() === 'ispkey').map(key => {
    const value = row[key]
    if (value === 1 || value === '1' || value === true) return true
    if (value === 0 || value === '0' || value === false) return false
    throw new LowcodeApiError(0, '数据库表来源主键标记无效')
  })
  const flag = flags[0]
  if (flag === undefined || flags.some(value => value !== flag)) throw new LowcodeApiError(0, '数据库表来源主键标记缺失或冲突')
  return flag
}

function formalComputedValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false
  if (typeof value !== 'string') return true
  try { const parsed: unknown = JSON.parse(value); return parsed !== null && parsed !== '' } catch { return Boolean(value.trim()) }
}

function formalAllowAIAdd(row: DataSpaceFormalRow): boolean {
  const value = row['allowAIAdd']
  if (value === undefined || value === null) return false
  if (value === 1 || value === '1') return true
  if (value === 0 || value === '0') return false
  throw new LowcodeApiError(0, '正式字段 allowAIAdd 仅接受 0 或 1')
}

function formalDatabaseTable(row: DataSpaceFormalRow): boolean {
  return ['数据库表', '表', 'table'].includes(formalText(row, ['Type', 'type']))
}

// 服务端总把系统行键投影为小写 rowid（row_id AS rowid），未起别名的 ROWID 字段按实际输出名消费。
function formalOutputName(name: string): string {
  return name.toLowerCase() === 'rowid' ? 'rowid' : name
}

function formalField(row: DataSpaceFormalRow, binding: SparkData.FormalKeyBinding): SparkData.FormalModelField {
  const name = requiredText(formalText(row, ['Name', 'name']), '正式字段 Name')
  const order = Number(row['Order'] ?? row['order'])
  return Object.freeze({ id: requiredText(formalRowId(row), '正式字段 ID'),
    modelId: formalText(row, ['dataModelId', 'DataModelId', 'datamodelid']), name,
    canonicalName: formalText(row, ['AsName', 'asName', 'asname']) || formalOutputName(name),
    type: formalText(row, ['FieldType', 'fieldType', 'fieldtype']),
    primaryKey: binding.kind === 'source' ? name === binding.name : binary(row['IsPKey'] ?? row['isPKey']),
    description: formalText(row, ['description', 'Description']),
    output: binary(row['IsOutput'] ?? row['isOutput']),
    computed: formalComputedValue(row['ValueFun'] ?? row['valueFun']),
    order: Number.isSafeInteger(order) && order >= 0 ? order : 0,
    orderType: formalText(row, ['OrderType', 'orderType', 'ordertype']), allowAIAdd: formalAllowAIAdd(row), raw: row })
}

function projectFormalModel(row: DataSpaceFormalRow, fieldRows: readonly DataSpaceFormalRow[], binding: SparkData.FormalKeyBinding): SparkData.FormalModelDescriptor {
  const id = requiredText(formalRowId(row), '正式模型 ID')
  const metaName = requiredText(formalText(row, ['Name', 'name']), '正式模型 Name')
  const fields = Object.freeze(fieldRows.map(field => formalField(field, binding)))
  const declarations = Object.keys(row).filter(key => key.toLowerCase() === 'primarykeyfields')
    .map(key => row[key] ?? '')
  const declared = declarations[0] ?? ''
  if (typeof declared !== 'string' || declarations.some(value => value !== declared)) {
    throw new LowcodeApiError(0, '模型主键声明无效或冲突')
  }
  const sourceType = formalText(row, ['Type', 'type'])
  const primaryKey = SparkData.resolveFormalPrimaryKey({metaName, sourceType, fields}, declared, binding)
  return Object.freeze({ id, metaName, name: metaName,
    sourceName: requiredText(formalText(row, ['MetaName', 'metaName', 'metaname']), '正式模型来源名'),
    sourceId: formalText(row, ['DbId', 'dbId', 'DBID', 'dbid', 'PId', 'pid']),
    sourceType, primaryKey,
    businessMain: binary(row['IsBusinessMain'] ?? row['isBusinessMain']), fields, raw: row })
}

function text(value: unknown): string {
  return value === undefined || value === null ? '' : String(value).trim()
}

function requiredText(value: unknown, name: string): string {
  const normalized = text(value)
  if (!normalized) throw new LowcodeApiError(0, `${name} 不能为空`)
  return normalized
}

function binary(value: unknown): boolean {
  return value === true || Number(value) === 1
}

function serializedText(value: unknown): string {
  if (value === undefined || value === null) return ''
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function isDictionaryScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

function relationDependencyOptions(rows: readonly DataSpaceFormalRow[]): ReadonlyArray<Readonly<{ label: string; value: string }>> {
  const orders = rows.map(row => {
    const raw = row['ordIdx']
    if (raw === undefined || raw === null || raw === '') return undefined
    const order = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(order)) throw new LowcodeApiError(0, '数据关系依赖字典 ordIdx 不是有效数值')
    return order
  })
  const orderedRows = orders.some(order => order === undefined) ? rows
    : rows.map((row, index) => ({ row, order: orders[index], index }))
      .sort((left, right) => (left.order ?? 0) - (right.order ?? 0) || left.index - right.index)
      .map(item => item.row)
  return Object.freeze(orderedRows.map((row, index) => {
    const rawLabel = row['label'] ?? row['txt'] ?? row['Label'] ?? row['Text'] ?? row['name'] ?? row['Name']
    const rawValue = row['value'] ?? row['val'] ?? row['Value'] ?? row['code'] ?? row['Code']
    if (!isDictionaryScalar(rawLabel)) throw new LowcodeApiError(0, `数据关系依赖字典第 ${index + 1} 项 label 不是标量`)
    if (!isDictionaryScalar(rawValue)) throw new LowcodeApiError(0, `数据关系依赖字典第 ${index + 1} 项 value 不是标量`)
    const label = String(rawLabel).trim()
    if (!label) throw new LowcodeApiError(0, `数据关系依赖字典第 ${index + 1} 项缺少 label`)
    if (String(rawValue).trim() === '') {
      throw new LowcodeApiError(0, `数据关系依赖字典第 ${index + 1} 项缺少 value`)
    }
    return Object.freeze({ label, value: String(rawValue) })
  }))
}

function dataSpaceRelation(row: DataSpaceFormalRow): LowcodeModelRelationRecord {
  return {
    sourceRelationId: requiredText(formalRowId(row), 'relation rowid'),
    dataSpaceId: requiredText(formalText(row, ['dataSetId', 'DataSetId', 'datasetid']), 'relation dataSetId'),
    parentModelId: requiredText(formalText(row, ['parentModId', 'ParentModId', 'parentmodid']), 'relation parentModId'),
    childModelId: requiredText(formalText(row, ['childModId', 'ChildModId', 'childmodid']), 'relation childModId'),
    parentResourceName: requiredText(formalText(row, ['parentTable', 'ParentTable', 'parenttable']), 'relation parentTable'),
    childResourceName: requiredText(formalText(row, ['childTable', 'ChildTable', 'childtable']), 'relation childTable'),
    filterExpression: serializedText(row['filter'] ?? row['Filter']),
    dependencyType: formalText(row, ['depType', 'DepType', 'deptype', 'dependencyType']),
    cascadeDelete: binary(row['cascadeDel'] ?? row['cascadeDelete']),
  }
}

/** 正式元数据读取与纯解析门面；设计编辑、取消及提交由绑定的SparkData.DataView/DataSet承接。 */
export class DataSpaceDesignApi {
  private readonly http: HttpClientBase
  private readonly runtime: SparkData.DataSpaceRuntimeApi
  private readonly readScope: () => SparkData.DataSpaceRequestScope

  /** 读取空间声明原文的副本；editable 校验编辑结构，不解析调用值或系统值。 */
  public static readInputParameters(input: Readonly<{value: unknown; editable?: boolean}>): Array<Record<string, unknown>> {
    return DataSpaceInputParameters.read(input.value, input.editable)
  }

  /** 对原声明校验拟保存内容；changed=false 时保留原文，不自动迁移引用或派发保存。 */
  public static prepareInputParameters(input: Readonly<{value: unknown; original: unknown}>): {items: Array<Record<string, unknown>>; changed: boolean} {
    return DataSpaceInputParameters.prepare(input.value, input.original)
  }

  /** 参数对象数组的纯行编辑兼容；标准组件绑定原inputParams，适配不执行查询或保存。 */
  public static inputParameterRowAdapter(): InputParameterRowAdapter {
    return DataSpaceInputParameters.rowAdapter()
  }

  /** 绑定宿主请求与共享运行 owner；正式读取校验 scope，不建立第二套设计写入口。 */
  public constructor(options: DataSpaceDesignApiOptions) {
    this.http = options.http
    this.runtime = options.runtime
    this.readScope = options.readScope
  }

  /** Decodes the stored SPARK wire filter for structured model metadata editing. */
  public static parseFilter(serialized: string | null | undefined): SparkData.DataViewFilter | undefined {
    return SparkData.DataViewFilterCodec.parseStored(serialized)
  }

  /** Encodes a structured model filter using the established SPARK wire contract. */
  public static serializeFilter(filter: SparkData.DataViewFilter | undefined): string {
    return SparkData.DataViewFilterCodec.serializeStored(filter)
  }

  /** Parses one serialized model-field ValueFun object without a filter wire envelope. */
  public static parseValueFunction(serialized: string | null | undefined): SparkData.DataViewFilterValueFunction | undefined {
    if (serialized === null || serialized === undefined) return undefined
    const normalized = serialized.trim()
    if (normalized === '' || normalized === '""' || normalized === 'null') return undefined
    return SparkData.parseDataSpaceValueFunction(normalized, 'ValueFun')
  }

  /** Resolves consumable output columns while preserving the complete formal field list. */
  public static resolveOutputFields(model: SparkData.FormalModelDescriptor): readonly SparkData.FormalModelField[] {
    return SparkData.resolveFormalOutputFields(model)
  }

  /** 完整模型字段归属DataTable.columns；输出开关不删除模型结构，等价重复只合并投影、不改正式记录。 */
  public static resolveFields(model: SparkData.FormalModelDescriptor): readonly SparkData.FormalModelField[] {
    return SparkData.resolveFormalFields(model)
  }

  /**
   * 解析本视图声明的完整普通新行输入范围；只验证正式结构，不授予新增或正式读取权限。
   * 范围使用规范字段名，不能包含主键、计算/系统字段或映射到同一来源的重复输入。
   * @param model 原查询owner读取的完整正式模型。
   * @param names 当前视图明确声明的完整新行输入名；空数组表示不接受普通输入。
   * @returns 与输入顺序一致的正式字段，引用同一模型定义，不生成字段或模型副本。
   */
  public static resolveNewRowFields(model: SparkData.FormalModelDescriptor, names: readonly string[]): readonly SparkData.FormalModelField[] {
    return SparkData.resolveFormalNewRowFields(model, names)
  }

  /**
   * 从正式模型派生原生字段投影；不持久化、不复制字段真源，也不授予读取或写入权限。
   * @param model 已读取的正式定义；包括非输出字段，防止全不输出时空投影退回全列。
   * @returns 可用于缺省DataView的独立投影；显式视图配置保持优先，查询覆盖值不改模型定义。
   */
  public static createFieldProjection(model: SparkData.FormalModelDescriptor): SparkData.DataViewFieldProjection[] {
    return SparkData.createFormalFieldProjection(model)
  }

  /**
   * 将已读取的正式元记录投影为模型；与readModel使用同一主键及输出验证。
   * @param row 正式模型记录或显式拟保存的定义，不代表已获得查询权限。
   * @param fields 所属模型的完整dataModel字段记录，不包含来源入参。
   * @param binding 明确主键由正式来源提供还是由模型字段决定。数据库表必须指定来源字段。
   * @returns 校验后的定义投影；不读取、不保存，也不授予数据权限。
   */
  public static projectModel<const Row extends DataSpaceFormalRow>(
    row: Row, fields: readonly DataSpaceFormalRow[], binding: SparkData.FormalKeyBinding<ModelSourceLabel<NoInfer<Row>>>,
  ): SparkData.FormalModelDescriptor {
    const model = projectFormalModel(row, fields, binding)
    this.resolveOutputFields(model)
    return model
  }

  /** 编辑现有定义时延用已核对的原字段名，不能从新的输出别名或编辑草稿猜键。 */
  public static keyBinding(model: SparkData.FormalModelDescriptor): SparkData.FormalKeyBinding {
    if (this.resolveTableResource(model).resourceType !== 'database-table') return {kind:'model'}
    const fields = SparkData.resolveFormalOutputFields(model)
    return {kind:'source',name:this.resolveSourcePrimaryKey(fields)}
  }

  /** 精确来源目录的远端业务主键；企业隔离键保留原标志但不作为业务行身份，不修改输入。 */
  public static resolveSourcePrimaryKey(fields: ReadonlyArray<Readonly<{name: string; primaryKey: boolean}>>): string {
    const key = SparkData.formalSourcePrimaryKey(fields)
    if (!key) throw new LowcodeApiError(0, '正式来源必须有且仅有一个非租户主键')
    return key
  }

  /** 正式来源名与原标签构成原生表资源语义，不替代查询模型绑定或来源调度身份。 */
  public static resolveTableResource(model: Pick<SparkData.FormalModelDescriptor, 'sourceType' | 'sourceName'>): DataSpaceFormalTableResource {
    if (typeof model.sourceName !== 'string' || !model.sourceName.trim()) {
      throw new LowcodeApiError(0, '正式模型来源名不能为空')
    }
    return Object.freeze({resourceType: parseNativeDataSpaceResourceType(model.sourceType), resourceId: model.sourceName})
  }

  /** 仅读取正式空间名称，不扩展模型、目录或输入参数。 */
  public async readSpaceDefinition(input: DataSpaceFormalScenarioReadInput, metadata?: SparkData.DataSet): Promise<DataSpaceFormalSpaceDefinition> {
    const designScenarioId = requiredText(input.designScenarioId, 'designScenarioId')
    const dataSpaceId = requiredText(input.dataSpaceId, 'dataSpaceId')
    const scope = this.readScope().token
    const assertCurrent = () => {
      input.assertCurrent?.()
      if (this.readScope().token !== scope) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 正式空间读取身份已失效')
    }
    assertCurrent()
    const result = await this.readFormalQuery({designScenarioId, metaName: DATA_SPACE_TABLE, assertCurrent, metadata}, {
      filter: SparkData.DataViewFilter.condition({ field: 'rowid', operator: 'eq', value: dataSpaceId }),
      fields: ['rowid', 'Name'], page: { index: 1, size: 2 },
    }, queryResult => queryResult)
    assertCurrent()
    const row = result.rows[0]
    if (!result.countReported || result.total !== 1 || result.rows.length !== 1 || row?.['rowid'] !== dataSpaceId
      || typeof row['Name'] !== 'string' || !row['Name'].trim()
      || result.readFieldAccess(row, 'rowid') !== 'visible' || result.readFieldAccess(row, 'Name') !== 'visible') {
      throw new LowcodeApiError(0, `正式数据空间名称必须唯一且可读: ${dataSpaceId}`)
    }
    assertCurrent()
    return Object.freeze({ dataSpaceId, name: row['Name'] })
  }

  /** 以真实场景模型目录发现 Name，再复用正式单模型读取；不借物理 catalog 猜测字段。 */
  public async readModels(input: DataSpaceFormalScenarioReadInput): Promise<readonly SparkData.FormalModelDescriptor[]> {
    const designScenarioId = requiredText(input.designScenarioId, 'designScenarioId')
    const dataSpaceId = requiredText(input.dataSpaceId, 'dataSpaceId')
    const scope = this.readScope().token
    const assertCurrent = () => {
      input.assertCurrent?.()
      if (this.readScope().token !== scope) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 正式模型列表读取身份已失效')
    }
    const rows = await this.readFormalRows({ designScenarioId, metaName: MODEL_TABLE, assertCurrent,
      filter: SparkData.DataViewFilter.condition({ field: 'dataSetId', operator: 'eq', value: dataSpaceId }) }, ['rowid','datasetid','name'])
    if (rows.some(row => formalText(row, ['dataSetId', 'DataSetId', 'datasetid']) !== dataSpaceId)) {
      throw new LowcodeApiError(0, `正式数据空间模型列表归属不一致: ${dataSpaceId}`)
    }
    const names = rows.map(row => requiredText(formalText(row, ['Name', 'name']), '正式模型 Name'))
    if (new Set(names).size !== names.length) throw new LowcodeApiError(0, '正式数据空间模型 Name 不能重复')
    const models: SparkData.FormalModelDescriptor[] = []
    for (let index = 0; index < names.length; index++) {
      const metaName = names[index]
      const row = rows[index]
      if (!metaName || !row) throw new LowcodeApiError(0, '正式模型列表身份缺失')
      const model = await this.readModel({ designScenarioId, dataSpaceId, metaName, assertCurrent })
      if (model.id !== formalRowId(row)) throw new LowcodeApiError(0, `正式模型列表读回身份改变: ${metaName}`)
      models.push(model)
    }
    assertCurrent()
    return Object.freeze(models)
  }

  /**
   * 仅读取明确选择的正式模型；完整字段与来源主键验证通过后交付，不查询全物理目录。
   * @param input 元空间身份、目标空间及正式模型名；调用方守卫拒绝过期结果。
   * @param metadata 活动设计必须提供当前元数据SparkData.DataSet；复用其查询视图并在读取后释放，不覆盖工作区草稿。仅装配前引导可省略。
   */
  public async readModel(input: DataSpaceFormalReadInput, metadata?: SparkData.DataSet): Promise<SparkData.FormalModelDescriptor> {
    return this.readUniqueModel(input,'Name',metadata)
  }

  /** 按已知物理表查当前空间唯一登记，使用返回的模型键和别名。无登记或重名不能改走物理直查。 */
  public async readTableModel(input: TableModelInput): Promise<SparkData.FormalModelDescriptor & Readonly<{sourceTableId: string}>> {
    const model = await this.readUniqueModel({...input,metaName:input.sourceName},'MetaName')
    if (!model.sourceTableId) throw new LowcodeApiError(0, '缺少已核实的物理表登记')
    return Object.freeze({...model,sourceTableId:model.sourceTableId})
  }

  private async readUniqueModel(input: DataSpaceFormalReadInput, field: 'Name' | 'MetaName', metadata?: SparkData.DataSet) {
    const designScenarioId = requiredText(input.designScenarioId, 'designScenarioId')
    const dataSpaceId = requiredText(input.dataSpaceId, 'dataSpaceId')
    const lookup = requiredText(input.metaName, field)
    const scope = this.readScope().token
    const assertCurrent = () => {
      input.assertCurrent?.()
      if (this.readScope().token !== scope) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 正式模型读取身份已失效')
      if (metadata && (metadata.destroyed || metadata.scenarioId !== designScenarioId)) throw new Error('正式模型元数据视图所属空间已失效')
    }
    assertCurrent()
    const model = await this.readFormalQuery({designScenarioId, metaName: MODEL_TABLE, assertCurrent, metadata}, {
      filter: SparkData.DataViewFilter.group({ logic: 'and', filters: [
        { field: 'dataSetId', operator: 'eq', value: dataSpaceId }, { field, operator: 'eq', value: lookup },
      ] }), page: { index: 1, size: 2 },
    }, result => {
      const models = result.rows, row = models[0]
      if (result.total === 0 && models.length === 0) throw new DataSpaceModelNotFoundError(dataSpaceId, lookup)
      if (result.total !== models.length || models.length !== 1 || !row || !formalRowId(row)
        || formalText(row, ['dataSetId', 'DataSetId', 'datasetid']) !== dataSpaceId
        || (field === 'Name' ? formalText(row, ['Name', 'name']) : formalText(row, ['MetaName','metaName','metaname'])) !== lookup
        || !formalText(row, ['MetaName', 'metaName', 'metaname'])) {
        throw new LowcodeApiError(0, `正式数据空间模型必须唯一且属于当前数据空间: ${lookup}`)
      }
      if (Object.keys(row).some(column => result.readFieldAccess(row, column) !== 'visible')) {
        throw new LowcodeApiError(0, `${MODEL_TABLE} 正式定义存在不可读取或脱敏字段`)
      }
      return row
    })
    if (field === 'MetaName' && parseNativeDataSpaceResourceType(formalText(model,['Type','type'])) !== 'database-table') {
      throw new LowcodeApiError(0, '当前登记并非数据库表')
    }
    const metaName = requiredText(formalText(model,['Name','name']), '正式模型 Name')
    const modelId = formalRowId(model)
    return this.readFormalModelDetails({
      input: {designScenarioId, dataSpaceId, metaName, assertCurrent, metadata},
      model,
      fieldsPromise: this.readFormalRows({ designScenarioId, metaName: FIELD_TABLE, assertCurrent, metadata,
        filter: SparkData.DataViewFilter.group({ logic: 'and', filters: [
          { field: 'dataSetId', operator: 'eq', value: dataSpaceId },
          { field: 'dataModelId', operator: 'eq', value: modelId }, { field: 'type', operator: 'eq', value: 'dataModel' },
        ] }) }, true),
      sourceKeys: this.readFormalSourceKeys({designScenarioId, assertCurrent, metadata}, [model]),
    })
  }

  /** 批量读取一个空间的指定模型及完整字段；来源按数据库/表名精确集合读取，共用主键校验，不缓存完成结果。 */
  public async readModelBatch(input: DataSpaceFormalBatchReadInput, metadata?: SparkData.DataSet): Promise<readonly SparkData.FormalModelDescriptor[]> {
    const designScenarioId = requiredText(input.designScenarioId, 'designScenarioId')
    const dataSpaceId = requiredText(input.dataSpaceId, 'dataSpaceId')
    const names = [...new Set(input.metaNames.map(name => requiredText(name, 'metaName')))].sort()
    const scope = this.readScope().token
    const assertCurrent = () => {
      input.assertCurrent?.()
      if (this.readScope().token !== scope) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 正式模型批量读取身份已失效')
    }
    assertCurrent()
    if (!names.length) return Object.freeze([])
    const rows = await this.readFormalRows({designScenarioId, metaName: MODEL_TABLE, assertCurrent, metadata,
      filter: SparkData.DataViewFilter.group({logic: 'and', filters: [
        {field: 'dataSetId', operator: 'eq', value: dataSpaceId}, {field: 'Name', operator: 'in', value: names},
      ]})}, true)
    const byName = new Map(rows.map(row => [formalText(row, ['Name', 'name']), row]))
    if (rows.length !== names.length || byName.size !== rows.length || names.some(name => !byName.has(name))
      || rows.some(row => formalText(row, ['dataSetId', 'DataSetId', 'datasetid']) !== dataSpaceId
        || !formalText(row, ['MetaName', 'metaName', 'metaname']))) {
      throw new LowcodeApiError(0, '正式模型集合不完整、身份重复或空间归属不一致')
    }
    const orderedModels = names.map(metaName => {
      const model = byName.get(metaName)
      if (!model) throw new LowcodeApiError(0, `正式模型未返回: ${metaName}`)
      return {metaName, model}
    })
    const ids = rows.map(formalRowId).sort()
    const modelIds = new Set(ids)
    const fields = this.readFormalRows({designScenarioId, metaName: FIELD_TABLE, assertCurrent, metadata,
      filter: SparkData.DataViewFilter.group({logic: 'and', filters: [
        {field: 'dataSetId', operator: 'eq', value: dataSpaceId}, {field: 'dataModelId', operator: 'in', value: ids},
        {field: 'type', operator: 'eq', value: 'dataModel'},
      ]})}, true).then(fieldRows => {
      if (fieldRows.some(row => formalText(row, ['dataSetId', 'DataSetId', 'datasetid']) !== dataSpaceId
        || !modelIds.has(formalText(row, ['dataModelId', 'DataModelId', 'datamodelid']))
        || formalText(row, ['type', 'Type']) !== 'dataModel')) {
        throw new LowcodeApiError(0, '正式模型字段集合归属或类型不一致')
      }
      return fieldRows
    })
    const sourceKeys = this.readFormalSourceKeys({designScenarioId, assertCurrent, metadata}, orderedModels.map(({model}) => model))
    const outcomes = await Promise.allSettled(orderedModels.map(({metaName, model}) => {
      return this.readFormalModelDetails({
        input: {designScenarioId, dataSpaceId, metaName, assertCurrent, metadata},
        model,
        fieldsPromise: fields.then(fieldRows => fieldRows.filter(row => formalText(row, ['dataModelId', 'DataModelId', 'datamodelid']) === formalRowId(model))),
        sourceKeys,
      })
    }))
    assertCurrent()
    return Object.freeze(outcomes.map(outcome => {
      if (outcome.status === 'rejected') throw outcome.reason
      return outcome.value
    }))
  }

  /** 单模型和批量读取共用来源主键验证、字段投影及接口/逻辑视图入参读取。 */
  private async readFormalModelDetails(details: Readonly<{
    input: DataSpaceFormalReadInput & Readonly<{metadata?: SparkData.DataSet | undefined}>
    model: DataSpaceFormalRow
    fieldsPromise: Promise<readonly DataSpaceFormalRow[]>
    sourceKeys: Promise<ReadonlyMap<string, PhysicalKey>>
  }>): Promise<SparkData.FormalModelDescriptor> {
    const {input, model, fieldsPromise, sourceKeys} = details
    const {designScenarioId, dataSpaceId, metaName, metadata} = input
    const assertCurrent = () => input.assertCurrent?.()
    const modelId = formalRowId(model)
    // Both reads depend on the verified model identity, not on one another.
    const [fieldResult, sourceResult] = await Promise.allSettled([
      fieldsPromise,
      sourceKeys,
    ])
    assertCurrent()
    if (fieldResult.status === 'rejected') throw fieldResult.reason
    if (sourceResult.status === 'rejected') throw sourceResult.reason
    const fields = fieldResult.value
    const source = sourceResult.value.get(modelId)
    if (fields.some(field => formalText(field, ['dataSetId', 'DataSetId', 'datasetid']) !== dataSpaceId
      || formalText(field, ['dataModelId', 'DataModelId', 'datamodelid']) !== modelId
      || formalText(field, ['type', 'Type']) !== 'dataModel')) {
      throw new LowcodeApiError(0, `正式数据空间模型字段归属或类型不一致: ${metaName}`)
    }
    const formal = projectFormalModel(model, fields, source ? {kind:'source',name:source.name} : {kind:'model'})
    if (source) return Object.freeze({...formal, sourceId: source.databaseId, sourceTableId: source.tableId})
    const nativeResourceType = DataSpaceDesignApi.resolveTableResource(formal).resourceType
    if (nativeResourceType !== 'third-party-api' && nativeResourceType !== 'logical-view') return formal
    const sourceInputBindings = await this.readSourceInputBindings({designScenarioId, dataSpaceId, modelId, assertCurrent, metadata})
    assertCurrent()
    return sourceInputBindings.length ? Object.freeze({...formal, sourceInputBindings}) : formal
  }

  /** 来源入参的正式记录只读入口；按真实查询权限校验，不投影成模型输出列。 */
  private async readSourceInputBindings(input: Readonly<{
    designScenarioId: string; dataSpaceId: string; modelId: string; assertCurrent: () => void; metadata?: SparkData.DataSet | undefined
  }>): Promise<readonly SparkData.DataSpaceSourceInputBinding[]> {
    input.assertCurrent()
    const fields = ['rowid', 'dataSetId', 'dataModelId', 'type', 'Name', 'ValueFun']
    return this.readFormalQuery({...input, metaName: FIELD_TABLE}, {
      fields, filter: SparkData.DataViewFilter.group({logic: 'and', filters: [
        {field: 'dataSetId', operator: 'eq', value: input.dataSpaceId},
        {field: 'dataModelId', operator: 'eq', value: input.modelId},
        {field: 'type', operator: 'eq', value: 'inputParams'},
      ]}), sort: [{field: 'rowid', direction: 'asc'}], allPages: true, page: {index: 1, size: 500},
    }, context => {
      if (!context.countReported || context.rows.length !== context.total) throw new LowcodeApiError(0, '来源入参记录未完整读取')
      const ids = new Set<string>()
      const names = new Set<string>()
      const bindings = context.rows.map(row => {
        if (fields.some(field => !Object.hasOwn(row, field) || context.readFieldAccess(row, field) !== 'visible')) {
          throw new LowcodeApiError(0, '来源入参身份和取值配置必须完整且可读')
        }
        if (row['dataSetId'] !== input.dataSpaceId || row['dataModelId'] !== input.modelId || row['type'] !== 'inputParams') {
          throw new LowcodeApiError(0, '来源入参归属或类型不一致')
        }
        const id = requiredText(row['rowid'], '来源入参 ID')
        const name = requiredText(row['Name'], '来源入参 Name')
        if (ids.has(id) || names.has(name)) throw new LowcodeApiError(0, '来源入参 ID 或名称重复')
        ids.add(id); names.add(name)
        const valueFunction = DataSpaceDesignApi.parseValueFunction(serializedText(row['ValueFun']))
        return Object.freeze({id, name, ...(valueFunction === undefined ? {} : {valueFunction})})
      })
      return Object.freeze(bindings)
    })
  }

  /**
   * 将正式关系行解码为来源合同；HTTP读取和元空间DataView消费共用此映射。
   * @param rows 已由调用方核定归属、完整性和数据权限的正式行；不执行查询或推导前端级联。
   * @returns 保留来源身份、资源端点、完整过滤及删除配置的只读关系。
   * @throws 正式行损坏、过滤未配置或损坏时，报告空间与关系身份并拒绝整批，不跳过或修写原记录。
   */
  public static decodeRelations(rows: readonly DataSpaceFormalRow[]): readonly DataSpaceFormalRelation[] {
    return Object.freeze(rows.map(row => {
      try {
        const relation = dataSpaceRelation(row)
        if (!relation.filterExpression.trim()) throw new LowcodeApiError(0, '关系未配置过滤定义，无法装配为查询关系')
        return Object.freeze({...relation, filterExpression: SparkData.DataViewFilterCodec.decode(relation.filterExpression)})
      } catch (error) {
        const space = formalText(row, ['dataSetId', 'DataSetId', 'datasetid']) || '未知空间'
        const relationId = formalRowId(row) || '缺少rowid'
        throw new LowcodeApiError(error instanceof LowcodeApiError ? error.code : 0,
          `正式关系 ${relationId}（空间 ${space}）解码失败: ${error instanceof Error ? error.message : String(error)}`)
      }
    }))
  }

  /** 完整读取单场景关系；过滤经唯一 codec 保留完整树，模型与视图引用由场景装配核对。 */
  public async readRelations(input: DataSpaceFormalScenarioReadInput, metadata?: SparkData.DataSet): Promise<readonly DataSpaceFormalRelation[]> {
    const designScenarioId = requiredText(input.designScenarioId, 'designScenarioId')
    const dataSpaceId = requiredText(input.dataSpaceId, 'dataSpaceId')
    const scope = this.readScope().token
    const assertCurrent = () => {
      input.assertCurrent?.()
      if (this.readScope().token !== scope) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 正式关系读取身份已失效')
    }
    const rows = await this.readFormalRows({ designScenarioId, metaName: RELATION_TABLE, assertCurrent, metadata,
      filter: SparkData.DataViewFilter.condition({ field: 'dataSetId', operator: 'eq', value: dataSpaceId }) })
    if (rows.some(row => formalText(row, ['dataSetId', 'DataSetId', 'datasetid']) !== dataSpaceId)) {
      throw new LowcodeApiError(0, `正式数据空间关系归属不一致: ${dataSpaceId}`)
    }
    const relations = DataSpaceDesignApi.decodeRelations(rows)
    assertCurrent()
    return relations
  }

  /** 读取应用级关系依赖字典；该资源不是场景注册模型，不携带 scenarioId。 */
  public async readRelationDependencyOptions(): Promise<ReadonlyArray<Readonly<{ label: string; value: string }>>> {
    const rows = await captureApplicationDictionaryQuery({http: this.http, readScope: this.readScope, name: RELATION_DEPENDENCY_DICTIONARY}).readRows()
    if (rows.length === 0) throw new LowcodeApiError(0, `数据关系依赖字典 ${RELATION_DEPENDENCY_DICTIONARY} 为空`)
    return relationDependencyOptions(rows)
  }

  private async readFormalRows(command: DataSpaceFormalQueryCommand, requireReadable: boolean | readonly string[] = false): Promise<readonly DataSpaceFormalRow[]> {
    command.assertCurrent()
    return this.readFormalQuery(command, {
      filter: command.filter, sort: [{ field: 'rowid', direction: 'asc' }],
      allPages: true, page: { index: 1, size: 500 },
    }, result => {
      const rows = result.rows
      if (typeof requireReadable !== 'boolean') requireEvidence(result, command.metaName, requireReadable)
      if (requireReadable === true && rows.some(row => Object.keys(row).some(field => result.readFieldAccess(row, field) !== 'visible'))) {
        throw new LowcodeApiError(0, `${command.metaName} 正式定义存在不可读取或脱敏字段`)
      }
      const ids = rows.map(row => requiredText(formalRowId(row), `${command.metaName} 正式记录 ID`))
      if (new Set(ids).size !== ids.length) throw new LowcodeApiError(0, `${command.metaName} 正式记录 ID 不能重复`)
      return rows
    })
  }

  /** 本次模型集合的来源主键；同一来源共读，不缓存结果，也不把不同数据库的同名表合并。 */
  private async readFormalSourceKeys(command: Pick<DataSpaceFormalQueryCommand, 'designScenarioId' | 'assertCurrent' | 'metadata'>,
    models: readonly DataSpaceFormalRow[]): Promise<ReadonlyMap<string, PhysicalKey>> {
    command.assertCurrent()
    const sources = new Map<string, {databaseId: string; name: string; modelIds: string[]}>()
    for (const model of models) {
      if (!formalDatabaseTable(model)) continue
      const name = formalIdentity(model, 'metaname')
      const databaseId = formalIdentity(model, 'dbid')
      const identity = JSON.stringify([databaseId, name])
      const source = sources.get(identity) ?? {databaseId, name, modelIds: []}
      source.modelIds.push(formalRowId(model)); sources.set(identity, source)
    }
    const keys = new Map<string, PhysicalKey>()
    const filters = [...sources.values()].map(source => SparkData.DataViewFilter.group({logic: 'and', filters: [
      {field: 'tblname', operator: 'eq', value: source.name}, {field: 'dbid', operator: 'eq', value: source.databaseId},
    ]}))
    const firstFilter = filters[0]
    if (!firstFilter) return keys
    const registration = ['rowid','dbid','tblname']
    let rows: readonly DataSpaceFormalRow[]
    if (filters.length === 1) {
      rows = await this.readFormalQuery({...command, metaName: 'View_TblList'}, {
        filter: firstFilter, page: {index: 1, size: 2},
      }, result => {
        if (result.total !== result.rows.length || result.rows.length !== 1) {
          throw new LowcodeApiError(0, '数据库表来源不唯一或归属不一致，无法读取正式主键')
        }
        requireEvidence(result, 'View_TblList', registration)
        return result.rows
      })
    } else {
      rows = await this.readFormalRows({...command, metaName: 'View_TblList',
        filter: SparkData.DataViewFilter.group({logic: 'or', filters: filters.map(filter => filter.toJSON())})}, registration)
    }
    const sourceIds = new Map<string, string>(), seen = new Set<string>()
    for (const row of rows) {
      const identity = JSON.stringify([formalIdentity(row, 'dbid'), formalIdentity(row, 'tblname')])
      const id = formalRowId(row)
      if (!id || !sources.has(identity) || seen.has(identity) || sourceIds.has(id)) {
        throw new LowcodeApiError(0, '数据库表来源不唯一或归属不一致，无法读取正式主键')
      }
      seen.add(identity); sourceIds.set(id, identity)
    }
    if (seen.size !== sources.size) throw new LowcodeApiError(0, '数据库表来源不完整，无法读取正式主键')
    const ids = [...sourceIds.keys()].sort()
    const firstId = ids[0]
    if (!firstId) throw new LowcodeApiError(0, '数据库表来源缺少正式记录 ID')
    const fields = await this.readFormalRows({...command, metaName: 'Base_TblField',
      filter: SparkData.DataViewFilter.condition({field: 'tblid', operator: ids.length === 1 ? 'eq' : 'in', value: ids.length === 1 ? firstId : ids})},
    ['rowid','tblid','enname','ispkey'])
    const bySource = new Map<string, Array<{name: string; primaryKey: boolean}>>()
    for (const field of fields) {
      const id = formalIdentity(field, 'tblid')
      if (!sourceIds.has(id)) throw new LowcodeApiError(0, '数据库表来源字段归属不一致')
      const name = formalIdentity(field, 'enname')
      const candidates = bySource.get(id) ?? []
      candidates.push({name, primaryKey: physicalPrimaryFlag(field)}); bySource.set(id, candidates)
    }
    for (const [id, identity] of sourceIds) {
      const key = DataSpaceDesignApi.resolveSourcePrimaryKey(bySource.get(id) ?? [])
      const source = sources.get(identity)
      if (!source) throw new LowcodeApiError(0, '数据库表来源登记缺失')
      for (const modelId of source.modelIds) keys.set(modelId, {name:key, tableId:id, databaseId:source.databaseId})
    }
    return keys
  }

  /** 在原查询接纳边界消费权限与行，不把查询凭据或临时视图交给业务调用方。 */
  private async readFormalQuery<T>(command: Omit<DataSpaceFormalQueryCommand, 'filter'>,
    options: FormalQueryOptions, consume: (result: FormalQueryResult) => T): Promise<T> {
    command.assertCurrent()
    const dataSet = command.metadata
    if (!dataSet) {
      const result = await this.runtime.query({scenarioId: command.designScenarioId, metaName: command.metaName}, options)
      command.assertCurrent()
      return consume(result)
    }
    const tables = Object.values(dataSet.tables).filter(table => table.modelBinding?.modelName === command.metaName)
    const table = tables.length === 1 ? tables[0] : undefined, source = table?.getView('default')
    if (!source || !table) throw new Error(`正式模型元数据查询视图不可用: ${command.metaName}`)
    const assertView = (view: SparkData.DataView) => {
      command.assertCurrent()
      if (dataSet.destroyed || dataSet.scenarioId !== command.designScenarioId || source.destroyed
        || dataSet.getTable(table.tableName) !== table || table.getView('default') !== source
        || table.modelBinding?.modelName !== command.metaName || view.destroyed || table.getView(view.viewId) !== view
        || !view.hasQueryExecutorBinding()) throw new Error(`正式模型元数据查询视图不可用: ${command.metaName}`)
      // 两次有效登录可以有完全相同的模型和行键。预检原绑定，不能为未绑定视图补装执行方。
      view.assertCanBindQueryExecutor(this.runtime)
    }
    assertView(source)
    return SparkData.withQueryView(source, 'formalRead', async view => {
      assertView(view)
      // 复用同一模型的查询owner；目录工作区的临时投影/查询偏好不改变正式定义读取范围。
      view.queryConfig = {}
      view.fieldProjection = []
      let projection: {value: T} | undefined
      view.validateQueryResult = result => {assertView(view); projection = {value: consume(result)}}
      const result = await view.loadFromServer({page: options.page?.index ?? 1, pageSize: options.page?.size ?? 500,
        ...(options.filter ? {filter: options.filter.toJSON()} : {}), sort: options.sort?.map(item => `${item.field}:${item.direction}`).join(',') ?? '',
        allPages: options.allPages ?? false, ...(options.fields ? {fields: options.fields} : {}), treeMode: 'flat', outputType: 'Table'})
      assertView(view)
      if (!result.success || !projection) throw new Error(`正式模型元数据查询未完成: ${command.metaName}`)
      return projection.value
    })
  }
}
