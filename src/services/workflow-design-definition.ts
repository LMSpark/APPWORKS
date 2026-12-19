/**
 * @module app:services/workflow-design-definition
 * 职责：由 workflow 设计稿派生 AgentWorkflowDefinition：规范化变量、能力、运行时绑定、节点与连线，并附带发布就绪校验结果。
 * 边界：设计稿类型、占位常量与发布就绪问题检查归 `workflow-designs.ts`；本模块不读写文件、不执行 Agent workflow 运行时，定义的保存走 AgentWorkflowFiles 投影 DataView。
 * AI用途：排查 definition.json 的节点/连线/runtimeBinding 与设计稿不一致，或 ClassModel model context 规范化问题时，用本模块定位。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import {assertAgentWorkflowDefinition, createAgentWorkflowDefinitionValidation} from '@spark-appworks/spark-ai/agent'
import type * as SparkAgent from '@spark-appworks/spark-ai/agent'
import {
  PLACEHOLDER_MODEL_CLASS_NAME,
  PLACEHOLDER_MODEL_ID,
  PLACEHOLDER_MODEL_ROOT_CLASS_NAME,
  PLACEHOLDER_RUNTIME_ID,
  PLACEHOLDER_VALIDATION_ACTION_NAME,
  collectDefinitionPublishIssues,
  formatJson,
  parseWorkflowDesignJson,
  createPlaceholderBusinessNodeModel,
  isDefinitionNodeType,
  readNonBlankText,
} from './workflow-designs'
import type {
  JsonRecord,
  WorkflowDesignCapability,
  WorkflowDesignDocument,
  WorkflowDesignGraphLine,
  WorkflowDesignGraphNode,
  WorkflowDesignLineData,
  WorkflowDesignNodeData,
  WorkflowDesignVariable,
} from './workflow-designs'

/** 从设计稿生成定义时指定的发布时刻。 */
export type CreateAgentWorkflowDefinitionFromDesignOptions = {
  /** 从设计生成发布定义时记录的时间。 */
  publishedAt?: string
}

type CreateWorkflowDefinitionNodeCommand<
  TType extends SparkAgent.AgentWorkflowGraphNodeType,
  TData extends SparkAgent.AgentWorkflowJsonRecord,
> = Readonly<{
  id: string
  type: TType
  data: TData
  position: WorkflowDesignGraphNode['position']
}>

export function createAgentWorkflowDefinitionFromDesign(
  document: WorkflowDesignDocument,
  options: CreateAgentWorkflowDefinitionFromDesignOptions = {},
): SparkAgent.AgentWorkflowDefinition {
  const issues = collectDefinitionPublishIssues(document)
  const validation = createAgentWorkflowDefinitionValidation(issues)
  const workflowExtras = normalizeDefinitionWorkflowExtras(document.workflow)
  return {
    kind: 'agent.workflow',
    version: 1,
    workflowId: document.workflow.id,
    source: {
      designKind: document.kind,
      designId: document.id,
      designVersion: document.version,
    },
    workflow: {
      ...workflowExtras,
      variables: normalizeDefinitionVariables(document.workflow.variables),
      capabilities: normalizeDefinitionCapabilities(document.workflow.capabilities),
      runtimeBinding: normalizeWorkflowRuntimeBinding(document.workflow.runtimeBinding),
      graph: {
        nodes: document.workflow.graph.nodes.map(toDefinitionNode),
        lines: document.workflow.graph.lines.map(toDefinitionLine),
      },
    },
    x_spark: {
      schema: 'spark.agent.workflow.definition.v1',
      publishedAt: options.publishedAt ?? new Date().toISOString(),
      validation,
    },
  }
}

/** 从已保存设计派生发布正文，编译诊断和正式运行结构均通过后才允许写入。 */
export function buildPublishedWorkflowContent(source: string): string {
  const definition = createAgentWorkflowDefinitionFromDesign(parseWorkflowDesignJson(source))
  if (definition.x_spark.validation.status === 'invalid') {
    throw new Error(definition.x_spark.validation.issues.find(issue => issue.severity === 'error')?.message ?? 'definition 校验未通过')
  }
  assertAgentWorkflowDefinition(definition)
  return formatJson(definition)
}

function normalizeDefinitionWorkflowExtras(workflow: WorkflowDesignDocument['workflow']): JsonRecord {
  const extras: JsonRecord = {}
  for (const [key, value] of Object.entries(workflow)) {
    if (
      key === 'id'
      || key === 'version'
      || key === 'variables'
      || key === 'capabilities'
      || key === 'runtimeBinding'
      || key === 'graph'
    ) continue
    extras[key] = value
  }
  return extras
}

function normalizeDefinitionVariables(value: WorkflowDesignVariable[] | undefined): readonly SparkAgent.AgentWorkflowVariable[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(variable => typeof variable.name === 'string' && variable.name.trim().length > 0)
    .map((variable): SparkAgent.AgentWorkflowVariable => ({
      name: variable.name.trim(),
      ...(typeof variable.title === 'string' && variable.title.trim().length > 0
        ? { title: variable.title.trim() }
        : {}),
      ...(typeof variable.required === 'boolean' ? { required: variable.required } : {}),
      ...(isRecord(variable.schema) ? { schema: variable.schema } : {}),
      ...(Object.prototype.hasOwnProperty.call(variable, 'defaultValue') ? { defaultValue: variable.defaultValue } : {}),
    }))
}

function normalizeDefinitionCapabilities(value: WorkflowDesignCapability[] | undefined): readonly SparkAgent.AgentWorkflowCapability[] {
  return normalizeCapabilities(value, 'workflow')
}

function toDefinitionNode(node: WorkflowDesignGraphNode): SparkAgent.AgentWorkflowGraphNode {
  const type = resolveDefinitionNodeType(node)
  if (type === 'start') {
    return createWorkflowDefinitionNode({
      id: node.id,
      type,
      data: normalizeNodeDataForDefinition(type, node.data),
      position: node.position,
    })
  }
  if (type === 'output') {
    return createWorkflowDefinitionNode({
      id: node.id,
      type,
      data: normalizeNodeDataForDefinition(type, node.data),
      position: node.position,
    })
  }
  return createWorkflowDefinitionNode({
    id: node.id,
    type: 'node',
    data: normalizeNodeDataForDefinition('node', node.data),
    position: node.position,
  })
}

function toDefinitionLine(line: WorkflowDesignGraphLine): SparkAgent.AgentWorkflowGraphLine {
  const data = definitionWorkflowDesignLineData(line.data)
  return {
    id: line.id ?? `${line.from.nodeId}-${line.to.nodeId}`,
    from: line.from,
    to: line.to,
    ...(line.type === undefined ? {} : { type: line.type }),
    ...(data === undefined ? {} : { data }),
  }
}

function normalizeWorkflowRuntimeBinding(
  value: SparkAgent.AgentWorkflowNodeRuntimeBinding | undefined,
): SparkAgent.AgentWorkflowNodeRuntimeBinding {
  if (value !== undefined) return value
  return {
    registration: {
      alias: PLACEHOLDER_RUNTIME_ID,
      moduleId: PLACEHOLDER_RUNTIME_ID,
      businessId: PLACEHOLDER_RUNTIME_ID,
    },
    inputContract: {
      identityField: 'input',
      messageField: 'input',
      paramsSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      readonlySteps: [],
    },
    systemPrompt: {
      template: 'spark.placeholder.prompt',
      conditionalHints: [],
    },
    modelProjectionRef: {
      kind: 'dts-class-model',
      rootClassName: PLACEHOLDER_MODEL_ROOT_CLASS_NAME,
      manifestUrlRef: 'dts-class-model',
    },
    executableRef: {
      kind: 'js-module',
      moduleSpecifier: 'spark.placeholder.module',
      exportName: PLACEHOLDER_MODEL_CLASS_NAME,
    },
    resolveInstance: {
      editorSource: PLACEHOLDER_RUNTIME_ID,
      identityField: 'input',
    },
  }
}

function normalizeDefinitionNodePosition(
  position: WorkflowDesignGraphNode['position'],
): SparkAgent.AgentWorkflowNodePosition | undefined {
  const x = position?.x
  const y = position?.y
  if (typeof x !== 'number' || typeof y !== 'number') return undefined
  return { x, y }
}

function createWorkflowDefinitionNode<
  TType extends SparkAgent.AgentWorkflowGraphNodeType,
  TData extends SparkAgent.AgentWorkflowJsonRecord,
>(
  command: CreateWorkflowDefinitionNodeCommand<TType, TData>,
): SparkAgent.AgentWorkflowGraphNodeBase<TType, TData> {
  const position = normalizeDefinitionNodePosition(command.position)
  if (position === undefined) {
    return {
      id: command.id,
      type: command.type,
      data: command.data,
    }
  }
  return {
    id: command.id,
    type: command.type,
    data: command.data,
    position,
  }
}

function normalizeNodeDataForDefinition(
  type: 'start',
  value: WorkflowDesignNodeData | undefined,
): SparkAgent.AgentWorkflowStartNodeData
function normalizeNodeDataForDefinition(
  type: 'node',
  value: WorkflowDesignNodeData | undefined,
): SparkAgent.AgentWorkflowBusinessNodeData
function normalizeNodeDataForDefinition(
  type: 'output',
  value: WorkflowDesignNodeData | undefined,
): SparkAgent.AgentWorkflowOutputNodeData
function normalizeNodeDataForDefinition(
  type: SparkAgent.AgentWorkflowGraphNodeType,
  value: WorkflowDesignNodeData | undefined,
): SparkAgent.AgentWorkflowGraphNode['data'] {
  const data = value === undefined ? {} : { ...value }
  delete data.loop
  delete data.iteration
  delete data['toolParameters']
  delete data['inputMapping']
  delete data['outputMapping']
  delete data['provider']
  delete data['toolName']
  delete data['workflowRef']
  delete data.x_spark
  const title = readTitle(data, defaultNodeTitleForType(type))
  const optionalCapabilities = normalizeOptionalCapabilities(data['capabilities'], 'node')
  if (type === 'start') {
    return {
      type,
      title,
      ...(isRecord(data['inputs']) ? { inputs: data['inputs'] } : {}),
      ...(isRecord(data['projection']) ? { projection: data['projection'] } : {}),
      ...(isRecord(data['validation']) ? { validation: data['validation'] } : {}),
      ...(isRecord(data['state']) ? { state: data['state'] } : {}),
      ...(optionalCapabilities === undefined ? {} : { capabilities: optionalCapabilities }),
    }
  }
  if (type === 'node') {
    const models = normalizeBusinessNodeModels(data['models'])
    const primaryModel = models[0] ?? createPlaceholderBusinessNodeModel()
    return {
      type,
      title,
      models,
      inputs: isRecord(data['inputs']) ? data['inputs'] : {},
      outputs: isRecord(data['outputs']) ? data['outputs'] : {},
      llm: normalizeBusinessNodeLlm(data['llm'], primaryModel),
      validation: normalizeBusinessNodeValidation(data['validation'], primaryModel.className),
      ...(isRecord(data['state']) ? { state: data['state'] } : {}),
      ...(isRecord(data['result']) ? { result: data['result'] } : {}),
      ...(optionalCapabilities === undefined ? {} : { capabilities: optionalCapabilities }),
    }
  }
  return {
    type,
    title,
    outputs: isRecord(data['outputs']) ? data['outputs'] : {},
    ...(isRecord(data['upstreamValidation']) ? { upstreamValidation: data['upstreamValidation'] } : {}),
    ...(isRecord(data['validation']) ? { validation: data['validation'] } : {}),
    ...(isRecord(data['state']) ? { state: data['state'] } : {}),
    ...(isRecord(data['result']) ? { result: data['result'] } : {}),
    ...(optionalCapabilities === undefined ? {} : { capabilities: optionalCapabilities }),
  }
}

function normalizeBusinessNodeModels(value: unknown): readonly SparkAgent.AgentWorkflowModelContext[] {
  if (!Array.isArray(value)) return [createPlaceholderBusinessNodeModel()]
  const models = value
    .filter(isRecord)
    .map(normalizeBusinessNodeModel)
  return models.length === 0 ? [createPlaceholderBusinessNodeModel()] : models
}

function normalizeBusinessNodeModel(model: JsonRecord): SparkAgent.AgentWorkflowModelContext {
  const id = readNonBlankText(model['id']) ?? PLACEHOLDER_MODEL_ID
  const sourceRef = readNonBlankText(model['sourceRef'])
  const role = readNonBlankText(model['role'])
  const completion = isRecord(model['completion']) ? model['completion'] : undefined
  const completionMemberName = readNonBlankText(completion?.['memberName'])
  return {
    id,
    rootClassName: readNonBlankText(model['rootClassName']) ?? PLACEHOLDER_MODEL_ROOT_CLASS_NAME,
    className: readNonBlankText(model['className']) ?? PLACEHOLDER_MODEL_CLASS_NAME,
    ...(sourceRef === undefined ? {} : { sourceRef }),
    ...(Array.isArray(model['via'])
      ? { via: model['via'].filter(isRecord).map(normalizeBusinessNodeModelVia) }
      : {}),
    ...(role === undefined ? {} : { role }),
    ...(completionMemberName === undefined
      ? {}
      : {
        completion: {
          memberName: completionMemberName,
          ...(completion?.['returnContract'] === 'boolean-or-reason'
            ? { returnContract: 'boolean-or-reason' as const }
            : {}),
        },
      }),
  }
}

function normalizeBusinessNodeModelVia(value: JsonRecord): SparkAgent.AgentWorkflowModelVia {
  const sourceRef = readNonBlankText(value['sourceRef'])
  return {
    memberName: readNonBlankText(value['memberName']) ?? '',
    ...(value['kind'] === 'attribute' || value['kind'] === 'method' ? { kind: value['kind'] } : {}),
    ...(sourceRef === undefined ? {} : { sourceRef }),
  }
}

function normalizeBusinessNodeLlm(
  value: unknown,
  model: SparkAgent.AgentWorkflowModelContext,
): SparkAgent.AgentWorkflowLlmWork {
  const llm = isRecord(value) ? value : {}
  return {
    task: isRecord(llm['task']) ? llm['task'] : {
      goal: '',
      requirements: {},
      contextInputs: {},
    },
    knowledge: isRecord(llm['knowledge']) ? llm['knowledge'] : {
      rootClassName: model.rootClassName,
      className: model.className,
      allowedActions: [],
      readableAttributes: [],
    },
    functionCalling: isRecord(llm['functionCalling']) ? llm['functionCalling'] : {
      mode: 'freeWithinModelContext',
      constraints: [],
    },
    output: isRecord(llm['output']) ? llm['output'] : {
      structuredResult: {},
      handoffToValidation: true,
    },
  }
}

function normalizeBusinessNodeValidation(
  value: unknown,
  fallbackClassName: string,
): SparkAgent.AgentWorkflowNodeValidation {
  const validation = isRecord(value) ? value : {}
  const action = isRecord(validation['action']) ? validation['action'] : {}
  const status = readNonBlankText(validation['status'])
  return {
    action: {
      className: readNonBlankText(action['className']) ?? fallbackClassName,
      actionName: readNonBlankText(action['actionName']) ?? PLACEHOLDER_VALIDATION_ACTION_NAME,
      inputProjection: isRecord(action['inputProjection']) ? action['inputProjection'] : {},
      expectedResult: isRecord(action['expectedResult']) ? action['expectedResult'] : {},
    },
    ...(status === undefined ? {} : { status }),
    ...(Array.isArray(validation['issues'])
      ? { issues: validation['issues'].filter(isRecord) }
      : {}),
  }
}

function resolveDefinitionNodeType(node: WorkflowDesignGraphNode): SparkAgent.AgentWorkflowGraphNodeType {
  const dataType = node.data?.type
  if (isDefinitionNodeType(dataType)) return dataType
  if (isDefinitionNodeType(node.type)) return node.type
  return 'node'
}

function definitionWorkflowDesignLineData(data: WorkflowDesignLineData | undefined): JsonRecord | undefined {
  if (data === undefined) return undefined
  const { visual: _visual, ...definitionData } = data
  return Object.keys(definitionData).length === 0 ? undefined : definitionData
}

function defaultNodeTitleForType(type: SparkAgent.AgentWorkflowGraphNodeType): string {
  if (type === 'node') return 'Business Node'
  return type.charAt(0).toUpperCase() + type.slice(1)
}

function readTitle(data: JsonRecord, fallback: string): string {
  const title = readNonBlankText(data['title'])
  return title ?? fallback
}

function normalizeOptionalCapabilities(value: unknown, fallbackScope: string): readonly SparkAgent.AgentWorkflowCapability[] | undefined {
  if (value === undefined) return undefined
  return normalizeCapabilities(value, fallbackScope)
}

function normalizeCapabilities(value: unknown, fallbackScope: string): readonly SparkAgent.AgentWorkflowCapability[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(isRecord)
    .map((capability): SparkAgent.AgentWorkflowCapability | null => {
      const id = readNonBlankText(capability['id'])
      const title = readNonBlankText(capability['title'])
      const description = readNonBlankText(capability['description'])
      if (id === undefined || title === undefined || description === undefined) return null
      const scope = readNonBlankText(capability['scope']) ?? fallbackScope
      return {
        id,
        title,
        scope,
        description,
        ...(isRecord(capability['inputs']) ? { inputs: capability['inputs'] } : {}),
        ...(isRecord(capability['outputs']) ? { outputs: capability['outputs'] } : {}),
        ...(Array.isArray(capability['constraints'])
          ? { constraints: capability['constraints'].filter((item): item is string => typeof item === 'string' && item.trim().length > 0) }
          : {}),
      }
    })
    .filter((capability): capability is SparkAgent.AgentWorkflowCapability => capability !== null)
}
