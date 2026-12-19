/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-save-host
 * 职责：声明保存委托家族从单个 DataSet 取得所需入口的窄宿主合同。
 * 边界：只暴露具名读取入口与两处必须回到 DataSet 公开方法的调用（saveChanges、日志）；不暴露 DataSet 私有字段，也不提供任何写入入口。
 * AI用途：确认保存委托从所属数据集取得哪些视图、关系和执行能力。
 */

import type { HttpClientBase } from '@spark-appworks/spark-utils'
import type { DataSet } from '../../dataset/dataset'
import type { DataTable } from '../../data-table'
import type { DataView } from '../../data-view/data-view'
import type {
  CrudResult, DataResourceRelation, DataSetSaveChangesConfig, DataSetSaveChangesOptions, DataSetSaveChangesResult,
  DataSetSaveJournal,
} from '../../types'

/**
 * 保存宿主：由 DataSet 的懒 getter 以闭包对象构造，每个 DataSet 一份。
 * 所有读取均即时读取（`tables`、`resourceRelations` 会被整体替换）；本宿主不写入 DataSet 的任何共享状态，
 * 保存状态由 DataSetSaveState 独占。原实现中经 `this.` 调用 DataSet 公开成员之处（saveChanges、saveJournal、prepareSaveJournal、
 * releaseSettledSaveJournal、discardSaveJournalNotApplied、settleConfirmedDetachedSaves、getView、destroyed 等），委托均经本宿主回到同一公开成员，
 * 保证外部对这些成员的替换与监视仍然生效。
 */
export type DataSetSaveHost = Readonly<{
  /** DataSet 自身；仅作身份比较实参，委托不读取其私有状态。 */
  readonly getDataSet: () => DataSet
  /** 读取空间对应的正式场景标识。 */
  readonly getScenarioId: () => string | undefined
  /** 获取保存日志对应的空间名。 */
  readonly getDataSetName: () => string
  /** 对应 DataSet.destroyed。 */
  readonly isDestroyed: () => boolean
  /** 列出当前空间中的表实例。 */
  readonly getTables: () => Record<string, DataTable>
  /** 对应 DataSet.getView：只读取，不创建视图。 */
  readonly getView: (tableName: string, viewId: string) => DataView | undefined
  /** 读取空间声明的资源间关系。 */
  readonly getResourceRelations: () => DataResourceRelation[] | undefined
  /** 读取本次保存采用的提交配置。 */
  readonly getSaveChangesConfig: () => DataSetSaveChangesConfig | undefined
  /** 取得由宿主共享的请求客户端。 */
  readonly getSharedHttpClient: () => HttpClientBase | undefined
  /** 取得请求模板替换所需的参数。 */
  readonly getRequestTemplateParams: () => Record<string, unknown>
  /** 向宿主记录本次处理异常。 */
  readonly logError: (message: string) => void
  /** 选项回填仍在途时返回其结算 Promise，否则 undefined；保存不得在无在途时插入额外异步步骤。 */
  readonly settleOptionFill: () => Promise<void> | undefined
  /** 对应 DataSet.saveChanges 公开方法。 */
  readonly saveChanges: (options: DataSetSaveChangesOptions) => Promise<CrudResult<DataSetSaveChangesResult>>
  /** 对应 DataSet.saveJournal 公开 getter；委托读取日志投影一律经此，DataSet 的 getter 是唯一从状态投影之处。 */
  readonly readSaveJournal: () => DataSetSaveJournal
  /** 对应 DataSet.prepareSaveJournal 公开方法。 */
  readonly prepareSaveJournal: (options: DataSetSaveChangesOptions) => DataSetSaveJournal
  /** 对应 DataSet.releaseSettledSaveJournal 公开方法。 */
  readonly releaseSettledSaveJournal: (batchId: string) => DataSetSaveJournal
  /** 对应 DataSet.discardSaveJournalNotApplied 公开方法。 */
  readonly discardSaveJournalNotApplied: () => DataSetSaveJournal
  /** 对应 DataSet.settleConfirmedDetachedSaves 公开方法。 */
  readonly settleConfirmedDetachedSaves: () => DataSetSaveJournal
}>
