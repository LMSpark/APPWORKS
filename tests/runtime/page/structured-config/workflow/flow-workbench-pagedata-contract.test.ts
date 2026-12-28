import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {describe, expect, it} from 'vitest'
import {flowWorkbenchTabBinding} from '@/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-filters'

const FLOW_WORKBENCH_SCENARIO = 'A5BADCEE11D2438CB9E75C2453A220A6'

describe('flow-workbench pagedata contract', () => {
  const doc = JSON.parse(
    readFileSync(join(process.cwd(), 'config/pages/workflow/flow-workbench/pagedata.json'), 'utf8'),
  ) as {
    scenarioId: string
    tables?: Record<string, {views?: Record<string, unknown>}>
  }

  it.each(['default','handlingDecision','handlingSuccessors','workbenchProcessed','workbenchShared'])('uses the instance foreign key in %s without invented model columns',id=>{
    const step=doc.tables?.['WFOBJ_FLOW_RELATIONLINE_STEP']?.views?.[id]
    expect(step).toMatchObject({queryConfig:{fields:expect.arrayContaining(['rowid','WFOBJID'])}})
    for (const name of ['FlowID','WFMID']) {
      expect(step).not.toMatchObject({queryConfig:{fields:expect.arrayContaining([name])}})
    }
  })

  it('keeps all states for the original person and step including preempted and rejected successors', () => {
    const step=doc.tables?.['WFOBJ_FLOW_RELATIONLINE_STEP']?.views?.['handlingSuccessors']
    expect(step).toMatchObject({
      autoLoad:false, autoCurrentFirst:false, autoSelectFirst:false,
      queryConfig:{allPages:true,cacheType:'none',fields:expect.arrayContaining(['ReceiveUserId','StepState','Executor','STATUS'])},
      filterExpression:{logic:'and', filters:[
        {field:'WFOBJID', operator:'eq', value:{Type:'GetInputParam', ParamName:'wfid'}},
        {field:'LastStepID', operator:'eq', value:{Type:'GetInputParam', ParamName:'stepId'}},
        {field:'SendUserId', operator:'eq', value:{Type:'GetInputParam', ParamName:'currentUserId'}},
        {logic:'or',filters:['0','3','9'].map(value=>({field:'STEPTYPE',operator:'eq',value}))},
      ]},
    })
  })

  it('projects the current person and original key for each workbench entry', () => {
    for (const tab of ['pending','processed','shared','started'] as const) {
      const {modelName,viewId} = flowWorkbenchTabBinding(tab)
      const owner = {pending:'UserID', processed:'SendUserId', shared:'ReceiveUserId', started:'createuser'}[tab]
      expect(doc.tables?.[modelName]?.views?.[viewId]).toMatchObject({queryConfig:{fields:expect.arrayContaining(['rowid', owner])}})
    }
  })

  it('registers four workbench named views', () => {
    expect(doc.scenarioId).toBe(FLOW_WORKBENCH_SCENARIO)
    for (const tab of ['pending', 'processed', 'shared', 'started'] as const) {
      const binding = flowWorkbenchTabBinding(tab)
      expect(doc.tables?.[binding.modelName]?.views?.[binding.viewId], binding.viewId).toBeDefined()
    }
  })
})