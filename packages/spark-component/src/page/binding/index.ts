/**
 * @module @spark-appworks/spark-component:page/binding/index
 * 职责：导出规则事件规范化和页面子节点构建方法。
 * 边界：只组织页面绑定，脚本执行交给提供的调用方。
 * AI用途：核对规则事件如何绑定到实际子节点。
 */
export {
  normalizeRuleEvents,
  normalizeOnProps,
} from './bind-normalize.js'

export { buildPageChildren } from './build-page-children.js'

export type {
  BuildPageChildrenOptions,
  PageScriptCaller,
} from './build-page-children.js'