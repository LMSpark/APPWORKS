/**
 * @module app:views/features/integration/api-management/ui/api-interface-list-page.props
 * 职责：声明原接口设计页的目标身份。
 * 边界：不传业务数组或凭据；正式空间由组合根装配。
 * AI用途：目录选中的服务商主键作为独立方案窗口输入。
 */
/** 按服务商主键打开对应接口方案的独立窗口，名称仅用于显示标题。 */
export type ApiInterfaceListPageProps = {
  /** 正式服务商主键。 */
  providerId: string
  /** 服务商名称，仅用于窗口标题；身份仍以providerId为准。 */
  providerName?: string
}
