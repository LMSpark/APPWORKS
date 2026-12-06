/**
 * @module app:services/application-entry/application-history-recovery
 * 职责：等待浏览器返回应用导航实际提交过的历史条目。
 */
import type { RouterHistory } from 'vue-router'

const historyRecoveryTimeoutMs = 5_000

/** 等浏览器回到已提交条目。Vue Router 已撤回的原始失败只等待，重定向后的失败由调用方交代准确步长。 */
export function recoverCommittedHistoryEntry(history: RouterHistory, source: string, undoDelta?: number): Promise<void> {
  if (history.location === source) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timeout)
      if (typeof window !== 'undefined') window.removeEventListener('popstate', check)
      if (error) reject(error)
      else resolve()
    }
    const check = () => {
      if (history.location === source) finish()
    }
    const timeout = setTimeout(() => finish(new Error('浏览器未恢复原历史条目')), historyRecoveryTimeoutMs)
    if (typeof window !== 'undefined') window.addEventListener('popstate', check)
    if (undoDelta !== undefined && Number.isSafeInteger(undoDelta) && undoDelta !== 0) {
      try {history.go(undoDelta, false)} catch (cause) {
        finish(new Error('恢复原历史条目失败', {cause}))
        return
      }
    }
    check()
  })
}
