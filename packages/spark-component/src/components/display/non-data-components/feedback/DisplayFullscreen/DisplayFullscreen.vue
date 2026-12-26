<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFullscreen/DisplayFullscreen
职责：实现 DisplayFullscreen（r-fullscreen）的 Vue 渲染入口，把配置 props 交给标准全屏切换。
边界：负责 display/static-display 的全屏入口，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准全屏组件如何切换文档全屏时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-fullscreen" hidden />
</template>

<script setup lang="ts">
/**
 * @description 全屏组件，按配置切换文档全屏。
 */
import { useSparkPageComponent } from '../../../../internal'
import type { SparkNodeProps } from '../../../../shared-types'

const props = withDefaults(defineProps<SparkNodeProps>(), {
  type: 'r-fullscreen',
})

const { isVisible } = useSparkPageComponent(props)
</script>
