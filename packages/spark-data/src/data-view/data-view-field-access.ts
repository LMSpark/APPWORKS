/**
 * @module @spark-appworks/spark-data:data-view/data-view-field-access
 * 职责：描述字段读取、写入、必填和组件呈现状态。
 * 边界：隐藏、脱敏和可写分别消费，必填不授予读写权限。
 * AI用途：检查标准组件如何使用当次查询给出的字段访问结果。
 */
/** 后端权限与当前可用状态共同决定的动作呈现，不等价于保存授权。 */
export type DataViewActionState = 'hidden' | 'disabled' | 'enabled'
/** 字段读取、写入和组件呈现的独立通道；必填事实与写白名单由查询 owner 提供。 */
export type DataViewFieldAccess = Readonly<{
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

export const DENIED_FIELD_ACCESS: DataViewFieldAccess = Object.freeze({ read: 'invisible', write: 'denied',
  component: 'hidden', required: false, writeMode: 'readonly' })