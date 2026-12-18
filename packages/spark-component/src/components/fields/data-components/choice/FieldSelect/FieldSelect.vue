<!--
@module @spark-appworks/spark-component:components/fields/data-components/choice/FieldSelect/FieldSelect
职责：实现 FieldSelect（r-select）的 Vue 渲染入口，把配置 props、数据上下文和事件桥接成用户可见的组件界面。
边界：负责 field-level/data-field 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 field select 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <FieldContextRenderer v-bind="fieldCtx" :edit-on-dblclick="props.showCellControl ? false : props.editOnDblclick">
    <template #table-cell="{row, value}">
      <template v-if="!props.showCellControl || permission.isTableCellMasked(row)">
        <el-tag v-if="cellTagType(row)" :type="cellTagType(row)" :title="cellTitle(row)" disable-transitions>{{ value }}</el-tag>
        <span v-else :class="['field-table-value', props.valueClassName]" :title="cellTitle(row)">{{ value }}</span>
      </template>
      <FieldTableCellScope v-else :source="permission.dataSource.value ?? undefined" :row="row">
        <FieldSelect v-bind="cellProps" :readonly="props.readonly || props.cellReadonly?.(row) === true"
          @update:model-value="value => emitFieldValueUpdate(emit, value)" />
      </FieldTableCellScope>
    </template>
    <template #form>
      <el-tabs v-if="presentation === 'tabs'" class="field-select-tabs" :model-value="fieldValue" @update:model-value="controlIntent.change">
        <el-tab-pane v-for="option in options" :key="String(option.value)" :name="option.value" :label="option.label"
          :disabled="!isCurrentFieldEditable || option.disabled === true" />
      </el-tabs>
      <el-select
        v-else
        :key="props.allowCreate && !selectionMember ? controlIntent.key : undefined"
        :model-value="fieldValue"
        :placeholder="placeholder"
        :clearable="clearable"
        :value-on-clear="''"
        :filterable="filterable"
        :allow-create="creationEnabled"
        :persistent="false"
        :disabled="!isCurrentFieldEditable"
        @update:model-value="controlIntent.change"
      >
        <template #label>{{ selectedLabel }}</template>
        <el-option
          v-for="option in options"
          :key="String(option.value)"
          :label="option.label"
          :value="option.value"
          :disabled="option.disabled || undefined"
        />
      </el-select>
    </template>
  </FieldContextRenderer>
</template>

<script setup lang="ts">
/**
 * @description 单选下拉字段，绑定 string/number 值，支持静态选项列表或 optionDataViewKey 动态数据源绑定。
 */
import {computed} from 'vue'
import {useFormDisabled} from 'element-plus'
import {DataMember, type DataRow} from '@spark-appworks/spark-data'
import { useOptionFieldState } from '../../composables/state/useOptionFieldState'
import { fieldMemberFromProps } from '../../../context/useFieldPermission'
import { emitFieldValueUpdate, useControlledFieldChange, type FieldValueUpdateEmits } from '../../composables/value/useControlledFieldChange'
import { coercePrimitiveOptionValue } from '../../composables/value/fieldValueCoercion'
import FieldContextRenderer from '../../../non-data-components/FieldContextRenderer.vue'
import FieldTableCellScope from '../../../non-data-components/FieldTableCellScope.vue'
import type { RSelectProps } from './FieldSelect.props'
import type { TagType } from '../../../../display/data-components/value/DisplayTag/DisplayTag.props'

const props = withDefaults(defineProps<RSelectProps>(), {
  type: 'r-select',
  placeholder: '请选择',
  clearable: true,
  filterable: false,
})

const emit = defineEmits<FieldValueUpdateEmits<string | number>>()
const cellProps = computed<RSelectProps>(() => Object.fromEntries(Object.entries(props)
  .filter(([key, value]) => value !== undefined && key !== 'modelValue' && key !== 'value')))

const {
  optionResult: permission,
  fieldCtx,
  handleControlledChange,
} = useOptionFieldState<string | number>({
  props,
  fieldType: 'r-select',
  fallbackValue: '',
  coerce: coercePrimitiveOptionValue,
  member: fieldMemberFromProps(props),
  emitUpdate: value => emitFieldValueUpdate(emit, value),
})
const {options} = permission
const formDisabled = useFormDisabled()
const selectionMember = computed(() => props.dataMember === DataMember.Value && !(props.dataField ?? props.field))
const fieldValue = computed(() => {
  if (!selectionMember.value) return permission.fieldValue.value
  permission.selectedRows.value
  const values = permission.dataSource.value?.getSelectedValues() ?? []
  return values.length === 1 ? coercePrimitiveOptionValue(values[0]) : ''
})
const isCurrentFieldEditable = computed(() => selectionMember.value
  ? props.readonly !== true && !formDisabled.value && !!permission.dataSource.value && !permission.dataSource.value.destroyed
  : permission.isCurrentFieldEditable.value)
const creationEnabled = computed(() => props.allowCreate === true && props.filterable === true && props.presentation !== 'tabs'
  && isCurrentFieldEditable.value
  && !selectionMember.value && !!permission.dataSource.value && !!permission.currentRow.value && permission.fieldName.value !== ''
  && ['string', 'text', 'varchar', 'nvarchar', 'char', 'nchar'].includes(String(permission.boundColumn.value?.type).toLowerCase())
  && permission.optionsReady.value)
// 原生浮层随绑定和选项代次释放；旧浮层事件同时受捕获的原绑定/选项守卫约束。
// 从页签切换到下拉框再切回时，原生控件已经释放，原回调不能接管新控件。
const presentationIntent = computed(() => ({mode: props.presentation}))
const controlIntent = computed(() => {
  void permission.dataSource.value; void permission.currentRow.value; void permission.fieldName.value; void props.optionDataViewKey; void options.value
  void props.filterable
  const presentation = presentationIntent.value
  const binding = permission.captureInteractionGuard(), option = permission.captureOptionsGuard()
  const key = Symbol(), enforce = props.allowCreate === true && !selectionMember.value
  const current = () => presentation === presentationIntent.value && (!enforce || key === controlIntent.value.key)
  return {key, change: async (value: string | number) => {
    if (binding() && option() && current()) await handleChange(value, current)
  }}
})
/** 空串表示清空。其余值必须同时命中可用选项和目标视图内唯一的正式行。 */
function selectionTarget(value: string | number): DataRow | null | undefined {
  if (value === '') return null
  const view = permission.dataSource.value
  if (!view || !options.value.some(option => option.value === value && !option.disabled)) return undefined
  const rows = view.rows.filter(record => view.getPkKey(record) === String(value))
  return rows.length === 1 ? rows[0] : undefined
}
const {handleControlledChange: changeSelection} = useControlledFieldChange<string | number>({
  getValue: () => fieldValue.value,
  emitUpdate: value => emitFieldValueUpdate(emit, value),
  handlerSource: props,
  captureWriteGuard: () => {
    const valid = permission.captureInteractionGuard(), optionsCurrent = permission.captureOptionsGuard()
    return () => valid() && optionsCurrent() && selectionMember.value && isCurrentFieldEditable.value
  },
  syncValue: value => {
    const view = permission.dataSource.value
    if (!view || !selectionMember.value || !isCurrentFieldEditable.value) return
    // 单值控件同时移动当前行，使下游按字段取值的级联获得同一记录。
    const select = (row: DataRow | null) => {view.setSelectedRows(row ? [row] : []); view.setCurrentRow(row)}
    const row = selectionTarget(value)

    if (row !== undefined) select(row)
  },
})
function cellTagType(row: DataRow): TagType | undefined {
  const types = props.valueTagTypes, raw = types && permission.getRowRawValue(row)
  if (!types || raw === undefined || raw === null || raw === '') return undefined
  return types[String(raw)] ?? 'info'
}
function cellTitle(row: DataRow): string | undefined {
  const field = props.cellTitleField, view = permission.dataSource.value
  if (!field || !view || view.fieldAccess(row, field).read !== 'visible') return undefined
  const value = field === permission.fieldName.value ? permission.getRowRawValue(row) : row[field]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined
}
// 标题从当前选项源派生，不依赖关闭后已释放或候选变化前的ElOption缓存。
const selectedLabel = computed(() => options.value.find(option => option.value === fieldValue.value)?.label ?? props.unmatchedText ?? String(fieldValue.value))

async function handleChange(value: string | number, isCurrentControl: () => boolean): Promise<void> {
  if (!isCurrentFieldEditable.value) return
  let isCurrentIntent = () => true
  if (props.presentation === 'tabs' || (!props.allowCreate && !selectionMember.value && value !== '')) {
    isCurrentIntent = () => options.value.some(option => option.value === value && !option.disabled)
    if (!isCurrentIntent()) return
  } else if (props.allowCreate && !selectionMember.value && value !== '') {
    const candidate = options.value.find(option => option.value === value)
    const custom = candidate === undefined
    isCurrentIntent = () => {
      const current = options.value.find(option => option.value === value)
      return custom ? creationEnabled.value && typeof value === 'string' && !!value.trim() && current?.disabled !== true
        : current !== undefined && current.disabled !== true
    }
    if (!isCurrentIntent()) return
  }
  if (selectionMember.value) {
    const target = selectionTarget(value)
    if (target !== undefined) await changeSelection(value, () => isCurrentControl() && selectionTarget(value) === target)
  }
  else await handleControlledChange(value, () => isCurrentControl() && isCurrentIntent())
}
</script>

<style scoped>
.field-select-tabs {width:100%; min-width:0;}
.field-select-tabs :deep(.el-tabs__header) {margin:0;}
.field-select-tabs :deep(.el-tabs__content) {display:none;}
</style>

