/**
 * @module @spark-appworks/spark-ai:class-model/declaration-model-shared
 * 职责：集中 DtsTypeDeclarationModel 声明成员读取、声明头、类型文本引用匹配与 JSDoc 摘要等纯函数，供 bundle、schema、runtime API 与知识投影共用。
 * 边界：只读取声明模型与文本，不加载文件、不改写模型，也不依赖编译期 node 模块。
 * AI用途：当需要判断各条 DTS 知识链路如何读取构造器、属性、方法或声明头时，用本模块定位唯一实现。
 */
import type { AttributeMeta, ConstructorMeta, DtsTypeDeclarationModel, MethodMeta } from './class-model/types'

/** 读取 class 声明的构造器元数据；非 class 声明返回 undefined。 */
export function declarationConstructor(model: DtsTypeDeclarationModel): ConstructorMeta | undefined {
  return model.declarationKind === 'class' ? model.classDecl.constructorMeta : undefined
}

/** 读取声明的属性列表；enum 声明返回其成员列表。 */
export function declarationAttributes(model: DtsTypeDeclarationModel): readonly AttributeMeta[] {
  if (model.declarationKind === 'class') return model.classDecl.members.attributes
  if (model.declarationKind === 'interface') return model.interfaceDecl.members.attributes
  if (model.declarationKind === 'typeAlias') return model.typeAlias.members.attributes
  return model.enumDecl.members
}

/** 读取声明的方法列表；enum 声明没有方法，返回空列表。 */
export function declarationMethods(model: DtsTypeDeclarationModel): readonly MethodMeta[] {
  if (model.declarationKind === 'class') return model.classDecl.members.methods
  if (model.declarationKind === 'interface') return model.interfaceDecl.members.methods
  if (model.declarationKind === 'typeAlias') return model.typeAlias.members.methods
  return []
}

/** 渲染声明头（`type X` / `class X` / `interface X` / `enum X`）。 */
export function modelDeclarationHeader(model: DtsTypeDeclarationModel): string {
  if (model.declarationKind === 'typeAlias') return `type ${model.name}`
  return `${model.declarationKind} ${model.name}`
}

/** 判断类型文本是否以完整单词引用给定类名。 */
export function containsTypeReference(typeText: string, className: string): boolean {
  // 只有文本含原名才需要构造正则，命中后仍核对完整单词边界。
  if (!typeText.includes(className)) return false
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b${escaped}\\b`, 'u').test(typeText)
}

/** 取 JSDoc 正文第一行非标签文本作为摘要；无正文时返回空串。 */
export function summarizeJsDoc(jsdoc: string): string {
  const lines = jsdoc
    .replace(/^\/\*\*/u, '')
    .replace(/\*\/$/u, '')
    .split(/\r?\n/u)
    .map(line => line.replace(/^\s*\*\s?/u, '').trim())
    .filter(line => line.length > 0 && !line.startsWith('@'))
  return lines[0] ?? ''
}
