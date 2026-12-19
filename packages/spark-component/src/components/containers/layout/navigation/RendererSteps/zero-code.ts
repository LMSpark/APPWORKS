/**
 * @module @spark-appworks/spark-component:components/containers/layout/navigation/RendererSteps/zero-code
 * 职责：封装 RendererSteps（r-steps）的 zero-code 行为层，向配置动作和脚本暴露稳定的组件操作 API。
 * 边界：只编排 container/layout-container 的运行时能力、原生组件引用和事件控制，不声明视觉 props，也不持久化业务数据。
 * AI用途：当动作、脚本或 ClassModel 需要调用 renderer steps 的选择、刷新、编辑、分页或树/表操作时，使用本模块确认 API 语义。
 */
import type { RendererStepsApi } from './types'
import type { ValueRef } from '../../../../shared-types.js'
import type { SparkNode } from '@spark-appworks/spark-data'

/** 步骤切换后发出模型更新事件，参数为当前步骤的字符串或数值标识。 */
type StepsEmit = {
  (event: 'update:modelValue', value: string | number): void}

/** 按步骤名称和序号定位当前步骤，并在切换时通知事件接收方。 */
type RendererStepsZeroCodeOptions = {
    /** 将切换后的步骤名称通知外部双向绑定。 */
emit: StepsEmit
    /** 按显示顺序排列的步骤节点，供索引定位和前后切换。 */
stepConfigs: ValueRef<SparkNode[]>
    /** 当前激活步骤的绑定值，未选定时可为空。 */
activeStepName: ValueRef<string | number | undefined>
    /** 当前步骤在配置列表中的位置，供上一步和下一步计算边界。 */
activeStepIndex: ValueRef<number>
    /** 根据步骤节点和位置解析可用于绑定的步骤名称。 */
getStepName: (step: SparkNode, index: number) => string | number
    /** 激活步骤后通知调用方处理步骤切换。 */
onStepChange: ((value: string | number, step: SparkNode, index: number) => void) | undefined}

export function createRendererStepsZeroCode(options: RendererStepsZeroCodeOptions) {
  function activateStep(index: number): void {
    const step = options.stepConfigs.value[index]
    if (!step) return
    const nextValue = options.getStepName(step, index)
    options.activeStepName.value = nextValue
    options.emit('update:modelValue', nextValue)
    options.onStepChange?.(nextValue, step, index)
  }

  const stepsApi: RendererStepsApi = {
    getActiveStep() {
      return options.activeStepName.value
    },
    getActiveStepIndex() {
      return options.activeStepIndex.value
    },
    setActiveStep(index) {
      activateStep(index)
    },
    nextStep() {
      const next = options.activeStepIndex.value + 1
      if (next < options.stepConfigs.value.length) activateStep(next)
    },
    prevStep() {
      const prev = options.activeStepIndex.value - 1
      if (prev >= 0) activateStep(prev)
    },
    getStepCount() {
      return options.stepConfigs.value.length
    },
    getStepNames() {
      return options.stepConfigs.value.map((step, index) => options.getStepName(step, index))
    },
    isFirstStep() {
      return options.activeStepIndex.value === 0
    },
    isLastStep() {
      return options.activeStepIndex.value >= options.stepConfigs.value.length - 1
    },
  }

  return {
    stepsApi,
    activateStep,
  }
}