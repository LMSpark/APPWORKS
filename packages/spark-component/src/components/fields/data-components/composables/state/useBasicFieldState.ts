/**
 * @module @spark-appworks/spark-component:components/fields/data-components/composables/state/useBasicFieldState
 * 职责：提供 useBasicFieldState（未注册组件类型）相关的组合式状态或行为封装，复用字段值、选项、权限、动作和交互控制逻辑。
 * 边界：只服务 field-level/data-field 的 setup/runtime 组合，不直接声明页面配置，也不替代组件 props。
 * AI用途：需要理解 use basic field state 的响应式状态来源、值转换或事件副作用时，使用本模块定位实际运行规则。
 */
import type { SparkFieldSemanticProps, SparkNodeProps } from '../../../../shared-types.js'
import { useFieldPermission } from '../../../context/useFieldPermission'
import type { FieldMemberRef, FieldPermissionProps } from '../../../context/useFieldPermission'
import type { FieldComposableProps } from '../../../context/field-composable-props'
import { useFieldControlState } from './useFieldControlState'

/**
 * 组合基础字段的绑定、读写约束和单元格展示设置，供字段状态与编辑逻辑共用。
 * @property editOnDblclick 是否允许双击字段进入编辑态。
 */
type BasicFieldProps<TValue> = FieldPermissionProps<TValue> & FieldComposableProps<Pick<SparkNodeProps,
    | 'type' | 'children'
  >> & FieldComposableProps<Pick<SparkFieldSemanticProps,
    | 'width'
    | 'minWidth'
    | 'showOverflowTooltip'
    | 'header'
    | 'resizable'
    | 'titleAlign' | 'valueAlign'
    | 'headerCellClassName' | 'cellClassName'
    | 'titleClassName' | 'valueClassName'
    | 'sortable'
    | 'editOnDblclick'
    | 'saveOnCellExit'
  >>

/** 初始化基础字段的值和显示状态，并指定原始值转换、空值回退和更新通知。 */
type UseBasicFieldStateOptions<TValue> = {
    /** 组件属性集合。 */
props: BasicFieldProps<TValue>
    /** 参与字段状态装配的控件类型。 */
fieldType: string
    /** 取不到可用字段值时提供的缺省值。 */
fallbackValue: TValue
    /** 通知外部绑定采用更新后的字段值。 */
emitUpdate: (value: TValue) => void
    /** 将允许显示的值转为只读文本。 */
formatDisplay?: (value: unknown) => string
    /** 将原始字段值转换为控件需要的值类型。 */
coerce: (rawValue: unknown) => TValue
  /** Explicit conversion at the field write boundary; editing and permissions remain with the same DataView. */
  toSourceValue?: (value: TValue) => unknown
  /** 绑定源字段内 JSON 成员；仅由声明 valuePath 成员语义的组件传入。 */
  member?: () => FieldMemberRef | undefined}

export function useBasicFieldState<TValue>(options: UseBasicFieldStateOptions<TValue>) {
  const permission = useFieldPermission<TValue>({
    props: options.props,
    type: options.fieldType,
    fallbackValue: options.fallbackValue,
    coerce: options.coerce,
    ...(options.member !== undefined ? {member: options.member} : {}),
    ...(options.toSourceValue !== undefined ? {toSourceValue: options.toSourceValue} : {}),
    ...(options.formatDisplay !== undefined ? { formatDisplay: options.formatDisplay } : {}),
  })

  const { fieldCtx, handleControlledChange } = useFieldControlState<TValue>({
    props: options.props,
    fieldType: options.fieldType,
    state: permission,
    emitUpdate: value => options.emitUpdate(value),
  })

  return {
    permission,
    fieldCtx,
    handleControlledChange,
  }
}
