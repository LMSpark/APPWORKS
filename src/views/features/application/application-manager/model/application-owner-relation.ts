/**
 * @module app:views/features/application/application-manager/model/application-owner-relation
 * 职责：以负责人视图自身声明的项目、角色和分类读取唯一原关系。
 * 边界：精确复核使用同表的独立 DataView，不改原表单的查询结果或编辑覆盖。
 * AI用途：核对应用键、关系键和人员引用，不能凭人员姓名确定负责人。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

/** 区分负责人关系原键与其指向的人员引用，人员值由后续流程核验。 */
export type ApplicationOwnerRelation = Readonly<{
  /** 在原视图定位当前记录的正式键。 */
  id: string | number;
  /** 当前负责人关系所指向的人员记录。 */
  person: unknown
}>

const ROLE = 'RoleIdField', CATEGORY = 'CategoryID', PERSON = 'UserIdField'

function scopedValue(owner: DataView, field: string): string | number {
  const filter: unknown = owner.scopeFilter
  const terms: readonly unknown[] = isRecord(filter) && filter['logic'] === 'and' && Array.isArray(filter['filters']) ? filter['filters'] : []
  const matches = terms.filter(term => isRecord(term) && term['field'] === field && term['operator'] === 'eq')
  const term = matches[0], value: unknown = isRecord(term) ? term['value'] : undefined
  if (matches.length !== 1 || (typeof value !== 'string' && typeof value !== 'number')) {
    throw Error(`负责人关系缺少正式${field}范围`)
  }
  return value
}

function assertSystemReference(system: unknown, appId: string, required: boolean): void {
  if (!required && (system === undefined || system === null || system === '')) return
  if (system !== appId) throw Error('负责人关系与原应用不一致')
}

/** 新增关系必须带原应用，已有关系兼容未填写的 sysId，禁止显式跨应用。 */
export function assertOwnerApplication(owner: DataView, id: string | number, appId: string): void {
  const row = owner.getEditingRow(id)
  if (owner.queryContext['appId'] !== appId || row?.['EntityPKValue'] !== appId) {
    throw Error('负责人关系与原应用不一致')
  }
  assertSystemReference(row['sysId'], appId, owner.dirtyTracking.isPendingCreate(id))
  assertRelationScope(owner, row)
}

/** 完整查询返回零或唯一关系。关系类型和身份字段均由这次结果核对。 */
export function readApplicationOwnerRelation(owner: DataView, appId: string, requireSystem = false): ApplicationOwnerRelation | undefined {
  owner.captureReadResult()()
  if (owner.rows.length > 1) throw Error('当前应用存在多条负责人关系，请核对后再编辑')
  if (!owner.isCompleteResult()) {
    throw Error('负责人关系未读全，请刷新后再编辑')
  }
  const original = owner.rows[0]
  if (!original) return undefined
  const id = owner.getPkKey(original)
  if (id === undefined || id === '' || owner.fieldAccess(original, owner.primaryKey).read !== 'visible'
    || original[owner.primaryKey] !== id || original['EntityPKValue'] !== appId) {
    throw Error('未能确认当前应用的原负责人关系')
  }
  owner.captureReadRow(original, [owner.primaryKey, 'EntityPKValue', 'sysId', ROLE, CATEGORY, PERSON])()
  assertSystemReference(original['sysId'], appId, requireSystem)
  assertRelationScope(owner, original)
  return {id, person: original[PERSON]}
}

/** 在同一正式查询范围独立读取，必要时核对当前人实际可提交的人字段。 */
export async function refreshApplicationOwnerRelation(input: Readonly<{
  owner: DataView
  appId: string
  requireWrite?: boolean
  requireSystem?: boolean
}>): Promise<ApplicationOwnerRelation | undefined> {
  const {owner, appId, requireWrite} = input
  return await withQueryView(owner, 'ownerRelation', async verification => {
    verification.queryConfig = {...verification.queryConfig, cacheType: 'none'}
    verification.queryContext = {...verification.queryContext, appId}
    const result = await verification.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '负责人关系未读取完成')
    const relation = readApplicationOwnerRelation(verification, appId, input.requireSystem)
    if (requireWrite) {
      const row = verification.rows[0]
      if (row ? verification.fieldAccess(row, PERSON).write !== 'allowed' : verification.addActionState() !== 'enabled') {
        throw Error('当前无权提交负责人关系')
      }
    }
    return relation
  })
}

/** 原关系和待提交的关系必须满足同一正式视图的角色及分类条件。 */
function assertRelationScope(owner: DataView, row: Readonly<Record<string, unknown>>): void {
  if (row[ROLE] !== scopedValue(owner, ROLE) || row[CATEGORY] !== scopedValue(owner, CATEGORY)) {
    throw Error('原负责人关系的角色或分类与本次范围不一致')
  }
}
