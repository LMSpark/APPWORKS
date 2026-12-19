/**
 * @module @/platform-adapters/api:platform/resources/integration/registered-interface-call-api
 * 职责：封装登记接口的普通请求体与表单传输。
 * 边界：只发送已准备的请求，回执由命令资源按原次解释。
 * AI用途：核对提供方、接口名称、输入值与调用前检查。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../core/lowcode-client'

/** 指定登记的服务提供方、接口、表单、输入值及结果筛选的调用描述。 */
export type RegisteredInterfaceCallRequest = Readonly<{
  /** 标明正式登记接口的提供方。 */
  provider: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 为真时以 FormData 发送参数，否则通过普通请求体提交。 */
  form: boolean
  /** 按调用参数名传递的实际输入。 */
  values: Readonly<Record<string, unknown>>
  /** 限定本次调用需要取得的结果范围。 */
  resultFilter: string
}>

/** 本次登记接口请求、传输头和进入派发前的检查函数。 */
type CallOptions = Readonly<{
  /** 本次正式接口调用的请求声明。 */
  request: RegisteredInterfaceCallRequest
  /** 传给本次调用的请求头。 */
  headers: Readonly<Record<string, string>>
  /** 在发送前最后核对调用上下文。 */
  beforeDispatch(): void
}>

const resultFilterField = 'qy_is_filter'

/** 对原传输只派发一次，由调用方在派发前核验捕获身份。 */
export class RegisteredInterfaceCallApi {
  readonly #client: LowcodeClient

  /** 接入正式接口传输，提交前仍由调用方核对执行域。 */
  constructor(http: HttpClientBase) {
    this.#client = new LowcodeClient(http)
  }

  /** FormData 的寻址、业务参数和结果过滤共用字段空间，Body 的业务参数独立嵌套。 */
  static assertParameterName(name: string, form: boolean): void {
    if (!name) throw Error('INTERFACE_CALL_SOURCE: 输入参数名称为空')
    if (form && (name === 'qy_provider' || name === 'qy_api')) {
      throw Error(`INTERFACE_CALL_SOURCE: 表单参数“${name}”与寻址字段冲突`)
    }
    if (form && name === resultFilterField) {
      throw Error(`INTERFACE_CALL_SOURCE: 表单参数“${name}”与结果过滤字段冲突`)
    }
  }

  /** 按登记合同执行当前接口请求。 */
  call(options: CallOptions): Promise<unknown> {
    const {provider, name, form, values, resultFilter} = options.request
    let data: unknown = {qy_client_param: values, [resultFilterField]: resultFilter}
    if (form) {
      const fields = new FormData()
      fields.append('qy_provider', provider)
      fields.append('qy_api', name)
      for (const [key, value] of Object.entries(values)) {
        RegisteredInterfaceCallApi.assertParameterName(key, true)
        fields.append(key, String(value))
      }
      fields.append(resultFilterField, resultFilter)
      data = fields
    }
    return this.#client.requestResult({
      path: form ? '/api/dataInterface/callApi/FormData' : '/api/dataInterface/callApi/Body',
      method: 'POST',
      ...(form ? {} : {params: {qy_provider: provider, qy_api: name}}),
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
