<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFileDownload/DisplayFileDownload
职责：实现 DisplayFileDownload（r-file-download）的 Vue 渲染入口，把配置 props 交给标准文件下载。
边界：负责 display/static-display 的文件保存入口，不定义跨组件数据模型，也不替代页面服务合同。
AI用途：需要理解标准文件下载组件如何按配置保存文件时，优先查看本模块。
-->
<template>
  <span v-if="isVisible" class="r-file-download" hidden />
</template>

<script setup lang="ts">
/**
 * @description 文件下载组件，按配置保存已核对的文件字节。
 */
import { useSparkPageComponent } from '../../../../internal'
import type { RFileDownloadProps } from './DisplayFileDownload.props'

const props = withDefaults(defineProps<RFileDownloadProps>(), {
  type: 'r-file-download',
})

const { isVisible } = useSparkPageComponent(props)
</script>
