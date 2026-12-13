/**
 * @module @spark-appworks/spark-component:components/fields/options/useFieldOptions
 * 职责：维护 @spark-appworks/spark-component 中 components/fields/options/useFieldOptions 的字段选项解析合同。
 * 边界：只覆盖当前模块职责，不把相邻包、运行时副作用或业务配置混入同一语义入口。
 * AI用途：需要定位 components/fields/options/useFieldOptions 的声明、导出和使用边界时，从本模块开始。
 */
import { computed, shallowRef, watch } from 'vue'
import type { ComputedRef } from 'vue'
import type { SparkOptionFieldProps } from '../../shared-types.js'
import { PAGE_RUNTIME, useSparkConsume } from '../../internal'
import { DataMember, DataViewSelectionValue, RequestState, resolveDataViewMember } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { useFieldCascadeOptions } from './useFieldCascadeOptions'
import {useActiveFieldRow} from '../context/row/useActiveFieldRow'
import { useFieldPermission } from '../context/useFieldPermission'
import type { FieldMemberRef, FieldPermissionProps } from '../context/useFieldPermission'
import type { FieldComposableProps } from '../context/field-composable-props'
import { buildOptionSourceFromView } from './option-source.js'
import { useDataViewEventBridge } from '../../containers/runtime/useDataViewEventBridge'
import {
  flattenOptions,
  normalizeMultiValue,
  normalizeOption,
  resolveOptionLabel,
  type FieldOption,
} from './option-normalization.js'

export type { FieldOption } from './option-normalization.js'

/** Field Transfer Option 的语义模型。 */
export type FieldTransferOption = {
    /** 定位键。 */
key: string | number
    /** 展示标签。 */
label: string
    /** 是否禁用。 */
disabled?: boolean}

/** Field Option Props 的属性契约。 */
type FieldOptionProps = FieldComposableProps<Pick<
  SparkOptionFieldProps,
  'field' | 'dataViewKey' | 'dataMember' | 'dataField' | 'options'
  | 'optionLabelField'
  | 'optionLabelFields'
  | 'optionLabelJoiner'
  | 'optionValueField'
  | 'optionDisabledField'
  | 'optionChildrenField'
  | 'optionDataViewKey'
  | 'optionDataMember'
  | 'optionDataField'
  | 'unmatchedText'
  | 'valueSeparator'
  | 'valueMode'
>> & {
  multiple?: boolean | undefined
  /** r-select 显式启用的平面选项值修剪。 */
  optionValueTrim?: boolean
  optionNumericText?: boolean
  valuePath?: Array<string | number>
}

/** Use Field Options Return 的语义模型。 */
type UseFieldOptionsReturn = {
    /** 调用配置项。 */
options: ComputedRef<FieldOption[]>
    /** flat Options 配置项。 */
flatOptions: ComputedRef<FieldOption[]>
    /** normalize Option Values 回调。 */
normalizeOptionValues: (value: unknown) => Array<string | number | boolean>
    /** find Option Label 回调。 */
findOptionLabel: (value: unknown) => string
    /** find Option Labels 回调。 */
findOptionLabels: (value: unknown) => string[]
    /** format Option Value 回调。 */
formatOptionValue: (value: unknown) => string
    /** format Cascader Value 回调。 */
formatCascaderValue: (value: unknown) => string
    /** transfer Data 字段。 */
transferData: ComputedRef<FieldTransferOption[]>
  optionError: ComputedRef<string | undefined>
  optionsAvailable: ComputedRef<boolean>
  /** 选项已可用且远端命名视图完成查询；本地静态来源不要求请求。用于显式自定义文本输入，不改变原候选选择合同。 */
  optionsReady: ComputedRef<boolean>
  /** 捕获当前选项绑定与直接查询代次；异步默认写回前再次核对，不能提交旧查询的选择。 */
  captureOptionsGuard: () => () => boolean
  toControlValue: (value: unknown, multiple: boolean) => unknown
  toSourceValue: (value: unknown) => unknown
}

/** Use Option Field Options 的调用配置。 */
type UseOptionFieldOptions<TValue> = {
    /** 组件属性集合。 */
props: FieldOptionProps & FieldPermissionProps<TValue>
    /** 类型标识。 */
type: string
    /** fallback Value 字段。 */
fallbackValue: TValue
    /** coerce 回调。 */
coerce: (rawValue: unknown) => TValue
    /** format Display 回调。 */
formatDisplay?: (value: unknown, helpers: UseFieldOptionsReturn) => string
  /** 绑定源字段内 JSON 成员；记录选择模式不适用。 */
  member?: () => FieldMemberRef | undefined}

const NUMERIC_COLUMN_TYPES = new Set(['number', 'int', 'integer', 'tinyint', 'smallint', 'bigint', 'decimal', 'float', 'double'])
const TEXT_COLUMN_TYPES = new Set(['string', 'text', 'varchar', 'nvarchar', 'char', 'nchar'])

export function useFieldOptions(props: FieldOptionProps, binding = useActiveFieldRow(props)): UseFieldOptionsReturn {
  const cascade = useFieldCascadeOptions(binding)
  // 字典等候选常以文本编码存储；数值列的单值按数值匹配候选并写回数值，不改候选来源。
  const boundColumnType = computed(() => {
    const name = binding.fieldName.value
    const type = name ? binding.dataSource.value?.columns.find(column => column.name === name)?.type : undefined
    return typeof type === 'string' ? type.toLowerCase() : undefined
  })
  const numericBoundColumn = computed(() => boundColumnType.value !== undefined && NUMERIC_COLUMN_TYPES.has(boundColumnType.value))
  const resolvedOptionDataViewKey = computed(() => props.optionDataViewKey)
  const resolvedOptionDataMember = computed(() => props.optionDataMember ?? DataMember.Rows)
  const { sparkConsume } = useSparkConsume()
  const runtime = sparkConsume(PAGE_RUNTIME)

  const optionDataView = computed(() => {
    cascade.configuration.value
    const key = resolvedOptionDataViewKey.value
    const spec = cascade.definition.value
    if (spec) {
      const view = cascade.view.value
      if (!view) throw new Error('FIELD_CASCADE_OPTIONS: 选项视图不存在')
      if ((key !== undefined && runtime?.resolveView(key) !== view)
        || resolvedOptionDataMember.value !== DataMember.Rows || props.optionDataField !== undefined
        || (props.optionValueField !== undefined && props.optionValueField !== view.valueField)
        || (props.optionLabelField !== undefined && props.optionLabelField !== view.labelField)
        || (props.valueSeparator !== undefined && props.valueSeparator !== view.selectionDelimiter)) {
        throw new Error('FIELD_CASCADE_OPTIONS: 组件选项配置与数据空间定义冲突')
      }
      return view
    }
    if (key === undefined) return null
    if (!runtime) throw new Error('PAGE_RUNTIME_MISSING')
    const view = runtime.resolveView(key)
    if (!view) throw new Error(`DATA_VIEW_MISSING: ${key}`)
    return view
  })

  const optionRevision = shallowRef(0), optionIntentRevision = shallowRef(0)
  const refreshOptions = () => {optionRevision.value++}
  const invalidateOptions = () => {optionIntentRevision.value++;refreshOptions()}
  const refreshPointer = () => {if(resolvedOptionDataMember.value===DataMember.Rows)refreshOptions();else invalidateOptions()}
  watch([() => props.optionValueTrim, () => props.optionNumericText, () => props.optionValueField, () => props.optionChildrenField],
    ([active, numeric], [previous, previousNumeric]) => {if (active || previous || numeric || previousNumeric) invalidateOptions()}, {flush: 'sync'})
  watch([() => Array.isArray(props.optionLabelFields) ? props.optionLabelFields.join('\u0000') : props.optionLabelFields,
    () => props.optionLabelJoiner], invalidateOptions, {flush: 'sync'})
  // Pre-flush lets the parent unmount stale fields before a removed option view is resolved.
  watch(() => props.optionValueTrim ? optionDataView.value : undefined,
    (view, previous) => {if (view !== previous) invalidateOptions()})
  useDataViewEventBridge({resolvedView: optionDataView, onRowsChanged: invalidateOptions, onCleared: invalidateOptions,
    onRequestStateChanged: invalidateOptions, onConfigChanged: invalidateOptions,
    onCurrentRowChanged: refreshPointer, onSelectedRowsChanged: refreshPointer, onEditingChanged: refreshOptions})

  const optionConfig = computed(() => {
    optionRevision.value
    cascade.configuration.value
    const view = optionDataView.value
    return {labelField: view?.labelField, valueField: view?.valueField, primaryKey: view?.primaryKey,
      treeConfig: view?.treeConfig, selectionDelimiter: view?.selectionDelimiter}
  })
  const optionLabelField = computed(() =>
    props.optionLabelField
    ?? optionConfig.value.labelField
    ?? optionConfig.value.treeConfig?.textField
    ?? 'label'
  )
  const optionValueField = computed(() =>
    props.optionValueField
    ?? (typeof optionConfig.value.valueField === 'string' ? optionConfig.value.valueField : undefined)
    ?? optionConfig.value.primaryKey
    ?? optionConfig.value.treeConfig?.idField
    ?? 'value'
  )
  const optionDisabledField = computed(() => props.optionDisabledField ?? 'disabled')
  const optionChildrenField = computed(() => props.optionChildrenField ?? 'children')
  const valueSeparator = computed(() => props.valueSeparator ?? optionConfig.value.selectionDelimiter ?? ',')

  // 原投影/执行域可能已失效；显示与选人同样复核查询证明，异常作为字段诊断而非渲染异常。
  const optionResultError = computed(() => {
    optionRevision.value
    const view = optionDataView.value
    if (!view || view.destroyed) return undefined
    try {void view.countReported; return undefined}
    catch (error) {return error instanceof Error ? error.message : '原选项查询已失效'}
  })
  const trimmedOptionSource = computed(() => {
    if (props.optionValueTrim !== true) return undefined
    const view = optionDataView.value
    if (!view || cascade.definition.value || resolvedOptionDataMember.value !== DataMember.Rows
      || !props.optionValueField?.trim() || view.treeConfig
      || (props.dataMember === DataMember.Value && !(props.dataField ?? props.field))) {
      throw new Error('FIELD_OPTION_VALUE: 修剪选项值需要直接绑定平面视图和明确的字段值')
    }
    optionRevision.value
    if (view.destroyed || optionResultError.value !== undefined || [RequestState.Preparing, RequestState.Loading, RequestState.Failed].includes(view.requestState)) return undefined
    return buildOptionSourceFromView(view, {
      labelField: optionLabelField.value, valueField: optionValueField.value, childrenField: optionChildrenField.value,
      trimValue: true, ...(props.optionLabelFields ? {labelFields: props.optionLabelFields} : {}),
      ...(props.optionLabelJoiner === undefined ? {} : {labelJoiner: props.optionLabelJoiner}),
    })
  })
  const trimmedOptionError = computed(() => {
    const rows = trimmedOptionSource.value
    if (!rows) return undefined
    const seen = new Set<string>()
    for (const row of rows) {
      if (!isRecord(row) || Array.isArray(row[optionChildrenField.value])) return '选项值修剪不支持层级数据'
      const value = row[optionValueField.value]
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return '选项值必须是标量'
      const key = String(value)
      if (seen.has(key)) return '选项值去空白后不唯一，请检查数据'
      seen.add(key)
    }
    return undefined
  })

  const baseOptionsAvailable = computed(() => {
    optionRevision.value
    if(cascade.definition.value)return cascade.bound.value&&cascade.state.value.status==='ready'
    const view=optionDataView.value
    return !view||(!view.destroyed&&!view.loadingError
      &&![RequestState.Preparing,RequestState.Loading,RequestState.Failed].includes(view.requestState)
      &&optionResultError.value===undefined&&trimmedOptionError.value===undefined)
  })
  const rawOptions = computed<FieldOption[]>(() => {
    optionRevision.value
    const view = optionDataView.value
    const trimmed = trimmedOptionSource.value
    if (props.optionLabelJoiner !== undefined && !props.optionLabelFields) {
      throw new Error('FIELD_OPTION_LABEL: 标题连接符需要标题字段列表')
    }
    if (props.optionLabelFields && (!view || cascade.definition.value || resolvedOptionDataMember.value !== DataMember.Rows)) {
      throw new Error('FIELD_OPTION_LABEL: 多标题字段需要直接绑定DataView.rows')
    }
    if (view) {
      if(!baseOptionsAvailable.value)return []
      const source = cascade.definition.value
        ? buildOptionSourceFromView(view, {labelField: optionLabelField.value, valueField: optionValueField.value, childrenField: optionChildrenField.value,
            rows: cascade.bound.value && cascade.state.value.status === 'ready' ? cascade.state.value.options : []})
        : trimmed ?? (resolvedOptionDataMember.value === DataMember.Rows
        ? buildOptionSourceFromView(
            view,
            {labelField: optionLabelField.value, valueField: optionValueField.value, childrenField: optionChildrenField.value,
              ...(props.optionLabelFields ? {labelFields:props.optionLabelFields} : {}),
              ...(props.optionLabelJoiner === undefined ? {} : {labelJoiner:props.optionLabelJoiner})},
          )
        : resolveDataViewMember({
            dataViewKey: `${view.tableName}@${view.viewId}`,
            dataMember: resolvedOptionDataMember.value,
            dataField: props.optionDataField,
          }, view.dataSet))

      const rows = Array.isArray(source) ? source : []
      const optionFields = {
        labelField: optionLabelField.value,
        valueField: optionValueField.value,
        childrenField: optionChildrenField.value,
        disabledField: optionDisabledField.value,
      }
      const valueFields = view.valueField ?? view.primaryKey
      function encodeSelectionRow(row: unknown): unknown {
        if (!isRecord(row)) return row
        const token = DataViewSelectionValue.token(row, valueFields)
        if (token === undefined) throw new Error('FIELD_CASCADE_VALUE: 选项缺少序列化值')
        const children = row[optionFields.childrenField] ?? row['children'] ?? row['items'] ?? row['nodes']
        return {...row, [optionFields.valueField]: token,
          ...(Array.isArray(children) ? {[optionFields.childrenField]: children.map(encodeSelectionRow)} : {})}
      }
      const encode = cascade.definition.value !== undefined
        && (cascade.definition.value.valueFormat === 'selection-string' || Array.isArray(view.valueField))
      return rows
        .map(row => normalizeOption(encode ? encodeSelectionRow(row) : row, optionFields))
        .filter((item): item is FieldOption => item !== null)
    }
    const source = props.options ?? []
    if (!Array.isArray(source)) return []
    const optionFields = {
      labelField: optionLabelField.value,
      valueField: optionValueField.value,
      childrenField: optionChildrenField.value,
      disabledField: optionDisabledField.value,
    }
    return source
      .map(item => normalizeOption(item, optionFields))
      .filter((item): item is FieldOption => item !== null)
  })

  const numericTextOptionError = computed(() => {
    if (props.optionNumericText !== true) return undefined
    if (cascade.definition.value || props.multiple || props.valuePath !== undefined
      || (props.dataMember === DataMember.Value && !(props.dataField ?? props.field))
      || boundColumnType.value === undefined || !TEXT_COLUMN_TYPES.has(boundColumnType.value)) {
      throw new Error('FIELD_OPTION_VALUE: 数字文本匹配仅支持非级联的单值文本字段')
    }
    const seen = new Set<string>()
    for (const option of flattenOptions(rawOptions.value)) {
      if (typeof option.value !== 'string' && (typeof option.value !== 'number' || !Number.isFinite(option.value))) continue
      const key = String(option.value)
      if (seen.has(key)) return '数字文本候选编码不唯一，请检查数据'
      seen.add(key)
    }
    return undefined
  })
  const options = computed(() => numericTextOptionError.value === undefined ? rawOptions.value : [])
  const flatOptions = computed(() => flattenOptions(options.value))

  function optionLabel(value: unknown): string | undefined {
    // 明确不拆分的视图引用保留原值类型，避免文本编号与同号数字串用姓名。
    const native = props.valueSeparator === '' && Boolean(props.optionDataViewKey) && props.optionNumericText !== true
    return resolveOptionLabel(flatOptions.value, value, native ? 'native' : 'text')
  }

  function findOptionLabel(value: unknown): string {
    return optionLabel(value) ?? String(value ?? '')
  }

  function normalizeOptionValues(value: unknown): Array<string | number | boolean> {
    if (cascade.definition.value?.valueFormat === 'native') {
      return normalizeMultiValue(Array.isArray(value) ? value : value === null || value === undefined ? [] : [value], valueSeparator.value)
    }
    return normalizeMultiValue(value, valueSeparator.value)
  }

  const optionsAvailable = computed(() => {
    return baseOptionsAvailable.value && numericTextOptionError.value === undefined
  })
  const optionError = computed(() => {
    optionRevision.value
    if(cascade.definition.value)return cascade.state.value.error
    const view=optionDataView.value
    return (view&&!view.destroyed?(view.loadingError?.message ?? optionResultError.value ?? trimmedOptionError.value):undefined)
      ?? numericTextOptionError.value
  })
  const optionsReady = computed(() => {
    optionRevision.value
    if (!optionsAvailable.value) return false
    if (cascade.definition.value) return true
    const view = optionDataView.value
    return !view || view.dataTable?.resourceType === 'static-data' || view.requestState === RequestState.Loaded
  })
  function captureOptionsGuard():()=>boolean {
    const isAvailable=()=>optionsAvailable.value
    const available=isAvailable(),view=optionDataView.value,spec=cascade.definition.value,epoch=optionIntentRevision.value
    const target = binding.dataSource.value, source = view?.dataSet
    return()=>{try{
      // Query metadata rechecks the original result identity, including projection-source guards.
      // A source may expire without emitting an event on this bound option view.
      // 已展示的选项与弹窗结果都可能晚于调用失效。来源、目标分别复核，不能借用新绑定。
      if (target !== binding.dataSource.value || target?.destroyed || view?.destroyed || source !== view?.dataSet) return false
      target?.dataSet?.formalQueryGuard?.()
      if (source !== target?.dataSet) source?.formalQueryGuard?.()
      if (spec && target?.dataSet?.getFieldCascadeState({
        tableName: spec.tableName, viewId: spec.viewId, field: spec.targetField,
      }).status !== 'ready') return false
      if (view) view.countReported
      return available&&isAvailable()&&cascade.definition.value===spec&&optionDataView.value===view
      &&(spec!==undefined||epoch===optionIntentRevision.value)}catch{return false}}
  }

  function toControlValue(value: unknown, multiple: boolean): unknown {
    if (props.optionNumericText === true) {
      if (multiple) throw new Error('FIELD_OPTION_VALUE: 数字文本匹配仅支持非级联的单值文本字段')
      if (typeof value === 'number' && Number.isFinite(value)) {
        const matches = flatOptions.value.filter(option =>
          (typeof option.value === 'number' || typeof option.value === 'string') && String(option.value) === String(value))
        return matches[0]?.value ?? value
      }
    }
    if (!cascade.definition.value && multiple && props.valueMode !== undefined) {
      if(Array.isArray(value))return value
      const values=typeof value==='string'?DataViewSelectionValue.split(value,valueSeparator.value):normalizeOptionValues(value)
      return values.map(token=>{
        const matches=flatOptions.value.filter(option=>String(option.value)===String(token))
        if(matches.length>1)throw Error('FIELD_OPTION_VALUE: 分隔字符串候选编码不唯一')
        return matches[0]?.value??token
      })
    }
    if (!cascade.definition.value && !multiple && numericBoundColumn.value && typeof value === 'number') {
      const matches = flatOptions.value.filter(option => typeof option.value === 'string' && option.value.trim() !== '' && Number(option.value) === value)
      if (matches.length > 1) throw Error('FIELD_OPTION_VALUE: 数值字段的候选编码不唯一')
      return matches[0]?.value ?? value
    }
    if (cascade.definition.value?.valueFormat !== 'selection-string') return value
    if (value !== null && value !== undefined && typeof value !== 'string') throw new Error('FIELD_CASCADE_VALUE: 选中字符串格式不匹配')
    const tokens = DataViewSelectionValue.split(value, valueSeparator.value)
    return multiple ? tokens : (tokens[0] ?? '')
  }

  function toSourceValue(value: unknown): unknown {
    if(!optionsAvailable.value)throw new Error(cascade.definition.value?'FIELD_CASCADE_VALUE: 当前选项尚不可用':'FIELD_OPTION_VALUE: 当前选项尚不可用')
    if (props.optionNumericText === true && typeof value === 'number' && Number.isFinite(value)) return String(value)
    if (!cascade.definition.value) {
      const current=binding.activeRow.value?.[binding.fieldName.value]
      if(Array.isArray(value)&&(props.valueMode==='separated-string'||props.valueMode==='auto'&&typeof current==='string')) {
        if(valueSeparator.value===''&&value.length>1)throw Error('FIELD_OPTION_VALUE: 空分隔符不能表达多个选项')
        return DataViewSelectionValue.join(value.map(item=>{
          if(typeof item!=='string'&&typeof item!=='number'&&typeof item!=='boolean')throw Error('FIELD_OPTION_VALUE: 分隔字符串只接受标量选项值')
          return String(item)
        }),valueSeparator.value)
      }
      if (numericBoundColumn.value && typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
      return value
    }
    if (cascade.definition.value.valueFormat !== 'selection-string') return value
    const values: unknown[] = Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]
    const tokens = values.map(item => {
      if (typeof item !== 'string' && typeof item !== 'number' && typeof item !== 'boolean') {
        throw new Error('FIELD_CASCADE_VALUE: 选中字符串只接受标量选项值')
      }
      return String(item)
    })
    return DataViewSelectionValue.join(tokens, valueSeparator.value)
  }

  function findOptionLabels(value: unknown): string[] {
    return normalizeOptionValues(value).map(findOptionLabel)
  }

  function formatOptionValue(value: unknown): string {
    const values = normalizeOptionValues(value)
    if (values.length === 0) return ''
    const unmatched = props.unmatchedText
    if (unmatched === undefined) return values.map(findOptionLabel).join(' / ')
    if (!optionsReady.value) return ''
    return values.map(item => optionLabel(item) ?? unmatched).join(' / ')
  }

  function formatCascaderValue(value: unknown): string {
    if (!Array.isArray(value) || value.length === 0) return ''

    if (value.every(item => Array.isArray(item))) {
      return value
        .map((item) => formatCascaderValue(item))
        .filter(Boolean)
        .join(' ; ')
    }

    return value
      .map(item => findOptionLabel(item))
      .filter(Boolean)
      .join(' / ')
  }

  function toTransferData(): FieldTransferOption[] {
    return flatOptions.value.map(option => {
      const transferOption: FieldTransferOption = {
        key: typeof option.value === 'boolean' ? String(option.value) : option.value,
        label: option.label,
      }
      if (option.disabled === true) {
        transferOption.disabled = true
      }
      return transferOption
    })
  }

  const transferData = computed(() => toTransferData())

  return {
    options,
    flatOptions,
    normalizeOptionValues,
    findOptionLabel,
    findOptionLabels,
    formatOptionValue,
    formatCascaderValue,
    transferData,
    optionError,
    optionsAvailable,
    optionsReady,
    captureOptionsGuard,
    toControlValue,
    toSourceValue,
  }
}

export function useOptionField<TValue>(options: UseOptionFieldOptions<TValue>) {
  const binding = useActiveFieldRow(options.props)
  const optionHelpers = useFieldOptions(options.props, binding)
  const permissionHelpers = useFieldPermission<TValue>({
    binding,
    props: options.props,
    type: options.type,
    fallbackValue: options.fallbackValue,
    coerce: value => options.coerce(optionHelpers.toControlValue(value,
      Array.isArray(options.fallbackValue) || options.props.multiple === true)),
    toSourceValue: optionHelpers.toSourceValue,
    ...(options.member !== undefined ? {member: options.member} : {}),
    formatDisplay: (value: unknown) => options.formatDisplay
      ? options.formatDisplay(value, optionHelpers)
      : optionHelpers.formatOptionValue(value),
  })

  return {
    ...optionHelpers,
    ...permissionHelpers,
    isCurrentFieldEditable: computed(() => permissionHelpers.isCurrentFieldEditable.value && optionHelpers.optionsAvailable.value),
    captureWriteGuard:()=>{const permissionGuard=permissionHelpers.captureWriteGuard(),optionGuard=optionHelpers.captureOptionsGuard();return()=>permissionGuard()&&optionGuard()},
  }
}
