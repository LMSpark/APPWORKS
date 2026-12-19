import {expect, it} from 'vitest'
import {parseToolArgs} from '../../agent/tool-loop/payload-codec'
import {recoverAssistantTextToolCalls} from '../../agent/tool-loop/turn-event-collector'

it.each(['{"limit":0,"l\\u0069mit":2}', '{"id":9007199254740993}'])('rejects ambiguous arguments before execution %s', raw => {
  expect(() => parseToolArgs(raw)).toThrow(expect.objectContaining({code:'TOOL_ARGS_INVALID_JSON'}))
  expect(recoverAssistantTextToolCalls(`model_query(${raw})`)).toEqual([])
})

it('recovers only complete, unambiguous DSML calls in the same reply', () => {
  const param = (v:string) => `<|DSML|parameter name="id" string="false">${v}</|DSML|parameter>`
  const call = (v:string) => `<|DSML|invoke name="query">${v}</|DSML|invoke>`
  const calls = recoverAssistantTextToolCalls(call(param('9007199254740993')) + call(param('1') + param('2')) + call(param('0')))
  expect(calls.map(item => item.function.arguments)).toEqual(['{"id":0}'])
  expect(parseToolArgs('{"id":"9007199254740993","a":[0,false,null]}')).toEqual({id:'9007199254740993',a:[0,false,null]})
  expect(parseToolArgs('')).toEqual({})
  expect(() => parseToolArgs('[]')).toThrow(expect.objectContaining({code:'TOOL_ARGS_NOT_OBJECT'}))
})

it('does not overwrite an earlier tagged argument in the same call', () => {
  const arg = '<arg_key>id</arg_key><arg_value>A</arg_value>'
  const calls = recoverAssistantTextToolCalls(`<tool_call>query${arg}${arg}</tool_call><tool_call>query${arg}</tool_call>`)
  expect(calls.map(item => item.function.arguments)).toEqual(['{"id":"A"}'])
})
