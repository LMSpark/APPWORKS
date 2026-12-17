import {SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {describe, expect, it} from 'vitest'
import {
  FLOW_MONITOR_SCENARIO_ID,
  buildFlowRunDetailRoute,
  buildFlowRunPageRoute,
  readFlowRuntimeRouteQuery,
} from '@/platform-adapters/resources/system/workflow/manage'

describe('readFlowRuntimeRouteQuery', () => {
  it('preserves the explicit pending step identity in the run route', () => {
    const route = buildFlowRunPageRoute({wfid: 'W1', flowid: 'F1', stepid: ' S2 '})
    expect(route.query).toMatchObject({wfid: 'W1', flowid: 'F1', stepid: 'S2'})
  })
  it('parses wfid and flowid from route query', () => {
    expect(readFlowRuntimeRouteQuery({wfid: ' W1 ', flowid: 'F1'})).toEqual({wfid: 'W1', flowid: 'F1'})
  })
  it('rejects missing wfid', () => {
    expect(() => readFlowRuntimeRouteQuery({flowid: 'F1'})).toThrow(/wfid/)
  })
  it('builds run-page route from query', () => {
    expect(buildFlowRunPageRoute({wfid: 'W1', flowid: 'F1'})).toEqual({
      path: '/features/workflow/flow-runtime/run-page/ui/flow-run-page',
      query: {wfid: 'W1', flowid: 'F1', [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: FLOW_MONITOR_SCENARIO_ID},
    })
  })
  it('builds run-detail route from query', () => {
    expect(buildFlowRunDetailRoute({wfid: 'W1', flowid: 'F1'})).toEqual({
      path: '/features/workflow/flow-runtime/detail/ui/flow-run-detail-page',
      query: {wfid: 'W1', flowid: 'F1', [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: FLOW_MONITOR_SCENARIO_ID},
    })
  })
  it('prefixes run routes with application scope', () => {
    const scope = {projectId: 'D99A1DCE9894698799101EFD70F8FC76'}
    expect(buildFlowRunPageRoute({wfid: 'W1', flowid: 'F1'}, scope).path).toContain('/apps/D99A1DCE9894698799101EFD70F8FC76/')
    expect(buildFlowRunDetailRoute({wfid: 'W1', flowid: 'F1'}, scope).path).toContain('/apps/D99A1DCE9894698799101EFD70F8FC76/')
  })
})

it.each([
  {wfid:['W1','W1']}, {wfid:['W1','W2']}, {flowid:['F1']}, {stepid:['S1','S2']},
  {Wfid:'W2'}, {FlowID:'F1'}, {WFMID:'F2'}, {wfid:42}, {flowid:{}}, {stepid:null},
])('rejects ambiguous workflow references %j', input => {
  const query = {wfid:'W1', flowid:'F1', ...input}
  for (const read of [readFlowRuntimeRouteQuery, buildFlowRunPageRoute, buildFlowRunDetailRoute]) {
    expect(() => read(query)).toThrow(/wfid|flowid|stepid/)
  }
})

it('accepts a single legacy spelling and preserves an omitted optional step', () => {
  expect(readFlowRuntimeRouteQuery({Wfid:' W1 ', WFMID:'F1'})).toEqual({wfid:'W1', flowid:'F1'})
  expect(readFlowRuntimeRouteQuery({Wfid:'W1', FlowID:'F1', stepid:''})).toEqual({wfid:'W1', flowid:'F1'})
})

it('requires an application and step and leaves mobile identity to the target navigation', () => {
  const input = {wfid:'W', flowid:'F', stepid:'S', [SYSTEM_PAGE_NAVIGATION_ID_QUERY]:'FOREIGN'}
  expect(buildFlowRunPageRoute(input, {projectId:'APP'}, 'mobile')).toEqual({
    path:'/apps/APP/features/workflow/flow-runtime/run-page/ui/flow-run-page-mobile',
    query:{wfid:'W', flowid:'F', stepid:'S'},
  })
  expect(() => buildFlowRunPageRoute(input, undefined, 'mobile')).toThrow('应用')
  expect(() => buildFlowRunPageRoute({...input, stepid:''}, {projectId:'APP'}, 'mobile')).toThrow('步骤')
})
