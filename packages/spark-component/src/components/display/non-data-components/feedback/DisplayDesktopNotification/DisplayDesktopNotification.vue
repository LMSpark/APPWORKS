<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayDesktopNotification/DisplayDesktopNotification
职责：实现 DisplayDesktopNotification（r-desktop-notification）的 Vue 渲染入口。
边界：负责 display/static-display 的桌面通知入口，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准桌面通知组件如何登记时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-desktop-notification" hidden />
</template>

<script setup lang="ts">
/**
 * @description 桌面通知组件，按配置登记标准桌面通知能力。
 */
import { useSparkPageComponent } from '../../../../internal'
import type { SparkNodeProps } from '../../../../shared-types'

const props = withDefaults(defineProps<SparkNodeProps>(), {
  type: 'r-desktop-notification',
})

const { isVisible } = useSparkPageComponent(props)
</script>
