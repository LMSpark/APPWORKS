/**
 * @module @spark-appworks/spark-data:core/data-field-member
 * 职责：JSON 源字段内单个成员的严格定位、读取与合并写回。
 * 边界：只计算源字段的新值，不读写 DataView、不判断权限；编辑、取消、权限和保存差异仍沿源字段。
 * AI用途：定位嵌套成员读写失败的路径，确认合并时保留同一源字段的其他成员。
 */
import {asJsonValue, normalizeJsonDocument, parseJsonDocument} from '@spark-appworks/spark-json-document'
import {canonicalSaveRecoveryValue} from './save-recovery-evidence'

/** 源字段内的成员路径；字符串为对象键，数字为已存在数组项下标。 */
export type DataFieldMemberPath = ReadonlyArray<string | number>
/** text 源字段保存 JSON 文本，native 源字段保存原生对象或数组。 */
export type DataFieldMemberFormat = 'text' | 'native'
/** 定位一个 JSON 源字段成员。 */
export type DataFieldMemberRef = Readonly<{
  /** 承载 JSON 的源字段，权限和保存均以此字段为准。 */
  field: string
  /** 成员路径，不能为空。 */
  path: DataFieldMemberPath
  /** 源字段存储格式，默认 text。 */
  format?: DataFieldMemberFormat
}>
/** 一次成员写入；value 为 undefined 时移除对象成员。 */
export type DataFieldMemberEdit = DataFieldMemberRef & Readonly<{
  /** 按所属字段合同传递的原始值。 */
  value: unknown
}>
/** 严格成员路径可继续向下定位的对象或数组容器。 */
type MemberContainer = Record<string, unknown> | unknown[]

function isContainer(value: unknown): value is MemberContainer {
  return typeof value === 'object' && value !== null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return isContainer(value) && !Array.isArray(value)
}

/** JSON 成员路径算法；对象叶允许缺失，父容器必须已存在，不补建中间层。 */
export class DataFieldMember {
  /** 校验源字段并返回独立副本。空文本、null 或 undefined 视为空对象，非法成员不能随其它字段改写。 */
  static root(raw: unknown, format: DataFieldMemberFormat = 'text'): MemberContainer {
    if (raw === undefined || raw === null || raw === '') return {}
    if (format === 'text' && typeof raw !== 'string') throw new Error('DATA_FIELD_MEMBER: 文本格式源字段必须是 JSON 字符串')
    try {
      return format === 'text' && typeof raw === 'string' ? parseJsonDocument(raw) : normalizeJsonDocument(raw)
    } catch (cause) {
      // 语法错误可能带出原文。结构校验仅保留错误位置，不泄露源字段值。
      const reason = cause instanceof Error && !(cause instanceof SyntaxError) && cause.message.startsWith('JSON ')
        ? cause.message : '源字段不是有效 JSON 对象或数组'
      throw new Error(`DATA_FIELD_MEMBER: ${reason}`)
    }
  }

  /** 返回叶所在容器；数组下标必须已存在，对象中间层必须已存在。 */
  static parent(root: MemberContainer, path: DataFieldMemberPath): MemberContainer {
    if (path.length === 0) throw new Error('DATA_FIELD_MEMBER: 成员路径不能为空')
    let current: unknown = root
    for (const [index, key] of path.entries()) {
      const last = index === path.length - 1
      if (typeof key === 'number') {
        if (!Array.isArray(current) || !Number.isSafeInteger(key) || key < 0 || !Object.hasOwn(current, key)) {
          throw new Error('DATA_FIELD_MEMBER: 成员路径不存在或类型不匹配')
        }
      } else if (!isPlainObject(current) || !last && !Object.hasOwn(current, key)) {
        throw new Error('DATA_FIELD_MEMBER: 成员路径不存在或类型不匹配')
      }
      if (last) return current
      current = Array.isArray(current) ? current[Number(key)] : current[String(key)]
    }
    throw new Error('DATA_FIELD_MEMBER: 成员路径不能为空')
  }

  /** 读取源字段成员；缺失的对象叶返回 undefined。 */
  static read(raw: unknown, member: Omit<DataFieldMemberRef, 'field'>): unknown {
    // 原生只读按路径取值，树等消费者自行判定叶类型。合并与回读仍整字段校验。
    const root = member.format === 'native' && isContainer(raw) ? raw : this.root(raw, member.format)
    const parent = this.parent(root, member.path), key = member.path.at(-1)
    if (!Object.hasOwn(parent, String(key))) return undefined
    return Array.isArray(parent) ? parent[Number(key)] : parent[String(key)]
  }

  /** 两个源字段解析后按 JSON 值比较。对象键顺序无意义，数组元素顺序仍参与比较。 */
  static equivalent(left: unknown, right: unknown, format: DataFieldMemberFormat = 'text'): boolean {
    try {
      return canonicalSaveRecoveryValue(this.root(left, format)) === canonicalSaveRecoveryValue(this.root(right, format))
    } catch {return false}
  }

  /**
   * 克隆源字段后替换一个成员，保留其它成员。
   * @returns 合并后的源字段值；结果与原值 JSON 等价时返回原值，避免格式差异制造编辑覆盖。
   */
  static merge(raw: unknown, edit: Omit<DataFieldMemberEdit, 'field'>): unknown {
    const format = edit.format ?? 'text'
    const root = this.root(raw, format)
    const parent = this.parent(root, edit.path), key = edit.path.at(-1)
    const original = canonicalSaveRecoveryValue(root)
    const value = edit.value
    if (value === undefined) {
      if (Array.isArray(parent)) throw new Error('DATA_FIELD_MEMBER: 数组项不能移除')
      Reflect.deleteProperty(parent, String(key))
    } else {
      const next = asJsonValue(value)
      if (next === null && value !== null) throw new Error('DATA_FIELD_MEMBER: 成员值不是有效 JSON')
      Object.defineProperty(parent, String(key), {value: next, enumerable: true, writable: true, configurable: true})
    }
    if (canonicalSaveRecoveryValue(root) === original) return raw
    if (format === 'native') return root
    return JSON.stringify(root)
  }
}
