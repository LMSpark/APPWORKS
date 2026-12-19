import {describe, expect, it} from 'vitest'
import {JsonSchemaValidator} from '../schema/schema-validator'

describe('business value paths', () => {
  const schema = {
    type:'object',properties:{
      rows:{type:'array',items:{type:'object',properties:{
        '0':{type:'object',properties:{'limit.value':{type:'number'}},required:['limit.value'],additionalProperties:false},
        enabled:{type:'boolean',default:true},note:{type:['null','string']},optional:{type:'number',default:7},
      },required:['0','enabled','note']}},
    },
  } as const

  it('locates missing, unexpected and mistyped fields without conflating keys and indices', () => {
    const input = {rows:[
      {'0':{'limit.value':0},enabled:false,note:null},
      {'0':{'a/b~c':1},enabled:true,note:''},
      {'0':{'limit.value':false},enabled:0,note:null},
    ]}
    const original = structuredClone(input)
    const result = JsonSchemaValidator.validateJsonValue(input,schema)
    expect(result.issues.map(issue=>issue.path).sort()).toEqual([
      '$.rows[1]["0"]["a/b~c"]','$.rows[1]["0"]["limit.value"]',
      '$.rows[2].enabled','$.rows[2]["0"]["limit.value"]',
    ].sort())
    expect(input).toStrictEqual(original)
  })

  it('decodes pointer escapes once and quotes empty keys and embedded quotes', () => {
    const result = JsonSchemaValidator.validateJsonValue([{'a/b~1':{'':{'x"y':false}}}],{
      type:'array',items:{type:'object',properties:{'a/b~1':{type:'object',properties:{
        '':{type:'object',properties:{'x"y':{type:'number'}}},
      }}}},
    })
    expect(result.issues[0]?.path).toBe('$[0]["a/b~1"][""]["x\\"y"]')
  })

  it('locates dependent, unevaluated and invalid property names at the offending field', () => {
    const check = JsonSchemaValidator.validateJsonValue
    const value = {'a.b':false}
    const dependent = check(value,{type:'object',dependentRequired:{'a.b':['0']}})
    expect(dependent.issues.map(issue=>issue.path)).toEqual(['$["0"]'])
    const extra = check(value,{type:'object',unevaluatedProperties:false})
    expect(extra.issues.map(issue=>issue.path)).toEqual(['$["a.b"]'])
    const names = check(value,{type:'object',propertyNames:{pattern:'^[a-z]+$'}})
    expect(names.ok).toBe(false)
    expect(new Set(names.issues.map(issue=>issue.path))).toEqual(new Set(['$["a.b"]']))
  })

  it('keeps zero, false, null and omission unchanged on both entry points', () => {
    const input = {rows:[{'0':{'limit.value':0},enabled:false,note:null}]}
    const original = structuredClone(input)
    expect(JsonSchemaValidator.validateJsonValue(input,schema).ok).toBe(true)
    expect(JsonSchemaValidator.validateDeserializedParams(input,schema).ok).toBe(true)
    expect(input).toStrictEqual(original)
  })
})

it.each(['number','integer','nullable'] as const)('rejects non-finite values in %s fields without rewriting them', kind => {
  const type = kind === 'nullable' ? ['number','null'] as const : kind
  const schema = {type:'object',properties:{rows:{type:'array',items:{type}}}} as const
  const input = {rows:[0,NaN,Infinity,-Infinity]}
  for (const validate of [JsonSchemaValidator.validateJsonValue,JsonSchemaValidator.validateDeserializedParams]) {
    const result = validate(input,schema)
    expect(result.ok).toBe(false)
    expect(result.issues.map(issue=>issue.path)).toEqual(['$.rows[1]','$.rows[2]','$.rows[3]'])
    expect(input.rows).toEqual([0,NaN,Infinity,-Infinity])
    expect(validate({rows:[0,-1,kind === 'nullable' ? null : 1]},schema).ok).toBe(true)
  }
})

it.each(['constructor','toString','valueOf'])('checks only JSON members for %s at nested paths', key => {
  const field = {type:'object',properties:{[key]:true},required:[key]} as const
  const schema = {type:'object',properties:{rows:{type:'array',items:field}}} as const
  const input = {rows:[{[key]:false},{},{[key]:null},{[key]:0}]}
  const original = structuredClone(input)
  for (const check of [JsonSchemaValidator.validateJsonValue,JsonSchemaValidator.validateDeserializedParams]) {
    expect(check(input,schema).issues.map(issue=>issue.path)).toEqual([`$.rows[1].${key}`])
    const optional = {type:'object',properties:{[key]:{type:'number'}}} as const
    expect(check({},optional).ok).toBe(true)
    expect(check({[key]:0},optional).ok).toBe(true)
    expect(check({[key]:false},optional).issues.map(issue=>issue.path)).toEqual([`$.${key}`])
  }
  expect(input).toStrictEqual(original)
})

it('returns the checked parameters without re-reading input or publishing an invalid snapshot', () => {
  let reads = 0
  const input = {row:{get limit(){return ++reads === 1 ? 0 : false}}}
  const schema = {type:'object',properties:{row:{type:'object',properties:{limit:{type:'number'}}}}} as const
  const first = JsonSchemaValidator.readValidatedParams(input,schema)
  expect(first).toEqual({ok:true,issues:[],value:{row:{limit:0}}})
  expect(reads).toBe(1)
  const second = JsonSchemaValidator.readValidatedParams(input,schema)
  expect(second.ok).toBe(false)
  expect(second.value).toBeUndefined()
  expect(second.issues[0]?.path).toBe('$.row.limit')
  expect(first.value).toEqual({row:{limit:0}})
})
