/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-save-delegate
 * 职责：单个 DataSet 的保存协调者——独占 DataSetSaveState，装配范围、日志、核验、事务与执行五个子委托并连接它们的协作关系。
 * 边界：不实现保存语义本身；依赖方向固定为 scope ← journal ← verification ← execution，事务委托只被执行委托使用，无环。
 * AI用途：沿数据集保存入口定位范围、执行、日志与核验之间的交接。
 */

import { DataSetSaveExecutionDelegate } from './dataset-save-execution-delegate'
import type { DataSetSaveHost } from './dataset-save-host'
import { DataSetSaveJournalDelegate } from './dataset-save-journal-delegate'
import { DataSetSaveScopeDelegate } from './dataset-save-scope-delegate'
import { DataSetSaveState } from './dataset-save-state'
import { DataSetSaveTransactionDelegate } from './dataset-save-transaction-delegate'
import { DataSetSaveVerificationDelegate } from './dataset-save-verification-delegate'

/** 单 DataSet 保存协调委托。 */
export class DataSetSaveDelegate {
  /** 解析并约束本次请求的目标范围。 */
  readonly scope: DataSetSaveScopeDelegate
  /** 追踪原批次各阶段执行与核验状态的保存日志。 */
  readonly journal: DataSetSaveJournalDelegate
  /** 核验原批次的提交结果与保存日志。 */
  readonly verification: DataSetSaveVerificationDelegate
  /** 负责组织同一事务范围内的保存操作。 */
  readonly transaction: DataSetSaveTransactionDelegate
  /** 按计划调度各阶段的实际写入。 */
  readonly execution: DataSetSaveExecutionDelegate

  /** @param host 本 DataSet 的窄宿主。 */
  constructor(host: DataSetSaveHost) {
    const state = new DataSetSaveState()
    this.scope = new DataSetSaveScopeDelegate(host)
    this.journal = new DataSetSaveJournalDelegate(host, state, this.scope)
    this.verification = new DataSetSaveVerificationDelegate({host, state, journal: this.journal, scope: this.scope})
    this.transaction = new DataSetSaveTransactionDelegate(host)
    this.execution = new DataSetSaveExecutionDelegate({
      host, state, journal: this.journal, scope: this.scope, verification: this.verification, transaction: this.transaction,
    })
  }
}
