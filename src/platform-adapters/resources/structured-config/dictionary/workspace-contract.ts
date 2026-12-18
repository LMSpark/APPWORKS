/**
 * @module app:platform-adapters/resources/structured-config/dictionary/workspace-contract
 * 职责：向页面提供字典工作区和 Schema 的公共入口。
 * 边界：页面经工作区使用字典，禁止从此入口直连平台接口。
 * AI用途：引入 DictionaryWorkspace 与 DictionarySchema 时复用正式实现和字段定义。
 */
export { DictionarySchema } from './schema'
export { DictionaryWorkspace } from './workspace'
