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
          :model-value="rangeStart.input"
          :placeholder="rangeStart.hint"
          :min="inputMin"
          :max="inputMax"
          :precision="precision"
          :step="step"
          :controls-position="controlsPosition"
          :disabled="!isCurrentFieldEditable"
          @update:model-value="handleRangeStartChange"
        />
        <span class="field-number-range-separator">至</span>
        <el-input-number
          :key="`end-${isCurrentFieldEditable}`"
          :model-value="rangeEnd.input"
          :placeholder="rangeEnd.hint"
          :min="inputMin"
          :max="inputMax"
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
        :model-value="scalar.input"
        :min="inputMin"
        :max="inputMax"
        :precision="precision"
        :step="step"
        :controls-position="controlsPosition"
        :disabled="!isCurrentFieldEditable"
        :placeholder="scalar.hint ?? placeholder"
        :title="scalar.hint"
        @update:model-value="handleInputUpdate"
        @change="handleMemberChange"
      />
      <el-button v-if="hasMember && scalar.hint !== undefined && isCurrentFieldEditable" text @click="handleMemberChange(undefined)">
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
  if (value === null || value === undefined || value === '') return props.placeholder ?? ''
  return String(value)
}

const isRangeFilter = useRangeFilterMode(props)
const member = fieldMemberFromProps(props)
const hasMember = computed(() => member() !== undefined)

const { permission, fieldCtx, handleControlledChange } = useBasicFieldState<NumberValue>({
  props,
  fieldType: 'r-number',
  fallbackValue: undefined,
  formatDisplay: formatNumberValue,
  coerce: value => value == null ? value : value === '' ? undefined : coerceNumberRangeValue(value),
  member,
  emitUpdate: value => emitFieldValueUpdate(emit, value),
})

const { fieldValue, isCurrentFieldEditable, syncValue } = permission

// 未配置边界时传入有限数值的上下限，避免控件把业务值自动改写成安全整数边界。
const inputMin = computed(() => props.min ?? -Number.MAX_VALUE)
const inputMax = computed(() => props.max ?? Number.MAX_VALUE)

/** 控件先按精度舍入再校验边界，越界会主动发出更新。投影不得改写原端点。 */
type NumberProjection = Readonly<{original: number | undefined; input: number | null; hint: string | undefined}>

function projectNumber(value: number | null | undefined): NumberProjection {
  if (value == null) {
    return {original: undefined, input: null, hint: hasMember.value && value === null ? '已保存空值' : undefined}
  }
  if (value < inputMin.value || value > inputMax.value) {
    return {original: value, input: null, hint: `已保存 ${value}，超出输入范围`}
  }
  const precision = props.precision
  if (precision !== undefined && Number.isInteger(precision) && precision >= 0 && precision <= 100) {
    // 只在边界可能被舍入跨过时核对十进制显示值，保留区间内正常的精度展示。
    const unit = 10 ** -precision
    if (value - inputMin.value < unit || inputMax.value - value < unit) {
      const rounded = precision === 0 ? Math.round(value) : Number(new Intl.NumberFormat('en-US', {
        maximumFractionDigits: precision, useGrouping: false,
      }).format(value))
      if (rounded < inputMin.value || rounded > inputMax.value) {
        return {original: value, input: null, hint: `已保存 ${value}，按当前精度显示会超出范围`}
      }
    }
  }
  return {original: value, input: value, hint: undefined}
}

const scalar = computed(() => projectNumber(Array.isArray(fieldValue.value) ? undefined : fieldValue.value))
const rangeStart = computed(() => projectNumber(Array.isArray(fieldValue.value) ? fieldValue.value[0] : undefined))
const rangeEnd = computed(() => projectNumber(Array.isArray(fieldValue.value) ? fieldValue.value[1] : undefined))

function updateValue(value: NumberValue): void {
  if (!isCurrentFieldEditable.value) return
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

function handleRangeStartChange(value: number | null | undefined): void {
  updateValue([value ?? undefined, rangeEnd.value.original])
}

function handleRangeEndChange(value: number | null | undefined): void {
  updateValue([rangeStart.value.original, value ?? undefined])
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
