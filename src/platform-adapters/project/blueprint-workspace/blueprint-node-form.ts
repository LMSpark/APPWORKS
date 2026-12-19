/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-node-form
 * 职责：把正式蓝图行投影成节点表单，并算出相对当前行的 wire 差异。
 * 边界：不写 DataView。字段是否可读、可写由调用方在写入前复核。
 * AI用途：生成节点表单时保留分组结构，仅把相对原行变化的字段交给编辑视图。
 */
import type { ProjectBlueprintRecord, ProjectBlueprintTreeNodeData } from '@spark-appworks/spark-project-model'
import { decodeProjectBlueprintRows, encodeProjectBlueprintFields } from '@spark-appworks/spark-project-model'
import { sameWireValue } from './blueprint-workspace-shared'

/** 允许逐字段省略或显式传入 undefined 的表单分组。 */
type OptionalFormFields<T> = { [Key in keyof T]?: T[Key] | undefined }
/** 节点表单的业务分组，保存前需与原行比较并转换字段。 */
export type BlueprintNodeFormData = Omit<ProjectBlueprintTreeNodeData, 'capability' | 'navigation' | 'dataSpace' | 'prototype'> & {
  /** 节点的名称、职责和交付信息。 */
  capability: OptionalFormFields<ProjectBlueprintTreeNodeData['capability']>
  /** 已计划的叶节点更新仅供重载后预检，不进入正式记录。 */
  expectedUpdate?: Readonly<{ name: string, memo: string, fields: Readonly<Record<string, unknown>> }>
  /** 节点关联的导航位置与展示配置。 */
  navigation?: OptionalFormFields<NonNullable<ProjectBlueprintTreeNodeData['navigation']>> | undefined
  /** 节点引用的场景和正式模型。 */
  dataSpace?: OptionalFormFields<NonNullable<ProjectBlueprintTreeNodeData['dataSpace']>> | undefined
  /** 节点的原型与内容说明。 */
  prototype?: OptionalFormFields<NonNullable<ProjectBlueprintTreeNodeData['prototype']>> | undefined
}

/** Fully preflighted target identity and patch, ready for synchronous overlay staging. */
export type BlueprintNodeDataBatchItem = Readonly<{
  /** 在应用蓝图中定位原始节点。 */
  nodeId: string
  /** 在当前执行范围定位原始操作对象的键。 */
  key: string | number
  /** 仅包含本次需要写回的蓝图字段。 */
  patch: Readonly<Record<string, unknown>>
  /** 本次处理所对应的蓝图节点。 */
  node: BlueprintNodeFormData
}>

const NAVIGATION_FIELDS = ['FunName', 'FunOrderValue', 'NavigationImageWxz', 'NavigationUrl', 'MobileUrl', 'NavigationType', 'ChildItemLocation',
  'NavigationShowType', 'HorizontalAlignment', 'IsShowAtNav', 'IsShowChildItem', 'BeginGroup']

/** 已按当前行可见字段收窄后的正式节点投影。 */
export function readBlueprintNodeForm(visible: Readonly<Record<string, unknown>>): BlueprintNodeFormData {
  const record = decodeProjectBlueprintRows([visible])[0]
  if (!record) throw new Error('蓝图 DataView 当前行无法映射正式节点')
  const readable = (field: string): boolean => Object.hasOwn(visible, field)
  const text = (field: string): string | undefined => readable(field) ? String(visible[field] ?? '') : undefined
  const number = (field: string): number | undefined => readable(field) ? Number(visible[field] ?? 0) : undefined
  const flag = (field: string): boolean | undefined => readable(field) ? Number(visible[field] ?? 0) !== 0 : undefined
  const hasNavigation = NAVIGATION_FIELDS.some(field => readable(field) && String(visible[field] ?? '').trim() !== '')
    || (['IsShowAtNav', 'IsShowChildItem', 'BeginGroup'] as const).some(field => readable(field) && flag(field) === true)
  const navigation = hasNavigation ? {
    ...(text('FunName') === undefined ? {} : { title: text('FunName') }),
    ...(number('FunOrderValue') === undefined ? {} : { order: number('FunOrderValue') }),
    ...(text('NavigationImageWxz') === undefined ? {} : { icon: text('NavigationImageWxz') }),
    ...(text('NavigationUrl') === undefined ? {} : { target: text('NavigationUrl') }),
    ...(text('MobileUrl') === undefined ? {} : { mobileTarget: text('MobileUrl') }),
    ...(text('NavigationType') === undefined ? {} : { openMode: record.navigation?.openMode }),
    ...(text('ChildItemLocation') === undefined ? {} : { placement: record.navigation?.placement }),
    ...(text('NavigationShowType') === undefined ? {} : { displayMode: text('NavigationShowType') }),
    ...(text('HorizontalAlignment') === undefined ? {} : { horizontalAlignment: text('HorizontalAlignment') }),
    ...(flag('IsShowAtNav') === undefined ? {} : { publishInMenu: flag('IsShowAtNav') }),
    ...(flag('IsShowChildItem') === undefined ? {} : { showChildren: flag('IsShowChildItem') }),
    ...(flag('BeginGroup') === undefined ? {} : { beginGroup: flag('BeginGroup') }),
  } : undefined
  const capability = {
    ...(text('name') === undefined ? {} : { name: text('name') }),
    ...(text('memo') === undefined ? {} : { description: text('memo') }),
    ...(text('funCode') === undefined ? {} : { code: text('funCode') }),
    ...(text('personCharge') === undefined ? {} : { ownerId: text('personCharge') }),
    ...(text('status') === undefined ? {} : { deliveryStatus: text('status') }),
  }
  return {
    nodeId: record.nodeId, parentNodeId: readable('prowid') ? record.parentNodeId : '', projectId: record.projectId,
    kind: readable('conType') ? record.kind : 'unknown',
    capability,
    ...(navigation === undefined ? {} : { navigation }),
    ...(record.dataSpace === undefined ? {} : { dataSpace: { ...record.dataSpace, models: record.dataSpace.models.map(model => ({ ...model })) } }),
    ...(record.prototype === undefined ? {} : { prototype: { ...record.prototype } }), source: { ...record.source },
  }
}

function toRecord(node: BlueprintNodeFormData): ProjectBlueprintRecord {
  const base = decodeProjectBlueprintRows([node.source])[0]
  if (!base) throw new Error('蓝图 DataView 当前行缺少正式 wire 投影')
  const capability = {
    name: node.capability.name ?? base.capability.name,
    ...(node.capability.description === undefined ? {} : { description: node.capability.description }),
    ...(node.capability.code === undefined ? {} : { code: node.capability.code }),
    ...(node.capability.ownerId === undefined ? {} : { ownerId: node.capability.ownerId }),
    ...(node.capability.deliveryStatus === undefined ? {} : { deliveryStatus: node.capability.deliveryStatus }),
  }
  const navigation = node.navigation === undefined ? undefined : {
    title: node.navigation.title ?? base.navigation?.title ?? '',
    order: node.navigation.order ?? base.navigation?.order ?? 0,
    ...(node.navigation.icon === undefined ? {} : { icon: node.navigation.icon }),
    ...(node.navigation.placement === undefined ? {} : { placement: node.navigation.placement }),
    ...(node.navigation.target === undefined ? {} : { target: node.navigation.target }),
    ...(node.navigation.mobileTarget === undefined ? {} : { mobileTarget: node.navigation.mobileTarget }),
    ...(node.navigation.openMode === undefined ? {} : { openMode: node.navigation.openMode }),
    ...(node.navigation.displayMode === undefined ? {} : { displayMode: node.navigation.displayMode }),
    ...(node.navigation.horizontalAlignment === undefined ? {} : { horizontalAlignment: node.navigation.horizontalAlignment }),
    publishInMenu: node.navigation.publishInMenu ?? base.navigation?.publishInMenu ?? false,
    showChildren: node.navigation.showChildren ?? base.navigation?.showChildren ?? false,
    beginGroup: node.navigation.beginGroup ?? base.navigation?.beginGroup ?? false,
  }
  const dataSpace = node.dataSpace === undefined ? undefined : {
    scenarioId: node.dataSpace.scenarioId ?? base.dataSpace?.scenarioId ?? '',
    models: node.dataSpace.models ?? base.dataSpace?.models ?? [],
  }
  const prototype = node.prototype === undefined ? undefined : {
    ...(node.prototype.htmlDescription === undefined ? {} : { htmlDescription: node.prototype.htmlDescription }),
  }
  return {
    ...base, kind: node.kind, capability,
    ...(navigation === undefined ? {} : { navigation }),
    ...(dataSpace === undefined ? {} : { dataSpace }),
    ...(prototype === undefined ? {} : { prototype }),
  }
}

/** 当前表单与下一表单的正式 wire 差异。身份与字段权限仍由调用方核对。 */
export function diffBlueprintNodeForm(input: Readonly<{
  before: BlueprintNodeFormData
  next: BlueprintNodeFormData
  fields: readonly string[]
}>): Array<readonly [string, unknown]> {
  const beforeRecord = toRecord(input.before)
  const nextRecord = toRecord(input.next)
  const currentWire: Record<string, string | number | null> = encodeProjectBlueprintFields(beforeRecord, input.fields)
  const nextWire: Record<string, string | number | null> = encodeProjectBlueprintFields(nextRecord, input.fields)
  if (input.before.navigation?.openMode === undefined) currentWire['NavigationType'] = null
  if (input.next.navigation?.openMode === undefined) nextWire['NavigationType'] = null
  if (!input.before.navigation?.displayMode?.trim()) currentWire['NavigationShowType'] = null
  if (!input.next.navigation?.displayMode?.trim()) nextWire['NavigationShowType'] = null
  const changes = Object.entries(nextWire).filter(([field, value]) => !sameWireValue(currentWire[field], value))
  const expected = input.next.expectedUpdate
  if (expected && (expected.name !== input.before.capability.name ||
    expected.memo !== (input.before.capability.description ?? '') ||
    changes.length !== Object.keys(expected.fields).length ||
    changes.some(([field, value]) => !Object.hasOwn(expected.fields, field) || !Object.is(expected.fields[field], value)))) {
    throw new Error(`蓝图更新计划已过期，请重新读取节点 ${input.next.nodeId} 后再策划`)
  }
  return changes
}
