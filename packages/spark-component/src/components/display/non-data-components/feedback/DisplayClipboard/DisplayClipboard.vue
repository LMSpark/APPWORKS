<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayClipboard/DisplayClipboard
职责：实现 DisplayClipboard（r-clipboard）的 Vue 渲染入口，把配置 props 交给标准剪贴板写入。
边界：负责 display/static-display 的文本复制，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准剪贴板组件如何按配置写入文本时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-clipboard" hidden />
</template>

<script setup lang="ts">
/**
 * @description 剪贴板组件，按配置把文本写入系统剪贴板。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RClipboardProps } from './DisplayClipboard.props'
import { copyDisplayClipboard } from './show-display-clipboard'

const props = withDefaults(defineProps<RClipboardProps>(), {
  type: 'r-clipboard',
})

const { isVisible } = useSparkPageComponent(props)

watch(
  () => [isVisible.value, props.text] as const,
  ([visible, text]) => {
    if (visible && typeof text === 'string' && text.length > 0) {
      void copyDisplayClipboard(text)
    }
  },
  { immediate: true },
)
</script>
