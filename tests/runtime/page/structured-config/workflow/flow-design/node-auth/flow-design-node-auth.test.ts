import {describe, expect, it} from 'vitest'
import {
  FLOW_DESIGN_SCENARIO_ID,
  captureFlowDesignNodeAuthSelection,
  defaultFlowDesignNodeAuthRow,
  syncFlowDesignNodeAuthView,
} from '@/platform-adapters/resources/system/workflow/manage'
import {fixture} from '../flow-design-data.fixture'

describe('defaultFlowDesignNodeAuthRow', () => {
  it('seeds page and node ids with contenttype 1', () => {
    expect(defaultFlowDesignNodeAuthRow({flowModelId: 'FM', selectedNodeId: 'N1'})).toEqual({
      contenttype: 1,
      pageID: 'FM',
      FunCodeID: 'N1',
      status: 1,
    })
  })
})

describe('syncFlowDesignNodeAuthView', () => {
  it('keeps authorization query and original selection together through paging and reselection', async () => {
    const {runtime, ds} = await fixture()
    const command = {runtime, flowModelId: 'FM-1', selectedNodeId: 'N1'}
    const key = await syncFlowDesignNodeAuthView(command)
    expect(key).toBe([FLOW_DESIGN_SCENARIO_ID, 'FunctionNodeAuth', 'nodeAuth'].join('@'))
    const view = ds.getView('FunctionNodeAuth', 'nodeAuth')!
    expect(view.queryContext).toMatchObject({FLOWID: 'FM-1', pageID: 'FM-1', selectedNodeId: 'N1'})
    const original = captureFlowDesignNodeAuthSelection(view)
    expect((await view.requestRefresh()).success).toBe(true)
    expect(original).not.toThrow()
    await syncFlowDesignNodeAuthView(command)
    expect(original).toThrow('请重新选择原流程节点')
    expect(() => captureFlowDesignNodeAuthSelection(view)).not.toThrow()
  })
})
