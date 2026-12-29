/**
 * @module @spark-appworks/spark-reference-data:dimension-reference
 * 职责：以候选行及同模型独立查询核对本次选用的维度，保留原选择和编辑状态。
 * 边界：来源按已选键、规则按固定编码在当前视图核验。不得用同码换键或以映射版本代替定义版本。
 * AI用途：校验选择时与保存前的定义差异，等待其他校验后再次检查原选择和有效期。
 */
import {DataViewFilter, type DataView, type DataRow} from '@spark-appworks/spark-data'
import {DimensionValidity} from './dimension-validity'

const fields = ['id','definition_code','status','version_no','effective_from','effective_to'] as const

/** 当前编辑器准备引用的正式维度及提示位置。 */
type Selection = Readonly<{
  /** 原映射持有的定义键，同码其他行不能代替。 */
  id: string
  /** 与键配对的正式定义编码。 */
  code: string
  /** 保留编辑器中的原始行序，便于修正。 */
  line: number
}>

/** 由同一执行域的宿主提供候选、独立复查视图及状态合同。 */
type ReferenceCheck = Readonly<{
  /** 本次选择所在的正式查询视图。 */
  candidates: DataView
  /** 同表独立的按键核验视图，不刷新候选。 */
  verification: DataView
  /** 只包含本次新增、改选或须复核的引用。 */
  selections: readonly Selection[]
  /** 按正式服务字段解释状态，未知不得放行。 */
  readFlag: (value: unknown) => 0 | 1 | undefined
  /** 由宿主核对本次执行域与工作区。 */
  assertCurrent: () => void
}>

/** 单一版本列的正整数解析。调用方只在原记录所属的版本域内比较。 */
export function readDimensionVersion(row: Readonly<DataRow>, label: string, field: 'version_no' | 'binding_version' | 'payload_version' | 'policy_version' | 'protocol_version' = 'version_no'): number {
  const value = row[field]
  // 先核十进制文本，避免小数被舍入、进制前缀或指数被隐式转换成另一个版本。
  const number = typeof value === 'string' && /^\d+(?:\.0+)?$/.test(value.trim()) ? Number(value) : value
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number <= 0) throw Error(`${label}版本必须是正整数`)
  return number
}

/** 比对同一正式定义的版本和有效期。历史记录可核对，使用时另核状态与当前时点。 */
export class DimensionDefinitionVersion {
  /** 正式定义的正整数版本，不使用来源绑定的版本。 */
  readonly revision: number
  /** 已校验的定义期间，允许显式无界。 */
  readonly period: DimensionValidity

  /** 仅保存已验证的版本和期间，不保留业务行或操作许可。 */
  private constructor(revision: number, period: DimensionValidity) {
    this.revision = revision
    this.period = period
  }

  /** 维护定义时使用与规则和来源一致的版本、期间。新草稿允许未填起止日期。 */
  static validateDraft(row: Readonly<DataRow>, created: boolean): void {
    readDimensionVersion(row, '维度定义')
    DimensionValidity.validateDraft(row, created)
  }

  /** 从可读的定义原行捕获版本，缺字段或日期矛盾即拒绝。 */
  static read(row: Readonly<DataRow>, label: string): DimensionDefinitionVersion {
    const revision = readDimensionVersion(row, `${label}定义`)
    const period = DimensionValidity.read(row)
    if (!period) throw Error(`${label}有效期无效或已变化，请重新核对`)
    return new DimensionDefinitionVersion(revision, period)
  }

  /** 调用者先按原键和编码定位同一条定义，再核对版本和两个实际时点。 */
  assertUnchanged(row: Readonly<DataRow>, label: string): void {
    const fresh = DimensionDefinitionVersion.read(row, label)
    if (this.revision !== fresh.revision) throw Error(`${label}定义版本已变化，请重新核对`)
    if (!this.period.matches(fresh.period)) throw Error(`${label}有效期无效或已变化，请重新核对`)
  }
}

/** 核对正式定义并返回原查询与当前时点的复查函数。无可读正式行时拒绝新增引用。 */
export async function verifyDimensionReferences(input: ReferenceCheck) {
  const {candidates, verification, selections, readFlag, assertCurrent} = input
  assertCurrent()
  if (candidates === verification || candidates.dataTable?.modelBinding?.modelName !== 'Bil_Dimension_Definition'
    || candidates.dataTable !== verification.dataTable) throw Error('目标维度缺少同一正式模型的独立核验视图')
  const keys = new Set(selections.map(item => item.id))
  if (!keys.size || keys.has('')) throw Error('目标维度 target_definition_id 不在当前可选范围内或不唯一')
  const selected = new Map<string, Readonly<DataRow>>()
  const guards: Array<() => void> = []
  for (const row of candidates.rows) {
    const key = candidates.getPkKey(row)
    if (key === undefined || !keys.has(String(key))) continue
    const id = String(key)
    if (selected.has(id)) throw Error('目标维度候选身份不唯一')
    selected.set(id, row)
    guards.push(candidates.captureReadRow(row, fields))
  }
  const table=verification.dataTable
  const checkView=()=>{
    assertCurrent()
    if (verification.destroyed || verification.dataTable!==table) throw Error('目标维度核验视图已失效')
  }
  const lookup=async()=>{
    checkView()
    const rows=await verification.queryOptionRows({fields,
      filter:DataViewFilter.condition({field:'id',operator:'in',value:[...keys]}).toJSON()})
    checkView()
    const result=new Map<string,Readonly<DataRow>>()
    for (const row of rows) {
      const id=String(row['id'])
      if (!keys.has(id) || result.has(id)) throw Error('目标维度查询返回了无法确认的定义身份')
      result.set(id,row)
    }
    return result
  }
  const byId=await lookup()
  const periods = selections.map(({id, code, line}) => {
    const label = `第 ${line} 行目标维度`
    const current = byId.get(id)
    if (!current) throw Error(`${label} target_definition_id 不在当前可选范围内或不唯一`)
    if (readFlag(current['status']) !== 1) throw Error(`${label}未启用：${String(current['definition_code'])}`)
    if (!code || current['definition_code'] !== code) throw Error(`${label}身份与编码不一致，不在当前可选范围内或不唯一`)
    const candidate = selected.get(id)
    if (!candidate || candidate['id'] !== current['id'] || candidate['definition_code'] !== code ||
      readFlag(candidate['status']) !== 1) throw Error(`${label}候选已变化，请刷新目标维度后核对`)
    const original = DimensionDefinitionVersion.read(candidate, label)
    original.assertUnchanged(current, label)
    return {id,key:current['id'],code,original,period:original.period,label}
  })
  const check = () => {
    assertCurrent()
    try { guards.forEach(guard => guard()) }
    catch (cause) { throw Error('目标维度候选已变化，请重新核验', {cause}) }
    const now = Date.now()
    for (const {period, label} of periods) if (!period.contains(now)) throw Error(`${label}不在有效期内，请重新选择`)
  }
  check()
  // 提交后原选择器可以重载。只按提交时固定的身份和版本读正式定义，不拿新候选替换原选择。
  const readback=async()=>{
    const latest=await lookup()
    const now=Date.now()
    for (const {id,key,code,original,label} of periods) {
      const row=latest.get(id)
      if (!row || row['id']!==key || row['definition_code']!==code || readFlag(row['status'])!==1) {
        throw Error(`${label}已不可见、停用或变更，请核对已保存引用`)
      }
      original.assertUnchanged(row,label)
      if (!original.period.contains(now)) throw Error(`${label}已不在有效期内`)
    }
    assertCurrent()
  }
  return Object.freeze({assertCurrent:check,readback})
}

/** 规则中明确按常量取值的结果。行号只用于给出修正位置。 */
type RuleCode = Pick<Selection, 'line' | 'code'>

/** 仅查本次规则引用的固定编码，字段取码由正式运行服务解释。 */
type RuleCodeQuery = Pick<ReferenceCheck, 'verification' | 'readFlag' | 'assertCurrent'> & Readonly<{
  /** 每个结果一项，重复编码只查一次。 */
  codes: readonly RuleCode[]
}>

/** 只为本次待派发操作保留定义身份，不向规则回填或推定历史归属。 */
type ResolvedDefinition = Readonly<{
  /** 正式定义键，同码换键不能沿用。 */
  id: string | number
  /** 本次正式查询返回的定义版本。 */
  revision: number
  /** 同版本改期也要求重新确认。 */
  period: DimensionValidity
}>

/** 用规则的固定编码定位本次可见的唯一有效定义，保留零派发重试时的对照。 */
export class DimensionRuleDefinitions {
  /** 同一核验视图及本次使用的正式定义。 */
  private constructor(
    private readonly view: DataView,
    private readonly selected: ReadonlyMap<string, ResolvedDefinition>,
    private readonly inactive: readonly DimensionValidity[] = [],
  ) {}

  /** 只读核验视图，不刷新目录。空集合表示本次没有固定编码。 */
  static async resolve(input: RuleCodeQuery): Promise<DimensionRuleDefinitions> {
    const {verification, readFlag, assertCurrent} = input
    assertCurrent()
    if (verification.dataTable?.modelBinding?.modelName !== 'Bil_Dimension_Definition' || verification.primaryKey !== 'id') {
      throw Error('固定维度缺少正式定义核验视图')
    }
    const labels = new Map<string, string>()
    for (const {code, line} of input.codes) {
      if (code.length === 0 || code !== code.trim()) throw Error(`结果 ${line} 固定维度编码无效`)
      if (!labels.has(code)) labels.set(code, `结果 ${line} 固定维度`)
    }
    const selected = new Map<string, ResolvedDefinition>()
    if (!labels.size) return new DimensionRuleDefinitions(verification, selected)
    if (verification.filterExpression || verification.scopeFilter) throw Error('固定维度核验视图存在额外筛选，无法确认编码唯一')
    const rows = await verification.queryOptionRows({fields,
      filter: DataViewFilter.condition({field: 'definition_code', operator: 'in', value: [...labels.keys()]}).toJSON()})
    assertCurrent()
    const now = Date.now()
    const ids = new Set<string>()
    const inactive: DimensionValidity[] = []
    for (const row of rows) {
      const code = row['definition_code'], id = row['id']
      if (typeof code !== 'string') throw Error('固定维度查询未返回正式编码')
      const label = labels.get(code)
      if (!label) throw Error('固定维度查询返回了未指定的编码')
      const validId = (typeof id === 'string' && id.length > 0 && id === id.trim()) || (typeof id === 'number' && Number.isSafeInteger(id))
      if (!validId || ids.has(String(id))) throw Error(`${label}定义键无法确认`)
      ids.add(String(id))
      const status = readFlag(row['status'])
      if (status === 0) continue
      const period = DimensionValidity.read(row)
      if (status !== 1 || !period) throw Error(`${label}定义状态或有效期无效`)
      if (!period.contains(now)) {
        inactive.push(period)
        continue
      }
      if (selected.has(code)) throw Error(`${label}有多个有效定义，无法确定采用版本`)
      selected.set(code, {id, revision: readDimensionVersion(row, `${label}定义`), period})
    }
    for (const [code, label] of labels) if (!selected.has(code)) throw Error(`${label}没有可用定义，请核对编码、启用状态和有效期`)
    return new DimensionRuleDefinitions(verification, selected, inactive)
  }

  /** 等待来源查询后，已选定义仍须生效，同码的其他已启用定义也不能进入有效期。 */
  assertEffective(): void {
    const now = Date.now()
    for (const {period} of this.selected.values()) {
      if (!period.contains(now)) throw Error('固定维度定义已不在有效期内，请重新核对')
    }
    if (this.inactive.some(period => period.contains(now))) throw Error('固定维度出现多个有效定义，请重新核对')
  }

  /** 只返回本次按固定编码唯一命中的身份和定义版本，绑定版本不能替代。 */
  currentDefinition(code: string): Pick<ResolvedDefinition,'id'|'revision'> {
    const current = this.selected.get(code)
    if (!current || this.view.destroyed) throw Error('未核到本次固定维度定义')
    return Object.freeze({id:current.id,revision:current.revision})
  }

  /** 仅当原批次没有派发、同一视图的有效定义仍相同时才可沿用。 */
  assertUnchanged(original: DimensionRuleDefinitions): void {
    if (this.view !== original.view || this.selected.size !== original.selected.size) throw Error('原批次固定维度范围已变化')
    for (const [code, current] of this.selected) {
      const prior = original.selected.get(code)
      if (current.id !== prior?.id || current.revision !== prior.revision || !current.period.matches(prior.period)) {
        throw Error('固定维度定义、版本或有效期已变化，请放弃原批次后重新确认')
      }
    }
  }
}
