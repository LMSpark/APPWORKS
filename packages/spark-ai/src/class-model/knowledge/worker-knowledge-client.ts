/**
 * @module @spark-appworks/spark-ai:class-model/knowledge/worker-knowledge-client
 * 职责：维护 DTS DtsTypeDeclarationModel 知识链路中的 worker-knowledge-client 能力，围绕 WorkerClassModelKnowledgeProvider 提供声明投影、协议读取、知识查询或运行时适配。
 * 边界：只服务 .d.ts => JSON => guide 的知识索引链路，不直接执行业务页面逻辑。
 * AI用途：当需要判断 DtsTypeDeclarationModel 在 class-model/knowledge/worker-knowledge-client 这一段如何生成、加载或投影时，用本模块定位职责。
 */
import { wrap, type Remote } from 'comlink'
import type { JsonValue } from '@spark-appworks/spark-json-document'
import type {
  ClassModelAttributeGuideInput,
  ClassModelKnowledgeProvider,
  ClassModelKnowledgeQueryInput,
  ClassModelMethodGuideInput,
  ClassModelModelGuideInput,
} from './class-model-knowledge-service'
import type {
  ClassModelKnowledgeWorkerApi,
  ClassModelKnowledgeWorkerInitInput,
} from './worker-knowledge-api'

/** Create Worker Dts Class Model Knowledge Provider Options 的调用配置。 */
export type CreateWorkerDtsClassModelKnowledgeProviderOptions =
  ClassModelKnowledgeWorkerInitInput & Readonly<{
    /** Worker 脚本的 URL，用于在主线程创建 Web Worker 实例；必须指向知识链路的 worker 入口文件。 */
    workerUrl: string | URL
    /** 传递给 Worker 构造函数的选项（如 type: 'module'），默认为 { type: 'module' }。 */
    workerInit?: WorkerOptions
    /** 自定义 Worker 创建函数，用于替代默认的 new Worker()；在非浏览器环境或需要拦截 Worker 生命周期时注入。 */
    createWorker?: (url: string | URL, options?: WorkerOptions) => Worker
  }>

export function createWorkerDtsClassModelKnowledgeProvider(
  options: CreateWorkerDtsClassModelKnowledgeProviderOptions,
): WorkerClassModelKnowledgeProvider {
  const create = options.createWorker ?? createBrowserWorker
  const url = String(options.workerUrl)
  const useUrlObject = typeof options.workerUrl !== 'string'
  const settings = {...(options.workerInit ?? DEFAULT_WORKER_OPTIONS)}
  const open = () => create(useUrlObject ? new URL(url) : url, {...settings})
  const input = {
    dtsClassModelManifestUrl: normalizeRequiredText(
      options.dtsClassModelManifestUrl,
      'dtsClassModelManifestUrl',
    ),
    rootClassName: normalizeRequiredText(options.rootClassName, 'rootClassName'),
  }
  return new WorkerClassModelKnowledgeProvider(open(), input, open)
}

/**
 * 主线程 knowledge provider。
 *
 * 成熟 Worker 通信由 Comlink 负责；主线程只传 metadata/catalog URL 和小查询参数。
 * 注意：本文件不得 import spark-json-document，也不得 import generated metadata JSON。
 */
export class WorkerClassModelKnowledgeProvider implements ClassModelKnowledgeProvider {
  private api: Remote<ClassModelKnowledgeWorkerApi>
  private readonly input: ClassModelKnowledgeWorkerInitInput
  private initialized = false
  private ready: Promise<{error: unknown} | undefined>

  private readonly pending = new Set<(error: Error) => void>()
  private fault: Error | undefined
  private readonly reopen: (() => Worker) | undefined

  /** 立即初始化。仅工厂托管的线程提供 reopen，故障时由本实例释放，显式刷新时重建。 */
  public constructor(worker: Worker, init: ClassModelKnowledgeWorkerInitInput, reopen?: () => Worker) {
    this.reopen = reopen
    this.api = this.connect(worker)
    this.input = {...init}
    this.ready = this.load()
  }

  private disconnect: ((reason: Error) => void) | undefined
  private disposed = false

  /** 本次任务结束后拒绝所有等待读取，显式刷新也不能重新打开已结束的任务。借用的线程仍由调用方释放。 */
  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    const error = new Error('ClassModel 知识会话已释放')
    this.disconnect?.(error)
    this.fault = error
  }

  /** 线程故障和主动结束共用一次断开，避免等待没有回执的 Comlink 调用。 */
  private connect(worker: Worker): Remote<ClassModelKnowledgeWorkerApi> {
    const failed = (event: Event) => {
      this.disconnect?.(new Error(event.type === 'error' ? 'ClassModel 工作线程加载失败' : 'ClassModel 工作线程消息解析失败'))
    }
    this.disconnect = reason => {
      this.disconnect = undefined
      worker.removeEventListener('error', failed)
      worker.removeEventListener('messageerror', failed)
      this.fault = reason
      this.initialized = false
      for (const reject of this.pending) reject(reason)
      this.pending.clear()
      if (this.reopen) worker.terminate()
    }
    worker.addEventListener('error', failed)
    worker.addEventListener('messageerror', failed)
    return wrap<ClassModelKnowledgeWorkerApi>(worker)
  }

  /** 异步交接前后都核对连接，避免接受故障线程最后发出的响应。 */
  private assertConnected(): void {
    if (this.fault) throw this.fault
  }

  /** 仅在请求未完成期间登记失败回调。远程业务异常只影响当前调用。 */
  private async invoke<T>(request: () => Promise<T>): Promise<T> {
    this.assertConnected()
    let stop: ((error: Error) => void) | undefined
    try {
      const result = await new Promise<T>((resolve, reject) => {
        stop = reject
        this.pending.add(reject)
        void request().then(resolve, reject)
      })
      this.assertConnected()
      return result
    } finally {
      if (stop) this.pending.delete(stop)
    }
  }

  /** 首次失败保留原错误供读取者核对。只有显式刷新才能再次初始化。 */
  private async load(requestedClassName?: string): Promise<{error: unknown} | undefined> {
    try {
      if (!this.disposed && this.fault && this.reopen) {
        this.api = this.connect(this.reopen())
        this.fault = undefined
      }
      if (!this.initialized) {
        await this.invoke(() => this.api.init(this.input))
        this.initialized = true
      } else {
        await this.invoke(() => this.api.refresh(requestedClassName === undefined ? {} : {requestedClassName}))
      }
      return undefined
    } catch (error) {
      return {error}
    }
  }

  /** 以本次加载任务标识目录代次，刷新排队时即撤下旧请求的返回资格。 */
  private async read<T>(request: () => Promise<T>): Promise<T> {
    const ready = this.ready
    const assertCurrent = () => {
      if (ready !== this.ready) throw new Error('Stale DTS knowledge request after refresh')
    }
    const failure = await ready
    assertCurrent()
    if (failure) throw failure.error
    const result = await this.invoke(request).catch((error: unknown) => {
      assertCurrent()
      throw error
    })
    assertCurrent()
    return result
  }

  /** 重新装载供后续查询使用的模型知识。 */
  public async refresh(requestedClassName?: string): Promise<void> {
    this.ready = this.ready.then(() => this.load(requestedClassName))
    const failure = await this.ready
    if (failure) throw failure.error
  }

  /** 按查询条件检索已装载的模型信息。 */
  public query(input: ClassModelKnowledgeQueryInput): Promise<JsonValue> {
    return this.read<JsonValue>(() => this.api.query(input))
  }

  /** 读取指定模型的整体使用说明。 */
  public modelGuide(input: ClassModelModelGuideInput): Promise<string> {
    return this.read(() => this.api.modelGuide(input))
  }

  /** 按模型与属性名称读取字段说明及约束。 */
  public attributeGuide(input: ClassModelAttributeGuideInput): Promise<string> {
    return this.read(() => this.api.attributeGuide(input))
  }

  /** 读取指定方法的调用签名和参数说明。 */
  public methodGuide(input: ClassModelMethodGuideInput): Promise<string> {
    return this.read(() => this.api.methodGuide(input))
  }
}

const DEFAULT_WORKER_OPTIONS: WorkerOptions = { type: 'module' }

function createBrowserWorker(url: string | URL, options?: WorkerOptions): Worker {
  if (typeof Worker === 'undefined') {
    throw new Error('DTS DtsTypeDeclarationModel knowledge requires Web Worker on-demand loading.')
  }
  return new Worker(url, options)
}

function normalizeRequiredText(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`DTS DtsTypeDeclarationModel worker knowledge requires ${field}.`)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    throw new Error(`DTS DtsTypeDeclarationModel worker knowledge requires ${field}.`)
  }
  return trimmed
}
