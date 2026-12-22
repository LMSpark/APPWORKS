/**
 * @module @spark-appworks/spark-reference-data:dimension-reference
 * 职责：以候选行及同模型独立查询核对本次选用的维度，保留原选择和编辑状态。
 * 边界：只读已选正式键，不按同码替换，不用映射版本推定定义版本。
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

function version(row: Readonly<DataRow>, label: string): number {
  const value = row['version_no']
  const number = typeof value === 'string' ? Number(value) : value
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number <= 0) throw Error(`${label}定义版本必须是正整数`)
  return number
}

/** 核对正式定义并返回原查询与当前时点的复查函数。无可读正式行时拒绝新增引用。 */
export async function verifyDimensionReferences(input: ReferenceCheck): Promise<() => void> {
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
  const rows = await verification.queryOptionRows({fields,
    filter: DataViewFilter.condition({field:'id', operator:'in', value:[...keys]}).toJSON()})
  assertCurrent()
  const byId = new Map<string, Readonly<DataRow>>()
  for (const row of rows) {
    const id = String(row['id'])
    if (!keys.has(id) || byId.has(id)) throw Error('目标维度查询返回了无法确认的定义身份')
    byId.set(id, row)
  }
  const periods = selections.map(({id, code, line}) => {
    const label = `第 ${line} 行目标维度`
    const current = byId.get(id)
    if (!current) throw Error(`${label} target_definition_id 不在当前可选范围内或不唯一`)
    if (readFlag(current['status']) !== 1) throw Error(`${label}未启用：${String(current['definition_code'])}`)
    if (!code || current['definition_code'] !== code) throw Error(`${label}身份与编码不一致，不在当前可选范围内或不唯一`)
    const candidate = selected.get(id)
    if (!candidate || candidate['id'] !== current['id'] || candidate['definition_code'] !== code ||
      readFlag(candidate['status']) !== 1) throw Error(`${label}候选已变化，请刷新目标维度后核对`)
    if (version(candidate,label) !== version(current,label)) throw Error(`${label}定义版本已变化，请刷新目标维度后核对`)
    const original = DimensionValidity.read(candidate)
    const period = DimensionValidity.read(current)
    if (!original || !period?.matches(original)) throw Error(`${label}有效期无效或已变化，请刷新目标维度后核对`)
    return {period, label}
  })
  const check = () => {
    assertCurrent()
    try { guards.forEach(guard => guard()) }
    catch (cause) { throw Error('目标维度候选已变化，请重新核验', {cause}) }
    const now = Date.now()
    for (const {period, label} of periods) if (!period.contains(now)) throw Error(`${label}不在有效期内，请重新选择`)
  }
  check()
  return check
}
