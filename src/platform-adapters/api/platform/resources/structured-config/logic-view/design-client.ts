/**
 * @module @/platform-adapters/api:platform/resources/structured-config/logic-view/design-client
 * 职责：读取和提交逻辑视图设计的对象数组。
 * 边界：设计定义写入不能代替业务数据查询，保存结果仍需按原视图复核。
 * AI用途：追踪视图标识与提交内容的配对。
 */
import {AjaxResultError, isRecord, requestAjaxResult, type HttpClientBase} from '@spark-appworks/spark-utils'
import {DesignResourceRejection, requestDesignResult} from '../../shared/http-record-guards.js'
import type {DataSpaceRequestScope} from '@spark-appworks/spark-data'

/** 按正式逻辑视图标识提交的设计内容。 */
export type LogicViewDesignPayload = Readonly<{
  /** 在目标表内精确定位命名视图。 */
  viewId: string;
    /** 随命令提交的请求正文。 */
    data: unknown
  }>

/** 只核传输结构，保留节点、字段、子树和未知业务成员，不重建设计。 */
function parseLogicViewDesign(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) throw new DesignResourceRejection('逻辑视图设计必须是对象数组')
  const rows: Array<Record<string, unknown>> = []
  const items: readonly unknown[] = value
  for (const item of items) {
    if (!isRecord(item)) throw new DesignResourceRejection('逻辑视图设计必须是对象数组')
    rows.push(item)
  }
  return rows
}

/** 在指定场景和请求域内读取、提交逻辑视图设计并检查正式响应。 */
export class LogicViewDesignClient {
  /** 本次正式DataSet的场景及当前执行域；不借用目录外的应用或身份。 */
  public constructor(private readonly http: HttpClientBase,
    private readonly context: Readonly<{scenarioId: string; readScope: () => DataSpaceRequestScope}>) {}

  private captureScope() {
    const scope = this.context.readScope(), scenarioId = this.context.scenarioId.trim(), applicationId = scope.headers['X-AppId']
    if (!scope.token.trim() || !scenarioId || !applicationId?.trim()) throw new Error('逻辑视图缺少正式应用、场景或执行域')
    const headers = Object.fromEntries(Object.entries(scope.headers).filter(([key]) => key.toLowerCase() !== 'x-formkey'))
    return {token: scope.token, applicationId, headers: {...headers, 'X-FormKey': scenarioId}}
  }

  private assertCurrent(scope: ReturnType<LogicViewDesignClient['captureScope']>): void {
    const current = this.context.readScope()
    if (current.token !== scope.token || current.headers['X-AppId'] !== scope.applicationId) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: 逻辑视图执行域已变化')
    }
  }

  /** 按参数字段从原行取得输入值。 */
  public async read(viewId: string, purpose: 'open' | 'readback' = 'open'): Promise<LogicViewDesignPayload> {
    const id = viewId.trim()
    if (!id) throw new Error('逻辑视图 viewId 不能为空')
    const scope = this.captureScope()
    let result: unknown
    try {
      result = await requestAjaxResult(this.http, {url: '/api/ViewData/GetView', method: 'POST', params: {viewId: id}, headers: scope.headers},
        {preserveHttpError: true})
      this.assertCurrent(scope)
    } catch (error) {
      this.assertCurrent(scope)
      // 仅打开时兼容原有未设计响应。保存后的缺文件不能证明原提交未生效。
      if (purpose === 'open' && error instanceof AjaxResultError && error.code === 500
        && error.message === '[500] [404] 文件不存在') return {viewId: id, data: []}
      throw error
    }
    if (result === null || typeof result !== 'object') throw new Error('逻辑视图设计读取结果无效')
    if (isRecord(result) && Object.entries(result).some(([key, value]) => key.toLowerCase() === 'viewid' && value !== id)) {
      throw new DesignResourceRejection('逻辑视图返回的 viewId 与请求目标不一致')
    }
    const data = 'data' in result ? result.data : result
    return {viewId: id, data: parseLogicViewDesign(data)}
  }

  /** 把核对后的输入值写回对应参数字段。 */
  public async write(payload: LogicViewDesignPayload): Promise<void> {
    const id = payload.viewId.trim()
    if (!id) throw new Error('逻辑视图 viewId 不能为空')
    const data = parseLogicViewDesign(payload.data)
    const scope = this.captureScope()
    const result = await requestDesignResult(this.http, {url: '/api/ViewData/SaveView', method: 'POST', data: {viewId: id, data}, headers: scope.headers})
    this.assertCurrent(scope)
    if (result !== '保存成功') throw new Error('逻辑视图保存回执无效，须通过原保存入口核验结果')
  }
}
