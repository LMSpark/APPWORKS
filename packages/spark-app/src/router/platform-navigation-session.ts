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
  private readonly pending = new Set<() => void>()

  /** 由宿主判定入口状态，由路由器负责释放对应页面。 */
  constructor(
    private readonly enabled: () => boolean,
    private readonly retire: (tree: RuntimeNavigation) => void,
  ) {}

  /** 停用后停止等待，底层请求仍可结束，其迟到结果不参与新导航登记。 */
  async read(load: () => Promise<RuntimeNavigation>): Promise<RuntimeNavigation | null> {
    if (!this.checkEntry()) return null
    let release!: () => void
    const retired = new Promise<null>(resolve => {
      release = () => resolve(null)
    })
    this.pending.add(release)
    const stop = watch(this.enabled, () => {this.checkEntry()}, {flush: 'sync', once: true})
    try {
      const tree = await Promise.race([load(), retired])
      return !this.pending.has(release) || !this.checkEntry() ? null : tree
    } catch (error) {
      if (!this.pending.has(release) || !this.checkEntry()) return null
      throw error
    } finally {
      stop()
      this.pending.delete(release)
    }
  }

  /** 路由登记成功后才替换上一批监听。 */
  commit(tree: RuntimeNavigation | null): void {
    this.stop?.()
    this.tree = tree
    if (tree) this.stop = watch(this.enabled, () => {this.checkEntry()}, {flush: 'sync', once: true})
  }

  /** 非响应式宿主在首次观察到停用时同步释放。 */
  current(): RuntimeNavigation | null {
    return this.checkEntry() ? this.tree : null
  }

  /** 一次停用撤销当前登记及全部在途读取，在通知宿主前清空旧集合，避免误伤重入的新请求。 */
  private checkEntry(): boolean {
    if (this.enabled()) return true
    for (const release of this.pending) release()
    this.pending.clear()
    const tree = this.tree
    if (tree) {
      this.commit(null)
      this.retire(tree)
    }
    return false
  }
}
