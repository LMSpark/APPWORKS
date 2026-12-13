/**
 * @module @spark-appworks/spark-data:dataset/preview
 * 职责：按独立预览实例限制来源提交，允许查询和本地试填。
 * 边界：不改变正式查询权限，不按场景名称传播限制。
 * AI用途：预览实例交付给页面前调用，禁止把同一实例复用于正式办理。
 */
import type { DataSet } from './dataset'

const previews = new WeakSet<DataSet>()

/** 仅用于新装配的预览空间。限制随实例存活，不能撤销或序列化为正式配置。 */
export function restrictPreviewDataSet(dataSet: DataSet): DataSet {
  previews.add(dataSet)
  return dataSet
}

/** 在保存和来源写入前检查所属实例，独立表没有场景标记。 */
export function assertSourceWriteAllowed(dataSet: DataSet | undefined): void {
  if (dataSet && previews.has(dataSet)) throw new Error('DATASET_PREVIEW: 预览仅允许查询和本地编辑，不能提交正式数据')
}
