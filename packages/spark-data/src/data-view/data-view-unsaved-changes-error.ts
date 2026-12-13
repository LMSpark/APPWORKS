/**
 * @module @spark-appworks/spark-data:data-view/data-view-unsaved-changes-error
 * 职责：标识视图因草稿或待核验提交而拒绝替换结果。
 * 边界：抛出此错误不丢弃本地修改，也不自动重发请求。
 * AI用途：区分需要先处理修改的刷新冲突与普通读取失败。
 */
/** 视图因尚有修改或未确认结果而阻止替换行集时抛出的错误。 */
export class DataViewUnsavedChangesError extends Error {
  /** 保留原冲突消息与原因，供调用方提示保存、核验或放弃草稿。 */
  constructor(message?: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'DataViewUnsavedChangesError'
  }
}