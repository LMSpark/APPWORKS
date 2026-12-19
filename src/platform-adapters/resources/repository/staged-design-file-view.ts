/**
 * @module app:lowcode/resources/repository/staged-design-file-view
 * 职责：为单文件设计视图读取查询上下文指定的目标，保存一条已读记录的修改并回读。
 * 边界：查询默认只读，允许编辑的字段须通过当前范围检查，结果未知时保留原提交与基线。
 * AI用途：核验设计保存时检查原目标及各列内容，要求原回执时不能仅凭当前值确认成功。
 */
import {
  dataSetCommandQueryResultFromLocalRows,
  DataViewSaveNotAppliedError,
  type DataRow,
  type DataView,
} from '@spark-appworks/spark-data'
import { parseJsonValue as readJsonText } from '@spark-appworks/spark-json-document'
import { isRecord } from '@spark-appworks/spark-utils'
import { DesignResourceRejection } from '@/platform-adapters/api'

/** 单文件行的列名及可选主键标记，回读时逐列核对提交内容。 */
export type StagedDesignColumn = Readonly<{
  /** 供目录定位或展示的资源名称。 */
  name: string;
  /** 标记用于唯一定位记录的主键列。 */
  primary?: boolean
}>

/** 设计文件执行器选项；表与视图由正式场景声明，执行器只负责读写本次 queryContext 目标。 */
export type StagedDesignExecutorOptions = Readonly<{
  /** 视图 queryContext 中的目标字段，同时是设计行的同名字段。 */
  scopeField: string
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId: string
  /** 原请求缺少终态时，回读只说明现态，不能按当前值结算。 */
  requireOriginalReceipt?: true
  /** 约束当前视图可用字段的列声明。 */
  columns: readonly StagedDesignColumn[]
  /** JSON文本字段按解析后的结构核验，其他字段逐值比较。 */
  jsonFields?: readonly string[]
  /** 文件定义字段的编辑授权由当次正式目录查询提供；省略仍为只读查询结果。不能用于数据库权限推导。 */
  editing?: Readonly<{fields: readonly string[]; allowed: (scopeId: string, view: DataView) => boolean}>
  /** 按目标身份装入本次编辑所需的原行。 */
  loadRow: (scopeId: string, purpose: 'open' | 'readback') => Promise<Record<string, unknown>>
  /** 将本次暂存变化交给资源写入方。 */
  persistRow: (row: Readonly<DataRow>) => Promise<void>
}>

export function parseJsonObject(raw: string): Record<string, unknown> {
  const value = parseJsonValue(raw, {})
  if (!isRecord(value)) throw new DesignResourceRejection('设计内容必须是JSON对象')
  return value
}

export function parseJsonValue(raw: string, empty: unknown): unknown {
  const trimmed = raw.trim()
  if (!trimmed) return empty
  try {return readJsonText(trimmed)} catch {throw new DesignResourceRejection('设计内容不是有效的 JSON')}
}

/** 绑定到原设计视图的查询执行器合同，承接目标读取、修改保存及待核验操作。 */
type StagedDesignExecutor = Parameters<DataView['bindQueryExecutor']>[0]

/** 读取视图当前声明的设计目标；空串表示尚未选择目标。 */
function viewScope(view: DataView, field: string): string {
  return String(view.queryContext[field] ?? '').trim()
}

/** 单文件设计执行器：保存后按原目标回读核对；结果不明保留待核验，重提只核验不重发。 */
export function createStagedDesignExecutor(options: StagedDesignExecutorOptions, guard: () => void): StagedDesignExecutor {
  const owners = new WeakMap<object, DataView>()
  const pending = new WeakMap<object, Readonly<{row: DataRow; baseline: DataRow; scope: string}>>()
  const assertScope = (view: DataView, expected: string): void => {
    guard()
    if (view.destroyed || viewScope(view, options.scopeField) !== expected) throw new Error('DESIGN_SCOPE_STALE: 设计目标已变化，请重开对应目标')
  }
  const queryResult = async (view: DataView, rows: readonly DataRow[], scope: string) => {
    const base = await dataSetCommandQueryResultFromLocalRows(view, rows, () => assertScope(view, scope))
    const editing = options.editing
    const result = editing ? {...base, fieldAccess: (key: unknown, field: string) => {
      const access = base.fieldAccess(key, field)
      const writable = access.read === 'visible' && editing.fields.includes(field) && allowed()
      return {...access, write: writable ? 'allowed' as const : 'denied' as const, component: writable ? 'editable' as const : access.component,
        writeMode: writable ? 'editable' as const : 'readonly' as const}
    }, editActionState: (key: unknown) => base.viewActionState(key) === 'enabled' && allowed() ? 'enabled' as const : 'disabled' as const} : base
    function allowed(): boolean {assertScope(view, scope); return editing?.allowed(scope, view) === true}
    owners.set(result, view)
    return result
  }
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical)
    if (isRecord(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    return value
  }
  const matches = (field: string, left: unknown, right: unknown): boolean => {
    if (!options.jsonFields?.includes(field)) return JSON.stringify(left) === JSON.stringify(right)
    try {
      if (typeof left !== 'string' || typeof right !== 'string') return false
      return JSON.stringify(canonical(readJsonText(left))) === JSON.stringify(canonical(readJsonText(right)))
    } catch {return false}
  }

  // 需要原回执的文件只能读取现态。读取一致、回到基线、出现第三种内容均不结算。
  const verifyPendingSave: NonNullable<StagedDesignExecutor['verifyPendingSave']> = async command => {
    guard()
    const change = command.changes[0]
    const captured = change && pending.get(change.context)
    const view = change && owners.get(change.context)
    if (!change || command.changes.length !== 1 || !captured || !view) throw new Error('设计缺少唯一原提交')
    change.context.assertIdentity(change.identity)
    assertScope(view, captured.scope)
    const current = await options.loadRow(captured.scope, 'readback')
    assertScope(view, captured.scope)
    if (pending.get(change.context) !== captured || current['rowid'] !== captured.scope || current[options.scopeField] !== captured.scope) {
      throw new Error('设计核验目标已变化')
    }
    const same = options.columns.every(column => matches(column.name, captured.row[column.name], current[column.name]))
    throw new Error(`DESIGN_SAVE_UNCONFIRMED: 当前设计与提交内容${same ? '一致' : '不同'}，缺少原请求终态，未重新提交`)
  }
  return {
    localAggregates: false,
    executeQuery: async target => {
      guard()
      const scope = viewScope(target, options.scopeField)
      if (!scope) return queryResult(target, [], scope)
      const row = await options.loadRow(scope, 'open')
      assertScope(target, scope)
      const pk = String(row['rowid'] ?? scope)
      if (pk !== scope || row[options.scopeField] !== scope) throw new Error('DESIGN_SCOPE_STALE: 设计回读目标不一致')
      return queryResult(target, [{...row, rowid: pk}], scope)
    },
    verifyPendingSave,
    save: async command => {
      if (options.requireOriginalReceipt && command.changes.some(change => pending.has(change.context))) {
        return verifyPendingSave(command)
      }
      guard()
      const receipts = []
      for (const change of command.changes) {
        const view = owners.get(change.context)
        if (!view) throw new Error('DESIGN_SCOPE_STALE: 设计提交缺少原查询视图')
        const scope = viewScope(view, options.scopeField)
        if (options.editing && !options.editing.allowed(scope, view)) throw new Error('DESIGN_EDIT_DENIED: 当前目录查询不允许编辑设计')
        if (change.changes.changed?.length !== 1 || change.changes.added?.length || change.changes.deleted?.length) {
          throw new Error('DESIGN_SAVE_SINGLE_ROW: 设计保存只接受一条已读取记录的修改')
        }
        const row = change.changes.changed[0]
        if (!row) throw new Error(`${view.tableName} 保存缺少编辑行`)
        change.context.assertIdentity(change.identity)
        if (row['rowid'] !== scope || row[options.scopeField] !== scope) throw new Error('DESIGN_SCOPE_STALE: 提交目标不一致')
        const recovering = pending.has(change.context)
        const original = change.context.rows.filter(item => item['rowid'] === scope && item[options.scopeField] === scope)
        const baseline = original[0]
        if (original.length !== 1 || !baseline) throw new Error('DESIGN_SCOPE_STALE: 原设计查询基线不唯一')
        const captured = pending.get(change.context) ?? {row: structuredClone(row), baseline: structuredClone(baseline), scope}
        if (!recovering) {
          // 在登记待核验提交前检查原文。已有提交只核验原件，不受后改草稿影响。
          for (const field of options.jsonFields ?? []) {
            const text = captured.row[field]
            if (typeof text !== 'string') throw new DesignResourceRejection('设计内容必须是 JSON 文本')
            parseJsonValue(text, undefined)
          }
          pending.set(change.context, captured)
          try {await options.persistRow(captured.row)}
          catch (error) {
            if (error instanceof DesignResourceRejection) pending.delete(change.context)
            throw error
          }
        }
        assertScope(view, captured.scope)
        const read = await options.loadRow(captured.scope, 'readback')
        assertScope(view, captured.scope)
        if (!options.columns.every(column => matches(column.name, captured.row[column.name], read[column.name]))) {
          if (recovering && options.columns.every(column => matches(column.name, captured.baseline[column.name], read[column.name]))) {
            pending.delete(change.context)
            throw new DataViewSaveNotAppliedError([change], 'SPARK_SAVE_NOT_APPLIED: 原设计核验仍为原查询基线；草稿保留，未重新提交')
          }
          throw new Error('DESIGN_SAVE_UNCONFIRMED: 设计回读与原提交不一致，请核验或明确放弃后重读')
        }
        const saved: DataRow = {...read}
        const fields = Object.keys(saved).filter(field => !field.startsWith('lingma_sys_'))
        receipts.push({
          metaName: change.identity.metaName,
          added: [],
          changed: [saved],
          deleted: [],
          changedFields: [fields],
          context: await queryResult(view, [saved], captured.scope),
        })
        pending.delete(change.context)
      }
      return receipts
    },
    hasUnconfirmedSave: context => pending.has(context),
    abandonUnconfirmedSave: context => {pending.delete(context)},
  }
}