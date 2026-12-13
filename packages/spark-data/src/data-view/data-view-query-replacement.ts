/**
 * @module @spark-appworks/spark-data:data-view/data-view-query-replacement
 * 职责：比较查询输入、回读结果与结构化克隆保留的原生值。
 * 边界：只比较值，不验证行身份、查询权限或提交回执。
 * AI用途：检查嵌套字段、缺失属性、日期与数组变化，避免 JSON 序列化丢失差异。
 */
/** 按原生值核对本次查询的输入或输出，普通记录的属性顺序不影响结果。 */
export function sameQueryReplacementValue(current: unknown, original: unknown): boolean {
  return compareValue(current, original, new WeakMap())
}

function compareValue(current: unknown, original: unknown, seen: WeakMap<object, object>): boolean {
  if (Object.is(current, original)) return true
  if (current === null || original === null || typeof current !== 'object' || typeof original !== 'object') return false
  if (Object.prototype.toString.call(current) !== Object.prototype.toString.call(original)) return false
  if (seen.has(current)) return seen.get(current) === original
  seen.set(current, original)
  if (current instanceof Date && original instanceof Date) return Object.is(current.getTime(), original.getTime())
  if (current instanceof RegExp && original instanceof RegExp) return current.source === original.source && current.flags === original.flags
  if (current instanceof Map && original instanceof Map) return compareValue([...current], [...original], seen)
  if (current instanceof Set && original instanceof Set) return compareValue([...current], [...original], seen)
  if (current instanceof ArrayBuffer && original instanceof ArrayBuffer) return compareValue(new Uint8Array(current), new Uint8Array(original), seen)
  if (ArrayBuffer.isView(current) && ArrayBuffer.isView(original)) {
    if (current.byteLength !== original.byteLength) return false
    const left = new Uint8Array(current.buffer, current.byteOffset, current.byteLength)
    const right = new Uint8Array(original.buffer, original.byteOffset, original.byteLength)
    return left.every((value, index) => value === right[index])
  }
  if (Array.isArray(current) && Array.isArray(original) && current.length !== original.length) return false
  const keys = Object.keys(current)
  return keys.length === Object.keys(original).length && keys.every((key) => Object.hasOwn(original, key) && compareValue(
    Object.getOwnPropertyDescriptor(current, key)?.value, Object.getOwnPropertyDescriptor(original, key)?.value, seen))
}

/** 本地刷新、编辑及保存共用的查询输入快照。保留显式空值和数组位置，普通对象不依赖声明顺序，不改变发往服务的输入。 */
export function queryContextIdentity(context: unknown): string {
  const seen = new Map<object, number>()
  function encode(value: unknown): unknown {
    if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
    if (typeof value === 'undefined') return ['undefined']
    if (typeof value === 'number') return Object.is(value, -0) ? ['-0'] : Number.isFinite(value) ? value : ['number', String(value)]
    if (typeof value === 'bigint') return ['bigint', String(value)]
    if (typeof value !== 'object') throw new TypeError('DATA_VIEW_QUERY_CONTEXT: 查询输入不能包含函数或符号')
    if (seen.has(value)) return ['reference', seen.get(value)]
    seen.set(value, seen.size)
    if (value instanceof Date) return ['date', String(value.getTime())]
    if (value instanceof RegExp) return ['regexp', value.source, value.flags]
    if (value instanceof Map) return ['map', Array.from(value, ([key, item]) => [encode(key), encode(item)])]
    if (value instanceof Set) return ['set', Array.from(value, encode)]
    if (value instanceof ArrayBuffer) return ['buffer', Array.from(new Uint8Array(value))]
    if (ArrayBuffer.isView(value)) return [Object.prototype.toString.call(value), Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))]
    const entries = Object.keys(value).sort().map(key => [key, encode(Reflect.get(value, key))])
    return Array.isArray(value) ? ['array', value.length, entries] : ['object', entries]
  }
  return JSON.stringify(encode(context))
}
