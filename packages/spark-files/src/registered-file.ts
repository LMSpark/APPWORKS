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

/** 下载前后分别核登记，拒绝退版、同版异态、错件及迟到结果。 */
export async function verifyRegisteredFile(input: RegistrationCheck): Promise<RegisteredFile> {
  const {file,bytes,fileId,assertCurrent} = input
  const verify = (record: RegisteredFile, prior?: RegisteredFile) => {
    assertCurrent()
    if (!fileId.trim() || record.fileId !== fileId || record.originalName !== file.name ||
        record.sizeBytes !== file.size || bytes.length !== file.size) throw Error('文件登记与原件不符')
    if (!Number.isSafeInteger(record.statusVersion) || record.statusVersion < 0 || !record.status.trim() ||
        (prior && (record.statusVersion < prior.statusVersion ||
          (record.statusVersion === prior.statusVersion && record.status !== prior.status)))) throw Error('文件处理版本或状态不一致')
  }
  assertCurrent()
  // 同一读取器可复用对象，先固定各次返回值，防止后一次就地更新掩盖退版。
  const receipt = input.receipt && {...input.receipt}
  if (receipt) verify(receipt)
  const before = {...await input.read()}
  verify(before,receipt)
  const content = await input.download()
  assertCurrent()
  if (content.length !== bytes.length || bytes.some((value,index) => content[index] !== value)) throw Error('文件原件字节不一致')
  const after = Object.freeze({...await input.read()})
  verify(after,before)
  return after
}
