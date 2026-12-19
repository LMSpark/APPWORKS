/**
 * @module @/platform-adapters/api:platform/data-space/design/data-space-model-not-found-error
 * 职责：标记正式模型精确查询得到零条匹配记录。
 * 边界：权限失败、来源不可用、重复记录与载荷损坏不能归为未找到。
 * AI用途：区分可明确报告缺失的模型与需要修复查询的情况。
 */
import {LowcodeApiError} from '../../../core/lowcode-api-error.js'

/**
 * 仅由正式模型精确查询在rows与total均为零时产生；不表示其他来源获得业务写权限。
 * @property dataSpaceId 定位目标数据空间，独立于页面运行实例。
 * @property metaName 装配查询视图所用的正式模型名。
 */
export class DataSpaceModelNotFoundError extends LowcodeApiError {
  /** 记录已完成精确查询的场景及未找到的模型身份。 */
  constructor(public readonly dataSpaceId: string, public readonly metaName: string) {
    super(0, `正式数据空间模型不存在: ${dataSpaceId}@${metaName}`)
  }
}
