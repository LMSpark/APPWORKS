/**
 * @module @spark-appworks/spark-files:registered-file
 * 职责：按登记键、处理状态版本与原件字节核实已存文件。
 * 边界：处理版本只描述服务状态，不标识业务修订。读取不产生登记或绑定。
 * AI用途：上传回执与已有登记均可沿同一只读路径验证。
 */

/** 登记时及回读时均须提供原件身份和当前处理状态。 */
export type RegisteredFile = Readonly<{
  /** 服务创建的文件资产键。 */
  fileId: string
  /** 此次上传的原文件名，不用于搜索或配对。 */
  originalName: string
  /** 原文件字节数。 */
  sizeBytes: number
  /** 后端当前处理阶段。 */
  status: string
  /** 仅在同一文件内比较的状态版本。 */
  statusVersion: number
}>

/** 文件读取能力由原查询 owner 注入，独立重开时没有本次上传回执。 */
type RegistrationCheck = Readonly<{
  /** 本次选择的本地原件，提供名称及大小。 */
  file: File
  /** 读取前保存的原件字节，必须与受权下载逐字节一致。 */
  bytes: Uint8Array
  /** 指定原键，禁止按名称或更新时间寻找替代文件。 */
  fileId: string
  /** 新登记时携带的原回执，已有文件重查无需上传。 */
  receipt?: RegisteredFile
  /** 按原文件 ID 读本人登记，下载前后各调用一次。 */
  read: () => Promise<RegisteredFile>
  /** 只下载原键的完整字节，不接受部分结果。 */
  download: () => Promise<Uint8Array>
  /** 在每次异步边界复核原调用与权限范围。 */
  assertCurrent: () => void
}>

/**
 * 一次选择只持有一个原件读取器。只由同一执行域的 owner 保留，不缓存可读权限。
 * 已读到的新状态限制后续核对，即使该次下载失败也不能退回此前的低版本。
 */
export class RegisteredFileReader {
  /** 固定原件及读取能力，不再引用外部可变字节视图。 */
  readonly #input: RegistrationCheck
  /** 最近一次通过身份及状态检查的记录，不是字节确认结果。 */
  #last: RegisteredFile | undefined
  /** 每次只接纳同一个下载及其前后登记。 */
  #reading = false

  /** 先固定首次登记回执，已有原键无需上传。 */
  constructor(input: RegistrationCheck) {
    const {receipt, ...source} = input
    this.#input = {...source, bytes:Uint8Array.from(source.bytes)}
    if (receipt) this.accept(receipt)
  }

  /** 逐次核原键、名称、大小和处理版本，防止读取器复用同一行对象掩盖退版。 */
  private accept(record: RegisteredFile): RegisteredFile {
    const {file,bytes,fileId,assertCurrent} = this.#input
    assertCurrent()
    const next = Object.freeze({...record})
    const prior = this.#last
    if (!fileId.trim() || next.fileId !== fileId || next.originalName !== file.name ||
        next.sizeBytes !== file.size || bytes.length !== file.size) throw Error('文件登记与原件不符')
    if (!Number.isSafeInteger(next.statusVersion) || next.statusVersion < 0 || !next.status.trim() ||
        (prior && (next.statusVersion < prior.statusVersion ||
          (next.statusVersion === prior.statusVersion && next.status !== prior.status)))) throw Error('文件处理版本或状态不一致')
    this.#last = next
    return next
  }

  /** 每次均重新读本人登记、原件与登记。只有本次完整成功才交付只读结果。 */
  async verify(): Promise<RegisteredFile> {
    if (this.#reading) throw Error('原件核对中')
    this.#reading = true
    try {
      const {assertCurrent,read,download,bytes} = this.#input
      assertCurrent()
      this.accept(await read())
      const content = await download()
      assertCurrent()
      if (content.length !== bytes.length || bytes.some((value,index) => content[index] !== value)) throw Error('文件原件字节不一致')
      return this.accept(await read())
    } finally {
      this.#reading = false
    }
  }
}
