/**
 * @module @spark-appworks/spark-component:page/services/consumeRequiredPageService
 * 职责：按页面服务能力键解析当前作用域的页面服务。
 * 边界：服务缺失时报告调用来源，不回退到全局实例。
 * AI用途：定位页面服务缺失时反查调用来源与能力注入位置。
 */
import {PAGE_SERVICE} from '../../core/capability-keys.js'
import type {PageServiceCapability} from '../../runtime/app-services.js'
import type {CapabilityKey} from '@spark-appworks/spark-utils'

/** 按类型化能力键向当前作用域请求服务，未注入时返回空值。 */
type SparkCapabilityConsumer = {
  <T>(name: CapabilityKey<T>): T | null
}

/** 消费宿主注入的 PAGE_SERVICE；系统页与业务页在运行时必须由 App 宿主提供。 */
export function consumeRequiredPageService(
  sparkConsume: SparkCapabilityConsumer,
  origin: string,
): PageServiceCapability {
  const pageService = sparkConsume(PAGE_SERVICE)
  if (!pageService) throw new Error(`PAGE_SERVICE_MISSING: ${origin}`)
  return pageService
}