/**
 * @module @spark-appworks/spark-data:strategies/request/query-record-delegate
 * 职责：按服务端主键或本地主键值拉取单条记录，并按选项同步回本视图 rows。
 * 边界：无状态；记录读取经 CRUD 委托，行同步沿 DataView 既有同步入口，不读取查询 owner 与结果。
 * AI用途：核对单条记录按键读取后是否应同步回当前行集。
 */

import type { DataView } from '../../data-view/data-view'
import type { CrudResult, DataRow, RetrieveRecordOptions } from '../../types'
import type { QueryRequestHost } from './query-request-host'

/** 单条记录拉取委托；不含状态。 */
export class QueryRecordDelegate {
  /** 绑定当前视图的记录读取和行同步入口。 */
  constructor(private readonly host: QueryRequestHost) {}

  private get view(): DataView { return this.host.getView() }

  /**
   * 按服务端 PK 拉取单条记录。
   * 默认会将结果同步回本地 rows；可选设为当前行。
   *
   * @param pk 服务端主键 payload。
   * @param options 单条记录拉取后的同步选项。
   */
  async retrieveRecord(
    pk: Record<string, unknown>,
    options?: RetrieveRecordOptions,
  ): Promise<CrudResult<DataRow>> {
    this.host.checkDestroyed()
    const result = await this.host.crudRetrieveRecord(pk)
    if (result.success && result.data) {
      this.host.syncRetrievedRow(result.data, options)
    }
    return result
  }

  /**
   * 按本地主键值拉取单条记录。
   * 若本地已存在该行，会优先构造真实服务端 PK；否则回退到 `{ [primaryKey]: id }`。
   *
   * @param id 本地主键值。
   * @param options 单条记录拉取后的同步选项。
   */
  async retrieveRecordById(
    id: string | number,
    options?: RetrieveRecordOptions,
  ): Promise<CrudResult<DataRow>> {
    this.host.checkDestroyed()
    const view = this.view
    const localRow = this.host.getRowById(id)
    const serverPk = localRow
      ? view.buildServerPk(localRow)
      : { [view.primaryKey]: id }
    const result = await this.host.crudRetrieveRecord(serverPk)
    if (result.success && result.data) {
      this.host.syncRetrievedRow(result.data, options, id)
    }
    return result
  }
}
