import {expect,it} from 'vitest'
import {type ApprovalHandoverScope,readStepDecision,readStepHandover,captureFlowRunSuccessors,captureFlowRunBranches,readCanAutoSubmitAfter,parseFlowRunExecUsers,readFlowRunBackTargets,assertFlowRunReturn} from '../index'

it('requires a single consistent history list before showing or dispatching a normal return',()=>{
  const allowed={allowToBackSteps:[{rowid:'S1'},{rowid:'S2'}]}
  expect(readFlowRunBackTargets(allowed).map(item=>item.id)).toEqual(['S1','S2'])
  expect(()=>assertFlowRunReturn(allowed,'back',undefined)).not.toThrow()
  for(const data of [
    {...allowed,BackNodes:[]},
    {allowToBackSteps:[{rowid:['S1']}]},
    {allowToBackSteps:[{rowid:'S1'},{rowid:'S1'}]},
    {allowToBackSteps:[{rowid:'S1',ROWID:'S2'}]},
    {allowToBackSteps:[{rowid:'S1'},null]},
  ]){
    expect(readFlowRunBackTargets(data)).toEqual([])
    expect(()=>assertFlowRunReturn(data,'back',undefined)).toThrow('普通退回')
  }
})

it('does not trigger a successor when response flags disagree',()=>{
  expect(readCanAutoSubmitAfter({canAutoSubmit:true,Result:false},'legacy')).toBe(false)
  expect(readCanAutoSubmitAfter({CanAutoSubmit:true,result:true},'legacy')).toBe(true)
  expect(() => readCanAutoSubmitAfter({canAutoSubmit:true},'formal')).toThrow(/布尔/)
  expect(readCanAutoSubmitAfter(true,'formal')).toBe(true)
  expect(readCanAutoSubmitAfter({},'legacy')).toBe(false)
})

it('rejects unsafe headcounts and duplicate people without widening an empty selection',()=>{
  const input={nodeId:'A',userList:[]}
  expect(()=>parseFlowRunExecUsers({execUser:[{...input,maxNum:'9007199254740993'}]})).toThrow(/人数/)
  expect(()=>parseFlowRunExecUsers({execUser:[{...input,userList:[{UserId:'p'},{UserId:'p'}]}]})).toThrow(/重复/)
  expect(parseFlowRunExecUsers({execUser:[input]})[0]?.users).toEqual([])
})

it('只接收原结束节点明确零人数且禁止扩选的空候选',()=>{
  const end={ROWID:'N9',TYPEID:'9',direction:'forward'}
  const none={nodeId:'N9',minNum:0,maxNum:0,allowChange:'0',userList:null}
  const payload={curNode:{TYPEID:'1'},nextNodes:[end],execUser:[none]}
  expect(parseFlowRunExecUsers(payload)).toEqual([{nodeId:'N9',minNum:0,maxNum:0,allowChange:false,users:[]}])
  for (const item of [{...none,maxNum:1},{...none,allowChange:'1'},{...none,nodeId:'OTHER'},
    {...none,minNum:null},{...none,userList:[{UserId:'P'}]}]) {
    expect(()=>parseFlowRunExecUsers({...payload,execUser:[item]})).toThrow()
  }
  for (const TYPEID of ['1',undefined,['9']]) {
    expect(()=>parseFlowRunExecUsers({...payload,nextNodes:[{...end,TYPEID}]})).toThrow()
  }
  const value={selected:true,checkedReturn:false,ExecUserList:[]}
  const captured=captureFlowRunBranches(payload,[{nodeId:'N9',value}])
  expect(captured.nodes).toEqual([{NodeId:'N9',ExecUserList:[]}])
  expect(captured.targetsForReadback).toEqual([{nodeId:'N9',userIds:[],end:true}])
  expect(()=>captureFlowRunBranches(payload,[{nodeId:'N9',value:{...value,ExecUserList:['P']}}])).toThrow()
})

it('结束步骤只认原节点的一条明确无人员普通记录，不推定整笔完成',()=>{
  const selected=[{nodeId:'N9',end:true,userIds:[]}]
  const record={step:'END',stepType:'0',nodeId:'N9',userId:'',status:1,state:'1',executor:{read:'visible' as const,value:null}}
  const match=captureFlowRunSuccessors(selected,new Set())([record])
  const revoked={...record,state:2,executor:{read:'visible' as const,value:'sender'}}
  const inspect=captureFlowRunSuccessors(selected,new Set())
  expect(inspect([record]).endStep).toBe('END')
  expect(inspect([revoked])).toMatchObject({endStep:null,revokedEndStep:'END',alignment:'unverified'})
  for(const change of [{status:0},{stepType:'9'},{userId:null},{executor:{read:'unavailable' as const}},{executor:{read:'visible' as const,value:null}}]){
    expect(inspect([{...revoked,...change}]).revokedEndStep).toBeNull()
  }
  const old=new Set([record.step])
  expect(captureFlowRunSuccessors(selected,old)([record])).toMatchObject({alignment:'unverified',endStep:null,priorSteps:[record.step]})
  expect(captureFlowRunSuccessors(selected,old)([record,{...record,step:'NEW'}])).toMatchObject({alignment:'matched',endStep:'NEW'})
  expect(()=>captureFlowRunSuccessors(selected,old)([record,record])).toThrow('重复')
  expect(match).toMatchObject({alignment:'matched',endStep:'END',automatic:[],recipients:[]})
  for (const change of [{nodeId:'X'},{userId:null},{userId:'P'},{status:null},{state:0},{stepType:'3'},{executor:{read:'visible' as const,value:'P'}},{executor:{read:'unavailable' as const}}]) {
    expect(captureFlowRunSuccessors(selected,new Set())([{...record,...change}]).endStep).toBeNull()
  }
  expect(captureFlowRunSuccessors(selected,new Set())([record,{...record,step:'OTHER'}])).toMatchObject({alignment:'conflict',endStep:null})
  expect(captureFlowRunSuccessors([{...selected[0]!,end:false}],new Set())([record]).endStep).toBeNull()
})

it('同次复核允许步骤迟到、同键状态推进和恢复，拒绝换人、换键及重复记录消失后误认唯一',()=>{
  const selected=[{nodeId:'N',end:false,userIds:['P','Q']}]
  const review=captureFlowRunSuccessors(selected,new Set(['OLD']))
  const row={nodeId:'N',step:'A',userId:'P',stepType:0,state:1,status:0,executor:{read:'visible' as const,value:null}}
  const another={...row,step:'B',userId:'Q'}
  expect(review([{...row,step:'OLD'}]).alignment).toBe('unverified')
  expect(review([row]).alignment).toBe('unverified')
  expect(()=>review([{...row,step:'X'},another])).toThrow('原后继')
  expect(()=>review([{...row,userId:'Q'},{...another,userId:'P'}])).toThrow('原后继')
  expect(review([another,{...row,status:1,executor:{read:'visible' as const,value:'P'}}]).recipients[0]?.steps).toEqual([{step:'A',kind:'receiver'}])
  expect(review([row,another,{...another,step:'C'}]).alignment).toBe('conflict')
  expect(()=>review([another,row])).toThrow('原后继')
  expect(captureFlowRunSuccessors(selected,new Set())([another,row]).alignment).toBe('matched')
  const end=captureFlowRunSuccessors([{nodeId:'N',end:true,userIds:[]}],new Set())
  const single={...row,status:1,userId:''}
  expect(end([single,{...single,step:'D'}]).alignment).toBe('conflict')
  expect(()=>end([single])).toThrow('原后继')
})

it('preserves one explicit return decision per selected branch and checks the complete original node set',()=>{
  const data={curNode:{TYPEID:20},nextNodes:['A','B'].map(rowid=>({rowid,direction:'backward',isTurnBack:true}))}
  const a={nodeId:'A',value:{selected:true,checkedReturn:false,ExecUserList:[]}}
  const b={nodeId:'B',value:{...a.value,checkedReturn:true}}
  expect(()=>captureFlowRunBranches(data,[a,b])).toThrow(/返回原办理人/)
  expect(()=>captureFlowRunBranches(data,[b,a])).toThrow(/返回原办理人/)
  expect(()=>captureFlowRunBranches(data,[a,a])).toThrow(/身份/)
  expect(()=>captureFlowRunBranches(data,[a])).toThrow(/原选项/)
  const single=captureFlowRunBranches(data,[{...a,value:{...a.value,selected:false}},b])
  expect(single.nodes).toEqual([{NodeId:'B',ExecUserList:[]}])
  expect(single.isReturn).toBe(true)
})

it('compares every selected branch without assigning extra visible steps to missing branches',()=>{
  const selected = [{nodeId:'A',end:false,userIds:['U1','U2']},{nodeId:'B',end:false,userIds:[]},{nodeId:'C',end:false,userIds:[]}]
  const pending={stepType:0,status:0,state:1,executor:{read:'visible' as const,value:null}}
  const rows = [{...pending,nodeId:'D',step:'1',userId:'U2'},{...pending,nodeId:'A',step:'2',userId:'U1'},
    {...pending,nodeId:'A',step:'3',userId:null},{...pending,nodeId:'C',step:'4',userId:'U2'}]
  const result=captureFlowRunSuccessors(selected,new Set())(rows)
  expect(result).toEqual({
    alignment:'conflict',endStep:null,revokedEndStep:null,priorSteps:[],matched:[{nodeId:'A',count:2},{nodeId:'C',count:1}],missing:['B'],additional:[{nodeId:'D',count:1}],
    recipients:[{nodeId:'A',ordinal:1,steps:[{step:'2',kind:'pending'}]},{nodeId:'A',ordinal:2,steps:[]}],
    automatic:[{nodeId:'C',steps:[{step:'4',kind:'pending'}]}],
    unverified:['3'],otherRecipients:[],
  })
  expect(Object.isFrozen(result.recipients[0]?.steps)).toBe(true)
  expect(captureFlowRunSuccessors(selected,new Set())([...rows,{...pending,nodeId:'A',step:'5',userId:'U3'}]))
    .toMatchObject({unverified:['3'],otherRecipients:['5']})
  expect(()=>captureFlowRunSuccessors(selected,new Set())([...rows,rows[0]!])).toThrow(/步骤/)
})

it('keeps the exact successor outcome for each selected person without exposing executors or counting wins',()=>{
  const target=[{nodeId:'A',end:false,userIds:['U1']}]
  const original={step:'S1',stepType:0,nodeId:'A',userId:'U1',status:1,state:'1',executor:{read:'visible' as const,value:'U1'}}
  expect(captureFlowRunSuccessors(target,new Set())([original]).alignment).toBe('matched')
  expect(captureFlowRunSuccessors(target,new Set())([{...original,userId:null}]).alignment).toBe('unverified')
  const result=captureFlowRunSuccessors(target,new Set())([original,
    {...original,step:'S2',executor:{read:'visible' as const,value:'foreign'},state:'8'},
    {...original,step:'S3',executor:{read:'visible' as const,value:null}},
    {...original,step:'S4',status:null},
    {...original,step:'S5',state:'7'},
    {...original,step:'S6',executor:{read:'visible' as const,value:'foreign'},state:'1'},
    {...original,step:'S7',state:'4'},
    {...original,step:'S8',state:'5'},
  ])
  expect(result.alignment).toBe('conflict')
  expect(result.recipients[0]?.steps).toEqual([
    {step:'S1',kind:'receiver'},{step:'S2',kind:'preempted'},{step:'S3',kind:'unverified'},{step:'S4',kind:'unverified'},
    {step:'S5',kind:'rejected'},{step:'S6',kind:'other'},{step:'S7',kind:'forced-return'},{step:'S8',kind:'forced-revoke'},
  ])
  expect(JSON.stringify(result)).not.toMatch(/U1|foreign/)
  expect(()=>captureFlowRunSuccessors(target,new Set())([{...original,state:''}])).toThrow('步骤状态')
})


const none:ApprovalHandoverScope={creatorId:null,visible:()=>undefined}

it('普通撤回只核有效原键，不从恢复提示推断转交轮次',()=>{
  const sender={rowid:'A',WFOBJID:'F',SendUserId:'U',ReceiveUserId:'U',STEPTYPE:0,LastStepID:'',
    ReceiveNodeModelId:'P',SendNodeModelId:'S',StepState:0,STATUS:0}
  const revoked={...sender,rowid:'B',SendNodeModelId:'P',ReceiveNodeModelId:'N',ReceiveUserId:'R',LastStepID:'A',StepState:2,STATUS:1}
  const active={...revoked,rowid:'C',StepState:0,STATUS:0}
  const nodes=[sender,revoked,active].map(item=>({...item,nodeType:'STEP',nodeId:`step:${item.rowid}`,stepId:item.rowid}))
  const edges=['B','C'].map(id=>({from:'step:A',to:`step:${id}`,type:'FLOW'}))
  const issues=['A','B'].map(id=>({nodeId:`step:${id}`,code:'REVOKE_RESUME_UNKNOWN'}))
  const history={nodes,edges,issues,currentNodeId:'step:A',relationsComplete:false}
  const scope={creatorId:'U',visible:(id:string)=>[sender,revoked,active].find(item=>item.rowid===id)}
  const result=readStepHandover(history,sender,scope)
  expect(result).toMatchObject({previous:null,next:[],rollbacks:[],revocations:[{step:'B',state:'2'}]})
  expect(readStepHandover({...history,currentNodeId:'step:B'},revoked,scope))
    .toMatchObject({previous:'A',next:[],revocations:[{step:'B',receiver:'R'}]})
  const empty={...revoked,ReceiveUserId:''}
  expect(readStepHandover({...history,currentNodeId:'step:B',nodes:nodes.map(n=>n.rowid==='B'?{...n,ReceiveUserId:''}:n)},empty,scope))
    .toMatchObject({receiver:null,revocations:[{step:'B',receiver:null}]})
  for(const invalid of [{issues:[]},{issues:issues.slice(0,1)},{edges:[]},{relationsComplete:true},
    {edges:[...edges,{from:'step:C',to:'step:B',type:'MERGE'}]},
    {issues:[...issues,{nodeId:'step:C',code:'PARENT_MISSING'}]},{issues:[...issues,{nodeId:'step:X',code:'REVOKE_RESUME_UNKNOWN'}]}]){
    expect(()=>readStepHandover({...history,...invalid},sender,scope)).toThrow()
  }
  for (const change of [{STATUS:0},{LastStepID:'X'},{SendUserId:'R'},{WFOBJID:'other'},{StepState:5}]) {
    expect(()=>readStepHandover(history,sender,{...scope,visible:()=>({...revoked,...change})})).toThrow()
  }
  expect(()=>readStepHandover(history,sender,{...scope,visible:()=>undefined})).toThrow()
  expect(readStepDecision({...revoked,Executor:'U'}).kind).toBe('revoked')
  expect(readStepDecision({...revoked,Executor:null}).kind).toBe('unverified')
})

it('checks the exact handover on a complete graph and rejects inferred, ambiguous or reversed links', () => {
  const row = {rowid:'B',SendUserId:'sender',STEPTYPE:0,StepState:'1',STATUS:0,LastStepID:'A',WFOBJID:'F',ReceiveUserId:'U',ReceiveNodeModelId:'N2',SendNodeModelId:'N1'}
  const a = {stepId:'A',rowid:'A',nodeType:'STEP',nodeId:'step:A',WFOBJID:'F',ReceiveNodeModelId:'N1',STATUS:1,StepState:1}
  const b = {...row,stepId:'B',nodeType:'STEP',nodeId:'step:B'}
  const edge = {from:'step:A',to:'step:B',type:'FLOW'}
  const graph = {currentNodeId:'step:B',nodes:[b,a],edges:[edge],relationsComplete:true,issues:[]}
  expect(readStepHandover(graph,row,none)).toEqual({instance:'F',receiver:'U',predecessor:null,next:[],revocations:[],rollbacks:[],mergeSources:[],mergeTargets:[],step:'B',previous:'A',relation:'普通转交'})
  expect(readStepHandover(graph,{...row,StepState:1,STATUS:'0'},none).step).toBe('B')
  for(const change of [{StepState:0},{STATUS:1},{StepState:['1']},{STATUS:null},{STATUS:''}]){
    expect(()=>readStepHandover({...graph,nodes:[a,{...b,...change}]},row,none)).toThrow('步骤状态')
  }
  const child = {...row,rowid:'D',LastStepID:'B',SendUserId:'U',SendNodeModelId:'N2',ReceiveNodeModelId:'N3',ReceiveUserId:'P'}
  const direct = {...graph,nodes:[a,b,{...child,nodeId:'step:D',nodeType:'STEP',stepId:'D'}],
    edges:[edge,{from:'step:B',to:'step:D',type:'FLOW'}]}
  expect(readStepHandover(direct,row,{creatorId:null,visible:id=>id==='D'?child:undefined}).next).toEqual([{step:'D',node:'N3',receiver:'P',state:'1'}])
  expect(readStepHandover(direct,row,none).next).toEqual([])
  for (const change of [{SendUserId:'else'},{LastStepID:'A'},{WFOBJID:'other'},{STATUS:1},{ReceiveUserId:'other'},{StepState:0}]) {
    expect(()=>readStepHandover(direct,row,{creatorId:null,visible:id=>id==='D'?{...child,...change}:undefined})).toThrow('后继')
  }
  const c = {...a,stepId:'C',rowid:'C',nodeId:'step:C',ReceiveUserId:'another'}
  const merge = {...edge,from:'step:C',type:'MERGE'}
  const rollback = {...edge,type:'ROLLBACK'}
  const reference = {from:'step:B',to:'step:C',type:'ROLLBACK_TARGET'}
  const joined = {...graph,nodes:[b,c,a],edges:[merge,edge]}
  expect(readStepHandover(joined,row,none)).toEqual({instance:'F',receiver:'U',predecessor:null,next:[],revocations:[],rollbacks:[],mergeSources:[],mergeTargets:[],step:'B',previous:'A',relation:'汇合，共 2 个来源步骤'})
  expect(readStepHandover({...joined,edges:[reference,rollback]},row,none).relation).toBe('退回，目标步骤不可见')
  const resumed = {...c,LastStepID:'P'}
  const parent = {...a,rowid:'P',stepId:'P',nodeId:'step:P'}
  const resumption = {...graph,nodes:[parent,resumed,b,a]}
  const back = {from:'step:P',to:'step:C',type:'ROLLBACK'}
  const ref = {from:'step:C',to:'step:A',type:'ROLLBACK_TARGET'}
  const next = {...edge,from:'step:C'}
  expect(readStepHandover({...resumption,edges:[next,back,ref]},row,none)).toEqual({
    instance:'F',receiver:'U',predecessor:null,next:[],revocations:[],rollbacks:[],mergeSources:[],mergeTargets:[],step:'B',previous:'A',relation:'退回恢复后转交',
  })
  for(const edges of [[next,ref],[next,back],[next,back,ref,edge],[next,ref,ref,back],[next,ref,back,{...back,from:'step:A'}],
    [next,ref,{...back,from:'step:A'}],[next,ref,back,{...ref,to:'step:P'}],[next,ref,back,{...next,type:'MERGE'}]]){
    expect(()=>readStepHandover({...resumption,edges},row,none)).toThrow()
  }
  expect(() => readStepHandover({...joined,nodes:[b,{...c,ReceiveNodeModelId:'foreign'},a]},row,none)).toThrow('汇合')
  for (const edges of [[merge], [edge,merge,merge], [edge,reference], [reference,rollback,merge], [rollback,reference,reference]]) {
    expect(() => readStepHandover({...joined,edges},row,none)).toThrow()
  }
  expect(() => readStepHandover(graph,{...row,LastStepID:''},none)).toThrow('前后步骤')
  expect(() => readStepHandover({...graph,nodes:[a,{...b,LastStepID:''}]},{...row,LastStepID:''},none)).toThrow('正式键')
  for (const diff of [{nodes:[a,b,b]},{nodes:[a,{...b,WFOBJID:'other'}]},{nodes:[a,{...b,ReceiveUserId:'X'}]},
    {nodes:[{...a,ReceiveNodeModelId:'X'},b]},{currentNodeId:'step:A'},{relationsComplete:false},{issues:[{}]},
    {edges:[]},{edges:[edge,edge]},{edges:[{...edge,type:'ROLLBACK'}]},{edges:[edge,{...edge,type:'MERGE'}]},
    {edges:[{...edge,from:'step:C'}]}]) expect(() => readStepHandover({...graph,...diff},row,none)).toThrow()
})

it('用实际执行人区分本人决定、汇合代办和未决，不能只看接收人或状态',()=>{
  const row={STATUS:1,StepState:'1',ReceiveUserId:'U1',Executor:'U1'}
  expect(readStepDecision(row)).toEqual({kind:'receiver',executor:'U1',receiver:'U1'})
  expect(readStepDecision({...row,Executor:'U2'})).toEqual({kind:'other',executor:'U2',receiver:'U1'})
  expect(readStepDecision({...row,Executor:null}).kind).toBe('unverified')
  expect(readStepDecision({...row,STATUS:0,Executor:null}).kind).toBe('pending')
  expect(readStepDecision({...row,STATUS:0}).kind).toBe('unverified')
  expect(readStepDecision({...row,StepState:9}).kind).toBe('backward')
  expect(readStepDecision({...row,StepState:'3'}).kind).toBe('returned')
  expect(readStepDecision({...row,StepState:'3',Executor:null}).kind).toBe('unverified')
  expect(readStepDecision({...row,StepState:9,STATUS:0}).kind).toBe('unverified')
  for (const [StepState,kind] of [[8,'preempted'],['4','forced-return'],[5,'forced-revoke'],['7','rejected']] as const) {
    expect(readStepDecision({...row,StepState,Executor:'U2'})).toEqual({kind,executor:'U2',receiver:'U1'})
    expect(readStepDecision({...row,StepState,Executor:null}).kind).toBe('unverified')
    expect(readStepDecision({...row,StepState,STATUS:0,Executor:'U2'}).kind).toBe('unverified')
  }
  expect(readStepDecision({...row,StepState:8}).kind).toBe('unverified')
  expect(()=>readStepDecision({...row,Executor:' U2 '})).toThrow()
})

it('按本人可见行复查上一步，结束连线明确无接收人时不虚构签收',()=>{
  const start={rowid:'A',WFOBJID:'F',LastStepID:null,SendUserId:'S',ReceiveUserId:'S',STEPTYPE:0,
    SendNodeModelId:'N0',ReceiveNodeModelId:'N1',StepState:'1',STATUS:1}
  const own={...start,rowid:'B',LastStepID:'A',ReceiveUserId:'U',SendNodeModelId:'N1',ReceiveNodeModelId:'N2'}
  const end={...own,rowid:'C',LastStepID:'B',SendUserId:'U',ReceiveUserId:'',SendNodeModelId:'N2',ReceiveNodeModelId:'N9'}
  const rows=[start,own,end]
  const nodes=rows.map(row=>({...row,nodeType:'STEP',nodeId:`step:${row.rowid}`,stepId:row.rowid}))
  const graph={currentNodeId:'step:B',relationsComplete:true,issues:[],nodes,
    edges:[{from:'step:A',to:'step:B',type:'FLOW'},{from:'step:B',to:'step:C',type:'FLOW'}]}
  const visible=(id:string)=>rows.find(row=>row.rowid===id)
  const actual=readStepHandover(graph,own,{creatorId:null,visible})
  expect(actual).toMatchObject({instance:'F',receiver:'U',predecessor:{step:'A',receiver:'S'},
    next:[{step:'C',node:'N9',receiver:null,state:'1'}]})
  expect(Object.isFrozen(actual.predecessor)).toBe(true)
  expect(readStepHandover(graph,own,none).predecessor).toBeNull()
  const closed={...graph,currentNodeId:'step:C'}
  expect(readStepHandover(closed,end,{creatorId:null,visible})).toMatchObject({receiver:null,predecessor:{step:'B',receiver:'U'},next:[]})
  for (const change of [{STATUS:0},{StepState:'0'},{STEPTYPE:3},{STEPTYPE:null},{ReceiveUserId:' '},{SendUserId:''}]) {
    const current={...end,...change}, changed={...nodes[2],...change}
    expect(()=>readStepHandover({...closed,nodes:[...nodes.slice(0,2),changed]},current,{creatorId:null,visible})).toThrow()
    expect(()=>readStepHandover({...graph,nodes:[...nodes.slice(0,2),changed]},own,{creatorId:null,visible:id=>id==='C'?current:visible(id)})).toThrow()
  }
  for (const change of [{StepState:'0'},{STATUS:0},{ReceiveUserId:'X'},{WFOBJID:'Z'},{ReceiveNodeModelId:'N3'}]){
    expect(()=>readStepHandover(graph,own,{creatorId:null,visible:id=>id==='A'?{...start,...change}:visible(id)})).toThrow('前序')
  }
})

it('发起人从明确的空前序查直接后继，不能由缺失、同名或残缺连线反推首步',()=>{
  const start={rowid:'A',WFOBJID:'F',LastStepID:'',SendUserId:'S',ReceiveUserId:'S',STEPTYPE:'0',
    SendNodeModelId:'N0',ReceiveNodeModelId:'N1',StepState:'1',STATUS:1}
  const child={...start,rowid:'B',LastStepID:'A',SendNodeModelId:'N1',ReceiveNodeModelId:'N2',ReceiveUserId:'U',STATUS:0,StepState:'0'}
  const a={...start,nodeType:'STEP',nodeId:'step:A',stepId:'A'}
  const b={...child,nodeType:'STEP',nodeId:'step:B',stepId:'B'}
  const graph={currentNodeId:a.nodeId,relationsComplete:true,issues:[],nodes:[b,a],edges:[{from:a.nodeId,to:b.nodeId,type:'FLOW'}]}
  const scope={creatorId:'S',visible:(id:string)=>id==='B'?child:undefined}
  const result=readStepHandover(graph,start,scope)
  expect(result).toMatchObject({previous:null,predecessor:null,step:'A',next:[{step:'B',receiver:'U'}]})
  expect(readStepHandover(graph,start,{...scope,visible:none.visible}).next).toEqual([])
  for(const creatorId of [null,'U',' S'])expect(()=>readStepHandover(graph,start,{...scope,creatorId})).toThrow()
  for(const change of [{LastStepID:null},{LastStepID:' '},{STATUS:0},{StepState:'0'},{STEPTYPE:null},{STEPTYPE:'3'},{SendUserId:'U'},{ReceiveUserId:'U'}]){
    expect(()=>readStepHandover({...graph,nodes:[{...a,...change},b]},{...start,...change},scope)).toThrow()
  }
  for(const change of [{nodes:[{...a,LastStepID:null},b]},{relationsComplete:false},{issues:['PARENT_MISSING']},
    {edges:[{from:b.nodeId,to:a.nodeId,type:'FLOW'}]},{edges:[{from:a.nodeId,to:b.nodeId,type:'ROLLBACK_TARGET'}]}]){
    expect(()=>readStepHandover({...graph,...change},start,scope)).toThrow()
  }
})

it('汇合双方独立查证可见来源和后继，贡献方不借主来源认领本次提交',()=>{
  const a={rowid:'A',WFOBJID:'F',LastStepID:'',SendUserId:'S',ReceiveUserId:'S',STEPTYPE:0,
    SendNodeModelId:'N0',ReceiveNodeModelId:'N1',StepState:1,STATUS:1}
  const b={...a,rowid:'B',LastStepID:'A',ReceiveUserId:'U',SendNodeModelId:'N1',ReceiveNodeModelId:'N2'}
  const c={...b,rowid:'C',ReceiveUserId:'V'}
  const d={...b,rowid:'D',LastStepID:'B',SendUserId:'U',ReceiveUserId:'R',SendNodeModelId:'N2',ReceiveNodeModelId:'N3',STATUS:0}
  const rows=[a,b,c,d]
  const nodes=rows.map(item=>({...item,stepId:item.rowid,nodeId:`step:${item.rowid}`,nodeType:'STEP'}))
  const edges=[{from:'step:A',to:'step:B',type:'FLOW'},{from:'step:A',to:'step:C',type:'FLOW'},
    {from:'step:B',to:'step:D',type:'FLOW'},{from:'step:C',to:'step:D',type:'MERGE'}]
  const graph={currentNodeId:'step:D',relationsComplete:true,issues:[],nodes,edges}
  const scope={creatorId:null,visible:(id:string)=>rows.find(row=>row.rowid===id)}
  const joined=readStepHandover(graph,d,scope)
  expect(joined.predecessor).toBeNull()
  expect(joined.mergeSources.map(item=>item.step)).toEqual(['B','C'])
  expect(Object.isFrozen(joined.mergeSources)).toBe(true)
  expect(readStepHandover(graph,d,{creatorId:null,visible:id=>id==='C'?c:undefined}).mergeSources.map(item=>item.step)).toEqual(['C'])
  for(const original of [b,c]){
    const own={...graph,currentNodeId:`step:${original.rowid}`}
    const result=readStepHandover(own,original,scope)
    expect(result.next).toEqual([])
    expect(result.mergeTargets).toEqual([{step:'D',node:'N3',receiver:'R',state:'1'}])
    expect(Object.isFrozen(result.mergeTargets)).toBe(true)
    expect(readStepHandover(own,original,none).mergeTargets).toEqual([])
    expect(()=>readStepHandover(own,original,{creatorId:null,visible:id=>id==='D'?{...d,LastStepID:'C'}:undefined})).toThrow('汇合')
  }
  for(const change of [{STATUS:0},{WFOBJID:'OTHER'},{rowid:'D'},{ReceiveUserId:'OTHER'},{LastStepID:'B'}]){
    expect(()=>readStepHandover(graph,d,{creatorId:null,visible:id=>id==='C'?{...c,...change}:undefined})).toThrow('汇合')
  }
  for(const change of [{StepState:0},{STATUS:0},{ReceiveNodeModelId:'N0'}]){
    expect(()=>readStepHandover({...graph,nodes:nodes.map(item=>item.rowid==='C'?{...item,...change}:item)},d,none)).toThrow('汇合')
  }
})

it('同一原键两次恢复，分别核实每次退回及重办，不按数组顺序或同名节点配对',()=>{
  const a={rowid:'A',WFOBJID:'F',LastStepID:'',SendUserId:'U0',ReceiveUserId:'U0',STEPTYPE:0,
    SendNodeModelId:'ENTRY',ReceiveNodeModelId:'N0',StepState:1,STATUS:1}
  const b={...a,rowid:'B',LastStepID:'A',SendNodeModelId:'N0',ReceiveNodeModelId:'N1',ReceiveUserId:'U1',StepState:3}
  const r1={...b,rowid:'R1',LastStepID:'B',SendNodeModelId:'N1',ReceiveNodeModelId:'N0',SendUserId:'',ReceiveUserId:''}
  const second={...b,rowid:'NEW',StepState:9}
  const r2={...r1,rowid:'R2',LastStepID:'NEW',StepState:9}
  const last={...b,rowid:'LAST',StepState:0,STATUS:0}
  const rows=[last,r2,second,a,r1,b]
  const visible=(id:string)=>rows.find(row=>row.rowid===id)
  const scope={creatorId:'U0',visible}
  const nodes=rows.map(row=>({...row,nodeType:'STEP',nodeId:`step:${row.rowid}`,stepId:row.rowid}))
  const link=(from:string,type:string,to:string)=>({from:`step:${from}`,to:`step:${to}`,type})
  const edges=[link('R2','FLOW','LAST'),link('R2','ROLLBACK_TARGET','A'),link('NEW','ROLLBACK','R2'),
    link('R1','FLOW','NEW'),link('B','ROLLBACK','R1'),link('A','FLOW','B'),link('R1','ROLLBACK_TARGET','A')]
  const graph={currentNodeId:'step:A',relationsComplete:true,issues:[],nodes,edges}
  const first=readStepHandover(graph,a,scope)
  expect(first.next.map(item=>item.step)).toEqual(['B'])
  expect(first.rollbacks).toHaveLength(2)
  const byId=(id:string)=>first.rollbacks.find(item=>item.trail===id)
  expect(byId('R1')).toMatchObject({kind:'return',from:'B',anchor:'A',waiting:false,transfers:[{step:'NEW'}]})
  expect(byId('R2')).toMatchObject({kind:'backward',from:'NEW',anchor:'A',waiting:false,transfers:[{step:'LAST'}]})
  expect(Object.isFrozen(byId('R2')?.transfers)).toBe(true)
  expect(readStepHandover({...graph,currentNodeId:'step:NEW'},second,scope).rollbacks).toEqual(first.rollbacks)
  const after={...graph,currentNodeId:'step:LAST'}
  expect(readStepHandover(after,last,scope)).toMatchObject({previous:'A',rollbacks:[byId('R2')]})
  for (const hidden of ['R2','A','NEW']) {
    expect(readStepHandover(after,last,{...scope,visible:id=>id===hidden?undefined:visible(id)}).rollbacks).toEqual([])
  }
  const masked=readStepHandover(graph,a,{...scope,visible:id=>id==='LAST'?undefined:visible(id)})
  expect(masked.rollbacks.find(item=>item.trail==='R2')?.transfers).toEqual([])
  for (const change of [{SendUserId:'X'},{LastStepID:'NEW'},{WFOBJID:'Z'}]) {
    expect(()=>readStepHandover(graph,a,{...scope,visible:id=>id==='LAST'?{...last,...change}:visible(id)})).toThrow()
  }
  expect(()=>readStepHandover({...graph,edges:[...edges,link('R1','FLOW','LAST')]},a,scope)).toThrow('恢复后继')
})

it('原后继曾明确属于其他人或节点，消失后同键重现也不能改认所选人',()=>{
  const selected=[{nodeId:'N',end:false,userIds:['P']}]
  const row={nodeId:'N',step:'A',userId:'P',stepType:0,state:1,status:0,executor:{read:'visible' as const,value:null}}
  for(const change of [{userId:'R'},{nodeId:'X'}]){
    const review=captureFlowRunSuccessors(selected,new Set())
    expect(review([{...row,...change}]).alignment).toBe('conflict')
    expect(review([]).alignment).toBe('unverified')
    expect(()=>review([row])).toThrow('原后继')
    expect(review([{...row,step:'B'}]).alignment).toBe('matched')
  }
  const pending=captureFlowRunSuccessors(selected,new Set())
  expect(pending([{...row,userId:null}]).alignment).toBe('unverified')
  expect(pending([row]).alignment).toBe('matched')
})
