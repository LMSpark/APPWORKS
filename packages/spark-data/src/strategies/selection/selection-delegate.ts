/**
 * @module @spark-appworks/spark-data:strategies/selection/selection-delegate
 * 职责：提供 spark-data 数据管线中的 selection delegate 能力，支撑 DataSet、DataTable、DataView、树或 CRUD 状态协作。
 * 边界：保持框架无关，只维护数据模型和操作协议，不导入 Vue、Element Plus 或应用路由。
 * AI用途：处理页面数据绑定、DataViewKey、行状态、树结构或 CRUD 行为时，用本模块确认数据层语义。
 */

import { Logger } from '@spark-appworks/spark-utils'
import { isDataRow } from '../../core/data-row-guards'
import type { DataRow } from '../../types'
import type { DataView } from '../../data-view/data-view'
import { pruneInvalidSelections } from '../../core/utils'
import { DataViewSelectionValue } from './data-view-selection-value'

const logger = Logger('DataView:Selection')

/** 通知订阅方当前行指针已变化，可带发起方标识以识别联动来源。 */
type EmitCurrentRowChangedFn = {
  (originatorId?: string): void}
/** 通知订阅方选择集合已变化，可带发起方标识以区分主动操作和联动。 */
type EmitSelectedRowsChangedFn = {
  (originatorId?: string): void}

/** 当前行或选择集的来源。auto 只作展示和级联指针，explicit 才可作为业务动作目标。 */
type SelectionOrigin = 'none' | 'auto' | 'explicit'

/** 按行键管理当前行和选中行，处理数据重载后的定位与同步，区分当前指针和业务选择。 */
export class SelectionDelegate {

  /** @internal 抑制单选同步（applyAutoFirst 内部用） */
  private _suppressSelectionSync = false

  /** @internal 自动首选写入期间，公开 setter 记为 auto 而非 explicit。 */
  private _autoApplying = false

  /** @internal 当前行指针来源。 */
  private _currentOrigin: SelectionOrigin = 'none'

  /** @internal 选择集来源。 */
  private _selectedOrigin: SelectionOrigin = 'none'

  /** @internal version-cached pk→row Map: reused while host.rows reference is stable */
  private _cachedRows: DataRow[] | undefined
  private _cachedIdToRowMap: Map<string | number, DataRow> | undefined
  /** @internal 上次自动定位时的 rows 引用，用来区分渲染重载和查询替换。 */
  private _autoFirstRows: DataRow[] | undefined

    /** 绑定当前视图及当前行、选中行两类独立的变更通知。 */
constructor(
    private host: DataView,
    private emitCurrentRowChanged: EmitCurrentRowChangedFn,
    private emitSelectedRowsChanged: EmitSelectedRowsChangedFn,
  ) {}

  // ─────────────────────────────────────────────
  // 内部辅助
  // ─────────────────────────────────────────────

  /** 检查宿主是否已销毁，已销毁则抛出 */
  private checkDestroyed(): void {
    if (this.host.isDestroyed()) {
      throw new Error(`DataView ${this.host.tableName}:${this.host.viewId} has been destroyed`)
    }
  }

  /** 深度遍历整棵 rows 树（含 nested children） */
  private getAllRows(): DataRow[] {
    const result: DataRow[] = []
    const stack = [...this.host.rows]
    while (stack.length > 0) {
      const row = stack.shift()
      if (!row) continue
      result.push(row)
      const children = row['children']
      if (Array.isArray(children) && children.length > 0) {
        stack.unshift(...children.filter(isDataRow))
      }
    }
    return result
  }

  /** 获取 pk → row 映射（version-cached：行引用不变时复用） */
  private getIdToRowMap(): Map<string | number, DataRow> {
    const rows = this.host.rows
    if (rows === this._cachedRows && this._cachedIdToRowMap) return this._cachedIdToRowMap
    const m = new Map<string | number, DataRow>()
    for (const row of this.getAllRows()) {
      const pk = this.host.getPkKey(row)
      if (pk !== undefined) m.set(pk, row)
    }
    this._cachedRows = rows
    this._cachedIdToRowMap = m
    return m
  }

  /** 当前写入是自动首选还是显式选择。 */
  private originNow(): SelectionOrigin {
    return this._autoApplying ? 'auto' : 'explicit'
  }

  /** 当前行是否由用户、脚本或显式定位写入。 */
  get currentRowExplicit(): boolean {
    return this._currentOrigin === 'explicit' && this.host.currentRow !== null
  }

  /** 选择集是否由用户、脚本或显式勾选写入。 */
  get selectionExplicit(): boolean {
    return this._selectedOrigin === 'explicit' && this.host.selectedRows.length > 0
  }

  // ─────────────────────────────────────────────
  // 自动首选（数据加载后应用）
  // ─────────────────────────────────────────────

  /**
   * 数据加载完成后应用 autoCurrentFirst / autoSelectFirst 逻辑。
   *
   * updateFromServer() 替换了全部行引用，旧的 currentRow/selectedRows 指针已失效。
   * 显式当前行或选择集若仍在本次结果中则保留；离开结果集的选中键先剔除，不把自动首选写回选择集。
   * 查询替换后行对象已变，仍通知订阅方。其余情况先强制清零（无事件），再通过正式 setter 写入新值。
   *
   * autoCurrentFirst / autoSelectFirst 彼此独立，各自触发自己的事件。
   * 单选模式下 setCurrentRow 内部会自动同步 selectedRows，这里用
   * _suppressSelectionSync 抑制，让 autoSelectFirst 独立决定。
   */
  applyAutoFirst(): void {
    const host = this.host
    const keepCurrent = this.currentRowExplicit
    let keepSelected = this.selectionExplicit
    const rowsReplaced = this._autoFirstRows !== undefined && host.rows !== this._autoFirstRows
    const prevHadCurrent = host._currentRowId !== null || host._keylessCurrentRow !== null
    const prevHadSelected = host._selectedRowIds.length > 0 || host._keylessSelectedRows.length > 0
    if (keepSelected && host.primaryKey !== '') {
      const valid = new Set(this.getIdToRowMap().keys())
      const kept = host._selectedRowIds.filter(id => valid.has(id))
      if (kept.length !== host._selectedRowIds.length) {
        host._selectedRowIds = kept
        this.emitSelectedRowsChanged()
      }
      keepSelected = kept.length > 0 && this._selectedOrigin === 'explicit'
    }
    if (!keepCurrent) {
      host._currentRowId = null
      host._keylessCurrentRow = null
      this._currentOrigin = 'none'
    }
    if (!keepSelected) {
      host._selectedRowIds = []
      host._keylessSelectedRows = []
      this._selectedOrigin = 'none'
    }

    const firstRow = host.rows[0] ?? null
    const firstPk = firstRow !== null ? (host.getPkKey(firstRow) ?? null) : null

    this._autoApplying = true
    try {
      // ── autoCurrentFirst ──
      if (!keepCurrent && host.autoCurrentFirst !== false && firstRow !== null && host.primaryKey === '') {
        this._suppressSelectionSync = true
        this.setCurrentRow(firstRow)
        this._suppressSelectionSync = false
      } else if (!keepCurrent && host.autoCurrentFirst !== false && firstPk !== null) {
        // 抑制单选同步，让 autoSelectFirst 独立控制
        this._suppressSelectionSync = true
        this._setCurrentId(firstPk)
        this._suppressSelectionSync = false
      } else if (!keepCurrent && prevHadCurrent) {
        this.emitCurrentRowChanged()
      }

      // ── autoSelectFirst ──
      if (!keepSelected && host.autoSelectFirst !== false && firstRow !== null && host.primaryKey === '') {
        this.setSelectedRows([firstRow])
      } else if (!keepSelected && host.autoSelectFirst !== false && firstPk !== null) {
        this._setSelectedIds([firstPk])
      } else if (!keepSelected && prevHadSelected) {
        this.emitSelectedRowsChanged()
      }
      if (keepCurrent && rowsReplaced) this.emitCurrentRowChanged()
      if (keepSelected && rowsReplaced) this.emitSelectedRowsChanged()
    } finally {
      this._autoApplying = false
    }
    if (!keepCurrent) this._currentOrigin = host.currentRow ? 'auto' : 'none'
    if (!keepSelected) this._selectedOrigin = host.selectedRows.length > 0 ? 'auto' : 'none'
    this._autoFirstRows = host.rows
  }

  // ─────────────────────────────────────────────
  // 底层 PK 操作（所有 setter 汇聚于此）
  // ─────────────────────────────────────────────

  /**
   * 底层：按主键设置当前行（幂等 + 单选同步）
   * @param id - 主键值，null 表示清空
   */
  private _setCurrentId(id: string | number | null, originatorId?: string): void {
    const host = this.host

    // 幂等守卫：指针未变时仍更新来源，用户点击自动首行后应变为显式选择。
    if (id === host._currentRowId) {
      const previous = this._currentOrigin
      this._currentOrigin = id === null ? 'none' : this.originNow()
      if (previous !== this._currentOrigin) this.emitCurrentRowChanged(originatorId)
      if (!this._suppressSelectionSync && !host.isMultiSelect) this._setSelectedIds(id !== null ? [id] : [], originatorId)
      return
    }

    host._currentRowId = id
    this._currentOrigin = id === null ? 'none' : this.originNow()
    this.emitCurrentRowChanged(originatorId)

    if (!this._suppressSelectionSync && !host.isMultiSelect) {
      this._setSelectedIds(id !== null ? [id] : [], originatorId)
    }
  }

  /**
   * 底层：按主键数组设置多选行（幂等：集合相同则跳过）
   */
  private _setSelectedIds(input: Array<string | number>, originatorId?: string): void {
    const ids = [...new Set(input)]
    const host = this.host
    const oldIds = host._selectedRowIds
    if (host._keylessSelectedRows.length) {
      host._keylessSelectedRows = []
      this.emitSelectedRowsChanged(originatorId)
    }

    // 幂等守卫：集合未变时仍更新来源，用户勾选自动首行后应变为显式选择。
    if (oldIds.length === ids.length) {
      if (ids.length === 0) {
        this._selectedOrigin = 'none'
        return
      }
      const oldSet = new Set(oldIds)
      if (ids.every(id => oldSet.has(id))) {
        const previous = this._selectedOrigin
        this._selectedOrigin = this.originNow()
        if (previous !== this._selectedOrigin) this.emitSelectedRowsChanged(originatorId)
        return
      }
    }

    host._selectedRowIds = ids
    this._selectedOrigin = ids.length === 0 ? 'none' : this.originNow()
    this.emitSelectedRowsChanged(originatorId)
  }

  // ─────────────────────────────────────────────
  // 当前行 / 多选行 setter（行对象入口）
  // ─────────────────────────────────────────────

  /** 正式模型的行对象必须属于本次结果，混入其他视图的同键行时拒绝整次选择。 */
  private acceptsRows(rows: readonly DataRow[]): boolean {
    const host = this.host
    if (!host.hasQueryExecutorBinding() || !host.dataTable?.modelBinding) return true
    const current = this.getIdToRowMap()
    return rows.every(row => {
      const key = host.getPkKey(row)
      return key !== undefined && current.get(key) === row
    })
  }

  /**
   * 设置当前行（通过行对象）
   *
   * 已绑定查询的正式模型先核原行再提取主键。无主键时仅接受本次 rows 中的原始对象作为只读指针。
   * 单选模式同步选择集合；无主键选择以显式valueField取值，跨查询不得复用，也不产生写入身份。
   */
  setCurrentRow(row: DataRow | null, originatorId?: string): void {
    this.checkDestroyed()
    const host = this.host
    if (host.primaryKey === '') {
      if (row !== null && !host.rows.includes(row)) return
      const previous = this._currentOrigin
      if (host._keylessCurrentRow !== row) {
        host._keylessCurrentRow = row
        this.emitCurrentRowChanged(originatorId)
      }
      this._currentOrigin = row === null ? 'none' : this.originNow()
      if (host._keylessCurrentRow === row && previous !== this._currentOrigin) this.emitCurrentRowChanged(originatorId)
      if (!this._suppressSelectionSync && !host.isMultiSelect) this.setSelectedRows(row ? [row] : [], originatorId)
      return
    }
    if (row === null) {
      this._setCurrentId(null, originatorId)
      return
    }
    if (!this.acceptsRows([row])) return
    const pk = this.host.getPkKey(row) ?? null
    if (pk === null) {
      logger.warn('setCurrentRow: 行缺少主键，无法存储', { tableName: this.host.tableName, viewId: this.host.viewId })
      return
    }
    this._setCurrentId(pk, originatorId)
  }

  /**
   * 设置多选行（通过行对象数组）
   *
   * 正式模型查询先核整组原行，再按键去重并委托给 {@link _setSelectedIds}。
   * 外部 UI 层推荐使用 {@link setSelectedRowsById}。
   */
  setSelectedRows(rows: DataRow[], originatorId?: string): void {
    this.checkDestroyed()
    const host = this.host
    if (!Array.isArray(rows)) {
      logger.warn('setSelectedRows 收到非数组参数', { rows, tableName: host.tableName, viewId: host.viewId })
      return
    }
    if (host.primaryKey === '') {
      if (rows.some(row => !host.rows.includes(row))) return
      const next = [...new Set(rows)]
      const old = host._keylessSelectedRows
      if (old.length === next.length && next.every(row => old.includes(row))) {
        this._selectedOrigin = next.length === 0 ? 'none' : this.originNow()
        return
      }
      host._keylessSelectedRows = next
      this._selectedOrigin = next.length === 0 ? 'none' : this.originNow()
      this.emitSelectedRowsChanged(originatorId)
      return
    }
    if (!this.acceptsRows(rows)) return
    const ids: Array<string | number> = []
    for (const r of rows) {
      const pk = host.getPkKey(r)
      if (pk !== undefined) ids.push(pk)
    }
    this._setSelectedIds(ids, originatorId)
  }

  // ─────────────────────────────────────────────
  // 按主键操作
  // ─────────────────────────────────────────────

  /**
   * 根据主键设置当前行
   *
   * @param id - 主键值，null 表示清空
   * @param originatorId - UI 操作来源实例 ID（可选）
   * @returns 是否成功（行不存在时返回 false；null 始终返回 true）
   */
  setCurrentRowById(id: string | number | null, originatorId?: string): boolean {
    if (id === null) {
      this.setCurrentRow(null, originatorId)
      return true
    }
    this.checkDestroyed()

    if (!this.getIdToRowMap().has(id)) {
      logger.warn('setCurrentRowById: 行不存在', {
        tableName: this.host.tableName,
        viewId: this.host.viewId,
        primaryKey: this.host.primaryKey,
        id,
        totalRows: this.host.rows.length
      })
      return false
    }

    this._setCurrentId(id, originatorId)
    return true
  }

  /**
   * 根据主键数组设置多选行
   *
   * @param ids - 主键值数组
   * @param originatorId - UI 操作来源实例 ID（可选）
   * @param options.strict - 严格模式：任何 ID 找不到则抛错（默认 false）
   * @returns 成功找到的行数
   */
  setSelectedRowsById(
    ids: Array<string | number>,
    originatorId?: string,
    options?: { strict?: boolean },
  ): number {
    this.checkDestroyed()
    const host = this.host

    if (!Array.isArray(ids)) {
      logger.warn('setSelectedRowsById 收到非数组参数', { ids, tableName: host.tableName, viewId: host.viewId })
      return 0
    }

    if (ids.length === 0) {
      this._setSelectedIds([], originatorId)
      return 0
    }

    const idToRow = this.getIdToRowMap()
    const validIds: Array<string | number> = []
    const notFoundIds: Array<string | number> = []

    for (const id of new Set(ids)) {
      if (idToRow.has(id)) {
        validIds.push(id)
      } else {
        notFoundIds.push(id)
      }
    }

    if (options?.strict && notFoundIds.length > 0) {
      const error = new Error(
        `setSelectedRowsById (strict): 有 ${notFoundIds.length} 个 ID 找不到对应行`
      )
      logger.error('setSelectedRowsById: 严格模式下有 ID 找不到', {
        tableName: host.tableName,
        viewId: host.viewId,
        primaryKey: host.primaryKey,
        notFoundIds,
        totalRows: host.rows.length
      })
      throw error
    }

    if (notFoundIds.length > 0) {
      logger.warn('setSelectedRowsById: 部分 ID 找不到对应行', {
        tableName: host.tableName,
        viewId: host.viewId,
        primaryKey: host.primaryKey,
        notFoundIds,
        foundCount: validIds.length,
        totalRows: host.rows.length
      })
    }

    this._setSelectedIds(validIds, originatorId)
    return validIds.length
  }

  /**
   * 清空选中行
   */
  clearSelectedRows(): void {
    this._setSelectedIds([])
  }

  /**
   * 添加行到选中集（去重）
   *
   * @returns 实际添加的行数
   */
  addSelectedRows(rows: DataRow[]): number {
    this.checkDestroyed()
    const host = this.host

    if (!Array.isArray(rows)) {
      logger.warn('addSelectedRows 收到非数组参数', { rows, tableName: host.tableName, viewId: host.viewId })
      return 0
    }
    if (rows.length === 0) return 0
    if (host.primaryKey === '') {
      const before = host.selectedRows.length
      this.setSelectedRows([...host.selectedRows, ...rows])
      return host.selectedRows.length - before
    }

    if (!this.acceptsRows(rows)) return 0
    const selectedSet = new Set(host._selectedRowIds)
    const toAddIds: Array<string | number> = []
    for (const r of rows) {
      const pk = host.getPkKey(r)
      if (pk !== undefined && !selectedSet.has(pk)) {
        selectedSet.add(pk)
        toAddIds.push(pk)
      }
    }
    if (toAddIds.length === 0) return 0

    host._selectedRowIds = [...host._selectedRowIds, ...toAddIds]
    this._selectedOrigin = this.originNow()
    this.emitSelectedRowsChanged()
    return toAddIds.length
  }

  /**
   * 从选中集移除行
   *
   * @returns 实际移除的行数
   */
  removeSelectedRows(rows: DataRow[]): number {
    this.checkDestroyed()
    const host = this.host

    if (!Array.isArray(rows)) {
      logger.warn('removeSelectedRows 收到非数组参数', { rows, tableName: host.tableName, viewId: host.viewId })
      return 0
    }
    if (host.primaryKey === '') {
      const before = host.selectedRows.length
      this.setSelectedRows(host.selectedRows.filter(row => !rows.includes(row)))
      return before - host.selectedRows.length
    }
    if (rows.length === 0 || host._selectedRowIds.length === 0) return 0

    if (!this.acceptsRows(rows)) return 0
    const toRemoveSet = new Set<string | number>()
    for (const r of rows) {
      const pk = host.getPkKey(r)
      if (pk !== undefined) toRemoveSet.add(pk)
    }
    if (toRemoveSet.size === 0) return 0

    const newIds = host._selectedRowIds.filter(id => !toRemoveSet.has(id))
    const removedCount = host._selectedRowIds.length - newIds.length
    if (removedCount > 0) {
      host._selectedRowIds = newIds
      this._selectedOrigin = newIds.length === 0 ? 'none' : this.originNow()
      this.emitSelectedRowsChanged()
    }
    return removedCount
  }

  /**
   * 根据主键数组添加选中行
   *
   * @param options.strict - 严格模式：任何 ID 找不到则抛错
   * @returns 实际添加的行数
   */
  addSelectedRowsById(
    ids: Array<string | number>,
    options?: { strict?: boolean }
  ): number {
    this.checkDestroyed()
    const host = this.host

    if (!Array.isArray(ids)) {
      logger.warn('addSelectedRowsById 收到非数组参数', { ids, tableName: host.tableName, viewId: host.viewId })
      return 0
    }
    if (ids.length === 0) return 0

    const idToRow = this.getIdToRowMap()
    const selectedSet = new Set(host._selectedRowIds)
    const toAddIds: Array<string | number> = []
    const notFoundIds: Array<string | number> = []

    for (const id of ids) {
      if (selectedSet.has(id)) continue
      if (idToRow.has(id)) {
        selectedSet.add(id)
        toAddIds.push(id)
      } else {
        notFoundIds.push(id)
      }
    }

    if (options?.strict && notFoundIds.length > 0) {
      throw new Error(`addSelectedRowsById (strict): 有 ${notFoundIds.length} 个 ID 找不到对应行`)
    }
    if (notFoundIds.length > 0) {
      logger.warn('addSelectedRowsById: 部分 ID 找不到对应行', {
        tableName: host.tableName, viewId: host.viewId, notFoundIds, foundCount: toAddIds.length,
      })
    }
    if (toAddIds.length === 0) return 0

    host._selectedRowIds = [...host._selectedRowIds, ...toAddIds]
    this._selectedOrigin = this.originNow()
    this.emitSelectedRowsChanged()
    return toAddIds.length
  }

  /**
   * 根据主键数组移除选中行
   *
   * @returns 实际移除的行数
   */
  removeSelectedRowsById(ids: Array<string | number>): number {
    this.checkDestroyed()
    const host = this.host

    if (!Array.isArray(ids)) {
      logger.warn('removeSelectedRowsById 收到非数组参数', { ids, tableName: host.tableName, viewId: host.viewId })
      return 0
    }
    if (ids.length === 0 || host._selectedRowIds.length === 0) return 0

    const toRemoveSet = new Set(ids)
    const newIds = host._selectedRowIds.filter(id => !toRemoveSet.has(id))
    const removedCount = host._selectedRowIds.length - newIds.length
    if (removedCount > 0) {
      host._selectedRowIds = newIds
      this._selectedOrigin = newIds.length === 0 ? 'none' : this.originNow()
      this.emitSelectedRowsChanged()
    }
    return removedCount
  }

  // ─────────────────────────────────────────────
  // 状态清理
  // ─────────────────────────────────────────────

  /**
   * 清理已不在 rows 中的选中状态
   *
   * 在 rows 被部分刷新（非整体替换）时调用，同步清理失效的指针。
   * @returns 是否发生了清理
   */
  cleanupInvalidSelections(): boolean {
    const host = this.host
    let keylessPruned = false
    if (host._keylessSelectedRows.some(row => host.primaryKey !== '' || !host.rows.includes(row))) {
      host._keylessSelectedRows = host.primaryKey === '' ? host.selectedRows : []
      this._selectedOrigin = host._keylessSelectedRows.length === 0 ? 'none' : this._selectedOrigin
      this.emitSelectedRowsChanged()
      keylessPruned = true
    }
    if (host._keylessCurrentRow !== null && (host.primaryKey !== '' || !host.rows.includes(host._keylessCurrentRow))) {
      host._keylessCurrentRow = null
      this._currentOrigin = 'none'
      this.emitCurrentRowChanged()
      return true
    }
    const rowPkSet = new Set(this.getIdToRowMap().keys())
    const { currentRowPruned, selectedRowsPruned } = pruneInvalidSelections(host, rowPkSet)

    if (currentRowPruned) {
      this._currentOrigin = host.currentRow ? this._currentOrigin : 'none'
      this.emitCurrentRowChanged()
    }
    if (selectedRowsPruned) {
      this._selectedOrigin = host.selectedRows.length === 0 ? 'none' : this._selectedOrigin
      this.emitSelectedRowsChanged()
    }

    return currentRowPruned || selectedRowsPruned || keylessPruned
  }

  // ─────────────────────────────────────────────
  // 值序列化层（value / labels / label）
  // ─────────────────────────────────────────────

  /**
   * 选中行的序列化字符串（供表单 v-model / API 传值使用）。
   *
   * 读取：按 valueField → 主键值 → 分隔符拼接。
   * 写入：按分隔符拆分 token → 匹配行 → setSelectedRowsById。
   */
  get value(): string {
    const host = this.host
    if (host.primaryKey === '' && host.valueField !== undefined) this.getValues()
    if (host.valueField !== undefined) {
      const values: string[] = []
      for (const row of host.selectedRows) {
        const token = DataViewSelectionValue.token(row, host.valueField)
        if (token !== undefined) values.push(token)
      }
      return DataViewSelectionValue.join(values, host.selectionDelimiter)
    }
    // 默认：主键快速路径
    if (!host.selectionDelimiter) {
      return host._selectedRowIds.length > 0 ? String(host._selectedRowIds[0]) : ''
    }
    return host._selectedRowIds.join(host.selectionDelimiter)
  }

  set value(value: string | null | undefined) {
    const host = this.host
    if (!value) { this.clearSelectedRows(); return }

    const tokens = DataViewSelectionValue.split(value, host.selectionDelimiter)
    if (tokens.length === 0) { this.clearSelectedRows(); return }

    if (host.valueField !== undefined) {
      if (host.primaryKey === '') {
        const fields = host.valueField
        const names = typeof fields === 'string' ? [fields] : fields
        const rows = this.getAllRows().filter(row => names.every(field => host.fieldAccess(row, field).read === 'visible'))
        const matched = tokens.flatMap(token => {
          const candidates = rows.filter(row => DataViewSelectionValue.token(row, fields) === token)
          if (candidates.length > 1) throw new Error('DATA_VIEW_VALUE_KEY: 选择值未唯一定位')
          return candidates
        })
        this.setSelectedRows(matched)
        return
      }
      if (Array.isArray(host.valueField)) {
        const fields = host.valueField
        const tokenSet = new Set(tokens)
        const matchedPks: Array<string | number> = []
        for (const row of this.getAllRows()) {
          const parts = fields.map(f => {
            const v: unknown = row[f]
            return v !== undefined && v !== null ? String(v) : ''
          })
          if (tokenSet.has(parts.join(':'))) {
            const pk = host.getPkKey(row)
            if (pk !== undefined) matchedPks.push(pk)
          }
        }
        this.setSelectedRowsById(matchedPks)
        return
      }
      const field = host.valueField
      const tokenSet = new Set(tokens)
      const matchedPks: Array<string | number> = []
      for (const row of this.getAllRows()) {
        const fv: unknown = row[field]
        if (fv !== undefined && fv !== null && tokenSet.has(String(fv))) {
          const pk = host.getPkKey(row)
          if (pk !== undefined) matchedPks.push(pk)
        }
      }
      this.setSelectedRowsById(matchedPks)
      return
    }

    // 默认：token 作为主键值，类型与首行主键保持一致
    const firstRow = host.rows[0]
    const samplePkType = firstRow ? typeof host.getPkKey(firstRow) : 'string'
    const ids: Array<string | number> = samplePkType === 'number'
      ? tokens.map(s => { const n = Number(s); return Number.isFinite(n) ? n : s })
      : tokens
    this.setSelectedRowsById(ids)
  }

  /**
   * 选中行的显示标签数组（供渲染 tag 使用）。
   *
   * 有 labelField 时取对应字段值；否则回退到主键字符串。
   */
  get labels(): string[] {
    const host = this.host
    if (host.primaryKey === '') return host.selectedRows.map(row => {
      const field = host.labelField
      if (field) return host.fieldAccess(row, field).read === 'visible' ? String(row[field] ?? '') : ''
      return ''
    })
    if (!host.labelField) {
      return host._selectedRowIds.map(id => String(id))
    }
    const field = host.labelField
    const rowMap = this.getIdToRowMap()
    return host._selectedRowIds.map(id => {
      const row = rowMap.get(id)
      if (!row) return String(id)
      const v: unknown = row[field]
      return v !== undefined && v !== null ? String(v) : String(id)
    })
  }

  /**
   * 当前行的显示标签（供单选 tag / 面包屑使用）。
   *
   * 有 labelField 时取 currentRow[labelField]；否则回退到主键字符串；无当前行返回 null。
   */
  get label(): string | null {
    const host = this.host
    if (host.primaryKey === '') {
      const row = host.currentRow, field = host.labelField
      return row && field && host.fieldAccess(row, field).read === 'visible' ? String(row[field] ?? '') : null
    }
    if (host._currentRowId === null) return null
    if (!host.labelField) return String(host._currentRowId)
    const row = host.currentRow
    if (!row) return String(host._currentRowId)
    const v: unknown = row[host.labelField]
    return v !== undefined && v !== null ? String(v) : String(host._currentRowId)
  }
  /** 列表的原生值，不序列化字符串；无主键结果只使用显式值字段，不推断rowid或写入身份。 */
  getValues(): Array<string | number | boolean> {
    this.checkDestroyed()
    const host = this.host
    return host.selectedRows.map(row => {
      const fields = host.primaryKey === '' ? host.valueField : host.effectivePkFields
      if (fields === undefined) throw new Error('DATA_VIEW_VALUE_KEY: 无主键选择必须配置valueField')
      const names = typeof fields === 'string' ? [fields] : fields
      if (!names.length || names.some(field => host.fieldAccess(row, field).read !== 'visible')) {
        throw new Error('DATA_VIEW_VALUE_READ: 选择值字段不可读')
      }
      if (host.primaryKey !== '') {
        const key = host.getPkKey(row)
        if (key === undefined) throw new Error('DATA_VIEW_VALUE_KEY: 选中值缺少主键')
        return key
      }
      const value = typeof fields === 'string' ? row[fields] : DataViewSelectionValue.token(row, fields)
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        throw new Error('DATA_VIEW_VALUE_KEY: 选择值必须是标量')
      }
      return value
    })
  }
}
