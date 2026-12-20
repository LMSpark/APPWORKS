/**
 * @module @spark-appworks/spark-numbering:initialization-combinations
 * 职责：按已保存的循环段和区间核对整批初始化组合，区分原记录与待新增项。
 * 边界：只检查服务返回的组合，不枚举业务数据，不授予读写权限。
 * AI用途：首次装载及保存回读使用相同的前缀与正式记录键。
 */
import type {CodeInitializationPlan} from './initialization-plan'

/** 本次顺序号规则约定的区间和有序循环段。 */
type CombinationRule = Pick<CodeInitializationPlan, 'format' | 'loopColumns'>
/** 服务提供的原始组合，列名由当前规则决定。 */
type CombinationRow = Readonly<Record<string, unknown>>

/** 已核对的单个循环范围。读取和回读均需再核正式记录归属及字段权限。 */
export type CodeInitializationCombination = Readonly<{
  /** 仅服务明确给出空键时为空串，是否允许新增由原查询确定。 */
  recordId: string
  /** 严格按保存的循环段顺序拼接，保留零值和前导零。 */
  prefix: string
  /** 与当前格式一致的区间起点。 */
  min: string
  /** 与当前格式一致的区间终点。 */
  max: string
  /** 组合的待用值，未经正式字段可读性检查不得展示。 */
  initial: string
}>

function field(row: CombinationRow, name: string): unknown {
  if (!Object.hasOwn(row, name) || row[name] === undefined) throw new Error(`初始化组合缺少字段 ${name}`)
  return row[name]
}

function scalar(value: unknown): string {
  if (value === null) return ''
  if (typeof value === 'string' || typeof value === 'number' && Number.isFinite(value)) return String(value)
  throw new Error('初始化组合字段无效')
}

/**
 * @param rule 当前保存规则的循环范围。
 * @param rows 同一次查询返回的组合，显式空值与缺列含义不同。
 * @returns 整批核对后的前缀与正式键。任一项缺失或冲突时拒绝整批，避免按部分键查询。
 */
export function readInitializationCombinations(rule: CombinationRule, rows: readonly CombinationRow[]): readonly CodeInitializationCombination[] {
  const {loopColumns, format} = rule
  if (!loopColumns.length || new Set(loopColumns).size !== loopColumns.length) throw new Error('初始化循环前段无效')
  const ids = new Set<string>(), prefixes = new Set<string>()
  return rows.map(row => {
    const prefix = loopColumns.map(column => scalar(field(row, column))).join('')
    const recordId = field(row, 'rowid') ?? ''
    if (typeof recordId !== 'string' || recordId !== recordId.trim()) throw new Error('初始化组合正式身份无效')
    const min = scalar(field(row, 'min')), max = scalar(field(row, 'max')), initial = scalar(field(row, 'InitVal'))
    if (!min || !max || `${min}-${max}` !== format) throw new Error('初始化区间与当前顺序号规则不一致')
    if (prefixes.has(prefix) || recordId && ids.has(recordId)) throw new Error('初始化组合或正式身份重复')
    prefixes.add(prefix)
    if (recordId) ids.add(recordId)
    return {prefix, recordId, min, max, initial}
  })
}
