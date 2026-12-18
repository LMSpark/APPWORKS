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
  const worker = (options.createWorker ?? createBrowserWorker)(
    options.workerUrl,
    options.workerInit ?? DEFAULT_WORKER_OPTIONS,
  )
  return new WorkerClassModelKnowledgeProvider(worker, {
    dtsClassModelManifestUrl: normalizeRequiredText(
      options.dtsClassModelManifestUrl,
      'dtsClassModelManifestUrl',
    ),
    rootClassName: normalizeRequiredText(options.rootClassName, 'rootClassName'),
  })
}

/**
 * 主线程 knowledge provider。
 *
 * 成熟 Worker 通信由 Comlink 负责；主线程只传 metadata/catalog URL 和小查询参数。
 * 注意：本文件不得 import spark-json-document，也不得 import generated metadata JSON。
 */
export class WorkerClassModelKnowledgeProvider implements ClassModelKnowledgeProvider {
  private readonly api: Remote<ClassModelKnowledgeWorkerApi>
  private readonly input: ClassModelKnowledgeWorkerInitInput
  private initialized = false
  private ready: Promise<{error: unknown} | undefined>

  /** 连接调用方提供的 Worker，复制清单 URL 与根类名并立即初始化。查询等待初始化结果，失败后由显式刷新重试。 */
  public constructor(worker: Worker, init: ClassModelKnowledgeWorkerInitInput) {
    this.api = wrap<ClassModelKnowledgeWorkerApi>(worker)
    this.input = {...init}
    this.ready = this.load()
  }

  /** 首次失败保留原错误供读取者核对。只有显式刷新才能再次初始化。 */
  private async load(requestedClassName?: string): Promise<{error: unknown} | undefined> {
    try {
      if (!this.initialized) {
        await this.api.init(this.input)
        this.initialized = true
      } else {
        await this.api.refresh(requestedClassName === undefined ? {} : {requestedClassName})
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
    const result = await request().catch((error: unknown) => {
      assertCurrent()
      throw error
    })
    assertCurrent()
    return result
  }

  public async refresh(requestedClassName?: string): Promise<void> {
    this.ready = this.ready.then(() => this.load(requestedClassName))
    const failure = await this.ready
    if (failure) throw failure.error
  }

  public query(input: ClassModelKnowledgeQueryInput): Promise<JsonValue> {
    return this.read<JsonValue>(() => this.api.query(input))
  }

  public modelGuide(input: ClassModelModelGuideInput): Promise<string> {
    return this.read(() => this.api.modelGuide(input))
  }

  public attributeGuide(input: ClassModelAttributeGuideInput): Promise<string> {
    return this.read(() => this.api.attributeGuide(input))
  }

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
