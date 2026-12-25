<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLoading/DisplayLoading
职责：实现 DisplayLoading（r-loading）的 Vue 渲染入口，把配置 props 转成当前区域的加载遮罩。
边界：负责 display/static-display 的局部加载展示，不定义跨组件数据模型，也不替代页面服务的全局 Loading 合同。
AI用途：需要理解标准加载组件如何按配置显示遮罩时，优先查看本模块。
-->
<template>
  <div
    v-if="isVisible"
    v-loading="loading"
    class="r-loading"
    :element-loading-text="text"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * @description 加载遮罩组件，可按配置显示或隐藏当前区域的等待状态。
 */
import { useSparkPageComponent } from '../../../../internal'
import type { RLoadingProps } from './DisplayLoading.props'

const props = withDefaults(defineProps<RLoadingProps>(), {
  type: 'r-loading',
  loading: true,
})

const { isVisible } = useSparkPageComponent(props)
</script>
