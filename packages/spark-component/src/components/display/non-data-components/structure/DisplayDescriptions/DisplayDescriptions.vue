<!--
@module @spark-appworks/spark-component:components/display/non-data-components/structure/DisplayDescriptions/DisplayDescriptions
职责：实现 DisplayDescriptions（display-descriptions）的 Vue 渲染入口，把配置 props、数据上下文和事件桥接成用户可见的组件界面。
边界：负责 display/static-display 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 display descriptions 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <el-descriptions
    v-if="isVisible"
    :title="title"
    :extra="extra"
    :border="border"
    :column="column"
    :direction="direction"
    :size="descriptionsSize"
  >
    <el-descriptions-item
      v-for="(child, index) in resolvedChildren"
      :key="nodeId(child) ?? `r-descriptions-child-${index}`"
      v-bind="layout(child)"
    >
      <SparkComponentRenderer :config="child" />
    </el-descriptions-item>
  </el-descriptions>
</template>

<script setup lang="ts">
/**
 * @description 描述列表容器。
 */
import { computed } from 'vue'
import { SparkComponentRenderer, useSparkPageComponent } from '../../../../internal'
import type { RDescriptionsProps } from './DisplayDescriptions.props'
import { getSparkNodeChildren, nodeId, nodeInputProps, type SparkNode } from '@spark-appworks/spark-data'

const props = withDefaults(defineProps<RDescriptionsProps>(), {
  type: 'r-descriptions',
  border: false,
  column: 3,
  direction: 'horizontal',
  descriptionsSize: 'default',
})

const { isVisible } = useSparkPageComponent(props)

const resolvedChildren = computed(() => getSparkNodeChildren(props.children))

// Element Plus accepts only direct description items. Keep data, events and version checks on the renderer.
function layout(child: SparkNode) {
  if (child.type !== 'r-descriptions-item') return {}
  const {label, span, labelAlign, contentAlign, labelClassName, className} = nodeInputProps(child)
  return {label, span, labelAlign, align: contentAlign, labelClassName, className}
}
</script>

