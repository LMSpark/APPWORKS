/**
 * @module @spark-appworks/spark-component:components/containers/layout/state
 * 职责：支撑 state（未注册组件类型）在 container/layout-container 中的运行时协作，补齐配置、状态或渲染器之间的连接逻辑。
 * 边界：只覆盖当前组件目录 containers/layout 的局部能力，不定义全局页面模型，也不越级操作业务数据源。
 * AI用途：需要判断 state 的组件分层、辅助类型或内部接线时，用本模块作为局部语义入口。
 */
import { computed, getCurrentInstance, onBeforeUnmount, shallowRef, watch, type ShallowRef } from 'vue'
import type { ValueRef } from '../../shared-types.js'

export function useMirroredValue<T>(source: ValueRef<T>): ShallowRef<T> {
  const state = shallowRef<T>(source.value)
  watch(() => source.value, value => {
    state.value = value
  }, { immediate: true })
  return state
}

export function useDefaultedSelection<TItem, TValue>(options: {
  value: ValueRef<TValue | undefined>
  items: ValueRef<TItem[]>
  getValue: (item: TItem, index: number) => TValue
}): ShallowRef<TValue | undefined> {
  const state = shallowRef<TValue | undefined>(options.value.value)

  watch(() => options.value.value, value => {
    state.value = value
  }, { immediate: true })

  watch(() => options.items.value, items => {
    if (state.value !== undefined) return
    for (const firstItem of items) {
      state.value = options.getValue(firstItem, 0)
      return
    }
  }, { immediate: true })

  return state
}

/** 在外部值与组件状态间同步数据，可指定空值回退、规范化、判等和防抖方式。 */
export type UnifiedValueBridgeOptions<TValue> = {
    /** 当前值。 */
value: ValueRef<TValue | undefined>
    /** 未提供自定义归一化函数且输入为空时采用的值。 */
fallbackValue: TValue
    /** 向外发送值变更的防抖间隔，单位毫秒，非正值即时发送。 */
debounceMs?: number
    /** 将外部输入和缺省值转换为内部使用的值。 */
normalize?: (value: TValue | undefined) => TValue
    /** 判断两次值是否相同，默认采用 Object.is。 */
equals?: (a: TValue, b: TValue) => boolean
    /** 接收去重及防抖处理后的值变更通知。 */
emitValue?: (value: TValue) => void}

/** 控制本次值更新是否同时向外发送变化事件。 */
type CommitValueOptions = {
    /** 设为 false 时仅同步内部值，避免再次通知外部。 */
emit?: boolean}

export function useUnifiedValueBridge<TValue>(options: UnifiedValueBridgeOptions<TValue>): {
  state: ShallowRef<TValue>
  commitValue: (value: TValue, options?: CommitValueOptions) => void
  flushPendingEmit: () => void
} {
  /* eslint-disable @typescript-eslint/no-unsafe-assignment,@typescript-eslint/no-unsafe-argument */
   
  const normalize: (value: TValue | undefined) => TValue = (value: TValue | undefined): TValue => {
    if (options.normalize) {
      return options.normalize(value)
    }
    return value ?? options.fallbackValue
  }
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const isEqual: (a: TValue, b: TValue) => boolean = options.equals || Object.is
  const debounceMs = Math.max(0, options.debounceMs ?? 0)

  function readIncomingValue(): TValue {
    return normalize(options.value.value)
  }

  const state = shallowRef<TValue>(readIncomingValue())
  let emitTimer: ReturnType<typeof setTimeout> | null = null
   
  let pendingEmittedValue: TValue | undefined = undefined
  let hasLastEmittedValue = false
  let lastEmittedValue = state.value

  watch(
    () => options.value.value,
    () => {
      const incoming = readIncomingValue()
      // An owner-controlled transition starts a new cycle for the same future user action.
      if (hasLastEmittedValue && !isEqual(lastEmittedValue, incoming)) hasLastEmittedValue = false
      state.value = incoming
    },
    { immediate: true }
  )

  function emitOnce(value: TValue): void {
     
    if (hasLastEmittedValue && isEqual(lastEmittedValue, value)) return

    options.emitValue?.(value)
    lastEmittedValue = value
    hasLastEmittedValue = true
  }

  function clearPendingEmitTimer(): void {
    if (emitTimer === null) return
    clearTimeout(emitTimer)
    emitTimer = null
  }

  function flushPendingEmit(): void {
    if (pendingEmittedValue === undefined) return
     
    const value = pendingEmittedValue
    pendingEmittedValue = undefined
    clearPendingEmitTimer()
    emitOnce(value)
  }

  function scheduleEmit(value: TValue): void {
    if (debounceMs <= 0) {
      emitOnce(value)
      return
    }
    pendingEmittedValue = value
    clearPendingEmitTimer()
    emitTimer = setTimeout(() => {
      flushPendingEmit()
    }, debounceMs)
  }

  function commitValue(value: TValue, commitOptions?: CommitValueOptions): void {
    state.value = value
    if (commitOptions?.emit === false) return
    scheduleEmit(value)
  }

  onBeforeUnmount(() => {
    clearPendingEmitTimer()
  })

  /* eslint-enable @typescript-eslint/no-unsafe-assignment,@typescript-eslint/no-unsafe-argument */
  return {
    state,
    commitValue,
    flushPendingEmit,
  }
}

/** 浮层可见状态与关闭约束。关闭被禁用时，用户操作不能向宿主提交关闭值。 */
type OverlayVisibilityProps = Readonly<{
  /** 调用方控制弹层是否显示的绑定值。 */
  modelValue?: boolean | undefined
  /** 控制弹层可见性的兼容输入。 */
  value?: boolean | undefined
  /** 为真时限制用户主动关闭弹层。 */
  closeDisabled?: boolean | undefined
}>

/** Dialog 与 Drawer 从本次组件输入读取显隐值，统一保护插槽、容器 API 与原生关闭入口。 */
export function useOverlayVisibility(props: OverlayVisibilityProps, emitValue: (value: boolean) => void) {
  const instance = getCurrentInstance()
  const source = computed(() => {
    const raw = instance?.vnode.props
    const controlled = raw && (Object.hasOwn(raw, 'modelValue') || Object.hasOwn(raw, 'model-value'))
    return controlled ? props.modelValue : props.value
  })
  const {state: visibleValue, commitValue} = useUnifiedValueBridge<boolean>({
    value: source, fallbackValue: false, normalize: value => value ?? false, emitValue,
  })
  const scopedVisibleValue = computed(() => source.value ?? visibleValue.value)
  function commitAllowedVisibility(value: boolean): void {
    if (value || props.closeDisabled !== true) commitValue(value)
  }
  function beforeClose(done: () => void): void {
    if (props.closeDisabled !== true) done()
  }
  return {visibleValue, scopedVisibleValue, commitAllowedVisibility, beforeClose}
}
