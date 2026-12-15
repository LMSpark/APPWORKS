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
