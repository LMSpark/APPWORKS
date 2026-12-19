/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-child-node
 * 职责：准备蓝图子节点的正式字段和模块默认内容。
 * 边界：不写 DataView，不判断父行权限。
 * AI用途：在已有父节点下生成子项时按节点类型准备字段，提交交给工作区。
 */

/** Stable row identity and wire fields for one preflighted leaf. */
export type BlueprintChildNodeCreate = Readonly<{
  /** Stable explicit row identity, unique within the current project and this command. */
  nodeId: string
  /** Candidate formal wire fields; the current DataView validates every field before staging. */
  fields: Readonly<Record<string, unknown>>
}>

/** A preflighted leaf row whose parent is an existing row in the current DataView. */
export type BlueprintChildNodeCreateAtParent = BlueprintChildNodeCreate & Readonly<{
  /** 标识所属树结构中的直接父级。 */
  parentNodeId: string
}>

/** 子节点新增字段。SysId 与 prowid 由当前项目和父节点决定。 */
export function childCreateFields(input: Readonly<{
  fields: Readonly<Record<string, unknown>>
  projectId: string
  parentNodeId: string
}>): Record<string, unknown> {
  assertUnpublishedChild(input.fields)
  return { ...input.fields, SysId: input.projectId, prowid: input.parentNodeId }
}

/** 调用方字段与正式查询准备后的行都必须保持未发布。 */
export function assertUnpublishedChild(fields: Readonly<Record<string, unknown>>): void {
  const version = fields['VersionId']
  if (version !== undefined && version !== null && version !== '') throw new Error('新增节点不能携带发布指针')
}

/** 已装载同级的下一排序值。没有同级时从 0 开始。 */
export function nextSiblingOrder(orders: readonly number[]): number {
  const finite = orders.filter(Number.isFinite)
  return finite.length ? Math.max(...finite) + 1 : 0
}

/** 默认模块子节点的内容字段。排序与标志的列类型由 orderValue 决定。 */
export function moduleChildFields(input: Readonly<{
  order: number
  overrides: Readonly<Record<string, unknown>>
  includeBeginGroup: boolean
  orderValue: (order: number, field?: string) => number | string
}>): Record<string, unknown> {
  return {
    name: '新模块', FunName: '新模块', memo: '', funCode: '', personCharge: '', status: '', conType: 'Model',
    FunOrderValue: input.orderValue(input.order),
    NavigationImageWxz: 'FolderOpened', NavigationUrl: '', MobileUrl: '', ChildItemLocation: 'Left',
    HorizontalAlignment: '', IsShowAtNav: input.orderValue(0, 'IsShowAtNav'), IsShowChildItem: input.orderValue(1, 'IsShowChildItem'),
    ...(input.includeBeginGroup ? { BeginGroup: input.orderValue(0, 'BeginGroup') } : {}),
    conid: '', htmlDesc: '',
    ...input.overrides,
  }
}
