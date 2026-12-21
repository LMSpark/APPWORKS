/**
 * @module @spark-appworks/spark-batch:excel-import/transform/export-projection
 * 职责：从 Excel 输出映射与启用的转换规则确定待查的物理输入列。
 * 边界：只计算字段依赖，不读取数据库。条件表达式不增加物理查询列。
 * AI用途：按同一批规则分别推导修改前后的来源字段。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {excelTransformEnumValue, isExcelTransformRuleActive, readExcelTransformConfig} from './definition'

/** PIVOT 的分组字段按去除两端空白后的名称读写，原始配置仍按原文保存。 */
export function pivotGroupFields(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((field: unknown): field is string => typeof field === 'string')) {
    throw Error('groupFields必须是字段数组')
  }
  return value.map(field => field.trim())
}

/** 同序输出不能供同序规则使用。只扣除严格先于首次使用生成的列。 */
export function projectExcelExportFields(rules: ReadonlyArray<Readonly<DataRow>>, mapped: readonly string[], phase: 'before' | 'after' = 'after'): Set<string> {
  // 旧定义无法解释时，没有一列可沿用旧证明。修正稿须逐列查证，不能回退到旧配置。
  if (phase === 'before') {
    try { return projectFields(rules, mapped) }
    catch { return new Set() }
  }
  return projectFields(rules, mapped)
}

function projectFields(rules: ReadonlyArray<Readonly<DataRow>>, mapped: readonly string[]): Set<string> {
  const inputs = new Map<string, number>(), outputs = new Map<string, number>()
  function first(columns: Map<string, number>, value: unknown, order: number): void {
    if (typeof value === 'string' && value.trim()) columns.set(value, Math.min(columns.get(value) ?? Infinity, order))
  }
  for (const row of rules) {
    if (!isExcelTransformRuleActive(row)) continue
    const {config, scope} = readExcelTransformConfig(row['config_json'])
    if (scope === 'IMPORT') continue
    const kind = excelTransformEnumValue(row['rule_type']), order = Number(row['sort_order'] ?? 0)
    if (kind === 'PIVOT') {
      for (const field of pivotGroupFields(config['groupFields'])) first(inputs, field, order)
      first(inputs, config['keyField'], order)
      first(inputs, config['valueField'], order)
      if (isRecord(config['columns'])) {
        for (const field of Object.values(config['columns'])) first(outputs, field, order)
      }
    } else if (kind === 'UNPIVOT') {
      if (Array.isArray(config['columns'])) {
        for (const column of config['columns']) if (isRecord(column)) first(inputs, column['sourceField'], order)
      }
      first(outputs, config['keyTargetField'], order)
      first(outputs, config['valueTargetField'], order)
    }
  }
  const fields = new Set(mapped.filter(field => field.trim().length > 0 && !outputs.has(field)))
  for (const [name, order] of inputs) if (order <= (outputs.get(name) ?? Infinity)) fields.add(name)
  return fields
}
