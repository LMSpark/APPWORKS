import { describe, expect, it } from 'vitest'

import { JsonSchemaValidator } from '../schema/schema-validator'
import { attachJsonSchemaDefs } from '../schema/schema-attach'
import {
  extractJsonSchemaLocalDefs,
  findMissingJsonSchemaDefRefs,
  standardizeJsonSchemaWithLocalDefs,
} from '../schema/schema-defs'

describe('JSON Schema $defs helpers', () => {
  it('extracts nested local defs before $ref normalization', () => {
    const extracted = extractJsonSchemaLocalDefs({
      type: 'object',
      properties: {
        params: {
          $ref: '#/$defs/QueryParams',
          $defs: {
            QueryParams: {
              type: 'object',
              properties: {
                page: { type: 'number' },
              },
            },
          },
        },
      },
    })

    expect(extracted.schema).toEqual({
      type: 'object',
      properties: {
        params: { $ref: '#/$defs/QueryParams' },
      },
    })
    expect(extracted.defs).toEqual({
      QueryParams: {
        type: 'object',
        properties: {
          page: { type: 'number' },
        },
      },
    })
  })

  it('does not treat property names as schema $defs keywords', () => {
    const extracted = extractJsonSchemaLocalDefs({
      type: 'object',
      properties: {
        $defs: {
          type: 'object',
          additionalProperties: true,
        },
        value: { type: 'string' },
      },
    })

    expect(extracted.schema).toEqual({
      type: 'object',
      properties: {
        $defs: {
          type: 'object',
          additionalProperties: true,
        },
        value: { type: 'string' },
      },
    })
    expect(extracted.defs).toEqual({})
  })

  it('standardizes root refs with local defs without creating $ref siblings', () => {
    const schema = standardizeJsonSchemaWithLocalDefs({
      $ref: '#/$defs/QueryParams',
      $defs: {
        QueryParams: {
          type: 'object',
          properties: {
            page: { type: 'number' },
          },
        },
      },
    })

    expect(schema).toEqual({
      allOf: [{ $ref: '#/$defs/QueryParams' }],
      $defs: {
        QueryParams: {
          type: 'object',
          properties: {
            page: { type: 'number' },
          },
        },
      },
    })
  })

  it('attaches defs to non-object schemas through allOf', () => {
    expect(attachJsonSchemaDefs(true, {
      AnyPayload: { type: 'object', additionalProperties: true },
    })).toEqual({
      allOf: [true],
      $defs: {
        AnyPayload: { type: 'object', additionalProperties: true },
      },
    })
  })

  it('reports missing document-level defs refs', () => {
    expect(findMissingJsonSchemaDefRefs({
      $defs: {
        QueryParams: { type: 'object' },
      },
      type: 'object',
      properties: {
        ok: { $ref: '#/$defs/QueryParams' },
        missing: { $ref: '#/$defs/MissingType' },
      },
    })).toEqual(['MissingType'])
  })
})

describe('document-scoped schema references', () => {
  const id = 'https://schema.example.invalid/Order'
  const check = JsonSchemaValidator.validateJsonValue

  it('uses the supplied revision even when a schema ID is reused', () => {
    const number = {$id:id, type:'number'} as const
    const flag = {$id:id, type:'boolean'} as const
    expect(check(0,number).ok).toBe(true)
    expect(check(false,flag).ok).toBe(true)
    expect(check(0,flag).ok).toBe(false)
    expect(check(false,number).ok).toBe(false)
  })

  it('does not import an external definition from a previous validation', () => {
    const ref = `${id}/External`
    expect(check(0,{$id:ref,type:'number'}).ok).toBe(true)
    const result = check({item:0},{type:'object',properties:{item:{$ref:ref}}})
    expect(result.ok).toBe(false)
    expect(result.issues[0]?.path).toBe('$.properties.item.$ref')
  })

  it('locates a relative reference under its own base without treating examples as schemas', () => {
    const result = check({rows:[0]},{$id:id, type:'object', examples:[{$ref:'types/Missing'}],
      properties:{rows:{type:'array',items:{allOf:[{$ref:'types/Missing'}]}}}})
    expect(result.issues.map(issue=>issue.path)).toEqual(['$.properties.rows.items.allOf[0].$ref'])
  })

  it('preserves the root base and existing constraints when attaching definitions to a reference', () => {
    const root = {$id:`${id}/v2/root`,$ref:'Limit',allOf:[{maximum:5}],minimum:0}
    const options = {schemaDefs:{Limit:{$id:`${id}/v2/Limit`,type:'number'}}} as const
    expect(check(0,root,options).ok).toBe(true)
    expect(check(-1,root,options).ok).toBe(false)
    expect(check(6,root,options).ok).toBe(false)
    expect(check(false,root,options).ok).toBe(false)
    expect(root.allOf).toEqual([{maximum:5}])
  })

  it('keeps nested IDs local and locates conflicting definitions', () => {
    const ref = `${id}/Member`
    const schema = {$id:`${id}/Root`, $ref:ref, $defs:{A:{$id:ref,type:'number'}}}
    expect(check(0,schema).ok).toBe(true)
    const result = check(0,{...schema,$defs:{...schema.$defs,B:{$id:ref,type:'boolean'}}})
    expect(result.ok).toBe(false)
    expect(result.issues.map(issue=>issue.path)).toContain('$.$defs.B.$id')
    expect(check(0,schema).ok).toBe(true)
  })
})

it('recompiles an anonymous document after in-place revision and repair', () => {
  const check = JsonSchemaValidator.validateJsonValue
  const limit: {type:'number'|'boolean'} = {type:'number'}
  const schema = {type:'object' as const, properties:{limit}}
  expect(check({limit:0},schema).ok).toBe(true)
  limit.type = 'boolean'
  expect(check({limit:0},schema).ok).toBe(false)
  expect(check({limit:false},schema).ok).toBe(true)
  Object.assign(schema.properties,{limit:{$ref:'#/$defs/Missing'}})
  expect(check({limit:false},schema).issues[0]?.path).toBe('$.properties.limit.$ref')
  schema.properties.limit = limit
  expect(check({limit:false},schema).ok).toBe(true)
})
