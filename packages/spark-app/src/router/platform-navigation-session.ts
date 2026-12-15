/**
 * @module @spark-appworks/spark-app:router/platform-navigation-session
 * 职责：隔离平台导航读取期与登记期的入口失效。
 * 边界：平台停用只撤回平台树，不替代应用导航或个人授权。
 * AI用途：核对迟到的平台导航、公开入口与应用实例隔离。
 */
import {watch} from 'vue'
import type {RuntimeNavigation} from '../navigation/runtime-navigation'

/** 只持有已登记的平台导航，开关恢复不能复活已撤销的登记。 */
export class PlatformNavigationSession {
  private tree: RuntimeNavigation | null = null
  private stop?: () => void

  /** 由宿主判定入口状态，由路由器负责释放对应页面。 */
  constructor(
    private readonly enabled: () => boolean,
    private readonly retire: (tree: RuntimeNavigation) => void,
  ) {}

  /** 记录请求期间的停用，即使返回前重新启用也丢弃旧结果。 */
  async read(load: () => Promise<RuntimeNavigation>): Promise<RuntimeNavigation | null> {
    const request = {retired: false}
    const stop = watch(this.enabled, () => {request.retired = true}, {flush: 'sync', once: true})
    try {
      const tree = await load()
      return request.retired || !this.enabled() ? null : tree
    } finally {
      stop()
    }
  }

  /** 路由登记成功后才替换上一批监听。 */
  commit(tree: RuntimeNavigation | null): void {
    this.stop?.()
    this.tree = tree
    if (tree) this.stop = watch(this.enabled, () => {this.current()}, {flush: 'sync', once: true})
  }

  /** 非响应式宿主在首次观察到停用时同步释放。 */
  current(): RuntimeNavigation | null {
    const tree = this.tree
    if (!tree || this.enabled()) return tree
    this.commit(null)
    this.retire(tree)
    return null
  }
}
