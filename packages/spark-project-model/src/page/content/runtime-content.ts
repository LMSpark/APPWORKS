/**
 * @module @spark-appworks/spark-project-model:page/content/runtime-content
 * 职责：管理一次页面调用持有的内容基线、编辑稿、已派发文本和远端核对结果。
 * 边界：宿主提供实际写入，内容对象只跟踪本次状态，释放后不再接收结果。
 * AI用途：排查草稿冲突或提交结果未知时，对照原文、提交内容和读取代次，避免重复派发。
 */
import { Logger } from '@spark-appworks/spark-utils'

const logger = Logger('PageContentRuntime')

/** 通知本次变更开始时仍在订阅的消费者，观察者异常不得改变宿主操作结果。 */
export function notifyContentObservers(listeners: ReadonlySet<() => void>): void {
  for (const listener of [...listeners]) {
    if (!listeners.has(listener)) continue
    try { listener() } catch { logger.warn('页面内容观察者通知失败') }
  }
}

/** 某一修订时刻的内容快照。基线未读取为 undefined，读取确认不存在为 null。 */
export type PageContentState = Readonly<{
  /** 提交或编辑前用于比对的已知内容。 */
  baseline: string | null | undefined
  /** 当前尚未确认的本地编辑内容。 */
  draft: string | undefined
  /** 区分空闲、写入中与结果未知。 */
  status: 'idle' | 'pending' | 'unknown'
  /** 本次实际送交写入的内容。 */
  submitted: string | undefined
  /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
  revision: number
}>

/** 远端原文和读取代次。采纳时须交回本实例最近一次提供且未失效的读取对象。 */
export type PageContentRemoteRead = Readonly<{
  /** 从远端读回的文件正文。 */
  content: string | null;
  /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
  revision: number
}>
/** 一次创建或更新的原文条件、固定提交文本和宿主执行函数，创建要求原文不存在。 */
export type PageContentWrite = Readonly<{
  /** 区分首次创建与保存已有内容。 */
  kind: 'save' | 'create';
  /** 本次实际送交写入的内容。 */
  submitted: string;
  /** 写入前预期存在的原内容，供核对并发变更。 */
  expectedContent: string | null;
  /** 执行已捕获的本次文件写入。 */
  run: () => Promise<void>}>

/** Opaque text and one real host request owned by a page call, not its renderer. */
export class PageContentRuntime {
  #baseline: string | null | undefined
  #draft: string | undefined
  #status: PageContentState['status'] = 'idle'
  #submitted: string | undefined
  #revision = 0
  #disposed = false
  #remoteRead: PageContentRemoteRead | undefined
  readonly #listeners = new Set<() => void>()

  /** 提交或编辑前用于比对的已知内容。 */
  get baseline(): string | null | undefined { return this.#baseline }
  /** 当前尚未确认的本地编辑内容。 */
  get draft(): string | undefined { return this.#draft }
  /** 当前内容写入的确认状态。 */
  get status(): PageContentState['status'] { return this.#status }
  /** 识别同一对象的不同修订，防止过期结果覆盖新内容。 */
  get revision(): number { return this.#revision }
  /** 检查当前内容是否含尚未确认的修改。 */
  get isDirty(): boolean { return this.#status !== 'idle' || this.#draft !== undefined && this.#draft !== this.#baseline }
  /** 取得当前基线、草稿与写入状态。 */
  snapshot(): PageContentState { return Object.freeze({baseline: this.#baseline, draft: this.#draft,
    status: this.#status, submitted: this.#submitted, revision: this.#revision}) }

  /** 订阅本实例的变更通知。 */
  subscribe(listener: () => void): () => void {
    if (this.#disposed) throw new Error('PAGE_CONTENT_DISPOSED')
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #change(): void { this.#revision++;this.#remoteRead=undefined;notifyContentObservers(this.#listeners) }
  #assertAlive(): void { if(this.#disposed)throw new Error('PAGE_CONTENT_DISPOSED') }

  /** 核对修订后接纳读取结果。 */
  acceptRead(text: string | null, expectedRevision = this.#revision): boolean {
    this.#assertAlive()
    if (expectedRevision !== this.#revision || this.#status !== 'idle' || this.isDirty) return false
    this.#baseline = text
    this.#draft = undefined
    this.#change()
    return true
  }

  /** 更新当前编辑内容并保留原基线。 */
  setDraft(text: string): void {
    this.#assertAlive()
    if (this.#baseline === undefined) throw new Error('PAGE_CONTENT_UNLOADED: 内容尚未读取')
    if (this.#status !== 'idle') throw new Error('PAGE_CONTENT_BUSY: 内容请求尚未确认')
    this.#draft = text
    this.#change()
  }

  /** 撤销尚未提交的本地编辑。 */
  discardDraft(): void {
    this.#assertAlive()
    if (this.#status !== 'idle') throw new Error('PAGE_CONTENT_BUSY: 内容请求尚未确认')
    if (this.#draft === undefined) return
    this.#draft = undefined
    this.#change()
  }

  /** 捕获当前内容并启动一次写入。 */
  async startWrite(command: PageContentWrite): Promise<void> {
    const {kind, submitted, expectedContent, run} = command
    this.#assertAlive()
    if (this.#status !== 'idle') throw new Error('PAGE_CONTENT_BUSY: 内容请求尚未确认')
    if (this.#baseline === undefined || this.#baseline !== expectedContent
      || kind === 'save' && expectedContent === null || kind === 'create' && expectedContent !== null) {
      throw new Error('PAGE_CONTENT_PREIMAGE: 布局原文基线不匹配')
    }
    if (this.#draft !== undefined && this.#draft !== submitted) throw new Error('PAGE_CONTENT_DRAFT: 草稿已变化')
    if (this.#draft === undefined) this.#draft = submitted
    this.#submitted = submitted
    this.#status = 'pending'
    this.#change()
    // 同步通知可能卸载页面，尚未派发时不调用已释放的宿主。
    this.#assertAlive()
    try {
      await run()
      if (this.#disposed) return
      this.#baseline = submitted
      if (this.#draft === submitted) this.#draft = undefined
      this.#status = 'idle'
      this.#submitted = undefined
      this.#change()
    } catch (error) {
      if (!this.#disposed) { this.#status = 'unknown'; this.#change() }
      throw error
    }
  }

  /** 将新读到的远端内容作为待采纳版本。 */
  offerRemote(content: string | null, expectedRevision: number): PageContentRemoteRead {
    this.#assertAlive()
    if (expectedRevision !== this.#revision || this.#status === 'pending') throw new Error('PAGE_CONTENT_STALE: 内容状态已变化')
    const read = Object.freeze({content, revision: expectedRevision})
    this.#remoteRead = read
    return read
  }

  /** 采用已核对的远端内容。 */
  adoptRemote(read: PageContentRemoteRead, expectedRevision: number): void {
    this.#assertAlive()
    if (expectedRevision !== this.#revision || this.#remoteRead !== read || this.#status === 'pending') {
      throw new Error('PAGE_CONTENT_STALE: 远端读取或本地草稿已变化')
    }
    this.#baseline = read.content
    this.#draft = undefined
    this.#status = 'idle'
    this.#submitted = undefined
    this.#change()
  }

  /** 释放实例及其订阅。 */
  dispose(): void { this.#disposed=true;this.#remoteRead=undefined;this.#listeners.clear() }
}
