/**
 * @module @spark-appworks/spark-data:strategies/query/field-access-delegate
 * 职责：把当前正式查询的字段读写与行动作权限呈现为 DataView 的双通道合同（新行/既有行/子行新增草稿/本地配置）。
 * 边界：只消费原查询 owner 已给出的结果权限，不授予权限、不查询、不保存；不持有查询结果、新增登记或计算令牌，只经 QueryFieldAccessHost 读取。
 * AI用途：核对既有行和新增草稿分别使用的读取、写入和动作许可。
 */

import { isQueryRow } from '../../data-view/data-view-rows'
import type { DataTable } from '../../data-table'
import { DENIED_FIELD_ACCESS } from '../../data-view/data-view-field-access'
import type { DataViewActionState, DataViewFieldAccess } from '../../data-view/data-view-field-access'
import type { DataViewChildCreateProof, DataViewQueryResult, DataViewQueryRow } from '../../data-view/data-view-query-save-types'
import type { CommitMode, DataColumn, DataRow } from '../../types'

/** 字段访问宿主：只读入口，不暴露 `#private` 字段本身，也没有任何写入入口。 */
type QueryFieldAccessHost = Readonly<{
  /** 复核身份后的当前结果；已销毁或身份不一致时抛错。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  /** 读取 `_resultStale`。 */
  readonly isResultStale: () => boolean
  /** 判断父记录是否仍待新增确认。 */
  readonly queryParentPendingCreate: () => boolean
  /** 取得本次实际用于构造行键的字段序列。 */
  readonly getEffectivePkFields: () => string[]
  /** 区分本地配置数据与正式查询结果。 */
  readonly isLocalConfiguration: () => boolean
  /** 取得当前视图直接提交或暂存的策略。 */
  readonly getCommitMode: () => CommitMode
  /** 按列名取得目标表的字段声明。 */
  readonly getColumn: (name: string) => DataColumn | undefined
  /** 读取当前模型的列定义。 */
  readonly getColumns: () => readonly DataColumn[]
  /** 取得视图所属的表实例。 */
  readonly getDataTable: () => DataTable | null
  /** 取得允许用于准备新行的字段。 */
  readonly getNewRowFields: () => readonly string[] | undefined
  /** 取得表的主键定义。 */
  readonly getPrimaryKey: () => string
  /** 取得当前视图已装载的记录。 */
  readonly getRows: () => DataRow[]
  /** 按有效主键定义提取记录键。 */
  readonly getPkKey: (row: DataRow) => string | number | undefined
  /** 按原行键在当前结果内定位记录。 */
  readonly getRowById: (id: string | number) => DataRow | null
  /** 读取叠加编辑内容后的行。 */
  readonly getEditingRow: (id: string | number) => DataRow | null
  /** 判断指定行是否为尚未确认的新增行。 */
  readonly isPendingCreate: (id: string | number) => boolean
  /** 读取目标的删除许可。 */
  readonly getAllowDelete: () => boolean
  /** 读取 `#childCreateParents`。 */
  readonly getChildCreateParent: (id: string | number) => DataViewChildCreateProof | undefined
  /** 读取 `#queryOriginalRows`。 */
  readonly getQueryOriginalRow: (row: DataRow) => DataViewQueryRow | undefined
  /** 读取 `#computedQueryToken`。 */
  readonly getComputedQueryToken: () => object | undefined
  /** 检查目标字段是否配置了计算规则。 */
  readonly isComputedConfigured: (field: string) => boolean
  /** 读取计算列配置中的可见性约束。 */
  readonly configuredReadAccess: (row: DataRow, field: string, token: object) => boolean
  /** 读取 `#queryResultRefreshIdentity`。 */
  readonly getQueryResultRefreshIdentity: () => string | undefined
  /** 定位本次刷新所对应的查询范围。 */
  readonly refreshIdentity: () => string
}>

type QueryNewRowAccessInput = Readonly<{
  context: DataViewQueryResult
  column: DataColumn | undefined
  available: boolean
  parentKey: unknown
}>

/** 当前查询的字段访问与动作状态委托；不含状态。 */
export class QueryFieldAccessDelegate {
  /** 从宿主读取本次查询和草稿身份，每次按目标字段或动作取得访问状态。 */
  constructor(private readonly host: QueryFieldAccessHost) {}

  /** 取得新增行对应字段的访问约束。 */
  newRowFieldAccess(field: string): DataViewFieldAccess {
    if (this.host.isResultStale()) return DENIED_FIELD_ACCESS
    const context = this.host.currentQueryResult()
    if (!context || context.resultPrimaryKey === '' || context.prepareNewRow === undefined || this.host.queryParentPendingCreate()) {
      return DENIED_FIELD_ACCESS
    }
    return this.queryNewRowFieldAccess(context, field)
  }

  /** 判断当前查询是否接受显式指定新行身份。 */
  supportsExplicitIdentityCreate(): boolean {
    const context = this.host.currentQueryResult()
    const keyField = context?.resultPrimaryKey
    return context !== undefined && keyField !== undefined && keyField !== '' && !this.host.isResultStale()
      && context.prepareNewRowWithIdentity !== undefined && this.host.getEffectivePkFields().includes(keyField)
  }

  /** 检查提交时是否必须携带明确的新行身份。 */
  requiresExplicitIdentitySubmission(): boolean {
    const context = this.host.currentQueryResult()
    return context !== undefined && !this.host.isResultStale() && context.resultPrimaryKey !== undefined
      && context.resultPrimaryKey !== '' && this.host.getEffectivePkFields().includes(context.resultPrimaryKey)
  }

  private foreignRow(row: DataRow): boolean {
    return isQueryRow(row) && !this.host.getQueryOriginalRow(row)
  }

  /** 读取当前查询对指定行和字段的访问约束。 */
  fieldAccess(row: DataRow | null, field: string): DataViewFieldAccess {
    if (row && this.foreignRow(row)) return DENIED_FIELD_ACCESS
    const context = this.host.currentQueryResult()
    if (!context && row && this.host.isLocalConfiguration()) {
      const column = this.host.getColumn(field)
      const key = this.host.getPkKey(row)
      if (!column || key === undefined || !this.host.getEditingRow(key)) return DENIED_FIELD_ACCESS
      // 文件所属配置草稿通过相同字段绑定编辑；此分支没有远端身份或保存权限。
      const editable = this.host.getCommitMode() === 'staged' && !this.host.getEffectivePkFields().includes(field)
        && !column.isComputed && column.computeExpression === undefined
      const required = column.required ?? column.allowDBNull === false
      return {read: 'visible', write: editable ? 'allowed' : 'denied', required,
        component: editable ? 'editable' : 'readonly', writeMode: editable ? required ? 'required' : 'editable' : 'readonly'}
    }
    if (!context || !row) return DENIED_FIELD_ACCESS
    if (this.isPendingQueryCreation(row, context)) {
      const key = this.host.getPkKey(row), child = key === undefined ? undefined : this.host.getChildCreateParent(key)
      if (child) {
        if (child.context !== context) return DENIED_FIELD_ACCESS
        const access = this.queryNewRowFieldAccess(context, field, child.parentKey)
        return field === child.foreignKey ? {...access, write: 'denied', writeMode: 'readonly',
          component: access.read === 'invisible' ? 'hidden' : 'readonly'} : access
      }
      return this.queryNewRowFieldAccess(context, field)
    }
    if (context.columns !== undefined && !this.host.getColumn(field)) return DENIED_FIELD_ACCESS
    if (this.host.isComputedConfigured(field)) {
      const token = this.host.getComputedQueryToken()
      const read = token && this.host.configuredReadAccess(row, field, token)
        ? 'visible' : 'invisible'
      return { ...DENIED_FIELD_ACCESS, read, component: read === 'visible' ? 'readonly' : 'hidden' }
    }
    if (this.host.getPrimaryKey() === '') {
      const original = this.host.getRows().includes(row) ? this.host.getQueryOriginalRow(row) : undefined
      const read = original ? context.readFieldAccess(original, field) : 'invisible'
      return { ...DENIED_FIELD_ACCESS, read, component: read === 'invisible' ? 'hidden' : 'readonly' }
    }
    const access = context.fieldAccess(context.rowKey(row), field)
    if (!this.host.isResultStale() && this.host.getColumn(field)?.immutable !== true) return access
    return { ...access, write: 'denied', writeMode: 'readonly',
      component: access.read === 'invisible' ? 'hidden' : 'readonly' }
  }

  /** 查找新增行所适用的字段声明。 */
  queryNewRowColumn(context: DataViewQueryResult, field: string): DataColumn | undefined {
    const newRowFields = this.host.getNewRowFields()
    if (newRowFields === undefined) return this.host.getColumn(field)
    if (!newRowFields.includes(field) || !context.newRowFieldAccess) return undefined
    return this.host.getColumn(field) ?? this.host.getDataTable()?.columns.find(column => column.name === field)
  }

  private queryNewRowFieldAccess(context: DataViewQueryResult, field: string, parentKey?: unknown): DataViewFieldAccess {
    const column = parentKey === undefined ? this.queryNewRowColumn(context, field) : this.host.getColumn(field)
    const available = this.host.getQueryResultRefreshIdentity() === this.host.refreshIdentity() && !this.host.isResultStale()
    return this.resolveQueryNewRowFieldAccess(field, {context, column, available, parentKey})
  }

  /** 仅供已核对原身份的同步摄取，按尚未公布的正式结果校验新增草稿。 */
  newRowFieldAccessAfterReadback(context: DataViewQueryResult, field: string, parentKey?: unknown): DataViewFieldAccess {
    const declared = this.host.getNewRowFields()
    const projected = (context.columns ?? this.host.getColumns()).find(column => column.name === field)
    const extended = declared?.includes(field) === true && context.newRowFieldAccess !== undefined
    const column = parentKey !== undefined || declared === undefined ? projected
      : extended ? projected ?? this.host.getDataTable()?.columns.find(candidate => candidate.name === field) : undefined
    return this.resolveQueryNewRowFieldAccess(field, {context, column, available: true, parentKey})
  }

  private resolveQueryNewRowFieldAccess(field: string, input: QueryNewRowAccessInput): DataViewFieldAccess {
    const {context, column, available, parentKey} = input
    if (!column || this.host.isComputedConfigured(field) || column.isComputed) return DENIED_FIELD_ACCESS
    const editable = available && (parentKey === undefined ? context.addActionState(true)
      : context.createChildActionState(parentKey, true)) === 'enabled'
      && !this.host.getEffectivePkFields().includes(field) && !column.autoIncrement && context.isFieldReadOnly?.(field) !== true
    const required = column.required ?? column.allowDBNull === false
    const owned = parentKey === undefined ? context.newRowFieldAccess?.(field)
      : {...context.fieldAccess(parentKey, field), read: 'visible' as const}
    if (owned) {
      const writable = editable && owned.write === 'allowed'
      const requiredInput = required || owned.required
      return {...owned, required: requiredInput, write: writable ? 'allowed' : 'denied',
        component: owned.read === 'invisible' ? 'hidden' : writable ? 'editable' : 'readonly',
        writeMode: writable ? requiredInput ? 'required' : 'editable' : 'readonly'}
    }
    return {read: 'visible', write: editable ? 'allowed' : 'denied', required,
      component: editable ? 'editable' : 'readonly', writeMode: editable ? required ? 'required' : 'editable' : 'readonly'}
  }

  /** 当前视图中确实尚未进入正式查询结果的本地新增，不以缺失行权限推导。 */
  private isPendingQueryCreation(row: DataRow, context: DataViewQueryResult): boolean {
    const key = this.host.getPkKey(row)
    return key !== undefined && this.host.isPendingCreate(key) && this.host.getRowById(key) !== null
      && !context.rows.some(original => context.rowKey(original) === key)
  }

  /** 核对计算依赖的输入是否允许读取。 */
  computedInputIsVisible(row: DataRow, field: string): boolean {
    if (this.foreignRow(row)) return false
    const context = this.host.currentQueryResult()
    if (!context || !this.host.getColumns().some(column => column.name === field && !column.computeExpression && !column.isComputed)) return false
    if (!Object.hasOwn(row, field)) return false
    if (this.host.getPrimaryKey() === '') {
      const original = this.host.getQueryOriginalRow(row)
      return original !== undefined && context.readFieldAccess(original, field) === 'visible'
    }
    const key = context.rowKey(row)
    return context.fieldAccess(key, field).read === 'visible'
  }

  /** 按本次查询返回新增入口的可用状态。 */
  addActionState(available = true): DataViewActionState {
    return this.host.currentQueryResult()?.addActionState(available && !this.host.isResultStale() && !this.host.queryParentPendingCreate()) ?? 'hidden'
  }

  /** 核对目标行在本次查询中的编辑状态。 */
  editActionState(row: DataRow | null, available = true): DataViewActionState {
    if (row && this.foreignRow(row)) return 'disabled'
    const context = this.host.currentQueryResult()
    if (context && row && this.isPendingQueryCreation(row, context)) {
      return this.addActionState(available && this.host.getQueryResultRefreshIdentity() === this.host.refreshIdentity())
    }
    return context && row ? context.editActionState(context.rowKey(row), available && !this.host.isResultStale()) : 'disabled'
  }

  /** 核对目标行在本次查询中的删除许可。 */
  deleteActionState(row: DataRow | null, available = true): DataViewActionState {
    if (row && this.foreignRow(row)) return 'disabled'
    const context = this.host.currentQueryResult()
    return context && row ? context.deleteActionState(context.rowKey(row), available && !this.host.isResultStale() && this.host.getAllowDelete()) : 'disabled'
  }

  /** 按指定父行的权限判断能否新增子项。 */
  createChildActionState(row: DataRow | null, available = true): DataViewActionState {
    if (row && this.foreignRow(row)) return 'disabled'
    const context = this.host.currentQueryResult()
    return context && row ? context.createChildActionState(context.rowKey(row), available && !this.host.isResultStale()) : 'disabled'
  }

  /** 读取本次查询下视图动作的可用状态。 */
  viewActionState(row: DataRow | null, available = true): DataViewActionState {
    if (row && this.foreignRow(row)) return 'disabled'
    const context = this.host.currentQueryResult()
    return context && row ? context.viewActionState(context.rowKey(row), available) : 'disabled'
  }
}
