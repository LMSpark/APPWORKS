import {expect,it} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {DictionarySchema, DictionaryWorkspace} from '../index'

it('retires the entry ordering action when the parent definition alone is read again', async () => {
  const table = (name: string, fields: string[]) => ({
    resourceType:'dictionary-test', resourceId:name, views:{default:{autoLoad:false}},
    columns:fields.map(field => ({name:field, type:field === 'ordIdx' ? 'int' : 'string', isPrimaryKey:field === 'rowid'})),
  })
  const dataSet = DataSet.fromJson({scenarioId:'dictionary', tables:{
    _Base_DictType:table('definition', ['rowid','AppId']),
    _Base_DictData:table('entry', ['rowid','typeid','ordIdx','txt','val']),
  }})
  try {
    const workspace = new DictionaryWorkspace({dataSet, dictionaryId:'D', purpose:'data', candidateFields:() => []})
    for (const view of [workspace.definition, workspace.entries]) {
      view.bindQueryExecutor({executeQuery:async () => ({
        rows:view === workspace.definition ? [{rowid:'D',AppId:'APP'}] : [{rowid:'E',typeid:'D',ordIdx:8,val:'0',txt:'示例'}],
        total:1, resultPrimaryKey:'rowid', rowKey:row => row['rowid'], assertIdentity:() => undefined,
        readFieldAccess:() => 'visible', fieldAccess:() => ({
          read:'visible', write:'allowed', component:'editable', required:false, writeMode:'editable',
        }),
        addActionState:() => 'hidden', editActionState:() => 'enabled', deleteActionState:() => 'enabled',
        createChildActionState:() => 'hidden', viewActionState:() => 'enabled',
      })}, {resource:{resourceType:'dictionary-test', resourceId:view === workspace.definition ? 'definition' : 'entry'}})
    }
    await workspace.load()
    expect(workspace.canApplyDisplayedOrder).toBe(true)
    await workspace.definition.refresh()
    expect(workspace.canApplyDisplayedOrder).toBe(false)
    await expect(workspace.applyDisplayedOrder()).rejects.toThrow()
    expect(workspace.pending).toBe(false)
    await workspace.load()
    await workspace.applyDisplayedOrder()
    expect(workspace.entries.getEditingRow('E')?.['ordIdx']).toBe(1)
  } finally {dataSet.destroy()}
})

it('rejects a non-finite numeric entry even for a text dictionary',()=>{
  const definition={dictionaryType:'0'}
  for(const val of [Infinity,NaN,-Infinity])expect(()=>DictionarySchema.validateEntry({val,txt:'entry'},definition)).toThrow(/有限/)
  for(const val of [0,'0','001'])expect(()=>DictionarySchema.validateEntry({val,txt:'entry'},definition)).not.toThrow()
})

it('validates only changed fields when retaining a legacy entry',()=>{
  expect(()=>DictionarySchema.validateEntry({txt:'text',val:''},{dictionaryType:'1'},['txt'])).not.toThrow()
  expect(()=>DictionarySchema.validateEntry({txt:'text',val:''},{dictionaryType:'1'},['val'])).toThrow()
})

it('matches the key to the model output type without normalizing stored codes', () => {
  const value = ' 001.00 '
  expect(DictionarySchema.valueFieldType('1')).toBe('double')
  expect(DictionarySchema.comparisonKey(value, '1')).toBe(1)
  expect(DictionarySchema.comparisonKey('1e0', '1')).toBe(1)
  for (const encoding of ['0', null, '', ' 1 ']) {
    expect(DictionarySchema.valueFieldType(encoding)).toBe('varchar')
    expect(DictionarySchema.comparisonKey(value, encoding)).toBe('001.00')
    expect(DictionarySchema.comparisonKey(' Blue ', encoding)).toBe('blue')
  }
})

it('does not give historical blanks or non-decimal strings a valid numeric identity', () => {
  for (const val of [' ', null, undefined, NaN]) expect(DictionarySchema.comparisonKey(val, '1')).toBeUndefined()
  expect(DictionarySchema.comparisonKey('0x10', '1')).toBe('0x10')
  expect(DictionarySchema.comparisonKey('16', '1')).toBe(16)
  expect(() => DictionarySchema.validateEntry({val: '0x10', txt: 'old'}, {dictionaryType: '1'})).toThrow('十进制')
})
