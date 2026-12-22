/**
 * @module @spark-appworks/spark-reference-data:dimension-directory
 * 职责：维度定义和业务分类按本次提交核对编码占用，定义另核版本、期间和状态。
 * 边界：只使用本次正式目录所属的 DataTable 和查询权限。未查到占用不保证写入时仍唯一。
 * AI用途：让所有使用同一目录模型的编辑入口复用首写预检，未知回执沿原批次核验。
 */
import {withQueryView, type DataRow, type DataTable, type DataTableQueryReferenceChange, type DataTableQuerySaveRuleGroup} from '@spark-appworks/spark-data'
import {DimensionDefinitionVersion} from './dimension-reference'

/** 按宿主正式字段合同解释启用状态，不能确认时返回空。 */
type ReadFlag = (value: unknown) => 0 | 1 | undefined

const revisionFields = ['version_no', 'effective_from', 'effective_to'] as const
const versionFields = [...revisionFields, 'status'] as const

/** 两个目录各有正式主键与编码，不从行内容猜测。 */
function directoryFields(model: string | undefined) {
  if (model === 'Bil_Dimension_Definition') return {key: 'id', field: 'definition_code', label: '维度编码'}
  if (model === 'Bil_Dimension_Biz_Category') return {key: 'rowid', field: 'biz_category_code', label: '分类编码'}
  throw Error('未登记的维度目录模型')
}

/** 保留原始值用于正式查询，比较编码时沿用目录的首尾空白处理。 */
function code(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw Error(`${label}不能为空`)
  return value
}

/** 一个派发前缀的拟用编码和对应的原查询身份。 */
type DirectoryChange = Readonly<{
  /** 同码比较时的拟用值。 */
  target?: string
  /** 已有行改码前的正式值，新增不持有原编码。 */
  prior: string | undefined
  /** 仅在修订已有定义时，与重新读取的正式版本对照。 */
  original: Readonly<DataRow> | undefined
  /** 仅验证正式主键，不持有编辑行和权限。 */
  matchesKey: DataTableQueryReferenceChange['matchesKey']
}>

// 允许原值完全一致的旧记录修正自身错误，不把相同版本但已改期的记录当作原记录。
function checkOriginal(original: Readonly<DataRow>, row: Readonly<DataRow>, readFlag: ReadFlag): void {
  if (versionFields.some(field => !Object.hasOwn(original, field) || !Object.hasOwn(row, field) ||
    original[field] === undefined || row[field] === undefined)) throw Error('原目录定义版本、有效期或状态缺失')
  const status = readFlag(original['status'])
  if (status === undefined || readFlag(row['status']) !== status) throw Error('原目录状态已变化或无法确认，请重新读取')
  if (revisionFields.every(field => Object.is(original[field], row[field]))) return
  DimensionDefinitionVersion.read(original, '原目录').assertUnchanged(row, '原目录')
}

type DirectoryProbe = Readonly<{
  /** 本次提交的原目录表。 */
  table: DataTable
  /** 编码查占用或主键查原版本，每次只执行一种筛选。 */
  lookup: 'code' | 'key'
  /** 本次派发前缀中需要相同核查的目标。 */
  changes: readonly DataTableQueryReferenceChange[]
  /** 比较原状态和刚读到的状态。 */
  readFlag: ReadFlag
}>

/** 改码与新增按原编码、拟用编码查占用。只改版本条件时按原键读，不能把同码历史版当作重复新增。 */
async function verifyDirectory({table, changes, lookup, readFlag}: DirectoryProbe): Promise<void> {
  const byKey = lookup === 'key'
  if (!changes.length) return
  const model = table.modelBinding?.modelName
  const {key, field, label} = directoryFields(model)
  const view = table.getView('default')
  if (!view || view.destroyed || view.dataTable !== table || view.primaryKey !== key || view.scopeFilter || view.filterExpression) {
    throw Error(`无法确认${label}查询范围`)
  }
  const targets = new Set<string>(), requested = new Set<string | number>()
  const edits: DirectoryChange[] = changes.map(change => {
    const matchesKey = change.matchesKey
    const original = model === 'Bil_Dimension_Definition' ? change.originalValues : undefined
    const prior = change.kind === 'update' ? code(change.originalValues?.[field], '原目录编码') : undefined
    if (byKey) {
      const rows = view.rows.filter(row => matchesKey(view.getPkKey(row)))
      const row = rows[0]
      if (!row || rows.length !== 1) throw Error('无法确认原目录定义身份')
      view.captureReadRow(row, [key])()
      const id = view.getPkKey(row)
      if (id === undefined || row[key] !== id || requested.has(id)) throw Error('原目录定义主键缺失或重复')
      requested.add(id)
      return {prior, original, matchesKey}
    }
    const raw = code(change.values[field], label), target = raw.trim()
    if (targets.has(target)) throw Error(`${label}已存在，请核对本次提交的记录`)
    targets.add(target)
    requested.add(raw)
    requested.add(target)
    if (prior !== undefined) requested.add(prior)
    return {target, prior, original, matchesKey}
  })
  // 沿用目录去首尾空白的比较方式。已读异形值只扩充精确查询，是否仍占用以新结果为准。
  if (!byKey) for (const row of view.rows) {
    if (view.fieldAccess(row, field).read !== 'visible') continue
    const value = row[field]
    if (typeof value !== 'string' || requested.has(value) || !targets.has(value.trim())) continue
    view.captureReadRow(row, [field])()
    requested.add(value)
  }
  const context = JSON.stringify(view.queryContext)
  const fields = edits.some(edit => edit.original) ? [key, field, ...versionFields] : [key, field]
  await withQueryView(view, 'directoryCode', async probe => {
    probe.sortExpression = []
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields}
    const result = await probe.loadFromServer({page: 1, pageSize: requested.size + 1,
      filter: {field: byKey ? key : field, operator: 'in', value: [...requested]}})
    if (view.destroyed || table.getView('default') !== view || view.dataTable !== table || view.primaryKey !== key ||
      table.modelBinding?.modelName !== model || view.scopeFilter || view.filterExpression || JSON.stringify(view.queryContext) !== context) {
      throw Error(`${label}查询范围已变化`)
    }
    if (!result.success || !probe.isCompleteResult()) {
      throw Error(byKey ? '无法完整核对原目录定义版本' : `无法完整核对${label}占用`, {cause: result.error ?? probe.loadingError})
    }
    probe.captureReadResult()()
    const rows = probe.rows.map(row => {
      probe.captureReadRow(row, [key, field])()
      const id = probe.getPkKey(row), value = code(row[field], label)
      if (id === undefined || id !== row[key] || !requested.has(byKey ? id : value)) throw Error(`${label}查询返回了范围外的记录`)
      return {id, value, row}
    })
    for (const edit of edits) {
      const original = edit.prior === undefined ? [] : rows.filter(row => edit.matchesKey(row.id))
      if (edit.prior !== undefined && (original.length !== 1 || original[0]?.value !== edit.prior)) {
        throw Error('原目录编码或身份已变化，请重新读取')
      }
      if (edit.original && original[0]) {
        probe.captureReadRow(original[0].row, versionFields)()
        checkOriginal(edit.original, original[0].row, readFlag)
      }
      if (edit.target && rows.some(row => row !== original[0] && row.value.trim() === edit.target)) throw Error(`${label}已存在`)
    }
  })
}

/** 装配到当前正式目录模型。只查新增、改码和定义版本相关的变更，删除及未决提交不查重。 */
export function dimensionDirectoryCodeRule(table: DataTable, readFlag: ReadFlag): DataTableQuerySaveRuleGroup {
  const model = table.modelBinding?.modelName
  const {field, label} = directoryFields(model)
  const dependencies = model === 'Bil_Dimension_Definition' ? [field, ...versionFields] : [field]
  return {
    fields: dependencies,
    validate: ({values, created, changedFields}) => {
      if (created || changedFields.includes(field)) code(values[field], label)
      if (model !== 'Bil_Dimension_Definition' || !created && changedFields.every(name => name === field)) return undefined
      const status = readFlag(values['status'])
      if (status === undefined) throw Error('维度定义状态无法确认')
      // 允许单独停用旧定义，改版、改期或启用仍须满足下游的版本和期间要求。
      if (!created && changedFields.length === 1 && changedFields[0] === 'status' && status === 0) return undefined
      DimensionDefinitionVersion.validateDraft(values, created)
      return undefined
    },
    references: {
      fields: dependencies, triggerFields: dependencies, operations: ['create', 'update'],
      validate: async ({changes}) => {
        const byCode = changes.filter(change => change.kind === 'create' || change.changedFields.includes(field))
        const byKey = changes.filter(change => change.kind === 'update' && !change.changedFields.includes(field))
        await verifyDirectory({table, changes: byCode, lookup: 'code', readFlag})
        await verifyDirectory({table, changes: byKey, lookup: 'key', readFlag})
      },
    },
  }
}
