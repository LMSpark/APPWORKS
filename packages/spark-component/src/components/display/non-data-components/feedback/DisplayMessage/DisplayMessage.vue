<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayMessage/DisplayMessage
职责：实现 DisplayMessage（r-message）的 Vue 渲染入口，把配置 props 交给标准轻提示实现。
边界：负责 display/static-display 的提示展示，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准消息组件如何展示配置文案时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-message" hidden />
</template>

<script setup lang="ts">
/**
 * @description 轻提示消息组件，支持 success/warning/info/error 四种类型。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RMessageProps } from './DisplayMessage.props'
import { showDisplayMessage } from './show-display-message'

const props = withDefaults(defineProps<RMessageProps>(), {
  type: 'r-message',
  messageType: 'info',
})

const { isVisible } = useSparkPageComponent(props)

watch(
  () => [isVisible.value, props.message, props.messageType] as const,
  ([visible, message, messageType]) => {
    if (visible && typeof message === 'string' && message.length > 0) {
      showDisplayMessage(message, messageType)
    }
  },
  { immediate: true },
)
</script>
