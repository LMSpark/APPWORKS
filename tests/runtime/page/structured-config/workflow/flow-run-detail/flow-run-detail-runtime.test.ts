import {describe, expect, it, onTestFinished, vi} from 'vitest'
import {DataSet, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'

import {buildFlowDesignScenario} from '../flow-design/flow-design-data.fixture'

const {FLOW_DESIGN_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID, prepareFlowRunDetailPage} = await import('@/platform-adapters/resources/system/workflow/manage')

const MONITOR_SCENARIO_ID = 'E328FBBF518141973C575D612CD75151'

async function createRuntime() {
  const {ds: design} = buildFlowDesignScenario()
  const monitor = DataSet.fromJson({scenarioId: MONITOR_SCENARIO_ID, tables: {}})
  const workbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
  function bind(tableName: string, row: Record<string, string>) {
    const resource = {resourceType: 'logical-view', resourceId: tableName}
    const columns = Object.keys(row).map(name => ({name, primary: name === 'rowid'}))
    const view = ensureDataSetResourceView({dataSet: workbench, tableName, resource, columns})
    bindDataSetReadonlyCommandQuery(view, {resource, guard: () => {}, loadRows: async () => [row]})
    return view
  }
  const step = {rowid: 'S1', WFOBJID: 'WF-1', STATUS: '1', SendNodeModelId: 'N1', ReceiveNodeModelId: 'N2'}
  const waiting = {rowid: 'W1', wfid: 'WF-1', NodeID: 'N1'}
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
    vi.spyOn(steps, 'fieldAccess').mockImplementation((row, field) => field === 'ReceiveNodeModelId'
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
