/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-validation-delegate
 * 职责：保存前的列、领域约束、引用与新增/子行输入校验，保存前按列声明写回，以及视图范围的所有权默认值。
 * 边界：不派发保存、不捕获提交行、不接纳回执；写回只经宿主的编辑态或 editRowById 管线并核当次字段写权限。
 * AI用途：排查列约束、引用校验和新增默认值，确认写回前已检查目标字段权限。
 */

import { SaveRuleValidator } from '../../validation/save-rule-validator'
import { isRecord } from '@spark-appworks/spark-utils'
import { dataRowFromPartial } from '../../data-view/data-view-rows'
import { recordSaveWriteback } from '../../data-view/data-view-save-writeback'
import type { DataTableQuerySaveRuleGroup } from '../../data-table'
import type { DataColumnOptionSource, DataRow, DataViewQueryContext } from '../../types'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import type {
  DataViewChildCreateProof, DataViewDomainReferenceGroup, DataViewQueryResult, DataViewQueryRow,
  DataViewQuerySavePreview, DataViewQuerySaveValidationInput,
} from '../../data-view/data-view-query-save-types'
import type { QuerySaveCaptureDelegate } from './query-save-capture-delegate'
import type { QuerySaveHost } from './query-save-host'

/** 校验委托装配项：同视图捕获委托，以及由协调委托提供的未确认提交判定。 */
type QuerySaveValidationOptions = Readonly<{
  /** 为当前委托提供视图或空间操作的宿主。 */
  readonly host: QuerySaveHost
  /** 负责收集保存所需的目标与变更内容。 */
  readonly capture: QuerySaveCaptureDelegate
  /** 检查是否仍有原提交待核验。 */
  readonly hasUnconfirmedSave: () => boolean
}>

/** 查询保存的校验与保存前写回委托。 */
export class QuerySaveValidationDelegate {
  private readonly host: QuerySaveHost
  private readonly capture: QuerySaveCaptureDelegate
  private readonly hasUnconfirmedSave: () => boolean

  /** 组合本视图的捕获、写回入口及未确认提交判定，供保存前校验使用。 */
  constructor(options: QuerySaveValidationOptions) {
    this.host = options.host
    this.capture = options.capture
    this.hasUnconfirmedSave = options.hasUnconfirmedSave
  }

  /** 核对实际提交列的合法性与可写性。 */
  validateQuerySaveColumns(capture: DataViewQuerySavePreview, includeEditingRows = false): void {
    this.capture.captureQuerySaveRecovery(capture)
    const validator = this.host.getValidator()
    const label = `${this.host.getTableName()}@${this.host.getViewId()}`
    const check = (row: DataRow, fields?: ReadonlySet<string>): void => {
      if (validator === undefined) return
      const columns = dataRowFromPartial(Object.fromEntries(Object.entries(row).filter(([field]) => !field.startsWith('lingma_sys_'))))
      const error = validator.validateColumns(columns, fields).errors[0]
      if (error !== undefined) throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${label}.${error.field}: ${error.message}`)
    }
    const addedFields = new Set(this.host.getDataTable()?.columns.filter(column => !column.name.startsWith('lingma_sys_'))
      .map(column => column.name))
    const deletedIds = new Set(capture.deleted.map(item => item.id))
    for (const item of capture.added) {
      const child = this.host.getChildCreateParent(item.id)
      if (child && deletedIds.has(child.parentKey)) throw new Error('DATA_VIEW_CHILD_PARENT_STALE: 不能在同一提交中删除子行的原父记录')
      if (child || this.host.getNewRowFields() !== undefined) {
        const input = Object.fromEntries(Object.entries(item.row).filter(([field]) => !this.host.getEffectivePkFields().includes(field)
          && field !== '_pk' && !field.startsWith('lingma_sys_') && !this.host.getComputedColumnNames().has(field)))
        if (child) this.validateChildCreate(capture.context, input, child)
        else this.host.preflightNewRowFields(capture.context, input)
      }
      check(item.row, addedFields)
    }
    const rules = this.capture.querySaveRuleRows(capture)
    for (const item of rules) if (!item.created) check(item.row, item.fields)
    const submitted = new Map([...capture.added, ...capture.changed].map(item => [item.id, item.row]))
    const deleted = this.host.dirtyTracking().pendingDeleteIds
    const retained = this.host.getRows().flatMap(row => {
      const id = this.host.getPkKey(row)
      if (id === undefined) return [row]
      if (deleted.has(id)) return []
      return [submitted.get(id) ?? (includeEditingRows ? this.host.editingRows().getEditingRow(id) ?? row : row)]
    })
    const declared = this.host.getQueryConfig().fields
    const columns = [...new Map([...this.host.getColumns(), ...(this.host.getNewRowFields() ?? []).flatMap(field => {
      const column = this.host.queryNewRowColumn(capture.context, field)
      return column ? [column] : []
    })].map(column => [column.name, column])).values()]
    SaveRuleValidator.check({ label, columns, rows: rules, retained,
      ...(declared === undefined ? {} : { allowedFields: new Set(declared) }),
      createdExemptFields: new Set([...Object.keys(this.queryOwnershipDefaults()), ...this.host.getNewRowFields() ?? []]),
      deletes: capture.deleted.length, allowDelete: this.host.getAllowDelete() })
  }

  private validateChildCreate(context: DataViewQueryResult, row: DataViewQueryRow, proof: DataViewChildCreateProof): void {
    const parents = context.rows.filter(parent => Object.is(context.rowKey(parent), proof.parentKey)), parent = parents[0]
    if (proof.context !== context || parents.length !== 1 || !parent
      || context.createChildActionState(proof.parentKey) !== 'enabled'
      || context.readFieldAccess(parent, proof.parentField) !== 'visible'
      || !this.capture.sameQuerySaveValue(row[proof.foreignKey], parent[proof.parentField])) {
      throw new Error('DATA_VIEW_CHILD_PARENT_STALE: 子行创建的原父身份或映射已变化')
    }
    const defaults = this.queryOwnershipDefaults()
    const input = Object.fromEntries(Object.entries(row).filter(([field, value]) => {
      if (!Object.hasOwn(defaults, field)) return true
      if (!this.capture.sameQuerySaveValue(value, defaults[field])) throw new Error(`DATA_VIEW_NEW_ROW_DEFAULT_CONFLICT: ${field}`)
      return false
    }))
    this.host.preflightNewRowFields(context, input, proof.parentKey)
  }

  /** 隔离投影本模型声明的可读依赖，不把主键、权限或DataRow交给领域回调。 */
  domainReferenceChanges(capture:DataViewQuerySavePreview): DataViewDomainReferenceGroup[] {
    return (this.host.getDataTable()?.querySaveRule?.groups??[]).flatMap(rule=>{
    const references=rule.references
    if(!references)return []
    const items=[...this.capture.querySaveRuleRows(capture).map(item=>({...item,kind:item.created?'create' as const:'update' as const})),
      ...capture.deleted.map(item=>({...item,created:false,kind:'delete' as const,fields:new Set<string>()}))]
    const changes=items.flatMap(item=>{
      if(references.operations&&!references.operations.includes(item.kind))return []
      const changedFields=references.fields.filter(field=>item.fields.has(field))
      if(item.kind==='update'&&!references.triggerFields.some(field=>item.fields.has(field)))return []
      const original=item.created?undefined:capture.context.rows.filter(row=>this.capture.querySaveKey(capture.context,row)===this.capture.querySaveKey(capture.context,item.row))
      if(original&&(original.length!==1||!original[0]))throw new Error('DATA_VIEW_SAVE_BASELINE: 引用检查缺少唯一原查询行')
      const project=(row:DataRow,originalValue:boolean):Readonly<Record<string,unknown>>=>{
        const values:Record<string,unknown>={}
        for(const field of references.fields){
          if(this.host.getEffectivePkFields().includes(field)||!this.host.getColumns().some(column=>column.name===field)||this.host.getQueryConfig().fields!==undefined&&!this.host.getQueryConfig().fields?.includes(field)
            ||this.host.fieldAccess(item.row,field).read!=='visible'||!item.created&&(!Object.hasOwn(row,field)||row[field]===undefined&&!(!originalValue&&item.kind==='update'&&item.fields.has(field)&&capture.context.undefinedChanges==='clear')))throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${this.host.getTableName()}@${this.host.getViewId()}.${field}: 引用依赖不可读或缺失`)
          values[field]=structuredClone(row[field])
        }
        return Object.freeze(values)
      }
      return [Object.freeze({kind:item.kind,values:project(item.kind==='delete'&&original?.[0]?original[0]:item.row,item.kind==='delete'),changedFields:Object.freeze(changedFields),
        ...(original?.[0]===undefined || item.kind==='update' && references.includeOriginalValues===false ? {} : {originalValues:project(original[0],true)}),matchesKey:(value:unknown)=>value===item.id})]
    })
    return changes.length?[{rule,changes}]:[]
    })
  }

  /** 领域约束只消费本次精确提交行；依赖值隔离，不暴露原查询凭据或修改捕获。 */
  validateQuerySaveDomain(capture: DataViewQuerySavePreview): void {
    const tableName = this.host.getTableName(), viewId = this.host.getViewId()
    for(const rule of this.host.getDataTable()?.querySaveRule?.groups??[]){
    for (const item of this.capture.querySaveRuleRows(capture)) {
      const changedFields = rule.fields.filter(field => item.fields.has(field))
      if (!item.created && !changedFields.length) continue
      const values: Record<string, unknown> = {}
      for (const field of rule.fields) {
        if (this.host.getEffectivePkFields().includes(field)) throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${tableName}@${viewId}.${field}: 领域约束不能读取行身份字段`)
        if (!this.host.getColumns().some(column => column.name === field) || this.host.getQueryConfig().fields !== undefined && !this.host.getQueryConfig().fields?.includes(field)
          || this.host.fieldAccess(item.row, field).read !== 'visible') throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${tableName}@${viewId}.${field}: 领域约束依赖不可读`)
        if (!item.created && (!Object.hasOwn(item.row, field) || item.row[field] === undefined && !(item.fields.has(field) && capture.context.undefinedChanges === 'clear'))) {
          throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${tableName}@${viewId}.${field}: 领域约束依赖未返回正式值`)
        }
        values[field] = structuredClone(item.row[field])
      }
      const validate: (...args: Parameters<DataTableQuerySaveRuleGroup['validate']>) => unknown = rule.validate
      const result: unknown = validate(Object.freeze({values: Object.freeze(values), changedFields: Object.freeze(changedFields), created: item.created}))
      if (result !== undefined) {
        void Promise.resolve(result).catch(() => undefined)
        throw new Error('DATA_VIEW_SAVE_VALIDATION: 领域保存约束必须同步且不返回值')
      }
    }
    }
  }

  /** 选项引用与值函数规则；只读来源视图正式查询，不改变提交捕获。 */
  async validateQuerySaveReferences(capture: DataViewQuerySavePreview): Promise<void> {
    if (!this.host.getColumns().some(column => column.optionsView !== undefined || column.valueFunction !== undefined)) return
    await SaveRuleValidator.checkReferences({ label: `${this.host.getTableName()}@${this.host.getViewId()}`, columns: this.host.getColumns(),
      rows: this.capture.querySaveRuleRows(capture), query: this.saveRuleOptionQuery() })
  }

  private saveRuleOptionQuery(): (source: DataColumnOptionSource, fields: readonly string[], context?: DataViewQueryContext) => Promise<DataRow[]> {
    return async (source, fields, context) => {
      const viewId = source.viewId ?? 'default'
      const view = this.host.getDataSet()?.resolveOptionView(source)
      if (!view) throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${this.host.getTableName()}@${this.host.getViewId()}: 选项来源视图不存在 ${source.scope === undefined ? '' : `${source.scope}@`}${source.tableName}@${viewId}`)
      return view.queryOptionRows({ fields, ...(context === undefined ? {} : { context }) })
    }
  }

  /**
   * 保存前按列声明写回：normalize 去除首尾空白，optionsView.fill 同步匹配选项字段。
   * 写入沿编辑覆盖或脏追踪通道并核当次字段写权限；随后的预检与捕获照常校验全部规则。
   * @param input 限定选中行及写回目标是否为编辑覆盖。
   */
  prepareQuerySave(input: DataViewQuerySaveValidationInput): Promise<() => void> | undefined {
    if (this.host.getQueryExecutor() === undefined || this.host.currentQueryResult() === undefined || this.hasUnconfirmedSave()) return
    this.capture.captureQuerySaveRecovery(this.capture.previewQuerySave(input))
    if (!this.host.getColumns().some(column => column.trim === 'normalize' || column.optionsView?.fill !== undefined)) return
    return this.prepareQuerySaveWrites(input)
  }

  private async prepareQuerySaveWrites(input: DataViewQuerySaveValidationInput): Promise<() => void> {
    const preview = this.capture.previewQuerySave(input)
    const writes = await SaveRuleValidator.writes({ label: `${this.host.getTableName()}@${this.host.getViewId()}`, columns: this.host.getColumns(),
      rows: this.capture.querySaveRuleRows(preview), query: this.saveRuleOptionQuery() })
    const assertUnchanged = (expected: DataViewQuerySavePreview): void => {
      const current = this.capture.previewQuerySave(input)
      if (current.context !== expected.context || !this.capture.sameQuerySaveValue(
        [current.added, current.changed, current.deleted], [expected.added, expected.changed, expected.deleted])) {
        throw new Error('DATA_VIEW_SAVE_STALE: 保存校验期间编辑或查询身份已变化，请重新保存')
      }
    }
    assertUnchanged(preview)
    for (const write of writes) {
      const row = input.includeEditingRows ? this.host.editingRows().getEditingRow(write.id) : this.host.getRowById(write.id)
      if (!row || this.host.fieldAccess(row, write.field).write !== 'allowed') {
        throw new Error(`DATA_VIEW_SAVE_VALIDATION: ${this.host.getTableName()}@${this.host.getViewId()}.${write.field}: 当前查询不允许写回该字段`)
      }
      recordSaveWriteback(this.host.getView(), write)
      if (input.includeEditingRows) this.host.updateEditingValue(write.id, write.field, write.value)
      else await this.host.editRowById(write.id, { [write.field]: write.value })
    }
    const prepared = this.capture.previewQuerySave(input)
    return () => assertUnchanged(prepared)
  }

  /** 视图范围唯一确定的非主键字段值：常驻范围、自身过滤与查询级联中 AND 连接的 eq（或单值 in）条件；GetInputParam 取本视图 queryContext。 */
  queryOwnershipDefaults(): Record<string, unknown> {
    const filters = [this.host.getScopeFilter(), this.host.getFilterExpression()].filter(filter => filter !== undefined)
    const ds = this.host.getDataSet()
    for (const rel of ds?.getParentCascades(this.host.getTableName(), this.host.getViewId()) ?? []) {
      let resolved: DataViewFilterTree | undefined | null
      try { resolved = ds?.resolveCascadeFilter(rel) } catch { resolved = null }
      if (resolved) filters.push(resolved)
    }
    const defaults: Record<string, unknown> = {}
    const visit = (node: DataViewFilterTree): void => {
      if ('logic' in node) {
        if (node.logic === 'and') node.filters.forEach(visit)
        return
      }
      const list = node.value
      const raw: unknown = node.operator === 'eq' ? list : node.operator === 'in' && Array.isArray(list) && list.length === 1 ? list[0] : undefined
      const value: unknown = isRecord(raw) && raw['Type'] === 'GetInputParam'
        && typeof raw['ParamName'] === 'string' ? this.host.getQueryContext()[raw['ParamName']] : raw
      if (value === undefined || value === null || value === '' || typeof value === 'object' || !this.host.getView().getColumn(node.field)
        || this.host.getEffectivePkFields().includes(node.field)) return
      defaults[node.field] = value
    }
    filters.forEach(visit)
    return defaults
  }

  /** DataSet 在应用任何编辑缓冲前复用原查询列校验，不改变保存状态。 */
  assertQuerySaveColumns(input: DataViewQuerySaveValidationInput): void {
    if (this.host.isRefreshingSavedRowPermissions()) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_BUSY: 新增行权限正在回读')
    const preview = this.capture.previewQuerySave(input)
    this.validateQuerySaveColumns(preview, input.includeEditingRows)
    this.validateQuerySaveDomain(preview)
  }
}
