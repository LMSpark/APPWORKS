/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-config-readback
 * 职责：按原企业键回读已获确认的配置字段。
 * 边界：独立只读视图复用原查询 owner。比较依据仅随当前弹窗保留，不用于写入或显示。
 */
import {DataFieldMember, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 企业配置编辑与回读共用的持久字段。 */
export const ENTERPRISE_CONFIG_FIELDS = ['loginPolicy', 'ent_config'] as const
type ConfigField = typeof ENTERPRISE_CONFIG_FIELDS[number]

/** 当前单次提交的目标与字段比较依据。 */
export type EnterpriseConfigSubmission = Readonly<{
  enterpriseId: string
  fields: ReadonlyArray<Readonly<{field: ConfigField; matches: (value: unknown) => boolean}>>
}>

/** 捕获本次实际修改的字段，兼容已暂存后继续保存的原行。 */
export function captureEnterpriseConfigSubmission(
  view: DataView, enterpriseId: string, edited: Readonly<DataRow>,
): EnterpriseConfigSubmission | undefined {
  const changed = new Set([
    ...Object.keys(view.getDirtyChanges(enterpriseId)), ...Object.keys(view.getEditingPatch(enterpriseId) ?? {}),
  ])
  if (!changed.size) return undefined
  const fields = ENTERPRISE_CONFIG_FIELDS.filter(field => changed.has(field))
  if (fields.length !== changed.size) throw Error('本次配置保存包含未识别的修改字段')
  return {enterpriseId, fields: fields.map(field => {
    const expected = edited[field]
    if (field === 'ent_config') DataFieldMember.root(expected)
    return {field, matches: value => field === 'ent_config' ? DataFieldMember.equivalent(expected, value) : Object.is(expected, value)}
  })}
}

/** 同模型只回读已提交字段。须确认返回的唯一原行及字段读权限。 */
export async function readConfirmedEnterpriseConfig(
  source: DataView, submitted: EnterpriseConfigSubmission, assertCurrent: () => void,
): Promise<void> {
  assertCurrent()
  const probe = source.createQueryView(`enterpriseConfigurationReadback_${crypto.randomUUID()}`)
  try {
    const fields = ['rowid', ...submitted.fields.map(item => item.field)]
    probe.queryContext = {...source.queryContext, enterpriseId: submitted.enterpriseId}
    probe.queryConfig = {...probe.queryConfig, cacheType: 'none', fields}
    const result = await probe.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '企业配置查询未完成')
    const row = probe.rows[0]
    if (!row || probe.countReported !== true || probe.total !== 1 || probe.rows.length !== 1 || probe.nextPageAvailable === true
      || row['rowid'] !== submitted.enterpriseId || probe.getPkKey(row) !== submitted.enterpriseId) {
      throw Error('未读取到唯一的原企业配置记录')
    }
    probe.captureReadRow(row, fields)()
    if (submitted.fields.some(item => !Object.hasOwn(row, item.field) || !item.matches(row[item.field]))) {
      throw Error('原企业配置回读与本次提交不一致')
    }
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}
