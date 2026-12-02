/** Compare private structured-clone proofs without losing undefined, dates or nested input. */
export function sameQueryReplacementValue(current: unknown, original: unknown, seen = new WeakMap<object, object>()): boolean {
  if (Object.is(current, original)) return true
  if (current === null || original === null || typeof current !== 'object' || typeof original !== 'object') return false
  if (Object.prototype.toString.call(current) !== Object.prototype.toString.call(original)) return false
  if (seen.has(current)) return seen.get(current) === original
  seen.set(current, original)
  if (current instanceof Date && original instanceof Date) return Object.is(current.getTime(), original.getTime())
  if (current instanceof RegExp && original instanceof RegExp) return current.source === original.source && current.flags === original.flags
  if (current instanceof Map && original instanceof Map) return sameQueryReplacementValue([...current], [...original], seen)
  if (current instanceof Set && original instanceof Set) return sameQueryReplacementValue([...current], [...original], seen)
  if (current instanceof ArrayBuffer && original instanceof ArrayBuffer) return sameQueryReplacementValue(new Uint8Array(current), new Uint8Array(original), seen)
  if (ArrayBuffer.isView(current) && ArrayBuffer.isView(original)) {
    if (current.byteLength !== original.byteLength) return false
    const left = new Uint8Array(current.buffer, current.byteOffset, current.byteLength)
    const right = new Uint8Array(original.buffer, original.byteOffset, original.byteLength)
    return left.every((value, index) => value === right[index])
  }
  if (Array.isArray(current) && Array.isArray(original) && current.length !== original.length) return false
  const keys = Object.keys(current)
  return keys.length === Object.keys(original).length && keys.every((key) => Object.hasOwn(original, key) && sameQueryReplacementValue(
    Object.getOwnPropertyDescriptor(current, key)?.value, Object.getOwnPropertyDescriptor(original, key)?.value, seen))
}