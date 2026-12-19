/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-capture-delegate
 * 职责：把单个 DataView 的待提交状态捕获为只读预览/提交捕获，并给出恢复证据、行身份、规则行与领域变化签名；
 * 同时持有与原查询基线对账所需的行键、值比较、脏基线重置。
 * 边界：不派发保存、不校验规则、不接纳回执；写入仅限 rebase 对脏追踪的重置。
 * AI用途：比较派发前后的行键、变化签名与原查询基线，定位后续输入被误纳入提交的原因。
 */

import {assertFiniteSaveRow, sameQuerySaveValue} from '../../query/query-save-value'
import { saveRecoveryDigest } from '../../core/save-recovery-evidence'
import { dataRowFromPartial } from '../../data-view/data-view-rows'
import type { DataRow } from '../../types'
import type {
  DataViewSaveIntent, DataViewQueryResult, DataViewQueryRow, DataViewQuerySaveCapture, DataViewQuerySavePreview,
  DataViewQuerySaveRecovery, DataViewQuerySaveRecoveryEntry, DataViewQuerySaveRecoveryIdentity,
  DataViewQuerySaveRow, DataViewQuerySaveValidationInput,
} from '../../data-view/data-view-query-save-types'
import { QueryCascadeProof } from '../request/query-cascade-proof'
import { getQueryInputProof } from '../request/query-result-input'
import { isTreeReadback } from '../request/tree-draft-readback'
import type { QuerySaveHost } from './query-save-host'

/** 提交行及其修改字段；新增行取非空输入字段，既有行与唯一原查询行比较。 */
export type QuerySaveRuleRow = {
  /** 在本次操作范围内关联原行的键。 */
  id: string | number;
  /** 本项校验或处理所对应的行数据。 */
  row: DataRow;
  /** 标记该行是否为本批新建。 */
  created: boolean;
  /** 本次查询涉及的字段范围。 */
  fields: ReadonlySet<string>
}

/** 查询保存的捕获、恢复证据与基线对账委托。 */
export class QuerySaveCaptureDelegate {
  /** 从同一视图取得编辑状态和原查询行，供预览与正式捕获共同使用。 */
  constructor(private readonly host: QuerySaveHost) {}

  /** 按视图和行键冻结本次待提交的修改。 */
  captureQuerySave(ids?: Array<string | number>): DataViewQuerySaveCapture {
    this.host.assertResultWritable()
    const executor = this.host.getQueryExecutor()
    const context = this.host.currentQueryResult()
    if (executor?.save === undefined || context === undefined) throw new Error('DATA_VIEW_SAVE_OWNER: 保存需要原查询上下文及统一 owner')
    const selected = ids === undefined ? undefined : new Set(ids)
    const capture = (rowIds: ReadonlySet<string | number>, deleted = false): DataViewQuerySaveRow[] =>
      [...rowIds].filter(id => selected === undefined || selected.has(id)).map(id => {
        const row = deleted ? this.host.dirtyTracking().getPendingDeleteSnapshot(id) : this.host.getRowById(id)
        if (row === null || row === undefined) throw new Error(`DATA_VIEW_SAVE_ROW: 未找到待提交行 ${String(id)}`)
        return { id, row: this.captureRow(row, deleted) }
      })
    const added = capture(this.host.dirtyTracking().pendingCreateIds)
    const changed = capture(this.host.dirtyTracking().dirtyRowIds).filter(item => {
      const originals = context.rows.filter(row => this.querySaveKey(context, row) === this.querySaveKey(context, item.row))
      const original = originals[0]
      if (originals.length !== 1 || original === undefined || this.querySaveHasChanges(item.row, original, context)) return true
      this.rebaseQuerySaveDirty(item.id, original)
      return false
    })
    const deleted = capture(this.host.dirtyTracking().pendingDeleteIds, true)
    const table = this.host.getDataTable()
    // 正式模型在交给 owner 前核对实际差异。任一字段无权时整笔拒绝，保留编辑供用户处理。
    if (table?.modelBinding && changed.length) {
      for (const item of this.querySaveRuleRows({context, added: [], changed, deleted: []})) {
        const key = context.rowKey(item.row)
        for (const field of item.fields) {
          if (context.editActionState(key) !== 'enabled' || this.host.fieldAccess(item.row, field).write !== 'allowed') {
            throw new Error(`DATA_VIEW_SAVE_FIELD_DENIED: ${this.host.getTableName()}@${this.host.getViewId()}.${field} 未获原查询写许可`)
          }
        }
      }
    }
    const tableConfig = table?.captureExecutionConfig()
    const tracking = this.host.dirtyTracking()
    const view = this.host.getView(), proof = getQueryInputProof(view, context)
    const cascade = view.dataSet?.getParentCascades(view.tableName, view.viewId).length
    const matchesCascade = () => {
      try {return QueryCascadeProof.capture(view)?.matches(proof?.cascade) ?? false}
      catch {return false}
    }
    const originalDraft = {refreshIdentity: this.host.getQueryResultRefreshIdentity(),
      ...(added.length && (cascade || isTreeReadback(view, proof?.input)) ? {
        readback: {input: proof?.input, ...(cascade ? {matchesCascade} : {})},
      } : {}),
      created: new Map(added.flatMap(({id}) => {
        const row = tracking.getPendingCreateSnapshot(id)
        return row ? [[id, {row, explicitId: this.host.hasExplicitNewRowId(id)}] as const] : []
      })),
      deleted: new Map(deleted.flatMap(({id}) => {
        const row = tracking.getPendingDeleteSnapshot(id)
        return row ? [[id, row] as const] : []
      })),
    }
    return { executor, identity: this.host.queryIdentity(), context, added, changed, deleted, originalDraft,
      ...(tableConfig === undefined ? {} : {tableConfig}),
    }
  }

  /** 判断该记录是否需要按原行恢复。 */
  get requiresQuerySaveRowRecovery(): boolean {
    const resourceType = this.host.getDataTable()?.resourceType
    return resourceType !== 'file' && resourceType !== 'command'
  }

  /** 保留待核验的身份与字段变更摘要。 */
  captureQuerySaveRecovery(capture: DataViewQuerySavePreview): DataViewQuerySaveRecovery | undefined {
    if (!this.requiresQuerySaveRowRecovery) return undefined
    const primaryKey = capture.context.resultPrimaryKey ?? this.host.getPrimaryKey()
    const primaryKeyFields = [...this.host.getEffectivePkFields()]
    const tableName = this.host.getTableName(), viewId = this.host.getViewId()
    if (capture.added.length + capture.changed.length + capture.deleted.length === 0) {
      return Object.freeze({
        primaryKey, primaryKeyFields: Object.freeze(primaryKeyFields),
        expectedIdentities: Object.freeze({added: Object.freeze([]), changed: Object.freeze([]), deleted: Object.freeze([])}),
        entries: Object.freeze([]), changeDigest: saveRecoveryDigest({primaryKey, primaryKeyFields, entries: []}),
      })
    }

    if (!primaryKey || primaryKey === '_pk' || primaryKeyFields.length === 0
      || primaryKeyFields.some(field => !field || field === '_pk')) {
      throw new Error(`SAVE_RECOVERY_KEY_REQUIRED: ${tableName}@${viewId} 查询结果缺少可恢复正式主键`)
    }
    const rules = this.querySaveRuleRows(capture)
    const changedFields = new Map(rules.filter(item => !item.created).map(item => [item.id, [...item.fields].sort()]))
    const makeIdentity = (row: DataViewQueryRow, original: boolean): DataViewQuerySaveRecoveryIdentity => {
      const baseline = original ? capture.context.rows.filter(candidate =>
        this.querySaveKey(capture.context, candidate) === this.querySaveKey(capture.context, row)) : [row]
      if (baseline.length !== 1 || baseline[0] === undefined) {
        throw new Error(`SAVE_RECOVERY_KEY_REQUIRED: ${tableName}@${viewId} 缺少唯一原查询主键`)
      }
      const source = baseline[0]
      const values = Object.freeze(Object.fromEntries(primaryKeyFields.map(field => [field, structuredClone(source[field])])))
      const invalid = primaryKeyFields.some(field => {
        const value = values[field]
        return (typeof value !== 'string' && typeof value !== 'number')
          || (typeof value === 'string' && value.trim() === '')
          || (typeof value === 'number' && !Number.isFinite(value))
      })
      if (invalid) throw new Error(`SAVE_RECOVERY_KEY_REQUIRED: ${tableName}@${viewId} 新增或修改缺少可恢复正式主键`)
      const key = this.querySaveKey(capture.context, source)
      const onlyField = primaryKeyFields.length === 1 ? primaryKeyFields[0] : undefined
      if (key === '' || onlyField !== undefined && !Object.is(String(values[onlyField] ?? '').trim(), key)) {
        throw new Error(`SAVE_RECOVERY_KEY_REQUIRED: ${tableName}@${viewId} 行身份与正式主键不一致`)
      }
      return values
    }
    const entry = (action: DataViewQuerySaveRecoveryEntry['action'], item: DataViewQuerySaveRow): DataViewQuerySaveRecoveryEntry => {
      const identity = makeIdentity(item.row, action !== 'added')
      const fields = action === 'changed' ? changedFields.get(item.id) ?? []
        : action === 'added' ? [...new Set(Object.keys(item.row).filter(field =>
          !field.startsWith('lingma_sys_') && field !== '_pk' && !primaryKeyFields.includes(field)
          && !this.host.getComputedColumnNames().has(field)))].sort()
          : []
      const values = Object.freeze(Object.fromEntries(fields.map(field => [field, structuredClone(item.row[field])])))
      return Object.freeze({action, identity, changedFields: Object.freeze(fields),
        changeDigest: saveRecoveryDigest({action, identity, changedFields: fields, values})})
    }
    const added = Object.freeze(capture.added.map(item => entry('added', item)))
    const changed = Object.freeze(capture.changed.map(item => entry('changed', item)))
    const deleted = Object.freeze(capture.deleted.map(item => entry('deleted', item)))
    const entries = Object.freeze([...added, ...changed, ...deleted])
    return Object.freeze({
      primaryKey, primaryKeyFields: Object.freeze(primaryKeyFields),
      expectedIdentities: Object.freeze({
        added: Object.freeze(added.map(item => item.identity)),
        changed: Object.freeze(changed.map(item => item.identity)),
        deleted: Object.freeze(deleted.map(item => item.identity)),
      }),
      entries,
      changeDigest: saveRecoveryDigest({primaryKey, primaryKeyFields, entries}),
    })
  }

  /** 提交行及其修改字段；新增行取非空输入字段，既有行与唯一原查询行比较。 */
  querySaveRuleRows(capture: DataViewQuerySavePreview): QuerySaveRuleRow[] {
    const internal = (field: string): boolean => field.startsWith('lingma_sys_') || field === '_pk' || this.host.getEffectivePkFields().includes(field)
      || this.host.getComputedColumnNames().has(field)
    const added = capture.added.map(item => ({ id: item.id, row: item.row, created: true,
      fields: new Set(Object.entries(item.row).filter(([field, value]) => !internal(field)
        && value !== undefined && value !== null && value !== '').map(([field]) => field)) }))
    const changed = capture.changed.map(item => {
      if (this.querySaveKey(capture.context, item.row) === '') {
        throw new Error(`DATA_VIEW_SAVE_BASELINE: ${this.host.getTableName()}@${this.host.getViewId()} 缺少唯一原查询行`)
      }
      const originals = capture.context.rows.filter(row =>
        this.querySaveKey(capture.context, row) === this.querySaveKey(capture.context, item.row))
      const original = originals[0]
      if (originals.length !== 1 || original === undefined) {
        throw new Error(`DATA_VIEW_SAVE_BASELINE: ${this.host.getTableName()}@${this.host.getViewId()} 缺少唯一原查询行`)
      }
      const fields = new Set(Object.entries(item.row).filter(([field, value]) =>
        !field.startsWith('lingma_sys_') && (value !== undefined || capture.context.undefinedChanges === 'clear') && !this.host.getEffectivePkFields().includes(field)
        && !this.sameQuerySaveValue(value, original[field])).map(([field]) => field))
      return { id: item.id, row: item.row, created: false, fields }
    })
    return [...added, ...changed]
  }

  /** 仅比较实际变化，允许编辑覆盖被原链应用为相同的暂存行。 */
  domainSaveSignature(capture:DataViewQuerySavePreview) {
    const rows=this.querySaveRuleRows(capture)
    return [
      ...rows.filter(item=>item.created||item.fields.size>0).map(item=>({kind:item.created?'create':'update',id:item.id,row:this.host.stripComputedColumns(item.row),fields:[...item.fields].sort(),
        ...(!item.created?{original:capture.context.rows.filter(row=>this.querySaveKey(capture.context,row)===this.querySaveKey(capture.context,item.row)).map(row=>this.host.stripComputedColumns(row))}:{})})),
      ...capture.deleted.map(item=>({kind:'delete',id:item.id,row:this.host.stripComputedColumns(item.row)})),
    ]
  }

  /** 保留预检后本次捕获的实际变化，后置编辑覆盖不进入已有暂存派发。 */
  captureSaveIntent(input: DataViewQuerySaveValidationInput): (includeEditingRows: boolean) => boolean {
    const original = this.previewQuerySave(input)
    const expected = new Map(this.domainSaveSignature(original).map(change => [change.id, change]))
    return includeEditingRows => {
      const current = this.previewQuerySave({...input, includeEditingRows})
      return current.context === original.context && this.domainSaveSignature(current).every(change =>
        this.sameQuerySaveValue(change, expected.get(change.id)))
    }
  }

  /** 首派须保持全部原行及操作，只有正式字段写回可预先更新对应字段的期望值。 */
  captureCompleteSaveIntent(input: DataViewQuerySaveValidationInput): Required<DataViewSaveIntent> {
    const before = this.previewQuerySave(input)
    const kinds = ['added', 'changed', 'deleted'] as const
    const expected = kinds.map(kind => new Map(before[kind].map(item => [item.id, item.row])))
    if (input.ids && expected.reduce((total, rows) => total + rows.size, 0) !== input.ids.length) {
      throw Error('DATA_SET_SAVE_JOURNAL_CHANGED: 整组存在未捕获的原变更')
    }
    const matches = (includeEditingRows = input.includeEditingRows): boolean => {
      const current = this.previewQuerySave({...input, includeEditingRows})
      return current.context === before.context && kinds.every((kind, index) => {
        const rows = expected[index]
        return rows?.size === current[kind].length && current[kind].every(({id, row}) => {
          const original = rows.get(id)
          return original !== undefined && Object.keys(row).length === Object.keys(original).length
            && Object.keys(original).every(field => Object.hasOwn(row, field) && this.sameQuerySaveValue(row[field], original[field]))
        })
      })
    }
    return {matches, recordWriteback: ({id, field, value}) => {
      const rows = expected.find((items, index) => index < 2 && items.has(id))
      const original = rows?.get(id)
      if (!rows || !original || !matches(input.includeEditingRows)) return
      rows.set(id, {...original, [field]: structuredClone(value)})
    }}
  }

  /**
   * DataSet批次预检使用原查询主键；本地行键只用于无查询上下文的视图。
   * @param input 限定选中行及是否包含编辑覆盖，不应用任何修改。
   * @returns 待提交记录的规范化身份，不包含查询权限或行数据；无正式主键的新增不参与跨视图重复判定。
   */
  getQuerySaveRowKeys(input: DataViewQuerySaveValidationInput): readonly string[] {
    const context = this.host.currentQueryResult(), tracking = this.host.dirtyTracking()
    const selected = input.ids === undefined ? undefined : new Set(input.ids)
    const editingDelegate = this.host.editingRows()
    const ids = new Set([...tracking.pendingCreateIds, ...tracking.dirtyRowIds, ...tracking.pendingDeleteIds,
      ...input.includeEditingRows ? editingDelegate.getEditingPatchKeys() : []])
    return [...ids].filter(id => selected === undefined || selected.has(id)).map(id => {
      const row = tracking.pendingDeleteIds.has(id) ? tracking.getPendingDeleteSnapshot(id) : this.host.getRowById(id)
      if (row === null || row === undefined) throw new Error(`DATA_VIEW_SAVE_ROW: 未找到待提交行 ${String(id)}`)
      return context === undefined ? String(this.host.getPkKey(row) ?? '').trim() : this.querySaveKey(context, row)
    }).filter(key => key !== '')
  }

  /** 按当前待提交状态构造只读预览；可叠加编辑覆盖，不应用任何修改。 */
  previewQuerySave(input: DataViewQuerySaveValidationInput): DataViewQuerySavePreview {
    this.host.assertResultWritable()
    const executor = this.host.getQueryExecutor()
    const context = this.host.currentQueryResult()
    if (executor?.save === undefined || context === undefined) throw new Error('DATA_VIEW_SAVE_OWNER: 保存需要原查询上下文及统一 owner')
    const selected = input.ids === undefined ? undefined : new Set(input.ids)
    const accepts = (id: string | number): boolean => selected === undefined || selected.has(id)
    const addedIds = [...this.host.dirtyTracking().pendingCreateIds].filter(accepts)
    const deletedIds = this.host.dirtyTracking().pendingDeleteIds
    const changedIds = new Set([...this.host.dirtyTracking().dirtyRowIds].filter(accepts))
    const editingDelegate = this.host.editingRows()
    if (input.includeEditingRows) {
      for (const id of editingDelegate.getEditingPatchKeys()) if (accepts(id)) changedIds.add(id)
    }
    const rowFor = (id: string | number): DataRow => {
      const current = this.host.getRowById(id)
      if (current === null) throw new Error(`DATA_VIEW_SAVE_ROW: 未找到待提交行 ${String(id)}`)
      const overlay = input.includeEditingRows ? editingDelegate.getEditingPatchForOverlay(id) : undefined
      return this.captureRow({ ...current, ...overlay }, false)
    }
    const added = addedIds.map(id => ({ id, row: rowFor(id) }))
    const changed = [...changedIds].filter(id => !this.host.dirtyTracking().pendingCreateIds.has(id) && !deletedIds.has(id))
      .map(id => ({ id, row: rowFor(id) }))
    const deleted = [...deletedIds].filter(accepts).flatMap(id => {
      const row = this.host.dirtyTracking().getPendingDeleteSnapshot(id)
      return row === undefined ? [] : [{ id, row: dataRowFromPartial(structuredClone(row)) }]
    })
    return { context, added, changed, deleted }
  }

  /** 预检与实际捕获在比较差异前检查提交值，删除仍沿用原查询快照。 */
  private captureRow(source: DataRow, deleted: boolean): DataRow {
    const row = dataRowFromPartial(this.host.stripComputedColumns(structuredClone(source)))
    if (!deleted && this.requiresQuerySaveRowRecovery) assertFiniteSaveRow(row, `${this.host.getTableName()  }@${  this.host.getViewId()}`)
    return row
  }

  /** 生成保存时用于匹配原记录的键。 */
  querySaveKey(context: DataViewQueryResult, row: DataViewQueryRow): string {
    const value = context.rowKey(row)
    return value === undefined || value === null ? '' : String(value).trim()
  }

  /** 按保存合同判断字段值是否发生变化。 */
  sameQuerySaveValue(left: unknown, right: unknown): boolean {
    return sameQuerySaveValue(left, right)
  }

  /** 按确认结果更新基线，保留后续修改。 */
  rebaseQuerySaveDirty(id: string | number, baseline: DataViewQueryRow): void {
    const row = this.host.getRowById(id)
    if (row === null) return
    this.host.dirtyTracking().clearDirty(id)
    if (this.querySaveHasChanges(row, baseline)) this.host.dirtyTracking().markDirty(id, structuredClone(baseline))
  }

  /** 判断捕获范围内是否存在待提交差异。 */
  querySaveHasChanges(row: DataViewQueryRow, baseline: DataViewQueryRow, context = this.host.getQueryResult()): boolean {
    return Object.entries(this.host.stripComputedColumns(row)).some(([field, value]) =>
      !field.startsWith('lingma_sys_') && (value !== undefined || context?.undefinedChanges === 'clear') && !this.host.getEffectivePkFields().includes(field)
      && !this.sameQuerySaveValue(value, baseline[field]))
  }
}
