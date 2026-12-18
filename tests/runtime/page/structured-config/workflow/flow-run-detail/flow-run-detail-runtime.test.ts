import {describe, expect, it, onTestFinished, vi} from 'vitest'
import {DataSet, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'

import {buildFlowDesignScenario} from '../flow-design/flow-design-data.fixture'

const {FLOW_DESIGN_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID, prepareFlowRunDetailPage} = await import('@/platform-adapters/resources/system/workflow/manage')

const MONITOR_SCENARIO_ID = 'E328FBBF518141973C575D612CD75151'

async function createRuntime(multiple = false) {
  const {ds: design} = buildFlowDesignScenario()
  const monitor = DataSet.fromJson({scenarioId: MONITOR_SCENARIO_ID, tables: {}})
  const workbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
  function bind(tableName: string, row: Record<string, string>) {
    const resource = {resourceType: 'logical-view', resourceId: tableName}
    const columns = Object.keys(row).map(name => ({name, primary: name === 'rowid'}))
    const view = ensureDataSetResourceView({dataSet: workbench, tableName, resource, columns})
    bindDataSetReadonlyCommandQuery(view, {resource, guard: () => {}, loadRows: async () => multiple && tableName === 'WFOBJ_FLOW_Waiting' ? [row, {...row, rowid: 'W2', UserID: 'U2'}] : [row]})
    return view
  }
  const step = {rowid: 'S1', WFOBJID: 'WF-1', FlowID: 'FM-1', WFMID: 'FM-1', STATUS: '1', SendNodeModelId: 'N2', ReceiveNodeModelId: 'N1'}
  const waiting = {rowid: 'W1', UserID: 'U1', wfid: 'WF-1', WFOBJID: 'WF-1', FlowID: 'FM-1', StepID: 'S1', NodeID: 'N1'}
  const steps = bind('WFOBJ_FLOW_RELATIONLINE_STEP', step)
  const pending = bind('WFOBJ_FLOW_Waiting', waiting)
  const sets = new Map([[FLOW_DESIGN_SCENARIO_ID, design], [MONITOR_SCENARIO_ID, monitor], [FLOW_WORKBENCH_SCENARIO_ID, workbench]])
  const runtime = new PageRuntime({pageId: 'run-detail', scenarioIds: [...sets.keys()], loadScenario: async id => {
    const set = sets.get(id)
    if (!set) throw Error('未登记的测试场景')
    return set
  }})
  onTestFinished(() => runtime.dispose())
  await runtime.load()
  return {runtime, step, waiting, steps, pending}
}

describe('prepareFlowRunDetailPage', () => {
  it('refreshes step views and returns design graph keys', async () => {
    const {runtime} = await createRuntime()
    const result = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
    expect(result.stepViewKey).toContain('WFOBJ_FLOW_RELATIONLINE_STEP')
    expect(result.waitingViewKey).toContain('WFOBJ_FLOW_Waiting')
    expect(result.nodeViewKey).toContain('WFM_FLOW_NODE')
    expect(result.graphLayout.nodePositions).toBeDefined()
    expect(result.nodeBadges).toEqual({N1: 'waiting', N2: 'completed'})
  })

  it.each(['steps', 'pending'] as const)('rejects a truncated %s query before graph projection', async key => {
    const input = await createRuntime()
    vi.spyOn(input[key], 'nextPageAvailable', 'get').mockReturnValue(true)
    await expect(prepareFlowRunDetailPage({runtime: input.runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow('不完整')
  })

  it('does not reuse old steps for a missing or mismatched instance', async () => {
    const {runtime, step} = await createRuntime()
    await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
    await expect(prepareFlowRunDetailPage({runtime, wfid: '', flowid: 'FM-1'})).rejects.toThrow('wfid')
    step.WFOBJID = 'OTHER'
    await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow('步骤')
  })

  it('ignores another instance waiting at the same node', async () => {
    const {runtime, waiting} = await createRuntime()
    waiting.wfid = 'OTHER'
    const result = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
    expect(result.nodeBadges).toEqual({N1: 'completed', N2: 'completed'})
  })

  it('does not project an unreadable completed node or infer completion from hidden waiting ownership', async () => {
    const {runtime, steps, pending} = await createRuntime()
    const read = steps.fieldAccess.bind(steps)
    vi.spyOn(steps, 'fieldAccess').mockImplementation((row, field) => field === 'SendNodeModelId'
      ? {...read(row, field), read: 'masked'} : read(row, field))
    const result = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
    expect(result.nodeBadges).toEqual({N1: 'waiting'})
    const access = pending.fieldAccess.bind(pending)
    vi.spyOn(pending, 'fieldAccess').mockImplementation((row, field) => field === 'wfid'
      ? {...access(row, field), read: 'invisible'} : access(row, field))
    await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow('待办归属不可读')
  })

  it('requires design peer scenario', async () => {
    const runtime = new PageRuntime({pageId: 'missing', scenarioIds: [], loadScenario: async () => DataSet.fromJson({scenarioId: 'unused', tables: {}})})
    try {
      await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow(/设计伙伴/)
    } finally {runtime.dispose()}
  })
})

it.each(['StepID', 'NodeID', 'FlowID', 'WFOBJID', 'hidden-step', 'hidden-node', 'padded'] as const)('rejects inconsistent waiting evidence before projecting badges (%s)', async fault => {
  const {runtime, waiting, steps, pending} = await createRuntime()
  if (fault === 'hidden-step' || fault === 'hidden-node') {
    const view = fault === 'hidden-step' ? pending : steps
    const access = view.fieldAccess.bind(view)
    vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => field === (fault === 'hidden-step' ? 'StepID' : 'ReceiveNodeModelId')
      ? {...access(row, field), read: 'masked'} : access(row, field))
  } else if (fault === 'padded') waiting.NodeID = ' N1 '
  else waiting[fault] = fault === 'NodeID' ? 'N2' : 'OTHER'
  await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow('待办')
})

it.each(['WFMID', 'FlowID'] as const)('withholds the original step callback on a conflicting %s', async field => {
  const {runtime, step} = await createRuntime()
  step[field] = 'FM-OTHER'
  const onStepReady = vi.fn()
  await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'S1', onStepReady})).rejects.toThrow('步骤')
  expect(onStepReady).not.toHaveBeenCalled()
})

it('revokes a captured detail step when its model changes in place', async () => {
  const {runtime, steps} = await createRuntime()
  let check: (() => void) | undefined
  await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'S1', onStepReady: guard => {check = guard}})
  expect(check).toBeDefined()
  check?.()
  steps.rows[0]!['FlowID'] = 'FM-OTHER'
  expect(() => check?.()).toThrow()
})

it('keeps distinct recipients of the same step in the original waiting view', async () => {
  const {runtime, pending, step} = await createRuntime(true)
  Reflect.deleteProperty(step, 'WFMID')
  const result = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'S1'})
  expect(result.nodeBadges).toEqual({N1: 'waiting', N2: 'completed'})
  expect(pending.rows.map(row => row['UserID'])).toEqual(['U1', 'U2'])
})

it.each(['hidden', 'missing'] as const)('does not hand off a step with %s model evidence', async kind => {
  const {runtime, steps, step} = await createRuntime()
  if (kind === 'missing') {
    Reflect.deleteProperty(step, 'FlowID')
    Reflect.deleteProperty(step, 'WFMID')
  } else {
    const access = steps.fieldAccess.bind(steps)
    vi.spyOn(steps, 'fieldAccess').mockImplementation((row, field) => field === 'WFMID'
      ? {...access(row, field), read: 'masked'} : access(row, field))
  }
  const onStepReady = vi.fn()
  await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'S1', onStepReady})).rejects.toThrow('步骤')
  expect(onStepReady).not.toHaveBeenCalled()
})

it.each(['before', 'after', 'released'] as const)('guards a prepared graph when pending scope changes %s subscription', async mode => {
  const {runtime, pending, steps} = await createRuntime()
  const graph = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
  const invalidate = vi.fn()
  if (mode === 'before') await pending.refresh()
  const stop = graph.observeHistory(invalidate)
  if (mode === 'released') stop()
  if (mode !== 'before') pending.queryContext = {wfid: 'WF-OTHER'}
  expect(invalidate).toHaveBeenCalledTimes(mode === 'released' ? 0 : 1)
  stop()
  await steps.refresh()
  expect(invalidate).toHaveBeenCalledTimes(mode === 'released' ? 0 : 1)
})

it.each(['WFM_FLOW_NODE', 'WFM_NODE_REALATION', 'WFM_FLOW_MODLE', 'FlowDesignDocument'])('expires the graph when the original %s is queried again', async table => {
  const {runtime} = await createRuntime()
  const graph = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
  const view = runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!.getView(table, table === 'FlowDesignDocument' ? 'document-FM-1' : 'default')!
  const expired = vi.fn()
  const stop = graph.observeHistory(expired)
  await view.refresh()
  expect(expired).toHaveBeenCalledTimes(1)
  stop()
})

it('rejects a node refresh while the design document is loading', async () => {
  const {runtime} = await createRuntime()
  await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
  const design = runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!
  const document = design.getView('FlowDesignDocument', 'document-FM-1')!
  const refresh = document.refresh.bind(document)
  vi.spyOn(document, 'refresh').mockImplementationOnce(async () => {
    await design.getView('WFM_FLOW_NODE')!.refresh()
    return refresh()
  })
  await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow()
})

it.each(['STATUS', 'SendNodeModelId', 'UserID', 'StepID', 'FlowID'])('withdraws a loaded graph after the original %s evidence changes', async field => {
  const {runtime, steps, pending} = await createRuntime()
  const graph = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
  const invalidate = vi.fn()
  const stop = graph.observeHistory(invalidate)
  try {
    const source = field === 'STATUS' || field === 'SendNodeModelId' ? steps : pending
    source.rows[0]![field] = 'changed'
    source.events.emit('rowsChanged')
    expect(invalidate).toHaveBeenCalledOnce()
  } finally { stop() }
})

it('rejects a changed step value during the design document read even when the original result remains loaded', async () => {
  const {runtime, steps} = await createRuntime()
  await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
  const document = runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!.getView('FlowDesignDocument', 'document-FM-1')!
  const refresh = document.refresh.bind(document)
  vi.spyOn(document, 'refresh').mockImplementationOnce(async () => {
    steps.rows[0]!['SendNodeModelId'] = 'N9'
    return refresh()
  })
  await expect(prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow()
})

it('checks the original waiting evidence between graph construction and subscription', async () => {
  const {runtime, pending} = await createRuntime()
  const graph = await prepareFlowRunDetailPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
  pending.rows[0]!['NodeID'] = 'N2'
  const invalidate = vi.fn()
  const stop = graph.observeHistory(invalidate)
  stop()
  expect(invalidate).toHaveBeenCalledOnce()
})
