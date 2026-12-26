<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLocation/DisplayLocation
职责：实现 DisplayLocation（r-location）的 Vue 渲染入口，把配置 props 交给标准同窗口跳转。
边界：负责 display/static-display 的同窗口跳转入口，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准同窗口跳转组件如何按配置跳转时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-location" hidden />
</template>

<script setup lang="ts">
/**
 * @description 同窗口跳转组件，按配置打开已核对地址。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RLocationProps } from './DisplayLocation.props'
import { assignDisplayLocation, replaceDisplayLocation } from './show-display-location'

const props = withDefaults(defineProps<RLocationProps>(), {
  type: 'r-location',
  replace: false,
})

const { isVisible } = useSparkPageComponent(props)

watch(
  () => [isVisible.value, props.url, props.replace] as const,
  ([visible, url, replace]) => {
    if (visible && typeof url === 'string' && url.trim().length > 0) {
      void (replace ? replaceDisplayLocation(url) : assignDisplayLocation(url))
    }
  },
  { immediate: true },
)
</script>
