/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-ledger
 * 职责：持有蓝图工作区一次原提交的未确认行身份、原字段快照与批量暂存阻断标记；由 BlueprintWorkspaceDataView 独占，并只交给声明过的协作者。
 * 边界：只维护状态，不判断提交是否已确认、不派发保存；字段为真私有，仅经下列窄方法读写。
 * AI用途：核验未确认写入时取回原行身份、字段和改绑前来源，避免采用当前选中行。
 */

import type {BlueprintReceiptCheck,BlueprintUpdateBatch} from '@spark-appworks/spark-project-model'
import type {DictionaryChoiceCheck} from '@spark-appworks/spark-reference-data'

/** 原提交行身份：与 DataView 主键一致，字符串或数字。 */
export type BlueprintLedgerRowId = string | number

/** 暂存原绑定快照时禁止再次应用编辑行。 */
type BlueprintLedgerStageOptions = Readonly<{
  /** 纯修改批次的原命令，其他保存不参与。 */
  updates: BlueprintUpdateBatch | undefined
  /** 只核当前批准的原批次，普通手工编辑不接收。 */
  receipt?:BlueprintReceiptCheck | undefined
  /** 原批选项的独立回读，缺失表示没有本次选用。 */
  readChoices: DictionaryChoiceCheck['readback'] | undefined
  /** 提交前读取的原数据空间。 */
  originalDataSpaceBindings: Map<BlueprintLedgerRowId, string | null>
  /** 是否将仍在编辑的补丁纳入本次保存。 */
  applyEditingRows: false
}>

/** 未确认提交账本；ids 返回存活数组（与原实现一致，保存时直接传给 DataSet）。 */
export class BlueprintUnconfirmedLedger {
  #ids: BlueprintLedgerRowId[] = []
  #patches = new Map<BlueprintLedgerRowId, Record<string, unknown>>()
  #options: BlueprintLedgerStageOptions | undefined
  /** 批量暂存回滚未确认：保存与取消必须先清理原目标。 */
  #stageBlocked = false

  /** 用于精确回读本批操作目标的行键。 */
  get ids(): BlueprintLedgerRowId[] {return this.#ids}

  /** 按原行保存待核验的修改明细。 */
  get patches(): ReadonlyMap<BlueprintLedgerRowId, Record<string, unknown>> {return this.#patches}

  /** 原 DataSet 提交的暂存选项，核验时必须保持一致。 */
  get applyEditingRows(): false | undefined {return this.#options?.applyEditingRows}

  /** 标记当前是否因待核验提交而暂停暂存。 */
  get stageBlocked(): boolean {return this.#stageBlocked}

  /** 核验时仅允许指向原批的只读动作。 */
  get updates() {return this.#options?.updates}

  /** 与暂存批次同时释放的原请求回执核验。 */
  get receipt() {return this.#options?.receipt}

  /** 仅保留按本次选择复读的入口，不沿用编辑权限。 */
  get readChoices() {return this.#options?.readChoices}

  /** 字段待回读时，保留该原查询已确认的空间身份。 */
  originalDataSpaceBinding(id: BlueprintLedgerRowId): string | null | undefined {
    return this.#options?.originalDataSpaceBindings.get(id)
  }

  /** 登记原提交的行身份与字段快照；两者一起替换。 */
  stage(
    ids: BlueprintLedgerRowId[], patches: Map<BlueprintLedgerRowId, Record<string, unknown>>,
    options?: BlueprintLedgerStageOptions,
  ): void {
    this.#ids = ids
    this.#patches = patches
    this.#options = options
  }

  /** 清空行身份与字段快照；不改变阻断标记。 */
  clear(): void {
    this.#ids = []
    this.#patches.clear()
    this.#options = undefined
  }

  /** 仅移除一个行身份及其字段快照。 */
  forget(id: BlueprintLedgerRowId): void {
    this.#ids = this.#ids.filter(item => item !== id)
    this.#patches.delete(id)
    this.#options?.originalDataSpaceBindings.delete(id)
  }

  /** 阻止新草稿覆盖原提交依据。 */
  blockStage(): void {this.#stageBlocked = true}

  /** 在核实原结果后恢复暂存。 */
  releaseStageBlock(): void {this.#stageBlocked = false}
}
