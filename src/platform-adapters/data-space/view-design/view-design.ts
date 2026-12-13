/**
 * @module lowcode/data-space/view-design/view-design
 * 职责：集中导出数据空间设计入口和相关类型。
 * 边界：实现由设计门面与会话承担。
 * AI用途：从此处取得会话类型与设计服务，按宿主合同装配。
 */
export { LowcodeDataSpaceDesignSession } from './design-session'
export { LowcodeDataSpaceViewDesign } from './view-design-facade'
export type { PageDataSpaceViewState, ViewDesignAssembleInput, SessionLoadOptions } from './view-design-types'
