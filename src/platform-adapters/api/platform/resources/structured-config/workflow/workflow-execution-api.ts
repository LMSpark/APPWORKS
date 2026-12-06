/**
 * @module @/platform-adapters/api:platform/resources/structured-config/workflow/workflow-execution-api
 * 数据工作流测试的正式请求封包。执行状态与回执接纳由命令资源负责。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../../core/lowcode-client'

type WorkflowTestRequest = Readonly<{
  mode: 'node' | 'workflow'
  workflowId: string
  nodeId: string
  input: unknown
  headers: Readonly<Record<string, string>>
  beforeDispatch(): void
}>

/** 单节点和整流测试都只派发一次，保持原服务错误让命令资源判断结果。 */
export class WorkflowExecutionApi {
  readonly #client: LowcodeClient

  constructor(http: HttpClientBase) {
    this.#client = new LowcodeClient(http)
  }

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
