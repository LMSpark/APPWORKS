import {expect, it} from 'vitest'
import {coerceJsonValue, coerceStrictJsonValue, JsonSchemaValidator, parseJsonValue} from '../index'

it('keeps the positions and own keys of every strict input or rejects the entire input', () => {
  const rows = [0, undefined, false, null]
  expect(coerceJsonValue(rows)).toEqual([0, false, null])
  expect(coerceStrictJsonValue(rows)).toBeUndefined()
  expect(coerceStrictJsonValue({entry: {limit: undefined}})).toBeUndefined()
  expect(coerceStrictJsonValue(Array(2))).toBeUndefined()
  expect(coerceStrictJsonValue(new Map<unknown, number>([[1, 0], ['1', 1]]))).toBeUndefined()
  const value = parseJsonValue('{"__proto__":0,"constructor":false,"items":[0,null,"9007199254740993"]}')
  for (const convert of [coerceJsonValue, coerceStrictJsonValue]) {
    expect(convert(value)).toStrictEqual(value)
  }
})

it('checks every non-JSON leaf even where a schema allows any value', () => {
  const schema = {type:'object',properties:{rows:{type:'array',items:true}}} as const
  const rows: unknown[] = [0, Infinity, undefined, new Date(), Array(1)]
  rows.push(rows)
  const item = {enabled:false, label:null}
  for (const validate of [JsonSchemaValidator.validateJsonValue, JsonSchemaValidator.validateDeserializedParams]) {
    const result = validate({rows},schema)
    expect(result.ok).toBe(false)
    expect(result.issues.map(issue => issue.path)).toEqual(['$.rows[1]', '$.rows[2]', '$.rows[3]', '$.rows[4][0]', '$.rows[5]'])
    expect(validate({rows:[item,item]},schema).ok).toBe(true)
  }
})
