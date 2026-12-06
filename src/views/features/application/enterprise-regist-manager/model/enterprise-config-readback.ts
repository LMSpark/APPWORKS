/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-config-readback
 * 职责：在保存前后按原企业键核验本次实际修改的配置字段。
 * 边界：独立只读视图复用原查询 owner。比较依据仅随当前弹窗保留，不用于写入或显示。
 */
import {DataFieldMember, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 企业配置编辑与回读共用的持久字段。 */
export const ENTERPRISE_CONFIG_FIELDS = ['loginPolicy', 'ent_config'] as const
type ConfigField = typeof ENTERPRISE_CONFIG_FIELDS[number]

type ConfigValueMatch = (value: unknown) => boolean

/** 当前单次提交的企业键、已读取的原值和本次拟保存的值。 */
export type EnterpriseConfigSubmission = Readonly<{
  enterpriseId: string
  fields: ReadonlyArray<Readonly<{field: ConfigField; original: ConfigValueMatch; submitted: ConfigValueMatch}>>
}>

type ConfigReadCheck = Readonly<{against: 'original' | 'submitted'; assertCurrent: () => void}>

function changedConfigFields(view: DataView, enterpriseId: string): ConfigField[] {
  const changed = new Set([
    ...Object.keys(view.getDirtyChanges(enterpriseId)), ...Object.keys(view.getEditingPatch(enterpriseId) ?? {}),
  ])
  const fields = ENTERPRISE_CONFIG_FIELDS.filter(field => changed.has(field))
  if (fields.length !== changed.size) throw Error('本次配置保存包含未识别的修改字段')
  return fields
}

function configValueMatch(field: ConfigField, value: unknown): ConfigValueMatch {
  if (field !== 'ent_config') return actual => Object.is(actual, value)
  DataFieldMember.root(value)
  return actual => DataFieldMember.equivalent(value, actual)
}

/** 捕获本次实际修改的字段，兼容已暂存后继续保存的原行。 */
export function captureEnterpriseConfigSubmission(
  view: DataView, enterpriseId: string, rows: Readonly<{opening: DataRow; edited: DataRow}>,
): EnterpriseConfigSubmission | undefined {
  const fields = changedConfigFields(view, enterpriseId)
  if (!fields.length) return undefined
  const original = view.dirtyTracking.getOriginal(enterpriseId) ?? rows.opening
  return {enterpriseId, fields: fields.map(field => {
    if (!Object.hasOwn(original, field)) throw Error('原企业配置缺少本次修改字段')
    return {
      field,
      original: configValueMatch(field, original[field]),
      submitted: configValueMatch(field, rows.edited[field]),
    }
  })}
}

/** 异步核验期间新增、取消或改变的编辑须重新确认。 */
export function assertEnterpriseConfigDraft(
  view: DataView, submission: EnterpriseConfigSubmission, edited: Readonly<DataRow> | null | undefined,
): void {
  const fields = changedConfigFields(view, submission.enterpriseId)
  if (!edited || fields.length !== submission.fields.length
    || submission.fields.some(item => !fields.includes(item.field) || !item.submitted(edited[item.field]))) {
    throw Error('本次提交的企业配置已变化，请重新保存')
  }
}

/** 同模型只回读本次涉及的字段，证明是唯一原行且字段对当前人可见。 */
export async function verifyEnterpriseConfig(
  source: DataView, submission: EnterpriseConfigSubmission, check: ConfigReadCheck,
): Promise<void> {
  const {assertCurrent, against} = check
  assertCurrent()
  const probe = source.createQueryView(`enterpriseConfigurationReadback_${crypto.randomUUID()}`)
  try {
    const fields = ['rowid', ...submission.fields.map(item => item.field)]
    probe.queryContext = {...source.queryContext, enterpriseId: submission.enterpriseId}
    probe.queryConfig = {...probe.queryConfig, cacheType: 'none', fields}
    const result = await probe.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '企业配置查询未完成')
    const row = probe.rows[0]
    if (!row || probe.countReported !== true || probe.total !== 1 || probe.rows.length !== 1 || probe.nextPageAvailable === true
      || row['rowid'] !== submission.enterpriseId || probe.getPkKey(row) !== submission.enterpriseId) {
      throw Error('未读取到唯一的原企业配置记录')
    }
    probe.captureReadRow(row, fields)()
    if (submission.fields.some(item => !Object.hasOwn(row, item.field))) throw Error('原企业配置回读缺少本次修改字段')
    if (submission.fields.some(item => !item[against](row[item.field]))) {
      throw Error(against === 'original' ? '原企业配置已在其他操作中更新，请重新打开后修改' : '原企业配置回读与本次提交不一致')
    }
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}
