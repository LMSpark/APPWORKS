<!--
@module app:views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer
职责：在办理页内按已解析路由挂载业务 Vue 页，并向注册表暴露 flowSubmit* 回调。
边界：只挂载已解析的业务表单，宿主负责审批提交及结果分发。
AI用途：追踪业务表单挂载与审批回调注册。
-->
<template>
  <div class="flow-run-route-renderer">
    <DisplayAlert v-if="renderError" alert-type="error" :closable="false" :show-icon="true" :title="renderError" />
    <div v-else-if="!businessComponent" class="flow-run-route-renderer__loading">业务页面加载中…</div>
    <BusinessRouteScope v-else :key="loadVersion">
      <component :is="businessComponent" v-bind="routeProps" :key="cacheKey" @vue:mounted="syncExpose" />
    </BusinessRouteScope>
  </div>
</template>

<script setup lang="ts">
import {computed, defineComponent, provide, ref, shallowRef, toRaw, watch, type Component} from 'vue'
import {DisplayAlert} from '@spark-appworks/spark-component'
import {isRecord} from '@spark-appworks/spark-utils'
import {loadRouteLocation, routeLocationKey, type RouteLocationResolved} from 'vue-router'
import {conflictsWithFlowHost, type createFlowBusinessPageRegistry, type FlowRunBusinessPageExpose} from '../model/flow-run-business-tab'

const props = defineProps<{
  route: RouteLocationResolved
  cacheKey: string
  tabKey: string
  registry: Pick<ReturnType<typeof createFlowBusinessPageRegistry>, 'begin'>
  fallbackProps?: Readonly<Record<string, unknown>>
}>()

const businessComponent = shallowRef<Component | null>(null)
// 每次装载单独提供业务路由，切换时旧表单的卸载钩子和未结回调仍读取原对象。
const BusinessRouteScope = defineComponent({
  setup(_, {slots}) {
    const route = props.route
    provide(routeLocationKey, {...route, name: route.name ?? undefined})
    return () => slots['default']?.()
  },
})
const renderError = ref('')
let loadVersion = 0

function readExposeCarrier(instance: unknown): FlowRunBusinessPageExpose | null {
  if (!isRecord(instance)) return null
  const exposed = instance['exposed']
  if (isRecord(exposed)) return exposed
  const proxy = instance['proxy']
  if (isRecord(proxy)) return proxy
  return null
}

const syncExpose = shallowRef<(instance: unknown) => void>()

const routeProps = computed(() => {
  const query = isRecord(props.route.query) ? props.route.query : {}
  const normalized: Record<string, string> = {}
  for (const [key, value] of Object.entries(query)) {
    normalized[key] = String(value ?? '')
  }
  return {...(props.fallbackProps ?? {}), ...normalized}
})

watch(() => [props.route, props.cacheKey, props.tabKey, props.fallbackProps, props.registry] as const, async ([route, , key, , registry], _, onCleanup) => {
  loadVersion += 1
  businessComponent.value = null
  renderError.value = ''
  const registration = registry.begin(key)
  onCleanup(registration.release)
  try {
    // 已解析的路由也须满足表单单值合同，避免子页路由收到数组而组件只取首值。
    if (Object.values(route.query).some(Array.isArray)) throw Error('业务表单参数重复，请核对表单配置')
    if (props.fallbackProps && (props.fallbackProps['workFormId'] !== props.tabKey || conflictsWithFlowHost(route.query, props.fallbackProps))) {
      throw Error('业务表单参数与流程宿主不符')
    }
    const loaded = await loadRouteLocation(toRaw(route))
    if (!registration.current()) return
    const matched = loaded.matched.at(-1)
    const record = matched?.components?.['default']
    if (!record) {
      renderError.value = '业务页面组件解析失败'
      return
    }
    syncExpose.value = instance => {
      const carrier = readExposeCarrier(isRecord(instance) ? instance['component'] : null)
      if (carrier) registration.mount(carrier)
    }
    businessComponent.value = record
  } catch (error) {
    if (!registration.current()) return
    renderError.value = error instanceof Error ? error.message : '加载业务页面失败'
  }
}, {immediate: true})


</script>

<style scoped>
.flow-run-route-renderer {min-height: 240px}
.flow-run-route-renderer__loading {padding: 24px; color: var(--el-text-color-secondary)}
</style>
