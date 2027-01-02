/**
 * @module app:views/features/governance/user-app-authorization/ui/user-app-authorization-page.props
 * 职责：声明只读用户应用权限页可接收的人员与应用身份。
 * 边界：页面不从标题或菜单推断身份。
 * AI用途：核对本页输入只有正式 sysId 与 userId。
 */

/** 用户应用权限页输入。 */
export type UserAppAuthorizationPageProps = Readonly<{
  /** 目标应用正式身份。 */
  sysId?: string
  /** 被查看人员正式编号。 */
  userId?: string
  /** 被查看人员显示名。 */
  userName?: string
  /** 目标应用显示名。 */
  appName?: string
  /** 作为对话框嵌入时隐藏页头。 */
  embedded?: boolean
}>
