/**
 * @module app:lowcode/data-space/registered-table
 * 职责：按同一正式空间唯一登记的物理表装配临时只读查询，核原件、原键及可见字段。
 * 边界：只在声明的精确过滤下查询。查询别名和主键来自正式模型，不接受未登记物理直查。
 * AI用途：在原命令或已有定义中复核按对象保留的记录，缺行不推定未执行。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {DATA_SPACE_DESIGN_FORM_KEY, type DataSpaceApi} from '@/platform-adapters/api'
import {LowcodeDataSpaceAssembler} from './assembler'

/** 复用当前执行域的正式表登记查询和数据运行能力。 */
export type RegisteredTableReader = Readonly<{
  /** 只发现当前空间自己的模型，拒绝跨空间查找。 */
  design: Pick<DataSpaceApi['design'],'readTableModel'|'readSpaceDefinition'>
  /** 发起本次读取的应用执行域。 */
  runtime: DataSpaceApi['runtime']
}>

/** 原调用提供的空间和执行域守卫，用于一次性装配和释放查询。 */
type Lookup = RegisteredTableReader & Readonly<{
  /** 与原运行空间同源的传输。 */
  http: HttpClientBase
  /** 当前调用使用的正式空间。 */
  scenarioId: string
  /** 每次异步返回后重新核验身份与原对象。 */
  assertCurrent(): void
}>

/** 只允许按原对象精确查询，明确限定输出字段及是否必须唯一。 */
type Selection = Readonly<{
  /** 声明的正式来源表。 */
  sourceName: string
  /** 必须都是未计算且可读的原字段，包含 rowid。 */
  fields: readonly string[]
  /** 仅在存在唯一原生输出且本人可读时交给消费方，不能用作过滤或主键。 */
  optionalFields?: readonly string[]
  /** 必填精确过滤，多个条件同时生效。 */
  equals: Readonly<Record<string,string>>
  /** 同一原对象需要重复读取时，在每次查询前核登记，不对不同来源要求同库。 */
  checkRegistration?: (identity: string) => void
  /** 单笔查询拒绝空行及重名，多笔只查原实例明细。 */
  single: boolean
}>

/** 只在本次业务核对内比较登记，不保存原行、查询许可或字段值。 */
export function captureRegisteredSource() {
  let original: string | undefined
  return (identity: string) => {
    original ??= identity
    if (identity !== original) throw Error('原记录的数据来源或字段登记已变化，请重新核对')
  }
}

async function assembleRegisteredTable(lookup: Lookup, selection: Omit<Selection,'single'>, mode: 'catalog'|'single'|'details') {
  const {design,runtime,scenarioId,assertCurrent,http} = lookup
  const {sourceName,fields,equals} = selection
  const filters = Object.entries(equals).map(([field,value]) => ({field,operator:'eq',value}))
  if (!filters.length || !fields.includes('rowid') || filters.some(({field,value}) => !fields.includes(field) || !value.trim() || value !== value.trim())) {
    throw Error('原查询缺少精确过滤')
  }
  assertCurrent()
  const input = {designScenarioId:DATA_SPACE_DESIGN_FORM_KEY,dataSpaceId:scenarioId,assertCurrent}
  const model = await design.readTableModel({...input,sourceName})
  assertCurrent()
  if (!model.id || !model.name || model.metaName !== model.name || model.sourceName !== sourceName
    || !model.sourceId.trim() || !model.sourceTableId.trim() || model.primaryKey !== 'rowid') {
    throw Error('原记录缺少有效模型、来源登记或原键')
  }
  const optional = (selection.optionalFields ?? []).filter(name => {
    const matches = model.fields.filter(item=>item.canonicalName === name && item.output)
    const field = matches[0]
    return !fields.includes(name) && matches.length === 1 && !!field?.id && field.modelId === model.id &&
      !field.computed && field.name === name && !field.primaryKey
  })
  const projection = [...fields,...optional].map(name => {
    const outputs = model.fields.filter(item => item.canonicalName === name && item.output)
    const field = outputs[0]
    if (outputs.length !== 1 || !field?.id || field.modelId !== model.id || field.computed
      || (name === 'rowid' ? !field.primaryKey : field.name !== name)) throw Error('原记录缺少唯一可读输出')
    return [name,field.id,field.name,field.type]
  })
  selection.checkRegistration?.(JSON.stringify([scenarioId,model.id,model.name,model.sourceId,model.sourceTableId,sourceName,projection]))
  const space = await design.readSpaceDefinition(input)
  assertCurrent()
  const config = new ScenarioViewConfig(scenarioId, JSON.stringify({
    scenarioId,resourceRelations:[],viewCascades:[],
    tables:{original:{modelBinding:{modelId:model.id,modelName:model.name},views:{default:{
      autoLoad:false,autoCurrentFirst:false,autoSelectFirst:false,pageSize:mode === 'catalog' ? 20 : mode === 'single' ? 2 : 100,
      queryConfig:{fields:[...fields,...optional],cacheType:'none',pagination:'paged',allPages:mode === 'details'},
      // 来源类型和原对象键始终参与查询。页面筛选只允许在此范围内追加条件。
      sortExpression:[{field:'rowid',direction:'asc'}],scopeFilter:{logic:'and',filters},
    }}}},
  }))
  const {dataSet,diagnostics} = new LowcodeDataSpaceAssembler(runtime,http).assemble({config,space,models:[model],relations:[]})
  try {
    const view = dataSet.getView('original')
    if (!view || diagnostics.length || view.dataTable?.resourceType !== 'database-table') throw Error('原记录查询未装配完成')
    assertCurrent()
    if (mode === 'catalog') dataSet.bindFormalQueryGuard(assertCurrent)
    return {dataSet,view,filters,optional}
  } catch (error) {
    dataSet.destroy()
    throw error
  }
}

/** 供独立页面实例接收的分页视图，原场景与身份贯穿选行及再次回读。禁止自动选首行或拉全量。 */
export async function loadRegisteredCatalog<const K extends string>(lookup: Lookup, selection: Omit<RegisteredSelection<K>,'single'>) {
  const {dataSet} = await assembleRegisteredTable(lookup,selection,'catalog')
  return dataSet
}

/** 精确过滤至少含一个已声明的原字段，禁止使用可选输出作定位条件。 */
type ExactFilter<K extends string> = {
  [P in K]: Readonly<Record<P,string> & Partial<Record<K,string>>>
}[K]

/** 只从 fields 推断必读列。过滤、回调不能反过来补齐漏传的字段。 */
type RegisteredSelection<K extends string> = Omit<Selection,'fields'|'equals'> & Readonly<{
  /** 正式主键必须在投影内，字段顺序不影响合同。 */
  fields: readonly K[] & (string extends K ? never : 'rowid' extends K ? unknown : never)
  /** 同次查询按原键或原关联精确定位。 */
  equals: ExactFilter<NoInfer<K>>
}>

/** 字段是否实际出现只依据原响应。权限和每一列的值由原查询和领域包分别核实。 */
export function hasRegisteredFields<K extends string>(row: Readonly<DataRow>, fields: readonly K[]): row is Readonly<DataRow> & Readonly<Record<K,unknown>> {
  return fields.every(field => Object.hasOwn(row,field))
}

/** 在原关联范围内按必读列预选。文本包含只用于服务端预选，消费者仍须按原始结构精确核对。 */
type Candidate<K extends string> = Readonly<{
  /** 仅允许用必读的原生列筛选。 */
  field: K
} & ({
  /** 精确查询数值标记，保留零值。 */
  operator:'eq'
  /** 原列的有限数值。 */
  value:number
}|{
  /** 在正式文本列内预选，不能据此断定内容相等。 */
  operator:'contains'
  /** 必须非空，结构化内容按原记录复核。 */
  value:string
})>

/** 消费者在视图释放前核对值，只能依赖声明的必读列，不能将行或查询权限带出。 */
export async function readRegisteredRecords<const K extends string,T>(lookup: Lookup, selection: RegisteredSelection<K> &
    (Readonly<{single:true;candidate:Candidate<NoInfer<K>>}> |
      Readonly<{single:false;candidate:Extract<Candidate<NoInfer<K>>,{operator:'contains'}>}> |
      Readonly<{candidate?:never}>),
  consume: (rows: ReadonlyArray<Readonly<Record<NoInfer<K>,unknown>>>) => T) {
  const {assertCurrent} = lookup
  const {fields,single,candidate} = selection
  // 结构化文本允许多个待核候选，只取有界首屏。返回未读全时拒绝交给消费者挑选。
  const mode=single ? 'single' : candidate ? 'catalog' : 'details'
  const {dataSet,view,filters,optional} = await assembleRegisteredTable(lookup,selection,mode)
  try {
    if (candidate) {
      if (!fields.includes(candidate.field) || (candidate.operator === 'contains'
        ? !candidate.value.trim() : !Number.isFinite(candidate.value))) throw Error('原记录候选过滤不完整')
      view.filterExpression = candidate
    }
    const result = await view.requestRefresh({defer:false})
    assertCurrent()
    if (result.refreshStatus !== 'read' || !view.isCompleteResult() || (single && view.rows.length !== 1) ||
      (candidate && view.rows.length>view.pageSize)) {
      throw view.loadingError ?? Error('未取得符合范围的完整原记录')
    }
    view.captureReadResult()()
    for (const row of view.rows) {
      view.captureReadRow(row,fields)()
      if (view.getPkKey(row) !== row['rowid'] || filters.some(({field,value}) => row[field] !== value)) throw Error('原记录行键或关联不一致')
    }
    const rows = view.rows.map(row => {
      const readable = optional.filter(name => view.fieldAccess(row,name).read === 'visible' && Object.hasOwn(row,name))
      if (readable.length) view.captureReadRow(row,readable)()
      const projected = Object.fromEntries([...fields,...readable].filter(name=>Object.hasOwn(row,name)).map(name=>[name,row[name]]))
      if (!hasRegisteredFields(projected,fields)) {
        const missing = fields.filter(field=>!Object.hasOwn(projected,field))
        throw Error(`原记录未返回必读字段 ${selection.sourceName}.${missing.join('、')}`)
      }
      return Object.freeze(projected)
    })
    assertCurrent()
    return consume(Object.freeze(rows))
  } finally {
    dataSet.destroy()
  }
}
