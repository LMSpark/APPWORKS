/**
 * @module app:lowcode/resources/application/project-blueprint-document
 * 职责：承接蓝图 legacy 文档导出提交，供应用管理/蓝图工作台消费。
 * 边界：只返回 submitted 回执，不表示文件已生成；提交不重试。
 * AI用途：生成蓝图文档时按应用和文档类型核对提交回执，不把旧菜单范围视为完整蓝图覆盖。
 */
import { LowcodeApiError } from '@/platform-adapters/api'
import type {
  ProjectBlueprintDocumentKind,
  ProjectBlueprintDocumentSubmitOptions,
  ProjectBlueprintDocumentTask,
} from '@spark-appworks/spark-project-model'
import {requestAjaxResult, type HttpClientBase} from '@spark-appworks/spark-utils'
import {lowcodeHttp} from '@/platform-adapters/lowcode-http'

export function submitBlueprintDocument(
  projectId: string, kind: ProjectBlueprintDocumentKind, options: ProjectBlueprintDocumentSubmitOptions = {},
): Promise<ProjectBlueprintDocumentTask> {
  return requestBlueprintDocument(lowcodeHttp, { projectId, kind, options })
}

/** 一次导出任务的目标应用、文档种类与可选输出设置。只有设计文档分支使用层级、文本和 HTML 选项。 */
type BlueprintDocumentCommand = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 标明本次引用或变更所属的资源类别。 */
  kind: ProjectBlueprintDocumentKind
  /** 限定资源装配或本次目录读取的选项。 */
  options?: ProjectBlueprintDocumentSubmitOptions
}>

/** Submit a legacy menu-scoped task through the host's authenticated HTTP transport. */
export async function requestBlueprintDocument(
  http: HttpClientBase, command: BlueprintDocumentCommand,
): Promise<ProjectBlueprintDocumentTask> {
  const { kind, options = {} } = command
  const projectId = command.projectId.trim()
  if (!projectId) throw new Error('projectId 不能为空')
  const query = new URLSearchParams({ sysId: projectId })
  let endpoint: string
  if (kind === 'requirements-specification') {
    endpoint = '/api/File/exportSRS'
  } else if (kind === 'system-detailed-design') {
    endpoint = '/api/File/exportSDD'
  } else {
    endpoint = '/api/File/exportDesignDoc'
    if (options.level !== undefined) query.set('level', String(options.level))
    query.set('isText', String(options.includeText ?? true))
    query.set('isHtml', String(options.includeHtml ?? true))
  }
  const result = await requestAjaxResult(http, {
    url: `${endpoint}?${query.toString()}`,
    method: 'GET',
    retry: 0,
  }, { errorType: LowcodeApiError })
  return {
    projectId,
    kind,
    status: 'submitted',
    coverage: 'legacy-menu-scope',
    message: typeof result === 'string' && result.trim()
      ? result : '任务提交请求已确认；文档生成状态未知',
  }
}