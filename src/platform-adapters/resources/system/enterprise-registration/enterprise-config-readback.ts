/**
 * @module app:platform-adapters/resources/system/enterprise-registration/enterprise-config-readback
 * 职责：在保存前后按原企业键核验本次实际修改的配置字段。
 * 边界：沿各自原企业查询 owner。比较依据仅随本次操作保留，不用于写入或显示。
 */
import {DataFieldMember, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 企业配置编辑与回读共用的持久字段。 */
export const ENTERPRISE_CONFIG_FIELDS = ['loginPolicy', 'ent_config'] as const
/** 企业配置中决定登录落点的正式 JSON 字段和路径。 */
export const ENTERPRISE_DEFAULT_APPLICATION = {field: 'ent_config', path: ['defaultApplicationId']} as const
type ConfigField = typeof ENTERPRISE_CONFIG_FIELDS[number]

type ConfigValueMatch = (value: unknown) => boolean

/** 当前单次提交的企业键、已读取的原值和本次拟保存的值。 */
export type EnterpriseConfigSubmission = Readonly<{
  enterpriseId: string
  fields: ReadonlyArray<Readonly<{field: ConfigField; original: ConfigValueMatch; submitted: ConfigValueMatch}>>
}>

type ConfigComparison = 'original' | 'submitted'
type ConfigReadCheck = Readonly<{against: ConfigComparison; assertCurrent: () => void}>

/** 只接纳本次原企业查询返回的唯一正式行。 */
export function readEnterpriseConfigRow(view: DataView, enterpriseId: string): DataRow | undefined {
  const row = view.rows[0]
  if (!row || view.queryContext['enterpriseId'] !== enterpriseId || view.countReported !== true
    || view.total !== 1 || view.rows.length !== 1 || view.nextPageAvailable === true
    || view.fieldAccess(row, 'rowid').read !== 'visible' || row['rowid'] !== enterpriseId || view.getPkKey(row) !== enterpriseId) {
    return undefined
  }
  return row
}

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

/** 按原企业主键和当前人的字段许可比较本次读取与所捕获的配置值。 */
export function assertEnterpriseConfigValues(view: DataView, submission: EnterpriseConfigSubmission, against: ConfigComparison): void {
  const row = readEnterpriseConfigRow(view, submission.enterpriseId)
  if (!row) throw Error('未读取到唯一的原企业配置记录')
  const fields = ['rowid', ...submission.fields.map(item => item.field)]
  view.captureReadRow(row, fields)()
  if (submission.fields.some(item => !Object.hasOwn(row, item.field) || row[item.field] === undefined)) {
    throw Error('原企业配置回读缺少本次修改字段')
  }
  if (submission.fields.some(item => !item[against](row[item.field]))) {
    throw Error(against === 'original' ? '原企业配置已在其他操作中更新，请重新打开后修改' : '原企业配置回读与本次提交不一致')
  }
}

/** 维护表单保留原编辑态，独立读取同模型的本次修改字段。 */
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
    assertEnterpriseConfigValues(probe, submission, against)
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}
