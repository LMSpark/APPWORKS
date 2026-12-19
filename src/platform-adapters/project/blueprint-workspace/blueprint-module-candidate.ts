/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-module-candidate
 * 职责：核对模块候选身份和允许覆盖的内容字段，并准备根模块新增字段。
 * 边界：不写 DataView，不分配与现有行冲突的身份。
 * AI用途：生成根模块候选时先区分稳定身份字段和可覆盖的内容字段。
 */

/** Stable module identity and wire payload read from one exact candidate DataView row at dispatch. */
export type BlueprintModuleCreateCandidate = Readonly<{
  /** 配对模块创建与回读结果的候选标识。 */
  candidateId: string
  /** 标识所属树结构中的直接父级。 */
  parentNodeId: string | null
  /** 本次记录读写涉及的正式字段。 */
  fields: Readonly<Record<string, string>>
}>

/** 蓝图模块首次创建传入完整候选。仅核验时传原键和父节点，字段从原工作区已派发记录取得，禁止补发新增。 */
export type BlueprintModuleCommand = BlueprintModuleCreateCandidate | Readonly<{
  verifyOnly:true
  candidateId:string
  parentNodeId:string|null
}>

/** addModuleNode 可由调用方覆盖的内容字段。 */
export const BLUEPRINT_MODULE_OVERRIDE_FIELDS: ReadonlySet<string> = new Set(['name', 'FunName', 'memo', 'status', 'conType'])

export function sameModuleCandidate(left: BlueprintModuleCreateCandidate, right: BlueprintModuleCreateCandidate): boolean {
  return left.candidateId === right.candidateId && left.parentNodeId === right.parentNodeId
    && Object.keys(left.fields).length === Object.keys(right.fields).length
    && Object.entries(left.fields).every(([field, value]) => right.fields[field] === value)
}

/** 不允许覆盖的字段名。全部允许时返回 undefined。 */
export function unsupportedModuleOverride(fields: Readonly<Record<string, unknown>> | undefined): string | undefined {
  return Object.keys(fields ?? {}).find(field => !BLUEPRINT_MODULE_OVERRIDE_FIELDS.has(field))
}

export function assertExplicitCandidateId(candidateId: string): void {
  if (!candidateId.trim() || candidateId !== candidateId.trim()) throw new Error('蓝图 AI 候选身份无效')
}

/** 冻结页面提交的候选证明。字段必须正好是允许覆盖的字符串字段。根父节点由 isRootParent 判定。 */
export function captureModuleCandidate(
  proof: BlueprintModuleCreateCandidate,
  isRootParent: (id: string) => boolean,
): BlueprintModuleCreateCandidate {
  const candidateId = proof.candidateId
  assertExplicitCandidateId(candidateId)
  const parent = proof.parentNodeId
  if (parent !== null && (!parent.trim() || parent !== parent.trim() || isRootParent(parent))) throw new Error('蓝图 AI 候选父节点身份无效')
  const fields = proof.fields
  const keys = Object.keys(fields).sort()
  const expected = [...BLUEPRINT_MODULE_OVERRIDE_FIELDS].sort()
  if (keys.length !== expected.length || keys.some((field, index) => field !== expected[index] || typeof fields[field] !== 'string')) {
    throw new Error('蓝图 AI 候选字段与页面 DataView 行合同不一致')
  }
  return Object.freeze({ candidateId, parentNodeId: parent, fields: Object.freeze({ ...fields }) })
}

/** 根模块新增的默认正式字段。覆盖项由调用方先核对。 */
export function rootModuleFields(input: Readonly<{
  projectId: string
  overrides: Readonly<Record<string, unknown>>
  includeBeginGroup: boolean
  orderValue: (order: number, field?: string) => number | string
}>): Record<string, unknown> {
  return {
    SysId: input.projectId, prowid: '000000', name: '新模块', memo: '', funCode: '', personCharge: '', status: '',
    conType: 'Model', FunName: '新模块', FunOrderValue: input.orderValue(0), NavigationImageWxz: 'FolderOpened', NavigationUrl: '', MobileUrl: '',
    ChildItemLocation: 'Left', HorizontalAlignment: '',
    IsShowAtNav: input.orderValue(1, 'IsShowAtNav'), IsShowChildItem: input.orderValue(1, 'IsShowChildItem'),
    ...(input.includeBeginGroup ? { BeginGroup: input.orderValue(0, 'BeginGroup') } : {}),
    conid: '', htmlDesc: '',
    ...input.overrides,
  }
}
