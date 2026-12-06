/**
 * @module app:views/features/application/application-manager/model/application-owner-relation
 * 职责：以负责人视图自身声明的项目、角色和分类读取唯一原关系。
 * 边界：精确复核使用同表的独立 DataView，不改原表单的查询结果或编辑覆盖。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

export type ApplicationOwnerRelation = Readonly<{id: string | number; person: unknown}>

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

/** 完整查询返回零或唯一关系。关系类型和身份字段均由这次结果核对。 */
export function readApplicationOwnerRelation(owner: DataView, appId: string): ApplicationOwnerRelation | undefined {
  owner.captureReadResult()()
  if (owner.rows.length > 1) throw Error('当前应用存在多条负责人关系，请核对后再编辑')
  if (!owner.countReported || owner.total !== owner.rows.length || owner.nextPageAvailable === true) {
    throw Error('负责人关系未读全，请刷新后再编辑')
  }
  const original = owner.rows[0]
  if (!original) return undefined
  const id = owner.getPkKey(original)
  if (id === undefined || id === '' || owner.fieldAccess(original, owner.primaryKey).read !== 'visible'
    || original[owner.primaryKey] !== id || original['EntityPKValue'] !== appId) {
    throw Error('未能确认当前应用的原负责人关系')
  }
  owner.captureReadRow(original, [owner.primaryKey, 'EntityPKValue', ROLE, CATEGORY, PERSON])()
  if (original[ROLE] !== scopedValue(owner, ROLE) || original[CATEGORY] !== scopedValue(owner, CATEGORY)) {
    throw Error('原负责人关系的角色或分类与本次范围不一致')
  }
  return {id, person: original[PERSON]}
}

/** 在同一正式查询范围独立读取，必要时核对当前人实际可提交的人字段。 */
export async function refreshApplicationOwnerRelation(input: Readonly<{
  owner: DataView
  appId: string
  requireWrite?: boolean
}>): Promise<ApplicationOwnerRelation | undefined> {
  const {owner, appId, requireWrite} = input
  const verification = owner.createQueryView(`ownerRelation_${crypto.randomUUID()}`)
  try {
    verification.queryConfig = {...verification.queryConfig, cacheType: 'none'}
    verification.queryContext = {...verification.queryContext, appId}
    const result = await verification.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '负责人关系未读取完成')
    const relation = readApplicationOwnerRelation(verification, appId)
    if (requireWrite) {
      const row = verification.rows[0]
      if (row ? verification.fieldAccess(row, PERSON).write !== 'allowed' : verification.addActionState() !== 'enabled') {
        throw Error('当前无权提交负责人关系')
      }
    }
    return relation
  } finally {verification.dataTable?.destroyView(verification.viewId)}
}
