/**
 * @module @spark-appworks/spark-reference-data:dimension-rule-activation
 * 职责：核对原规则启用时的结果、事件、定义及可用来源，回执确认后独立复查。
 * 边界：仅证明本次规则引用，不能由来源或定义反推业务发生时的版本及归属。
 * AI用途：首次启用、零派发重试及原回执核验共用，已派发不再调用写入口。
 */
import {DataViewFilter, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {DimensionRuleDefinitions} from './dimension-reference'
import {DimensionSourceBindings} from './dimension-source-binding'

/** 原查询的规则、事件或结果行键，数值键与字符串键不互转。 */
type Id = string | number
/** 一条实际结果及其取码方式。字段表达式不能当成固定定义查找。 */
type RuleOutput = Readonly<{
  /** 规则结果的正式行键。 */
  id: Id
  /** 原结果声明的取码来源。 */
  source: 'CONST' | 'FIELD'
  /** 固定维度编码或运行时字段路径。 */
  code: string
}>

/** 同一规则编辑实例，视图必须来自同一数据空间。 */
type ActivationInput = Readonly<{
  /** 原规则主视图。 */
  rule: DataView
  /** 原规则按 rule_id 查询的结果视图。 */
  result: DataView
  /** 事件目录，按原编码核唯一事件。 */
  events: DataView
  /** 同一事件的来源验证视图。 */
  bindings: DataView
  /** 正式维度定义的独立验证视图。 */
  definitions: DataView
  /** 本次待启用规则的原生行键。 */
  ruleId: Id
  /** 原规则账套，不能通过启用迁移。 */
  account: string
  /** 原规则所选正式事件键。 */
  eventId: Id
  /** 事件编码与事件键共同定位。 */
  eventCode: string
  /** 已与原事件核过的业务分类。 */
  category: string
  /** 原有及新建的全部保留结果，不含删除项。 */
  outputs: readonly RuleOutput[]
  /** 正式服务状态位读取合同。 */
  readFlag: (value: unknown) => 0 | 1 | undefined
}>

/** 按规则结果键返回本次查询的定义，动态取码只有运行时才能确定。 */
type OutputReview = Readonly<{
  /** 使用结果的正式键定位，不按数组下标认领。 */
  id: Id
  /** 取码列中的原编码或字段路径。 */
  code: string
}> & (Readonly<{
  /** 固定编码唯一命中的定义。 */
  source: 'CONST'
  /** 本次查到的正式定义键。 */
  definitionId: Id
  /** 本次查到的定义版本。 */
  revision: number
}> | Readonly<{
  /** 不将字段路径当成维度定义。 */
  source: 'FIELD'
}>)

/** 规则工作区内暂存的正式行，主行与两张子表共用同一执行域。 */
type StagedRule = Pick<ActivationInput,'rule'|'result'|'ruleId'|'account'> & Readonly<{
  /** 原规则的条件视图。 */
  condition: DataView
}>

type ActiveSources = Awaited<ReturnType<typeof DimensionSourceBindings.requireActive>>
type Dependencies = Readonly<{
  /** 本次命中的固定维度定义和有效区间。 */
  definitions: DimensionRuleDefinitions
  /** 同一事件本次可用的所有来源。 */
  sources: ActiveSources
}>
const outputFields = ['rowid','rule_id','account_set_id','dim_code_type','dim_code'] as const

function assertViews(input: ActivationInput): void {
  const {rule,result,events,bindings,definitions} = input
  const data = rule.dataSet
  for (const [view,model] of [[rule,'Rule'],[result,'Rule_Result'],[events,'Rule_Template'],
    [bindings,'Source_Binding'],[definitions,'Definition']] as const) {
    if (!data || data.destroyed || view.destroyed || view.dataSet !== data ||
      view.dataTable?.modelBinding?.modelName !== `Bil_Dimension_${model}`) throw Error('规则引用不属于原维度空间')
  }
  const filter = result.filterExpression
  const parameter = filter && 'field' in filter && filter.field === 'rule_id' && filter.operator === 'eq' && filter.value
  if (rule.primaryKey !== 'rowid' || result.primaryKey !== 'rowid' || events.primaryKey !== 'rowid' ||
    rule.scopeFilter || rule.filterExpression || events.scopeFilter || events.filterExpression || result.scopeFilter ||
    parameter === null || typeof parameter !== 'object' || !('Type' in parameter) || parameter['Type'] !== 'GetInputParam'
    || parameter['ParamName'] !== 'ruleId' || Object.keys(parameter).length !== 2) throw Error('规则结果须按原规则完整核验')
}

async function readDependencies(input: ActivationInput, guard: () => void): Promise<Dependencies> {
  const {events,bindings,eventId,eventCode,category,outputs,definitions,readFlag} = input
  const fresh = await events.queryOptionRows({fields:['rowid','event_code','biz_category','status'],
    filter:DataViewFilter.condition({field:'event_code',operator:'eq',value:eventCode}).toJSON()})
  guard()
  const matches = fresh.filter(row => row['event_code'] === eventCode && readFlag(row['status']) === 1)
  const current = matches[0]
  if (!current || matches.length !== 1 || events.getPkKey(current) !== eventId || current['biz_category'] !== category) {
    throw Error('正式事件合同已变化，请重新核对后启用规则')
  }
  const codes = outputs.flatMap(({source,code},index) => source === 'CONST' ? [{line:index+1,code}] : [])
  const resolved = await DimensionRuleDefinitions.resolve({verification:definitions,codes,readFlag,assertCurrent:guard})
  guard()
  const sources = await DimensionSourceBindings.requireActive(bindings,eventCode,(row,field)=>readFlag(row[field])===1)
  guard()
  resolved.assertEffective()
  return {definitions:resolved,sources}
}

/** 只比较原查询中决定引用的字段。草稿已暂存时按原值比较，新增行没有服务原值。 */
function originalOutputs(view: DataView): ReadonlyMap<Id, Readonly<DataRow>> {
  const originals = new Map<Id,Readonly<DataRow>>()
  const tracking = view.dirtyTracking
  const rows = [...view.rows,...Array.from(tracking.pendingDeleteIds,id=>tracking.getPendingDeleteSnapshot(id))]
  for (const row of rows) {
    const id = row && view.getPkKey(row)
    if (!row || id === undefined || originals.has(id)) throw Error('规则结果缺少原行或行键重复')
    if (tracking.isPendingCreate(id)) continue
    const changes = view.getDirtyChanges(id)
    originals.set(id,Object.fromEntries(outputFields.map(field=>{
      const delta = changes[field]
      return [field,delta ? delta.from : row[field]]
    })))
  }
  return originals
}

async function checkHeader(input: ActivationInput, guard: () => void, saved: boolean): Promise<void> {
  const {rule,ruleId,account,eventCode,category,readFlag} = input
  const fields = ['rowid','account_set_id','event_code','biz_category','status']
  const original = rule.rows.find(row => rule.getPkKey(row) === ruleId)
  if (!saved) {
    if (!original) throw Error('原规则已不存在')
    if (rule.dirtyTracking.isDirty(ruleId)) {
      rule.captureReadResult()()
      if (fields.some(field=>rule.fieldAccess(original,field).read !== 'visible')) throw Error('暂存规则的原字段不可读')
    } else rule.captureReadRow(original,fields)()
  }
  const headers = await rule.queryOptionRows({fields,
    filter:DataViewFilter.condition({field:'rowid',operator:'eq',value:ruleId}).toJSON()})
  guard()
  const header = headers[0]
  const changes = rule.getDirtyChanges(ruleId)
  const before = (field: string) => changes[field] ? changes[field].from : original?.[field]
  const status = saved ? 1 : readFlag(before('status'))
  if (headers.length !== 1 || !header || rule.getPkKey(header) !== ruleId || header['account_set_id'] !== account ||
    header['event_code'] !== (saved ? eventCode : before('event_code')) || header['biz_category'] !== (saved ? category : before('biz_category')) ||
    status === undefined || readFlag(header['status']) !== status) throw Error('原规则、账套或启用状态已变化，请重新核对')
}

async function checkOutputs(input: ActivationInput, guard: () => void, saved: boolean): Promise<void> {
  const {result,ruleId,account,outputs} = input
  const expected = saved ? new Map(outputs.map(item=>[item.id,{
    rowid:item.id,rule_id:String(ruleId),account_set_id:account,dim_code_type:item.source,dim_code:item.code,
  }])) : originalOutputs(result)
  const rows = await result.queryOptionRows({fields:outputFields,context:{ruleId:String(ruleId)}})
  guard()
  const seen = new Set<Id>()
  for (const row of rows) {
    const id = result.getPkKey(row)
    const before = id === undefined ? undefined : expected.get(id)
    if (id === undefined || seen.has(id) || !before || row['rule_id'] !== String(ruleId) || row['account_set_id'] !== account
      || outputFields.some(field=>!Object.is(row[field],before[field]))) {
      throw Error('规则结果的行键、账套或维度取码已变化，请核对原规则')
    }
    seen.add(id)
  }
  if (seen.size !== expected.size) throw Error('原规则结果未完整读到，请核对原规则')
}

/** 一次启用的正式引用。原批准备后只能复核，不能用重查结果替换原身份。 */
export class DimensionRuleActivation {
  /** 仅在原规则与各引用均经本次正式查询确认后构造。 */
  private constructor(private readonly input: ActivationInput, private readonly original: Dependencies) {}

  /** 暂存替换了原显示行。按正式键查原归属和本次修改前的字段，查询或权限失效不派发。 */
  static async verifyStaged(input: StagedRule, guard: () => void): Promise<void> {
    guard()
    for (const view of [input.rule,input.condition,input.result]) {
      const ids = [...view.dirtyTracking.dirtyRowIds].filter(id=>!view.dirtyTracking.isPendingCreate(id)
        && !view.dirtyTracking.isPendingDelete(id))
      if (!ids.length) continue
      const check = view.captureReadResult()
      const columns = view === input.rule ? ['rowid','account_set_id'] : ['rowid','rule_id','account_set_id']
      const expected = new Map<Id,Readonly<DataRow>>()
      const fields = new Set(columns)
      for (const id of ids) {
        const current = view.rows.find(row => view.getPkKey(row) === id)
        if (!current || view.dataSet !== input.rule.dataSet || view.primaryKey !== 'rowid'
          || (view === input.rule ? id !== input.ruleId : current['rule_id'] !== String(input.ruleId))
          || current['account_set_id'] !== input.account) throw Error('暂存规则或账套身份不符')
        const changes = view.getDirtyChanges(id)
        const names = [...columns,...Object.keys(changes)]
        if (columns.some(field=>changes[field]) || names.some(field=>view.fieldAccess(current,field).read !== 'visible')) {
          throw Error('暂存规则的身份已变化或原字段不可读')
        }
        for (const field of names) fields.add(field)
        expected.set(id,Object.fromEntries(names.map(field=>[field,changes[field] ? changes[field].from : current[field]])))
      }
      const rows = await view.queryOptionRows({fields:[...fields],
        filter:DataViewFilter.condition({field:'rowid',operator:'in',value:ids}).toJSON()})
      guard()
      check()
      for (const row of rows) {
        const id = view.getPkKey(row)
        const original = id === undefined ? undefined : expected.get(id)
        if (id === undefined || !original || Object.entries(original).some(([field,value])=>!Object.is(row[field],value))) {
          throw Error('暂存规则的原字段已变化，请重新读取')
        }
        expected.delete(id)
      }
      if (expected.size) throw Error('暂存规则原行未完整读到，请重新读取')
    }
    guard()
  }

  /** 独立查原结果，随后按事件和固定编码一次查全本批所需定义。 */
  static async prepare(input: ActivationInput, assertCurrent: () => void): Promise<DimensionRuleActivation> {
    const outputs = Object.freeze(input.outputs.map(row=>Object.freeze({...row})))
    const original = Object.freeze({...input,outputs})
    if (!outputs.length || new Set(outputs.map(row=>row.id)).size !== outputs.length ||
      outputs.some(row=>!row.code.trim() || !['CONST','FIELD'].includes(row.source))) throw Error('规则结果为空、取码无效或行键重复')
    const guard = () => {assertCurrent(); assertViews(original)}
    guard()
    if (!input.rule.dirtyTracking.isPendingCreate(input.ruleId)) {
      await checkHeader(original,guard,false)
      await checkOutputs(original,guard,false)
    }
    const dependencies = await readDependencies(original,guard)
    return new DimensionRuleActivation(original,dependencies)
  }

  /** 当前可见解析结果用于独立重开，不代替原业务单据使用的历史版本。 */
  currentOutputs(): readonly OutputReview[] {
    this.original.definitions.assertEffective()
    this.original.sources.assertRetained(this.original.sources)
    return Object.freeze(this.input.outputs.map(({id,source,code}): OutputReview => {
      if (source === 'FIELD') return Object.freeze({id,source,code})
      const current = this.original.definitions.currentDefinition(code)
      return Object.freeze({id,source,code,definitionId:current.id,revision:current.revision})
    }))
  }

  /** 原批零派发时，再次准备的引用也必须属于同一规则和原事件。 */
  assertUnchanged(prior: DimensionRuleActivation): void {
    const {rule,ruleId,eventId,eventCode,category,account,outputs} = this.input
    const previous = prior.input
    if (rule !== previous.rule || ruleId !== previous.ruleId || eventId !== previous.eventId ||
      eventCode !== previous.eventCode || category !== previous.category || account !== previous.account ||
      outputs.length !== previous.outputs.length || outputs.some(({id,source,code},i)=>{
        const before = previous.outputs[i]
        return id !== before?.id || source !== before.source || code !== before.code
      })) throw Error('原保存批次或正式事件合同已变化，不能启用规则')
    this.original.definitions.assertUnchanged(prior.original.definitions)
    this.original.sources.assertRetained(prior.original.sources)
  }

  /** 原保存已确认后，完整复查规则主行、未改的结果、事件和可用引用。无写入和重派发。 */
  async readback(assertCurrent: () => void): Promise<void> {
    const guard = () => {assertCurrent(); assertViews(this.input)}
    guard()
    await checkHeader(this.input,guard,true)
    await checkOutputs(this.input,guard,true)
    const current = await readDependencies(this.input,guard)
    current.definitions.assertUnchanged(this.original.definitions)
    current.sources.assertRetained(this.original.sources)
    guard()
  }
}
