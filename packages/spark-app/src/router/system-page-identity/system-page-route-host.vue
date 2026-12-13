<!--
@module @spark-appworks/spark-app:router/system-page-identity/system-page-route-host
职责：根据当前路由和解析器修订显示已匹配的系统页组件。
边界：页面归属和实例复用交由路由器对应的解析器处理。
AI用途：切换范围或页面未匹配时检查解析状态，避免把旧页面当作当前入口。
-->
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { SystemPageIdentityResolver } from './system-page-identity-resolver'

const route = useRoute()
const router = useRouter()
const resolver = SystemPageIdentityResolver.forRouter(router)
const page = computed(() => {
  void resolver.revision.value
  return resolver.resolveComponent(route)
})
const switching = computed(() => {
  void resolver.revision.value
  return resolver.switching
})
</script>

<template>
  <component
    v-if="page"
    :is="page"
  />
  <section v-else-if="switching" role="status" class="system-page-identity-switching">
    <p>正在切换应用…</p>
  </section>
  <section v-else role="alert" class="system-page-identity-error">
    <h1>无法确定系统页面</h1>
    <p>{{ route.meta['systemPageIdentityError'] || '页面身份尚未验证。' }}</p>
    <p>请从导航菜单重新选择。</p>
  </section>
</template>

<style scoped>
.system-page-identity-error,
.system-page-identity-switching {
  min-height: 100%;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 0.75rem;
  padding: 2rem;
  color: #334155;
}
</style>
