/**
 * @module @spark-appworks/spark-data:data-view/data-view-save-resolution
 * 职责：表达原次核验后的逐视图状态和数据集汇总。
 * 边界：仅包含入口时已有的待核验提交，部分确认不表示跨来源事务成功。
 * AI用途：选择已确认、未应用和未知结果各自的恢复分支。
 */
/** 一个原视图提交的核验结果；unknown保留原捕获，error为本次或原核验失败。 */
export type DataViewSaveResolution = Readonly<{
  /** 本DataSet内原视图所属表键，用于定位，不冒充正式模型名称。 */
  tableName: string
  /** 原捕获所属视图身份。 */
  viewId: string
  /** 仅表示原捕获的结果，不包含后来编辑；未生效必须有本次派发的来源证明。 */
  state: 'confirmed' | 'not-applied' | 'unknown'
  /** 本次核验失败或尚未核验的原错误，保留实际Error对象。 */
  error?: Error
}>
/** 仅汇总入口时已有的未确认提交；partial保留逐视图结果，不表示跨来源事务。 */
export type DataSetSaveResolution = Readonly<{
  /** 所有原视图同结果时取该状态，混合取partial；none表示入口时没有未确认提交。 */
  state: 'none' | 'confirmed' | 'not-applied' | 'partial' | 'unknown'
  /** 仅包含入口已有未确认捕获，按入口视图次序报告，不包含新草稿。 */
  views: readonly DataViewSaveResolution[]
}>