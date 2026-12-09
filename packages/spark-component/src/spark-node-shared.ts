/**
 * @module @spark-appworks/spark-component:spark-node-shared
 * 职责：提供 SparkNode children 元素的共享判定，供透传组件工厂与页面 children 绑定器共用。
 * 边界：只做纯类型判定，不归并节点、不绑定事件，也不改变 SparkNodeChildren 的定义。
 * AI用途：排查哪些值允许进入渲染树 children（字符串、数字或合法 SparkNode）时，用本模块确认唯一规则。
 */
import { type SparkNodeChildren, isSparkNode } from '@spark-appworks/spark-data'

/** 判定值可作为 SparkNodeChildren 元素（字符串、数字或合法 SparkNode）；对象空壳、布尔值等不得进入渲染树。 */
export function isSparkNodeChild(value: unknown): value is SparkNodeChildren[number] {
  return typeof value === 'string' || typeof value === 'number' || isSparkNode(value)
}
