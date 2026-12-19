/**
 * @module @/platform-adapters/api:platform/resources/structured-config/workflow/workflow-execution-api
 * 职责：装配数据工作流或指定节点的测试执行请求。
 * 边界：调用前检查和回执接纳分别办理，测试执行不表示正式发布。
 * AI用途：核对测试模式、工作流标识、节点及输入。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../../core/lowcode-client'

/** 指定测试模式、流程和可选节点的参数及原调用守卫。 */
type WorkflowTestRequest = Readonly<{
  /** 决定工作流试运行的方式。 */
  mode: 'node' | 'workflow'
  /** 定位当前执行或设计所依据的工作流定义。 */
  workflowId: string
  /** 本次操作指向的规则或流程节点。 */
  nodeId: string
  /** 本次试运行提供的业务参数。 */
  input: unknown
  /** 传给本次调用的请求头。 */
  headers: Readonly<Record<string, string>>
  /** 在发送前最后核对调用上下文。 */
  beforeDispatch(): void
}>

/** 单节点和整流测试都只派发一次，保持原服务错误让命令资源判断结果。 */
export class WorkflowExecutionApi {
  readonly #client: LowcodeClient

  /** 使用宿主传输派发工作流或节点的测试请求。 */
  constructor(http: HttpClientBase) {
    this.#client = new LowcodeClient(http)
  }

  /** 以指定节点和输入执行一次流程试运行。 */
  runTest(request: WorkflowTestRequest): Promise<unknown> {
    const {mode, workflowId, nodeId, input, headers, beforeDispatch} = request
    return this.#client.requestResult({
      path: mode === 'node' ? '/api/Workflow/runSingleNodeTest' : '/api/Workflow/runWorkflowTest',
      method: 'POST',
      data: mode === 'node' ? {workflowId, nodeId, inputParams: input} : {workflowId, startParams: input},
      headers,
      retry: 0,
      preserveHttpError: true,
      onTransportAttempt: started => {
        if (started) beforeDispatch()
      },
    })
  }
}
