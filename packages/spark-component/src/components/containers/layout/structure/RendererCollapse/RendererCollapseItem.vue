<!--
@module @spark-appworks/spark-component:components/containers/layout/structure/RendererCollapse/RendererCollapseItem
职责：按面板名称组织折叠内容，为子组件提供本面板的数据上下文和栅格布局。
边界：面板位置由折叠容器传入，展开状态由父级管理。
AI用途：配置多个面板时使用稳定的面板名称，按需覆盖面板体的数据绑定。
-->
<template>
  <el-collapse-item
    :name="itemName"
    :title="itemTitle"
    :disabled="itemDisabled"
  >
    <div :key="scopeKey" :class="['renderer-collapse-item-body', itemBodyClass]" :style="itemGridStyle">
        <p v-if="aggregateError" role="alert" style="grid-column: 1 / -1">{{ aggregateError.message }}</p>
        <div
          v-for="(child, index) in itemChildren"
          :key="nodeId(child) ?? `r-collapse-item-child-${index}`"
          class="renderer-collapse-item-grid-item"
          :style="getItemChildGridStyle(child)"
        >
          <SparkComponentRenderer :config="child" />
        </div>
        <slot />
    </div>
  </el-collapse-item>
</template>

<script setup lang="ts">
/**
 * @description 折叠面板项，面板体内以 24 列网格渲染子组件。
 * @category internal
 */
import { computed } from 'vue'
import { SparkComponentRenderer } from '../../../../internal'

import { useCompositeItemGrid } from '../../../runtime/container-layout'
import { useLayoutDataContext } from '../../../runtime/layout-data-context'
import { nodeId } from '@spark-appworks/spark-data'

import type { RCollapseItemProps } from './RendererCollapseItem.props'

/** r-collapse-item 内部面板项属性；dataViewKey/dataMember/dataField 为面板体子组件提供标准数据上下文，省略时继承父级。 */
type Props = RCollapseItemProps & {
    /** 在父容器中的位置序号 */
    index: number}

const props = withDefaults(defineProps<Props>(), {
  type: 'r-collapse-item',
})

const {scopeKey, aggregateError} = useLayoutDataContext(props)

const {
  contentChildren: itemChildren,
  contentBodyClass: itemBodyClass,
  contentGridStyle: itemGridStyle,
  getContentChildGridStyle: getItemChildGridStyle,
} = useCompositeItemGrid({
  children: () => props.children,
  bodyClass: () => props.bodyClass,
  gridColumns: () => props.gridColumns,
  gridAutoRows: () => props.gridAutoRows,
  gridGap: () => props.gridGap,
})

const itemName = computed<string | number>(() => {
  const value = props.name
  return typeof value === 'string' || typeof value === 'number' ? value : `collapse-${props.index}`
})

const itemTitle = computed(() => {
  const value = props.title
  return typeof value === 'string' && value.trim().length > 0 ? value : `分组${props.index + 1}`
})

const itemDisabled = computed(() => props.disabled === true)
</script>

