import {describe, expect, it} from 'vitest'
import {createWorkflowRunSequence,readWorkflowHistoryPage,selectWorkflowHandoff,prepareWorkflowDraft,readWorkflowDisabled,readWorkflowDraft,prepareWorkflowRun,readWorkflowOutput,readWorkflowEvent,readRecordedWorkflowEvent,selectWorkflowEventExecution,readWorkflowStart,selectWorkflowRun, readWorkflowInstance, reconcileWorkflowReceipts, assertWorkflowConnection, workflowExecutionOrder, workflowInputAncestors} from '../index'

describe('technical workflow connections', () => {
  const graph = [
    {source: 'S', target: 'A'}, {source: 'S', target: 'B'},
    {source: 'A', target: 'C'}, {source: 'B', target: 'C'}, {source: 'C', target: 'E'},
  ]

  it('keeps saved traversal order at a branch and visits the common source only once', () => {
    expect(workflowExecutionOrder(graph, 'S')).toEqual(['S', 'A', 'C', 'E', 'B'])
    expect([...workflowInputAncestors(graph, 'E')]).toEqual(['S', 'A', 'B', 'C'])
    expect([...workflowInputAncestors(graph.slice(1), 'A')]).toEqual([])
  })

  it('rejects duplicate endpoints in the input path, execution graph and proposed connection', () => {
    const edge = {source: 'S', target: 'A'}
    const duplicate = [...graph, edge]
    expect(() => assertWorkflowConnection(graph, edge)).toThrow('连线重复')
    expect(() => workflowExecutionOrder(duplicate, 'S')).toThrow('连线重复')
    expect(() => workflowInputAncestors(duplicate, 'E')).toThrow('连线重复')
    expect([...workflowInputAncestors(duplicate, 'B')]).toEqual(['S'])
    expect(() => assertWorkflowConnection(graph.slice(1), edge)).not.toThrow()
  })

  it('rejects a return path while preserving the type of each endpoint', () => {
    const back = {source: 'E', target: 'S'}
    expect(() => assertWorkflowConnection(graph, back)).toThrow('形成环')
    expect(() => workflowExecutionOrder([...graph, back], 'S')).toThrow('存在环')
    expect(() => workflowInputAncestors([...graph, back], 'C')).toThrow('存在环')
    const typed = [{source: 0, target: '1'}]
    expect(() => assertWorkflowConnection(typed, {source: 1, target: 0})).not.toThrow()
    expect(() => assertWorkflowConnection(typed, {source: '1', target: 0})).toThrow('形成环')
  })
})

it('locates gaps in the original graph independently of failure, response order and conditional branches',()=>{
  const links = [{source:'S',target:'A'},{source:'A',target:'E'}]
  const graph = {nodeIds:['S','A','E'], requiredNodeIds:['S','A','E'], conditional:false, route:{start:'S',links}}
  const steps = [{nodeId:'E',failed:true,count:1,visibleCount:0},{nodeId:'S',failed:false,count:0,visibleCount:0}]
  expect(reconcileWorkflowReceipts({mode:'workflow',graph,steps})).toEqual({
    completeness:'partial',outcome:'failed',missing:['A'],disconnected:['E'],countGaps:['E'],failed:['E'],
  })
  const branch={...graph,conditional:true,requiredNodeIds:['S'],route:{start:'S',links:[...links,{source:'S',target:'E'}]}}
  expect(reconcileWorkflowReceipts({mode:'workflow',graph:branch,steps})).toMatchObject({
    completeness:'unverified',missing:[],disconnected:[],failed:['E'],
  })
  expect(reconcileWorkflowReceipts({mode:'node',graph,steps:steps.slice(1)})).toMatchObject({
    completeness:'complete',outcome:'success',missing:[],disconnected:[],
  })
})

it('reports visible execution states without turning missing, repeated or foreign steps into a successful run', () => {
  const run={rowid:'I',workflow_id:'D',status:'SUCCESS'}
  const node={rowid:'S',workflow_instance_id:'I',node_id:'N',status:'SUCCESS'}
  const target={instanceId:'I',definitionId:'D'}
  expect(readWorkflowInstance(run,[node],target).summary).toContain('节点 N 成功')
  const result=readWorkflowInstance(run,[{...node,retry_count:0,output_params:[{raw:'private'}]},
    {...node,rowid:'S2',status:'FAILED',error_message:'输入缺失',retry_count:2}],target)
  const text=result.summary
  expect(result).toMatchObject({instanceId:'I',definitionId:'D',status:'SUCCESS',unsettled:true})
  expect(result.steps).toEqual([
    {id:'S',nodeId:'N',status:'SUCCESS',retryCount:0,reason:null,output:'located'},
    {id:'S2',nodeId:'N',status:'FAILED',retryCount:2,reason:'输入缺失',output:'unknown'},
  ])
  expect(Object.isFrozen(result) && Object.isFrozen(result.steps) && result.steps.every(Object.isFrozen)).toBe(true)
  expect(JSON.stringify(result)).not.toContain('private')
  expect(text).toContain('记录 S2），重试 2 次，失败原因 输入缺失')
  expect(text).toContain('重试 0 次，输出定位 S/output_params')
  expect(text).toContain('终态与可见步骤尚未对齐')
  for(const status of ['READY','RUNNING']) {
    expect(readWorkflowInstance(run,[{...node,status}],target).summary).toContain('勿重跑')
  }
  expect(readWorkflowInstance(run,[node],target).summary).not.toContain('尚未对齐')
    for(const [output,label] of [['[{"value":"private"}]','输出定位 S/output_params'],['[]','已记录空输出'],
      ['[1]','输出格式异常'],['{','输出格式异常'],['null','输出待核']] as const){
      const message=readWorkflowInstance(run,[{...node,output_params:output}],target).summary
      expect(message).toContain(label)
      expect(message).not.toContain('private')
    }
  expect(text).not.toContain('private')
  expect(readWorkflowInstance({...run,status:'FAILED'},[{...node,status:'FAILED'}],target).summary).toContain('节点 N 失败')
  expect(readWorkflowInstance({...run,status:'RUNNING'},[],target).summary).toContain('执行中')
  expect(readWorkflowInstance(run,[],target).summary).toContain('未查到可见节点')
  for (const step of [{...node,workflow_instance_id:'other'},{...node,status:'missing'},{...node,node_id:''}]) {
    expect(()=>readWorkflowInstance(run,[step],target)).toThrow()
  }
  expect(()=>readWorkflowInstance(run,[node,node],target)).toThrow()
  expect(()=>readWorkflowInstance({...run,workflow_id:'X'},[node],target)).toThrow()
})

it('保留原选择的实例和登记状态，不接受跨定义选择',()=>{
  const row={rowid:'I2',workflow_id:'D',status:'READY'}
  const target=selectWorkflowRun(row,'D')
  row.status='FAILED'
  expect(target).toEqual({instanceId:'I2',definitionId:'D',status:'READY'})
  expect(Object.isFrozen(target)).toBe(true)
  expect(()=>selectWorkflowRun(row,'D2')).toThrow()
  expect(()=>selectWorkflowRun({...row,rowid:''},'D')).toThrow()
})

it('同一业务对象多次触发只按原次命中的事件键核对起始输入和成功输出',()=>{
  const target={instanceId:null,executionId:'S',definitionId:'D',eventField:'event',eventKey:'private',business:{primary:'order',rowId:'same'}}
  const node={workflow_id:'D',rowid:'N',position_type:0}
  const rows=[{event:'first',order:'same'},{event:'private',order:'same'}]
  const step={rowid:'S',node_id:'N',workflow_instance_id:'I',status:'SUCCESS',
    input_params:{N:rows},output_params:JSON.stringify(rows)}
  const result=readWorkflowEvent(target,node,step)
  expect(result).toMatchObject({eventMatch:'input-and-output',instanceId:'I'})
  expect(JSON.stringify(result)).not.toContain('private')
  const next={rowid:'NEXT',node_id:'B',workflow_instance_id:'I',status:'RUNNING'}
  expect(result.inspectSteps([step,next])).toMatchObject({observed:[],unavailable:['NEXT']})
  const follow={...next,status:'SUCCESS',input_params:step.input_params,output_params:[rows[1]]}
  for (const change of [{input_params:{}},{output_params:'[]'}]) {
    expect(()=>result.inspectSteps([{...step,...change},follow])).toThrow('起始执行已变化')
  }
  const transfer=result.inspectSteps([step,follow])
  expect(transfer.steps).toEqual([
    {definitionId:'D',instanceId:'I',startExecutionId:'S',eventState:'matched',id:'S',nodeId:'N',status:'SUCCESS',input:'start',output:'located',eventOutput:'same-pair'},
    {definitionId:'D',instanceId:'I',startExecutionId:'S',eventState:'matched',id:'NEXT',nodeId:'B',status:'SUCCESS',input:'shared',output:'located',eventOutput:'same-pair'},
  ])
  expect(JSON.stringify(transfer)).not.toContain('private')
  expect(Object.isFrozen(transfer.steps[1])).toBe(true)
  for(const output of [[rows[0]],null,'bad',[{event:'private',order:'other'}],[]]){
    expect(result.inspectSteps([step,{...follow,output_params:output}]).steps[1]?.eventOutput).toBe('unverified')
  }
  expect(result.inspectSteps([step,{...follow,output_params:[rows[1],rows[1]]}]).steps[1]?.eventOutput).toBe('multiple')
  expect(result.inspectSteps([step,{...follow,status:'FAILED'}]).steps[1]?.eventOutput).toBe('unverified')
  expect(result.inspectSteps([step,{...follow,input_params:null}]).steps[1]?.eventOutput).toBe('unverified')
  expect(result.inspectSteps([{...next,input_params:JSON.stringify(step.input_params)},step])).toMatchObject({observed:['NEXT'],unavailable:[]})
  for (const change of [{workflow_instance_id:'other'},{rowid:'S'},{node_id:'N'},{input_params:{N:[{event:'other'}]}}]) {
    expect(()=>result.inspectSteps([step,{...next,...change}])).toThrow()
  }
  const unrelated=[rows[0],{event:'private',order:'other'}]
  expect(()=>readWorkflowEvent(target,node,{...step,input_params:{N:unrelated}})).toThrow('业务行')
  expect(()=>readWorkflowEvent(target,node,{...step,output_params:unrelated})).toThrow('业务行')
  expect(()=>result.inspectSteps([step,{...next,input_params:{N:unrelated}}])).toThrow('业务行')
  expect(readWorkflowEvent(target,node,{...step,status:'FAILED'}).eventMatch).toBe('input')
  expect(()=>readWorkflowEvent({...target,eventKey:'first '},node,step)).toThrow()
  expect(()=>readWorkflowEvent({...target,business:null,eventField:'order',eventKey:'same'},node,step)).toThrow('重复')
  for (const changed of [{output_params:[...rows].reverse()},{output_params:null},{input_params:{N:[rows[0]],OTHER:rows}},
    {input_params:{N:[{},rows[1]]}},{input_params:{N:[{event:123}]}}]){
    expect(()=>readWorkflowEvent(target,node,{...step,...changed})).toThrow()
  }
})

it('原行事件变更后，按指定执行的起点原值核查历史步骤，不夹带当前值或业务正文',()=>{
  const target={definitionId:'D',instanceId:'I',executionId:'ENTRY',eventField:'event',business:{primary:'order',rowId:'R'}}
  const node={workflow_id:'D',rowid:'N',position_type:0}
  const prior={event:'original',order:'R'}, next={event:'later',order:'R'}
  const inputs=[{event:'unrelated',order:'B'},prior]
  const start={rowid:'ENTRY',workflow_instance_id:'I',node_id:'N',status:'SUCCESS',
    input_params:{N:inputs,other:[next]},output_params:inputs}
  expect(()=>readRecordedWorkflowEvent({...target,instanceId:'OTHER'},node,start)).toThrow('原实例')
  const result=readRecordedWorkflowEvent(target,node,start)
  const step={...start,rowid:'STEP',node_id:'NEXT',output_params:[prior]}
  const review=result.inspectSteps([start,step])
  expect(review.steps[1]).toMatchObject({id:'STEP',startExecutionId:'ENTRY',eventState:'historical',input:'shared',eventOutput:'same-pair'})
  expect(result.inspectSteps([start,{...step,output_params:[next]}]).steps[1]?.eventOutput).toBe('unverified')
  const targetStep={definitionId:'D',stepId:'STEP',eventState:'historical'} as const
  const selected={...target,eventKey:'original'}
  const matched=readWorkflowEvent(selected,node,start).inspectSteps([step,start])
  const handoff={...targetStep,eventState:'matched'} as const
  expect(selectWorkflowHandoff(handoff,step,matched)).toMatchObject({eventState:'matched',id:'STEP',startExecutionId:'ENTRY'})
  expect(()=>readWorkflowEvent({...selected,instanceId:'OTHER'},node,start)).toThrow('原实例')
  expect(()=>readWorkflowEvent({...selected,eventKey:'later'},node,start)).toThrow('未命中原事件')
  expect(()=>readWorkflowEvent({...selected,instanceId:'ENTRY'},node,{...start,workflow_instance_id:'ENTRY'})).toThrow()
  expect(()=>selectWorkflowHandoff(handoff,step,{...matched,steps:matched.steps.map(item=>({...item,instanceId:'other'}))})).toThrow()
  expect(JSON.stringify(matched)).not.toMatch(/original|later|unrelated/)
  expect(selectWorkflowHandoff(targetStep,step,review)).toMatchObject({id:'STEP',input:'shared',eventState:'historical'})
  for (const changed of [{...step,workflow_instance_id:'OTHER'},{...step,node_id:'other'},{...step,status:'FAILED'},start]) {
    expect(()=>selectWorkflowHandoff(targetStep,changed,review)).toThrow()
  }
  expect(()=>selectWorkflowHandoff(targetStep,step,result.inspectSteps([start,{...step,input_params:null}]))).toThrow()
  expect(()=>selectWorkflowHandoff(targetStep,step,result.inspectSteps([start]))).toThrow()
  expect(()=>selectWorkflowHandoff({...targetStep,stepId:'ENTRY'},start,review)).toThrow()
  expect(()=>selectWorkflowHandoff({...targetStep,definitionId:'other'},step,review)).toThrow()
  expect(JSON.stringify([result,review])).not.toMatch(/original|later|unrelated/)
  for (const rows of [[next,prior],[{event:'E'}],[],[{...prior,event:'R'}],[{...prior,event:'ENTRY'}],[{...prior,event:1}]]){
    expect(()=>readRecordedWorkflowEvent(target,node,{...start,input_params:{N:rows},output_params:rows})).toThrow()
  }
  expect(()=>readRecordedWorkflowEvent(target,node,{...start,output_params:[inputs[0],next]})).toThrow()
})

it('预选文本可能命中备注或共享节点，只按起点事件物理列决定是否唯一',()=>{
  const target={nodeId:'N',eventField:'event',eventKey:'request',business:{primary:'order',rowId:'R'}}
  const event={event:'request',order:'R'}
  const hit={rowid:'E',node_id:'N',workflow_instance_id:'I',status:'SUCCESS',input_params:{N:[event]}}
  const other={...hit,rowid:'X',input_params:JSON.stringify({N:[{...event,event:'different',memo:'request'}],other:[event]})}
  expect(selectWorkflowEventExecution(target,[other,hit])).toBe('E')
  expect(selectWorkflowEventExecution(target,[other])).toBeNull()
  expect(selectWorkflowEventExecution(target,[])).toBeNull()
  const third={...other,rowid:'Z'}
  for (const conflicting of [{...hit,rowid:'Y'},other,{...third,node_id:'B'},{...third,input_params:'broken'},
    {...third,input_params:{N:[{event:'request',order:'other'}]}},{...third,input_params:{N:[event,event]}}]){
    expect(()=>selectWorkflowEventExecution(target,[other,hit,conflicting])).toThrow()
  }
  expect(()=>selectWorkflowEventExecution(target,[{...hit,input_params:{N:[{event:'request',order:'other'}]}}])).toThrow('业务行')
})

it('区分起始执行、共用输入的后继与另一流程，交付只读实例键并隔离原文',()=>{
  const target={executionId:'E2',definitionId:'D1'}
  const node={rowid:'START',workflow_id:'D1',position_type:0}
  const step={rowid:'E2',node_id:'START',workflow_instance_id:'I2',status:'SUCCESS',
    input_params:JSON.stringify({START:[{key:'private'}],OTHER:[{}]})}
  const source=readWorkflowStart(target,node,step)
  expect(source).toEqual({...target,nodeId:'START',instanceId:'I2',status:'SUCCESS',inputCount:1})
  expect(Object.isFrozen(source)).toBe(true)
  expect(()=>readWorkflowStart(target,{...node,position_type:1},step)).toThrow()
  expect(()=>readWorkflowStart(target,{...node,workflow_id:'D2'},step)).toThrow()
  for(const changed of [{rowid:'E3'},{node_id:'OTHER'},{workflow_instance_id:''},{input_params:'{}'},{input_params:{START:[1]}}]){
    expect(()=>readWorkflowStart(target,node,{...step,...changed})).toThrow()
  }
})

it('projects only the original source key and keeps synchronous output separate from an instance',()=>{
  const source={projectId:'A',definitionId:'D',version:'2',database:'db',tableId:'T',tableName:'Orders',primary:'row_id',rowId:'B',event:null}
  const definition={rowid:'D',workflow_key:'FORMAL',version:'2',status:1,sysid:'A',dbName:'db',tblName:'Orders',tblid:'T',filter:'',activeType:'table',tableOperate:'add,edit'}
  expect(prepareWorkflowRun(source,definition)).toEqual({definitionId:'D',version:'2',data:[{row_id:'B'}]})
  for (const patch of [{workflow_key:''},{workflow_key:null},{sysid:'other'},{tblid:'other'},{filter:'{}'},{status:0},{version:'1'},{activeType:'time'},{tableOperate:'add,delete'}]) {
    expect(()=>prepareWorkflowRun(source,{...definition,...patch})).toThrow()
  }
  expect(readWorkflowOutput([{row_id:'B',private:'value'}],source)).toEqual({receipt:'returned',outputCount:1,instanceId:null,replayAllowed:false})
  const tagged={...source,event:{eventField:'ref',eventKey:'E'}}
  expect(prepareWorkflowRun(tagged,definition).data).toEqual([{row_id:'B'}])
  expect(readWorkflowOutput([{row_id:'B',ref:'E'}],tagged).receipt).toBe('returned')
  for (const ref of ['other',undefined,' E',1]) expect(()=>readWorkflowOutput([{row_id:'B',ref}],tagged)).toThrow('事件')
  for (const event of [{eventField:'ref',eventKey:'B'},{eventField:'row_id',eventKey:'E'},{eventField:'ref',eventKey:' E'}]){
    expect(()=>prepareWorkflowRun({...source,event},definition)).toThrow('事件')
  }
  for (const output of [[1],[],[{}],[{row_id:'C'}],[{row_id:'B'},{row_id:'B'}]]) {
    expect(()=>readWorkflowOutput(output,source)).toThrow()
  }
})

  it('requires the original returned event and every known execution to settle before a different event',async()=>{
    const event={field:'event',key:'E1'}
    const receipt=readWorkflowOutput([{id:'B',entry:'E1'}],{primary:'id',rowId:'B',event:{eventField:'entry',eventKey:'E1'}})
    const first={id:'S',nodeId:'N',status:'SUCCESS'} as const
    const second={id:'T',nodeId:'M',status:'SUCCESS'} as const
    const proof={eventState:'matched',eventMatch:'input-and-output',instanceId:'I',executionId:'S',nodeId:'N',
      status:'SUCCESS',unsettled:false,steps:[first,second]} as const
    const runs=createWorkflowRunSequence()
    const {accept}=await runs.prepare({event,identity:'A',review:async()=>proof})
    const failed=await createWorkflowRunSequence().prepare({event,identity:'A',review:async()=>proof})
    expect(failed.accept({receipt,nodeId:'N',observed:{...proof,status:'FAILED'}})).toBeNull()
    expect(accept({receipt,nodeId:'N',observed:{...proof,unsettled:true,steps:[first,{...second,status:'RUNNING'}]}})).toBe(receipt)
    for (const replay of [event,null,{...event,field:'other',key:'E2'}]) expect(()=>runs.assertNext(replay)).toThrow('禁止重发')
    const next={event:{...event,key:'E2'},identity:'A'}
    for(const patch of [{instanceId:'other'},{executionId:'other'},{nodeId:'other'},{eventState:'historical'},
      {eventMatch:'input'},{steps:[first]},{steps:[first,{...second,nodeId:'other'}]},{status:'FAILED'},{unsettled:true}] as const){
      await expect(runs.prepare({...next,review:async()=>({...proof,...patch})})).rejects.toThrow('禁止重发')
    }
    await expect(runs.prepare({...next,identity:'B',review:async()=>proof})).rejects.toThrow('禁止重发')
    const confirm=await runs.prepare({...next,review:async key=>{expect(key).toBe('E1');return proof}})
    expect(confirm.reviewed).toBe(true)
    confirm.accept({receipt:readWorkflowOutput([{id:'B',entry:'E2'}],{primary:'id',rowId:'B',event:{eventField:'entry',eventKey:'E2'}}),
      nodeId:'N',observed:{...proof,instanceId:'I2',executionId:'S2',steps:[{...first,id:'S2'}]}})
    expect(()=>runs.assertNext(event)).toThrow('禁止重发')
    expect(()=>runs.assertNext(next.event)).toThrow('禁止重发')
    expect(()=>runs.assertNext({...event,key:'E3'})).not.toThrow()
  })

it('迟写后逐次保留同一实例新见的执行，取消和并行复核都不能替换原次',async()=>{
  const runs=createWorkflowRunSequence()
  const event={field:'ref',key:'E1'}
  const receipt=readWorkflowOutput([{id:'B',ref:'E1'}],{primary:'id',rowId:'B',event:{eventField:'ref',eventKey:'E1'}})
  const first={id:'S',nodeId:'N',status:'SUCCESS'} as const
  const next={id:'T',nodeId:'M',status:'SUCCESS'} as const
  const proof={eventState:'matched',eventMatch:'input-and-output',instanceId:'I',executionId:'S',nodeId:'N',
    status:'SUCCESS',unsettled:false,steps:[first,next]} as const
  const input={event,identity:'A',review:async()=>proof}
  const original=await runs.prepare(input)
  original.accept({receipt,nodeId:'N',observed:null})
  const second={...input,event:{...event,key:'E2'}}
  type Observation=Awaited<ReturnType<Parameters<typeof runs.prepare>[0]['review']>>
  const review=(patch:Partial<Observation>)=>
    runs.prepare({...second,review:async()=>({...proof,...patch})})
  for (const patch of [{instanceId:'X',eventState:'historical'},{instanceId:'X',steps:[first,first]},
    {instanceId:'X',steps:[next]},{status:'RUNNING',eventMatch:'input',steps:[first]},
    {instanceId:'X'},{executionId:'Y',steps:[{...first,id:'Y'}]},
    {steps:[first,{...next,status:'RUNNING'}]},{steps:[first]}] as const) {
    await expect(review(patch)).rejects.toThrow('禁止重发')
  }
  const more={...next,id:'U'}
  const canceled=await review({steps:[next,first,more]})
  await expect(review({})).rejects.toThrow('禁止重发')
  const results=await Promise.allSettled([review({steps:[more,next,first]}),review({steps:[first,next,more]})])
  expect(results.map(result=>result.status)).toEqual(['fulfilled','rejected'])
  expect(()=>canceled.accept({receipt,nodeId:'N',observed:null})).toThrow()
  expect((await review({steps:[first,next,more]})).reviewed).toBe(true)
})

it('requires the disabled initial definition and the original number before delivery',()=>{
  const input={name:' 入库 ',projectId:'APP',disabled:readWorkflowDisabled(2)}
  const draft=prepareWorkflowDraft(input),row={...draft,rowid:'D'}
  const expected={draft,rowId:'D',code:null}
  expect(draft).toEqual({sysid:'APP',name:'入库',version:'1',activeType:'table',status:'2',workflow_key:''})
  expect(readWorkflowDraft(row,expected)).toEqual({state:'unassigned',rowId:'D'})
  expect(readWorkflowDraft({...row,workflow_key:'0001',status:2},{...expected,code:'0001'})).toEqual({state:'assigned',rowId:'D',version:'1',code:'0001'})
  for(const patch of [{status:1},{rowid:'E'},{version:'2'},{sysid:'other'},{workflow_key:null},{workflow_key:'0001'}])
    expect(()=>readWorkflowDraft({...row,...patch},expected)).toThrow()
  for(const code of ['',' a','0'.repeat(33)]) expect(()=>readWorkflowDraft({...row,workflow_key:code},{...expected,code})).toThrow()
  for(const value of [0,'0',1,'1',null])expect(()=>readWorkflowDisabled(value)).toThrow()
  for(const patch of [{name:' '},{name:'a'.repeat(201)},{projectId:''}]) expect(()=>prepareWorkflowDraft({...input,...patch})).toThrow()
})

it('保留原定义可见总数与首页键，拒绝漏页、换域和伪造总数',()=>{
  const run={rowid:'I1',workflow_id:'W',status:'SUCCESS'}
  const page={definitionId:'W',rows:[run],page:1,pageSize:1,total:42,countReported:true}
  const visible=readWorkflowHistoryPage(page)
  expect(visible).toEqual({total:42,ids:['I1']})
  expect(readWorkflowHistoryPage({...page,total:43})).not.toEqual(visible)
  expect(readWorkflowHistoryPage({...page,rows:[{...run,rowid:'I2'}]})).not.toEqual(visible)
  for(const change of [{countReported:false},{page:2},{total:0},{total:1.5},{pageSize:2},{rows:[]},
    {definitionId:'other'},{rows:[run,run],pageSize:2},{rows:[{...run,status:'unknown'}]}]){
    expect(()=>readWorkflowHistoryPage({...page,...change})).toThrow()
  }
})
