/**
 * @module @spark-appworks/spark-component:components/fields/data-components/composables/value/useControlledFieldChange
 * 职责：提供 useControlledFieldChange（未注册组件类型）相关的组合式状态或行为封装，复用字段值、选项、权限、动作和交互控制逻辑。
 * 边界：只服务 field-level/data-field 的 setup/runtime 组合，不直接声明页面配置，也不替代组件 props。
 * AI用途：需要理解 use controlled field change 的响应式状态来源、值转换或事件副作用时，使用本模块定位实际运行规则。
 */
import { useEventDefaults } from '../../../../containers/support/index.js'

/** 向父组件发出字段模型更新的函数，携带约定类型的新值。 */
export type FieldValueUpdateEmitter<TValue> = {
  (event: 'update:modelValue', value: TValue): void}

/** 字段组件声明的模型更新事件及单个值参数，供 Vue 校验事件签名。 */
export type FieldValueUpdateEmits<TValue> = {
    /** 模型值更新事件的参数列表，只传本次提交给外部绑定的新值。 */
'update:modelValue': [value: TValue]}

export function emitFieldValueUpdate<TValue>(
  emit: FieldValueUpdateEmitter<TValue>,
  value: TValue,
): void {
  emit('update:modelValue', value)
}

/** 在受控字段变化时读取旧值、检查写入条件、同步新值，并可在默认行为后通知调用方。 */
type UseControlledFieldChangeOptions<TValue> = {
  /** 等待业务回调后，核对视图、行指针与字段是否仍属于本次交互。 */
  captureWriteGuard?: () => () => boolean
    /** 修改前读取原值供变更回调比较。 */
getValue: () => TValue
    /** 把新值发送到外部绑定。 */
emitUpdate: (value: TValue) => void
    /** 将已接受的输入同步至当前字段。 */
syncValue: (value: TValue) => void
    /** 默认处理完成后接收新值和旧值，可异步执行。 */
afterDefault?: (nextValue: TValue, previousValue: TValue) => void | Promise<void>
    /** 定位字段变更处理器的来源，缺省为空配置。 */
handlerSource?: Readonly<Record<string, unknown>>}

/**
 * 字段变更的统一 A/B/C 包装层。
 *
 * 对外保留字段语义（nextValue / previousValue / control），
 * 内部统一委托给 useEventDefaults，避免各字段组件重复拼装 change 分发逻辑。
 */
/**
 * @param options 字段值、事件分发及原始 DataView 写权限守卫。
 * @returns 在最终字段同步前同时校验绑定身份和可选的异步动作意图。
 */
export function useControlledFieldChange<TValue>(options: UseControlledFieldChangeOptions<TValue>) {
  // 每个控件独立排序。新操作通过入口检查后即取代旧操作，业务取消也不恢复旧默认写入。
  let revision = 0
  /** @param nextValue 新字段值；@param isCurrentIntent 取消/新动作时失效的操作守卫。 */
  async function handleControlledChange(nextValue: TValue, isCurrentIntent: () => boolean = () => true): Promise<boolean> {
    const valid = options.captureWriteGuard?.() ?? (() => true)
    // 业务回调也能触发页面动作，分派前和异步返回后分别核对。
    if (!valid() || !isCurrentIntent()) return false
    const intent = ++revision
    const previousValue = options.getValue()
    let applied = false
    const {dispatch} = useEventDefaults<{change: [nextValue: TValue, previousValue: TValue]}>({
      change: {systemDefault: async (next, previous) => {
        if (intent !== revision || !valid() || !isCurrentIntent()) return
        options.syncValue(next)
        options.emitUpdate(next)
        applied = true
        await options.afterDefault?.(next, previous)
      }},
    }, options.handlerSource ?? {})
    await dispatch('change', nextValue, previousValue)
    return applied
  }
  return {handleControlledChange}
}
