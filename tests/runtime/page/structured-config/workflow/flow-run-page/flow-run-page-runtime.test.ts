import {describe, expect, it, vi} from 'vitest'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {
  FLOW_DESIGN_SCENARIO_ID,
  FLOW_MONITOR_SCENARIO_ID,
  FLOW_WORKBENCH_SCENARIO_ID,
  prepareFlowRunPage,
} from '@/platform-adapters/resources/system/workflow/manage'

type MockView = {
  destroyed: boolean
  queryContext: Record<string, string>
  loadingError: Error | null
  refresh: ReturnType<typeof vi.fn>
  rows: Array<Record<string, unknown>>
  total: number
  countReported: boolean
  isCompleteResult: () => boolean
  captureReadRow: ReturnType<typeof vi.fn>
  captureReadResult: ReturnType<typeof vi.fn>
  fieldAccess: ReturnType<typeof vi.fn>
}

function createView(rows: MockView['rows']): MockView {
  return {destroyed: false, queryContext: {}, loadingError: null, refresh: vi.fn(async () => undefined), rows,
    isCompleteResult(){return this.countReported && this.total===this.rows.length},
    total: rows.length, countReported: true, captureReadRow: vi.fn(() => () => {}), captureReadResult: vi.fn(() => () => {}),
    fieldAccess: vi.fn(() => ({read: 'visible'}))}
}

function fixture() {
  const monitor = {
    View_FlowObjList: createView([{rowid: 'WF-OTHER', TITLE: '另一流程', WFMID: 'FM-1', BusTblObjID: 'BUS-OTHER'}]),
    WFOBJ_FLOW: createView([{rowid: 'WF-1', TITLE: '请假', WFMID: 'FM-1', BusTblObjID: 'BUS-9'}]),
  }
  const design = {
    WFM_WORKFORM: createView([{rowid: 'D1', FORMID: 'F1', FormName: '表单1', URL: '/demo/form', mobileUrl: '', FlowID: 'FM-1'}]),
  }
  const workbench = {
    WFOBJ_FLOW: createView([{rowid: 'WF-1', WFMID: 'FM-1', BusTblObjID: 'BUS-9'}]),
    WFOBJ_FLOW_FORM: createView([]),
    WFOBJ_FLOW_RELATIONLINE_STEP: createView([{rowid: 'S1', WFOBJID: 'WF-1'}]),
  }
  const runtime = {
    getDataSet: (id: string) => {
      if (id === FLOW_MONITOR_SCENARIO_ID) return {getView: (name: string) => monitor[name as keyof typeof monitor]}
      if (id === FLOW_DESIGN_SCENARIO_ID) return {getView: (name: string) => design[name as keyof typeof design]}
      if (id === FLOW_WORKBENCH_SCENARIO_ID) return {getView: (name: string) => workbench[name as keyof typeof workbench]}
      return undefined
    },
  } as unknown as PageRuntime
  return {runtime, monitor, design, workbench}
}

describe('prepareFlowRunPage', () => {
  it.each([false,true])('opens the instance form without querying a later design (mobile %s)', async preferMobileForm => {
    const {runtime,design,workbench} = fixture()
    const forms = workbench.WFOBJ_FLOW_FORM
    forms.rows = [{rowid:'OF1',WFOBJID:'WF-1',FORMID:'F1',FormPath:'/original',FormParams:null}]
    forms.total = 1
    design.WFM_WORKFORM.loadingError = Error('later design unavailable')
    const result = await prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1',preferMobileForm})
    expect(result.formTabs[0]).toMatchObject({sourcePath:'/original',formKey:'F1'})
    expect(design.WFM_WORKFORM.refresh).not.toHaveBeenCalled()
    expect(design.WFM_WORKFORM.queryContext).toEqual({})
  })

  it.each(['row key','duplicate row','padded form','hidden row'])('rejects an invalid instance form %s before design lookup', async issue => {
    const {runtime,design,workbench} = fixture()
    const view = workbench.WFOBJ_FLOW_FORM
    const row = {rowid:'OF1',WFOBJID:'WF-1',FORMID:'F1',FormPath:'/original',FormParams:null}
    if (issue === 'row key') row.rowid = ' '
    if (issue === 'padded form') row.FORMID = ' F1'
    view.rows = issue === 'duplicate row' ? [row,{...row,FORMID:'F2'}] : [row]
    view.total = view.rows.length
    if (issue === 'hidden row') view.captureReadRow.mockImplementation((_row,fields:string[])=>{
      if (fields.includes('rowid')) throw Error('原行键不可读')
      return () => {}
    })
    await expect(prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1'})).rejects.toThrow(/表单|行键/)
    expect(design.WFM_WORKFORM.refresh).not.toHaveBeenCalled()
  })

  it.each(['empty forms','step','replaced view'])('rechecks original %s after loading the design fallback', async issue => {
    const {runtime,design,workbench} = fixture()
    let current = true
    const proof = () => {if (!current) throw Error('原查询已变化')}
    if (issue === 'empty forms') workbench.WFOBJ_FLOW_FORM.captureReadResult.mockReturnValue(proof)
    if (issue === 'step') workbench.WFOBJ_FLOW_RELATIONLINE_STEP.captureReadRow.mockReturnValue(proof)
    design.WFM_WORKFORM.refresh.mockImplementation(async () => {
      current=false
      if (issue === 'replaced view') workbench.WFOBJ_FLOW_FORM=createView([])
    })
    await expect(prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1',stepId:'S1'})).rejects.toThrow('原查询已变化')
  })

  it('keeps two equally titled tasks on their own step, object and instance form', async () => {
    const open = async (suffix: string) => {
      const {runtime,monitor,workbench} = fixture()
      const wfid = `WF-${suffix}`, stepId = `S${suffix}`, business = `BUS-${suffix}`
      const instance = {rowid:wfid,TITLE:'请假',WFMID:'FM-1',BusTblObjID:business}
      monitor.WFOBJ_FLOW.rows = [instance]
      workbench.WFOBJ_FLOW.rows = [{...instance}]
      workbench.WFOBJ_FLOW_RELATIONLINE_STEP.rows = [{rowid:stepId,WFOBJID:wfid,FlowID:'FM-1'}]
      workbench.WFOBJ_FLOW_FORM.rows = [{rowid:`OF${suffix}`,WFOBJID:wfid,FORMID:'F1',FormPath:`/original/${suffix}`,FormParams:null}]
      workbench.WFOBJ_FLOW_FORM.total = 1
      const result = await prepareFlowRunPage({runtime,wfid,flowid:'FM-1',stepId})
      expect(result).toMatchObject({instanceTitle:'请假',flowObjectId:wfid,stepId,busRowId:business})
      expect(result.formTabs[0]?.sourcePath).toBe(`/original/${suffix}`)
      return {runtime,wfid,result}
    }
    const [a,b] = await Promise.all([open('1'),open('2')])
    a.result.assertFormCurrent('F1')
    b.result.assertFormCurrent('F1')
    await expect(prepareFlowRunPage({runtime:b.runtime,wfid:b.wfid,flowid:'FM-1',stepId:a.result.stepId})).rejects.toThrow(/步骤/)
    a.result.assertFormCurrent('F1')
  })

  it('uses the exact formal object before loading forms and steps', async () => {
    const {runtime, monitor, design, workbench} = fixture()
    const result = await prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})
    expect(result).toMatchObject({instanceTitle: '请假', flowObjectId: 'WF-1', busRowId: 'BUS-9'})
    expect(monitor.View_FlowObjList.refresh).not.toHaveBeenCalled()
    expect(result.stepId).toBe('')
    expect(workbench.WFOBJ_FLOW.refresh).toHaveBeenCalledOnce()
    expect(result.formTabs).toHaveLength(1)
    expect(result.formTabs[0]?.tabKey).toBe('F1')
    expect(result.formTabs[0]?.queryString).toBe('flowobjid=WF-1&formkey=F1')
    expect(design.WFM_WORKFORM.queryContext['FLOWID']).toBe('FM-1')
    expect(result.stepHistoryViewKey).toContain('WFOBJ_FLOW_RELATIONLINE_STEP')
    expect(workbench.WFOBJ_FLOW_RELATIONLINE_STEP.queryContext['WFOBJID']).toBe('WF-1')
    expect(workbench.WFOBJ_FLOW_RELATIONLINE_STEP.refresh).toHaveBeenCalledOnce()
    const selected = await prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'S1'})
    expect(selected.stepId).toBe('S1')
    await expect(prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'missing'})).rejects.toThrow(/步骤/)
    workbench.WFOBJ_FLOW_RELATIONLINE_STEP.rows.push({rowid: 'S1', WFOBJID: 'WF-1'})
    await expect(prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1', stepId: 'S1'})).rejects.toThrow(/步骤/)
  })

  it.each(['other instance', 'hidden params', 'duplicate', 'incomplete', 'blank path', 'unproven empty'])('rejects %s without substituting a design form', async mode => {
    const {runtime, workbench} = fixture()
    const view = workbench.WFOBJ_FLOW_FORM
    const object = {rowid: 'OF1', WFOBJID: 'WF-1', FORMID: 'F2', FormPath: '/business', FormParams: 'rowid=BUS-9', FormName: '原业务表单'}
    view.rows = [object]
    view.total = 1
    if (mode === 'other instance') object.WFOBJID = 'WF-OTHER'
    if (mode === 'hidden params') view.captureReadRow.mockImplementation((_row, fields: string[]) => {
      if (fields.includes('FormParams')) throw Error('原正式字段不可读')
      return () => {}
    })
    if (mode === 'duplicate') {view.rows.push({...object, rowid: 'OF2'}); view.total = 2}
    if (mode === 'incomplete') view.total = 2
    if (mode === 'blank path') object.FormPath = ''
    if (mode === 'unproven empty') {
      view.rows = []; view.total = 0
      view.captureReadResult.mockImplementation(() => {throw Error('原正式表单查询结果已失效')})
    }
    await expect(prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow(/表单|字段/)
  })

  it('keeps visible instance route parameters and rejects a design form owned by another model', async () => {
    const {runtime, design, workbench} = fixture()
    const view = workbench.WFOBJ_FLOW_FORM
    view.rows = [{rowid: 'OF1', WFOBJID: 'WF-1', FORMID: 'F2', FormPath: '/business', FormParams: 'rowid=BUS-9', FormName: '原业务表单'}]
    view.total = 1
    const command = {runtime, wfid: 'WF-1', flowid: 'FM-1'}
    const result = await prepareFlowRunPage({...command, ...{preferMobileForm: true}})
    expect(result.formTabs).toEqual([{tabKey: 'F2', formKey: 'F2', label: '原业务表单', sourcePath: '/business', queryString: 'rowid=BUS-9'}])
    view.rows = []; view.total = 0
    design.WFM_WORKFORM.rows[0]!['FlowID'] = 'FM-OTHER'
    await expect(prepareFlowRunPage(command)).rejects.toThrow(/表单/)
  })

  it('prefers the authorized mobile design path and falls back only after a readable empty value', async () => {
    const {runtime, design} = fixture()
    const view = design.WFM_WORKFORM
    view.rows[0]!['mobileUrl'] = '/demo/mobile'
    const command = {runtime, wfid: 'WF-1', flowid: 'FM-1'}
    const mobile = {...command, preferMobileForm: true}
    expect((await prepareFlowRunPage(command)).formTabs[0]?.sourcePath).toBe('/demo/form')
    expect((await prepareFlowRunPage(mobile)).formTabs[0]).toMatchObject({sourcePath: '/demo/mobile', queryString: 'flowobjid=WF-1&formkey=F1'})
    view.rows[0]!['mobileUrl'] = ''
    expect((await prepareFlowRunPage(mobile)).formTabs[0]?.sourcePath).toBe('/demo/form')
    view.captureReadRow.mockImplementation((_row, fields: string[]) => {
      if (fields.includes('mobileUrl')) throw Error('原正式字段不可读')
      return () => {}
    })
    await expect(prepareFlowRunPage(mobile)).rejects.toThrow('原正式字段不可读')
  })

  it.each(['absent', 'multiple', 'unreported', 'other object', 'other model', 'hidden business key'])('rejects %s before loading companion views', async mode => {
    const {runtime, monitor, design, workbench} = fixture()
    const view = monitor.WFOBJ_FLOW
    if (mode === 'absent') {view.rows = []; view.total = 0}
    if (mode === 'multiple') view.total = 2
    if (mode === 'unreported') view.countReported = false
    if (mode === 'other object') view.rows[0]!['rowid'] = 'WF-OTHER'
    if (mode === 'other model') view.rows[0]!['WFMID'] = 'FM-OTHER'
    if (mode === 'hidden business key') view.captureReadRow.mockImplementation(() => {throw Error('原正式字段不可读')})
    await expect(prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow(/正式/)
    expect(design.WFM_WORKFORM.refresh).not.toHaveBeenCalled()
    expect(workbench.WFOBJ_FLOW_FORM.refresh).not.toHaveBeenCalled()
    expect(workbench.WFOBJ_FLOW_RELATIONLINE_STEP.refresh).not.toHaveBeenCalled()
  })

  it('keeps a readable empty business identity and uses the object key for a hidden title', async () => {
    const {runtime, monitor, workbench} = fixture()
    const view = monitor.WFOBJ_FLOW
    workbench.WFOBJ_FLOW.rows[0]!['BusTblObjID'] = null
    view.rows[0]!['BusTblObjID'] = null
    view.fieldAccess.mockReturnValue({read:'denied'})
    await expect(prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).resolves.toMatchObject({instanceTitle: 'WF-1', busRowId: ''})
  })

  it('rechecks the original object after companion queries', async () => {
    const {runtime, monitor, design} = fixture()
    let current = true
    monitor.WFOBJ_FLOW.captureReadRow.mockReturnValue(() => {if (!current) throw Error('原正式实例已失效')})
    design.WFM_WORKFORM.refresh.mockImplementation(async () => {current = false})
    await expect(prepareFlowRunPage({runtime, wfid: 'WF-1', flowid: 'FM-1'})).rejects.toThrow('原正式实例已失效')
  })

  it.each(['object','model','business','missing','hidden','multiple','unreported','absent'])('rejects workbench %s before forms and steps', async issue => {
    const {runtime, workbench, design} = fixture()
    const view = workbench.WFOBJ_FLOW
    const row = view.rows[0]!
    if (issue === 'object') row['rowid'] = 'WF-2'
    if (issue === 'model') row['WFMID'] = 'FM-2'
    if (issue === 'business') row['BusTblObjID'] = 'BUS-2'
    if (issue === 'missing') delete row['BusTblObjID']
    if (issue === 'hidden') view.captureReadRow.mockImplementation((_row, fields: string[]) => {
      if (fields.includes('BusTblObjID')) throw Error('原正式字段不可读')
      return () => {}
    })
    if (issue === 'multiple') view.total = 2
    if (issue === 'unreported') view.countReported = false
    if (issue === 'absent') {view.rows = []; view.total = 0}
    await expect(prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1'})).rejects.toThrow(/正式/)
    expect(workbench.WFOBJ_FLOW_FORM.refresh).not.toHaveBeenCalled()
    expect(workbench.WFOBJ_FLOW_RELATIONLINE_STEP.refresh).not.toHaveBeenCalled()
    expect(design.WFM_WORKFORM.refresh).not.toHaveBeenCalled()
  })

  it.each(['monitor','workbench','steps','proof'])('rejects stale %s during design lookup', async issue => {
    const {runtime, monitor, workbench, design} = fixture()
    let current = true
    if (issue === 'proof') workbench.WFOBJ_FLOW.captureReadRow.mockReturnValue(() => {
      if (!current) throw Error('原查询已变化')
    })
    design.WFM_WORKFORM.refresh.mockImplementation(async () => {
      current = false
      if (issue === 'monitor') monitor.WFOBJ_FLOW = createView(monitor.WFOBJ_FLOW.rows)
      if (issue === 'workbench') workbench.WFOBJ_FLOW = createView(workbench.WFOBJ_FLOW.rows)
      if (issue === 'steps') workbench.WFOBJ_FLOW_RELATIONLINE_STEP = createView(workbench.WFOBJ_FLOW_RELATIONLINE_STEP.rows)
    })
    await expect(prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1',stepId:'S1'})).rejects.toThrow('原查询已变化')
  })

  it.each(['rowid','FlowID','mobileUrl','URL','FORMID','design result','instance result','view'])('guards the original design form %s through handling', async issue => {
    const {runtime, design, workbench} = fixture()
    const form = design.WFM_WORKFORM
    let valid = true
    const check = () => {if (!valid) throw Error('原查询失效')}
    if (issue === 'design result') form.captureReadResult.mockReturnValue(check)
    if (issue === 'instance result') workbench.WFOBJ_FLOW_FORM.captureReadResult.mockReturnValue(check)
    form.captureReadRow.mockImplementation((_row, fields: string[]) => fields.includes(issue) ? check : () => {})
    const page = await prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1',preferMobileForm:true})
    page.assertFormCurrent('F1')
    expect(() => page.assertFormCurrent('')).toThrow('原业务表单')
    expect(() => page.assertFormCurrent('F2')).toThrow('原业务表单')
    valid = false
    if (issue === 'view') design.WFM_WORKFORM = createView(form.rows)
    expect(() => page.assertFormCurrent('F1')).toThrow('原业务表单')
  })

  it('accepts no form only while the original empty design paths remain proven', async () => {
    const {runtime, design} = fixture()
    const form = design.WFM_WORKFORM
    form.rows[0]!['URL'] = ''
    let valid = true
    form.captureReadRow.mockImplementation((_row, fields: string[]) => () => {
      if (!valid && fields.includes('mobileUrl')) throw Error('原地址失效')
    })
    const page = await prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1'})
    page.assertFormCurrent('')
    valid = false
    expect(() => page.assertFormCurrent('')).toThrow('原业务表单')
  })

  it('rejects missing wfid', async () => {
    const runtime = {getDataSet: () => ({getView: () => createView([])})} as unknown as PageRuntime
    await expect(prepareFlowRunPage({runtime, wfid: '', flowid: 'FM-1'})).rejects.toThrow(/wfid/)
  })
})

it.each(['monitor', 'workbench', 'step'])('retains original %s proof for revoke independent of form selection', async source => {
  const {runtime, monitor, workbench} = fixture()
  let valid = true
  const view = source === 'monitor' ? monitor.WFOBJ_FLOW : source === 'workbench' ? workbench.WFOBJ_FLOW : workbench.WFOBJ_FLOW_RELATIONLINE_STEP
  view.captureReadRow.mockReturnValue(() => {if (!valid) throw Error('原查询失效')})
  const page = await prepareFlowRunPage({runtime, wfid:'WF-1', flowid:'FM-1', stepId:'S1'})
  workbench.WFOBJ_FLOW_FORM = createView([])
  page.assertStepCurrent()
  valid = false
  expect(() => page.assertStepCurrent()).toThrow()
})

it('does not infer a revoke step from a single history record', async () => {
  const {runtime} = fixture()
  const page = await prepareFlowRunPage({runtime, wfid:'WF-1', flowid:'FM-1'})
  expect(() => page.assertStepCurrent()).toThrow('未定位到原办理步骤')
})

it.each(['other', 'same'])('withdraws the prepared step when the %s row repeats its key', async mode => {
  const {runtime, workbench} = fixture()
  const steps = workbench.WFOBJ_FLOW_RELATIONLINE_STEP
  const other = {rowid:'S2', WFOBJID:'WF-1'}
  steps.rows.push(other)
  steps.total = steps.rows.length
  const page = await prepareFlowRunPage({runtime, wfid:'WF-1', flowid:'FM-1', stepId:'S1'})
  page.assertStepCurrent()
  if (mode === 'same') steps.rows[1] = steps.rows[0]!
  else other.rowid = 'S1'
  expect(() => page.assertStepCurrent()).toThrow(/唯一/)
})

it.each(['instance','FlowID','WFMID','duplicate','blank','partial','unreported'])('rejects unrelated history on independent reopen: %s',async issue=>{
  for(const stepId of ['', 'S1']){
    const {runtime,workbench,design}=fixture()
    const history=workbench.WFOBJ_FLOW_RELATIONLINE_STEP
    const other={rowid:'S2',WFOBJID:'WF-1',FlowID:'FM-1',WFMID:'FM-1'}
    if(issue==='instance')other.WFOBJID='WF-2'
    if(issue==='WFMID'||issue==='FlowID')other[issue]='FM-2'
    if(issue==='blank')other.rowid=' '
    history.rows.push(other)
    if(issue==='duplicate')history.rows.push({...other})
    history.total=history.rows.length+(issue==='partial'?1:0)
    history.countReported=issue!=='unreported'
    await expect(prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1',stepId})).rejects.toThrow(/步骤/)
    expect(design.WFM_WORKFORM.refresh).not.toHaveBeenCalled()
  }
})

it.each(['added','removed','replacement'])('rechecks independent history while waiting for a design form %s',async change=>{
  const {runtime,workbench,design}=fixture()
  const history=workbench.WFOBJ_FLOW_RELATIONLINE_STEP
  if(change==='removed')history.rows[0]!['FlowID']='FM-1'
  design.WFM_WORKFORM.refresh.mockImplementationOnce(async()=>{
    if(change==='added')history.rows[0]!['FlowID']='FM-2'
    if(change==='removed')Reflect.deleteProperty(history.rows[0]!,'FlowID')
    if(change==='replacement')history.rows[0]={...history.rows[0]}
  })
  await expect(prepareFlowRunPage({runtime,wfid:'WF-1',flowid:'FM-1'})).rejects.toThrow(/步骤/)
})
