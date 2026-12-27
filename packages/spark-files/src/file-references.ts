/**
 * @module @spark-appworks/spark-files:file-references
 * 职责：按文件、内容版本和原业务键比较本次可见的正式引用清单。
 * 边界：清单只用于核对指定对象的关联，不推定全局无引用，不提供删除或回收文件的能力。
 * AI用途：在解除前重查原版，保存后独立核实原件及其他可见引用仍在。
 */
/** 同一业务类型下按正式文件键精确查询的完整可读结果。 */
export type FileReferenceList = Readonly<{
  /** 正式文件定位，不能只给展示名称。 */
  fileKey: string
  /** 重新读取原件所得的 SHA-256 小写十六进制值。 */
  digest: string
  /** 每条引用的正式业务键，来自同一查询范围。 */
  ownerIds: readonly string[]
}>

function validKey(key:string):boolean {
  return typeof key === 'string' && !!key && key === key.trim()
}

function validOwners(ids:readonly string[]):boolean {
  return Array.isArray(ids) && ids.every(validKey) && new Set(ids).size === ids.length
}

function owners(list:FileReferenceList):readonly string[] {
  if (!validKey(list.fileKey) || typeof list.digest !== 'string' || !/^[a-f0-9]{64}$/.test(list.digest)
    || !validOwners(list.ownerIds)) throw Error('文件版本或引用清单不完整')
  return Object.freeze([...list.ownerIds].sort())
}

/** 一个原对象的解除范围。不会将最后一条可见关联解释为文件回收许可。 */
export class FileReferences {
  /** 原文件键、内容摘要及确认时可见的全部对象键。 */
  public readonly original: FileReferenceList
  /** 本次唯一允许解除的业务对象。 */
  public readonly ownerId: string
  /** 解除成功后必须仍可按同一文件版本读取的其他引用。 */
  public readonly remaining: readonly string[]

  /** 固定原关联，拒绝用空集或别的业务对象代替所选引用。 */
  public constructor(list:FileReferenceList, ownerId:string) {
    const ownerIds = owners(list)
    if (!validKey(ownerId) || !ownerIds.includes(ownerId)) throw Error('原对象不在文件引用清单中')
    this.original = Object.freeze({fileKey:list.fileKey, digest:list.digest, ownerIds})
    this.ownerId = ownerId
    this.remaining = Object.freeze(ownerIds.filter(id=>id!==ownerId))
    Object.freeze(this)
  }

  /** 提交前清单必须一致，提交后恰好少原对象。两个阶段都要求原件仍可读取且内容一致。 */
  public verify(list:FileReferenceList, phase:'linked'|'detached'):void {
    const ids = owners(list)
    const expected = phase==='linked' ? this.original.ownerIds : this.remaining
    if (!['linked','detached'].includes(phase) || list.fileKey!==this.original.fileKey || list.digest!==this.original.digest
      || ids.length!==expected.length || ids.some((id,index)=>id!==expected[index])) throw Error('文件版本或引用清单已变化，请重新核对')
  }
}
