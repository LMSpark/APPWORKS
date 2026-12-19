/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-link-delegate
 * 职责：单个 DataSet 的级联与资源关系协调者——独占 DataSetLinkState，装配索引委托与定义委托并连接二者的回调。
 * 边界：不持有 `resourceRelations`/`viewCascades` 本身，只经 DataSetLinkHost 读写；索引与定义委托之间的循环依赖仅在此处以闭包解开。
 * AI用途：追踪关系定义变化如何通知索引重建和字段联动。
 */

import { DataSetLinkDefinitionDelegate } from './dataset-link-definition-delegate'
import type { DataSetLinkHost } from './dataset-link-host'
import { DataSetLinkIndexDelegate } from './dataset-link-index-delegate'
import { DataSetLinkState } from './dataset-link-state'

/** 单 DataSet 级联与资源关系协调委托。 */
export class DataSetLinkDelegate {
  /** 节点在父级子列表中的位置。 */
  readonly index: DataSetLinkIndexDelegate
  /** 决定联动来源与目标的字段级联配置。 */
  readonly definition: DataSetLinkDefinitionDelegate

  /** @param host 本 DataSet 的窄宿主。 */
  constructor(host: DataSetLinkHost) {
    const state = new DataSetLinkState()
    this.definition = new DataSetLinkDefinitionDelegate(host, () => { this.index.rebuildDataLinks() })
    this.index = new DataSetLinkIndexDelegate(host, state, cascade => { this.definition.assertCascadeShape(cascade) })
  }
}
