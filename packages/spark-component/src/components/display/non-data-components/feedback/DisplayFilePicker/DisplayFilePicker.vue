<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFilePicker/DisplayFilePicker
职责：实现 DisplayFilePicker（r-file-picker）的 Vue 渲染入口，把配置 props 交给标准文件选择框。
边界：负责 display/static-display 的文件选择，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准文件选择组件如何按配置打开文件浏览时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-file-picker-entry" hidden />
</template>

<script setup lang="ts">
/**
 * @description 文件选择组件，按配置打开标准文件浏览。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RFilePickerProps } from './DisplayFilePicker.props'
import { openDisplayFilePicker } from './show-display-file-picker'

const props = withDefaults(defineProps<RFilePickerProps>(), {
  type: 'r-file-picker',
  multiple: false,
})

const { isVisible } = useSparkPageComponent(props)

watch(
  () => [isVisible.value, props.accept, props.multiple] as const,
  ([visible]) => {
    if (!visible) return
    void openDisplayFilePicker({
      accept: props.accept,
      multiple: props.multiple,
    })
  },
  { immediate: true },
)
</script>
