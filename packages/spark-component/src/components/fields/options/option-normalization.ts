/**
 * @module @spark-appworks/spark-component:components/fields/options/option-normalization
 * 职责：把原始候选转换为统一的值、标签、禁用标记及子项结构。
 * 边界：转换依赖提供的字段映射，不查询数据。
 * AI用途：检查层级项、组合标签和多选值如何规范化。
 */
// 这里不再为 JS 基础类型保留导出别名，选项值直接使用原生联合类型。

import { isRecord } from '@spark-appworks/spark-utils'
import { isPrimitiveOptionValue } from '../../option-value-shared.js'

/** 标准字段的候选项，保留显示文案、原始值、禁用状态及可选的层级子项。 */
export type FieldOption = {
    /** 展示标签。 */
label: string
    /** 当前值。 */
value: string | number | boolean
    /** 是否禁用。 */
disabled?: boolean
    /** 子节点集合。 */
children?: FieldOption[]}

/** 指定候选记录中充当显示名称、值、子项集合及禁用标记的字段。 */
export type NormalizeOptionFields = {
    /** 选项记录中提供显示文本的字段名。 */
labelField: string
    /** 选项记录中提供绑定值的字段名。 */
valueField: string
    /** 层级选项中存放下级记录的字段名。 */
childrenField: string
    /** 标记单个选项不可选的字段名。 */
disabledField: string}

export function normalizeOption(
  raw: unknown,
  fields: NormalizeOptionFields,
): FieldOption | null {
  const { labelField, valueField, childrenField, disabledField } = fields
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return { label: String(raw), value: raw }
  }
  if (!isRecord(raw)) return null

  const label = raw[labelField] ?? raw['label'] ?? raw['text'] ?? raw['name'] ?? raw[valueField] ?? raw['value']
  const value = raw[valueField] ?? raw['value'] ?? raw['id'] ?? raw['code'] ?? label
  if (label === undefined || !isPrimitiveOptionValue(value)) return null

  const rawChildren = raw[childrenField] ?? raw['children'] ?? raw['items'] ?? raw['nodes']
  const children = Array.isArray(rawChildren)
    ? rawChildren
      .map(item => normalizeOption(item, fields))
      .filter((item): item is FieldOption => item !== null)
    : []

  const rawDisabled = raw[disabledField] ?? raw['disabled']

  const option: FieldOption = {
    label: String(label),
    value,
    disabled: rawDisabled === true,
  }

  if (children.length > 0) {
    option.children = children
  }

  return option
}

export function normalizeMultiValue(value: unknown, separator = ','): Array<string | number | boolean> {
  if (Array.isArray(value)) return value.filter(isPrimitiveOptionValue)
  if (typeof value === 'string') {
    if (!value.trim()) return []
    if (separator === '') return [value]
    return value.split(separator).map(item => item.trim())
  }
  if (value === null || value === undefined || value === '') return []
  return isPrimitiveOptionValue(value) ? [value] : []
}

/** 未拆分的原值引用按类型和值查找。序列化选项沿用文本匹配。 */
export function resolveOptionLabel(options: readonly FieldOption[], value: unknown, match: 'native' | 'text'): string | undefined {
  if (match === 'text') return options.find(option => String(option.value) === String(value))?.label
  // 原生引用有多个同键候选时，不能用目录顺序选择标签。由字段声明的未匹配策略展示。
  let found: FieldOption | undefined
  for (const option of options) {
    if (option.value !== value) continue
    if (found) return undefined
    found = option
  }
  return found?.label
}

export function flattenOptions(source: FieldOption[]): FieldOption[] {
  const result: FieldOption[] = []
  for (const option of source) {
    result.push(option)
    if (option.children && option.children.length > 0) {
      result.push(...flattenOptions(option.children))
    }
  }
  return result
}
