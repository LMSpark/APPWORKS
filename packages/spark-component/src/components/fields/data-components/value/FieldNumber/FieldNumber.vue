<!--
@module @spark-appworks/spark-component:components/fields/data-components/value/FieldNumber/FieldNumber
职责：实现 FieldNumber（r-number）的 Vue 渲染入口，把配置 props、数据上下文和事件桥接成用户可见的组件界面。
边界：负责 field-level/data-field 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 field number 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <FieldContextRenderer v-bind="fieldCtx" :edit-on-dblclick="props.showCellControl ? false : props.editOnDblclick">
    <template #table-cell="{row, value}">
      <span v-if="!props.showCellControl || permission.isTableCellMasked(row)" :class="['field-table-value', props.valueClassName]">{{ value }}</span>
      <FieldTableCellScope v-else :source="permission.dataSource.value ?? undefined" :row="row">
        <FieldNumber v-bind="cellProps" :readonly="props.readonly || props.cellReadonly?.(row) === true"
          @update:model-value="value => emitFieldValueUpdate(emit, value)" />
      </FieldTableCellScope>
    </template>
    <template #form>
      <div v-if="isRangeFilter" class="field-number-range">
        <el-input-number
          :key="`start-${isCurrentFieldEditable}`"
          :model-value="rangeStart"
          :min="min"
          :max="max"
          :precision="precision"
          :step="step"
          :controls-position="controlsPosition"
          :disabled="!isCurrentFieldEditable"
          @update:model-value="handleRangeStartChange"
        />
        <span class="field-number-range-separator">至</span>
        <el-input-number
          :key="`end-${isCurrentFieldEditable}`"
          :model-value="rangeEnd"
          :min="min"
          :max="max"
          :precision="precision"
          :step="step"
          :controls-position="controlsPosition"
          :disabled="!isCurrentFieldEditable"
          @update:model-value="handleRangeEndChange"
        />
      </div>
      <el-input-number
        v-else
        :key="isCurrentFieldEditable ? 'editable' : 'locked'"
        :model-value="numberInputValue"
        :min="min"
        :max="max"
        :precision="precision"
        :step="step"
        :controls-position="controlsPosition"
        :disabled="!isCurrentFieldEditable"
        :placeholder="memberInputHint ?? placeholder"
        :title="memberInputHint"
        @update:model-value="handleInputUpdate"
        @change="handleMemberChange"
      />
      <el-button v-if="memberInputHint !== undefined && isCurrentFieldEditable" text @click="handleMemberChange(undefined)">
        恢复默认
      </el-button>
    </template>
  </FieldContextRenderer>
</template>

<script setup lang="ts">
/**
 * @description 数字输入字段，绑定 number 值，筛选模式下支持范围（最小-最大）双输入。
 * @notes filterMode - 'range' 启用范围过滤模式
 */
import { useBasicFieldState } from '../../composables/state/useBasicFieldState'
import { fieldMemberFromProps } from '../../../context/useFieldPermission'
import { emitFieldValueUpdate, type FieldValueUpdateEmits } from '../../composables/value/useControlledFieldChange'
import { coerceNumberRangeValue } from '../../composables/value/fieldValueCoercion'
import { useRangeFilterMode } from '../../composables/value/useRangeFilterMode'
import FieldContextRenderer from '../../../non-data-components/FieldContextRenderer.vue'
import FieldTableCellScope from '../../../non-data-components/FieldTableCellScope.vue'
import type { RNumberProps } from './FieldNumber.props'
import { computed } from 'vue'

const props = withDefaults(defineProps<RNumberProps>(), {
  type: 'r-number',
})

/** 数字字段接受单值或双端范围。未填端点和空值保留原意，零是有效数字。 */
type NumberValue = number | [number | undefined, number | undefined] | null | undefined
const emit = defineEmits<FieldValueUpdateEmits<NumberValue>>()

const cellProps = computed<RNumberProps>(() => Object.fromEntries(Object.entries(props)
  .filter(([key, value]) => value !== undefined && key !== 'modelValue' && key !== 'value')))

function formatNumberValue(value: unknown): string {
  if (hasMember.value && value === undefined) return props.placeholder ?? '沿用默认'
  if (hasMember.value && value === null) return '空值'
  if (Array.isArray(value)) return value.map(item => formatNumberValue(item)).join(' ~ ')
  if (typeof value === 'number') return String(value)
  if (value === null || value === undefined || value === '') return '0'
  return String(value)
}

const isRangeFilter = useRangeFilterMode(props)
const member = fieldMemberFromProps(props)
const hasMember = computed(() => member() !== undefined)

const { permission, fieldCtx, handleControlledChange } = useBasicFieldState<NumberValue>({
  props,
  fieldType: 'r-number',
  fallbackValue: hasMember.value ? undefined : 0,
  formatDisplay: formatNumberValue,
  coerce: value => hasMember.value && (value === null || value === undefined) ? value : coerceNumberRangeValue(value),
  member,
  emitUpdate: value => emitFieldValueUpdate(emit, value),
})

const { fieldValue, isCurrentFieldEditable, syncValue } = permission

const memberInputHint = computed(() => {
  const value = fieldValue.value
  if (!hasMember.value) return undefined
  if (value === null) return '已保存空值'
  if (typeof value !== 'number') return undefined
  if (value < (props.min ?? -Infinity) || value > (props.max ?? Infinity)) return `已保存 ${value}，超出输入范围`
  return undefined
})
const numberInputValue = computed(() => {
  const value = fieldValue.value
  if (hasMember.value && (value === undefined || memberInputHint.value !== undefined)) return null
  return typeof value === 'number' ? value : value == null ? 0 : Number(value)
})

const rangeStart = computed(() => Array.isArray(fieldValue.value) ? fieldValue.value[0] : undefined)
const rangeEnd = computed(() => Array.isArray(fieldValue.value) ? fieldValue.value[1] : undefined)

function updateValue(value: NumberValue): void {
  emitFieldValueUpdate(emit, value)
  syncValue(value)
}

function handleInputUpdate(value: number | null | undefined): void {
  if (!hasMember.value) updateValue(value)
}

async function handleMemberChange(value: number | null | undefined): Promise<void> {
  // The control can emit model updates while validating incoming props. Only a committed edit owns a JSON member write.
  if (hasMember.value) await handleControlledChange(value ?? undefined)
}

function handleRangeStartChange(value: number | undefined): void {
  updateValue([value, rangeEnd.value])
}

function handleRangeEndChange(value: number | undefined): void {
  updateValue([rangeStart.value, value])
}
</script>

<style scoped>
.field-number-range {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.field-number-range-separator {
  color: #606266;
}
</style>
