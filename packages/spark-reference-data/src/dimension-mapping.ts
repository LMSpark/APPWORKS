/**
 * @module @spark-appworks/spark-reference-data:dimension-mapping
 * 职责：核来源字段映射的原键、目标、版本与同一绑定内的唯一性。
 * 边界：数据模型与平台事件使用各自的视图和字段目录。映射版本不能充当绑定或目标定义的版本。
 * AI用途：打开、首写复核与回读时使用同一组正式字段，保留独立的历史引用。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {readBindingRows} from './dimension-binding-rows'
import {readDimensionVersion} from './dimension-reference'

const identity = ['source_field_id', 'source_field_name', 'target_definition_id', 'target_definition_code'] as const

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value).trim()
}

/** 同一绑定内，每个来源字段与目标定义的组合只能出现一次。 */
export class DimensionSourceMappings {
  /** 含未改动的生效列与顺序号。成员列按所属正式模型实际声明读取。 */
  static readonly fields = Object.freeze(['binding_id', ...identity, 'target_member_id', 'target_member_code',
    'mapping_kind', 'mapping_value', 'required_flag', 'version_no', 'sort_no'])

  /** 在原模型的保存规则中检查本行版本与常量，候选引用仍由正式列和选项视图核实。 */
  static validateDraft(row: Readonly<DataRow>): void {
    readDimensionVersion(row, '映射')
    if (text(row['mapping_kind']) === 'constant' && !text(row['mapping_value'])) throw Error('常量映射缺少映射值')
  }

  /** 以原键配对，不用编码或显示名合并不同定义。草稿必填由 DataTable 判断。 */
  static checkPairs(rows: ReadonlyArray<Readonly<DataRow>>): void {
    const pairs = new Set<string>()
    for (const [index, row] of rows.entries()) {
      const pair = JSON.stringify([text(row['source_field_id']), text(row['target_definition_id'])])
      if (pairs.has(pair)) throw Error(`第 ${index + 1} 行与已有字段维度映射重复`)
      pairs.add(pair)
    }
  }

  /** 正式查询须完整可读。只核原映射本身，不以当前候选目录覆盖历史解释。 */
  static checkRows(view: DataView, bindingId: string): void {
    const fields = this.fields.filter(field => field !== 'target_member_id' || view.getColumn(field) !== undefined)
    const rows = readBindingRows(view, bindingId, {model: 'Bil_Dimension_Source_Mapping', fields: ['id', ...fields]})
    for (const row of rows.values()) {
      if (identity.some(field => !text(row[field]) || text(row[field]) !== row[field])) throw Error('来源映射缺少准确的来源字段或目标维度身份')
      if (row['mapping_kind'] !== 'direct' && row['mapping_kind'] !== 'constant') throw Error('来源映射类型不受支持')
      this.validateDraft(row)
    }
    this.checkPairs([...rows.values()])
  }
}
