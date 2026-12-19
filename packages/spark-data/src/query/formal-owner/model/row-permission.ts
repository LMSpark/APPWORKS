/**
 * @module @spark-appworks/spark-data:query/formal-owner/model/row-permission
 * 职责：从原行的权限快照读取字段状态及行动作许可。
 * 边界：必填、可见和可编辑分别判断，不能用其中一项推断其余许可。
 * AI用途：核查标准字段为何隐藏、脱敏或只读，以及删除和新增子项的许可来源。
 */
import type { DataPermissionSets } from '../../../types'

/** 原行缺少权限快照时采用的显式访问策略。 */
export type DataSpaceMissingAuthPolicy = 'allow' | 'deny' | 'deny-when-system-key' | 'visible-readonly'

/** 字段的读取表现、写入许可、组件状态与必填约束。 */
export type DataSpaceFieldAccess = Readonly<{
  /** 本次查询允许的字段读取方式，独立于写入许可。 */
  read: 'invisible' | 'masked' | 'visible'
  /** 当前查询下是否允许修改该字段。 */
  write: 'denied' | 'allowed'
  /** 字段权限对应的组件呈现约束。 */
  component: 'hidden' | 'readonly' | 'editable'
  /** 标记输入必填，不授予读取能力。 */
  required: boolean
  /** 区分必填、可编辑与只读三种写入状态。 */
  writeMode: 'required' | 'editable' | 'readonly'
}>

/** 待解析的原查询行及缺失授权时的处理策略。 */
type FormalRowPermissionOptions = Readonly<{
  /** 本项校验或处理所对应的行数据。 */
  row?: Readonly<Record<string, unknown>> | null
  /** 服务未提供权限信息时适用的处理策略。 */
  missingAuthPolicy?: DataSpaceMissingAuthPolicy
}>

type FormalAuthSet = Required<DataPermissionSets>

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function stringArray(value: unknown): readonly string[] {
  return Object.freeze(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
}

/** 后端权限快照；读 h/m、写 E、删除 d 与新增子项 c 分别消费。 */
export class DataSpaceRowPermission {
  readonly #auth: FormalAuthSet | null
  readonly #policy: DataSpaceMissingAuthPolicy
  readonly #systemKey: boolean

  /** 从原行提取本次权限集合，并保留缺失权限时的显式策略。 */
  public constructor(options: FormalRowPermissionOptions) {
    const raw = options.row?.['lingma_sys_params']
    if (raw !== undefined && raw !== null && (!isRecord(raw) || Array.isArray(raw))) {
      throw Error('SPARK_ROW_PERMISSION_FORMAT: 行权限载荷格式无效')
    }
    this.#auth = isRecord(raw) ? Object.freeze({ r: stringArray(raw['r']), e: stringArray(raw['e']),
      h: stringArray(raw['h']), m: stringArray(raw['m']), d: raw['d'] === true, c: raw['c'] === true }) : null
    this.#policy = options.missingAuthPolicy ?? 'allow'
    this.#systemKey = Boolean(options.row?.['lingma_sys_key'])
  }

  /** 读取当前查询对指定行和字段的访问约束。 */
  public fieldAccess(fieldName: string): DataSpaceFieldAccess {
    const auth = this.#auth
    const writable = auth ? auth.e.includes(fieldName) : this.allowWithoutAuth()
    const required = writable && (auth?.r.includes(fieldName) ?? false)
    const read = auth
      ? auth.h.includes(fieldName) ? 'invisible' : auth.m.includes(fieldName) ? 'masked' : 'visible'
      : this.#policy === 'visible-readonly' || writable ? 'visible' : 'invisible'
    return Object.freeze({ read, write: writable ? 'allowed' : 'denied',
      component: writable ? 'editable' : read === 'invisible' ? 'hidden' : 'readonly', required,
      writeMode: writable ? required ? 'required' : 'editable' : 'readonly' })
  }

  /** 判定当前目标是否允许删除。 */
  public allowDelete(): boolean { return this.#auth ? this.#auth.d : this.allowWithoutAuth() }

  /** 核对当前父行能否新增子项。 */
  public allowAddChild(): boolean { return this.#auth?.c === true }

  /** 按本次查询判断该行能否编辑。 */
  public allowEdit(): boolean { return this.#auth ? this.#auth.e.length > 0 : this.allowWithoutAuth() }

  private allowWithoutAuth(): boolean {
    if (this.#policy === 'deny' || this.#policy === 'visible-readonly') return false
    return this.#policy !== 'deny-when-system-key' || !this.#systemKey
  }
}
