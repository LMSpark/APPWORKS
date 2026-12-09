/**
 * @module app:views/features/data-platform/json-text-shared
 * 职责：数据平台设计页（Excel 导入编辑、工作流定义设计及其节点/连线面板）共用的 JSON 配置文本校验。
 * 边界：只校验文本可被严格解析为 JSON 文档，空白文本视为未填写；不保存、不规范化原文。
 * AI用途：排查 JSON 配置输入为何报“配置必须是JSON文本”或解析错误时，用本模块确认唯一校验规则。
 */
import {parseJsonDocument} from '@spark-appworks/spark-json-document'

/** 校验配置值为字符串且非空白时可解析为 JSON 文档；否则抛错。 */
export function validateJson(value: unknown): void {
  if (typeof value !== 'string') throw new Error('配置必须是JSON文本')
  if (value.trim()) parseJsonDocument(value)
}
