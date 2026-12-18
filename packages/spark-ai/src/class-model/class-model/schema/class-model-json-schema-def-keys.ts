/**
 * @module @spark-appworks/spark-ai:class-model/class-model/schema/class-model-json-schema-def-keys
 * 职责：定义 DtsTypeDeclarationModel JSON Schema 中 constructor/method 参数与返回值的 $defs key 规则。
 * 边界：只做纯字符串 key 生成，不依赖 TypeScript AST、Node FS、bundle IO 或运行时 loader。
 * AI用途：需要追踪 method/constructor schema 如何写入或从 $defs 恢复时，用本模块确认稳定 key。
 */

import type { MethodMeta } from '../types'

export const CLASS_MODEL_CONSTRUCTOR_PARAMS_DEF_KEY = 'constructor.params'

/** 同名声明按各自的出现次序成对存取，单签名继续使用原键。 */
export function indexMethodSchemas(methods: readonly MethodMeta[]) {
  const counts = new Map<string, number>()
  for (const {name} of methods) counts.set(name, (counts.get(name) ?? 0) + 1)
  const ordinals = new Map<string, number>()
  return methods.map(method => {
    const ordinal = (ordinals.get(method.name) ?? 0) + 1
    ordinals.set(method.name, ordinal)
    const overloaded = counts.get(method.name) !== 1
    const prefix = overloaded ? `overload.${ordinal}.method.${method.name}` : `method.${method.name}`
    return {method, overloaded, paramsKey: `${prefix}.params`, returnKey: `${prefix}.return`}
  })
}
