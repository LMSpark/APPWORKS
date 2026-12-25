/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLoading/show-display-loading
 * 职责：由标准加载组件持有 Element Plus 全局遮罩实现，供页面服务默认路径调用。
 * 边界：只开关遮罩，不处理宿主 pageService.showLoading，也不在失败时假装已显示。
 * AI用途：排查默认 Loading 是否仍绕过标准组件直调 ElLoading 时，用本模块确认唯一封装点。
 */
import { ElLoading } from 'element-plus'

/** 标准加载组件打开后的关闭句柄。 */
export type DisplayLoadingHandle = {
  /** 关闭本次打开的全局加载遮罩。 */
  close(): void
}

/** 打开全局加载遮罩。Element Plus 不可用或创建失败时抛出。 */
export function openDisplayLoading(text?: string): DisplayLoadingHandle {
  const instance = ElLoading.service({
    lock: true,
    text: text ?? '',
    fullscreen: true,
  })
  if (typeof instance.close !== 'function') {
    throw new Error('PAGE_SERVICE_REQUIRED: 缺少全局加载遮罩能力，操作已阻止')
  }
  return instance
}
