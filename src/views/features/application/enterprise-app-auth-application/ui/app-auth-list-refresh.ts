/**
 * @module app:views/features/application/enterprise-app-auth-application/ui/app-auth-list-refresh
 * 职责：办理后暂停原列表的行操作，直到同一视图重新取得查询结果。
 * 边界：只处理本次页面的列表读取，不替代行权限或原提交核验。
 * AI用途：跟踪当前刷新监听，避免旧请求的迟到错误再次锁住已重读的列表。
 */
import {shallowRef} from 'vue'
import {RequestState, type DataView} from '@spark-appworks/spark-data'
import {refreshAppAuthList} from '../model/enterprise-app-auth-application-model'

/** 每次列表刷新独立跟踪，迟到的失败不得重新锁住已重读的列表。 */
export function createAppAuthListRefresh() {
  const blocked = shallowRef<DataView>()
  const message = shallowRef('')
  let disconnect: (() => void) | undefined
  function clear() {
    disconnect?.()
    disconnect = undefined
    blocked.value = undefined
    message.value = ''
  }
  async function refresh(view: DataView, status: string, current: () => boolean) {
    clear()
    blocked.value = view
    const loaded = (state: RequestState) => {
      if (state !== RequestState.Loaded || disconnect !== detach) return
      try {view.captureReadResult()} catch {return}
      clear()
    }
    const detach = () => view.events.off('requestStateChanged', loaded)
    disconnect = detach
    view.events.on('requestStateChanged', loaded)
    const notice = await refreshAppAuthList(view, status)
    if (disconnect !== detach) return
    if (!notice || !current()) clear()
    else message.value = notice
  }
  return {clear, refresh, message, blocked}
}
