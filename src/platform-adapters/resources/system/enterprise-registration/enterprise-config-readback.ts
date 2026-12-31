/**
 * @module app:platform-adapters/resources/system/enterprise-registration/enterprise-config-readback
 * 职责：在保存前后按原企业键核验本次实际修改的配置字段。
 * 边界：沿各自原企业查询 owner。比较依据仅随本次操作保留，不用于写入或显示。
 * AI用途：提交前比较原值，确认后按同一企业键复核实际修改的字段。
 */
import {APPLICATION_CATALOG_PROJECT_ID} from '@/platform-adapters/application-access/application-scope'
import {DataFieldMember, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 企业配置编辑与回读共用的持久字段。 */
export const ENTERPRISE_CONFIG_FIELDS = ['loginPolicy', 'ent_config'] as const
/** 企业配置中决定登录落点的正式 JSON 字段和路径。 */
export const ENTERPRISE_DEFAULT_APPLICATION = {field: 'ent_config', path: ['defaultApplicationId']} as const
/** 目录只代表无应用执行域，不能成为默认项目。旧配置仍允许读取后清除。 */
export function assertDefaultApplicationTarget(applicationId: unknown): asserts applicationId is string {
  if (typeof applicationId !== 'string' || applicationId === '' || applicationId.trim() !== applicationId) {
    throw Error('企业默认应用配置格式无效，请先清除或改设企业默认项目')
  }
  if (applicationId === APPLICATION_CATALOG_PROJECT_ID) throw Error('应用目录不能设为企业默认项目')
}

/** 本次企业配置维护允许比较的持久字段名。 */
type ConfigField = typeof ENTERPRISE_CONFIG_FIELDS[number]

/** 按捕获的原值或拟提交值核对单个配置字段。 */
type ConfigValueMatch = (value: unknown) => boolean

/** 当前单次提交的企业键、已读取的原值和本次拟保存的值。 */
export type EnterpriseConfigSubmission = Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId: string
  /** 当前模型或来源声明涉及的字段集合。 */
  fields: ReadonlyArray<Readonly<{field: ConfigField; original: ConfigValueMatch; submitted: ConfigValueMatch}>>
}>

/** 区分提交前的原值核验和提交后的目标值回读。 */
type ConfigComparison = 'original' | 'submitted'
/** 指定本次比较基线和异步回读期间的作用域检查。 */
type ConfigReadCheck = Readonly<{
  /** 指定本次核验所依据的原记录。 */
  against: ConfigComparison;
  /** 采用结果或派发前必须同步检查原调用，异步返回无法阻止本次操作。 */
  assertCurrent: () => undefined
}>

/** 只接纳本次原企业查询返回的唯一正式行。 */
export function readEnterpriseConfigRow(view: DataView, enterpriseId: string): DataRow | undefined {
  const row = view.rows[0]
  if (view.primaryKey !== 'rowid' || view.dataTable?.modelBinding?.modelName !== 'Base_Enterprise_Info'
    || !row || view.queryContext['enterpriseId'] !== enterpriseId || !view.isCompleteResult(1)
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

/** 捕获本次完整持久字段的比较条件，供企业维护和默认应用两个入口共用。 */
export function configValueMatch(field: ConfigField, value: unknown): ConfigValueMatch {
  if (field !== 'ent_config') return actual => Object.is(actual, value)
  DataFieldMember.root(value)
  // 编辑成员时可从空值起步，保存核对必须保留服务返回的空值形态。
  if (value === null || value === undefined || value === '') return actual => Object.is(value, actual)
  return actual => typeof actual === 'string' && actual !== '' && DataFieldMember.equivalent(value, actual)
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
  if (against === 'original' && (view.editActionState(row) !== 'enabled'
    || submission.fields.some(item => view.fieldAccess(row, item.field).write !== 'allowed'))) {
    throw Error('本次企业配置的编辑权限或实改字段写权已变化')
  }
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
  await withQueryView(source, 'enterpriseConfigurationReadback', async probe => {
    const fields = ['rowid', ...submission.fields.map(item => item.field)]
    probe.queryContext = {...source.queryContext, enterpriseId: submission.enterpriseId}
    probe.queryConfig = {...probe.queryConfig, cacheType: 'none', fields}
    const result = await probe.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '企业配置查询未完成')
    assertEnterpriseConfigValues(probe, submission, against)
  })
}
