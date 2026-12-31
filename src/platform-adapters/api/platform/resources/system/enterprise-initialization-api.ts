/**
 * @module @/platform-adapters/api:platform/resources/system/enterprise-initialization-api
 * 职责：提交企业初始化异步请求。
 * 边界：服务受理不能证明初始化完成，后续状态由企业审核资源按原对象读取。
 * AI用途：核对初始化目标、请求头及派发前的有效性检查。
 */
import {isRecord, type HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeApiError} from '../../../core/lowcode-api-error'

/** 只确认任务受理，不推断企业启用。 */
export type InitializationReceipt = Readonly<{status: 'accepted'; source: 'message' | 'result'}>

const accepted = '初始化任务提交成功，请耐心等待'

function decodeReceipt(body: unknown): InitializationReceipt {
  if (!isRecord(body)) throw Error('未收到本次初始化任务受理回执')
  const code = body['Code'], result = body['Result'], message = body['Message']
  // 本命令只消费正式 AjaxResult。不得用另一套状态、正文或网关外层的失败覆盖原次结论。
  const duplicate = ['code', 'message', 'result', 'type'].some(key => Object.hasOwn(body, key))
  const conflict = ['Success', 'success', 'ok'].some(key => Object.hasOwn(body, key) && body[key] !== (code === 200))
    || ['Status', 'status'].some(key => Object.hasOwn(body, key) && body[key] !== code)
  const hasError = ['Error', 'error'].some(key =>
    body[key] !== undefined && body[key] !== null && body[key] !== false && body[key] !== '')
  if (duplicate || conflict || hasError) throw Error('企业初始化回执包含矛盾信息')
  // 拒绝必须无受理证据。矛盾响应仍属原次未知，不能解除防重。
  if (typeof code === 'number' && Number.isSafeInteger(code) && code !== 200
    && (body['Type'] === 'error' || body['Type'] === undefined)
    && (result === null || result === undefined) && typeof message === 'string' && message.trim() && message.trim() !== accepted) {
    throw new LowcodeApiError(code, message)
  }
  if (code === 200 && (body['Type'] === 'success' || body['Type'] === null || body['Type'] === undefined)) {
    if (message === accepted && (result === null || result === undefined)) {
      return {status: 'accepted', source: 'message'}
    }
    if (result === accepted && (message === 'OK' || message === null || message === undefined)) {
      return {status: 'accepted', source: 'result'}
    }
  }
  throw Error('未收到本次初始化任务受理回执')
}

/** 企业初始化所用的目标简称、传输头与派发前检查。 */
type SubmitOptions = Readonly<{
  /** 此命令按正式企业英文简称寻址，原企业行键另用于回读。 */
  shortName: string
  /** 传给本次调用的请求头。 */
  headers: Readonly<Record<string, string>>
  /** 在发送前最后核对调用上下文。 */
  beforeDispatch: () => undefined
}>

/** 提交一次异步初始化，返回服务受理结果供命令核验。 */
export class EnterpriseInitializationApi {
  readonly #client: HttpClientBase

  /** 绑定企业初始化请求所用的传输客户端。 */
  constructor(http: HttpClientBase) {
    this.#client = http
  }

  /** 提交当前已经准备好的命令输入。 */
  async submit(options: SubmitOptions): Promise<InitializationReceipt> {
    const response = await this.#client.requestFull<unknown>({
      url: '/api/Enterprise/initEnt',
      method: 'POST',
      params: {entShortName: options.shortName},
      headers: options.headers,
      retry: 0,
      cache: false,
      meta: {rawEnvelope: true},
      onTransportAttempt: started => {
        if (started) options.beforeDispatch()
      },
    })
    if (!Number.isInteger(response.status) || response.status < 200 || response.status >= 300) {
      throw Error('初始化请求未取得成功的传输状态')
    }
    return decodeReceipt(response.data)
  }
}
