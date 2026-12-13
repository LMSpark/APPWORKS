<!--
@module @spark-appworks/spark-component:components/containers/layout/navigation/RendererSteps/RendererStepItem
职责：按父步骤条给出的下标和模式分别渲染步骤头与内容，激活时上报该下标。
边界：步骤内容可以覆盖视图绑定，步骤顺序和当前步骤由父容器管理。
AI用途：配置步骤标题和内容栅格时，保留父容器注入的模式与位置。
-->
<template>
  <el-step
    v-if="mode === 'header'"
    :title="stepTitle"
    :description="stepDescription"
    :status="stepStatus"
    :disabled="stepDisabled"
    @click="emit('activate', index)"
  />

  <div v-else :key="scopeKey" :class="['renderer-steps-content-body', stepBodyClass]" :style="stepGridStyle">
      <p v-if="aggregateError" role="alert" style="grid-column: 1 / -1">{{ aggregateError.message }}</p>
      <div
        v-for="(child, index) in stepChildren"
        :key="nodeId(child) ?? `r-step-child-${index}`"
        class="renderer-steps-content-grid-item"
        :style="getStepChildGridStyle(child)"
      >
        <SparkComponentRenderer :config="child" />
      </div>
      <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * @description 步骤项组件（r-steps 内部），双模式渲染：步骤头部与步骤内容区（24 列网格）。
 * @category internal
 */
import { computed } from 'vue'
import { SparkComponentRenderer } from '../../../../internal'

import { useCompositeItemGrid } from '../../../runtime/container-layout'
import { useLayoutDataContext } from '../../../runtime/layout-data-context'
import { nodeId } from '@spark-appworks/spark-data'

import type { RStepProps } from './RendererStepItem.props'

/** r-steps 内部步骤项属性；dataViewKey 等只替换本步骤内容，省略时继承父级。 */
type Props = RStepProps & {
    /** 在父容器中的位置序号 */
    index: number
    /** 渲染模式：步骤头部或内容区 */
    mode: 'header' | 'content'}

const props = withDefaults(defineProps<Props>(), {
  type: 'r-step',
})

const emit = defineEmits<{
  /**
   * Step activated; 用户选择或激活当前步骤。
   * @param index Step index in the parent steps container.
   */
  activate: [index: number]
}>()

const {scopeKey, aggregateError} = useLayoutDataContext(props)

const {
  contentChildren: stepChildren,
  contentBodyClass: stepBodyClass,
  contentGridStyle: stepGridStyle,
  getContentChildGridStyle: getStepChildGridStyle,
} = useCompositeItemGrid({
  children: () => props.children,
  bodyClass: () => props.bodyClass,
  gridColumns: () => props.gridColumns,
  gridAutoRows: () => props.gridAutoRows,
  gridGap: () => props.gridGap,
})

const stepTitle = computed(() => {
  const value = props.title
  return typeof value === 'string' && value.trim().length > 0 ? value : `步骤${props.index + 1}`
})

const stepDescription = computed(() => {
  const description = props.description
  return typeof description === 'string' ? description : ''
})

const stepStatus = computed<string | undefined>(() => {
  const status = props.status
  return typeof status === 'string' ? status : undefined
})

const stepDisabled = computed(() => props.disabled === true)

</script>
