/**
 * @module @spark-appworks/spark-component:components/containers/data-views/RendererList/zero-code
 * 职责：封装 RendererList（r-list）的 zero-code 行为层，向配置动作和脚本暴露稳定的组件操作 API。
 * 边界：只编排 table-level/data-view-container 的运行时能力、原生组件引用和事件控制，不声明视觉 props，也不持久化业务数据。
 * AI用途：当动作、脚本或 ClassModel 需要调用 renderer list 的选择、刷新、编辑、分页或树/表操作时，使用本模块确认 API 语义。
 */
import type { DataView, DataRow } from '@spark-appworks/spark-data'
import { createItemCrudContext } from '../zero-code-shared.js'
import type { RendererListApi } from './types'
import type { ValueRef } from '../../../shared-types.js'

/** 将列表的声明式操作关联到已解析的视图和当前展示的行。 */
type RendererListZeroCodeOptions = {
    /** 组件属性集合。 */
props: Readonly<Record<string, unknown>>
    /** 列表增删改查动作共享的当前视图引用，未绑定时为空。 */
resolvedView: ValueRef<DataView | null>
    /** 行数据集合。 */
rows: ValueRef<readonly DataRow[]>}

export function createRendererListZeroCode(options: RendererListZeroCodeOptions) {
  const { props, resolvedView, rows } = options

  const { dispatch, baseMethods, assertActive } = createItemCrudContext({
    props,
    resolvedView,
  })

  const listApi: RendererListApi = {
    ...baseMethods,
    getRows() {
      assertActive()
      return [...rows.value]
    },
    getItemCount() {
      assertActive()
      return rows.value.length
    },
  }

  return {
    dispatch,
    listApi,
  }
}
