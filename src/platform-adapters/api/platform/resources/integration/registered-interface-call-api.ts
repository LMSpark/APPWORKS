/**
 * @module @/platform-adapters/api:platform/resources/integration/registered-interface-call-api
 * 已登记外部接口的 Body 和 FormData 传输。命令资源负责解释回执。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../core/lowcode-client'

export type RegisteredInterfaceCallRequest = Readonly<{
  provider: string
  name: string
  form: boolean
  values: Readonly<Record<string, unknown>>
  resultFilter: string
}>

type CallOptions = Readonly<{
  request: RegisteredInterfaceCallRequest
  headers: Readonly<Record<string, string>>
  beforeDispatch(): void
}>

/** 对原传输只派发一次，由调用方在派发前核验捕获身份。 */
export class RegisteredInterfaceCallApi {
  readonly #client: LowcodeClient

  constructor(http: HttpClientBase) {
    this.#client = new LowcodeClient(http)
  }

  call(options: CallOptions): Promise<unknown> {
    const {provider, name, form, values, resultFilter} = options.request
    let data: unknown = {qy_client_param: values, qy_is_filter: resultFilter}
    if (form) {
      const fields = new FormData()
      for (const [key, value] of Object.entries(values)) fields.append(key, String(value))
      fields.append('qy_is_filter', resultFilter)
      data = fields
    }
    return this.#client.requestResult({
      path: form ? '/api/dataInterface/callApi/FormData' : '/api/dataInterface/callApi/Body',
      method: 'POST',
      params: {qy_provider: provider, qy_api: name},
      data,
      headers: options.headers,
      retry: 0,
      preserveHttpError: true,
      onTransportAttempt: started => {
        if (started) options.beforeDispatch()
      },
    })
  }
}
