/**
 * @module @spark-appworks/spark-component:page/services/pageLogger
 * 职责：为页面渲染流程提供统一的日志记录器。
 * 边界：使用 PageRenderer 标签，日志传输由公共日志服务处理。
 * AI用途：追踪页面渲染阶段的诊断输出。
 */
import { Logger } from '@spark-appworks/spark-utils'

export const pageLogger = Logger('PageRenderer')