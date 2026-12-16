import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AiAgentRuntimeContext, interpretAgentWorkflowDefinition } from '@spark-appworks/spark-ai/agent'
import { formatPageDesignSystemPrompt } from '@/services/page-design/page-design-agent-workflow-binding'
import { createAgentWorkflowDefinitionFromDesign } from '@/services/workflow-design-definition'
import { parseWorkflowDesignJson } from '@/services/workflow-designs'
import { PageTool, ProjectBlueprint, ProjectWorkspace, ScenarioViewFile } from '@spark-appworks/spark-project-model'
import { createAppAgentWorkflowRuntimeBindings } from '@/services/ai/agent-workflow-bindings'

const baseInput = { requestId: 'request-A', pageId: 'leave-request-page', description: '补充表单',
  effectiveDescription: '请假申请列表及明细', planningTitle: '请假申请', projectId: 'demo' }
const SCENARIO_ONLY_OPERATIONS = { nodeTree: false, dataSet: true, script: false, style: false, blueprint: false } as const

describe('pageDesign formal workflow contract', () => {
  it('uses three page files and explicitly supplied scenario views', () => {
    const prompt = formatPageDesignSystemPrompt({ ...baseInput, scenarioId: 'SCENE-A' })
    expect(prompt).toContain('ProjectWorkspace')
    expect(prompt).toContain('PageTool')
    expect(prompt).toContain('loadScenarioDefinitions({ scenarioId: "SCENE-A" })')
    expect(prompt).toContain('DataSet.saveChanges')
    expect(prompt).not.toContain('views.setText')
    expect(prompt).not.toContain('loadScenarioViews(')
    expect(prompt).toContain('scenarioId@modelName@viewId')
    expect(prompt).not.toContain('#scenarioId@modelName@viewId')
    expect(prompt).toContain('mainScenarioId')
    expect(prompt).not.toContain('pagedata.json')
    expect(prompt).not.toContain('ConfigPageNode')
    expect(prompt).not.toContain('editDataSet')
  })
  it.each(['scene', 'style', 'script', 'rule', 'none'])('limits the host prompt to this run (%s)', mode => {
    const prompt = createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'pageDesign', template: 'pageDesign system prompt is interpolated by app binding.', hints: [],
      input: {...baseInput, scenarioId: 'SCENE-A', allowedOperations: {
        ...SCENARIO_ONLY_OPERATIONS, dataSet: mode === 'scene', nodeTree: mode === 'rule',
        script: mode === 'script', style: mode === 'style',
      }},
    })
    expect(prompt.includes('page.setFileText("rule.json"')).toBe(mode === 'rule')
    expect(prompt.includes('page.setFileText("script.js"')).toBe(mode === 'script')
    expect(prompt.includes('page.setFileText("style.css"')).toBe(mode === 'style')
    expect(prompt.includes('this.loadScenarioDefinitions(')).toBe(mode === 'scene')
    expect(prompt).toContain(baseInput.effectiveDescription)
    expect(prompt).not.toContain('LeaveRequest')
    expect(prompt).not.toContain('静态 options')
    if (mode === 'scene' || mode === 'none') expect(prompt).toContain('页面三文件本轮禁止修改')
  })

  it('requires explicit scenario identity for scene-only operations', () => {
    expect(() => formatPageDesignSystemPrompt({ ...baseInput, allowedOperations: SCENARIO_ONLY_OPERATIONS })).toThrow('scenarioId')
    expect(formatPageDesignSystemPrompt({ ...baseInput })).toContain('未提供 scenarioId')
  })
  it('uses the published tool loop templates for the current request', async () => {
    const design = parseWorkflowDesignJson(readFileSync('config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/design.json', 'utf8'))
    const bindings = createAppAgentWorkflowRuntimeBindings({pageDesign: {
      getPageDesignEditor: () => { throw Error('no editor needed') },
      knowledge: {
        query: () => ({rootClassName: 'ProjectWorkspace', results: []}),
        modelGuide: () => '', attributeGuide: () => '', methodGuide: () => '',
      },
    }})
    const {registration} = await interpretAgentWorkflowDefinition({definition: createAgentWorkflowDefinitionFromDesign(design), bindings})
    const context = {moduleInstanceId: baseInput.requestId, runtimeContext: new AiAgentRuntimeContext('pageDesign', baseInput.requestId, 'instance')}
    const execution = registration.toolLoopNudge?.({...context, reason: 'execution_phase'})
    expect(execution).toContain('requestId="request-A"')
    expect(execution).toContain('禁止由 requestId 推断')
    expect(registration.toolLoopNudge?.({...context, reason: 'model_script_retry'})).toContain('RECOVERY_HINT')
    expect(formatPageDesignSystemPrompt(baseInput)).toContain('this.project.openPageDesign')
  })
  it('requires requestId in the app prompt consumer', () => {
    expect(() => createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'pageDesign', template: '', hints: [], input: { pageId: 'orders', description: 'd', effectiveDescription: 'd' },
    })).toThrow('requestId')
  })
  it('registers exactly the executables declared by the saved workflow definitions', () => {
    const declared = ['agent.workflow.pageDesign', 'agent.workflow.projectPlanning'].map((workflowId) => {
      const definition = JSON.parse(readFileSync(`config/agent-workflows/lmspark/homepage/${workflowId}/definition.json`, 'utf8'))
      const ref = definition.workflow.runtimeBinding.executableRef
      return `${ref.moduleSpecifier}#${ref.exportName}`
    })
    const registry = createAppAgentWorkflowRuntimeBindings({}).executableRegistry
    expect(Object.keys(registry).sort()).toEqual([...declared].sort())
    expect(registry['@spark-appworks/spark-project-model#ProjectWorkspace']).toBe(ProjectWorkspace)
    expect(registry['@spark-appworks/spark-project-model#ProjectBlueprint']).toBe(ProjectBlueprint)
  })
  it('keeps saved assets equal to the executable design projection', () => {
    const base = 'config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/'
    const design = JSON.parse(readFileSync(`${base}design.json`, 'utf8'))
    const definition = JSON.parse(readFileSync(`${base}definition.json`, 'utf8'))
    const projected = createAgentWorkflowDefinitionFromDesign(design, { publishedAt: definition.x_spark.publishedAt })
    expect(projected).toEqual(definition)
    expect(definition.workflow.runtimeBinding.inputContract.identityField).toBe('requestId')
    expect(definition.workflow.runtimeBinding.resolveInstance.identityField).toBe('requestId')
    expect(definition.workflow.runtimeBinding.modelProjectionRef.rootClassName).toBe('ProjectWorkspace')
  })
  it('binds sequence endpoints to existing models and actual class members', () => {
    const design = parseWorkflowDesignJson(readFileSync('config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/design.json', 'utf8'))
    const prototypes: Record<string, object> = { PageTool: PageTool.prototype, ProjectWorkspace: ProjectWorkspace.prototype, ScenarioViewFile: ScenarioViewFile.prototype }
    for (const line of design.workflow.graph.lines) {
      for (const endpoint of [line.from, line.to]) {
        const node = design.workflow.graph.nodes.find(item => item.id === endpoint.nodeId)
        expect(node).toBeDefined()
        if (node?.type !== 'node') {
          expect(endpoint.modelId).toBe('$workflow')
          expect(endpoint.memberName).toBe(endpoint.nodeId === 'start' ? 'pageId' : 'result')
          continue
        }
        const model = node.data?.models?.find(item => item['id'] === endpoint.modelId)
        expect(model).toBeDefined()
        const className = model?.['className']
        if (typeof className !== 'string') throw new Error('Missing endpoint class')
        const prototype = prototypes[className]
        if (prototype === undefined) throw new Error(`Unknown endpoint class ${className}`)
        expect(endpoint.memberName in prototype).toBe(true)
      }
    }
  })
})

describe('pageDesign prompt scope', () => {
  it.each([
    { allowedOperations: null },
    { allowedOperations: [] },
    { allowedOperations: { script: 'false', style: false } },
    { allowedOperations: { scripts: false } },
    { mode: null },
    { mode: ' update ' },
    { preserveExistingInteractions: 'false' },
  ])('rejects malformed constraints %j', fields => {
    expect(() => createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'pageDesign', template: '', hints: [], input: { ...baseInput, ...fields },
    })).toThrow(/PAGE_DESIGN_OPERATION_INVALID|prompt input (mode|preserveExistingInteractions)/)
  })
})

it.each([
  {requestId: 'request-B'}, {pageId: 'other'}, {projectId: 'other'}, {scenarioId: 'SCENE-B'},
  {mode: 'create'}, {preserveExistingInteractions: false}, {description: '重新生成'},
  {effectiveDescription: '替代需求'}, {planningTitle: '另一页面'}, {planningPath: '其他路径'},
  {allowedOperations: {...SCENARIO_ONLY_OPERATIONS, script: true}}, {allowedOperations: {dataSet: true}},
])('页面提示词拒绝替换本轮办理范围 %j', change => {
  const pageInput = {...baseInput, mode: 'update' as const, scenarioId: 'SCENE-A',
    preserveExistingInteractions: true, allowedOperations: SCENARIO_ONLY_OPERATIONS}
  const binding = {pageInput, getPageDesignEditor: (): never => {throw Error('提示词不应打开编辑器')}}
  const {systemPromptInterpolator} = createAppAgentWorkflowRuntimeBindings({pageDesign: binding})
  const task = {editorSource: 'pageDesign', template: '', hints: [], input: pageInput}
  expect(systemPromptInterpolator(task)).toContain('SCENE-A')
  expect(() => systemPromptInterpolator({...task, input: {...pageInput, ...change}})).toThrow('本轮页面设计')
})
