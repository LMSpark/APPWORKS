import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { ProjectBlueprint, ProjectWorkspace, type ProjectBlueprintTreeNodeData } from '@spark-appworks/spark-project-model'
import {
  createAiRunAdapter,
  type AiRunAdapterState,
  type AiRunSnapshot,
  type AiRunBeforeFunctionCall,
  type AiRunTraceSink,
} from '@spark-appworks/spark-app'
import type {
  AiAgentHost,
  AiAgentHostRunResult,
  AiAgentToolCallRecord,
  AiAgentTurnCallbacks,
} from '@spark-appworks/spark-ai/agent'
import * as planningBridge from '@/services/ai/ai-turn-bridge'
import { createAiAgentHost } from '@spark-appworks/spark-ai/agent'
import { capturePlanningReview, runProjectPlanningAiSession, type ProjectPlanningAiRunCommand } from '@/services/project-planning/project-planning-ai-runner'
import { createProjectPlanningSystemPrompt, resolveProjectPlanningDomainRoot } from '@/services/project-planning/project-planning-agent-workflow-binding'
import { createBlueprintRuntimeDataSet } from '../dev/dev-state-page-file-closed-loop.fixtures'
import { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import { BLUEPRINT_NODE_FIELDS } from '@/platform-adapters/project/blueprint-node-read'

type PlanningReviewer = NonNullable<ProjectPlanningAiRunCommand['reviewBlueprintChanges']>
const approvePlanning: PlanningReviewer = async ({commands}) => ({
  decisions:commands.map(command => ({command,decision:'accept'})),
})

const mocks = vi.hoisted(() => {
  const projectPlanningRun = vi.fn()
  const projectPlanningHost = {
    has: vi.fn(() => true),
    dryRun: vi.fn(),
    run: projectPlanningRun,
  }
  return {
    projectPlanningRun,
    projectPlanningHost,
    activateProjectPlanningAgentWorkflow: vi.fn(async (_options: import('@/services/ai/agent-workflow-bindings').ActivateProjectPlanningAgentWorkflowOptions) => ({host: projectPlanningHost, source: {sha256: 'planning-original'}})),
  }
})

vi.mock('@/services/ai/agent-workflow-bindings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/ai/agent-workflow-bindings')>()
  return {
    ...actual,
    activateProjectPlanningAgentWorkflow: mocks.activateProjectPlanningAgentWorkflow,
  }
})

function planningView(tree: ProjectBlueprint['blueprintTree']) {
  const {dataSet} = createBlueprintRuntimeDataSet('demo',tree)
  const owner = new BlueprintWorkspaceDataView(dataSet,'demo',()=>undefined)
  vi.spyOn(owner,'hasTreeProjection','get').mockReturnValue(true)
  vi.spyOn(owner,'treeProjection').mockReturnValue(tree)
  return owner
}

function createEditor(projectId = 'demo'): ProjectWorkspace {
  const editor = new ProjectWorkspace({
    projectId,
    blueprint: {},
  })
  seedPlanningProject(editor.project)
  return editor
}

function seedPlanningProject(project: ProjectBlueprint): void {
  project.replaceBlueprintTree({
    nodeId: 'homepage_root', parentNodeId: '', projectId: project.projectId, kind: 'module',
    capability: { name: 'Demo', description: '订单与库存管理' }, source: {},
    children: [
      {
        nodeId: 'orders', parentNodeId: 'homepage_root', projectId: project.projectId, kind: 'page',
        capability: { name: '订单', description: '订单页' }, source: {},
      },
    ],
  })
}

function createAiHost(): AiAgentHost {
  const turnCallbacks: AiAgentTurnCallbacks = {
    executeTurn: async () => ({ text: '', toolCalls: [] }),
    appendMessages: async () => undefined,
  }
  return createAiAgentHost({ turnCallbacks })
}

function createRunResult(sessionId = 'session-1'): AiAgentHostRunResult {
  return {
    task: { toChatRequest: () => ({ messages: [] }) } as never,
    session: { id: sessionId } as never,
  }
}

function createToolCallRecord(): AiAgentToolCallRecord {
  return {
    toolName: 'model_query',
    args: { kind: 'project' },
    turnId: 'turn-1',
    round: 1,
    status: 'success',
    result: { ok: true, summary: 'ok' },
    durationMs: 8,
  }
}

function emptyAiRunSnapshot(): AiRunSnapshot {
  return {
    trace: {
      streamText: '',
      reasoningText: '',
      isStreaming: false,
      isReasoning: false,
      entries: [],
      toolCalls: [],
    },
    agUiEvents: [],
    timeline: [],
  }
}

function createTraceSink(): AiRunTraceSink {
  return {
    appendUserMessage: vi.fn(),
    appendEvent: vi.fn(),
    appendDelta: vi.fn(),
    appendReasoning: vi.fn(),
    appendToolCall: vi.fn(),
    appendError: vi.fn(),
    markAborted: vi.fn(),
    finish: vi.fn(),
    reset: vi.fn(),
  }
}

describe('runProjectPlanningAiSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.projectPlanningRun.mockResolvedValue(createRunResult())
  })

  it.each([
    {ids: ['orders', 'removed']}, {ids: ['removed']}, {ids: ['orders', 'orders']},
    {ids: [' orders ']}, {ids: ['']},
  ])('rejects an incomplete or ambiguous planning selection before activation ($ids)', async ({ids}) => {
    const editor = createEditor()
    await expect(runProjectPlanningAiSession({
      editor, scopeNodeIds: ids, requirementOverride: '核对登记和分派的数据需求',
    })).rejects.toThrow('策划范围')
    expect(mocks.activateProjectPlanningAgentWorkflow).not.toHaveBeenCalled()
    expect(mocks.projectPlanningRun).not.toHaveBeenCalled()
  })

  it.each([{ids: []}, {ids: ['orders']}])('passes only selected logical scenario references for $ids', async ({ids}) => {
    const editor = createEditor()
    const tree = editor.project.blueprintTree
    editor.project.replaceBlueprintTree({...tree, children: tree.children.map(node => ({
      ...node, dataSpace: {scenarioId: 'order-space', models: [{metaName: 'private-table'}]},
      source: {memo: 'private-row'},
    }))})
    const {input} = await runProjectPlanningAiSession({editor, scopeNodeIds: ids})
    const prompt = createProjectPlanningSystemPrompt(input, true)
    expect(input.blueprintNodes.map(node => node.scenarioId)).toEqual(ids.map(() => 'order-space'))
    expect(prompt.includes('dataSpace.scenarioId: order-space')).toBe(ids.length > 0)
    expect(JSON.stringify(input)).not.toMatch(/private-table|private-row/)
    const scope = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0].scopedPlanning
    if (!scope) throw Error('缺少局部策划工具')
    expect(scope.readBlueprintPlanningInputs()).toEqual(input.blueprintNodes)
    expect(scope.flatRows).toEqual(input.blueprintNodes)
    if (ids.length) {
      const selected = scope.readBlueprintNodePlanningInput('orders')
      expect(selected.scenarioId).toBe('order-space')
      expect(Object.isFrozen(selected)).toBe(true)
    }
  })

  it.each([{ids: []}, {ids: ['orders']}])('keeps explicit planning input and script scope aligned for $ids', async ({ids}) => {
    const editor = createEditor()
    const scopeNodeIds = [...ids]
    const result = await runProjectPlanningAiSession({
      editor, scopeNodeIds, includeEmptyRequirement: true, requirementOverride: '本次需求',
    })
    const prompt = createProjectPlanningSystemPrompt(result.input, true)
    expect(prompt).toContain('仅分析入选节点材料')
    expect(prompt).toContain('引用不能证明正文已读取')
    expect(createProjectPlanningSystemPrompt(result.input)).toContain('引用不能证明正文已读取')
    expect(prompt).not.toContain('只产出完整项目蓝图')
    expect(prompt.includes('订单页')).toBe(ids.length > 0)
    expect(result.input.blueprintNodes.map(node => node.nodeId)).toEqual(ids)
    expect(mocks.projectPlanningRun).toHaveBeenCalledWith('projectPlanning', result.input, expect.any(Object))
    expect(mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]).toHaveProperty('planningInput', result.input)
    expect(mocks.projectPlanningRun.mock.calls.at(-1)?.[1]).toBe(result.input)
    scopeNodeIds.push('homepage_root')
    const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
    if (!activation) {
      throw Error('缺少策划宿主')
    }
    expect(() => resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'other' })).toThrow('mismatch')
    const root = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' })
    expect(root.readProjectPlanningInput().requirement).toBe('本次需求')
    expect(Object.isFrozen(root.readBlueprintPlanningInputs())).toBe(true)
    expect(() => root.completeProjectPlanning()).toThrow('范围')
    expect(root.readBlueprintPlanningInputs().map(node => node.nodeId)).toEqual(ids)
    if (ids.length) expect(root.readBlueprintNodePlanningInput('orders').requirement).toBe('订单页')
    expect(() => root.readBlueprintNodePlanningInput('homepage_root')).toThrow('范围')
    expect(root.findNodeById('homepage_root')).toBeNull()
    expect(root.flatRows).toHaveLength(ids.length)
    expect(() => root.blueprintTree).toThrow('范围')
    expect(() => root.replaceBlueprintChildren([])).toThrow('范围')
    expect(editor.project.blueprintTree.children).toHaveLength(1)
  })

  it('runs headless projectPlanning through host.run with scoped navigation input', async () => {
    const editor = createEditor('demo')
    const aiHost = createAiHost()

    const result = await runProjectPlanningAiSession({
      editor,
      host: aiHost,
    })

    expect(mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0].knowledgeSignal?.aborted).toBe(true)
    expect(result.definitionSource.sha256).toBe('planning-original')
    expect(result.sawToolCall).toBe(false)
    expect(result.blueprintDirty).toBe(false)
    expect(result.savedBlueprint).toBe(false)
    expect(result.input).toEqual({
      projectScopeKey: 'demo',
      projectId: 'demo',
      requirement: '订单与库存管理',
      blueprintNodes: [
        {
          nodeId: 'homepage_root',
          title: 'Demo',
          kind: 'module',
          requirement: '订单与库存管理',
        },
        {
          nodeId: 'orders',
          title: '订单',
          kind: 'page',
          requirement: '订单页',
        },
      ],
    })
    expect(mocks.activateProjectPlanningAgentWorkflow).toHaveBeenCalledWith(expect.objectContaining({ host: aiHost }))
    expect(mocks.projectPlanningRun).toHaveBeenCalledWith('projectPlanning', result.input, expect.any(Object))
  })

  it('wires trace and tool call callbacks through the headless adapter', async () => {
    const editor = createEditor('demo')
    const aiHost = createAiHost()
    const toolCall = createToolCallRecord()
    const trace = createTraceSink()
    mocks.projectPlanningRun.mockImplementation(async (_alias: string, _input: unknown, chat: {
      onDelta?: (value: string) => void
      onToolCall?: (value: AiAgentToolCallRecord) => void
    }) => {
      chat.onDelta?.('delta')
      chat.onToolCall?.(toolCall)
      return createRunResult()
    })

    const result = await runProjectPlanningAiSession({
      editor,
      host: aiHost,
      trace,
    })

    expect(result.sawToolCall).toBe(true)
    expect(trace.appendUserMessage).toHaveBeenCalledWith('订单与库存管理')
    expect(trace.appendDelta).toHaveBeenCalledWith('delta')
    expect(trace.appendToolCall).toHaveBeenCalledWith(toolCall)
  })

  it('rejects a late answer without tools after the original attachment changed', async () => {
    const editor = createEditor()
    editor.project.replaceProjectInfo({ planningAttachmentRef: 'original.docx' })
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      editor.project.replaceProjectInfo({ planningAttachmentRef: 'changed.docx' })
      return createRunResult()
    })
    await expect(runProjectPlanningAiSession({ editor })).rejects.toThrow('策划输入已过期')
  })

  it('accepts injected adapter without rebinding business registration hooks', async () => {
    const editor = createEditor('demo')
    const aiHost = createAiHost()
    const beforeFunctionCall = vi.fn<AiRunBeforeFunctionCall>(() => ({ status: 'allow' }))
    const adapter: AiRunAdapterState = {
      isRunning: vi.fn(() => false),
      abort: vi.fn(),
      snapshot: vi.fn(emptyAiRunSnapshot),
      subscribe: vi.fn(() => () => {}),
      run: vi.fn(async () => 'completed' as const),
    }

    await runProjectPlanningAiSession({
      editor,
      host: aiHost,
      adapter,
      beforeFunctionCall,
    })

    expect(adapter.run).toHaveBeenCalledOnce()
    expect(mocks.activateProjectPlanningAgentWorkflow).toHaveBeenCalledWith(expect.objectContaining({ host: aiHost }))
  })

  it('can inject host directly without capability lookup', async () => {
    const editor = createEditor('demo')
    const aiHost = createAiHost()

    await runProjectPlanningAiSession({
      editor,
      host: aiHost,
      adapter: createAiRunAdapter(),
    })

    expect(mocks.projectPlanningRun).toHaveBeenCalledOnce()
  })

  it('does not submit a dirty blueprint through ProjectWorkspace delivery', async () => {
    const editor = createEditor('demo')
    const aiHost = createAiHost()
    expect('saveAll' in editor).toBe(false)
    editor.project.replaceBlueprintChildren([
      {
        nodeId: 'orders', parentNodeId: 'homepage_root', projectId: editor.project.projectId, kind: 'page',
        capability: { name: '订单', description: '订单页' }, source: {},
      },
    ])

    await expect(runProjectPlanningAiSession({
      editor,
      host: aiHost,
      saveBlueprintAfterRun: true,
    })).rejects.toThrow(/没有获准的 Base_NavigationInfo DataView 命令上下文/iu)

    expect(editor.project.blueprintDirty).toBe(true)
  })

  it.each(['attachmentRestored', 'nodeRestored', 'nestedReload', 'reloadBeforeDelivery', 'selectBeforeDelivery', 'declineThenAccept', 'sourceDuringLoad', 'queryDuringLoad', 'sameNameDuringReview', 'sourceDuringReview', 'equivalentReview', 'missingReview', 'declined', 'requeryDuringReview', 'name', 'memo', 'staleName', 'staleMemo', 'otherName', 'otherMemo', 'menuChanged', 'menuKept', 'callVersionBefore', 'callVersion', 'callTarget', 'callMobile', 'callMode', 'callMenu', 'callModels', 'callExtra', 'callStable'])('checks updated leaf projection (%s)', async change => {
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    const tree = editor.project.blueprintTree
    const node = tree.children[0]!
    const source = { rowid: 'orders', SysId: 'demo', prowid: tree.nodeId, name: '订单', memo: '订单页', conType: 'Navitem' }
    let readGeneration = 1
    const menu = {title: '订单中心', order: 1, publishInMenu: true, showChildren: true, beginGroup: false}
    const invocation = change.startsWith('call')
    const navigation = {...menu, target:'/orders?scope=open', mobileTarget:'/m/orders', openMode:'current' as const}
    const original = { ...node, source, ...(change.startsWith('menu') ? {navigation: menu} : {}),
      ...(invocation ? {navigation, source:{...source, VersionId:'r=1;s=1;t=1;m=1'},
        dataSpace:{scenarioId:'tickets', models:[]}} : {}) }
    let current: typeof tree = { ...tree, children: [original] }
    const rename = change.startsWith('menu') || ['name', 'staleName', 'otherMemo'].includes(change)
    const name = rename ? '工单' : source.name
    const description = rename ? source.memo : '工单页'
    const owner = {
      queryRevision: 1, projectId: 'demo', hasTreeProjection: true, dirty: false, treeProjection: () => current,
      load: vi.fn(async () => {
        owner.queryRevision++
        if (change === 'sourceDuringLoad') source.prowid = 'other'
        if (change === 'queryDuringLoad') readGeneration++
      }),
      updateNodeData: vi.fn(), view: { queryColumns: [], captureReadResult: () => {
        const read = readGeneration
        return () => { if (read !== readGeneration) throw new Error('原查询已变化') }
      } }, hasOutput: () => true,
      saveNodes: vi.fn(async () => {
        const capability = {
          name: change === 'staleName' ? source.name : change === 'otherName' ? '并发改名' : name,
          description: change === 'staleMemo' ? source.memo : change === 'otherMemo' ? '并发修改' : description,
        }
        current = { ...tree, children: [{ ...original, capability, source: { ...original.source, name, memo: description,
          ...(change === 'callVersion' ? {VersionId:'r=1;s=2;t=1;m=2'} : {}) },
          ...(change === 'callTarget' ? {navigation:{...navigation,target:'/orders?scope=closed'}} : {}),
          ...(change === 'callMobile' ? {navigation:{...navigation,mobileTarget:'/m/archive'}} : {}),
          ...(change === 'callMode' ? {navigation:{...navigation,openMode:'modal' as const}} : {}),
          ...(change === 'callMenu' ? {navigation:{...navigation,publishInMenu:false}} : {}),
          ...(change === 'callModels' ? {dataSpace:{scenarioId:'tickets', models:[{metaName:'Team'}]}} : {}),
          ...(change === 'menuChanged' ? {navigation: {...menu, title: '人工调整'}} : {}) }] }
        if (change === 'callExtra') {
          current.children.push({...node, nodeId:'outside', capability:{name:'未审批入口'}, source:{}})
        }
      }),
    }
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
      if (!activation) throw new Error('缺少策划宿主')
      const resolve = (callId: string) => resolveProjectPlanningDomainRoot(activation, {
        moduleInstanceId: 'demo', toolCall: {turnId:'plan', round:1, toolName:'model_script', callId},
      })
      const facade = resolve('apply')
      if (change === 'callVersionBefore') {
        current = {...current, children:[{...original, source:{...source, VersionId:'r=2;s=1;t=1;m=2'}}]}
      }
      if (change === 'nestedReload') {
        const stop = editor.project.subscribe(event => {
          if (event.type !== 'blueprint.changed' || editor.project.blueprintDirty) return
          stop()
          editor.project.replaceBlueprintTree(editor.project.blueprintTree)
        })
      }
      if (change === 'declineThenAccept') {
        await expect(resolve('declined').replaceBlueprintChildren({ children: [{ ...original, capability: { name, description } }] })).rejects.toThrow('未采纳')
        expect(owner.saveNodes).not.toHaveBeenCalled()
      }
      // 使用派发时实际投影，不能依靠请求的 source 与当前行不同来拦截旧策划。
      await Promise.resolve(facade.replaceBlueprintChildren({ children: [{ ...current.children[0]!, capability: { name, description } }] }))
      if (change === 'reloadBeforeDelivery') editor.project.replaceBlueprintTree(editor.project.blueprintTree)
      if (change === 'selectBeforeDelivery') editor.project.selectNode(node.nodeId)
      return createRunResult()
    })
    const reviews: Array<{requestId:string; candidateId:string}> = []
    const review = vi.fn(async (item: Parameters<NonNullable<ProjectPlanningAiRunCommand['reviewBlueprintChanges']>>[0]) => {
      reviews.push(item)
      if (change === 'declineThenAccept') checkReviewMaterial(item, reviews.length)
      expect(owner.load).not.toHaveBeenCalled()
      if (change === 'nodeRestored') {
        const target = editor.project.findNodeById(node.nodeId)!
        const before = target.toNodeData()
        target.applyBlueprintPatch({...before, capability: {...before.capability, description: '暂改需求'}})
        target.applyBlueprintPatch(before)
      }
      if (change === 'attachmentRestored') {
        editor.project.replaceProjectInfo({planningAttachmentRef: '临时材料.docx'})
        editor.project.replaceProjectInfo({planningAttachmentRef: undefined})
      }
      if (change === 'requeryDuringReview') owner.queryRevision++
      if (change === 'sameNameDuringReview') {
        current = {...current, children: [...current.children, {...original, nodeId: 'manual', source: {...source, rowid: 'manual'}}]}
      }
      if (change === 'sourceDuringReview') source.memo = '人工修改'
      if (change === 'equivalentReview') {
        current = {...current, children: [{...original, source: {memo: source.memo, name: source.name, conType: source.conType, prowid: source.prowid, SysId: source.SysId, rowid: source.rowid}}]}
      }
      return change !== 'declined' && (change !== 'declineThenAccept' || reviews.length > 1) ? approvePlanning(item) : 'cancel' as const
    })
    const run = runProjectPlanningAiSession({ adapter: createAiRunAdapter(), editor,
      ...(change === 'missingReview' ? {} : { reviewBlueprintChanges: review }),
      blueprintDataView: owner as never, saveBlueprintAfterRun: true })
    if (change === 'callVersionBefore') {
      await expect(run).rejects.toThrow('策划输入已过期')
      expect(review).not.toHaveBeenCalled()
      expect(owner.updateNodeData).not.toHaveBeenCalled()
      expect(owner.saveNodes).not.toHaveBeenCalled()
      return
    }
    if (change === 'sourceDuringLoad' || change === 'queryDuringLoad') {
      await expect(run).rejects.toThrow(change === 'queryDuringLoad' ? '原查询已变化' : '蓝图状态已变化')
      expect(owner.load).toHaveBeenCalledOnce()
      expect(owner.updateNodeData).not.toHaveBeenCalled()
      expect(owner.saveNodes).not.toHaveBeenCalled()
      return
    }
    if (change === 'attachmentRestored' || change === 'nodeRestored') {
      await expect(run).rejects.toThrow('策划输入已过期')
      expect(review).toHaveBeenCalledOnce()
      expect(owner.load).not.toHaveBeenCalled()
      expect(owner.saveNodes).not.toHaveBeenCalled()
      return
    }
    if (change === 'sameNameDuringReview' || change === 'sourceDuringReview') {
      await expect(run).rejects.toThrow('审批期间蓝图')
      expect(review).toHaveBeenCalledOnce()
      expect(owner.load).not.toHaveBeenCalled()
      expect(owner.updateNodeData).not.toHaveBeenCalled()
      expect(owner.saveNodes).not.toHaveBeenCalled()
      return
    }
    if (['missingReview', 'declined', 'requeryDuringReview'].includes(change)) {
      await expect(run).rejects.toThrow(change === 'requeryDuringReview' ? '策划输入已过期' : '未采纳')
      if (change !== 'missingReview') expect(review).toHaveBeenCalledWith(expect.objectContaining({
        planningInput: expect.objectContaining({requirement: '订单与库存管理', blueprintNodes: expect.arrayContaining([
          expect.objectContaining({nodeId: 'orders', requirement: '订单页'}),
        ])}),
        projectId: 'demo', commands: [expect.objectContaining({ nodeId: 'orders', kind: 'update', fields: { memo: '工单页' } })],
      }))
      expect(owner.load).not.toHaveBeenCalled()
      expect(owner.saveNodes).not.toHaveBeenCalled()
      return
    }
    if (change === 'callStable' || change === 'nestedReload' || change === 'reloadBeforeDelivery' || change === 'selectBeforeDelivery' || change === 'menuKept' || change === 'name' || change === 'memo' || change === 'equivalentReview' || change === 'declineThenAccept') {
      const result = await run
      expect(result.requestId).toBeTruthy()
      expect(result.candidateId).toBeTruthy()
      expect(result.candidateId).not.toBe(result.requestId)
      expect(result.toolCall).toEqual({turnId:'plan', round:1, toolName:'model_script', callId:'apply'})
      expect(reviews.at(-1)).toMatchObject({toolCall:result.toolCall})
      expect(reviews.at(-1)).toMatchObject({ requestId: result.requestId, candidateId: result.candidateId, definitionSource: { sha256: 'planning-original' } })
      if (change === 'declineThenAccept') {
        expect(reviews).toHaveLength(2)
        expect(reviews[0]).toMatchObject({toolCall:{callId:'declined'}})
        expect(reviews[0]?.requestId).toBe(result.requestId)
        expect(reviews[0]?.candidateId).toBeTruthy()
        expect(reviews[0]?.candidateId).not.toBe(result.candidateId)
        expect(owner.saveNodes).toHaveBeenCalledOnce()
      }
      expect(editor.project.blueprintTree.children[0]?.capability).toMatchObject({ name, description })
      const matches = result.matchesConfirmedPlan
      editor.project.selectNode(node.nodeId)
      expect(result.savedBlueprint).toBe(true)
      expect(result.confirmedObjects).toContainEqual({nodeId:node.nodeId, kind:'update', fields:expect.any(Array)})
      expect(matches?.(editor.project, node.nodeId)).toBe(change !== 'reloadBeforeDelivery' && change !== 'nestedReload')
      expect(matches?.(editor.project, editor.project.blueprintTree.nodeId)).toBe(change !== 'reloadBeforeDelivery' && change !== 'nestedReload')
      expect(matches?.(editor.project, 'missing')).toBe(false)
      if (change === 'callStable') {
        const current = editor.project.findNodeById(node.nodeId)!
        const accepted = current.toNodeData()
        current.applyBlueprintPatch({...accepted,source:{...accepted.source,planningAttachmentRef:'changed.docx'}})
        current.applyBlueprintPatch(accepted)
        expect(matches?.(editor.project, node.nodeId)).toBe(false)
      }
      const replacement = editor.project.blueprintTree
      editor.project.replaceBlueprintTree(replacement)
      expect(matches?.(editor.project, node.nodeId)).toBe(false)
    } else {
      await expect(run).rejects.toMatchObject({
        __sparkAiDeliveryExtras: { delivery: { status: 'failed', artifacts: [{ status: 'saved' }] } },
      })
      expect(editor.project.blueprintTree.children[0]?.capability).toEqual(node.capability)
      if (invocation) {
        expect(editor.project.blueprintTree.children).toEqual([original])
        expect(review).toHaveBeenCalledOnce()
        await expect(run).rejects.toMatchObject({__sparkAiDeliveryExtras:{delivery:{
          requestId:reviews[0]?.requestId, candidateId:reviews[0]?.candidateId, toolCall:{callId:'apply'},
        }}})
      }
    }
    expect(owner.saveNodes).toHaveBeenCalledOnce()
  })

  it.each(['writeFailed', 'hostAfterSave', 'cancelWithDraft', 'cancelAfterCreate', 'cancelDuringBinding', 'changedDuringBinding', 'materialBefore', 'materialAfter', 'fileBefore', 'fileAfter', 'nodeMoved', 'movedAfter', 'orderAfter', 'nodeParent', 'parentAfter', 'rootForeign', 'childForeign', 'invalidRootRef', 'nodeProject', 'projectAfter', 'createdAttachment', 'createdInvalidRef', 'requirementAfter', 'attachmentAfter', 'titleAfter', 'kindAfter', 'nodeRequirement', 'nodeTitle', 'nodeAttachment', 'nodeInvalidRef', 'nodeKind', 'sceneBefore', 'sceneReplaced', 'sceneRemoved', 'sceneAfter', 'unchanged', 'cancelBefore', 'cancelAfter', 'savedEdit', 'requery', 'closedDialog', 'changedAttachment', 'caughtStale', 'beforeScript', 'afterDispatch', 'caughtConflict'])('binds DataView dispatch to the original planning run (%s)', async change => {
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    expect('saveAll' in editor).toBe(false)
    const adapter = createAiRunAdapter()
    let dialogOpen = true
    let current = editor.project.blueprintTree
    if (change.startsWith('material') || change.startsWith('file')) {
      editor.project.replaceProjectInfo({ planningAttachmentRef: 'original.docx' })
      current = {...current, capability: {name: 'Demo'}}
    }
    const changeRoot = () => {
      current = change.startsWith('file')
        ? {...current, source: {...current.source, planningAttachmentRef: 'replacement.docx'}}
        : {...current, capability: {...current.capability, description: '新项目需求'}}
    }
    const moveOrders = () => {
      const children = current.children.filter(node => node.nodeId === 'orders').map(node => ({...node, parentNodeId: 'group'}))
      current = {...current, children: [
        ...current.children.filter(node => node.nodeId !== 'orders'),
        {nodeId: 'group', projectId: 'demo', parentNodeId: current.nodeId, kind: 'module', capability: {name: 'Group'}, source: {}, children},
      ]}
    }
    const initial = current
    if (change === 'invalidRootRef') current = {...current, source: {...current.source, planningAttachmentRef: {name: 'orders.docx'}}}
    if (change === 'rootForeign') current = {...current, projectId: 'other'}
    if (change === 'childForeign') current = {...current, children: current.children.map(node => ({...node, projectId: 'other'}))}
    if (change === 'sceneReplaced' || change === 'sceneRemoved') {
      current = {...current, children: current.children.map(node => ({...node, dataSpace: {scenarioId: 'original', models: []}}))}
    }
    const rebind = () => {
      current = {...current, children: current.children.map(node => node.nodeId === 'orders'
        ? {...node, dataSpace: {scenarioId: 'changed', models: []}} : node)}
    }
    const owner = {
      queryRevision: 1, projectId: 'demo', hasTreeProjection: true, dirty: false,
      treeProjection: () => current,
      view: { queryColumns: BLUEPRINT_NODE_FIELDS.map(name => ({ name })) },
      hasOutput: (field: string) => BLUEPRINT_NODE_FIELDS.includes(field as never),
      addChildNode: vi.fn(async (parentId: string, fields: Record<string, unknown>, target: {nodeId:string; beforeStage:()=>void; afterCreate:()=>void}) => {
        const id = target.nodeId
        await Promise.resolve()
        if (change === 'cancelDuringBinding') adapter.abort()
        if (change === 'changedDuringBinding') current = {...current, capability: {name:'Changed'}}
        target.beforeStage()
        if (change === 'writeFailed') throw new Error('写入被拒')
        await Promise.resolve()
        if (change === 'cancelAfterCreate') adapter.abort()
        target.afterCreate()
        current = { ...current, children: [...current.children, { nodeId: id!, parentNodeId: current.nodeId, projectId: 'demo', kind: 'page', capability: { name: 'Planned' }, source: { ...fields, rowid: id!, prowid: parentId, SysId: 'demo', ...(change === 'createdAttachment' ? {planningAttachmentRef: 'unreviewed.docx'} : change === 'createdInvalidRef' ? {planningAttachmentRef: 17} : {}) } }] }
        if (change === 'materialAfter' || change === 'fileAfter') changeRoot()
        if (change === 'movedAfter') moveOrders()
        if (change === 'orderAfter') current = {...current, children:[...current.children].reverse()}
        if (change === 'sceneAfter') rebind()
        if (['parentAfter', 'projectAfter', 'requirementAfter', 'attachmentAfter', 'titleAfter', 'kindAfter'].includes(change)) {
          current = {...current, children: current.children.map(node => {
            if (node.nodeId !== 'orders') return node
            if (change === 'parentAfter') return {...node, parentNodeId: 'different'}
            if (change === 'projectAfter') return {...node, projectId: 'other'}
            if (change === 'attachmentAfter') return {...node, source: {...node.source, planningAttachmentRef: 'late.docx'}}
            if (change === 'titleAfter') return {...node, capability: {...node.capability, name: '新标题'}}
            if (change === 'kindAfter') return {...node, kind: 'module'}
            return {...node, capability: {...node.capability, description: '并发需求'}}
          })}
        }
        if (change === 'afterDispatch' || change === 'caughtConflict') {
          editor.project.replaceBlueprintTree({ ...current, children: [], capability: { name: 'Demo', description: '人工草稿' } }, { dirty: true })
        }
        return id!
      }),
    }
    if (change.startsWith('material') || change.startsWith('file') || change === 'sceneReplaced' || change === 'sceneRemoved') {
      editor.project.replaceBlueprintTree(current)
      editor.project.markBlueprintClean('root')
    }
    const dialog = {isCurrent: () => dialogOpen, review: capturePlanningReview(editor.project)}
    const start = () => runProjectPlanningAiSession({ adapter, editor, reviewBlueprintChanges: approvePlanning, blueprintDataView: owner as never, saveBlueprintAfterRun: true, dialog })
    if (change === 'rootForeign' || change === 'childForeign' || change === 'invalidRootRef') {
      await expect(start()).rejects.toThrow(change === 'invalidRootRef' ? '策划附件引用无效' : '属于其他项目')
      expect(mocks.activateProjectPlanningAgentWorkflow).not.toHaveBeenCalled()
      expect(owner.addChildNode).not.toHaveBeenCalled()
      expect(editor.project.blueprintTree).toEqual(initial)
      return
    }
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
      if (!activation) throw new Error('缺少策划宿主')
      if (change === 'beforeScript') {
        editor.project.replaceBlueprintTree({ ...current, capability: { name: 'Demo', description: '人工更新' } })
        editor.project.markBlueprintClean('root')
      }
      const firstFacade = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' })
      if (change === 'savedEdit') {
        editor.project.replaceBlueprintTree({ ...current, capability: { name: 'Demo', description: '人工更新' } })
        editor.project.markBlueprintClean('root')
      }
      if (change === 'requery' || change === 'caughtStale') owner.queryRevision++
      if (change === 'sceneBefore' || change === 'sceneReplaced') rebind()
      if (change === 'materialBefore' || change === 'fileBefore') changeRoot()
      if (change === 'nodeMoved') moveOrders()
      else if (change.startsWith('node')) {
        current = {...current, children: current.children.map(node => {
          if (node.nodeId !== 'orders') return node
          if (change === 'nodeParent') return {...node, parentNodeId: 'different'}
          if (change === 'nodeProject') return {...node, projectId: 'other'}
          if (change === 'nodeAttachment' || change === 'nodeInvalidRef') return {...node, source: {...node.source, planningAttachmentRef: change === 'nodeInvalidRef' ? 17 : 'new.docx'}}
          if (change === 'nodeTitle') return {...node, capability: {...node.capability, name: '新标题'}}
          if (change === 'nodeKind') return {...node, kind: 'module'}
          return {...node, capability: {...node.capability, description: '新需求'}}
        })}
      }
      if (change === 'sceneRemoved') current = {...current, children: current.children.map(node => {
        const copy = {...node}
        delete copy.dataSpace
        return copy
      })}
      if (change === 'cancelWithDraft') {
        owner.dirty = true
        adapter.abort()
        return createRunResult()
      }
      if (change === 'cancelBefore') adapter.abort()
      if (change === 'closedDialog') dialogOpen = false
      if (change === 'changedAttachment') editor.project.replaceProjectInfo({ planningAttachmentRef: 'changed.docx' })
      try {
        await Promise.resolve(firstFacade.replaceBlueprintChildren({ children: [...current.children, { nodeId: 'planned', parentNodeId: current.nodeId, projectId: 'demo', kind: 'page', capability: { name: 'Planned' }, source: {} }] }))
      } catch (error) {
        if (change === 'caughtConflict' || change === 'caughtStale') return createRunResult()
        throw error
      }
      if (change === 'hostAfterSave') throw new Error('AI 后续步骤失败')
      if (change === 'cancelAfter' || change === 'cancelBefore') {
        adapter.abort()
        return createRunResult()
      }
      const secondFacade = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' } as never)
      expect(secondFacade.completeProjectPlanning()).toMatchObject({ ok: true, completed: true })
      let repeatedWriteError: unknown
      try {
        await Promise.resolve(secondFacade.replaceBlueprintChildren({ children: current.children.map(node =>
          node.nodeId === 'existing' ? { ...node, capability: { name: 'Updated after save' } } : node,
        ) }))
      } catch (error) { repeatedWriteError = error }
      expect(repeatedWriteError).toBeInstanceOf(Error)
      expect((repeatedWriteError as Error).message).toMatch(/one DataView command per AI run|后续.*拒绝/iu)
      expect(secondFacade.completeProjectPlanning()).toMatchObject({ ok: false, code: 'PROJECT_PLANNING_BLUEPRINT_PARTIAL' })
      expect(owner.addChildNode).toHaveBeenCalledOnce()
      return createRunResult()
    })
    const run = start()
    if (['materialAfter', 'fileAfter', 'movedAfter', 'orderAfter', 'parentAfter', 'projectAfter', 'sceneAfter', 'createdAttachment', 'createdInvalidRef', 'requirementAfter', 'attachmentAfter', 'titleAfter', 'kindAfter'].includes(change)) {
      await expect(run).rejects.toThrow('已确认保存')
      await expect(run).rejects.toMatchObject({
        __sparkAiDeliveryExtras: { delivery: { status: 'failed', artifacts: [{ status: 'saved' }] } },
      })
      expect(owner.addChildNode).toHaveBeenCalledOnce()
      expect(current.children.some(node => node.nodeId === 'planned')).toBe(true)
      expect(editor.project.blueprintTree.children).toHaveLength(1)
      expect(editor.project.blueprintTree.children[0]?.dataSpace).toBeUndefined()
      if (change === 'materialAfter' || change === 'fileAfter') {
        expect(editor.project.readProjectPlanningInput()).toMatchObject({planningAttachmentRef: 'original.docx'})
        expect(editor.project.blueprintTree.capability.description).toBeUndefined()
      }
      return
    }
    if (change === 'afterDispatch' || change === 'caughtConflict') {
      await expect(run).rejects.toThrow('已确认保存')
      await expect(run).rejects.toMatchObject({
        __sparkAiDeliveryExtras: { delivery: { status: 'failed', artifacts: [{ status: 'saved' }] } },
      })
      expect(owner.addChildNode).toHaveBeenCalledOnce()
      expect(current.children.at(-1)?.nodeId).toBe('planned')
      expect(editor.project.blueprintDirty).toBe(true)
      expect(editor.project.blueprintTree.children).toHaveLength(0)
      expect(editor.project.readProjectPlanningInput().requirement).toBe('人工草稿')
      return
    }
    if (change === 'writeFailed') {
      await expect(run).rejects.toThrow('写入被拒')
      await expect(run).rejects.toMatchObject({
        __sparkAiDeliveryExtras: { delivery: { requestId: expect.any(String), candidateId: expect.any(String), status: 'failed', artifacts: [] } },
      })
      expect(owner.addChildNode).toHaveBeenCalledOnce()
      return
    }
    if (change === 'hostAfterSave') {
      await expect(run).rejects.toThrow('已确认保存')
      await expect(run).rejects.toMatchObject({
        cause: {message: 'AI 后续步骤失败'},
        __sparkAiDeliveryExtras: {delivery: {requestId:expect.any(String), candidateId:expect.any(String), status:'failed', artifacts:[{status:'saved'}]}},
      })
      expect(owner.addChildNode).toHaveBeenCalledOnce()
      return
    }
    if (change === 'cancelWithDraft') {
      await expect(run).rejects.toThrow('取消')
      await expect(run).rejects.toMatchObject({__sparkAiDeliveryExtras: {delivery: {artifacts: []}}})
      expect(owner.addChildNode).not.toHaveBeenCalled()
      expect(owner.dirty).toBe(true)
      return
    }
    if (change === 'cancelAfterCreate' || change === 'cancelDuringBinding' || change === 'changedDuringBinding') {
      await expect(run).rejects.toThrow(change === 'changedDuringBinding' ? '蓝图状态已变化' : '取消')
      if (change === 'cancelAfterCreate') expect(owner.addChildNode.mock.calls[0]?.[2].afterCreate).toBeTypeOf('function')
      expect(current.children).toHaveLength(1)
      expect(owner.addChildNode).toHaveBeenCalledOnce()
      return
    }
    if (change === 'cancelBefore' || change === 'cancelAfter') {
      await expect(run).rejects.toThrow('取消')
      expect(owner.addChildNode).toHaveBeenCalledTimes(change === 'cancelBefore' ? 0 : 1)
      if (change === 'cancelAfter') await expect(run).rejects.toMatchObject({
        __sparkAiDeliveryExtras: { delivery: { artifacts: [{ status: 'saved' }] } },
      })
      return
    }
    if (change !== 'unchanged') {
      await expect(run).rejects.toThrow('策划输入已过期')
      expect(owner.addChildNode).not.toHaveBeenCalled()
      if (change === 'savedEdit' || change === 'beforeScript') expect(editor.project.readProjectPlanningInput().requirement).toBe('人工更新')
      return
    }
    await expect(run).rejects.toThrow(/later plan change was refused|后续计划变更已拒绝/iu)

    expect(owner.addChildNode).toHaveBeenCalledOnce()
  })

  it('submits several independent leaves under one existing parent as one DataView batch', async () => {
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    let current = editor.project.blueprintTree
    const owner = {
      projectId: 'demo', hasTreeProjection: true, dirty: false,
      treeProjection: () => current,
      view: { queryColumns: BLUEPRINT_NODE_FIELDS.map(name => ({ name })) },
      hasOutput: (field: string) => BLUEPRINT_NODE_FIELDS.includes(field as never),
      addChildNodes: vi.fn(async (parentId: string, additions: readonly { nodeId: string; fields: Record<string, unknown> }[]) => {
        current = { ...current, children: [...current.children, ...additions.map(({nodeId, fields}) => ({
          nodeId, parentNodeId: parentId, projectId: 'demo', kind: 'page' as const,
          capability: { name: String(fields['name'] ?? '') }, source: {...fields, rowid: nodeId, SysId: 'demo', prowid: parentId},
        }))] }
        return additions.map(item => item.nodeId)
      }),
    }
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0] as unknown as Parameters<typeof resolveProjectPlanningDomainRoot>[0]
      const root = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' } as never)
      const existing = current.children[0]!
      await Promise.resolve(root.replaceBlueprintChildren({ children: [existing,
        {nodeId: 'planned-a', parentNodeId: current.nodeId, projectId: 'demo', kind: 'page', capability: {name: 'A'}, navigation: {title: 'A', order: 1, publishInMenu: true, showChildren: true, beginGroup: false}, source: {}},
        {nodeId: 'planned-b', parentNodeId: current.nodeId, projectId: 'demo', kind: 'page', capability: {name: 'B'}, navigation: {title: 'B', order: 2, publishInMenu: true, showChildren: true, beginGroup: false}, source: {}},
      ]}))
      expect(root.completeProjectPlanning()).toMatchObject({ok: true, completed: true})
      return createRunResult()
    })

    await expect(runProjectPlanningAiSession({ editor, reviewBlueprintChanges: approvePlanning, blueprintDataView: owner as never, saveBlueprintAfterRun: true })).resolves.toBeDefined()

    expect(owner.addChildNodes).toHaveBeenCalledOnce()
    expect(owner.addChildNodes).toHaveBeenCalledWith(current.nodeId, expect.arrayContaining([
      expect.objectContaining({nodeId: 'planned-a'}), expect.objectContaining({nodeId: 'planned-b'}),
    ]), expect.objectContaining({beforeStage: expect.any(Function), afterCreate: expect.any(Function)}))
    expect(current.children.map(node => node.nodeId)).toEqual(['orders', 'planned-a', 'planned-b'])
  })

  it('submits leaves under multiple existing parents as one DataView batch', async () => {
    const editor = createEditor('demo')
    const existing = editor.project.blueprintTree
    const rootChild: ProjectBlueprintTreeNodeData = {
      nodeId: 'root-page', parentNodeId: existing.nodeId, projectId: 'demo', kind: 'page',
      capability: { name: 'Root page' }, source: {},
      navigation: { title: 'Root page', order: 0, publishInMenu: true, showChildren: true, beginGroup: false },
    }
    const branch: ProjectBlueprintTreeNodeData = {
      nodeId: 'branch', parentNodeId: existing.nodeId, projectId: 'demo', kind: 'module',
      capability: { name: 'Branch' }, source: {}, children: [{
        nodeId: 'branch-page', parentNodeId: 'branch', projectId: 'demo', kind: 'page',
        capability: { name: 'Branch page' }, source: {},
        navigation: { title: 'Branch page', order: 0, publishInMenu: true, showChildren: true, beginGroup: false },
      }],
      navigation: { title: 'Branch', order: 1, publishInMenu: true, showChildren: true, beginGroup: false },
    }
    const current = { ...existing, children: [rootChild, branch] }
    editor.project.replaceBlueprintTree(current)
    editor.project.markBlueprintClean('root')
    const additions: Array<{ nodeId: string; parentNodeId: string; fields: Record<string, unknown> }> = []
    let confirmed = current
    const addChildNodesAcrossParents = vi.fn(async (commands: readonly typeof additions[number][]) => {
      additions.push(...commands)
      const rootCommands = commands.filter(command => command.parentNodeId === 'root-page')
      const nestedCommands = commands.filter(command => command.parentNodeId === 'branch')
      confirmed = {
        ...current,
        children: [
          {...rootChild, children: rootCommands.map(command => ({
            nodeId: command.nodeId, parentNodeId: command.parentNodeId, projectId: 'demo', kind: 'page' as const,
            capability: {name: String(command.fields['name']??'')}, source: {...command.fields,rowid:command.nodeId,SysId:'demo',prowid:command.parentNodeId},
            navigation:{title:String(command.fields['FunName']??''),order:Number(command.fields['FunOrderValue']??0),publishInMenu:true,showChildren:true,beginGroup:false},
          }))},
          {...branch, children:[...(branch.children??[]),...nestedCommands.map(command=>({
            nodeId: command.nodeId, parentNodeId: command.parentNodeId, projectId: 'demo', kind: 'page' as const,
            capability: {name: String(command.fields['name']??'')}, source: {...command.fields,rowid:command.nodeId,SysId:'demo',prowid:command.parentNodeId},
            navigation:{title:String(command.fields['FunName']??''),order:Number(command.fields['FunOrderValue']??0),publishInMenu:true,showChildren:true,beginGroup:false},
          }))]},
        ],
      }
      return commands.map(command => command.nodeId)
    })
    const owner = {
      projectId: 'demo', hasTreeProjection: true, dirty: false,
      treeProjection: () => confirmed,
      view: { queryColumns: BLUEPRINT_NODE_FIELDS.map(name => ({ name })) },
      hasOutput: (field: string) => BLUEPRINT_NODE_FIELDS.includes(field as never),
      addChildNodesAcrossParents,
    }
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0] as unknown as Parameters<typeof resolveProjectPlanningDomainRoot>[0]
      const root = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' } as never)
      const requested = [
        {...rootChild, children:[{nodeId:'root-new',parentNodeId:rootChild.nodeId,projectId:'demo',kind:'page' as const,capability:{name:'Root new'},source:{},navigation:{title:'Root new',order:1,publishInMenu:true,showChildren:true,beginGroup:false}}]},
        {...branch,children:[...(branch.children??[]),{nodeId:'branch-new',parentNodeId:branch.nodeId,projectId:'demo',kind:'page' as const,capability:{name:'Branch new'},source:{},navigation:{title:'Branch new',order:1,publishInMenu:true,showChildren:true,beginGroup:false}}]},
      ]
      await Promise.resolve(root.replaceBlueprintChildren({children:requested}))
      expect(root.completeProjectPlanning()).toMatchObject({ok:true,completed:true})
      return createRunResult()
    })

    await expect(runProjectPlanningAiSession({editor,reviewBlueprintChanges: approvePlanning, blueprintDataView:owner as never,saveBlueprintAfterRun:true})).resolves.toBeDefined()

    expect(owner.addChildNodesAcrossParents).toHaveBeenCalledOnce()
    expect(additions.map(command=>[command.nodeId,command.parentNodeId])).toEqual([
      ['root-new','root-page'],['branch-new','branch'],
    ])
    expect(confirmed.children.find(node=>node.nodeId==='root-page')?.children?.map(node=>node.nodeId)).toEqual(['root-new'])
    expect(confirmed.children.find(node=>node.nodeId==='branch')?.children?.map(node=>node.nodeId)).toEqual(['branch-page','branch-new'])
  })

  it('窗口任务必须带原视图和人工审查依据，不能覆盖已确认输入',()=>{
    type Reviewed = Extract<ProjectPlanningAiRunCommand,{dialog:unknown}>
    expectTypeOf<Reviewed>().not.toBeNever()
    expectTypeOf<Omit<Reviewed,'blueprintDataView'>>().not.toExtend<ProjectPlanningAiRunCommand>()
    expectTypeOf<Omit<Reviewed,'dialog'> & {dialog:Pick<Reviewed['dialog'],'isCurrent'>}>().not.toExtend<ProjectPlanningAiRunCommand>()
    expectTypeOf<Omit<Reviewed,'planningAttachmentRef'> & {planningAttachmentRef:string}>().not.toExtend<ProjectPlanningAiRunCommand>()
    expectTypeOf<Omit<Reviewed,'userMessage'> & {userMessage:string}>().not.toExtend<ProjectPlanningAiRunCommand>()
  })

  it.each(['planningAttachmentRef','requirementOverride','userMessage','scopeNodeIds','includeEmptyRequirement'])('脚本追加 %s 不得替换已审材料',async key=>{
    const editor=createEditor()
    const blueprintDataView=planningView(editor.project.blueprintTree)
    const dialog={isCurrent:()=>true,review:capturePlanningReview(editor.project)}
    const command={editor,blueprintDataView,dialog}
    Reflect.set(command,key,key==='scopeNodeIds'?['orders']:key==='includeEmptyRequirement'?true:'替换')
    await expect(runProjectPlanningAiSession(command)).rejects.toThrow('已确认材料')
    expect(blueprintDataView.treeProjection).not.toHaveBeenCalled()
    expect(mocks.activateProjectPlanningAgentWorkflow).not.toHaveBeenCalled()
  })

  it.each(['closed', 'requirement', 'attachment'])('checks the reviewed material before activation (%s)', async change => {
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    const tree = editor.project.blueprintTree
    const original = editor.project.readProjectPlanningInput()
    const changed = change === 'attachment'
      ? { ...tree, source: { ...tree.source, planningAttachmentRef: 'new.docx' } }
      : { ...tree, capability: { ...tree.capability, description: '正式树新需求' } }
    const owner = planningView(changed)
    const isPlanningCurrent = () => {
      const current = editor.project.readProjectPlanningInput()
      return change !== 'closed' && current.requirement === original.requirement &&
        current.planningAttachmentRef === original.planningAttachmentRef
    }
    await expect(runProjectPlanningAiSession({ editor, blueprintDataView: owner, dialog:{isCurrent:isPlanningCurrent,review:capturePlanningReview(editor.project)} }))
      .rejects.toThrow('重新确认')
    expect(mocks.activateProjectPlanningAgentWorkflow).not.toHaveBeenCalled()
    expect(mocks.projectPlanningRun).not.toHaveBeenCalled()
    expect(editor.project.readProjectPlanningInput()).toEqual(change === 'closed' ? original : expect.objectContaining(
      change === 'attachment' ? { planningAttachmentRef: 'new.docx' } : { requirement: '正式树新需求' },
    ))
  })

  it.each(['需求','附件','发布指针','场景','移除','工作区改回'])('项目需求不变时，正式树更换原节点的%s须重新确认',async mode=>{
    const editor=createEditor()
    const project=editor.project
    project.markBlueprintClean('root')
    const tree=project.blueprintTree
    const dialog={isCurrent:()=>true,review:capturePlanningReview(project)}
    const updated={...tree,children:tree.children.flatMap<ProjectBlueprintTreeNodeData>(node=>{
      if(mode==='移除')return []
      if(mode==='附件')return [{...node,source:{...node.source,planningAttachmentRef:'新件.docx'}}]
      if(mode==='发布指针')return [{...node,source:{...node.source,VersionId:'next'}}]
      if(mode==='场景')return [{...node,dataSpace:{scenarioId:'other',models:[]}}]
      return [{...node,capability:{...node.capability,description:'新版订单页'}}]
    })}
    if(mode==='工作区改回'){
      project.replaceBlueprintTree(updated)
      project.replaceBlueprintTree(tree)
      project.markBlueprintClean('root')
    }
    const blueprintDataView=planningView(mode==='工作区改回'?tree:updated)
    await expect(runProjectPlanningAiSession({editor,blueprintDataView,dialog})).rejects.toThrow('重新确认')
    expect(mocks.activateProjectPlanningAgentWorkflow).not.toHaveBeenCalled()
    expect(mocks.projectPlanningRun).not.toHaveBeenCalled()
  })

  it('builds planning inputs from the complete DataView tree rather than stale workspace rows', async () => {
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    const tree = { ...editor.project.blueprintTree, children: [...editor.project.blueprintTree.children, {
      nodeId: 'data-view-only', parentNodeId: 'homepage_root', projectId: 'demo', kind: 'page' as const,
      capability: { name: 'DataView only', description: 'authoritative row' }, source: {},
    }] }
    const owner = { projectId: 'demo', hasTreeProjection: true, dirty: false, treeProjection: () => tree }

    const result = await runProjectPlanningAiSession({ editor, blueprintDataView: owner as never })

    expect(result.input.blueprintNodes.map(node => node.nodeId)).toContain('data-view-only')
    expect(editor.project.blueprintDirty).toBe(false)
  })

  it.each(['原值冲突','已派发','回执丢失'])('混合批完成预检后才登记原候选核验 %s',async mode=>{
    const editor=createEditor()
    const tree=editor.project.blueprintTree
    editor.project.markBlueprintClean('root')
    const rows=createBlueprintRuntimeDataSet('demo',tree).snapshotRows()
    const fixture=createBlueprintRuntimeDataSet('demo',tree,{sharedRows:rows,addAllowed:true,childAllowed:true},mode==='回执丢失')
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'demo',()=>undefined)
    const current=await owner.loadProjectTree()
    const register=vi.fn(), prepare=vi.fn(async()=>register)
    const bridge={...planningBridge.createAiAgentTurnCallbacks(),prepareBlueprintCheck:prepare,releaseBlueprintCheck:vi.fn()}
    const factory=vi.spyOn(planningBridge,'createAiAgentTurnCallbacks').mockReturnValueOnce(bridge)
    try{
      mocks.projectPlanningRun.mockImplementationOnce(async()=>{
        const binding=mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
        if(!binding)throw Error('缺少正式策划工作流')
        const root=resolveProjectPlanningDomainRoot(binding,{moduleInstanceId:'demo',toolCall:{
          turnId:'local-turn',toolName:'model_script',callId:'original',round:1,
          serviceTurn:{sessionId:'s',acceptedTurnId:'accepted',pendingTurnId:'pending'},
        }})
        const first=current.children[0]!
        await root.replaceBlueprintChildren({children:[
          {...first,capability:{...first.capability,description:'策划版'}},
          {nodeId:'added',projectId:'demo',parentNodeId:current.nodeId,kind:'page',capability:{name:'新增'},source:{},
            navigation:{title:'新增',order:2,publishInMenu:false,showChildren:false,beginGroup:false}},
        ]})
        return createRunResult()
      })
      const run=runProjectPlanningAiSession({
        editor,blueprintDataView:owner,saveBlueprintAfterRun:true,events:{onToolReceiptMissing:vi.fn()},
        reviewBlueprintChanges:async change=>{
          if(mode==='原值冲突') rows[1]!['memo']='他人先改'
          return approvePlanning(change)
        },
      })
      if(mode==='已派发')await expect(run).resolves.toMatchObject({savedBlueprint:true})
      else await expect(run).rejects.toThrow(mode==='回执丢失'?/timeout|未知|核验/:/原值已变化/)
      expect(prepare).toHaveBeenCalledOnce()
      expect(bridge.releaseBlueprintCheck).toHaveBeenCalledOnce()
      if(mode==='原值冲突'){
        expect(fixture.save).not.toHaveBeenCalled()
        expect(register).not.toHaveBeenCalled()
        expect(owner.dirty).toBe(false)
        expect(rows).toHaveLength(2)
        expect(rows[1]!['memo']).toBe('他人先改')
      }else{
        expect(register).toHaveBeenCalledOnce()
        expect(register).toHaveBeenCalledBefore(fixture.save)
        expect(fixture.save).toHaveBeenCalledOnce()
        expect(fixture.readWriteCount()).toBe(1)
      }
    }finally{factory.mockRestore()}
  })

  it.each(['采纳并拒绝','越界','整树','过期选区','取消','空选区','未选行先改'])('原窗口局部重生 %s',async mode=>{
    const editor=createEditor(),project=editor.project
    const item=project.blueprintTree.children[0]!
    project.replaceBlueprintChildren(['a','b','manual'].map((nodeId,i)=>({...item,nodeId,
      navigation:{title:'同名',order:i+1,publishInMenu:false,showChildren:false,beginGroup:false},
      capability:{name:'同名',description:`人工${nodeId}`}})))
    project.markBlueprintClean('root')
    const tree=project.blueprintTree, rows=createBlueprintRuntimeDataSet('demo',tree).snapshotRows()
    const fixture=createBlueprintRuntimeDataSet('demo',tree,{sharedRows:rows})
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'demo',()=>undefined)
    project.replaceBlueprintTree(await owner.loadProjectTree())
    project.markBlueprintClean('root')
    const ids=['b','a']
    if(mode==='空选区'){
      expect(()=>capturePlanningReview(project,[])).toThrow()
      expect(()=>capturePlanningReview(project,['homepage_root'])).toThrow()
      return
    }
    const review=capturePlanningReview(project,ids)
    ids.push('manual')
    expect(review.nodes.map(n=>n.nodeId)).toEqual(['a','b'])
    if(mode==='过期选区'||mode==='未选行先改'){
      const row=rows.find(r=>r['rowid']===(mode==='过期选区'?'a':'manual'))!
      row['memo']='人工最新'
      await owner.loadProjectTree()
    }
    const decide=vi.fn<PlanningReviewer>(async ({commands})=>{
      if(mode==='取消')return 'cancel'
      expect(commands.map(c=>c.nodeId)).toEqual(['a','b'])
      return {decisions:commands.map(command=>command.nodeId==='a'
        ?{command,decision:'revise',revision:{memo:'确认修订'}}:{command,decision:'reject'}),confirm:async()=>'submit'}
    })
    if(mode!=='过期选区')mocks.projectPlanningRun.mockImplementationOnce(async()=>{
      const binding=mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
      if(!binding)throw Error('缺少局部策划工作流')
      const root=resolveProjectPlanningDomainRoot(binding,{moduleInstanceId:'demo'})
      expect(root.findNodeById('manual')).toBeNull()
      expect(()=>root.blueprintTree).toThrow()
      expect(root.completeProjectPlanning().ok).toBe(false)
      if(mode==='整树')await root.replaceBlueprintChildren([])
      const applied=await root.revisePlanningNodes({revisions:[
        {nodeId:'a',memo:'拟修改'},{nodeId:mode==='越界'?'manual':'b',memo:'拟拒绝'},
      ]})
      expect(applied).toEqual({nodeIds:['a']})
      const next=resolveProjectPlanningDomainRoot(binding,{moduleInstanceId:'demo'})
      expect(next.completeProjectPlanning()).toMatchObject({ok:true,nodeCount:1,blueprintKinds:['page']})
      expect(JSON.stringify(next.completeProjectPlanning())).not.toContain('manual')
      return createRunResult()
    })
    const pending=runProjectPlanningAiSession({editor,dialog:{isCurrent:()=>true,review},blueprintDataView:owner,
      saveBlueprintAfterRun:true,reviewBlueprintChanges:decide})
    if(mode==='采纳并拒绝'||mode==='未选行先改'){
      const result=await pending
      expect(result.savedBlueprint).toBe(true)
      expect(result.confirmedObjects).toEqual([{nodeId:'a',kind:'update',fields:['memo']}])
      expect(result.input.blueprintNodes.map(item=>item.nodeId)).toEqual(['a','b'])
      expect(result.matchesConfirmedPlan?.(project,'a')).toBe(true)
      expect(result.matchesConfirmedPlan?.(project,'b')).toBe(false)
      expect(result.matchesConfirmedPlan?.(project,'manual')).toBe(false)
      expect(fixture.readWriteCount()).toBe(1)
      const reopened=createBlueprintRuntimeDataSet('demo',tree,{sharedRows:rows})
      const readback=await new BlueprintWorkspaceDataView(reopened.dataSet,'demo',()=>undefined).loadProjectTree()
      expect(readback.children.map(n=>n.capability.description)).toEqual(['确认修订','人工b',mode==='未选行先改'?'人工最新':'人工manual'])
      expect(reopened.save).not.toHaveBeenCalled()
    }else{
      await expect(pending).rejects.toThrow(/选区|范围|未采纳|材料|确认/u)
      expect(decide).toHaveBeenCalledTimes(mode==='取消'?1:0)
      expect(fixture.save).not.toHaveBeenCalled()
    }
  })

  it.each(['修改并插入','只调整模块顺序'])('工作台交给页面的来源只含获准节点，不扩到子树 %s',async mode=>{
    const editor=createEditor()
    const {nodeId,children}=editor.project.blueprintTree
    const existing=children[0]!
    const group:ProjectBlueprintTreeNodeData={nodeId:'orders-group',parentNodeId:nodeId,projectId:'demo',kind:'module',
      capability:{name:'订单模块',description:'原模块说明'},navigation:{title:'订单入口',order:10,publishInMenu:false,showChildren:false,beginGroup:false},
      source:{},children:[{...existing,parentNodeId:'orders-group',navigation:{title:'订单页',order:10,publishInMenu:false,showChildren:false,beginGroup:false}}]}
    const sibling:ProjectBlueprintTreeNodeData={...existing,nodeId:'other',navigation:{title:'其他业务',order:20,publishInMenu:false,showChildren:false,beginGroup:false}}
    editor.project.replaceBlueprintChildren([group,sibling])
    editor.project.markBlueprintClean('root')
    const fixture=createBlueprintRuntimeDataSet('demo',editor.project.blueprintTree,{addAllowed:true,childAllowed:true})
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'demo',()=>undefined)
    const [original,other]=(await owner.loadProjectTree()).children
    if(!original?.children?.[0] || !other?.navigation)throw Error('缺少原树')
    const current=original.children[0]
    const reorder=mode==='只调整模块顺序'
    mocks.projectPlanningRun.mockImplementationOnce(async()=>{
      const binding=mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
      if(!binding)throw Error('缺少正式策划工作流')
      const root=resolveProjectPlanningDomainRoot(binding,{moduleInstanceId:'demo'})
      await root.replaceBlueprintChildren({children:reorder
        ? [{...other,navigation:{...other.navigation!,order:5}},original]
        : [{...original,capability:{...original.capability,description:'修订模块'},children:[
          {nodeId:'insert',projectId:'demo',parentNodeId:'orders-group',kind:'page',capability:{name:'新建订单'},source:{},
            navigation:{title:'新建订单',order:5,publishInMenu:false,showChildren:false,beginGroup:false}},
          {...current,capability:{...current.capability,description:'应拒绝'}},
        ]},other]})
      return createRunResult()
    })
    const result=await runProjectPlanningAiSession({
      editor,blueprintDataView:owner,saveBlueprintAfterRun:true,
      reviewBlueprintChanges:async({commands})=>({decisions:commands.map(command=>({
        command,decision:command.nodeId==='orders'?'reject':'accept',
      })),confirm:async()=>'submit'}),
    })
    expect(fixture.readWriteCount()).toBe(1)
    expect(result.savedBlueprint).toBe(true)
    expect(result.confirmedObjects?.map(item=>item.nodeId)).toEqual(reorder?['other']:['insert','orders-group'])
    expect(result.matchesConfirmedPlan?.(editor.project,'orders-group')).toBe(!reorder)
    expect(result.matchesConfirmedPlan?.(editor.project,'insert')).toBe(!reorder)
    expect(result.matchesConfirmedPlan?.(editor.project,'other')).toBe(reorder)
    expect(result.matchesConfirmedPlan?.(editor.project,'orders')).toBe(false)
    expect(editor.project.readBlueprintNodePlanningInput('orders').requirement).toBe('订单页')
  })

  it('只向已采纳的节点交接策划来源，拒绝项保留原说明', async () => {
    const editor = createEditor()
    const tree = editor.project.blueprintTree
    const first = tree.children[0]!
    editor.project.replaceBlueprintChildren([{...first},{...first,nodeId:'stock'}])
    editor.project.markBlueprintClean('root')
    const fixture = createBlueprintRuntimeDataSet('demo',editor.project.blueprintTree)
    const owner = new BlueprintWorkspaceDataView(fixture.dataSet,'demo',()=>undefined)
    const current = await owner.loadProjectTree()
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const binding = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
      if (!binding) throw Error('缺少正式策划工作流')
      const root = resolveProjectPlanningDomainRoot(binding,{moduleInstanceId:'demo'})
      await root.replaceBlueprintChildren({children:current.children.map(item => ({
        ...item,capability:{...item.capability,description:'同名候选'},
      }))})
      return createRunResult()
    })
    const confirm = vi.fn(async () => 'submit' as const)
    const result = await runProjectPlanningAiSession({
      editor,blueprintDataView:owner,saveBlueprintAfterRun:true,
      reviewBlueprintChanges:async ({commands}) => ({
        decisions:commands.map(command => ({command,decision:command.nodeId === 'stock' ? 'accept' : 'reject'})),confirm,
      }),
    })
    expect(confirm).toHaveBeenCalledWith([expect.objectContaining({nodeId:'stock',kind:'update'})])
    expect(result.confirmedObjects).toEqual([{nodeId:'stock',kind:'update',fields:['memo']}])
    expect(fixture.readWriteCount()).toBe(1)
    expect(result.matchesConfirmedPlan?.(editor.project,current.nodeId)).toBe(true)
    expect(result.matchesConfirmedPlan?.(editor.project,'stock')).toBe(true)
    expect(result.matchesConfirmedPlan?.(editor.project,'orders')).toBe(false)
    expect(editor.project.blueprintTree.children[0]?.capability.description).toBe('订单页')
  })

  it.each([true,false])('原批被拒后即使工具截获异常也必须交付未应用结论 %s',async caught=>{
    const editor=createEditor()
    editor.project.markBlueprintClean('root')
    const fixture=createBlueprintRuntimeDataSet('demo',editor.project.blueprintTree,{},false,true)
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'demo',()=>undefined)
    const tree=await owner.loadProjectTree()
    mocks.projectPlanningRun.mockImplementationOnce(async()=>{
      const activation=mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
      if(!activation)throw Error('缺少正式策划工作流')
      const root=resolveProjectPlanningDomainRoot(activation,{moduleInstanceId:'demo'})
      const child=tree.children[0]!
      try{
        await root.replaceBlueprintChildren({children:[{...child,capability:{...child.capability,description:'新说明'}}]})
      }catch(error){if(!caught)throw error}
      return createRunResult()
    })
    const run=runProjectPlanningAiSession({editor,blueprintDataView:owner,reviewBlueprintChanges: approvePlanning,saveBlueprintAfterRun:true})
    await expect(run).rejects.toThrow('明确未应用')
    await expect(run).rejects.toMatchObject({__sparkAiDeliveryExtras:{delivery:{
      status:'failed',requestId:expect.any(String),candidateId:expect.any(String),artifacts:[],
    }}})
    expect(fixture.save).toHaveBeenCalledOnce()
    expect(fixture.readWriteCount()).toBe(0)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(owner.dirty).toBe(false)
  })

  it.each(['caught','hostError','aborted','unknown'])('keeps DataView receipt pending even when dirtyTracking is clear (%s)', async mode => {
    const adapter = createAiRunAdapter()
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    expect('saveAll' in editor).toBe(false)
    const current = editor.project.blueprintTree
    let pending = false
    const owner = {
      projectId: 'demo', hasTreeProjection: true, dirty: false,
      get hasPendingChildCreate() { return pending && mode !== 'unknown' && mode !== 'aborted' },
      get hasPendingBlueprintCommand() { return pending },
      get hasUnconfirmedSave() { return pending && mode === 'unknown' },
      treeProjection: () => current,
      view: { queryColumns: BLUEPRINT_NODE_FIELDS.map(name => ({ name })) },
      hasOutput: (field: string) => BLUEPRINT_NODE_FIELDS.includes(field as never),
      addChildNode: vi.fn(async () => { pending = true; throw new Error('readback not confirmed') }),
    }
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0] as unknown as Parameters<typeof resolveProjectPlanningDomainRoot>[0]
      const root = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' } as never)
      try {
        await Promise.resolve(root.replaceBlueprintChildren({ children: [...current.children, { nodeId: 'planned', parentNodeId: current.nodeId, projectId: 'demo', kind: 'page', capability: { name: 'Planned' }, source: {} }] }))
      } catch (error) {
        if (mode === 'hostError') throw error
        if (mode === 'aborted' || mode === 'unknown') adapter.abort()
      }
      return createRunResult()
    })

    const run = runProjectPlanningAiSession({ adapter, editor, reviewBlueprintChanges: approvePlanning, blueprintDataView: owner as never, saveBlueprintAfterRun: true })
    await expect(run).rejects.toThrow(/DataView 命令仍待核验/iu)
    await expect(run).rejects.toMatchObject({
      __sparkAiDeliveryExtras: {delivery: {status:'failed', blueprintPending:true, artifacts:[{status:'dirty'}]}},
    })
    if (mode === 'unknown') await expect(run).rejects.toThrow('回执未知')
    if (mode === 'hostError') await expect(run).rejects.toMatchObject({cause: expect.any(Error)})

    expect(owner.addChildNode).toHaveBeenCalledOnce()
    expect(pending).toBe(true)
  })

  it('fails closed before blueprint mutation and delivery can call the legacy save path', async () => {
    const editor = createEditor('demo')
    const originalTree = editor.project.blueprintTree
    editor.project.markBlueprintClean('root')
    expect('saveAll' in editor).toBe(false)
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const activation = mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0] as unknown as {
        getProjectPlanningEditor: (context: { moduleInstanceId: string }) => ProjectWorkspace
      }
      const root = resolveProjectPlanningDomainRoot(activation, { moduleInstanceId: 'demo' } as never)
      await Promise.resolve(root.replaceBlueprintChildren({ children: [] }))
      return createRunResult()
    })

    await expect(runProjectPlanningAiSession({
      editor,
      host: createAiHost(),
      saveBlueprintAfterRun: true,
    })).rejects.toThrow(/nodeId.*DataView.*rowid/iu)

    expect(editor.project.blueprintTree).toEqual(originalTree)
    expect(editor.project.blueprintDirty).toBe(false)
  })

  it('creates an isolated host per run when none is injected', async () => {
    const hosts: AiAgentHost[] = []
    mocks.activateProjectPlanningAgentWorkflow.mockImplementation(async (options: { host: AiAgentHost }) => {
      hosts.push(options.host)
      return {host: mocks.projectPlanningHost, source: {sha256: 'planning-original'}}
    })

    await runProjectPlanningAiSession({ editor: createEditor('alpha') })
    await runProjectPlanningAiSession({ editor: createEditor('beta') })

    expect(hosts).toHaveLength(2)
    expect(hosts[0]).not.toBe(hosts[1])
  })

  it.each(['补需求', '补附件', '新增空节点', '仅选订单', '空白无材料', '能力改名', '仅排序变化'])('策划期间材料入选范围变化：%s', async mode => {
    const editor = createEditor('demo')
    editor.project.markBlueprintClean('root')
    const tree = editor.project.blueprintTree
    const leaf = {nodeId: 'dispatch', parentNodeId: tree.nodeId, projectId: 'demo', kind: 'page' as const,
      capability: {name: '分派'}, source: {}}
    const sameTitle = mode === '能力改名' || mode === '仅排序变化'
    const navigation = {title: '工单中心', order: 1, publishInMenu: true, showChildren: true, beginGroup: false}
    const selected = tree.children.map(node => ({...node, navigation}))
    let current = {...tree, children: sameTitle ? selected : mode === '新增空节点' ? tree.children : [...tree.children, leaf]}
    const owner = {projectId: 'demo', hasTreeProjection: true, dirty: false, treeProjection: () => current}
    mocks.projectPlanningRun.mockImplementationOnce(async () => {
      const description = mode === '补需求' || mode === '仅选订单' ? '按工单分派' : ' '
      const source = mode === '补附件' ? {planningAttachmentRef: 'dispatch.docx'} : {}
      current = {...tree, children: sameTitle ? selected.map(node => mode === '能力改名'
        ? {...node, capability: {...node.capability, name: '分派'}}
        : {...node, navigation: {...navigation, order: 2}})
        : [...tree.children, {...leaf, capability: {...leaf.capability, description}, source}]}
      return createRunResult()
    })
    const run = runProjectPlanningAiSession({editor, blueprintDataView: owner as never,
      includeEmptyRequirement: mode === '新增空节点', ...(sameTitle || mode === '仅选订单' ? {scopeNodeIds: ['orders']} : {})})
    if (mode === '仅排序变化') expect((await run).input.blueprintNodes[0]?.title).toBe('工单中心')
    else if (mode === '仅选订单' || mode === '空白无材料') {
      expect((await run).input.blueprintNodes.map(node => node.nodeId)).not.toContain('dispatch')
    } else await expect(run).rejects.toThrow('策划输入已过期')
  })
})

function checkReviewMaterial(item: Parameters<NonNullable<ProjectPlanningAiRunCommand['reviewBlueprintChanges']>>[0], attempt: number): void {
  const {planningInput, definitionSource} = item
  const orders = planningInput.blueprintNodes.find(node => node.nodeId === 'orders')
  if (!orders) throw Error('缺少原订单需求')
  if (attempt === 1) {
    Reflect.set(planningInput, 'requirement', '拒绝后的替代需求')
    Reflect.set(orders, 'requirement', '同名节点的替代需求')
    Reflect.set(definitionSource, 'sha256', 'replaced')
    Reflect.set(item, 'candidateId', 'replaced')
  }
  expect(planningInput.requirement).toBe('订单与库存管理')
  expect(orders.requirement).toBe('订单页')
  expect(definitionSource.sha256).toBe('planning-original')
  expect(item.candidateId).not.toBe('replaced')
}

it.each(['completed','aborted','rejected','thrown'])('closes planning tool and review callbacks after adapter %s', async mode => {
  const editor = createEditor()
  const revision = editor.project.revision
  const change = {projectId:'demo',rootNodeId:editor.project.blueprintTree.nodeId,commands:[]}
  let approve = () => {}
  const review = vi.fn<PlanningReviewer>(() => new Promise(resolve => { approve = () => resolve({decisions:[]}) }))
  let late: ReturnType<PlanningReviewer> | undefined
  const active = () => mocks.activateProjectPlanningAgentWorkflow.mock.calls.at(-1)?.[0]
  const adapter: AiRunAdapterState = {
    isRunning: () => false, abort: vi.fn(), snapshot: emptyAiRunSnapshot, subscribe: () => () => {},
    run: () => {
      active()?.assertPlanningInput?.('tool')
      late = active()?.reviewBlueprintChanges?.(change)
      if (mode === 'thrown') throw Error('adapter failed')
      if (mode === 'rejected') return Promise.reject(Error('adapter failed'))
      return Promise.resolve(mode === 'aborted' ? 'aborted' : 'completed')
    },
  }
  try {
    const run = runProjectPlanningAiSession({editor,adapter,reviewBlueprintChanges:review})
    if (mode === 'completed') await run
    else await expect(run).rejects.toThrow(mode === 'aborted' ? '已取消' : 'adapter failed')
    const prior = active()
    expect(review).toHaveBeenCalledOnce()
    await runProjectPlanningAiSession({editor,adapter:{...adapter,run:async () => {
      active()?.assertPlanningInput?.('tool')
      approve()
      expect(await late).toBe('cancel')
      for (const phase of ['tool','start','stage'] as const) {
        expect(() => prior?.assertPlanningInput?.(phase)).toThrow('策划工具会话已结束')
      }
      expect(() => prior?.assertPlanningInput?.('confirmed',{tree:editor.project.blueprintTree,commands:change.commands,conflictNodeId:null})).not.toThrow()
      expect(() => prior?.tryBeginDataViewBlueprintWrite?.('demo',change.commands)).toThrow('策划工具会话已结束')
      expect(await prior?.reviewBlueprintChanges?.(change)).toBe('cancel')
      return 'completed'
    }}})
    expect(review).toHaveBeenCalledOnce()
    expect(editor.project.revision).toBe(revision)
  } finally { approve(); editor.dispose() }
})

it.each(['foreign','arguments','instance','tool','cancel','late','stable'])('isolates parallel planning approvals and results on %s', async mode => {
  const first = createEditor('APP-A'), second = createEditor('APP-B')
  const trace = createTraceSink(), events = {onToolCall:vi.fn()}, onAbort = vi.fn()
  const input = {moduleId:'projectPlanning',moduleInstanceId:'APP-A',instanceId:'a',toolName:'model_query',args:{node:{id:'orders'}}}
  let release = () => {}
  const wait = new Promise<void>(resolve => {release = resolve})
  const approve = vi.fn<AiRunBeforeFunctionCall>(async () => {await wait; return {status:'allow'}})
  let original: Parameters<AiRunAdapterState['run']>[0] | undefined
  let pending: ReturnType<AiRunBeforeFunctionCall> | undefined
  const adapter: AiRunAdapterState = {
    isRunning:() => false, abort:vi.fn(), snapshot:emptyAiRunSnapshot, subscribe:() => () => {},
    run:async command => {
      original = command
      pending = command.beforeFunctionCall?.(mode === 'foreign' ? {...input,moduleInstanceId:'APP-B'} : input)
      if (mode !== 'late') await pending
      return 'completed'
    },
  }
  try {
    const run = runProjectPlanningAiSession({editor:first,adapter,trace,events,onAbort,beforeFunctionCall:approve})
    await vi.waitFor(() => expect(original).toBeDefined())
    if (mode === 'late') await run
    const other = await runProjectPlanningAiSession({editor:second,beforeFunctionCall:() => ({status:'allow'}),
      adapter:{...adapter,run:async command => {
        if (mode === 'arguments') input.args.node.id = 'dispatch'
        if (mode === 'instance') input.instanceId = 'b'
        if (mode === 'tool') input.toolName = 'model_script'
        if (mode === 'cancel') {
          const activations = mocks.activateProjectPlanningAgentWorkflow.mock.calls
          const firstSignal = activations.at(-2)?.[0].knowledgeSignal
          const secondSignal = activations.at(-1)?.[0].knowledgeSignal
          expect(firstSignal?.aborted).toBe(false)
          original?.onAbort?.('cancel A')
          expect(firstSignal?.aborted).toBe(true)
          expect(secondSignal?.aborted).toBe(false)
        }
        if (mode === 'late' || mode === 'cancel') {
          original?.trace?.appendToolCall(createToolCallRecord())
          original?.trace?.reset()
          original?.onAbort?.('late')
        }
        release()
        const decision = await command.beforeFunctionCall?.({...input,moduleInstanceId:'APP-B',instanceId:'b'})
        expect(decision?.status).toBe('allow')
        command.trace?.appendToolCall(createToolCallRecord())
        return 'completed'
      }}})
    if (mode === 'cancel') await expect(run).rejects.toThrow('已取消')
    else await run
    expect(other.sawToolCall).toBe(true)
    expect((await pending)?.status).toBe(mode === 'stable' ? 'allow' : 'abort')
    expect(approve).toHaveBeenCalledTimes(mode === 'foreign' ? 0 : 1)
    if (mode === 'arguments') expect(approve.mock.calls[0]?.[0].args).toEqual({node:{id:'orders'}})
    expect(events.onToolCall).not.toHaveBeenCalled()
    expect(trace.reset).not.toHaveBeenCalled()
    expect(onAbort).toHaveBeenCalledTimes(mode === 'cancel' ? 1 : 0)
  } finally {release();first.dispose();second.dispose()}
})

it.each(['root', 'child'])('rejects a malformed %s reference before local planning can fall back to another file', async location => {
  const editor = createEditor()
  try {
    const tree = editor.project.blueprintTree
    const source = {planningAttachmentRef: {name: 'unbound.docx'}}
    editor.project.replaceProjectInfo({planningAttachmentRef: 'fallback.docx'})
    editor.project.replaceBlueprintTree(location === 'root' ? {...tree, source}
      : {...tree, children: tree.children.map(node => ({...node, source}))})
    const before = mocks.activateProjectPlanningAgentWorkflow.mock.calls.length
    await expect(runProjectPlanningAiSession({editor})).rejects.toThrow('策划附件引用无效')
    expect(mocks.activateProjectPlanningAgentWorkflow).toHaveBeenCalledTimes(before)
  } finally {editor.dispose()}
})
