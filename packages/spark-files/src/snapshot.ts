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

const canonicalVersion = /^(0|[1-9]\d*)$/

/** 工具历史可传数字或原样十进制文本。歧义输入返回 null，不能回退到版本零。 */
export function parseFileSnapshotVersion(value: unknown): number | null {
  const version = typeof value === 'string' && canonicalVersion.test(value) ? Number(value) : value
  return typeof version === 'number' && Number.isSafeInteger(version) && version >= 0 ? version : null
}

/** 版本 0 和文件名内部的双下划线均有意义。 */
export function formatFileSnapshotName(version: number, fileName: string): string {
  if (typeof version !== 'number' || parseFileSnapshotVersion(version) === null) throw new RangeError('快照编号必须是非负安全整数')
  if (!isFileBasename(fileName)) throw new TypeError('fileName 不是合法的单文件名称')
  return `${version}__${fileName}`
}

/** 服务已按一个原文件筛选的历史项，编号和完整快照名必须同时指向该文件。 */
type SnapshotEntry = Readonly<{
  /** 单文件版本目录返回的原编号。 */
  version: number
  /** 带有原编号和分隔符的完整文件名。 */
  fileName: string
}>

/** 已按原文件限定的目录不能再夹带其他文件或重号。只读可达最大安全编号，新建从 1 起。 */
export function fileSnapshotHistory(entries: readonly SnapshotEntry[], fileName: string) {
  if (!isFileBasename(fileName)) throw new TypeError('fileName 不是合法的单文件名称')
  const seen = new Set<number>()
  let latest = 0
  for (const entry of entries) {
    const {version} = entry
    if (entry.fileName !== formatFileSnapshotName(version, fileName)) throw new Error('快照编号与原文件名不符')
    if (seen.has(version)) throw new Error(`快照文件重复：${entry.fileName}`)
    seen.add(version)
    if (version > latest) latest = version
  }
  return {
    /** 仅在整个目录通过校验后查原编号，不按最新项代替。 */
    has: (version: number) => seen.has(version),
    /** 只计算候选编号，不预留或写入文件。 */
    nextVersion(): number {
      if (latest === Number.MAX_SAFE_INTEGER) throw new RangeError('快照编号超出安全范围')
      return latest + 1
    },
  }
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
    if (!canonicalVersion.test(prefix)) continue
    const version = Number(prefix)
    if (!Number.isSafeInteger(version)) throw new RangeError(`快照编号超出安全范围：${name}`)
    if (seen.has(version)) throw new Error(`快照文件重复：${name}`)
    seen.add(version)
    versions.push({version, fileName:name, lastModified})
  }
  return versions.sort((left, right) => right.version - left.version)
}
