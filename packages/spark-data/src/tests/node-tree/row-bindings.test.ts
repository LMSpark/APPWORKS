import {expect, expectTypeOf, it} from 'vitest'
import {SparkNodeTree, visitSparkNodeDataViewBindings} from '../../node-tree/spark-node-tree'
import type {DataViewKey} from '../../core/data-view-key'

it('keeps row fields on their own view when options and actions share the component', () => {
  const seen: Array<[string, string | undefined]> = []
  visitSparkNodeDataViewBindings([{id:'status', type:'r-select', props:{
    dataViewKey:'S@Orders@list', dataField:'status', optionDataViewKey:'S@States@list',
    on:{change:{action:'refresh',dataViewKey:'S@History@list'}},
    options:[{dataViewKey:'payload',dataField:'unexpected'}],
  }}], (key, _replace, field) => seen.push([key,field]))
  expect(seen).toHaveLength(3)
  expect(seen).toContainEqual(['S@Orders@list','status'])
  expect(seen).toContainEqual(['S@States@list',undefined])
  expect(seen).toContainEqual(['S@History@list',undefined])
})

it('keeps inherited fields on the nearest row provider without rewriting child bindings', () => {
  const fields: string[] = []
  const child = {id:'id', type:'r-input', props:{dataField:'id'}}
  visitSparkNodeDataViewBindings([{id:'orders', type:'r-table', props:{dataViewKey:'S@Orders@list'}, children:[
    {id:'summary', type:'r-detail', props:{dataViewKey:'S@Lines@list', contextDataMember:'aggregateResult', children:[
      {id:'total', type:'r-text', props:{dataField:'total'}},
      {id:'line', type:'r-input', props:{dataMember:'currentRow', dataField:'lineId'}},
    ]}},
    {id:'other', type:'r-select', props:{dataViewKey:'S@Other@list', dataField:'name'}},
    {id:'card', type:'r-card', props:{dataViewKey:'S@Card@list'}, children:[
      {id:'code', type:'r-input', props:{dataField:'code'}},
    ]},
    child,
  ]}, {id:'outside', type:'r-input', props:{dataField:'outside'}}], (key, _replace, field) => {
    if (field) fields.push(`${key}.${field}`)
  }, (key, field) => fields.push(`${key}.${field}`))
  expect(fields).toEqual(['S@Lines@list.lineId', 'S@Other@list.name', 'S@Card@list.code', 'S@Orders@list.id'])
  expect(child.props).toEqual({dataField:'id'})
})

it('follows structured zones without treating filter models as output rows', () => {
  const fields: string[] = []
  const child = (field: string) => ({id:field, type:'r-input', props:{field}})
  const table = 'S@Orders@list'
  const toolbar = 'S@History@list'
  visitSparkNodeDataViewBindings([
    {id:'orders', type:'r-table', props:{dataViewKey:table,
      toolbar:{dataViewKey:toolbar, children:[child('event')], tail:{children:[child('time')]}},
      actions:{children:[child('orderId')]}, filter:{children:[child('queryOnly')]},
    }},
    {id:'dialog', type:'r-dialog', props:{dataViewKey:table,
      header:{children:[child('title')]}, footer:{dataViewKey:toolbar, children:[child('author')]},
    }},
    {id:'card', type:'r-card', props:{dataViewKey:table}, children:[
      {id:'aggregate', type:'r-section', props:{dataMember:'aggregateResult'}, children:[
        {id:'nested', type:'r-table', props:{dataViewKey:toolbar, toolbar:{children:[child('current')]}}},
      ]},
      {id:'filter', type:'r-filter', children:[child('search')]},
      {id:'scope', type:'r-field-scope', props:{model:{local:''}}, children:[child('local')]},
      {id:'summary', type:'r-section', props:{header:{dataMember:'aggregateResult', children:[child('total')]}}},
    ]},
  ], () => {}, (key, field) => fields.push(`${key}.${field}`))
  expect(fields).toEqual(['S@History@list.event', 'S@History@list.time', 'S@Orders@list.orderId',
    'S@Orders@list.title', 'S@History@list.author', 'S@History@list.current'])
})

it('checks assignment fields on their own view or the button scope throughout confirmation', () => {
  const fields: string[] = []
  const capture = (key: string, field?: string) => {
    if (field) fields.push(`${key}.${field}`)
  }
  visitSparkNodeDataViewBindings([{id:'list',type:'r-table',props:{dataViewKey:'S@Orders@list'},children:[
    {id:'confirm', type:'r-button', props:{action:'confirm',
      onConfirm:{action:'set-field',dataViewKey:'S@Other@list',field:'result',value:0,
        then:{action:'set-field',field:'sent',value:true}},
      onCancel:{action:'set-field',field:'cancelled',value:false},
    }},
  ]}], (key, _replace, field) => capture(key, field), capture)
  expect(fields).toEqual(['S@Other@list.result','S@Orders@list.sent','S@Orders@list.cancelled'])
})

it.each(['outline', 'rows'])('uses JSON item fields within %s but checks the owning field and explicit view', mode => {
  const fields: string[] = []
  const record = (key: string, field?: string) => { if (field) fields.push(`${key}.${field}`) }
  const children = [
    {id:'type',type:'r-text',props:{field:'type'}},
    {id:'code',type:'r-text',props:{dataViewKey:'S@Codes@list',field:'code'}},
  ]
  visitSparkNodeDataViewBindings([{id:'page',type:'r-form',props:{dataViewKey:'S@Draft@mine'},children:[
    {id:'draft',type:'r-json',props:{field:'draft',mode,...(mode === 'rows' ? {children} : {})},
      ...(mode === 'outline' ? {children} : {})},
    {id:'title',type:'r-text',props:{field:'title'}},
  ]}], (key, _replace, field) => record(key,field), record)
  expect(fields).toEqual(['S@Draft@mine.draft','S@Codes@list.code','S@Draft@mine.title'])
})

it('keeps editor catalogs independent of the edited field and literal payloads', () => {
  const props = {dataViewKey:'A@Orders@edit', dataField:'formula', inputParameterDataViewKey:'A@Inputs@all',
    publicParameterDataViewKey:'A@Public@all', value:{columnDataViewKey:'payload'}}
  const seen: Array<[string, string | undefined]> = []
  visitSparkNodeDataViewBindings([{id:'f',type:'r-value-function',props},
    {id:'filter',type:'r-filter-expression',props:{columnDataViewKey:'A@Fields@all'}}],
  (key, _replace, field) => seen.push([key,field]))
  expect(seen).toHaveLength(4)
  expect(seen).toContainEqual(['A@Orders@edit','formula'])
  for (const name of ['Inputs','Public','Fields']) expect(seen).toContainEqual([`A@${name}@all`,undefined])
})

it('collects only DataViewKey bindings and rejects a bare runtime name', () => {
  expectTypeOf<ReturnType<SparkNodeTree['collectDataViewKeys']>>().toEqualTypeOf<Set<DataViewKey>>()
  const tree = SparkNodeTree.fromRuleJson([{id:'orders', type:'r-table', props:{
    dataViewKey:'S@Orders@list', optionDataViewKey:'S@States@list',
  }}])
  expect([...tree.collectDataViewKeys()].sort()).toEqual(['S@Orders@list', 'S@States@list'])
  const bare: string[] = []
  expect(() => visitSparkNodeDataViewBindings([{id:'orders', type:'r-table', props:{dataViewKey:'Orders'}}],
    key => bare.push(key))).toThrow(/视图绑定/)
  expect(bare).toEqual([])
})
