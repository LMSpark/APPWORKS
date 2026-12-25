/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayMessageBox/show-display-message-box
 * 职责：由标准消息框组件持有 Element Plus 确认、提示和输入实现，供页面服务默认路径调用。
 * 边界：只打开模态框并识别取消/关闭，不处理宿主 confirmService，也不把意外失败改写成取消。
 * AI用途：排查默认确认框是否仍绕过标准组件直调 ElMessageBox 时，用本模块确认唯一封装点。
 */
import { ElMessageBox } from 'element-plus'
import { isRecord } from '@spark-appworks/spark-utils'
import type { PageDialogOptions, PageDialogResult } from '../../../../../core/capability-keys.js'

/** 标准消息框可展示的提示类型。 */
export type DisplayMessageBoxKind = 'success' | 'warning' | 'info' | 'error'

/** 打开标准确认框的输入。 */
export type DisplayConfirmOptions = {
  message: string
  title?: string | undefined
  confirmText?: string | undefined
  cancelText?: string | undefined
  type?: DisplayMessageBoxKind | undefined
}

/** 打开标准提示框的输入。 */
export type DisplayAlertOptions = {
  message: string
  title?: string | undefined
  type?: DisplayMessageBoxKind | undefined
}

/** 打开标准输入框的输入。 */
export type DisplayPromptOptions = {
  message: string
  title?: string | undefined
  placeholder?: string | undefined
  defaultValue?: string | undefined
}

/** 判断消息框结果是否为用户取消或关闭。 */
export function isDisplayMessageBoxCancel(error: unknown): boolean {
  if (error === 'cancel' || error === 'close') return true
  return isRecord(error) && (error['action'] === 'cancel' || error['action'] === 'close')
}

/** 打开标准确认框。取消或关闭按原结果抛出，其余异常原样抛出。 */
export async function openDisplayConfirm(options: DisplayConfirmOptions): Promise<unknown> {
  return await ElMessageBox.confirm(options.message, options.title ?? '确认', {
    confirmButtonText: options.confirmText ?? '确定',
    cancelButtonText: options.cancelText ?? '取消',
    type: options.type ?? 'warning',
  })
}

/** 打开标准提示框。用户关闭正常完成，其余异常原样抛出。 */
export async function openDisplayAlert(options: DisplayAlertOptions): Promise<void> {
  await ElMessageBox.alert(options.message, options.title ?? '提示', {
    confirmButtonText: '确定',
    type: options.type ?? 'info',
  })
}

/** 打开标准输入框。取消或关闭按原结果抛出，其余异常原样抛出。 */
export async function openDisplayPrompt(options: DisplayPromptOptions): Promise<unknown> {
  return await ElMessageBox.prompt(options.message, options.title ?? '请输入', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    inputPlaceholder: options.placeholder ?? '',
    inputValue: options.defaultValue ?? '',
  })
}

/** 打开标准对话框。用户取消或关闭返回对应结果，其余异常原样抛出。 */
export async function openDisplayDialog(options: PageDialogOptions): Promise<PageDialogResult> {
  const title = options.title ?? '提示'
  const message = options.content ?? options.message ?? ''
  try {
    const sharedOptions = {
      confirmButtonText: options.confirmText ?? '确定',
      cancelButtonText: options.cancelText ?? '取消',
      dangerouslyUseHTMLString: options.dangerouslyUseHTMLString === true,
      type: options.type ?? 'info',
      ...(options.width ? { customStyle: { width: options.width } } : {}),
    }
    if (options.showCancelButton === true) {
      await ElMessageBox.confirm(message, title, {
        ...sharedOptions,
        distinguishCancelAndClose: true,
      })
    } else {
      await ElMessageBox.alert(message, title, sharedOptions)
    }
    return 'confirm'
  } catch (error) {
    if (error === 'cancel') return 'cancel'
    if (error === 'close' || isDisplayMessageBoxCancel(error)) return 'close'
    throw error
  }
}
