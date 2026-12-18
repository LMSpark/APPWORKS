/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-node-form-fields
 * 职责：列出节点能力、类型、导航、数据空间及原型对应的表单字段。
 * 边界：只定位字段组，不计算字段读写许可。
 * AI用途：新增配置时核对表单分组和正式字段名，避免把节点属性都归入导航。
 */
import type { BlueprintNodeFormData } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'

export const NODE_FORM_GROUP_FIELDS: Record<string, readonly string[]> = {
  capability: ['name', 'memo', 'funCode', 'personCharge', 'status'],
  kind: ['conType'],
  navigation: ['FunName', 'FunOrderValue', 'NavigationImageWxz', 'NavigationUrl', 'MobileUrl', 'NavigationType', 'ChildItemLocation', 'NavigationShowType', 'HorizontalAlignment', 'IsShowAtNav', 'IsShowChildItem', 'BeginGroup'],
  dataSpace: ['conid'],
  prototype: ['htmlDesc'],
}

export function nodeFormGroup(node: BlueprintNodeFormData, section: string): object | undefined {
  if (section === 'capability') return node.capability
  if (section === 'navigation') return node.navigation
  if (section === 'dataSpace') return node.dataSpace
  if (section === 'prototype') return node.prototype
  return undefined
}