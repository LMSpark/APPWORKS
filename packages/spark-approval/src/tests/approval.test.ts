import {expect,it} from 'vitest'
import {readCanAutoSubmitAfter,parseFlowRunExecUsers} from '../index'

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
