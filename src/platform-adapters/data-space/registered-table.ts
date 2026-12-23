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
  fields: string[]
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
  const projection = fields.map(name => {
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
      queryConfig:{fields,cacheType:'none',pagination:'paged',allPages:mode === 'details'},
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
    return {dataSet,view,filters}
  } catch (error) {
    dataSet.destroy()
    throw error
  }
}

/** 供独立页面实例接收的分页视图，原场景与身份贯穿选行及再次回读。禁止自动选首行或拉全量。 */
export async function loadRegisteredCatalog(lookup: Lookup, selection: Omit<Selection,'single'>) {
  const {dataSet} = await assembleRegisteredTable(lookup,selection,'catalog')
  return dataSet
}

/** 消费者在视图释放前同步核对值，不能把行、权限或视图带出原查询。 */
export async function readRegisteredRecords<T>(lookup: Lookup, selection: Selection, consume: (rows: ReadonlyArray<Readonly<DataRow>>) => T) {
  const {assertCurrent} = lookup
  const {fields,single} = selection
  const {dataSet,view,filters} = await assembleRegisteredTable(lookup,selection,single ? 'single' : 'details')
  try {
    const result = await view.requestRefresh({defer:false})
    assertCurrent()
    if (result.refreshStatus !== 'read' || !view.isCompleteResult() || (single && view.rows.length !== 1)) {
      throw view.loadingError ?? Error('未取得符合范围的完整原记录')
    }
    view.captureReadResult()()
    for (const row of view.rows) {
      view.captureReadRow(row,fields)()
      if (view.getPkKey(row) !== row['rowid'] || filters.some(({field,value}) => row[field] !== value)) throw Error('原记录行键或关联不一致')
    }
    return consume(view.rows)
  } finally {
    dataSet.destroy()
  }
}
