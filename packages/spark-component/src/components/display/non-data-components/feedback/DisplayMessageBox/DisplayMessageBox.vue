<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayMessageBox/DisplayMessageBox
职责：实现 DisplayMessageBox（r-message-box）的 Vue 渲染入口，把配置 props 交给标准确认、提示和输入框。
边界：负责 display/static-display 的模态交互，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准消息框组件如何按配置打开确认、提示或输入框时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-message-box" hidden />
</template>

<script setup lang="ts">
/**
 * @description 模态消息框组件，支持确认、提示和输入三种类型。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RMessageBoxProps } from './DisplayMessageBox.props'
import {
  isDisplayMessageBoxCancel,
  openDisplayAlert,
  openDisplayConfirm,
  openDisplayPrompt,
} from './show-display-message-box'

const props = withDefaults(defineProps<RMessageBoxProps>(), {
  type: 'r-message-box',
  boxType: 'confirm',
  messageType: 'warning',
})

const { isVisible } = useSparkPageComponent(props)

async function openConfiguredBox(): Promise<void> {
  const message = props.message
  if (typeof message !== 'string' || message.length === 0) return
  try {
    if (props.boxType === 'alert') {
      await openDisplayAlert({
        message,
        title: props.title,
        type: props.messageType,
      })
      return
    }
    if (props.boxType === 'prompt') {
      await openDisplayPrompt({
        message,
        title: props.title,
        placeholder: props.placeholder,
        defaultValue: props.defaultValue,
      })
      return
    }
    await openDisplayConfirm({
      message,
      title: props.title,
      confirmText: props.confirmText,
      cancelText: props.cancelText,
      type: props.messageType,
    })
  } catch (error) {
    if (!isDisplayMessageBoxCancel(error)) throw error
  }
}

watch(
  () => [isVisible.value, props.message, props.boxType, props.title, props.messageType] as const,
  ([visible]) => {
    if (visible) void openConfiguredBox()
  },
  { immediate: true },
)
</script>
