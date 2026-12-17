import {describe, expect, it} from 'vitest'
import {readFlowWorkbenchRowRoute} from '@/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-row'

describe('readFlowWorkbenchRowRoute', () => {
  it('reads waiting row', () => {
    const route = readFlowWorkbenchRowRoute({wfid: 'WF-1', FlowID: 'FM-9', StepID: 'S1'}, 'pending')
    expect(route).toEqual({wfid: 'WF-1', flowid: 'FM-9', stepId: 'S1'})
  })

  it('reads started row from WFOBJ_FLOW', () => {
    const route = readFlowWorkbenchRowRoute({rowid: 'WF-1', WFMID: 'FM-9'}, 'started')
    expect(route).toEqual({wfid: 'WF-1', flowid: 'FM-9', stepId: ''})
  })

  it('reads processed row from step', () => {
    const route = readFlowWorkbenchRowRoute({WFOBJID: 'WF-1', FlowID: 'FM-9', rowid: 'S1'}, 'processed')
    expect(route?.wfid).toBe('WF-1')
  })

  it('returns null when flow id missing', () => {
    expect(readFlowWorkbenchRowRoute({wfid: 'WF-1'}, 'pending')).toBeNull()
  })
})
it('distinguishes waiting record identity from its step and requires consistent instance aliases', () => {
  const row = {rowid:'WAIT', WFOBJID:'WF', FlowID:'MODEL'}
  expect(readFlowWorkbenchRowRoute(row)).toEqual({wfid:'WF', flowid:'MODEL', stepId:''})
  expect(readFlowWorkbenchRowRoute({...row, wfid:'WF', StepID:'STEP'})?.stepId).toBe('STEP')
  expect(readFlowWorkbenchRowRoute({...row, wfid:'OTHER', StepID:'STEP'})).toBeNull()
})

it.each([{FlowID:' DEF '}, {FlowID:42}, {WFMID:'OTHER'}, {wfid:'OTHER'}, {StepID:'OTHER'}, {rowid:' S1'}])('rejects conflicting or malformed processed keys %j', override => {
  expect(readFlowWorkbenchRowRoute({rowid:'S1', WFOBJID:'WF', FlowID:'DEF', ...override}, 'processed')).toBeNull()
})
