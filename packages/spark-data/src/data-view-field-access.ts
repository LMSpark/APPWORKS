/** 后端权限与当前可用状态共同决定的动作呈现，不等价于保存授权。 */
export type DataViewActionState = 'hidden' | 'disabled' | 'enabled'
/** 字段读取、写入和组件呈现的独立通道；必填事实与写白名单由查询 owner 提供。 */
export type DataViewFieldAccess = Readonly<{
  read: 'invisible' | 'masked' | 'visible'
  write: 'denied' | 'allowed'
  component: 'hidden' | 'readonly' | 'editable'
  required: boolean
  writeMode: 'required' | 'editable' | 'readonly'
}>

export const DENIED_FIELD_ACCESS: DataViewFieldAccess = Object.freeze({ read: 'invisible', write: 'denied',
  component: 'hidden', required: false, writeMode: 'readonly' })