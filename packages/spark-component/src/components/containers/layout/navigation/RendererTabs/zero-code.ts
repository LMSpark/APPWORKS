/**
 * @module @spark-appworks/spark-component:components/containers/layout/navigation/RendererTabs/zero-code
 * 职责：封装 RendererTabs（r-tabs）的 zero-code 行为层，向配置动作和脚本暴露稳定的组件操作 API。
 * 边界：只编排 container/layout-container 的运行时能力、原生组件引用和事件控制，不声明视觉 props，也不持久化业务数据。
 * AI用途：当动作、脚本或 ClassModel 需要调用 renderer tabs 的选择、刷新、编辑、分页或树/表操作时，使用本模块确认 API 语义。
 */
import type { RendererTabsApi } from './types'
import type { ValueRef } from '../../../../shared-types.js'
import type { SparkNode } from '@spark-appworks/spark-data'

/** 切换页签时通知绑定方新的页签标识，保留标识原有的字符串或数值类型。 */
type TabsEmit = {
  (event: 'update:modelValue', value: string | number): void}

/** 从标签页配置解析选中名称，并将变化传给事件和切换回调。 */
type RendererTabsZeroCodeOptions = {
    /** 将标签切换后的名称通知外部双向绑定。 */
emit: TabsEmit
    /** 当前激活页签的名称，供程序切换和查询。 */
currentActiveName: ValueRef<string | number | undefined>
    /** 按显示次序提供各页签的节点配置。 */
paneConfigs: ValueRef<SparkNode[]>
    /** 由页签配置及其位置确定用于切换的名称。 */
getPaneName: (pane: SparkNode, index: number) => string | number
    /** 切换活动页签后通知使用方。 */
onTabChange: ((name: string | number) => void) | undefined}

export function createRendererTabsZeroCode(options: RendererTabsZeroCodeOptions) {
  const tabsApi: RendererTabsApi = {
    getActiveTab() {
      return options.currentActiveName.value
    },
    setActiveTab(name) {
      options.currentActiveName.value = name
      options.emit('update:modelValue', name)
    },
    getPaneNames() {
      return options.paneConfigs.value.map((pane, index) => options.getPaneName(pane, index))
    },
    getPaneCount() {
      return options.paneConfigs.value.length
    },
  }

  return {
    tabsApi,
    handleModelUpdate(value: string | number) {
      options.currentActiveName.value = value
      options.emit('update:modelValue', value)
    },
    handleTabChange(value: string | number) {
      options.currentActiveName.value = value
      options.onTabChange?.(value)
    },
  }
}