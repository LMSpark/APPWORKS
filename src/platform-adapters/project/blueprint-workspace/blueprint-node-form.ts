/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-node-form
 * 职责：把正式蓝图行投影成节点表单，并算出相对当前行的 wire 差异。
 * 边界：不写 DataView。字段是否可读、可写由调用方在写入前复核。
 */
import type { ProjectBlueprintRecord, ProjectBlueprintTreeNodeData } from '@spark-appworks/spark-project-model'
import { decodeProjectBlueprintRows, encodeProjectBlueprintFields } from '@spark-appworks/spark-project-model'

type OptionalFormFields<T> = { [Key in keyof T]?: T[Key] | undefined }
export type BlueprintNodeFormData = Omit<ProjectBlueprintTreeNodeData, 'capability' | 'navigation' | 'dataSpace' | 'prototype'> & {
  capability: OptionalFormFields<ProjectBlueprintTreeNodeData['capability']>
  navigation?: OptionalFormFields<NonNullable<ProjectBlueprintTreeNodeData['navigation']>> | undefined
  dataSpace?: OptionalFormFields<NonNullable<ProjectBlueprintTreeNodeData['dataSpace']>> | undefined
  prototype?: OptionalFormFields<NonNullable<ProjectBlueprintTreeNodeData['prototype']>> | undefined
}

/** Fully preflighted target identity and patch, ready for synchronous overlay staging. */
export type BlueprintNodeDataBatchItem = Readonly<{
  nodeId: string
  key: string | number
  patch: Readonly<Record<string, unknown>>
  node: BlueprintNodeFormData
}>

const NAVIGATION_FIELDS = ['FunName', 'FunOrderValue', 'NavigationImageWxz', 'NavigationUrl', 'MobileUrl', 'NavigationType', 'ChildItemLocation',
  'NavigationShowType', 'HorizontalAlignment', 'IsShowAtNav', 'IsShowChildItem', 'BeginGroup']

function sameWireValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (typeof left === 'number' || typeof right === 'number') {
    if (left === null || left === undefined || right === null || right === undefined
      || (typeof left === 'string' && !left.trim()) || (typeof right === 'string' && !right.trim())) return false
    return Number(left) === Number(right)
  }
  return String(left ?? '') === String(right ?? '')
}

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
  return Object.entries(nextWire).filter(([field, value]) => !sameWireValue(currentWire[field], value))
}
