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
  shortName: string
  headers: Readonly<Record<string, string>>
  beforeDispatch(): void
}>

/** 提交一次异步初始化，返回服务受理结果供命令核验。 */
export class EnterpriseInitializationApi {
  readonly #client: LowcodeClient

  /** 绑定企业初始化请求所用的传输客户端。 */
  constructor(http: HttpClientBase) {
    this.#client = new LowcodeClient(http)
  }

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
