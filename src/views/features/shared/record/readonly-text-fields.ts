import type {SparkNode} from '@spark-appworks/spark-data'

/** 按原字段顺序生成只读文本子组件，绑定与字段权限由所属表格或详情视图提供。 */
export function readonlyTextFields(fields: Readonly<Record<string, string>>): SparkNode[] {
  return Object.entries(fields).map(([field, label]) => ({type: 'r-text', props: {field, label, readonly: true}}))
}
