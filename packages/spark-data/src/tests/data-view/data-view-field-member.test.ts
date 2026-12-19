import {afterEach, describe, expect, it} from 'vitest'
import {DataFieldMember, SparkData, type DataSet} from '@spark-appworks/spark-data'

const instances: DataSet[] = []
afterEach(() => {instances.splice(0).forEach(instance => instance.destroy())})
function setup(config: unknown) {
  const dataSet = SparkData.createDataSet({dataSetName: 'Member', tables: {Ent: {tableName: 'Ent',
    columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'cfg', type: 'string'}],
    views: {default: {rows: [{id: 1, cfg: config}]}}}}})
  instances.push(dataSet)
  return dataSet.getView('Ent')!
}

describe('DataView JSON field member', () => {
  it('merges one member into the source field and keeps other members', () => {
    const view = setup('{"keep":1,"landing":"a"}')
    view.updateEditingMember(1, {field: 'cfg', path: ['landing'], value: 'b'})
    expect(JSON.parse(String(view.getEditingRow(1)?.['cfg']))).toEqual({keep: 1, landing: 'b'})
    expect(view.readFieldMember(view.getEditingRow(1)!, {field: 'cfg', path: ['landing']})).toBe('b')
    expect(view.getEditingPatch(1)).toHaveProperty('cfg')
  })

  it('starts an empty source from an object and removes a member with undefined', () => {
    const view = setup(null)
    view.updateEditingMember(1, {field: 'cfg', path: ['landing'], value: 'x'})
    expect(view.getEditingRow(1)?.['cfg']).toBe('{"landing":"x"}')
    view.updateEditingMember(1, {field: 'cfg', path: ['landing'], value: undefined})
    expect(view.getEditingRow(1)?.['cfg']).toBeNull()
    expect(view.hasEditingChanges(1)).toBe(false)
  })

  it('drops the patch when the merged member equals the original value', () => {
    const view = setup('{"a":1,"b":2}')
    view.updateEditingMember(1, {field: 'cfg', path: ['a'], value: 3})
    view.updateEditingMember(1, {field: 'cfg', path: ['a'], value: 1})
    expect(view.getEditingRow(1)?.['cfg']).toBe('{"a":1,"b":2}')
    expect(view.hasEditingChanges(1)).toBe(false)
  })

  it('matches reordered object keys without treating reordered array elements as equivalent', () => {
    const original = '{"rules":{"enabled":true,"size":8},"roles":[1,2]}'
    expect(DataFieldMember.equivalent(original, '{"roles":[1,2],"rules":{"size":8,"enabled":true}}')).toBe(true)
    expect(DataFieldMember.equivalent(original, '{"roles":[2,1],"rules":{"size":8,"enabled":true}}')).toBe(false)
    const view = setup(original)
    view.updateEditingMember(1, {field: 'cfg', path: ['rules'], value: {size: 8, enabled: true}})
    expect(view.hasEditingChanges(1)).toBe(false)
  })

  it('keeps an invalid sibling distinct from null before merging and during readback', () => {
    const raw = '{"target":"A","policy":{"limit":1e400}}'
    const view = setup(raw)
    expect(() => view.updateEditingMember(1, {field:'cfg', path:['target'], value:'B'})).toThrow('$.policy.limit')
    expect(view.hasEditingChanges(1)).toBe(false)
    expect(view.rows[0]?.['cfg']).toBe(raw)
    expect(DataFieldMember.equivalent(raw, '{"target":"A","policy":{"limit":null}}')).toBe(false)
    expect(DataFieldMember.equivalent(raw, raw)).toBe(false)
    expect(DataFieldMember.equivalent({limit:NaN}, {limit:null}, 'native')).toBe(false)
  })

  it('rejects lossy member edits without touching the pending source or converting holes to null', () => {
    const view = setup('{"keep":true}')
    view.updateEditingMember(1, {field:'cfg', path:['policy'], value:[0,false,null]})
    for (const value of [Infinity, {nested:undefined}, [NaN], new Array(1)]) {
      expect(() => view.updateEditingMember(1, {field:'cfg', path:['policy'], value})).toThrow('DATA_FIELD_MEMBER')
      expect(view.getEditingRow(1)?.['cfg']).toBe('{"keep":true,"policy":[0,false,null]}')
    }
    const invalid = {policy:[false, Infinity]}
    expect(() => DataFieldMember.merge(invalid, {path:['target'], value:'A', format:'native'})).toThrow('$.policy[1]')
    expect(invalid.policy[1]).toBe(Infinity)
  })

  it('reads only own leaves and retains a real member named like a built-in method', () => {
    expect(DataFieldMember.read('{}', {path:['toString']})).toBeUndefined()
    const value = {nested:[false,0,null]}
    const next = DataFieldMember.merge('{"toString":"old"}', {path:['policy'], value})
    value.nested[0] = true
    expect(DataFieldMember.read(next, {path:['toString']})).toBe('old')
    expect(DataFieldMember.read(next, {path:['policy','nested']})).toStrictEqual([false,0,null])
  })

  it('refuses to round an unrelated identifier or erase a native date during field updates', () => {
    const id = '{"template":9007199254740993}'
    expect(() => DataFieldMember.merge(id, {path:['app'], value:'X'})).toThrow('精度')
    expect(DataFieldMember.equivalent(id, '{"template":9007199254740992}')).toBe(false)
    expect(() => DataFieldMember.merge({date:new Date(0)}, {path:['app'], value:'X', format:'native'})).toThrow('$.date')
  })

  it('preserves the original text when a sibling contains competing values, including during readback', () => {
    const raw = '{"app":"A","policy":[{"enabled":false,"enabled":true}]}'
    const view = setup(raw)
    const member = {field:'cfg',path:['app']}
    expect(() => view.readFieldMember(view.rows[0]!,member)).toThrow('字段重复')
    expect(() => view.updateEditingMember(1,{...member,value:undefined})).toThrow('字段重复')
    expect(view.hasEditingChanges(1)).toBe(false)
    expect(view.rows[0]?.['cfg']).toBe(raw)
    expect(DataFieldMember.equivalent(raw,'{"app":"A","policy":[{"enabled":true}]}')).toBe(false)
  })

  it('keeps native objects native and fails on malformed sources or missing parents', () => {
    expect(DataFieldMember.merge({a: {b: 1}}, {path: ['a', 'b'], value: 2, format: 'native'})).toEqual({a: {b: 2}})
    expect(() => DataFieldMember.read('not-json', {path: ['a']})).toThrow('DATA_FIELD_MEMBER')
    expect(() => DataFieldMember.read('3', {path: ['a']})).toThrow('DATA_FIELD_MEMBER')
    expect(() => DataFieldMember.merge('{}', {path: ['a', 'b'], value: 1})).toThrow('DATA_FIELD_MEMBER')
    expect(() => setup('{"a":1}').updateEditingMember(1, {field: 'cfg', path: [], value: 1})).toThrow('DATA_FIELD_MEMBER')
  })
})
