<!--
@module @spark-appworks/spark-component:components/fields/data-components/picker/FieldEntityPicker/DataViewEntityPickerDialog
职责：在专用候选视图中分页浏览、筛选并核验选择。
边界：窗口只返回核验后的原行，业务回填和提交由调用方处理。
AI用途：检查候选视图租约、只读模式与确认期间的目标变化。
-->
<template>
  <RendererDialog :model-value="true" :title="title" width="min(1200px, 94vw)" append-to-body
    :close-disabled="pending" @update:model-value="close">
    <p v-if="message || issue" role="alert">{{ message || issue }}</p>
    <RendererTable v-if="view" :data-view-key="dataViewKey" :children="fields ?? []"
      v-bind="{...(filter ? {filter} : {}), ...(actions ? {actions} : {})}"
      :auto-columns="fields === undefined" :highlight-current-row="!readonly" :disabled="pending"
      :show-data-view-meta="false" :show-aggregate-summary="false" :show-selection-summary="false" />
    <template #footer>
      <RendererButton label="取消" :disabled="pending" @click="close" />
      <RendererButton v-if="canReload" label="刷新候选" :disabled="busy" @click="reload()" />
      <RendererButton v-if="confirmLabel && !readonly" :label="confirmLabel" button-type="primary" :disabled="busy" @click="confirm" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
/** @description 在当前 PageRuntime 内分页浏览候选并按正式主键复核选中的原查询行。 */
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch} from 'vue'
import {parseDataViewKey, RequestState, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, useSparkComponent} from '../../../../internal'
import RendererTable from '../../../../containers/data-views/RendererTable/RendererTable.vue'
import RendererDialog from '../../../../containers/layout/overlay/RendererDialog/RendererDialog.vue'
import RendererButton from '../../../../containers/layout/action/RendererButton/RendererButton.vue'
import type {RFilterProps} from '../../../../containers/zones/RendererFilter.types'
import type {RToolbarProps} from '../../../../containers/layout/action/RendererToolbar/RendererToolbar.types'
import type {DataViewEntityPickerDialogProps, DataViewEntityPickerProof} from './DataViewEntityPickerDialog.props'
import {leaseEntityPickerView, verifyEntityPickerRow} from './entity-picker-readback'

const props = withDefaults(defineProps<DataViewEntityPickerDialogProps>(), {
  chooseLabel: '选择',
  missingSelectionMessage: '请选择一条记录',
})
const emit = defineEmits<{close: []; choose: [row: DataRow, proof: DataViewEntityPickerProof]}>()
const {sparkConsume} = useSparkComponent({type: 'data-view-entity-picker-dialog'})
const view = shallowRef<DataView>()
const message = ref('')
const attempt = shallowRef<AbortController>()
const reading = ref(false)
let open = true
let queryVersion = 0
let releaseCandidate: (() => void) | undefined
const busy = computed(() => props.pending || !!attempt.value || reading.value)
const canReload = computed(() => props.showRefresh || message.value !== '')
const filter = computed<RFilterProps | undefined>(() => props.filterFields?.length ? {
  children: props.filterFields, autoQuery: false, queryOnReset: true, firstPageOnSearch: true,
  showExpressionEditor: false, showDataViewMeta: false,
} : undefined)
const actions = computed<RToolbarProps | undefined>(() => props.readonly ? undefined : ({children: [{
  type: 'r-button', props: {label: props.chooseLabel, buttonType: 'primary', link: true, disabled: busy.value, onClick: choose},
}]}))

function assertTargetCurrent(): void {
  if (props.isTargetCurrent?.() === false) throw new Error('原字段已失效，请重开选择')
}

function resolveCandidate(): DataView {
  assertTargetCurrent()
  const runtime = sparkConsume(PAGE_RUNTIME)
  const descriptor = parseDataViewKey(props.dataViewKey)
  const candidate = descriptor?.scope && runtime && !runtime.destroyed ? runtime.resolveView(props.dataViewKey) : undefined
  if (!candidate || candidate.destroyed || !candidate.hasQueryExecutorBinding()) throw new Error('缺少正式候选视图')
  candidate.dataSet?.formalQueryGuard?.()
  if (candidate.queryConfig.pagination !== 'paged' || candidate.queryConfig.allPages === true || candidate.treeMode !== 'flat') {
    throw new Error('候选视图必须配置为服务端平面分页')
  }
  return candidate
}

function showError(cause: unknown): void {
  message.value = cause instanceof Error ? cause.message : String(cause)
}

async function reload(): Promise<void> {
  if (!open) return
  const version = ++queryVersion
  const isCurrent = () => open && version === queryVersion
  reading.value = true
  message.value = ''
  try {
    const candidate = resolveCandidate()
    if (candidate !== view.value) {
      releaseCandidate?.()
      view.value = undefined
      const lease = leaseEntityPickerView(candidate)
      try {
        candidate.resetState()
        lease.applyContext(toRaw(props.queryContext))
        candidate.page = 1
        candidate.autoCurrentFirst = false
        candidate.autoSelectFirst = false
        // 筛选与翻页由表格直接触发，在 DataView 派发前终止失效目标的读取。
        const checkRequest = (state: RequestState) => {
          if (state !== RequestState.Preparing && state !== RequestState.Loading) return
          if (props.isTargetCurrent?.() !== false) return
          message.value = '原字段已失效，请重开选择'
          candidate.resetState()
        }
        candidate.events.on('requestStateChanged', checkRequest)
        releaseCandidate = () => {
          candidate.events.off('requestStateChanged', checkRequest)
          try {
            // 仅取消本窗口仍在读取的专用视图，已完成结果保留给原选择凭据。
            if (!candidate.destroyed && (candidate.requestState === RequestState.Preparing || candidate.requestState === RequestState.Loading)) {
              candidate.resetState()
            }
          } finally {lease.release()}
        }
        view.value = candidate
      } catch (cause) {
        lease.release()
        throw cause
      }
    }
    await candidate.refresh()
    if (isCurrent() && candidate.requestState === RequestState.Failed) {
      throw candidate.loadingError ?? new Error('候选记录读取失败')
    }
  } catch (cause) {
    if (isCurrent()) showError(cause)
  } finally {
    if (isCurrent()) reading.value = false
  }
}

async function choose(row: DataRow): Promise<void> {
  if (!open || busy.value || props.readonly) return
  const controller = new AbortController()
  const isCurrent = () => open && !controller.signal.aborted && attempt.value === controller
  attempt.value = controller
  message.value = ''
  try {
    const candidate = resolveCandidate()
    if (candidate !== view.value) throw new Error('原候选视图已失效')
    const requiredFields = [...props.requiredFields]
    const assertCurrent = await verifyEntityPickerRow({view: candidate, row, requiredFields, signal: controller.signal})
    if (!isCurrent() || resolveCandidate() !== candidate) return
    assertCurrent()
    emit('choose', row, {
      assertCurrent,
      async verify(signal = new AbortController().signal) {
        assertCurrent()
        const assertRepeated = await verifyEntityPickerRow({view: candidate, row, requiredFields, signal})
        assertCurrent()
        assertRepeated()
      },
    })
  } catch (cause) {
    if (isCurrent()) showError(cause)
  } finally {
    if (attempt.value === controller) attempt.value = undefined
  }
}

function confirm(): void {
  const row = view.value?.currentRow
  if (row) void choose(row)
  else message.value = props.missingSelectionMessage
}

function invalidate(): void {
  ++queryVersion
  attempt.value?.abort()
  attempt.value = undefined
  releaseCandidate?.()
  releaseCandidate = undefined
}

function close(): void {
  if (!open || props.pending) return
  open = false
  invalidate()
  emit('close')
}

onMounted(reload)
watch([() => props.dataViewKey, () => JSON.stringify(props.queryContext)], () => {
  invalidate()
  view.value = undefined
  if (open) void reload()
}, {flush: 'sync'})
watch([() => props.pending, () => props.readonly, () => JSON.stringify(props.requiredFields)], () => {
  attempt.value?.abort()
}, {flush: 'sync'})
onBeforeUnmount(() => {open = false; invalidate()})
</script>
