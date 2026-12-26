<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLinkOpener/DisplayLinkOpener
职责：实现 DisplayLinkOpener（r-link-opener）的 Vue 渲染入口，把配置 props 交给标准链接打开。
边界：负责 display/static-display 的链接打开入口，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准链接打开组件如何按配置打开地址时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-link-opener" hidden />
</template>

<script setup lang="ts">
/**
 * @description 链接打开组件，按配置打开已核对地址。
 */
import { watch } from 'vue'
import { useSparkPageComponent } from '../../../../internal'
import type { RLinkOpenerProps } from './DisplayLinkOpener.props'
import { openDisplayLink } from './show-display-link-opener'

const props = withDefaults(defineProps<RLinkOpenerProps>(), {
  type: 'r-link-opener',
})

const { isVisible } = useSparkPageComponent(props)

watch(
  () => [isVisible.value, props.url] as const,
  ([visible, url]) => {
    if (visible && typeof url === 'string' && url.trim().length > 0) {
      void openDisplayLink(url)
    }
  },
  { immediate: true },
)
</script>
