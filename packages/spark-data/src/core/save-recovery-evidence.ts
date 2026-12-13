/**
 * @module @spark-appworks/spark-data:core/save-recovery-evidence
 * 职责：按派发对象登记文件删除确认并计算保存恢复摘要。
 * 边界：相同目标的新请求不能继承旧派发的证明，摘要本身不确认写入。
 * AI用途：核查未知结果恢复时比对的原始值及删除证明。
 */
import { isRecord } from '@spark-appworks/spark-utils'

// The dispatched change object is the identity. Reusing a target or query never reuses its proof.
const confirmedFileDeletions = new WeakSet<object>()

export function recordConfirmedFileDeletion(change: object): void {
  confirmedFileDeletions.add(change)
}

export function hasConfirmedFileDeletion(change: object): boolean {
  return confirmedFileDeletions.has(change)
}

export function canonicalSaveRecoveryValue(value: unknown): string {
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  if (typeof value === 'string') return `s:${JSON.stringify(value)}`
  if (typeof value === 'number') return `n:${Object.is(value, -0) ? '-0' : String(value)}`
  if (typeof value === 'boolean') return value ? 'b:true' : 'b:false'
  if (Array.isArray(value)) return `[${value.map(canonicalSaveRecoveryValue).join(',')}]`
  if (typeof value === 'object') {
    if (!isRecord(value)) throw new Error('SAVE_RECOVERY_DIGEST_UNSUPPORTED: object')
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonicalSaveRecoveryValue(value[key])}`).join(',')}}`
  }
  throw new Error(`SAVE_RECOVERY_DIGEST_UNSUPPORTED: ${typeof value}`)
}

export function saveRecoveryDigest(value: unknown): string {
  const canonical = canonicalSaveRecoveryValue(value)
  let hash = 0xcbf29ce484222325n
  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= BigInt(canonical.charCodeAt(index))
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn
  }
  return `${canonical.length.toString(16)}:${hash.toString(16).padStart(16, '0')}`
}
