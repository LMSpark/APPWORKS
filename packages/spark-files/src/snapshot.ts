/**
 * @module @spark-appworks/spark-files:snapshot
 * 职责：按原文件名和非负安全整数识别、列出历史版本。
 * 边界：输入是单个目录的已解码条目，快照不证明已发布或获准读取。
 * AI用途：工作台、场景和文件适配器用相同算法定位原始快照。
 */
/** 经服务适配解码的单目录条目，不含任何授权或发布关系。 */
type DirectoryEntry = Readonly<{
  /** 目录实际返回的单个文件名。 */
  name: string
  /** 文件最后修改时间，未提供时为 null。 */
  lastModified: number | null
}>

/** 只接纳单个原名，不清理或改写空白。 */
export function isFileBasename(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value !== '.' && value !== '..' && !/[\\/\u0000]/.test(value)
}

/** 版本 0 和文件名内部的双下划线均有意义。 */
export function formatFileSnapshotName(version: number, fileName: string): string {
  if (!Number.isSafeInteger(version) || version < 0) throw new RangeError('快照编号必须是非负安全整数')
  if (!isFileBasename(fileName)) throw new TypeError('fileName 不是合法的单文件名称')
  return `${version}__${fileName}`
}

/** 限定原文件再核编号，拒绝重复和精度损失，按版本降序返回实际目录条目。 */
export function fileSnapshotVersions(entries: readonly DirectoryEntry[], fileName: string) {
  if (!isFileBasename(fileName)) throw new TypeError('fileName 不是合法的单文件名称')
  const seen = new Set<number>()
  const versions = []
  for (const {name, lastModified} of entries) {
    const split = name.indexOf('__')
    if (split < 1 || name.slice(split + 2) !== fileName) continue
    const prefix = name.slice(0, split)
    if (!/^(0|[1-9]\d*)$/.test(prefix)) continue
    const version = Number(prefix)
    if (!Number.isSafeInteger(version)) throw new RangeError(`快照编号超出安全范围：${name}`)
    if (seen.has(version)) throw new Error(`快照文件重复：${name}`)
    seen.add(version)
    versions.push({version, fileName:name, lastModified})
  }
  return versions.sort((left, right) => right.version - left.version)
}
