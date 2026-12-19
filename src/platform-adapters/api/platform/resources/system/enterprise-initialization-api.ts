/**
 * @module @/platform-adapters/api:platform/resources/system/enterprise-initialization-api
 * 职责：提交企业初始化异步请求。
 * 边界：服务受理不能证明初始化完成，后续状态由企业审核资源按原对象读取。
 * AI用途：核对初始化目标、请求头及派发前的有效性检查。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../core/lowcode-client'

/** 企业初始化所用的目标简称、传输头与派发前检查。 */
type SubmitOptions = Readonly<{
  /** 目录返回的简称，独立于正式身份。 */
  shortName: string
  /** 传给本次调用的请求头。 */
  headers: Readonly<Record<string, string>>
  /** 在发送前最后核对调用上下文。 */
  beforeDispatch(): void
}>

/** 提交一次异步初始化，返回服务受理结果供命令核验。 */
export class EnterpriseInitializationApi {
  readonly #client: LowcodeClient

  /** 绑定企业初始化请求所用的传输客户端。 */
  constructor(http: HttpClientBase) {
    this.#client = new LowcodeClient(http)
  }

  /** 提交当前已经准备好的命令输入。 */
  submit(options: SubmitOptions): Promise<unknown> {
    return this.#client.requestResult({
      path: '/api/Enterprise/initEnt',
      method: 'POST',
      params: {entShortName: options.shortName},
      headers: options.headers,
      retry: 0,
      preserveHttpError: true,
      onTransportAttempt: started => {
        if (started) options.beforeDispatch()
      },
    })
  }
}
