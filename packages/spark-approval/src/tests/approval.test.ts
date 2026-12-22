import {expect,it} from 'vitest'
import {compareFlowRunSuccessors,captureFlowRunBranches,readCanAutoSubmitAfter,parseFlowRunExecUsers,readFlowRunBackTargets,assertFlowRunReturn} from '../index'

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
  expect(compareFlowRunSuccessors(['A','B','C'],['D','A','A','C'])).toEqual({
    matched:[{nodeId:'A',count:2},{nodeId:'C',count:1}],missing:['B'],additional:[{nodeId:'D',count:1}],
  })
})
