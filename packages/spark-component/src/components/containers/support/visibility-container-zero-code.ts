/**
 * @module @spark-appworks/spark-component:components/containers/support/visibility-container-zero-code
 * 职责：向显隐容器提供打开、关闭和切换操作，并连接显隐事件。
 * 边界：值变更由容器提交，过渡完成另行通知。
 * AI用途：区分发起开关操作与收到动画完成回调。
 */
import type { ValueRef } from '../../shared-types.js'
import type { VisibilityContainerApi } from './crud/base-container-api.js'

/** 将可见状态与显隐操作关联，分别处理打开、关闭及过渡完成事件。 */
export type VisibilityContainerZeroCodeOptions = {
    /** 面板当前的可见状态，供打开、关闭和切换动作读取。 */
visibleValue: ValueRef<boolean>
    /** 将目标可见状态交给容器的值绑定处理。 */
commitVisibleValue: (value: boolean) => void
    /** 面板开始打开时通知调用方。 */
onOpen: (() => void) | undefined
    /** 面板开始关闭时通知调用方。 */
onClose: (() => void) | undefined
    /** 面板完成打开后触发的回调。 */
onOpened: (() => void) | undefined
    /** 面板完成关闭后触发的回调。 */
onClosed: (() => void) | undefined
}

export function createVisibilityContainerZeroCode(options: VisibilityContainerZeroCodeOptions) {
  const api: VisibilityContainerApi = {
    open() {
      options.commitVisibleValue(true)
    },
    close() {
      options.commitVisibleValue(false)
    },
    isVisible() {
      return options.visibleValue.value
    },
    toggle() {
      options.commitVisibleValue(!options.visibleValue.value)
    },
  }

  return {
    api,
    handleModelUpdate(value: boolean) {
      options.commitVisibleValue(value)
    },
    handleOpen() {
      options.onOpen?.()
    },
    handleClose() {
      options.onClose?.()
    },
    handleOpened() {
      options.onOpened?.()
    },
    handleClosed() {
      options.onClosed?.()
    },
  }
}
