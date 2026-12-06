/**
 * @module @/platform-adapters/api:platform/resources/system/enterprise-initialization-api
 * 企业初始化异步受理请求。企业审核资源核验原名单及回读。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../core/lowcode-client'

type SubmitOptions = Readonly<{
  shortName: string
  headers: Readonly<Record<string, string>>
  beforeDispatch(): void
}>

/** 提交一次异步初始化，返回服务受理结果供命令核验。 */
export class EnterpriseInitializationApi {
  readonly #client: LowcodeClient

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
