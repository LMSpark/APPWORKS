/**
 * @module @spark-appworks/spark-data:strategies/editing/editing-rows-delegate
 * 职责：编辑态 patch 缓冲、检查点、应用与丢弃；不替代 dirtyTracking 或查询保存回执编排。
 * 边界：不直接改写 rows；apply 经宿主 editRowById 进入脏追踪管线。
 * AI用途：核对编辑缓冲何时转入脏追踪，以及原查询失效后为何不能恢复旧检查点。
 */

import { queryContextIdentity } from '../../data-view/data-view-query-replacement'
import { DataFieldMember, type DataFieldMemberEdit, type DataFieldMemberRef } from '../../core/data-field-member'
import type {
  CrudResult, DataColumn, DataRow, DataViewApplyEditingRowsResult,
  DataViewEditingFieldChangeEvent,
} from '../../types'
import { RequestState } from '../../types'
import type { DataViewQueryResult } from '../../data-view/data-view-query-save-types'

/** 编辑行委托宿主。 */
type EditingRowsHost = Readonly<{
  /** 核对视图生命周期，实例已释放则中止。 */
  readonly checkDestroyed: () => void
  /** 在编辑前确认结果仍有效且可写。 */
  readonly assertResultWritable: () => void
  /** 读取所属表在数据空间内的名称。 */
  readonly getTableName: () => string
  /** 取得当前表内的视图标识。 */
  readonly getViewId: () => string
  /** 按原行键在当前结果内定位记录。 */
  readonly getRowById: (id: string | number) => DataRow | null
  /** 取得本次实际用于构造行键的字段序列。 */
  readonly getEffectivePkFields: () => readonly string[]
  /** 读取当前模型的列定义。 */
  readonly getColumns: () => readonly DataColumn[]
  /** 取得视图当前持有的查询结果上下文。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  /** 获取当前查询的身份与运行上下文。 */
  readonly getQueryContext: () => unknown
  /** 检查当前是否仍有写入在执行。 */
  readonly isMutating: () => boolean
  /** 读取视图当前请求的运行状态。 */
  readonly getRequestState: () => RequestState
  /** 判断指定行是否为尚未确认的新增行。 */
  readonly isPendingCreate: (id: string | number) => boolean
  /** 检查是否存在尚未提交的变更。 */
  readonly hasDirtyPendingChanges: (id: string | number) => boolean
  /** 检查行键是否已登记待删除。 */
  readonly pendingDeleteHas: (id: string | number) => boolean
  /** 按列声明更新行内计算值。 */
  readonly applyComputedColumns: (rows: DataRow[]) => void
  /** 通知订阅方指定编辑字段已经变化。 */
  readonly emitEditingFieldChanged: (event: DataViewEditingFieldChangeEvent) => void
  /** 发布本次编辑状态变化。 */
  readonly emitEditingChanged: () => void
  /** 通知观察方相应草稿已撤销。 */
  readonly emitEditingDiscarded: (ids?: Array<string | number>) => void
  /** 按行键进入目标记录的编辑过程。 */
  readonly editRowById: (id: string | number, patch: Partial<DataRow>) => Promise<boolean | CrudResult<DataRow>>
  /** 判断视图实例是否已释放。 */
  readonly isDestroyed: () => boolean
  /** 检查视图是否处于释放过程中。 */
  readonly isDisposing: () => boolean
  /** 取得当前视图已装载的记录。 */
  readonly getRows: () => readonly DataRow[]
  /** 按有效主键定义提取记录键。 */
  readonly getPkKey: (row: DataRow) => string | number | undefined
}>

/** 编辑检查点保留的原始行和局部修改，用于恢复指定字段。 */
type EditingDraftState = Readonly<{
  /** 启动编辑时保留的原始记录。 */
  original: DataRow | undefined;
  /** 仅携带本次编辑需要覆盖的字段。 */
  patch: Partial<DataRow> | undefined
}>

/** 编辑态行缓冲委托。 */
export class EditingRowsDelegate {
  private readonly editingPatches = new Map<string | number, Partial<DataRow>>()
  private readonly applyingEditingIds = new Map<string | number, {patch: Partial<DataRow>; appliedRow?: DataRow}>()
  private readonly editingOriginalRows = new Map<string | number, DataRow>()

  /** 绑定当前视图的查询、行定位与编辑入口，让缓冲应用沿原视图的编辑管线执行。 */
  constructor(private readonly host: EditingRowsHost) {}

  /** 应用草稿前检查是否有其他写回在执行。 */
  assertEditingApplyIdle(ids?: ReadonlyArray<string | number>): void {
    if (ids === undefined ? this.applyingEditingIds.size > 0 : ids.some(id => this.applyingEditingIds.has(id))) {
      throw new Error('DATA_VIEW_EDITING_APPLY_BUSY: 正在应用的编辑不能重复应用或取消')
    }
  }

  private emitEditingChanged(event?: DataViewEditingFieldChangeEvent): void {
    if (event) this.host.emitEditingFieldChanged(event)
    this.host.emitEditingChanged()
  }

  /** 先计算整组覆盖，成功后一次替换。若通知内又编辑、换行或切查询，停止发送旧组的剩余字段事件。 */
  updateEditingValues(id: string | number, entries: ReadonlyArray<[string, unknown]>): void {
    this.host.assertResultWritable()
    this.assertEditingApplyIdle([id])
    const row = this.host.getRowById(id)
    if (!row || this.host.pendingDeleteHas(id)) throw Error('DATA_VIEW_EDIT_GROUP: 原行已失效')
    const before = this.editingPatches.get(id), original = this.editingOriginalRows.get(id) ?? row
    const previous = {...row, ...before}
    const changes = entries.filter(([field, value]) => !Object.is(previous[field], value))
    if (!changes.length) return
    const patch = Object.fromEntries(Object.entries(before ?? {}).filter(([name]) => !changes.some(([field]) => field === name)))
    for (const [field, value] of changes) {
      if (!Object.is(original[field], value)) patch[field] = value
    }
    const editingRow = {...row, ...patch}
    const query = this.host.currentQueryResult(), context = queryContextIdentity(this.host.getQueryContext())
    this.host.applyComputedColumns([editingRow])
    const next = Object.keys(patch).length ? patch : undefined
    if (next) {
      if (!this.editingOriginalRows.has(id)) this.editingOriginalRows.set(id, {...row})
      this.editingPatches.set(id, next)
    } else {
      this.editingPatches.delete(id)
      this.editingOriginalRows.delete(id)
    }
    for (const [field, nextValue] of changes) {
      if (this.host.isDestroyed() || this.host.getRowById(id) !== row || this.editingPatches.get(id) !== next
        || this.host.currentQueryResult() !== query || queryContextIdentity(this.host.getQueryContext()) !== context) break
      this.emitEditingChanged({tableName: this.host.getTableName(), viewId: this.host.getViewId(), rowId: id, field,
        previousValue: previous[field], nextValue, editingRow: {...editingRow}, patch: {...patch}})
    }
  }

  /** 清空本地编辑记录及原值索引。 */
  clearEditingState(): boolean {
    if (this.editingPatches.size === 0 && this.editingOriginalRows.size === 0) return false
    this.editingPatches.clear()
    this.editingOriginalRows.clear()
    return true
  }

  /** 定位当前补丁所属的编辑实例。 */
  getEditingPatchIdentity(id: string | number): Partial<DataRow> | undefined {
    return this.editingPatches.get(id)
  }

  /** 迭代有字段补丁的行键。 */
  getEditingPatchKeys(): IterableIterator<string | number> {
    return this.editingPatches.keys()
  }

  /** 迭代已保留原值的行键。 */
  getEditingOriginalKeys(): IterableIterator<string | number> {
    return this.editingOriginalRows.keys()
  }

  /** 取出用于覆盖展示值的待编辑字段。 */
  getEditingPatchForOverlay(id: string | number): Partial<DataRow> | undefined {
    return this.editingPatches.get(id)
  }

  /** 读取指定行编辑前的基线。 */
  getEditingOriginalRow(id: string | number): DataRow | undefined {
    return this.editingOriginalRows.get(id)
  }

  /** 检查指定记录是否已有编辑补丁。 */
  hasEditingPatch(id: string | number): boolean {
    return this.editingPatches.has(id)
  }

  /** 判断当前行是否需要叠加编辑值。 */
  hasEditingOverlay(id: string | number): boolean {
    return this.editingPatches.has(id) || this.editingOriginalRows.get(id) !== undefined
  }

  /** 按行键移除本地编辑记录。 */
  removeEditingStateForId(id: string | number): boolean {
    const hadPatch = this.editingPatches.delete(id)
    const hadOriginal = this.editingOriginalRows.delete(id)
    return hadPatch || hadOriginal
  }

  /** 登记目标行开始编辑时的原值。 */
  setEditingOriginalRow(id: string | number, row: DataRow): void {
    this.editingOriginalRows.set(id, row)
  }

  /** 原查询回读的同步摄取内替换编辑层，或在摄取失败时装回原引用。 */
  replaceQueryDraft(id: string | number, {original, patch}: EditingDraftState): void {
    this.removeEditingStateForId(id)
    if (original !== undefined) this.editingOriginalRows.set(id, original)
    if (patch !== undefined) this.editingPatches.set(id, patch)
  }

  /** 接纳已核对原查询与字段权限的后来草稿，随本次查询完成一同发布。 */
  restoreDetachedPatch(id: string | number, input: Readonly<{row: DataRow; patch: Partial<DataRow>}>): void {
    const {row, patch} = input
    const changes = Object.fromEntries(Object.entries(patch).filter(([name, value]) => !Object.is(row[name], value)))
    if (Object.keys(changes).length === 0) return
    this.editingOriginalRows.set(id, {...row})
    this.editingPatches.set(id, structuredClone(changes))
  }

  /** 行键变化后迁移对应的编辑索引。 */
  rekeyEditingState(fromId: string | number, toId: string | number, acceptedBaseline: DataRow): void {
    const editing = this.editingPatches.get(fromId)
    if (editing !== undefined) {
      this.editingPatches.delete(fromId)
      this.editingPatches.set(toId, editing)
      this.editingOriginalRows.delete(fromId)
      this.editingOriginalRows.set(toId, structuredClone(acceptedBaseline))
    }
  }

  /** 仅跟踪本次原生写入。待编辑管线完成标脏或收到成功回执后，再通知调用方。 */
  trackAppliedRow(id: string | number, data: Partial<DataRow>, onApplied?: (row: DataRow) => void) {
    const execution = this.applyingEditingIds.get(id)
    if (!onApplied && execution?.patch !== data) return undefined
    let applied: DataRow | undefined
    return {
      record: (row: DataRow) => {
        if (this.host.isDestroyed() || this.host.isDisposing()) return
        if (execution?.patch === data) execution.appliedRow = row
        applied = row
      },
      confirm: () => { if (applied) onApplied?.(applied) },
    }
  }

  /** 整理当前含编辑内容的记录列表。 */
  buildEditingRowsList(): DataRow[] {
    if (this.editingPatches.size === 0) return []
    const result: DataRow[] = []
    const included = new Set<string | number>()
    for (const row of this.host.getRows()) {
      const rowId = this.host.getPkKey(row)
      if (rowId === undefined) continue
      const patch = this.editingPatches.get(rowId)
      if (!patch) continue
      result.push({ ...row, ...patch })
      included.add(rowId)
    }
    for (const [rowId, patch] of this.editingPatches) {
      if (included.has(rowId)) continue
      const original = this.editingOriginalRows.get(rowId)
      if (original) result.push({ ...original, ...patch })
    }
    if (result.length > 0) this.host.applyComputedColumns(result)
    return result
  }

  /**
   * 是否存在编辑态变更。
   *
   * @param id 可选行主键值；省略时检查是否存在任意编辑态变更。
   */
  hasEditingChanges(id?: string | number): boolean {
    return id === undefined ? this.editingPatches.size > 0 : this.editingPatches.has(id)
  }

  /**
   * 获取指定行当前编辑态 patch。
   *
   * @param id 目标行主键值。
   */
  getEditingPatch(id: string | number): Partial<DataRow> | undefined {
    const patch = this.editingPatches.get(id)
    return patch ? { ...patch } : undefined
  }

  /**
   * 获取指定行的编辑态 overlay；未编辑时返回当前 DataView 行。
   *
   * @param id 目标行主键值。
   */
  getEditingRow(id: string | number): DataRow | null {
    const row = this.host.getRowById(id) ?? this.editingOriginalRows.get(id) ?? null
    if (!row) return null
    const patch = this.editingPatches.get(id)
    if (!patch) return row
    // 合并编辑态变更后重新求值计算列，使依赖已编辑字段的计算列反映最新编辑状态
    const merged = { ...row, ...patch }
    this.host.applyComputedColumns([merged])
    return merged
  }

  /**
   * 捕获一行指定字段的编辑检查点，供局部弹窗确认/取消；值仍由本DataView持有。
   * @param id 当前视图内的行主键，不移动当前行或选择。
   * @param fields 本次交互负责的已声明字段；不能为空，也不能包含主键字段。
   * @returns restore一次性恢复打开前的编辑覆盖，保留范围外修改，并在整体恢复后通知值变化；release仅释放检查点，保留编辑，不保存数据。
   * @remarks 支持稳定的待新增行，取消仅恢复编辑覆盖，保留新增。不能回滚已应用或已提交数据，也不授予权限；查询身份、原行、待提交状态变化或视图销毁后不能恢复；不参与序列化。
   */
  createEditingCheckpoint(id: string | number, fields: readonly string[]): {restore(): void; release(): void} {
    this.host.checkDestroyed()
    const row = this.host.getRowById(id)
    const names = [...new Set(fields)]
    if (!row || !names.length || names.some(name => !this.host.getColumns().some(column => column.name === name)
      || this.host.getEffectivePkFields().includes(name))) {
      throw new Error('DATA_VIEW_CHECKPOINT_SCOPE: 检查点需要真实行和非主键字段')
    }
    const query = this.host.currentQueryResult()
    const context = queryContextIdentity(this.host.getQueryContext())
    const baseline = {...row}
    const captured = {...this.editingPatches.get(id)}
    const creating = this.host.isPendingCreate(id)
    let closed = false
    const assertCurrent = (): void => {
      this.host.checkDestroyed()
      if (closed) throw new Error('DATA_VIEW_CHECKPOINT_CLOSED: 编辑检查点已释放')
      const current = this.host.getRowById(id)
      if (this.host.isMutating() || this.host.getRequestState() === RequestState.Loading
        || this.host.isPendingCreate(id) !== creating
        || this.host.hasDirtyPendingChanges(id) && !creating
        || this.host.currentQueryResult() !== query || queryContextIdentity(this.host.getQueryContext()) !== context || current !== row
        || Object.keys(current).length !== Object.keys(baseline).length
        || Object.entries(baseline).some(([key, value]) => !Object.is(current[key], value))) {
        throw new Error('DATA_VIEW_CHECKPOINT_STALE: 查询或原行已变化，不能恢复旧编辑')
      }
    }
    assertCurrent()
    return {
      restore: () => {
        this.assertEditingApplyIdle([id])
        assertCurrent()
        const previous = {...row, ...this.editingPatches.get(id)}
        const patch = Object.fromEntries(Object.entries(this.editingPatches.get(id) ?? {}).filter(([field]) => !names.includes(field)))
        for (const field of names) {
          if (Object.hasOwn(captured, field)) patch[field] = captured[field]
        }
        if (Object.keys(patch).length) {
          this.editingPatches.set(id, patch)
          if (!this.editingOriginalRows.has(id)) this.editingOriginalRows.set(id, {...row})
        } else {
          this.editingPatches.delete(id)
          this.editingOriginalRows.delete(id)
        }
        closed = true
        const editingRow = this.getEditingRow(id) ?? row
        for (const field of names) if (!Object.is(previous[field], editingRow[field])) {
          this.emitEditingChanged({tableName: this.host.getTableName(), viewId: this.host.getViewId(), rowId: id, field,
            previousValue: previous[field], nextValue: editingRow[field], editingRow, patch: {...patch}})
        }
      },
      release: () => {closed = true},
    }
  }

  /**
   * 将 UI 字段值写入编辑态，不直接污染 rows。
   *
   * @param id 目标行主键值。
   * @param field 要编辑的字段名。
   * @param value 新字段值。
   */
  updateEditingValue(id: string | number, field: string, value: unknown): DataRow {
    this.host.assertResultWritable()
    const normalizedField = field.trim()
    const tableName = this.host.getTableName()
    const viewId = this.host.getViewId()
    if (normalizedField.length === 0) {
      throw new Error(`updateEditingValue: field 不能为空 [${tableName}@${viewId}]`)
    }

    const sourceRow = this.host.getRowById(id)
    if (!sourceRow) {
      throw new Error(`updateEditingValue: 行不存在 [${tableName}@${viewId}] id=${String(id)}`)
    }

    for (const pkField of this.host.getEffectivePkFields()) {
      if (normalizedField === pkField && !Object.is(sourceRow[pkField], value)) {
        throw new Error(`updateEditingValue: 不允许修改主键字段 "${pkField}" [${tableName}@${viewId}]`)
      }
    }

    const previousPatch = this.editingPatches.get(id) ?? {}
    const previousEditingRow = { ...sourceRow, ...previousPatch }
    const previousValue = previousEditingRow[normalizedField]
    if (Object.is(previousValue, value)) return previousEditingRow

    if (!this.editingOriginalRows.has(id)) {
      this.editingOriginalRows.set(id, { ...sourceRow })
    }

    const originalRow = this.editingOriginalRows.get(id) ?? sourceRow
    const nextPatch: Partial<DataRow> = {}
    for (const [key, patchValue] of Object.entries(previousPatch)) {
      if (key !== normalizedField) nextPatch[key] = patchValue
    }
    if (this.applyingEditingIds.has(id) || !Object.is(originalRow[normalizedField], value)) {
      nextPatch[normalizedField] = value
    }

    if (Object.keys(nextPatch).length === 0) {
      this.editingPatches.delete(id)
      this.editingOriginalRows.delete(id)
    } else {
      this.editingPatches.set(id, nextPatch)
    }

    const editingRow = this.getEditingRow(id) ?? { ...sourceRow, [normalizedField]: value }
    const event: DataViewEditingFieldChangeEvent = {
      tableName,
      viewId,
      rowId: id,
      field: normalizedField,
      previousValue,
      nextValue: value,
      editingRow,
      patch: { ...nextPatch },
    }
    this.emitEditingChanged(event)
    return editingRow
  }

  /**
   * 读取行内 JSON 源字段的一个成员；源字段为空时成员视为缺失。
   *
   * @param row 当前视图行或编辑态行。
   * @param member 源字段、成员路径与存储格式。
   * @returns 成员值；缺失的对象成员返回 undefined。
   * @throws 源字段不是 JSON 容器或路径父级不存在时失败，不吞掉畸形原值。
   * @remarks 只读取已返回的源字段值，不判断读取权限；隐藏或脱敏由调用方按源字段的 fieldAccess 处理。
   */
  readFieldMember(row: Readonly<DataRow>, member: DataFieldMemberRef): unknown {
    return DataFieldMember.read(row[member.field], member)
  }

  /**
   * 将一个 JSON 成员的修改合并回源字段的编辑态，保留源字段其它成员。
   *
   * @param id 目标行主键值。
   * @param edit 源字段、成员路径、存储格式与新值；value 为 undefined 时移除对象成员。
   * @returns 合并后的编辑态行。
   * @remarks 合并结果经 updateEditingValue 写入，编辑追踪、取消、字段权限与保存差异均沿源字段；不检查写权限，调用方须先核对源字段 fieldAccess。
   */
  updateEditingMember(id: string | number, edit: DataFieldMemberEdit): DataRow {
    this.host.assertResultWritable()
    const sourceRow = this.host.getRowById(id)
    const tableName = this.host.getTableName()
    const viewId = this.host.getViewId()
    if (!sourceRow) throw new Error(`updateEditingMember: 行不存在 [${tableName}@${viewId}] id=${String(id)}`)
    const current = (this.getEditingRow(id) ?? sourceRow)[edit.field]
    const original = (this.editingOriginalRows.get(id) ?? sourceRow)[edit.field]
    const next = DataFieldMember.merge(current, edit)
    return this.updateEditingValue(id, edit.field, DataFieldMember.equivalent(next, original, edit.format) ? original : next)
  }

  /**
   * 丢弃指定行或全部编辑态变更。
   *
   * @param ids 可选行主键值列表；省略时丢弃全部编辑态变更。
   * @throws 正在应用的目标不能取消；混合范围在任何修改前整体拒绝。
   */
  discardEditingRows(ids?: Array<string | number>): number {
    this.host.checkDestroyed()
    this.assertEditingApplyIdle(ids)
    const targets = ids ?? [...this.editingPatches.keys()]
    let discardedCount = 0
    for (const id of targets) {
      if (this.removeEditingStateForId(id)) discardedCount++
    }
    if (ids === undefined || ids.length > 0) this.host.emitEditingDiscarded(ids === undefined ? undefined : [...new Set(ids)])
    if (discardedCount > 0) this.emitEditingChanged()
    return discardedCount
  }

  /**
   * 将编辑态 patch 应用到现有 editRowById 管线。
   *
   * @param ids 可选行主键值列表；省略时应用全部编辑态变更。
   * @remarks 首轮同步捕获全部目标的覆盖与查询身份；等待期间的新输入留在原编辑域，不加入本次应用。
   * 仅消费本次原生修改产生的行中已应用的字段；部分失败不回滚已修改行，同目标重复应用及取消在修改前拒绝。
   */
  async applyEditingRows(ids?: Array<string | number>): Promise<CrudResult<DataViewApplyEditingRowsResult>> {
    this.host.assertResultWritable()
    const targets = [...new Set(ids ?? [...this.editingPatches.keys()])]
    this.assertEditingApplyIdle(targets)
    const query = this.host.currentQueryResult()
    const context = queryContextIdentity(this.host.getQueryContext())
    const captures = targets.flatMap(id => {
      const patch = this.editingPatches.get(id)
      return patch && Object.keys(patch).length ? [{id, patch: {...patch}, row: this.host.getRowById(id),
        creating: this.host.isPendingCreate(id), deleting: this.host.pendingDeleteHas(id)}] : []
    })
    for (const {id, patch} of captures) this.applyingEditingIds.set(id, {patch})
    const applied = new Map<string | number, DataRow>()
    let appliedCount = 0
    const failedIds: Array<string | number> = []
    const failedErrors: Record<string, string> = {}

    for (const {id, patch, row, creating, deleting} of captures) {
      const execution = this.applyingEditingIds.get(id)
      try {
        this.host.assertResultWritable()
        if (this.host.currentQueryResult() !== query || queryContextIdentity(this.host.getQueryContext()) !== context
          || this.host.getRowById(id) !== row
          || this.host.isPendingCreate(id) !== creating || this.host.pendingDeleteHas(id) !== deleting) {
          throw new Error('DATA_VIEW_EDITING_APPLY_STALE: 原查询或目标行已变化')
        }
        const result = await this.host.editRowById(id, patch)
        const success = typeof result === 'boolean' ? result : result.success
        if (success) {
          if (execution?.appliedRow) applied.set(id, execution.appliedRow)
          appliedCount++
        } else {
          failedIds.push(id)
          failedErrors[String(id)] = typeof result === 'boolean' ? '编辑失败' : result.message ?? '编辑失败'
        }
      } catch (error) {
        failedIds.push(id)
        failedErrors[String(id)] = error instanceof Error ? error.message : String(error)
      } finally {
        this.applyingEditingIds.delete(id)
        // Only consume values actually present in the same native row. Later input
        // remains in the original overlay, including an explicit return to baseline.
        const current = !this.host.isDestroyed() && !this.host.isDisposing() ? this.host.getRowById(id) : undefined
        if (current && current === execution?.appliedRow && this.host.currentQueryResult() === query
          && queryContextIdentity(this.host.getQueryContext()) === context
          && this.host.isPendingCreate(id) === creating && this.host.pendingDeleteHas(id) === deleting) {
          const remaining = Object.fromEntries(Object.entries(this.editingPatches.get(id) ?? {})
            .filter(([field, value]) => !Object.is(current[field], value)))
          if (Object.keys(remaining).length) {
            this.editingPatches.set(id, remaining)
            this.editingOriginalRows.set(id, {...current})
          } else {
            this.editingPatches.delete(id)
            this.editingOriginalRows.delete(id)
          }
        }
      }
    }

    if (appliedCount > 0 && !this.host.isDestroyed() && !this.host.isDisposing()) this.emitEditingChanged()
    const failedCount = failedIds.length
    const message = failedCount === 0 ? `应用 ${appliedCount} 行编辑态变更` : `应用 ${appliedCount} 行，失败 ${failedCount} 行`
    const data = {
      appliedCount, failedCount, failedIds, failedErrors,
      isAppliedRowCurrent: (id: string | number, row: DataRow) => applied.get(id) === row
        && !this.host.isDestroyed() && !this.host.isDisposing()
        && this.host.currentQueryResult() === query && queryContextIdentity(this.host.getQueryContext()) === context
        && this.host.getRowById(id) === row && !this.hasEditingChanges(id),
    }
    return failedCount === 0 ? { success: true, message, data } : { success: false, message, data }
  }
}
