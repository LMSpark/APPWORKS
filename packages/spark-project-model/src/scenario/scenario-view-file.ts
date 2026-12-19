/**
 * @module @spark-appworks/spark-project-model:scenario/scenario-view-file
 * 职责：场景共享文件的编辑历史与保存基线。
 * 边界：一个场景一个owner，新建草稿不能冒充已持久化。
 * AI用途：编辑场景视图并保持并发保存期间的新修改。
 */
import { SnapshotHistory } from '@spark-appworks/spark-utils'
import { ScenarioViewConfig } from './scenario-view-config'
import {ScenarioViewData} from './scenario-view-data'

/** 单次 DataSet 保存捕获的提交原文和写前基线；对象身份标识当前待核验提交。 */
export type ScenarioViewSubmission = Readonly<{
  /** 对应本次编辑、预览或写入的文件正文。 */
  text: string;
  /** 提交或编辑前用于比对的已知内容。 */
  baseline: string | null
}>

/**
 * 存储适配器对特定提交作出的明确未应用证明。
 * 只用于替换尚未开始且目标资源匹配的拒绝；读回错误、响应丢失或超时不得构造此错误。
 * @property resourceId 定位共享场景配置所在的文件资源。
 * @property code 用于识别场景写入未生效的错误码。
 */
export class ScenarioViewWriteNotAppliedError extends Error {
  /** 携带资源 ID、明确拒绝代码和说明，供提交方核对本次写入确实未应用。 */
  constructor(readonly resourceId: string, readonly code: string, message: string) {
    super(message)
    this.name = 'ScenarioViewWriteNotAppliedError'
  }
}

/** 场景共享配置的编辑 owner；保存回执仅标记实际提交文本，不能清除等待期间的新编辑。 */
export class ScenarioViewFile {
  readonly #scenarioId: string
  readonly #history = new SnapshotHistory<string>(100)
  #data: ScenarioViewData
  #savedText: string
  #persisted = true
  #value: ScenarioViewConfig
  readonly #listeners = new Set<() => void>()
  #revision = 0
  #saveStatus: 'idle' | 'pending' | 'unknown' = 'idle'
  #submission: ScenarioViewSubmission | null = null
  #invalid = false

  /** 从真实已读取的单场景文件建立保存基线；新增文件应调用 createDraft。 */
  public constructor(scenarioId: string, initialText: string) {
    this.#value = new ScenarioViewConfig(scenarioId, initialText)
    this.#scenarioId = this.#value.scenarioId
    this.#data = new ScenarioViewData(this.#scenarioId, initialText, initialText, () => this.assertValid())
    this.#savedText = initialText
    this.#history.push(initialText)
  }

  /** 验证单场景配置并创建尚未持久化的脏草稿，不能据此声称远端保存成功。 */
  public static createDraft(scenarioId: string, text: string): ScenarioViewFile {
    const file = new ScenarioViewFile(scenarioId, text)
    file.#persisted = false
    file.resetData(text)
    return file
  }

  /** 标记当前场景是否已有持久化基线。 */
  public get isPersisted(): boolean { return this.#persisted }
  /** 定位多个页面可共享的数据场景。 */
  public get scenarioId(): string { return this.#scenarioId }
  /** 当前编辑中的场景视图配置。 */
  public get value(): ScenarioViewConfig { this.assertValid(); return this.#value }
  /** 最近确认保存的正文基线。 */
  public get savedText(): string { return this.#savedText }
  /** 检查当前内容是否含尚未确认的修改。 */
  public get isDirty(): boolean { return !this.#invalid && (this.#saveStatus !== 'idle' || !this.#persisted || this.#data.text !== this.#savedText) }
  /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
  public get revision(): number { return this.#revision }
  /** 区分写入中与仍待核验的结果。 */
  public get saveStatus(): 'idle' | 'pending' | 'unknown' { return this.#saveStatus }
  /** 本次原样送交服务的场景文本。 */
  public get submittedText(): string | null { return this.#submission?.text ?? null }
  /** 保留提交内容及基线，供后续核验。 */
  public get submission(): ScenarioViewSubmission | null { return this.#submission }
  /** 当前历史游标前是否仍有快照。 */
  public get canUndo(): boolean { return this.#history.canUndo }
  /** 当前历史游标后是否仍有快照。 */
  public get canRedo(): boolean { return this.#history.canRedo }
  /** 取得当前编辑版本的完整文本。 */
  public getText(): string { this.assertValid(); return this.#data.text }
  /** 原生 DataSet 提交文件视图变更；调用者提供实际存储适配，不直接拼接请求。 */
  public async saveChanges(write: (text: string) => Promise<void>): Promise<void> {
    this.assertValid()
    if (this.#saveStatus !== 'idle') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 须先核验上次保存')
    await this.#data.save(write)
  }

  private resetData(text: string): void {
    const data = new ScenarioViewData(this.#scenarioId, this.#persisted ? this.#savedText : null, text, () => this.assertValid())
    this.#data.destroy()
    this.#data = data
  }
  /** 订阅本实例的变更通知。 */
  public subscribe(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  private notify(): void { for (const listener of this.#listeners) listener() }
  private assertValid(): void { if (this.#invalid) throw new Error('SCENARIO_VIEW_FILE_INVALID: 该草稿已放弃') }

  /** 捕获当前场景正文并进入保存状态。 */
  public beginSave(submitted: string, baseline: string | null): void {
    this.assertValid()
    if (this.#saveStatus !== 'idle') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 须先核验上次保存')
    this.#submission = { text: submitted, baseline }
    this.#saveStatus = 'pending'
    this.#revision++
    this.notify()
  }

  /** 保留原提交并标记结果待核验。 */
  public markSaveUnknown(): void {
    this.assertValid()
    if (this.#saveStatus !== 'pending') throw new Error('SCENARIO_VIEW_SAVE_STATE: 无在途保存')
    this.#saveStatus = 'unknown'
    this.#revision++
    this.notify()
  }

  /** 仅在提交仍待确认时标为未知。 */
  public markSaveUnknownIfPending(): void {
    if (this.#saveStatus === 'pending') this.markSaveUnknown()
  }

  /** 将已确认的原提交作为新保存基线。 */
  public confirmSubmitted(): void {
    this.assertValid()
    if (!this.#submission || this.#saveStatus === 'idle') throw new Error('SCENARIO_VIEW_SAVE_STATE: 无待核验提交')
    const text = this.getText()
    this.#savedText = this.#submission.text
    this.#persisted = true
    this.#submission = null
    this.#saveStatus = 'idle'
    this.resetData(text)
    this.#revision++
    this.notify()
  }

  /**
   * 仅在写入适配器明确证明替换未开始后，结算同一对象标识的当前提交。
   * 拒绝其他或已过期提交；保留当前文本、已保存基线和撤销历史，使草稿仍可重试。
   */
  public rejectSaveBeforeApply(submission: ScenarioViewSubmission): void {
    this.assertValid()
    if (this.#saveStatus !== 'pending' || this.#submission !== submission) {
      throw new Error('SCENARIO_VIEW_SAVE_STATE: 明确拒绝不属于当前待提交内容')
    }
    this.#submission = null
    this.#saveStatus = 'idle'
    this.resetData(this.getText())
    this.#revision++
    this.notify()
  }

  /** 使当前场景文件的状态失效。 */
  public invalidate(): void {
    this.assertValid()
    if (this.#saveStatus === 'pending') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 在途提交不可放弃')
    this.#invalid = true
    this.#data.destroy()
    this.#saveStatus = 'idle'
    this.#submission = null
    this.#revision++
    this.notify()
  }

  /** 将新文本作为本地编辑内容。 */
  public setText(text: string): void {
    this.assertValid()
    if (text === this.getText()) return
    const value = new ScenarioViewConfig(this.#scenarioId, text)
    this.#history.push(text)
    this.#data.text = text
    this.#value = value
    this.#revision++
    this.notify()
  }

  /** 从读取的文本初始化场景文件。 */
  public loadText(text: string): void {
    this.assertValid()
    if (this.#saveStatus === 'pending') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 在途保存不可重载')
    const value = new ScenarioViewConfig(this.#scenarioId, text)
    this.#history.clear()
    this.#history.push(text)
    this.#savedText = text
    this.#persisted = true
    this.resetData(text)
    this.#value = value
    this.#saveStatus = 'idle'
    this.#submission = null
    this.#revision++
    this.notify()
  }

  /** 登记已确认的保存基线。 */
  public markSaved(submittedText: string): void {
    this.assertValid()
    new ScenarioViewConfig(this.#scenarioId, submittedText)
    const text = this.getText()
    this.#savedText = submittedText
    this.#persisted = true
    this.resetData(text)
    this.#revision++
    this.notify()
  }

  /** 恢复到上一个本地编辑快照。 */
  public undo(): boolean {
    this.assertValid()
    const text = this.#history.undo()
    if (text === null) return false
    this.#value = new ScenarioViewConfig(this.#scenarioId, text)
    this.#data.text = text
    this.#revision++
    this.notify()
    return true
  }

  /** 重新应用被撤销的本地编辑。 */
  public redo(): boolean {
    this.assertValid()
    const text = this.#history.redo()
    if (text === null) return false
    this.#value = new ScenarioViewConfig(this.#scenarioId, text)
    this.#data.text = text
    this.#revision++
    this.notify()
    return true
  }
}
