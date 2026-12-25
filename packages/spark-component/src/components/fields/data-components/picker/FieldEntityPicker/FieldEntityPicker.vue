<!--
@module @spark-appworks/spark-component:components/fields/data-components/picker/FieldEntityPicker/FieldEntityPicker
职责：实现 FieldEntityPicker（r-entity-picker）的 Vue 渲染入口，把配置 props、数据上下文和事件桥接成用户可见的组件界面。
边界：负责 field-level/data-field 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 field entity picker 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <FieldContextRenderer v-bind="fieldCtx">
    <template #form>
      <div class="entity-picker-field">
        <el-input
          :model-value="currentDisplayValue"
          readonly
          :placeholder="placeholder"
        />
        <el-button class="primary-action-button" :disabled="!canOpenSelector" @click="openPicker">{{ primaryActionText }}</el-button>
        <el-button v-if="showClearButton" class="clear-action-button" @click="clearValue">清空</el-button>
      </div>
      <p v-if="serverConfigurationError" role="alert">{{ serverConfigurationError }}</p>
      <p v-else-if="!serverIntent && serverIssue" role="alert">{{ serverIssue }}</p>
    </template>
  </FieldContextRenderer>
  <DataViewEntityPickerDialog v-if="serverIntent && serverCandidate && serverTarget" :data-view-key="serverCandidate.dataViewKey"
    :fields="serverCandidate.fields" :filter-fields="searchable ? serverCandidate.filterFields ?? [] : []"
    :title="`${primaryActionText}${entityName}`" :required-fields="serverFields" :readonly="!isCurrentFieldEditable"
    :is-target-current="serverTarget" :pending="serverPending" :issue="serverIssue" @close="closeServerPicker" @choose="chooseServerRow" />
</template>

<script setup lang="ts">
/**
 * @description 通用实体选择器字段，绑定实体对象或 ID 值，弹窗选择单个或多个实体记录。
 */
import { computed, onBeforeUpdate, onScopeDispose, reactive, ref, shallowRef, toRefs, watch } from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, useSparkConsume} from '../../../../internal'
import {useDataViewEventBridge} from '../../../../containers/runtime/useDataViewEventBridge'
import FieldContextRenderer from '../../../non-data-components/FieldContextRenderer.vue'
import { useSelectorFieldActions } from '../../../actions/useSelectorFieldActions'
import { emitFieldValueUpdate, type FieldValueUpdateEmits } from '../../composables/value/useControlledFieldChange'
import { useEntityPickerState } from '../../composables/state/useEntityPickerState'
import { useOptionFieldState } from '../../composables/state/useOptionFieldState'
import { coerceTreeSelectValue } from '../../composables/value/fieldValueCoercion'
import type { REntityPickerProps } from './FieldEntityPicker.props'
import DataViewEntityPickerDialog from './DataViewEntityPickerDialog.vue'
import type {DataViewEntityPickerProof} from './DataViewEntityPickerDialog.props'

const props = withDefaults(defineProps<REntityPickerProps>(), {
  type: 'r-entity-picker',
  placeholder: '请选择',
  buttonText: '选择',
  readonlyButtonText: '查看',
  clearable: true,
  multiple: false,
  searchable: true,
  valueMode: 'auto',
  entityName: '项目',
})

const emit = defineEmits<FieldValueUpdateEmits<NonNullable<REntityPickerProps['modelValue']>>>()

type VerifiedDisplay = {value: string | number | boolean; label: string; view: DataView; isCurrent: () => boolean}
const verifiedDisplay = shallowRef<VerifiedDisplay>()
const { optionResult, fieldCtx, handleControlledChange } = useOptionFieldState<NonNullable<REntityPickerProps['modelValue']>>({
  props: reactive({...toRefs(props),
    optionDataViewKey: computed(() => props.serverCandidate ? undefined : props.optionDataViewKey),
    optionLabelFields: computed(() => props.serverCandidate ? undefined : props.optionLabelFields),
    optionLabelJoiner: computed(() => props.serverCandidate ? undefined : props.optionLabelJoiner),
  }),
  fieldType: 'r-entity-picker',
  fallbackValue: '',
  coerce: coerceTreeSelectValue,
  formatDisplay(value, helpers) {
    const selected = verifiedDisplay.value
    if (selected && Object.is(value, selected.value) && selected.isCurrent()) return selected.label
    return helpers.formatOptionValue(value)
  },
  emitUpdate: value => emitFieldValueUpdate(emit, value),
})

function invalidateDisplay(): void {verifiedDisplay.value = undefined}
// 调用失效不一定引起视图事件。下一次渲染时丢弃旧标签，仍由字段权限决定原值展示。
function recheckDisplay(): void {
  if (verifiedDisplay.value && !verifiedDisplay.value.isCurrent()) invalidateDisplay()
}
onBeforeUpdate(recheckDisplay)
useDataViewEventBridge({
  resolvedView: computed(() => verifiedDisplay.value?.view ?? null),
  onRequestStateChanged: invalidateDisplay, onRowsChanged: invalidateDisplay, onConfigChanged: invalidateDisplay, onCleared: invalidateDisplay,
})

const {
  flatOptions,
  pageService,
  currentRawValue,
  currentRawStringValue,
  isCurrentFieldEditable,
  currentDisplayValue,
} = optionResult

const resolvedValueSeparator = computed(() => props.valueSeparator ?? ', ')

const { hasSelectorCapability, primaryAction, selectEntities } = useSelectorFieldActions({
  pageService,
  isEditable: isCurrentFieldEditable,
})

const serverIntent = shallowRef<() => boolean>()
const serverTarget = shallowRef<() => boolean>()
const serverPending = ref(false)
const serverIssue = ref('')
const {sparkConsume} = useSparkConsume()
const valueField = computed(() => props.optionValueField?.trim())
const labelFields = computed(() => props.optionLabelFields?.length ? props.optionLabelFields
  : props.optionLabelField ? [props.optionLabelField] : [])
const serverFields = computed(() => [...new Set([...(valueField.value ? [valueField.value] : []), ...labelFields.value])])
const serverConfigurationError = computed(() => {
  if (!props.serverCandidate) return ''
  if (props.multiple) return '服务端候选视图仅支持单选'
  if (!valueField.value || props.optionDataViewKey) return '服务端候选须指定选项值字段并使用独立候选视图'
  return ''
})
const canOpenSelector = computed(() => props.serverCandidate ? !serverConfigurationError.value : hasSelectorCapability.value)

function openPicker(): void {
  if (!props.serverCandidate) {
    serverIssue.value = ''
    void openSelector().catch(cause => {
      serverIssue.value = cause instanceof Error ? cause.message : String(cause)
    })
    return
  }
  if (serverConfigurationError.value) return
  recheckDisplay()
  try {
    const candidate = sparkConsume(PAGE_RUNTIME)?.resolveView(props.serverCandidate.dataViewKey)
    if (!candidate || candidate.destroyed) throw new Error('原候选视图已失效，请重开选择')
    candidate.dataSet?.formalQueryGuard?.()
    optionResult.dataSource.value?.dataSet?.formalQueryGuard?.()
  } catch (cause) {
    serverIssue.value = cause instanceof Error ? cause.message : String(cause)
    return
  }
  const canWrite = optionResult.captureWriteGuard()
  const wasEditable = isCurrentFieldEditable.value
  serverIssue.value = ''
  const sameBinding = optionResult.captureBindingGuard()
  serverIntent.value = () => wasEditable && canWrite()
  serverTarget.value = () => {
    if (!sameBinding()) return false
    try {optionResult.dataSource.value?.dataSet?.formalQueryGuard?.()} catch {return false}
    return !wasEditable || canWrite()
  }
}

function closeServerPicker(): void {
  serverTarget.value = undefined
  serverIntent.value = undefined
  serverPending.value = false
}

// 同一轮更新内切走又切回也会产生新的目标代次。只读浏览同样归原行。
watch(() => serverTarget.value?.(), current => {
  if (current !== false) return
  closeServerPicker()
  serverIssue.value = '原字段已失效，请重开选择'
}, {flush: 'sync'})

async function chooseServerRow(row: DataRow, proof: DataViewEntityPickerProof): Promise<void> {
  const intent = serverIntent.value
  const candidateKey = props.serverCandidate?.dataViewKey
  const field = valueField.value
  if (!intent || !candidateKey || !field || serverPending.value) return
  serverPending.value = true
  serverIssue.value = ''
  try {
    if (!intent()) throw new Error('原字段已失效，请重开选择')
    const runtime = sparkConsume(PAGE_RUNTIME)
    const view = runtime?.resolveView(candidateKey)
    if (!view) throw new Error('原候选视图已失效，请重开选择')
    proof.assertCurrent()
    const value = row[field]
    if (typeof value !== 'string' && typeof value !== 'boolean' && !(typeof value === 'number' && Number.isFinite(value))) {
      throw new Error('选项值不可用')
    }
    const labels = labelFields.value.flatMap(name => {
      const raw = row[name]
      if (raw === null) return []
      if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') throw new Error('候选标签必须为标量值')
      const text = String(raw).trim()
      return text ? [text] : []
    })
    const label = (props.optionLabelJoiner === undefined ? labels[0] : labels.join(props.optionLabelJoiner)) || String(value)
    const isCurrent = () => {
      if (serverIntent.value !== intent || !intent() || runtime?.destroyed) return false
      proof.assertCurrent()
      return true
    }
    const applied = await handleControlledChange(value, isCurrent, labelFields.value.length ? label : undefined)
    if (applied && isCurrent()) {
      if (labelFields.value.length) {
        const sameBinding = optionResult.captureBindingGuard()
        verifiedDisplay.value = {value, label, view, isCurrent: () => {
          if (!sameBinding() || runtime?.destroyed) return false
          try {
            optionResult.dataSource.value?.dataSet?.formalQueryGuard?.()
            proof.assertCurrent()
            return true
          } catch {return false}
        }}
      }
      closeServerPicker()
    }
  } catch (cause) {
    if (serverIntent.value === intent) serverIssue.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (serverIntent.value === intent) serverPending.value = false
  }
}

watch([() => props.serverCandidate?.dataViewKey, serverConfigurationError, () => JSON.stringify(serverFields.value), () => props.optionLabelJoiner], () => {
  closeServerPicker()
  invalidateDisplay()
}, {flush: 'sync'})
onScopeDispose(closeServerPicker)

async function updateValue(value: NonNullable<REntityPickerProps['modelValue']>, isCurrentIntent: () => boolean = () => true): Promise<void> {
  await handleControlledChange(value, isCurrentIntent)
}

const {
  primaryActionText,
  showClearButton,
  openSelector,
  clearValue,
} = useEntityPickerState({
  buttonText: computed(() => props.buttonText),
  readonlyButtonText: computed(() => props.readonlyButtonText),
  clearable: computed(() => props.clearable),
  multiple: computed(() => props.multiple),
  searchable: computed(() => props.searchable),
  valueSeparator: resolvedValueSeparator,
  valueMode: computed(() => props.valueMode),
  entityName: computed(() => props.entityName),
  placeholder: computed(() => props.placeholder),
  flatOptions,
  currentRawValue,
  currentRawStringValue,
  isCurrentFieldEditable,
  hasSelectorCapability,
  primaryAction,
  selectEntities,
  captureWriteGuard: optionResult.captureWriteGuard,
  captureOptionsGuard: optionResult.captureOptionsGuard,
  updateValue,
})
</script>

<style scoped>
.entity-picker-field {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.entity-picker-field :deep(.el-input) {
  flex: 1;
}
</style>
