import {createHash} from 'node:crypto'
import planningDefinition from '../../../config/agent-workflows/lmspark/homepage/agent.workflow.projectPlanning/definition.json'
import {activatePageDesignAgentWorkflow, activateProjectPlanningAgentWorkflow, createAppAgentWorkflowRuntimeBindings} from '@/services/ai/agent-workflow-bindings'
import {createAiAgentHost} from '@spark-appworks/spark-ai/agent'
import pageDefinition from '../../../config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/definition.json'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const lowcodeRuntimeMock = vi.hoisted(() => ({
  fileOwner: {readDocument: vi.fn(), dispose: vi.fn()},
  createFileOwner: vi.fn(),
}))

vi.mock('@/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-owner', () => ({
  createAgentWorkflowFileDataViewOwner: lowcodeRuntimeMock.createFileOwner,
}))

import {createAgentWorkflowDefinitionFromDesign} from '@/services/workflow-design-definition'
import {
  addWorkflowDesignLine,
  createWorkflowDesignNode,
  readWorkflowDefinition,
  type WorkflowDesignDocument,
} from '@/services/workflow-designs'

function createDesign(): WorkflowDesignDocument {
  return {
    kind: 'agent.workflow.design',
    version: 1,
    id: 'agent.workflow.test',
    workflow: {
      id: 'agent.workflow.test',
      version: 1,
      variables: [
        { name: 'requirement', required: true },
      ],
      capabilities: [
        {
          id: 'demo.workflow',
          title: 'Demo Workflow',
          scope: 'workflow',
          description: 'Run the demo workflow.',
          constraints: [],
        },
      ],
      runtimeBinding: {
        registration: {
          alias: 'demo',
          moduleId: 'demo',
          businessId: 'demo',
        },
        inputContract: {
          identityField: 'requirement',
          messageField: 'requirement',
          paramsSchema: {
            type: 'object',
            properties: {
              requirement: { type: 'string' },
            },
            required: ['requirement'],
            additionalProperties: false,
          },
          readonlySteps: [],
        },
        systemPrompt: {
          template: 'Demo prompt: {{ requirement }}',
          conditionalHints: [],
        },
        modelProjectionRef: {
          kind: 'dts-class-model',
          rootClassName: 'DemoModel',
          manifestUrlRef: 'dts-class-model',
        },
        executableRef: {
          kind: 'js-module',
          moduleSpecifier: './demo-model.js',
          exportName: 'DemoModel',
        },
        resolveInstance: {
          editorSource: 'demo',
          identityField: 'requirement',
        },
        beforeFunctionCall: {
          gateRules: [
            { kind: 'demoGate' },
          ],
        },
        executionToolNames: ['model_script'],
        planWithoutToolMarkers: ['runDemo'],
        agentCompleteMethodName: 'validateDemo',
      },
      graph: {
        nodes: [
          {
            id: 'start',
            type: 'start',
            data: { type: 'start', title: 'Start' },
          },
          {
            id: 'node.model',
            type: 'node',
            data: {
              type: 'node',
              title: 'Business Node',
              models: [
                {
                  id: 'node.model.model',
                  rootClassName: 'DemoModel',
                  className: 'DemoModel',
                  sourceRef: '$',
                  completion: {
                    memberName: 'validateDemo',
                    returnContract: 'boolean-or-reason',
                  },
                },
              ],
              inputs: {
                requirement: '{{ start.requirement }}',
              },
              outputs: {
                result: 'node.result',
              },
              llm: {
                task: {
                  goal: 'Run demo requirement.',
                  requirements: {
                    requirement: '{{ start.requirement }}',
                  },
                  contextInputs: {},
                },
                knowledge: {
                  rootClassName: 'DemoModel',
                  className: 'DemoModel',
                  allowedActions: ['runDemo', 'validateDemo'],
                  readableAttributes: ['result'],
                },
                functionCalling: {
                  mode: 'freeWithinModelContext',
                  constraints: [],
                },
                output: {
                  structuredResult: {
                    result: 'node.result',
                  },
                  handoffToValidation: true,
                },
              },
              validation: {
                action: {
                  className: 'DemoModel',
                  actionName: 'validateDemo',
                  inputProjection: {
                    result: 'node.result',
                  },
                  expectedResult: {
                    ok: true,
                  },
                },
                status: 'draft',
                issues: [],
              },
              capabilities: [
                {
                  id: 'demo.execute',
                  title: 'Execute Demo',
                  scope: 'node',
                  description: 'Execute the demo module with the supplied requirement.',
                  inputs: {
                    requirement: '{{ start.requirement }}',
                  },
                  outputs: {
                    result: 'node.result',
                  },
                  constraints: [],
                },
              ],
            },
          },
          {
            id: 'output',
            type: 'output',
            data: {
              type: 'output',
              title: 'Output',
              outputs: {
                result: '{{ node.model.result }}',
              },
              capabilities: [],
            },
          },
        ],
        lines: [
          {
            id: 'line.start.node',
            from: { nodeId: 'start', modelId: '$workflow', memberName: 'requirement' },
            to: { nodeId: 'node.model', modelId: 'node.model.model', memberName: 'requirement' },
          },
          {
            id: 'line.node.output',
            from: { nodeId: 'node.model', modelId: 'node.model.model', memberName: 'result' },
            to: { nodeId: 'output', modelId: '$workflow', memberName: 'result' },
          },
        ],
        viewport: { x: 0, y: 0, zoom: 1 },
      },
    },
    x_spark: {
      schema: 'spark.agent.workflow.design.v1',
      designer: { title: 'Agent Workflow' },
      draft: { status: 'draft', dirtyPaths: [] },
      validation: { status: 'unknown', issues: [] },
    },
  }
}

describe('workflow design helpers', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PAGE_DESIGN_WORKFLOW_DIRECTORY','page-design')
    vi.stubEnv('VITE_PROJECT_PLANNING_WORKFLOW_DIRECTORY','project-planning')
    vi.clearAllMocks()
    lowcodeRuntimeMock.createFileOwner.mockResolvedValue(lowcodeRuntimeMock.fileOwner)
  })

  it('adds a default line in a selected graph', () => {
    const design = createDesign()
    const graph = design.workflow.graph

    const line = addWorkflowDesignLine(graph, 'start', 'output')
    expect(line.id).toBe('line.start.output')
    expect(line.from.dock).toBe(0)
    expect(line.to.dock).toBe(0)
    expect(graph.lines.some(item => item === line)).toBe(true)
  })

  it('creates business and boundary nodes in the selected graph', () => {
    const design = createDesign()
    const graph = design.workflow.graph

    const node = createWorkflowDesignNode(graph, {
      nodeKind: 'node',
      id: 'node.next',
      title: 'Next Business Node',
    })
    const output = createWorkflowDesignNode(graph, {
      nodeKind: 'output',
      id: 'output.next',
      title: 'Next Output',
    })

    expect(node.type).toBe('node')
    expect(node.data).toMatchObject({
      type: 'node',
      models: [
        expect.objectContaining({
          rootClassName: 'spark.placeholder.RootModel',
          className: 'spark.placeholder.Model',
        }),
      ],
      inputs: {},
      outputs: {},
      llm: expect.objectContaining({
        functionCalling: expect.objectContaining({
          mode: 'freeWithinModelContext',
        }),
      }),
      validation: expect.objectContaining({
        action: expect.objectContaining({
          actionName: 'spark.placeholder.validate',
        }),
      }),
      capabilities: [],
    })
    expect(output.type).toBe('output')
    expect(output.data).toMatchObject({
      type: 'output',
      outputs: {},
      capabilities: [],
    })
  })

  it('keeps design-only line visuals out of the published definition', () => {
    const design = createDesign()
    const line = design.workflow.graph.lines[0]
    if (line === undefined) throw new Error('missing line')
    line.data = {
      relation: 'default',
      visual: {
        lineType: 'straight',
        controlPoints: [{ x: 10, y: 20 }],
      },
    }

    const definition = createAgentWorkflowDefinitionFromDesign(design)

    expect(definition.workflow.graph.lines[0]?.data).toEqual({ relation: 'default' })
  })

  it('publishes workflow graph into an AgentWorkflowDefinition', () => {
    const definition = createAgentWorkflowDefinitionFromDesign(createDesign(), {
      publishedAt: '2026-06-16T00:00:00.000Z',
    })

    expect(definition).toMatchObject({
      kind: 'agent.workflow',
      version: 1,
      workflowId: 'agent.workflow.test',
      source: {
        designKind: 'agent.workflow.design',
        designId: 'agent.workflow.test',
        designVersion: 1,
      },
      workflow: {
        runtimeBinding: expect.objectContaining({
          registration: expect.objectContaining({
            alias: 'demo',
            moduleId: 'demo',
          }),
          modelProjectionRef: expect.objectContaining({
            rootClassName: 'DemoModel',
          }),
        }),
        variables: [
          { name: 'requirement', required: true },
        ],
        capabilities: [
          expect.objectContaining({
            id: 'demo.workflow',
            scope: 'workflow',
          }),
        ],
        graph: {
          nodes: [
            expect.objectContaining({ id: 'start', type: 'start' }),
            expect.objectContaining({
              id: 'node.model',
              type: 'node',
              data: expect.objectContaining({
                models: [
                  expect.objectContaining({
                    rootClassName: 'DemoModel',
                    className: 'DemoModel',
                    completion: {
                      memberName: 'validateDemo',
                      returnContract: 'boolean-or-reason',
                    },
                  }),
                ],
                inputs: {
                  requirement: '{{ start.requirement }}',
                },
                outputs: {
                  result: 'node.result',
                },
                llm: expect.objectContaining({
                  functionCalling: expect.objectContaining({
                    mode: 'freeWithinModelContext',
                  }),
                }),
                validation: expect.objectContaining({
                  action: expect.objectContaining({
                    className: 'DemoModel',
                    actionName: 'validateDemo',
                  }),
                }),
              }),
            }),
            expect.objectContaining({ id: 'output', type: 'output' }),
          ],
          lines: [
            expect.objectContaining({
              id: 'line.start.node',
              from: { nodeId: 'start', modelId: '$workflow', memberName: 'requirement' },
              to: { nodeId: 'node.model', modelId: 'node.model.model', memberName: 'requirement' },
            }),
            expect.objectContaining({
              id: 'line.node.output',
              from: { nodeId: 'node.model', modelId: 'node.model.model', memberName: 'result' },
              to: { nodeId: 'output', modelId: '$workflow', memberName: 'result' },
            }),
          ],
        },
      },
      x_spark: {
        schema: 'spark.agent.workflow.definition.v1',
        publishedAt: '2026-06-16T00:00:00.000Z',
        validation: {
          status: 'valid',
          issues: [],
        },
      },
    })
    expect('factory' in definition).toBe(false)
    expect('process' in definition).toBe(false)
  })

  it('marks legacy design fields as invalid during publish', () => {
    const design = createDesign() as WorkflowDesignDocument & { app?: unknown; factory?: unknown }
    design.app = { mode: 'workflow' }
    design.workflow.graph.nodes[1]!.data = {
      type: 'tool',
      title: 'Legacy',
      tool_name: 'single_model_edit',
    }

    const definition = createAgentWorkflowDefinitionFromDesign(design)

    expect(definition.x_spark.validation.status).toBe('invalid')
    expect(definition.x_spark.validation.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_DESIGN_FIELD',
        path: 'design.app',
      }),
      expect.objectContaining({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_NODE',
        nodeId: 'node.model',
      }),
    ]))
  })

  it('marks business nodes without projected completion members as invalid during publish', () => {
    const design = createDesign()
    const models = design.workflow.graph.nodes[1]!.data!.models as Array<Record<string, unknown>>
    delete models[0]!['completion']

    const definition = createAgentWorkflowDefinitionFromDesign(design)

    expect(definition.x_spark.validation.status).toBe('invalid')
    expect(definition.x_spark.validation.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        severity: 'error',
        code: 'AGENT_WORKFLOW_MODEL_COMPLETION_MISSING',
        nodeId: 'node.model',
        path: 'workflow.graph.node.model.data.models[0].completion.memberName',
      }),
    ]))
  })

  it('validates nodes inside loop sub-graphs with their nested scope path', () => {
    const design = createDesign()
    design.workflow.graph.nodes[1]!.data!.loop = {subGraph: {nodes: [{id: 'inner', type: 'custom', data: {type: 'task'}}], lines: []}}

    const definition = createAgentWorkflowDefinitionFromDesign(design)

    expect(definition.x_spark.validation.issues).toEqual(expect.arrayContaining([expect.objectContaining({
      code: 'AGENT_WORKFLOW_LEGACY_NODE_TYPE',
      nodeId: 'inner',
      path: 'workflow.graph.node.model.loop.subGraph.inner.type',
    })]))
  })

  it.each(['alias', 'module', 'editor', 'valid'])('binds the activated page host to the exact definition (%s)', async mode => {
    const definition = structuredClone(pageDefinition)
    const binding = definition.workflow.runtimeBinding
    if (mode === 'alias') binding.registration.alias = 'projectPlanning'
    if (mode === 'module') binding.registration.moduleId = 'projectPlanning'
    if (mode === 'editor') binding.resolveInstance.editorSource = 'projectPlanning'
    const text = `${JSON.stringify(definition, null, 2)}\r\n`
    lowcodeRuntimeMock.fileOwner.readDocument.mockResolvedValue(text)
    const host = createAiAgentHost({turnCallbacks: {
      executeTurn: async () => ({text: '', toolCalls: []}), appendMessages: async () => {},
    }})
    const knowledge = {
      query: () => ({rootClassName: binding.modelProjectionRef.rootClassName, results: []}),
      modelGuide: () => '', attributeGuide: () => '', methodGuide: () => '',
    }
    const activation = activatePageDesignAgentWorkflow({host, knowledge, getPageDesignEditor: () => {throw Error('not running')}})
    if (mode !== 'valid') {
      await expect(activation).rejects.toThrow('AGENT_WORKFLOW_TASK_MISMATCH')
      expect(host.listRegistrations()).toHaveLength(0)
      return
    }
    const result = await activation
    expect(result.host.has('pageDesign')).toBe(true)
    expect(result.source).toMatchObject({
      directoryKey: 'page-design', workflowId: definition.workflowId,
      designId: definition.source.designId, designSchema: definition.source.designVersion,
      sha256: createHash('sha256').update(text).digest('hex'),
    })
  })

  it('reads definition.json through the registered DataView owner', async () => {
    const definition = createAgentWorkflowDefinitionFromDesign(createDesign())
    lowcodeRuntimeMock.fileOwner.readDocument.mockResolvedValue(JSON.stringify(definition))

    const readResult = await readWorkflowDefinition('agent.workflow.test')

    expect(readResult.definition).toStrictEqual(definition)
    expect(lowcodeRuntimeMock.createFileOwner).toHaveBeenCalledOnce()
    expect(lowcodeRuntimeMock.fileOwner.readDocument).toHaveBeenCalledWith('agent.workflow.test', 'definition.json')
    expect(lowcodeRuntimeMock.fileOwner.dispose).toHaveBeenCalledOnce()
  })
  it.each(['pageDesign', 'projectPlanning'])('checks the actual tool gate on every new %s host', async task => {
    const definition = structuredClone(task === 'pageDesign' ? pageDefinition : planningDefinition)
    const binding = definition.workflow.runtimeBinding
    const rules = binding.beforeFunctionCall.gateRules
    const knowledge = {
      query: () => ({rootClassName: binding.modelProjectionRef.rootClassName, results: []}),
      modelGuide: () => '', attributeGuide: () => '', methodGuide: () => '',
    }
    const editor = (): never => { throw Error('not running') }
    const start = (text: string) => {
      lowcodeRuntimeMock.fileOwner.readDocument.mockResolvedValueOnce(text)
      const host = createAiAgentHost({turnCallbacks: {
        executeTurn: async () => ({text: '', toolCalls: []}), appendMessages: async () => {},
      }})
      const activation = task === 'pageDesign'
        ? activatePageDesignAgentWorkflow({host, knowledge, getPageDesignEditor: editor})
        : activateProjectPlanningAgentWorkflow({host, knowledge, getProjectPlanningEditor: editor})
      return {host, activation}
    }
    const original = JSON.stringify(definition)
    const first = await start(original).activation
    expect(first.source.directoryKey).toBe(task==='pageDesign'?'page-design':'project-planning')
    for (const gate of [undefined, {gateRules: rules.slice(1)}, {gateRules: [...rules, {kind: 'otherTask'}]}]) {
      const text = JSON.stringify(definition, (key, value) => key === 'beforeFunctionCall' ? gate : value)
      const {host, activation} = start(text)
      await expect(activation).rejects.toThrow('AGENT_WORKFLOW_TASK_MISMATCH')
      expect(host.listRegistrations()).toHaveLength(0)
    }
    for (const invalid of ['missing','different','invalid']) {
      const text = JSON.stringify(definition, (key, value) => {
        if (key === 'agentCompleteMethodName' && invalid !== 'invalid') {
          return invalid === 'missing' ? undefined : task === 'pageDesign' ? 'completeProjectPlanning' : 'completePageDesign'
        }
        return key === 'x_spark' && invalid === 'invalid'
          ? {...definition.x_spark,validation:{status:'invalid',issues:[]}} : value
      })
      const {host, activation} = start(text)
      await expect(activation).rejects.toThrow('AGENT_WORKFLOW_TASK_MISMATCH')
      expect(host.listRegistrations()).toHaveLength(0)
    }
    binding.systemPrompt.template = '按更新后的工单需求生成候选。'
    const revised = JSON.stringify(definition, null, 2)
    const next = await start(revised).activation
    expect(next.source.sha256).toBe(createHash('sha256').update(revised).digest('hex'))
    expect(first.source.sha256).toBe(createHash('sha256').update(original).digest('hex'))
    expect(first.host.has(task)).toBe(true)
    expect(lowcodeRuntimeMock.fileOwner.dispose).toHaveBeenCalledTimes(8)
  })
  it.each(['','agent.workflow.pageDesign','unknown','../page',' key '])('拒绝不可定位的页面任务目录 %j，不读取其他任务',async key=>{
    vi.stubEnv('VITE_PAGE_DESIGN_WORKFLOW_DIRECTORY',key)
    const host=createAiAgentHost({turnCallbacks:{
      executeTurn:async()=>({text:'',toolCalls:[]}),appendMessages:async()=>{},
    }})
    await expect(activatePageDesignAgentWorkflow({host,getPageDesignEditor:()=>{throw Error('not running')}}))
      .rejects.toThrow(key?'AGENT_WORKFLOW_ID_UNSUPPORTED':'AGENT_WORKFLOW_DIRECTORY_MISSING')
    expect(lowcodeRuntimeMock.createFileOwner).not.toHaveBeenCalled()
    expect(host.listRegistrations()).toHaveLength(0)
  })

  for (const task of ['pageDesign','projectPlanning'] as const) {
    it.each(['business','input','instance','both','message','model','executable','paired','manifest'])(
      `rejects mismatched ${task} host binding before registration (%s)`, async field => {
        const definition = structuredClone(task === 'pageDesign' ? pageDefinition : planningDefinition)
        const binding = definition.workflow.runtimeBinding
        const other = (task === 'pageDesign' ? planningDefinition : pageDefinition).workflow.runtimeBinding
        if (field === 'manifest') binding.modelProjectionRef.manifestUrlRef = 'other'
        if (field === 'business') binding.registration.businessId = other.registration.businessId
        if (field === 'input' || field === 'both') binding.inputContract.identityField = other.inputContract.identityField
        if (field === 'instance' || field === 'both') binding.resolveInstance.identityField = other.resolveInstance.identityField
        if (field === 'message') binding.inputContract.messageField = other.inputContract.messageField
        if (field === 'model' || field === 'paired') binding.modelProjectionRef.rootClassName = other.modelProjectionRef.rootClassName
        if (field === 'executable' || field === 'paired') binding.executableRef.exportName = other.executableRef.exportName
        lowcodeRuntimeMock.fileOwner.readDocument.mockResolvedValueOnce(JSON.stringify(definition))
        const host = createAiAgentHost({turnCallbacks:{
          executeTurn:async () => ({text:'',toolCalls:[]}),appendMessages:async () => {},
        }})
        const editor = ():never => { throw Error('unexpected editor lookup') }
        const knowledge = {
          query: () => ({rootClassName:binding.modelProjectionRef.rootClassName,results:[]}),
          modelGuide: () => '', attributeGuide: () => '', methodGuide: () => '',
        }
        const run = task === 'pageDesign'
          ? activatePageDesignAgentWorkflow({host,knowledge,getPageDesignEditor:editor})
          : activateProjectPlanningAgentWorkflow({host,knowledge,getProjectPlanningEditor:editor})
        await expect(run).rejects.toThrow('AGENT_WORKFLOW_TASK_MISMATCH')
        expect(host.listRegistrations()).toHaveLength(0)
        expect(lowcodeRuntimeMock.fileOwner.dispose).toHaveBeenCalledOnce()
      },
    )
  }
})

afterEach(()=>{vi.unstubAllEnvs()})

it('rejects page design knowledge reads when the worker cannot start', async () => {
  const terminate = vi.fn()
  const workers: EventTarget[] = []
  vi.stubGlobal('Worker', class extends EventTarget {
    constructor() { super(); workers.push(this) }
    postMessage() {}
    terminate = terminate
  })
  try {
    const {provider} = createAppAgentWorkflowRuntimeBindings({
      projectPlanning: {
        getProjectPlanningEditor: () => { throw Error('unexpected editor lookup') },
        knowledge: {query: () => ({}), modelGuide: () => '', attributeGuide: () => '', methodGuide: () => ''},
      },
    }).knowledgeProviderFactory({
      ...pageDefinition.workflow.runtimeBinding.modelProjectionRef, kind: 'dts-class-model',
    })
    const reading = Promise.resolve(provider.query({includeMembers:true})).catch(error => error)
    workers[0]?.dispatchEvent(new Event('error'))
    expect(terminate).toHaveBeenCalledOnce()
    expect(await reading).toEqual(Error('ClassModel 工作线程加载失败'))
  } finally { vi.unstubAllGlobals() }
})

it('keeps planning and page knowledge separate on a shared workflow host', () => {
  const editor = (): never => { throw Error('unexpected editor lookup') }
  const knowledge = () => ({query: () => ({}), modelGuide: () => '', attributeGuide: () => '', methodGuide: () => ''})
  const page = knowledge(), planning = knowledge()
  const {knowledgeProviderFactory} = createAppAgentWorkflowRuntimeBindings({
    pageDesign: {knowledge:page, getPageDesignEditor:editor},
    projectPlanning: {knowledge:planning, getProjectPlanningEditor:editor},
  })
  const ref = {kind:'dts-class-model', manifestUrlRef:'dts-class-model'} as const
  expect(knowledgeProviderFactory({...ref, rootClassName:'ProjectWorkspace'}).provider).toBe(page)
  expect(knowledgeProviderFactory({...ref, rootClassName:'ProjectBlueprint'}).provider).toBe(planning)
  expect(() => knowledgeProviderFactory({...ref, rootClassName:'Other'})).toThrow('Other')
})

it('releases only owned knowledge when the runner closes', async () => {
  const terminate = vi.fn()
  vi.stubGlobal('Worker', class extends EventTarget {
    postMessage() {}
    terminate = terminate
  })
  try {
    const run = new AbortController()
    const injected = {query: () => ({}), modelGuide: () => '', attributeGuide: () => '', methodGuide: () => '', dispose:vi.fn()}
    const {knowledgeProviderFactory} = createAppAgentWorkflowRuntimeBindings({
      knowledgeSignal:run.signal,
      projectPlanning:{getProjectPlanningEditor:() => {throw Error('unexpected editor')}, knowledge:injected},
    })
    const ref = {kind:'dts-class-model',manifestUrlRef:'dts-class-model'} as const
    knowledgeProviderFactory({...ref,rootClassName:'ProjectBlueprint'})
    const {provider} = knowledgeProviderFactory({...ref,rootClassName:'ProjectWorkspace'})
    const reading = Promise.resolve(provider.query({includeMembers:true})).catch(error => error)
    run.abort()
    expect(terminate).toHaveBeenCalledOnce()
    expect(await reading).toEqual(expect.objectContaining({message:expect.stringContaining('已释放')}))
    expect(injected.dispose).not.toHaveBeenCalled()
    expect(() => knowledgeProviderFactory({...ref,rootClassName:'ProjectWorkspace'})).toThrow()
  } finally { vi.unstubAllGlobals() }
})
