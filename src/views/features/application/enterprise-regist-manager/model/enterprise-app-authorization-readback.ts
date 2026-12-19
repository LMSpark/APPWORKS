/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback
 * 职责：按原授权模型复核直授、撤销前的关系和提交后的应用使用结果。
 * 边界：复用原 DataView 的查询 owner，在独立查询中核对正式键和本次可读结果。
 * AI用途：识别直授或撤销后的并发生效关系，冲突时仅重查原次结果。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 授权或撤销回执所对应的原目标和预期生效值。 */
export type EnterpriseAppAuthorizationTarget = Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId: string
  /** 明确指定请求关联的应用身份，独立于企业身份。 */
  appId: string
  /** 记录目标企业对本应用的正式使用授权结果。 */
  authorized: '0' | '1'
  /** 新增直授时与企业主键一起提交的原简称，恢复和撤销不写入。 */
  submittedShortName?: string
  /** 只核本次提交的撤销说明，未改动时不要求该字段可读。 */
  description?: unknown
}>

/** 撤销前额外验证当次字段写权限，回执确认后的读取只核对原目标。 */
type OriginalAuthorizationRelation = EnterpriseAppAuthorizationTarget & Readonly<{
  /** 在所属范围内关联原关系记录的标识。 */
  relationId: string | number;
    /** 标记当前读取用于撤销前检查，需核对原记录及写入许可。 */
    beforeRevoke?: boolean
  }>

/** 指定直授前的企业和应用，新增时须无关系，恢复时须核对唯一的原关系键。 */
type GrantCheck = Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId: string;
  /** 明确指定请求关联的应用身份，独立于企业身份。 */
  appId: string;
    /** 标明本次检查在授权提交之前进行。 */
    beforeGrant: true;
  /** 在所属范围内关联原关系记录的标识。 */
  relationId?: string | number
}>

/** 直授前查目标的所有关系，新增须为空，恢复须唯一。其他核验查原键及同目标生效关系。 */
export async function readOriginalAppAuthorization(
  source: DataView, target: OriginalAuthorizationRelation | GrantCheck, assertCurrent: () => void,
): Promise<void> {
  assertCurrent()
  const [key] = source.effectivePkFields
  if (!key || key === '_pk' || source.effectivePkFields.length !== 1) throw Error('原应用授权模型缺少唯一正式主键')
  const fields = [key, 'enterprise_id', 'app_id', 'authorized']
  const granting = 'beforeGrant' in target
  const checkDescription = !granting && Object.hasOwn(target, 'description')
  const submittedShortName = granting ? undefined : target.submittedShortName
  if (submittedShortName !== undefined) fields.push('ent_shortname')
  if (checkDescription) fields.push('description')
  await withQueryView(source, 'enterpriseAppAuthorizationReadback', async probe => {
    probe.queryContext = {...source.queryContext}
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields}
    const result = await probe.loadFromServer({page: 1, pageSize: 2, filter: {logic: 'and', filters: [
      ...(granting ? [] : [{logic: 'or' as const, filters: [
        {field: key, operator: 'eq' as const, value: target.relationId},
        {field: 'authorized', operator: 'eq' as const, value: 1},
      ]}]),
      {field: 'enterprise_id', operator: 'eq', value: target.enterpriseId},
      {field: 'app_id', operator: 'eq', value: target.appId},
    ]}})
    assertCurrent()
    if (!result.success) throw Error(result.message ?? '读取原应用授权关系失败')
    if (granting && target.relationId === undefined) {
      probe.captureReadResult()()
      if (!probe.isCompleteResult(0) || probe.addActionState() !== 'enabled') throw Error('授权关系已变化或当前不可新增，请重新核对')
      return
    }
    const row = probe.rows[0]
    if (!row || !probe.isCompleteResult(1)) {
      throw Error('未读到唯一的原企业应用授权关系')
    }
    probe.captureReadResult()()
    probe.captureReadRow(row, fields)()
    if (probe.getPkKey(row) !== target.relationId || row[key] !== target.relationId || row['enterprise_id'] !== target.enterpriseId
      || row['app_id'] !== target.appId) throw Error('回读关系与本次原目标不一致')
    if (submittedShortName !== undefined && row['ent_shortname'] !== submittedShortName) {
      throw Error('原应用授权的企业简称与本次提交不一致')
    }
    if (granting) {
      if ((row['authorized'] !== 0 && row['authorized'] !== '0') || probe.fieldAccess(row, 'authorized').write !== 'allowed') {
        throw Error('原授权已变化或当前不可恢复，请重新核对')
      }
      return
    }
    if (row['authorized'] !== target.authorized && row['authorized'] !== Number(target.authorized)) {
      throw Error('原授权状态尚未达到本次办理的预期')
    }
    if (target.beforeRevoke && (probe.fieldAccess(row, 'authorized').write !== 'allowed'
      || checkDescription && probe.fieldAccess(row, 'description').write !== 'allowed')) throw Error('当前无权修改原授权或撤销说明')
    if (checkDescription && !Object.is(row['description'], target.description)) {
      throw Error(target.beforeRevoke ? '原授权说明已变化，请重新核对' : '原授权撤销说明与本次提交不一致')
    }
  })
}
