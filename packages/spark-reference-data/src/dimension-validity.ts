/**
 * @module @spark-appworks/spark-reference-data:dimension-validity
 * 职责：维度定义和事件来源共用起止时间的读取、顺序与时点检查。
 * 边界：只核当前选用的条件，不能证明归属、授权或服务端写入时的状态。
 * AI用途：区分明确留空的边界、缺失字段和非法日期，异步等待结束后重核时点。
 */

/** 只读取当前行的两个有效期字段，不从其他版本或映射代填。 */
type PeriodFields = Readonly<Record<string, unknown>>

/** 沿用来源锚点的日期解析口径，先拒绝日期溢出和非日期输入。 */
function instant(value: unknown): number | undefined {
  if (value === null || value === '') return undefined
  if (typeof value !== 'string') return NaN
  const match = /^\d{4}-\d{2}-\d{2}(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(value)
  if (!match) return NaN
  // Date.parse 会把 2 月 30 日滚到 3 月，日历核验先于时区换算。
  const date = value.slice(0,10)
  const calendar = Date.parse(date)
  if (!Number.isFinite(calendar) || new Date(calendar).toISOString().slice(0,10) !== date) return NaN
  return Date.parse(value.replace(' ', 'T'))
}

/** 在正式查询结果中，只有显式空值表示该端未限定。起止时点都包含在内。 */
export class DimensionValidity {
  /** 仅用已校验的毫秒时点构造，未限定的端点保留为空。 */
  private constructor(private readonly start: number | undefined, private readonly end: number | undefined) {}

  /** 正式读取缺字段、无效日期或结束早于开始时，不产生可用期间。 */
  static read(row: PeriodFields): DimensionValidity | undefined {
    const start = instant(row['effective_from'])
    const end = instant(row['effective_to'])
    if (Number.isNaN(start) || Number.isNaN(end) || (start !== undefined && end !== undefined && start > end)) return undefined
    return new DimensionValidity(start, end)
  }

  /** 设计允许将来生效或保留过去的期间。新增草稿可省略未设置的两端。 */
  static validateDraft(row: PeriodFields, created: boolean): void {
    const input = created ? {effective_from: row['effective_from'] ?? null, effective_to: row['effective_to'] ?? null} : row
    if (!DimensionValidity.read(input)) throw Error('维度有效期无效，请核对生效时间和失效时间的格式及先后顺序')
  }

  /** 用当前检查时点判断，调用方在等待后须再次取时。 */
  contains(time: number): boolean {
    return Number.isFinite(time) && (this.start === undefined || time >= this.start) && (this.end === undefined || time <= this.end)
  }

  /** 同版本也须复核两端，避免选中后被推迟生效或提前失效。 */
  matches(other: DimensionValidity): boolean {
    return this.start === other.start && this.end === other.end
  }
}
