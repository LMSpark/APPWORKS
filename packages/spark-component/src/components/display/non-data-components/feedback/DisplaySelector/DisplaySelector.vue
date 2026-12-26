<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplaySelector/DisplaySelector
职责：实现 DisplaySelector（r-selector）的 Vue 渲染入口，把配置 props 交给标准实体选择框。
边界：负责 display/static-display 的模态选择，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准选择组件如何按配置打开实体选择框时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-selector-entry" hidden />
</template>

<script setup lang="ts">
/**
 * @description 实体选择组件，按配置打开标准选择框。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RSelectorProps } from './DisplaySelector.props'
import { openDisplaySelector } from './show-display-selector'

const props = withDefaults(defineProps<RSelectorProps>(), {
  type: 'r-selector',
  multiple: false,
  searchable: true,
})

const { isVisible } = useSparkPageComponent(props)

watch(
  () => [isVisible.value, props.title, props.options, props.currentValue, props.multiple] as const,
  ([visible]) => {
    if (!visible) return
    void openDisplaySelector({
      title: props.title,
      entityName: props.entityName,
      placeholder: props.placeholder,
      multiple: props.multiple,
      searchable: props.searchable,
      confirmText: props.confirmText,
      cancelText: props.cancelText,
      emptyText: props.emptyText,
      currentValue: props.currentValue,
      options: props.options,
    })
  },
  { immediate: true },
)
</script>
