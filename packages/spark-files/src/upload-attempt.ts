/**
 * @module @spark-appworks/spark-files:upload-attempt
 * 职责：按一次命令捕获原文件，区分未派发、已派发待核与字节已确认。
 * 边界：由原命令注入上传和回读，包内不发 HTTP，不登记路径，不自动重传。
 * AI用途：首轮走 submit，中断后只走 verify，确认后才允许业务消费回执。
 */

/** 保存命令据此保留原次，禁止换文件或猜路径补传。 */
export class FileUploadUnconfirmed extends Error {}

/** 原命令的单文件传输合同。仅明确未生效的失败可直接抛出普通错误。 */
type UploadOptions<T extends object> = Readonly<{
  /** 本次选定的原生文件，只保留引用。 */
  file: File
  /** 出错时区分模板、图片等用途。 */
  label: string
  /** 核对调用和执行域，原文件的业务写入条件由 dispatch 另行检查。 */
  assertCurrent: () => void
  /** 可能已经写入但没有回执时，传输方须标记 fileResourceMutationMayHaveApplied。 */
  dispatch: (file: File) => Promise<T>
  /** 以同一文件和同一回执对象重读字节，失败抛错。 */
  verifyBytes: (input: Readonly<{file: File; receipt: T}>) => Promise<void>
}>

function uncertain(error: unknown): boolean {
  return error instanceof FileUploadUnconfirmed || typeof error === 'object' && error !== null
    && 'fileResourceMutationMayHaveApplied' in error && error.fileResourceMutationMayHaveApplied === true
}

/** 一个实例绑定一份上传意图。仅命令持有，文件与回执不进入行或 JSON。 */
export class FileUploadAttempt<T extends object> {
  readonly #input: UploadOptions<T>
  #ack: T | undefined
  #sent = false
  #busy = false
  #confirmed = false

  /** 立即取值，后续选择不得替换同名同大小的文件或原回读能力。 */
  constructor(input: UploadOptions<T>) {
    this.#input = {...input}
  }

  /** 判断恢复时传入的是否仍为原对象。 */
  get file(): File { return this.#input.file }

  /** 在途、结果未知和已确认都不能重发。 */
  get dispatched(): boolean { return this.#sent || this.#busy }

  /** 未读回原字节前不暴露路径。 */
  get confirmed(): T | undefined { return !this.#busy && this.#confirmed ? this.#ack : undefined }

  /** 仅核对原命令携带的文件名和字节数，不能据此认定同名文件内容相同。 */
  matchesMetadata(originalName: unknown, size: unknown): boolean {
    return originalName === this.file.name && size === this.file.size
  }

  /** 交接前复核原执行域和回执行。仍须由调用者核原命令键、路径可读性及业务关联。 */
  confirmedFor(originalName: unknown, size: unknown): T | undefined {
    if (!this.#confirmed || this.#busy || !this.matchesMetadata(originalName, size)) return undefined
    this.#input.assertCurrent()
    return this.#ack
  }

  /** 在首次等待前占用本次命令，得到回执后才按原文件回读。 */
  async submit(): Promise<T> {
    const {file, label, dispatch, assertCurrent} = this.#input
    if (this.dispatched) throw new FileUploadUnconfirmed(`原${label}上传已派发，禁止重传`)
    this.#busy = true
    try {
      assertCurrent()
      this.#ack = await dispatch(file)
      this.#sent = true
      return await this.readOriginal()
    } catch (error) {
      if (!this.#sent && !uncertain(error)) throw error
      this.#sent = true
      throw new FileUploadUnconfirmed(`${label}上传结果未确认：${error instanceof Error ? error.message : String(error)}`, {cause:error})
    } finally {
      this.#busy = false
    }
  }

  /** 只重读已有回执，不重新检查首次写入的业务前提，不重新调用上传。 */
  async verify(): Promise<T> {
    if (this.#busy) throw new FileUploadUnconfirmed('原上传或核验仍在进行')
    this.#busy = true
    try {
      return await this.readOriginal()
    } catch (error) {
      if (error instanceof FileUploadUnconfirmed) throw error
      throw new FileUploadUnconfirmed(`原${this.#input.label}字节尚未核定：${error instanceof Error ? error.message : String(error)}`, {cause:error})
    } finally {
      this.#busy = false
    }
  }

  private async readOriginal(): Promise<T> {
    const {assertCurrent, file, verifyBytes, label} = this.#input
    const receipt = this.#ack
    // 新一轮回读开始即撤销上轮确认，保留原 ACK 供失败后只读重试。
    this.#confirmed = false
    if (!receipt) throw new FileUploadUnconfirmed(`原${label}上传ACK缺失，禁止猜测路径或重传`)
    assertCurrent()
    await verifyBytes({file, receipt})
    assertCurrent()
    this.#confirmed = true
    return receipt
  }
}
