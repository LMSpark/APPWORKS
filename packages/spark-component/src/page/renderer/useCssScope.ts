/**
 * @module @spark-appworks/spark-component:page/renderer/useCssScope
 * 职责：根据当前配置处理页面样式的作用域，并维护可用的样式文本。
 * 边界：只处理传入的样式和标识，不保存页面文件。
 * AI用途：检查样式隔离开关和作用域前缀的应用位置。
 */
/**
 * CSS 作用域 Composable
 */

import { ref, onUnmounted } from 'vue'
import { scopeCSS, removeScopedStyle } from './scopeCSS'

type UseCssScopeOptions = {
    /** 是否限制本次页面样式的作用范围，默认开启。 */
enableScope?: boolean}

/**
 * CSS 作用域隔离 Hook
 *
 * pageId 在 setScopedCss 调用时传入（而非初始化时），
 * 因为 composable 创建时 pageId 通常尚未确定。
 *
 * @example
 * ```vue
 * <script setup>
 * const { scopedCss, setScopedCss } = useCssScope()
 *
 * onMounted(() => {
 *   setScopedCss('home', '.button { color: red; }')
 * })
 * </script>
 *
 * <template>
 *   <component :is="'style'" v-if="scopedCss">{{ scopedCss }}</component>
 * </template>
 * ```
 */
export function useCssScope(options: UseCssScopeOptions = {}) {
  const { enableScope = true } = options
  const scopedCss = ref<string>('')
  let lastPageId = ''

  const setScopedCss = (pageId: string, css: string) => {
    lastPageId = pageId
    if (!css) {
      scopedCss.value = ''
      return
    }

    scopedCss.value = enableScope
      ? scopeCSS({ pageId, css })
      : css
  }

  // 组件卸载时清理样式
  onUnmounted(() => {
    if (lastPageId) removeScopedStyle(lastPageId)
  })

  return {
    scopedCss,
    setScopedCss
  }
}
