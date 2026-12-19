/**
 * @module @spark-appworks/spark-data:strategies/request/query-request-delegate
 * 职责：单个 DataView 的查询请求协调者：装配范围守卫、加载编排、结果加载、结果摄取、单条记录与刷新调度六个子委托，
 * 并持有其中的运行状态（进行中的 requestData、延期刷新登记）。
 * 边界：请求代次、查询结果、查询 owner 等共享私有状态仍归 DataView，只经 QueryRequestHost 读写。
 * AI用途：从视图请求入口定位加载、结果接纳与延期刷新的协作关系。
 */

import { QueryIngestDelegate } from './query-ingest-delegate'
import { QueryLoadDelegate } from './query-load-delegate'
import { QueryRecordDelegate } from './query-record-delegate'
import { QueryRefreshDelegate } from './query-refresh-delegate'
import type { QueryRequestHost } from './query-request-host'
import { QueryRunDelegate } from './query-run-delegate'
import { QueryScopeDelegate } from './query-scope-delegate'

/** 单视图查询请求协调委托。 */
export class QueryRequestDelegate {
  /** 解析并约束本次请求的目标范围。 */
  readonly scope: QueryScopeDelegate
  /** 负责派发与跟踪本次查询。 */
  readonly run: QueryRunDelegate
  /** 负责把有效结果应用到当前视图。 */
  readonly ingest: QueryIngestDelegate
  /** 缓存未命中时装载本次结果。 */
  readonly load: QueryLoadDelegate
  /** 负责按记录处理查询行。 */
  readonly record: QueryRecordDelegate
  /** 负责分页、排序与过滤变化后的重新装载。 */
  readonly refresh: QueryRefreshDelegate

  /** @param host 本视图的窄宿主；委托经它读取查询 owner、结果与请求代次，各写入入口均为单一窄方法。 */
  constructor(host: QueryRequestHost) {
    this.scope = new QueryScopeDelegate(host)
    this.ingest = new QueryIngestDelegate(host)
    this.load = new QueryLoadDelegate(host, this.scope, this.ingest)
    this.run = new QueryRunDelegate(host, this.scope, this.load)
    this.record = new QueryRecordDelegate(host)
    this.refresh = new QueryRefreshDelegate(host, this.scope, this.run)
  }
}
