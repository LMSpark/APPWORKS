/**
 * @module @spark-appworks/spark-data:strategies/crud-tool/crud-tool-rows-delegate
 * 职责：DataSetCrudTool 行级 CRUD 与批量结果收口。
 * 边界：批量结果按实际行操作汇总，不能推断不同来源共同提交成功。
 * AI用途：追踪批量行操作的分项结果和失败位置。
 */

import { isDataRow } from '../../core/data-row-guards'
import { DataSetCrudToolIsCrudResult as isCrudResult } from '../../dataset/dataset-crud-tool-support'
import type { DataTable } from '../../data-table'
import type { DataView } from '../../data-view/data-view'
import type { BatchResult, CrudResult, DataRow } from '../../types'
import type {
  DataSetCrudToolCreateRowParams,
  DataSetCrudToolCreateRowsParams,
  DataSetCrudToolDeleteRowsParams,
  DataSetCrudToolRowSelectorParams,
  DataSetCrudToolUpdateRowParams,
  DataSetCrudToolUpdateRowsParams,
  DataSetCrudToolViewSelectorParams,
} from '../../dataset/dataset-crud-tool-types'

/** 行操作委托宿主。 */
type CrudToolRowsHost = Readonly<{
  /** 按表键定位目标，缺失即中止操作。 */
  readonly getTableOrThrow: (tableName: string) => DataTable
  /** 按表与视图标识定位实例，找不到时显式报错。 */
  readonly getViewOrThrow: (tableName: string, viewId?: string) => DataView
  /** 拒绝缺失或空白的名称参数。 */
  readonly requireNonEmptyString: (value: string | undefined, label: string) => string
  /** 检查调用参数是否为对象。 */
  readonly requireObjectArg: <T extends object>(value: T, label: string) => T
  /** 拒绝空的批量操作输入。 */
  readonly requireNonEmptyArray: <T>(value: T[] | undefined, label: string) => T[]
}>

/** DataSetCrudTool 行 CRUD 委托。 */
export class CrudToolRowsDelegate {
  /** 通过工具宿主取得处理行操作的目标视图。 */
  constructor(private readonly host: CrudToolRowsHost) {}

  /** 列出当前视图已持有的记录。 */
  listRows(params: DataSetCrudToolViewSelectorParams): DataRow[] {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'listRows.tableName')
    return [...this.host.getViewOrThrow(tableName, params.viewId ?? 'default').rows]
  }

  /** 按行键取得视图中的记录，未命中返回空值。 */
  getRow(params: DataSetCrudToolRowSelectorParams): DataRow | undefined {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'getRow.tableName')
    const viewId = params.viewId ?? 'default'
    const view = this.host.getViewOrThrow(tableName, viewId)
    // 行查找支持树形 children 递归扫描，避免调用方区分平铺表和树表。
    return this.findRowById(view.rows, params.id, row => view.getPkKey(row))
  }

  /** 在指定视图新增一行。 */
  async createRow(params: DataSetCrudToolCreateRowParams): Promise<DataRow | CrudResult<DataRow>> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'createRow.tableName')
    const data = this.host.requireObjectArg(params.data, 'createRow.data')
    const viewId = params.viewId ?? 'default'
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    const result = await this.addRowToView(view, data)
    // 无远端 API 的 default view 同时承担 DataTable.rows 的静态源数据，需要双向保持一致。
    this.syncInlineDefaultRows(table, viewId)
    return result
  }

  /** 向目标视图批量添加输入行。 */
  async createRows(params: DataSetCrudToolCreateRowsParams): Promise<CrudResult<BatchResult>> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'createRows.tableName')
    const items = this.host.requireNonEmptyArray(params.items, 'createRows.items')
    const viewId = params.viewId ?? 'default'
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    const hasFormalExplicitIdentity = view.requiresExplicitIdentitySubmission
      && items.some(item => Object.hasOwn(item, view.primaryKey))
    const result = this.shouldUseRemoteBatch(table, view) && !hasFormalExplicitIdentity
      ? await view.crud.batchCreateRecords(items)
      : await this.executeBatchLocal(items, item => this.addRowToView(view, item))
    this.syncInlineDefaultRows(table, viewId)
    return result
  }

  /** 按行键修改指定字段。 */
  async updateRow(params: DataSetCrudToolUpdateRowParams): Promise<boolean | CrudResult<DataRow>> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'updateRow.tableName')
    const data = this.host.requireObjectArg(params.data, 'updateRow.data')
    const viewId = params.viewId ?? 'default'
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    const result = await view.editRowById(params.id, data)
    // 仅同步内联 default view，避免误把远端视图状态反写成静态源数据。
    this.syncInlineDefaultRows(table, viewId)
    return result
  }

  /** 逐行匹配目标并应用各自的修改。 */
  async updateRows(params: DataSetCrudToolUpdateRowsParams): Promise<CrudResult<BatchResult>> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'updateRows.tableName')
    const items = this.host.requireNonEmptyArray(params.items, 'updateRows.items')
    const viewId = params.viewId ?? 'default'
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    const result = this.shouldUseRemoteBatch(table, view)
      ? await view.crud.batchUpdateRecords(items.map((item) => ({
        ...item.data,
        [view.primaryKey]: item.id,
      })))
      : await this.executeBatchLocal(items, (item) => view.editRowById(item.id, item.data))
    this.syncInlineDefaultRows(table, viewId)
    return result
  }

  /** 按行键删除指定记录。 */
  async deleteRow(params: DataSetCrudToolRowSelectorParams): Promise<boolean | CrudResult<boolean>> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'deleteRow.tableName')
    const viewId = params.viewId ?? 'default'
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    const result = await view.removeRow(params.id)
    this.syncInlineDefaultRows(table, viewId)
    return result
  }

  /** 按给定的键集合删除目标记录。 */
  async deleteRows(params: DataSetCrudToolDeleteRowsParams): Promise<CrudResult<BatchResult>> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'deleteRows.tableName')
    const ids = this.host.requireNonEmptyArray(params.ids, 'deleteRows.ids')
    const viewId = params.viewId ?? 'default'
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    const result = this.shouldUseRemoteBatch(table, view)
      ? await view.crud.batchDeleteRecords(ids)
      : await this.executeBatchLocal(ids, (id) => view.removeRow(id))
    this.syncInlineDefaultRows(table, viewId)
    return result
  }

  private syncInlineDefaultRows(table: DataTable, viewId: string): void {
    if (viewId !== 'default' || table.api !== undefined) return
    const defaultView = table.getView('default')
    table.rows = [...(defaultView?.rows ?? [])]
  }

  private shouldUseRemoteBatch(table: DataTable, view: DataView): boolean {
    return table.api !== undefined && view.commitMode === 'immediate'
  }

  private addRowToView(view: DataView, data: DataRow): Promise<DataRow | CrudResult<DataRow>> {
    if (!view.requiresExplicitIdentitySubmission || !Object.hasOwn(data, view.primaryKey)) return view.addRow(data)
    if (!view.supportsExplicitIdentityCreate) return view.addRow(data)
    const field = view.primaryKey
    const value = data[field]
    if ((typeof value !== 'string' && typeof value !== 'number')
      || (typeof value === 'string' && value.trim().length === 0)
      || (typeof value === 'number' && !Number.isFinite(value))) {
      throw new Error(`DATA_SET_CRUD_IDENTITY: ${field} 必须是非空字符串或有限数字`)
    }
    const ordinary = Object.fromEntries(Object.entries(data).filter(([name]) => name !== field))
    return view.addRowWithIdentity({field, value}, ordinary)
  }

  private async executeBatchLocal<T>(
    items: T[],
    executor: (item: T) => Promise<unknown>,
  ): Promise<CrudResult<BatchResult>> {
    const results: CrudResult[] = []
    for (const item of items) {
      try {
        const result = await executor(item)
        if (result === false) {
          results.push({ success: false, message: `Item "${String(item)}" not found` })
        } else {
          results.push(this.toCrudResult(result, true))
        }
      } catch (error) {
        results.push(this.toCrudResult(error, false))
      }
    }
    return this.toBatchCrudResult(results)
  }

  private toCrudResult(result: unknown, defaultSuccess: boolean): CrudResult {
    if (isCrudResult(result)) {
      return result
    }

    if (result instanceof Error) {
      return {
        success: false,
        error: result,
        message: result.message,
      }
    }

    if (defaultSuccess) {
      return {
        success: true,
        ...(result !== undefined ? { data: result } : {}),
      }
    }
    return {
      success: false,
      ...(result !== undefined ? { data: result } : {}),
    }
  }

  private toBatchCrudResult(results: CrudResult[]): CrudResult<BatchResult> {
    const errors = results.flatMap((result) =>
      result.success === false && result.error instanceof Error ? [result.error] : [])
    const failureCount = results.filter((result) => result.success === false).length

    return {
      success: true,
      data: {
        successCount: results.length - failureCount,
        failureCount,
        results,
        errors,
      },
      ...(failureCount > 0 ? { message: `Batch completed with ${failureCount} failure(s)` } : {}),
    }
  }

  private findRowById(
    rows: readonly DataRow[],
    id: string | number,
    getPkKey: (row: DataRow) => string | number | undefined,
  ): DataRow | undefined {
    const stack = [...rows]
    while (stack.length > 0) {
      const row = stack.shift()
      if (!row) continue
      if (getPkKey(row) === id) return row
      const children = row['children']
      if (Array.isArray(children)) {
        stack.unshift(...children.filter(isDataRow))
      }
    }
    return undefined
  }
}
