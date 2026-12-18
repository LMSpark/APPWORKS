/**
 * @module app:views/features/shared/record/readonly-text-fields
 * 职责：按声明顺序生成只读文本字段节点。
 * 边界：只声明字段和标签，数据与读取权限由所属视图提供。
 * AI用途：为表格或详情选择只读字段时保留原字段键。
 */
import type {SparkNode} from '@spark-appworks/spark-data'

/** 按原字段顺序生成只读文本子组件，绑定与字段权限由所属表格或详情视图提供。 */
export function readonlyTextFields(fields: Readonly<Record<string, string>>): SparkNode[] {
  return Object.entries(fields).map(([field, label]) => ({type: 'r-text', props: {field, label, readonly: true}}))
}
