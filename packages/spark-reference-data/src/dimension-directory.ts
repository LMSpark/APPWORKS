/**
 * @module @spark-appworks/spark-reference-data:dimension-directory
 * 职责：维度定义和业务分类新增、改码时，按本次提交目标核对原编码与新占用。
 * 边界：只使用本次正式目录所属的 DataTable 和查询权限。未查到占用不保证写入时仍唯一。
 * AI用途：让所有使用同一目录模型的编辑入口复用首写预检，未知回执沿原批次核验。
 */
import {withQueryView, type DataTable, type DataTableQueryReferenceChange, type DataTableQuerySaveRuleGroup} from '@spark-appworks/spark-data'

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
  target: string
  /** 已有行改码前的正式值，新增不持有原编码。 */
  prior?: string
  /** 仅验证正式主键，不持有编辑行和权限。 */
  matchesKey: DataTableQueryReferenceChange['matchesKey']
}>

/** 仅查本次提交所涉及的编码。原行改码前必须仍可按原键和原编码唯一定位。 */
async function verifyCodes(table: DataTable, changes: readonly DataTableQueryReferenceChange[]): Promise<void> {
  const model = table.modelBinding?.modelName
  const {key, field, label} = directoryFields(model)
  const targets = new Set<string>(), requested = new Set<string>()
  const edits: DirectoryChange[] = changes.map(change => {
    const raw = code(change.values[field], label), target = raw.trim()
    if (targets.has(target)) throw Error(`${label}已存在，请核对本次提交的记录`)
    targets.add(target)
    requested.add(raw)
    requested.add(target)
    if (change.kind === 'create') return {target, matchesKey: change.matchesKey}
    const prior = code(change.originalValues?.[field], '原目录编码')
    requested.add(prior)
    return {target, prior, matchesKey: change.matchesKey}
  })
  if (!edits.length) return
  const view = table.getView('default')
  if (!view || view.destroyed || view.dataTable !== table || view.primaryKey !== key || view.scopeFilter || view.filterExpression) {
    throw Error(`无法确认${label}查询范围`)
  }
  // 沿用目录去首尾空白的比较方式。已读异形值只扩充精确查询，是否仍占用以新结果为准。
  for (const row of view.rows) {
    if (view.fieldAccess(row, field).read !== 'visible') continue
    const value = row[field]
    if (typeof value !== 'string' || requested.has(value) || !targets.has(value.trim())) continue
    view.captureReadRow(row, [field])()
    requested.add(value)
  }
  const context = JSON.stringify(view.queryContext)
  await withQueryView(view, 'directoryCode', async probe => {
    probe.sortExpression = []
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields: [key, field]}
    const result = await probe.loadFromServer({page: 1, pageSize: requested.size + 1,
      filter: {field, operator: 'in', value: [...requested]}})
    if (view.destroyed || table.getView('default') !== view || view.dataTable !== table || view.primaryKey !== key ||
      table.modelBinding?.modelName !== model || view.scopeFilter || view.filterExpression || JSON.stringify(view.queryContext) !== context) {
      throw Error(`${label}查询范围已变化`)
    }
    if (!result.success || !probe.isCompleteResult()) {
      throw Error(`无法完整核对${label}占用`, {cause: result.error ?? probe.loadingError})
    }
    probe.captureReadResult()()
    const rows = probe.rows.map(row => {
      probe.captureReadRow(row, [key, field])()
      const id = probe.getPkKey(row), value = code(row[field], label)
      if (id === undefined || id !== row[key] || !requested.has(value)) throw Error(`${label}查询返回了范围外的记录`)
      return {id, value}
    })
    for (const edit of edits) {
      const original = edit.prior === undefined ? [] : rows.filter(row => edit.matchesKey(row.id))
      if (edit.prior !== undefined && (original.length !== 1 || original[0]?.value !== edit.prior)) {
        throw Error('原目录编码或身份已变化，请重新读取')
      }
      if (rows.some(row => row !== original[0] && row.value.trim() === edit.target)) throw Error(`${label}已存在`)
    }
  })
}

/** 装配到当前正式目录模型。只在新增或编码实际变化时查询，删除及未决提交不查重。 */
export function dimensionDirectoryCodeRule(table: DataTable): DataTableQuerySaveRuleGroup {
  const {field, label} = directoryFields(table.modelBinding?.modelName)
  return {
    fields: [field],
    validate: ({values}) => {
      code(values[field], label)
      return undefined
    },
    references: {
      fields: [field], triggerFields: [field], operations: ['create', 'update'],
      validate: ({changes}) => verifyCodes(table, changes),
    },
  }
}
