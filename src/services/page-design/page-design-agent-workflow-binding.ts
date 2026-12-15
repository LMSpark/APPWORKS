/**
 * @module app:services/page-design/page-design-agent-workflow-binding
 * 职责：承载 pageDesign 领域的 AI workflow binding 能力——合法业务逻辑（MODULE_ID、类型、resolve/build、SOP、gate）。
 * 边界：只做 pageDesign 领域能力注入，不手写 workflow definition（definition 由设计器落盘 JSON 承载），也不承载解释器组合（由 agent-workflow-bindings.ts 薄组合入口完成）。
 * AI用途：排查 pageDesign AI 注册如何从 definition + binding 解释而来时，用本模块定位领域 binding 片段。
 */
import type { ClassModelKnowledgeProvider } from '@spark-appworks/spark-ai/class-model'
import type {
  AiAgentBeforeFunctionCallDirective,
  AiAgentBeforeFunctionCallOptions,
  AiAgentRuntimeContext,
} from '@spark-appworks/spark-ai/agent'
import { canDeliverPageFile } from './page-design-operation-guard'
import { PAGE_TOOL_FILE_NAMES, type ProjectWorkspace } from '@spark-appworks/spark-project-model'
import type { ProjectBlueprint } from '@spark-appworks/spark-project-model'
import {
  evaluatePageDesignMutationToolGate,
  isPageDesignDataSetOnlyMode,
  readPageDesignRunContext,
  type PageDesignAllowedOperations,
  type PageDesignRunMode,
} from '@/services/page-design/page-design-gates'
import { APPLICATION_CATALOG_PROJECT_ID } from '@/platform-adapters/application-access/application-scope'

export type { PageDesignAllowedOperations, PageDesignRunMode }

export const PAGE_DESIGN_MODULE_ID = 'pageDesign'

/** Page Design Run Input 的输入数据。 */
export type PageDesignRunInput = {
  requestId: string
  scenarioId?: string
    /** page Id 标识。 */
pageId: string
    /** description 字段。 */
description: string
  /** readPlanningProjection 的 effectiveDescription；runner 必填。 */
  effectiveDescription: string
  /** 项目根 path 段 id；用于 systemPrompt 给出 concrete /project[id] 示例。 */
  projectId?: string
    /** planning Title 字段。 */
planningTitle?: string
    /** planning Path 路径。 */
planningPath?: string
    /** mode 字段。 */
mode?: PageDesignRunMode
    /** allowed Operations 字段。 */
allowedOperations?: PageDesignAllowedOperations
    /** preserve Existing Interactions 字段。 */
preserveExistingInteractions?: boolean
}

/** Resolve Page Design Planning Context Options 的调用配置。 */
export type ResolvePageDesignPlanningContextOptions = {
  /** 仅 e2e/脚手架：投影为空时用本轮 description 兜底。生产 runner 勿传。 */
  fallbackDescription?: string
}

function resolvePageEntry(project: ProjectBlueprint, pageId: string) {
  const { selectedNodeId, pageDeliveries } = project.readBlueprintProjection()
  const entries = pageDeliveries.filter(item => item.pageId === pageId && item.designSurface === 'config-files'
    && (selectedNodeId === null || item.nodeId === selectedNodeId))
  return entries.length === 1 ? entries[0] : undefined
}

/** 固定页面到根的策划来源。无正文的父节点也可能持有版本或附件，不能只比对拼接后的提示词。 */
export function capturePagePlanningSource(project: ProjectBlueprint, nodeId: string) {
  const material = project.readProjectPlanningInput()
  const seen = new Set<string>()
  const checks: Array<() => boolean> = []
  const path: string[] = []
  let id = nodeId
  while (id) {
    const node = project.findNodeById(id)
    if (!node || seen.has(id)) throw Error('PAGE_DESIGN_NODE_CHANGED: 策划路径缺失或重复')
    seen.add(id)
    if (id === nodeId) checks.push(capturePageInvocation(node))
    const {pid, version, planningAttachmentRef, description, name} = node
    checks.push(() => project.findNodeById(node.id) === node && node.pid === pid && node.version === version
      && node.planningAttachmentRef === planningAttachmentRef && node.description === description && node.name === name)
    path.push(`${node.id} · ${name} · 版本 ${version?.trim() ? version.trim() : '未提供'}${reviewAttachment(planningAttachmentRef)}`)
    id = pid
  }
  return {
    reviewSource: [`项目需求 · ${material.requirement}${reviewAttachment(material.planningAttachmentRef)}`, ...path.reverse()].join('\n'),
    assertCurrent() {
      const current = project.readProjectPlanningInput()
      if (current.requirement !== material.requirement || current.planningAttachmentRef !== material.planningAttachmentRef
        || !checks.every(check => check())) throw Error('PAGE_DESIGN_NODE_CHANGED: 原策划路径、版本或材料已变化')
    },
  }
}

export function resolvePageDesignPlanningContext(
  project: ProjectBlueprint,
  pageId: string,
  options: ResolvePageDesignPlanningContextOptions = {},
) {
  const summary = resolvePageEntry(project, pageId)
  if (summary === undefined) {
    throw new Error(`PAGE_DESIGN_NODE_MISMATCH: no planning projection for pageId "${pageId}".`)
  }
  let effectiveDescription = summary.effectiveDescription.trim()
  if (effectiveDescription.length === 0) {
    const fallback = options.fallbackDescription?.trim() ?? ''
    if (fallback.length === 0) {
      throw new Error(
        `pageDesign: page "${pageId}" has empty effectiveDescription; set blueprint node description before AI run.`,
      )
    }
    effectiveDescription = fallback
  }
  const planningTitle = summary.title.trim()
  const planningPath = summary.path.trim()
  return {
    summary, effectiveDescription,
    planningTitle: planningTitle.length > 0 ? planningTitle : pageId,
    planningPath: planningPath.length > 0 ? planningPath : `/${pageId}`,
  }
}

/** 供 inputContract 与单测使用的 systemPrompt 格式化。 */
export function formatPageDesignSystemPrompt(input: PageDesignRunInput): string {
  const effectiveDescription = input.effectiveDescription.trim()
  if (effectiveDescription.length === 0) {
    throw new Error('pageDesign systemPrompt requires effectiveDescription from readPlanningProjection.')
  }
  const planningTitle = input.planningTitle?.trim() ?? input.pageId
  const planningPath = input.planningPath?.trim() ?? `/${input.pageId}`
  const projectId = input.projectId?.trim() ?? APPLICATION_CATALOG_PROJECT_ID
  const run = input.requestId ? readPageDesignRunContext(input.requestId) : undefined
  const sharedHeader = [
    ...(run?.pageId === input.pageId && run.nodeId ? [`nodeId=${run.nodeId}`] : []),
    `projectId=${projectId}；pageId=${input.pageId}。`,
    '策划约束（readPlanningProjection.effectiveDescription）:',
    effectiveDescription,
    `用户本轮目标: ${input.description}`,
  ]
  if (isPageDesignDataSetOnlyMode(input.allowedOperations) && !input.scenarioId?.trim()) {
    throw new Error('pageDesign scenario operations require explicit scenarioId.')
  }
  return [
    `当前 pageDesign 页面: ${input.pageId}（${planningTitle}，path=${planningPath}）`,
    ...sharedHeader,
    '知识索引: DTS ClassModel（ProjectWorkspace → project.openPageDesign → PageTool；loadScenarioDefinitions → DataSet → DataView）。用 model_query / model_action_guide 读取正式契约后执行。',
    '工具参数: model_query 只用 kind / keyword / includeMembers；model_action_guide 只用 kind / actionName；禁止 member / select / query 旧参数。',
    ...pageDesignScriptSopLines(input),
    '模型依据为本次宿主提供的 ClassModel 清单及其同版本分片。',
  ].join('\n')
}

function pageDesignScriptSopLines(input: PageDesignRunInput): readonly string[] {
  const names = PAGE_TOOL_FILE_NAMES.filter(name => canDeliverPageFile(name, input.allowedOperations))
  const examples = names.map(name => `page.setFileText("${name}", ${name.split('.')[0]}Text)`)
  const pageInstruction = examples.length
    ? `仅修改以下页面文件：const page = this.project.openPageDesign(${JSON.stringify(input.pageId)}); ${examples.join('; ')}。`
    : '页面三文件本轮禁止修改。'
  const sceneDisabled = input.allowedOperations?.dataSet === false
  return [
    'model_script.script 是 JavaScript async function body；禁止 TS/JSX、import/export 和 function 包裹。',
    pageInstruction,
    ...(sceneDisabled ? ['本轮禁止加载或编辑场景定义。'] : input.scenarioId === undefined ? ['本轮未提供 scenarioId，禁止推断场景身份或读写场景配置。'] : [
      `场景定义: const definitions = await this.loadScenarioDefinitions({ scenarioId: ${JSON.stringify(input.scenarioId)} }); 返回正式元数据空间C，scenarioId参数是目标T，不能互换。通过DataTableBindingDefinition、DataViewDefinition、DataResourceRelationDefinition、DataViewCascadeDefinition、DataSpaceLayoutDefinition的DataView按需loadFromServer，读取成功后以DataView API编辑或取消；不得伪造模型身份、replaceRows或直接调用文件owner。`,
      '脚本只编辑本轮声明场景的正式定义视图，不调用保存或回执核验。交付阶段由宿主沿DataSet.saveChanges提交，由原查询资源处理冲突及真实回执；未加载记录不视为删除。场景配置不能写入工具三文件，不自动保存其他元数据草稿。',
    ]),
    '绑定按场景 ID、模型名称和视图 ID 构造为 scenarioId@modelName@viewId；正式模型名称取 modelBinding.modelName，原生本地模型取自身 tableName。只有页面调用明确声明 mainScenarioId 才允许局部 modelName@viewId。禁止用正式模型的配置表别名或物理来源名替代模型名称，禁止推断主场景、旧点号路径及不存在的 DataSetCrudTool。',
  ]
}

/** Page Design Editor Getter Options 的调用配置。 */
export type PageDesignEditorGetterOptions = Readonly<{
  /** 按 moduleInstanceId（即 requestId）返回 pageDesign 编辑器。 */
  getPageDesignEditor: (context: { moduleInstanceId: string }) => ProjectWorkspace
}>

/** Page Design Agent Workflow Binding Options 的调用配置。 */
export type PageDesignAgentWorkflowBindingOptions = PageDesignEditorGetterOptions & Readonly<{
  /** Node/E2E 可注入非 Worker knowledge provider；浏览器生产默认使用 Worker provider。 */
  knowledge?: ClassModelKnowledgeProvider
}>

export function resolvePageDesignProject(
  options: PageDesignAgentWorkflowBindingOptions,
  ctx: AiAgentRuntimeContext,
): ProjectWorkspace {
  const requestId = ctx.moduleInstanceId.trim()
  const runContext = readPageDesignRunContext(requestId)
  if (!requestId || runContext === undefined) throw new Error('PAGE_DESIGN_REQUEST_MISSING: 请求工作区上下文不存在')
  const editor = options.getPageDesignEditor({ moduleInstanceId: requestId })
  if (editor.project.getActivePage()?.pageId !== runContext.pageId) throw new Error('PAGE_DESIGN_REQUEST_MISMATCH: 活动页面已改变')
  return editor
}

export function evaluatePageDesignBeforeFunctionCall(
  editor: ProjectWorkspace,
  options: AiAgentBeforeFunctionCallOptions,
): AiAgentBeforeFunctionCallDirective {
  const requestId = options.moduleInstanceId.trim()
  const runContext = readPageDesignRunContext(requestId)
  if (runContext === undefined) return { status: 'reject', reason: 'PAGE_DESIGN_REQUEST_MISSING' }
  const pageId = runContext.pageId
  if (pageId.length === 0) {
    return { status: 'allow' }
  }
  try { runContext.assertCurrent?.() } catch (error) {
    return { status: 'reject', reason: String(error) }
  }
  const summary = resolvePageEntry(editor.project, pageId)
  if (!summary || (runContext.nodeId !== undefined && runContext.nodeId !== summary.nodeId)) {
    return {
      status: 'reject',
      reason: `pageDesign: no planning projection for pageId "${pageId}".`,
      fix: '先 readPlanningProjection，确认 pageId 存在于 pageDeliveries。',
    }
  }
  const gate = evaluatePageDesignMutationToolGate({
    toolName: options.toolName,
    summary,
    ...(runContext.allowedOperations === undefined
      ? {}
      : { allowedOperations: runContext.allowedOperations }),
    toolArgs: options.args,
  })
  if (gate.ok) {
    return { status: 'allow' }
  }
  return {
    status: 'reject',
    reason: gate.reason ?? 'pageDesign gate rejected mutation tool.',
    ...(gate.fix === undefined ? {} : { fix: gate.fix }),
  }
}

export {
  assertPageDesignRunGateAllowed,
  evaluatePageDesignMutationToolGate,
  readPageDesignGateState,
  validatePageDesignRunGate,
} from '@/services/page-design/page-design-gates'

export type {
  PageDesignGateState,
  PageDesignGateValidationResult,
} from '@/services/page-design/page-design-gates'

/** 仅供人工核对引用，不能据此认定已读取或固定了附件正文。 */
function reviewAttachment(ref: string | undefined): string {
  return ref?.trim() ? ` · 附件引用 ${JSON.stringify(ref)}（附件正文版本未核验）` : ''
}

/** 同页不同任务独立核对调用方式与逻辑依赖，模型排列不影响引用。 */
function capturePageInvocation(node: NonNullable<ReturnType<ProjectBlueprint['findNodeById']>>) {
  const {navigation, dataSpace} = node.toNodeData()
  const models = dataSpace?.models.map(item => item.metaName).sort() ?? []
  return () => {
    const current = node.toNodeData()
    const target = current.navigation
    const names = current.dataSpace?.models.map(item => item.metaName).sort() ?? []
    return navigation?.target === target?.target && navigation?.mobileTarget === target?.mobileTarget &&
      navigation?.publishInMenu === target?.publishInMenu && navigation?.openMode === target?.openMode &&
      dataSpace?.scenarioId === current.dataSpace?.scenarioId && models.length === names.length &&
      models.every((name,index) => name === names[index])
  }
}
