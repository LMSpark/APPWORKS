/**
 * @module app:services/application-entry/page-unload-protection
 * 职责：在浏览器离页前检查当前页面运行实例。
 * 边界：仅提示仍需处理的页面变化，不能代替保存或回执核验。
 * AI用途：核对刷新、关闭标签页时如何保护未保存编辑。
 */
import {getDynamicRouter} from '@spark-appworks/spark-app'

export function protectPageChanges(event: BeforeUnloadEvent): void {
  try {
    getDynamicRouter()?.assertPageRuntimesClean()
  } catch {
    event.preventDefault()
    event.returnValue = ''
  }
}
