/**
 * @module @spark-appworks/spark-component:components/containers/support/scope/row-mirror-sync
 * 职责：同步渲染用行和来源记录，并在视图中解析对应的数据行。
 * 边界：来源失效时允许返回空结果，不猜测替代行。
 * AI用途：确认渲染行如何追溯到可操作的视图记录。
 */
import {isDataRow, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {toRaw} from 'vue'

const ROW_SOURCE = Symbol('spark-render-row-source')

/** 解析标准容器行镜像保留的原对象身份；普通同主键副本不被认定为原行。 */
export function resolveReactiveRow(row: DataRow | null | undefined): DataRow | null {
  if (!row) return null
  const raw = toRaw(row)
  const source: unknown = Reflect.get(row, ROW_SOURCE)
  if (!Object.hasOwn(raw, ROW_SOURCE)) return row
  return isDataRow(source) ? source : null
}

/** Return the canonical row only when the identity is present in this formal DataView's rows. */
export function resolveDataViewRow(view: DataView | null | undefined, row: DataRow | null | undefined): DataRow | null {
  if (!view || !row) return null
  const candidate = resolveReactiveRow(row)
  if (!candidate) return null
  let resolved: DataRow | null = null
  view.visitRowsDeep(item => {if (toRaw(item) === toRaw(candidate)) resolved = item})
  return resolved
}

/** 同步展示成员；sourceRow独立指定原实体，null表示无实体，空options强制局部model。未传options时只继承已标记镜像，不按字段或主键推断来源。 */
export function syncReactiveRow(
  target: DataRow,
  source: DataRow | null | undefined,
  options?: {sourceRow?: DataRow | null; exactFields?: boolean},
): void {
  // 仅为标准容器的现有渲染镜像保留对象引用，不复制权限、值或草稿；Symbol不进入业务序列化。
  const shouldPreserveIdentity = options !== undefined && Object.hasOwn(options, 'sourceRow')
    || options === undefined && source !== null && source !== undefined
      && Object.hasOwn(toRaw(source), ROW_SOURCE)
  if (shouldPreserveIdentity) {
    if (!Object.hasOwn(toRaw(target), ROW_SOURCE)) {
      Object.defineProperty(toRaw(target), ROW_SOURCE, {value: undefined, configurable: true, writable: true})
    }
    // 属性保持非枚举，但身份读写必须经过Vue代理；相同字段值也可能属于新查询返回的另一行。
    Reflect.set(target, ROW_SOURCE, resolveReactiveRow(options === undefined ? source : options.sourceRow))
  } else Reflect.deleteProperty(target, ROW_SOURCE)
  const incoming = source ?? {}
  const incomingKeys = new Set(Object.keys(incoming))

  for (const key of Object.keys(target)) {
    if (!incomingKeys.has(key)) {
      // 字段容器的展示镜像按当前模型枚举，回写业务模型时不据此删除字段。
      if (options?.exactFields) Reflect.deleteProperty(target, key)
      else target[key] = undefined
    }
  }

  for (const key of incomingKeys) {
    if (target[key] !== incoming[key] || (options?.exactFields && !Object.hasOwn(target, key))) {
      target[key] = incoming[key]
    }
  }
}
