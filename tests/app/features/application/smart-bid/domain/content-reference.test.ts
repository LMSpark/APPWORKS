import {describe, expect, it} from 'vitest'
import {contentReferenceTypes,contentReferenceFields,validateContentReference} from '@/views/features/application/smart-bid/domain/content-reference'

describe('bidding typed content references', () => {
  it('shares immutable reference metadata without exposing inherited types or mutable validation rules',()=>{
    expect(contentReferenceTypes()).toContain('fact');expect(Object.isFrozen(contentReferenceTypes())).toBe(true)
    expect(contentReferenceFields('fact')).toEqual(['factId']);expect(Object.isFrozen(contentReferenceFields('fact'))).toBe(true)
    expect(contentReferenceFields('__proto__')).toEqual([])
  })
  it.each([
    {type: 'fact', factId: 'F'}, {type: 'number', number: '0', unit: '元'},
    {type: 'date', date: '2024-02-29'}, {type: 'bool', bool: false},
    {type: 'page', nodeId: 'N'}, {type: 'xref', nodeId: 'N', show: 'title'},
    {type: 'resource', resourceVersionId: 'R'}, {type: 'sensitive', ownerRef: 'P', field: '姓名'},
  ])('accepts a well-shaped $type reference', reference => {
    expect(validateContentReference(reference)).toEqual([])
  })
  it.each([
    {type:'resource',resourceVersionId:' R1'}, {type:'fact',factId:'PRICE\t'},
    {type:'page',nodeId:'N '}, {type:'xref',nodeId:'\u3000N',show:'number'},
    null, false, {type: 'fact', factId: ''}, {type: 'fact', factId: 'F', version: 'invented'},
    {type: 'number', number: '1e3', unit: '元'}, {type: 'number', number: '1,000', unit: '元'},
    {type: 'number', number: 0, unit: '元'}, {type: 'bool', bool: 'false'},
    {type: 'date', date: '2023-02-29'}, {type: 'date', date: '2024-04-31'},
    {type: 'xref', nodeId: 'N', show: 'html'}, {type: 'sensitive', ownerRef: 'P'},
  ])('rejects malformed reference %j', reference => {
    expect(validateContentReference(reference).length).toBeGreaterThan(0)
  })
})
