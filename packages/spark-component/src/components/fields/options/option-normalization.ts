/**
 * @module @spark-appworks/spark-component:components/fields/options/option-normalization
 * 职责：维护 @spark-appworks/spark-component 中 components/fields/options/option-normalization 的模块能力，围绕 FieldOption、NormalizeOptionFields 提供稳定的公开契约。
 * 边界：只覆盖当前模块职责，不把相邻包、运行时副作用或业务配置混入同一语义入口。
 * AI用途：需要定位 components/fields/options/option-normalization 的声明、导出和使用边界时，从本模块开始。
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
    /** label Field 字段。 */
labelField: string
    /** value Field 字段。 */
valueField: string
    /** children Field 字段。 */
childrenField: string
    /** disabled Field 字段。 */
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
