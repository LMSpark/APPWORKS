/**
 * @module @spark-appworks/spark-data:strategies/query/new-row-delegate
 * 职责：把新行（含显式正式身份与树子行）经原查询 owner 准备、预检并纳入新增脏追踪，也负责移除行；独占显式身份与子行父身份两份登记。
 * 边界：不替代 crud/crud-delegate 的直提路径与 crud/local-mutation-delegate 的行变更，只经 NewRowHost 调用；不查询、不保存，回执接纳后的释放由查询保存委托经宿主窄方法触发。
 * AI用途：检查普通新增与树子行新增各自如何取得正式身份及许可。
 */

import type {
  DataViewChildCreateProof, DataViewIdentityCreateOptions, DataViewQueryIdentity, DataViewQueryResult,
} from '../../data-view/data-view-query-save-types'
import type { DataViewChildRowInput, DataViewNewRowIdentity } from '../../data-view/data-view-public-types'
import type { DataViewActionState, DataViewFieldAccess } from '../../data-view/data-view-field-access'
import type { CrudResult, DataColumn, DataRow } from '../../types'
import { sameQueryReplacementValue } from '../../data-view/data-view-query-replacement'
import { withoutPermissionWireFields } from '../../data-view/data-view-rows'

/** 新行宿主：读取与调用入口；对共享私有状态没有写入入口（登记归本委托自己持有）。 */
type NewRowHost = Readonly<{
  /** 读取所属表在数据空间内的名称。 */
  readonly getTableName: () => string
  /** 取得当前表内的视图标识。 */
  readonly getViewId: () => string
  /** 在编辑前确认结果仍有效且可写。 */
  readonly assertResultWritable: () => void
  /** 判断父记录是否仍待新增确认。 */
  readonly queryParentPendingCreate: () => boolean
  /** 读取 `#queryExecutor` 是否已绑定。 */
  readonly hasQueryExecutor: () => boolean
  /** 读取 `#queryResult` 原值，不做身份复核。 */
  readonly getQueryResult: () => DataViewQueryResult | undefined
  /** 复核身份后的当前结果；已销毁或身份不一致时抛错。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  /** 定位本次查询的模型与执行上下文。 */
  readonly queryIdentity: () => DataViewQueryIdentity
  /** 按当前查询归属提供新行初始值。 */
  readonly queryOwnershipDefaults: () => Record<string, unknown>
  /** 按保存合同判断字段值是否发生变化。 */
  readonly sameQuerySaveValue: (left: unknown, right: unknown) => boolean
  /** 判断该记录是否需要按原行恢复。 */
  readonly requiresQuerySaveRowRecovery: () => boolean
  /** 判断行操作是否需要立即提交。 */
  readonly shouldDirectCommitCrud: (operation: 'create' | 'update' | 'delete') => boolean
  /** 通过已配置的资源入口新增记录。 */
  readonly createRecord: (row: DataRow) => Promise<CrudResult<DataRow>>
  /** 通过已配置的资源入口删除记录。 */
  readonly deleteRecord: (id: string | number) => Promise<CrudResult<boolean>>
  /** 检查并准备行操作所需的主键。 */
  readonly ensurePrimaryKey: (data: Partial<DataRow>) => DataRow
  /** 取得表的主键定义。 */
  readonly getPrimaryKey: () => string
  /** 取得本次实际用于构造行键的字段序列。 */
  readonly getEffectivePkFields: () => string[]
  /** 按列名取得目标表的字段声明。 */
  readonly getColumn: (name: string) => DataColumn | undefined
  /** 读取当前模型的列定义。 */
  readonly getColumns: () => readonly DataColumn[]
  /** 取得当前视图已装载的记录。 */
  readonly getRows: () => DataRow[]
  /** 按有效主键定义提取记录键。 */
  readonly getPkKey: (row: DataRow) => string | number | undefined
  /** 读取目标的删除许可。 */
  readonly getAllowDelete: () => boolean
  /** 检查目标字段是否配置了计算规则。 */
  readonly isComputedConfigured: (field: string) => boolean
  /** 按本次查询返回新增入口的可用状态。 */
  readonly addActionState: () => DataViewActionState
  /** 按指定父行的权限判断能否新增子项。 */
  readonly createChildActionState: (row: DataRow | null) => DataViewActionState
  /** 取得新增行对应字段的访问约束。 */
  readonly newRowFieldAccess: (field: string) => DataViewFieldAccess
  /** 按回读后的新上下文核对字段能力。 */
  readonly newRowFieldAccessAfterReadback: (context: DataViewQueryResult, field: string, parentKey?: unknown) => DataViewFieldAccess
  /** 查找新增行所适用的字段声明。 */
  readonly queryNewRowColumn: (context: DataViewQueryResult, field: string) => DataColumn | undefined
  /** 向当前结果追加一行。 */
  readonly appendRow: (row: DataRow) => void
  /** 按行键移除目标记录。 */
  readonly deleteRowById: (id: string | number) => boolean
  /** 判断指定行是否为尚未确认的新增行。 */
  readonly isPendingCreate: (id: string | number) => boolean
  /** 登记待确认的新增行。 */
  readonly trackCreate: (id: string | number, row: DataRow) => void
  /** 登记本次明确删除的记录。 */
  readonly trackDelete: (id: string | number, snapshot: DataRow) => void
  /** 检查是否仍有原提交待核验。 */
  readonly hasUnconfirmedSave: () => boolean
  /** 放弃未提交的编辑补丁。 */
  readonly discardEditingRows: (ids: Array<string | number>) => number
}>

/** 原查询中的新增行身份、行值、待写补丁与可选子行证明。 */
type QueryCreateDraftInput = Readonly<{
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult
  /** 在本次操作范围内关联原行的键。 */
  id: string | number
  /** 本项校验或处理所对应的行数据。 */
  row: DataRow
  /** 仅携带本次编辑需要覆盖的字段。 */
  patch: Partial<DataRow> | undefined
  /** 保留新增子行所需的父行依据。 */
  child: DataViewChildCreateProof | undefined
}>

/** 重核子行证明所需的前后两次结果与目标行。 */
type ChildProofRebaseInput = Readonly<{
  /** 重新绑定前的查询上下文。 */
  previous: DataViewQueryResult
  /** 重新绑定时采用的查询上下文。 */
  next: DataViewQueryResult
  /** 本项校验或处理所对应的行数据。 */
  row: DataRow
}>

/** 保留父身份和映射值；动作及字段许可仍由后继结果各自判断。 */
export function rebaseChildCreateProof(proof: DataViewChildCreateProof, {previous, next, row}: ChildProofRebaseInput): DataViewChildCreateProof | undefined {
  if (proof.context !== previous) return undefined
  const findParent = (result: DataViewQueryResult) => {
    const keyField = result.resultPrimaryKey
    if (!keyField) return
    const parentKey = String(proof.parentKey).trim()
    const candidates = result.rows.filter(item => {
      const key = result.rowKey(item)
      return (typeof key === 'string' || typeof key === 'number') && String(key).trim() === parentKey
    })
    const parent = candidates.length === 1 ? candidates[0] : undefined
    return parent && Object.is(result.rowKey(parent), proof.parentKey)
      && result.readFieldAccess(parent, keyField) === 'visible' && result.readFieldAccess(parent, proof.parentField) === 'visible'
      && Object.hasOwn(parent, proof.parentField) && parent[proof.parentField] !== null && parent[proof.parentField] !== undefined ? parent : undefined
  }
  const before = findParent(previous), after = findParent(next)
  if (before && after && Object.hasOwn(row, proof.foreignKey)
    && sameQueryReplacementValue(before[proof.parentField], after[proof.parentField])
    && sameQueryReplacementValue(row[proof.foreignKey], after[proof.parentField])) return {...proof, context: next}
  return undefined
}

/** 新行创建与移除委托；独占 `explicitNewRowIds` 与 `childCreateParents` 两份登记。 */
export class NewRowDelegate {
  /** 显式身份新增在保存回执前不得被owner换成其他主键。 */
  readonly #explicitNewRowIds = new Set<string | number>()
  readonly #childCreateParents = new Map<string | number, DataViewChildCreateProof>()

  /** 使用本视图的原查询和脏追踪入口准备新增行。 */
  constructor(private readonly host: NewRowHost) {}

  /** 该新增行是否带显式正式身份登记。 */
  hasExplicitNewRowId(id: string | number): boolean { return this.#explicitNewRowIds.has(id) }

  /** 该新增行登记的父身份证明。 */
  getChildCreateParent(id: string | number): DataViewChildCreateProof | undefined { return this.#childCreateParents.get(id) }

  /** 释放该新增行的显式身份登记。 */
  forgetExplicitNewRowId(id: string | number): void { this.#explicitNewRowIds.delete(id) }

  /** 释放该新增行的父身份证明。 */
  forgetChildCreateParent(id: string | number): void { this.#childCreateParents.delete(id) }

  /** 新结果已核准原父身份后，仅在同步接纳期间替换本地父证明。 */
  replaceChildCreateParent(id: string | number, proof: DataViewChildCreateProof | undefined): void {
    if (proof) this.#childCreateParents.set(id, proof)
    else this.forgetChildCreateParent(id)
  }

  /** 同一已确认查询接纳回执时，重新核对仍待提交的子行。原映射失效时保留草稿供用户处理。 */
  rebaseRemainingChildCreates(previous: DataViewQueryResult | undefined, next: DataViewQueryResult): void {
    if (!previous || previous === next) return
    for (const [id, proof] of this.#childCreateParents) {
      if (!this.host.isPendingCreate(id)) continue
      try {
        const row = this.host.getRows().find(item => this.host.getPkKey(item) === id)
        if (!row) continue
        const fresh = rebaseChildCreateProof(proof, {previous, next, row})
        if (fresh) this.replaceChildCreateParent(id, fresh)
      } catch {
        // A sibling's receipt can be confirmed even if this unsubmitted draft cannot follow it.
      }
    }
  }

  /** 视图重置：清空两份登记。 */
  clearRegistrations(): void {
    this.#explicitNewRowIds.clear()
    this.#childCreateParents.clear()
  }

  /** 空输入没有字段可校验，普通新增保留 owner 的专属失败原因，接纳草稿前再核当次许可。 */
  private assertRootAddAllowed(): void {
    if (this.host.addActionState() !== 'enabled') throw new Error('DATA_VIEW_ADD_DISABLED: 当前正式查询不允许新增')
  }

  /** 按当前查询的新增约束创建一行。 */
  async addRow(data: Partial<DataRow>): Promise<DataRow | CrudResult<DataRow>> {
    this.host.assertResultWritable()
    let row: DataRow
    if (this.host.queryParentPendingCreate()) throw new Error('DATA_VIEW_ADD_PARENT_PENDING: 请先保存父记录')
    if (this.host.hasQueryExecutor()) {
      const context = this.host.getQueryResult()
      if (context?.prepareNewRow === undefined) throw new Error('DATA_VIEW_NEW_ROW_OWNER: 新增缺少原查询身份准备能力')
      if (context.resultPrimaryKey !== undefined) {
        const keyField = context.resultPrimaryKey
        if (keyField !== '' && Object.hasOwn(data, keyField)) {
          throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_REQUIRED: 正式主键必须通过 addRowWithIdentity 独立提交')
        }
        this.preflightNewRowFields(context, data)
      }
      row = context.prepareNewRow({ ...this.host.queryOwnershipDefaults(), ...data })
      this.assertRootAddAllowed()
    } else row = this.host.ensurePrimaryKey(data)
    return this.acceptNewRow(row)
  }

  /** 按明确指定的身份创建记录。 */
  async addRowWithIdentity(
    identity: DataViewNewRowIdentity,
    data: Partial<DataRow>,
  ): Promise<DataRow | CrudResult<DataRow>> {
    return this.addRowWithIdentityInternal(identity, data)
  }

  private async addRowWithIdentityInternal(identity: DataViewNewRowIdentity, data: Partial<DataRow>, options: DataViewIdentityCreateOptions = {mode: 'root'}): Promise<DataRow | CrudResult<DataRow>> {
    this.host.assertResultWritable()
    if (this.host.queryParentPendingCreate()) throw new Error('DATA_VIEW_ADD_PARENT_PENDING: 请先保存父记录')
    const context = this.host.currentQueryResult()
    if (context?.prepareNewRowWithIdentity === undefined) {
      throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_OWNER: 当前查询owner不支持显式正式身份新增')
    }
    const keyField = context.resultPrimaryKey
    if (typeof identity.field !== 'string' || identity.field !== keyField || !this.host.getEffectivePkFields().includes(identity.field)
      || (typeof identity.value !== 'string' && typeof identity.value !== 'number')
      || (typeof identity.value === 'string' && identity.value.trim().length === 0)
      || (typeof identity.value === 'number' && !Number.isFinite(identity.value))
      || Object.hasOwn(data, identity.field)) {
      throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_MISMATCH: 显式身份必须是当前正式结果主键且与普通字段分离')
    }
    if (options.mode === 'root') this.assertRootAddAllowed()
    this.preflightNewRowFields(context, data, options.mode === 'child' ? options.parentKey : undefined)
    const defaults = this.host.queryOwnershipDefaults()
    for (const [field, value] of Object.entries(defaults)) {
      if (Object.hasOwn(data, field) && !this.host.sameQuerySaveValue(data[field], value)) {
        throw new Error(`DATA_VIEW_NEW_ROW_DEFAULT_CONFLICT: ${field} 与当前查询归属默认值冲突`)
      }
    }
    if (this.host.getRows().some(row => Object.is(row[identity.field], identity.value))) {
      throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_DUPLICATE: 当前DataView已存在该正式身份')
    }
    if (this.host.shouldDirectCommitCrud('create')) {
      throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_STAGED_ONLY: 显式正式身份必须沿原查询owner与DataSet保存')
    }
    this.host.assertResultWritable()
    context.assertIdentity(this.host.queryIdentity())
    const row = context.prepareNewRowWithIdentity({ ...defaults, ...data }, identity)
    if (!Object.is(row[identity.field], identity.value)) {
      throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_MISMATCH: 查询owner未原样保留请求身份')
    }
    if (options.mode === 'child' && !this.host.sameQuerySaveValue(row[options.expectedField.field], options.expectedField.value)) throw new Error('DATA_VIEW_CHILD_FK_MISMATCH: 查询owner未保留映射的父身份')
    return this.acceptNewRow(row, true, options.mode === 'child'
      ? {context, parentKey: options.parentKey, parentField: options.parentField, foreignKey: options.expectedField.field} : undefined)
  }

  /** 核对父行许可后在其下新增记录。 */
  async addChildRow(input: DataViewChildRowInput): Promise<DataRow | CrudResult<DataRow>> {
    this.host.assertResultWritable()
    const context = this.host.currentQueryResult()
    if (!context) throw new Error('DATA_VIEW_CHILD_PARENT_STALE: 父行不属于当前查询结果')
    const parentKey = this.host.getPkKey(input.parentRow)
    const suppliedKey = input.parentRow[this.host.getPrimaryKey()]
    if ((typeof parentKey !== 'string' && typeof parentKey !== 'number') || (typeof parentKey === 'string' && parentKey.trim() === '')
      || !Object.is(suppliedKey, parentKey) || (typeof suppliedKey === 'string' && suppliedKey.trim() === '')) throw new Error('DATA_VIEW_CHILD_PARENT_IDENTITY: 父行正式主键缺失或无效')
    const canonical = this.host.getRows().find(row => Object.is(this.host.getPkKey(row), parentKey))
    const source = context.rows.find(row => Object.is(context.rowKey(row), parentKey))
    if (!canonical || !source) throw new Error('DATA_VIEW_CHILD_PARENT_STALE: 父行不属于当前查询结果')
    if (this.host.createChildActionState(canonical) !== 'enabled') throw new Error('DATA_VIEW_CHILD_DISABLED: 当前查询不允许在该父行下新增')
    if (!this.host.getColumns().some(column => column.name === input.parentField)) throw new Error('DATA_VIEW_CHILD_PARENT_FIELD_OUTPUT: 父身份字段不是正式输出字段')
    if (context.resultPrimaryKey && Object.hasOwn(input.data, context.resultPrimaryKey)) throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_REQUIRED: 子节点正式主键必须与普通字段分离')
    if (canonical[input.parentField] === undefined || canonical[input.parentField] === null || context.readFieldAccess(source, input.parentField) !== 'visible') throw new Error('DATA_VIEW_CHILD_PARENT_IDENTITY: 父身份缺失或不可读')
    const fk = this.host.getColumn(input.childForeignKey)
    if (!fk || !this.host.getColumns().some(column => column.name === input.childForeignKey)) throw new Error('DATA_VIEW_CHILD_FK_OUTPUT: 子外键不是正式输出字段')
    if (context.fieldAccess(parentKey, input.childForeignKey).write !== 'allowed') throw new Error(`DATA_VIEW_NEW_ROW_FIELD_DENIED: ${input.childForeignKey}`)
    if (Object.hasOwn(input.data, input.childForeignKey)) throw new Error('DATA_VIEW_CHILD_FK_CONFLICT: 子外键由父身份映射提供')
    for (const field of Object.keys(input.data)) {
      const column = this.host.getColumn(field)
      if (!column || column.isComputed || column.computeExpression !== undefined || this.host.isComputedConfigured(field)) throw new Error(`DATA_VIEW_NEW_ROW_FIELD_UNKNOWN: ${field}`)
      if (context.fieldAccess(parentKey, field).write !== 'allowed' || context.isFieldReadOnly?.(field) === true) throw new Error(`DATA_VIEW_NEW_ROW_FIELD_DENIED: ${field}`)
    }
    const data = {...input.data, [input.childForeignKey]: canonical[input.parentField]}
    this.preflightNewRowFields(context, data, parentKey)
    if (this.host.shouldDirectCommitCrud('create')) throw new Error('DATA_VIEW_CHILD_STAGED_ONLY: 子记录必须沿DataSet保存')
    this.host.assertResultWritable()
    context.assertIdentity(this.host.queryIdentity())
    const defaults = this.host.queryOwnershipDefaults()
    for (const [field, value] of Object.entries(defaults)) if (Object.hasOwn(data, field) && !this.host.sameQuerySaveValue(data[field], value)) {
      throw new Error(`DATA_VIEW_NEW_ROW_DEFAULT_CONFLICT: ${field} 与当前查询归属默认值冲突`)
    }
    if (input.identity) {
      return this.addRowWithIdentityInternal(input.identity, data, {mode: 'child', parentKey, parentField: input.parentField,
        expectedField: {field: input.childForeignKey, value: canonical[input.parentField]}})
    }
    if (!context.prepareNewRow) throw new Error('DATA_VIEW_NEW_ROW_OWNER: 当前查询owner不支持owner生成身份新增')
    const row = context.prepareNewRow({...defaults, ...data})
    if (!this.host.sameQuerySaveValue(row[input.childForeignKey], canonical[input.parentField])) throw new Error('DATA_VIEW_CHILD_FK_MISMATCH: 查询owner未保留映射的父身份')
    const key = this.host.getPkKey(row)
    if ((typeof key !== 'string' && typeof key !== 'number') || (typeof key === 'string' && key.trim() === '') || this.host.getRows().some(item => Object.is(this.host.getPkKey(item), key))) {
      throw new Error('DATA_VIEW_NEW_ROW_IDENTITY_MISMATCH: 查询owner未准备有效且唯一的子节点身份')
    }
    return this.acceptNewRow(row, false, {context, parentKey, parentField: input.parentField, foreignKey: input.childForeignKey})
  }

  /** 写入前核验新行各字段的输入约束。 */
  preflightNewRowFields(context: DataViewQueryResult, data: Partial<DataRow>, parentKey?: unknown): void {
    context.assertIdentity(this.host.queryIdentity())
    for (const field of Object.keys(data)) {
      const column = parentKey === undefined ? this.host.queryNewRowColumn(context, field) : this.host.getColumn(field)
      if (!column) throw new Error(`DATA_VIEW_NEW_ROW_FIELD_UNKNOWN: ${field} 不是当前DataTable正式列`)
      if (this.host.isComputedConfigured(field) || column.isComputed || column.computeExpression !== undefined) {
        throw new Error(`DATA_VIEW_NEW_ROW_FIELD_COMPUTED: ${field} 是计算字段，不能作为新增输入`)
      }
      if ((parentKey === undefined ? this.host.newRowFieldAccess(field).write : context.fieldAccess(parentKey, field).write) !== 'allowed' || context.isFieldReadOnly?.(field) === true) {
        throw new Error(`DATA_VIEW_NEW_ROW_FIELD_DENIED: 当前正式查询不允许新增字段 ${field}`)
      }
    }
  }

  /** 由新查询 owner 重新准备同一未提交对象，生成键继续允许正式回执映射。 */
  prepareQueryCreateDraft({context, id, row, patch, child}: QueryCreateDraftInput): DataRow {
    const key = context.resultPrimaryKey, parentKey = child?.parentKey
    if (!key || !context.prepareNewRow || !Object.is(row[key], id) || !Object.is(context.rowKey(row), id)
      || (parentKey === undefined ? context.addActionState(true) : context.createChildActionState(parentKey, true)) !== 'enabled') {
      throw new Error('DATA_VIEW_NEW_ROW_REBASE: 新查询不允许续办原新增草稿身份')
    }
    const defaults = this.host.queryOwnershipDefaults()
    const data = Object.fromEntries(Object.entries(withoutPermissionWireFields(row)).filter(([field]) =>
      field !== key && field !== '_pk' && !this.host.isComputedConfigured(field)))
    for (const field of new Set([...Object.keys(data), ...Object.keys(patch ?? {})])) {
      if (Object.hasOwn(defaults, field) && field !== child?.foreignKey && !Object.hasOwn(patch ?? {}, field)) {
        if (sameQueryReplacementValue(data[field], defaults[field])) continue
        throw new Error(`DATA_VIEW_NEW_ROW_REBASE: 新增归属字段 ${field} 已变化`)
      }
      const access = this.host.newRowFieldAccessAfterReadback(context, field, parentKey)
      if (field === key || field === '_pk' || field.startsWith('lingma_sys_')
        || field === child?.foreignKey && Object.hasOwn(patch ?? {}, field)
        || access.read !== 'visible' || access.write !== 'allowed') {
        throw new Error(`DATA_VIEW_NEW_ROW_REBASE: 新查询不允许继续编辑新增字段 ${field}`)
      }
    }
    const explicit = this.hasExplicitNewRowId(id)
    const prepared = explicit
      ? context.prepareNewRowWithIdentity?.(structuredClone(data), {field: key, value: id})
      : context.prepareNewRow({...structuredClone(data), [key]: id})
    const savedInput = prepared && Object.fromEntries(Object.entries(withoutPermissionWireFields(prepared)).filter(([field]) => field !== key && field !== '_pk'))
    if (!prepared || !Object.is(context.rowKey(prepared), id)
      || !Object.is(prepared[key], id) || this.host.getPkKey(prepared) !== id || !sameQueryReplacementValue(savedInput, data)) {
      throw new Error('DATA_VIEW_NEW_ROW_REBASE: 新查询未保留原新增草稿键和字段')
    }
    return withoutPermissionWireFields(prepared)
  }

  private async acceptNewRow(row: DataRow, preserveIdentity = false, child?: DataViewChildCreateProof): Promise<DataRow | CrudResult<DataRow>> {
    if (this.host.shouldDirectCommitCrud('create')) {
      return this.host.createRecord(row)
    }
    if (this.host.hasQueryExecutor() && this.host.requiresQuerySaveRowRecovery()) {
      const context = this.host.currentQueryResult(), key = this.host.getPkKey(row)
      if (context === undefined || (typeof key !== 'string' && typeof key !== 'number')
        || (typeof key === 'string' && key.trim() === '') || context.rowKey(row) !== key) {
        throw new Error(`SAVE_RECOVERY_KEY_REQUIRED: ${this.host.getTableName()}@${this.host.getViewId()} 新增缺少可精确恢复的正式主键`)
      }
    }
    this.host.appendRow(row)
    const pkKey = this.host.getPkKey(row)
    if (pkKey !== undefined) {
      this.host.trackCreate(pkKey, row)
      if (preserveIdentity) this.#explicitNewRowIds.add(pkKey)
      this.replaceChildCreateParent(pkKey, child)
    }
    return row
  }

  /** 按行键移除指定记录。 */
  async removeRow(id: string | number): Promise<boolean | CrudResult<boolean>> {
    this.host.assertResultWritable()
    if (this.host.shouldDirectCommitCrud('delete')) {
      return this.host.deleteRecord(id)
    }
    const snapshot = this.host.getRows().find(r => this.host.getPkKey(r) === id)
    if (!snapshot) return false
    if (!this.host.getAllowDelete() && !this.host.isPendingCreate(id)) {
      throw new Error(`DATA_VIEW_DELETE_DISABLED: ${this.host.getTableName()}@${this.host.getViewId()} 不允许删除记录`)
    }
    const result = this.host.deleteRowById(id)
    if (result) {
      this.host.trackDelete(id, snapshot)
      this.#explicitNewRowIds.delete(id)
      if (!this.host.hasUnconfirmedSave()) this.#childCreateParents.delete(id)
      this.host.discardEditingRows([id])
    }
    return result
  }
}
