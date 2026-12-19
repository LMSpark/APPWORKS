/**
 * @module @spark-appworks/spark-component:components/containers/data-views/RendererDetail/zero-code
 * 职责：封装 RendererDetail（r-detail）的 zero-code 行为层，向配置动作和脚本暴露稳定的组件操作 API。
 * 边界：只编排 table-level/data-view-container 的运行时能力、原生组件引用和事件控制，不声明视觉 props，也不持久化业务数据。
 * AI用途：当动作、脚本或 ClassModel 需要调用 renderer detail 的选择、刷新、编辑、分页或树/表操作时，使用本模块确认 API 语义。
 */
import type { DataView } from '@spark-appworks/spark-data'
import type { LoggerApi } from '@spark-appworks/spark-utils'
import { createContainerCrudContext } from '../zero-code-shared.js'
import type { RendererDetailApi } from './types'
import type { ValueRef } from '../../../shared-types.js'

/** 为详情组件的声明式操作提供已解析的视图、详情数据和日志记录器。 */
type RendererDetailZeroCodeOptions = {
    /** 组件属性集合。 */
props: Readonly<Record<string, unknown>>
    /** 详情容器当前绑定的视图引用，未解析时为空。 */
resolvedView: ValueRef<DataView | null>
    /** 详情读取的展示数据，按字段名访问当前记录的值。 */
detailData: Record<string, unknown>
    /** 诊断日志接口。 */
logger: LoggerApi}

export function createRendererDetailZeroCode(options: RendererDetailZeroCodeOptions) {
  const { props, resolvedView, detailData } = options

  const { baseMethods, assertActive } = createContainerCrudContext({
    props,
    resolvedView,
  })

  const detailApi: RendererDetailApi = {
    ...baseMethods,
    getDetailData() {
      assertActive()
      return detailData
    },
    getFieldValue(field) {
      assertActive()
      return detailData[field]
    },
  }

  return {
    detailApi,
  }
}