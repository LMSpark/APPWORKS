/**
 * @module app:views/features/governance/navigation-permission/ui/navigation-permission-grants
 * 职责：把导航节点授权行投影成可编辑授权对象，并按参考仓合同写回正式字段。
 * 边界：只处理 FunctionNodeAuth 行字段，不查询、不保存，也不把角色配置当成前端放行。
 * AI用途：核对授权对象类型、宿主互斥、功能选项和所有岗位写回。
 */
import type {DataRow} from '@spark-appworks/spark-data'

/** 授权对象类型：0 角色、1 岗位、2 人员。 */
export type NavigationGrantType = 0 | 1 | 2

/** 授权取值方式。空值表示尚未判定。 */
export type NavigationValueType = 'role' | 'flowBus' | 'dep' | 'depRank' | 'user' | ''

/** 页面上的一条导航授权。 */
export type NavigationAuthDraft = {
  rowid: string
  granttype: NavigationGrantType
  valueType: NavigationValueType
  QID: string
  QName: string
  masterId: string
  masterName: string
  mastervaluefield: string
  roleClassId: string
  roleClassName: string
  pageID: string
  FunCode: string
  functionoption: string
  selectedOptionIds: string[]
  status: number
}

const ALL_JOBS_LABEL = '所有岗位'
const GRANT_TYPES = [0, 1, 2] as const
const VALUE_TYPES = ['role', 'flowBus', 'dep', 'depRank', 'user'] as const

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

function field(row: Readonly<DataRow>, name: string): unknown {
  return row[name]
}

function grantType(value: unknown): NavigationGrantType {
  const next = typeof value === 'number' ? value : Number(text(value))
  return GRANT_TYPES.find(item => item === next) ?? 0
}

function valueType(value: unknown): NavigationValueType {
  const next = text(value)
  return VALUE_TYPES.find(item => item === next) ?? ''
}

/** 只保留当前节点仍存在的功能选项编号。 */
export function retainCurrentFunctionOptionIds(
  selectedOptionIds: readonly string[], currentOptionIds: readonly string[],
): string[] {
  const valid = new Set(currentOptionIds.map(item => item.trim()).filter(Boolean))
  const seen = new Set<string>()
  const kept: string[] = []
  for (const item of selectedOptionIds) {
    const next = item.trim()
    if (!next || seen.has(next) || !valid.has(next)) continue
    seen.add(next)
    kept.push(next)
  }
  return kept
}

/** 从逗号名单读取当前仍可见的功能选项。 */
export function readVisibleFunctionOptionIds(functionoption: unknown, currentOptionIds: readonly string[]): string[] {
  return retainCurrentFunctionOptionIds(text(functionoption).split(',').map(item => item.trim()).filter(Boolean), currentOptionIds)
}

function isAllJobsLabel(value: unknown): boolean {
  return text(value) === ALL_JOBS_LABEL
}

function isDepartmentRankAuth(row: Pick<NavigationAuthDraft, 'masterId' | 'masterName' | 'mastervaluefield' | 'roleClassId'>): boolean {
  return !text(row.masterId) && !text(row.masterName) && !text(row.mastervaluefield) && Boolean(text(row.roleClassId))
}

/** 按已存字段还原授权取值方式。 */
export function resolveAuthValueType(row: Readonly<DataRow>): NavigationValueType {
  const explicit = valueType(field(row, 'valueType'))
  if (explicit) return explicit
  const type = grantType(field(row, 'granttype'))
  const masterId = text(field(row, 'masterId'))
  const masterName = text(field(row, 'masterName'))
  const hostField = text(field(row, 'mastervaluefield'))
  if (type === 2) return 'user'
  if (type === 1) {
    if (isDepartmentRankAuth({
      masterId, masterName, mastervaluefield: hostField, roleClassId: text(field(row, 'roleClassId')),
    })) return 'depRank'
    if (masterId || masterName) return 'dep'
    if (hostField) return 'flowBus'
    return 'dep'
  }
  if (masterId || masterName) return 'role'
  if (hostField) return 'flowBus'
  return ''
}

/** 把原查询行投影成授权草稿。 */
export function projectAuthDraft(row: Readonly<DataRow>, currentOptionIds: readonly string[]): NavigationAuthDraft {
  const type = grantType(field(row, 'granttype'))
  const resolved = resolveAuthValueType(row)
  const qid = text(field(row, 'QID'))
  const qname = text(field(row, 'QName'))
  const allJobs = type === 1 && (resolved === 'depRank' || resolved === 'dep') && (!qid || isAllJobsLabel(qname))
  const selectedOptionIds = readVisibleFunctionOptionIds(field(row, 'functionoption'), currentOptionIds)
  const status = field(row, 'status')
  return {
    rowid: text(field(row, 'rowid')),
    granttype: type,
    valueType: resolved,
    QID: allJobs ? '' : qid,
    QName: allJobs ? ALL_JOBS_LABEL : qname,
    masterId: text(field(row, 'masterId')),
    masterName: text(field(row, 'masterName')),
    mastervaluefield: text(field(row, 'mastervaluefield')),
    roleClassId: text(field(row, 'roleClassId')),
    roleClassName: text(field(row, 'roleClassName')),
    pageID: text(field(row, 'pageID')),
    FunCode: text(field(row, 'FunCode')) || text(field(row, 'FunCodeID')),
    functionoption: selectedOptionIds.join(','),
    selectedOptionIds,
    status: typeof status === 'number' ? status : 1,
  }
}

/** 授权对象在列表上的显示名。 */
export function resolveAuthObjectName(row: Pick<NavigationAuthDraft, 'granttype' | 'valueType' | 'QID' | 'QName'>): string {
  if (row.granttype === 1 && (row.valueType === 'depRank' || row.valueType === 'dep') && (!row.QID || isAllJobsLabel(row.QName))) {
    return ALL_JOBS_LABEL
  }
  return row.QName || '-'
}

/** 校验草稿能否写入当前节点。宿主与宿主字段只能二选一。 */
export function assertAuthDraft(draft: NavigationAuthDraft): void {
  if (draft.masterId && draft.mastervaluefield) throw new Error('宿主与宿主字段不能同时配置')
  if (draft.granttype === 0) {
    if (!draft.roleClassId) throw new Error('请选择角色分类')
    if (!draft.QID) throw new Error('请选择角色')
    return
  }
  if (draft.granttype === 1) {
    if (draft.valueType === 'depRank' || draft.valueType === 'flowBus') {
      if (!draft.roleClassId) throw new Error('请选择机构级别')
      if (draft.valueType === 'flowBus' && !draft.QID) throw new Error('请选择岗位')
      return
    }
    if (!draft.masterId) throw new Error('请选择机构')
    return
  }
  if (!draft.QID) throw new Error('请选择人员')
}

/** 写回授权行时绑定的当前节点身份与功能选项。 */
export type NavigationAuthWriteContext = Readonly<{
  pageId: string
  funCode: string
  currentOptionIds: readonly string[]
}>

/** 把草稿写成 FunctionNodeAuth 正式字段。 */
export function encodeAuthDraft(draft: NavigationAuthDraft, context: NavigationAuthWriteContext): DataRow {
  assertAuthDraft(draft)
  const selectedOptionIds = retainCurrentFunctionOptionIds(draft.selectedOptionIds, context.currentOptionIds)
  const allJobs = draft.granttype === 1 && (draft.valueType === 'depRank' || draft.valueType === 'dep') && !draft.QID
  return {
    contenttype: 0,
    granttype: draft.granttype,
    QID: allJobs ? '' : draft.QID,
    QName: allJobs ? ALL_JOBS_LABEL : draft.QName,
    masterId: draft.valueType === 'role' || draft.valueType === 'dep' ? draft.masterId : '',
    masterName: draft.valueType === 'role' || draft.valueType === 'dep' ? draft.masterName : '',
    mastervaluefield: draft.valueType === 'flowBus' ? draft.mastervaluefield : '',
    valueType: draft.granttype === 2 ? 'user' : draft.valueType,
    roleClassId: draft.granttype === 2 ? '' : draft.roleClassId,
    roleClassName: draft.granttype === 2 ? '' : draft.roleClassName,
    pageID: context.pageId,
    FunCode: context.funCode,
    functionoption: selectedOptionIds.join(','),
    status: 1,
  }
}

/** 新建一条空白授权草稿。 */
export function emptyAuthDraft(granttype: NavigationGrantType, pageId: string, funCode: string): NavigationAuthDraft {
  return {
    rowid: '',
    granttype,
    valueType: granttype === 1 ? 'dep' : granttype === 2 ? 'user' : 'flowBus',
    QID: '',
    QName: '',
    masterId: '',
    masterName: '',
    mastervaluefield: '',
    roleClassId: '',
    roleClassName: '',
    pageID: pageId,
    FunCode: funCode,
    functionoption: '',
    selectedOptionIds: [],
    status: 1,
  }
}
