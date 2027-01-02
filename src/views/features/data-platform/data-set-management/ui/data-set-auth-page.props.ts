/**
 * @module app:views/features/data-platform/data-set-management/ui/data-set-auth-page.props
 * 职责：声明数据空间授权页只接受目录传入的一个目标空间身份。
 * 边界：页面不读路由参数，也不接受第二个空间身份。
 * AI用途：核对本页输入只有目标数据空间 ID。
 */

/** 数据空间授权页输入；targetId 是目录选中的正式空间身份。 */
export type DataSetAuthPageProps = Readonly<{
  /** 目录宿主传入的目标数据空间正式身份。 */
  targetId: string
}>
