/**
 * @module app:platform-adapters/api/platform/lowcode-application
 * 职责：描述应用目录的正式查询来源和可见条目。
 * 边界：条目标识取自原行，可选归属信息缺失时不能借登录会话补造。
 * AI用途：核查应用选择使用的正式键及目录返回的可选元数据。
 */
/** 应用目录 GetData 请求头 x-FormKey 固定值。 */
export const LOWCODE_APPLICATION_CATALOG_FORM_KEY = '7AB874097A1E8711A42FD845939A6E05'

/**
 * 通过正式 Base_AppSystemList DataView 投影的应用条目；id 为 rowid。
 * 可选目录元信息仅在正式来源返回且当前调用可读时提供；缺省表示未知/不可用，不从登录会话补造归属。
 */
export type LowcodeApplication = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 可读的正式 AppName 代码。 */
  code?: string
  /** 可读的正式 Memo 描述；空值保留为空字符串。 */
  description?: string
  /** 可读的正式 EntId；不会从当前会话推断。 */
  enterpriseId?: string
  /** 可读的正式 EntShortName；不会从当前会话推断。 */
  enterpriseShortName?: string
  /** 正式目录可读的 AppType 系统状态，发布状态与个人入口另行确认。 */
  appType?: string
  /** 仅可读正式 IsSys=1/0 映射为 true/false；undefined 表示未知。 */
  isDefault?: boolean
}>
