import {expect, it, vi} from 'vitest'
import {DataSet, type DataRow, type DataTableQueryReferenceChange, type DataView} from '@spark-appworks/spark-data'
import {dimensionDirectoryCodeRule} from '../index'

const revision = {version_no: 7, effective_from: null, effective_to: null, status: 1}
const catalogs = [
  {model: 'Bil_Dimension_Definition', key: 'id', field: 'definition_code', label: '维度编码'},
  {model: 'Bil_Dimension_Biz_Category', key: 'rowid', field: 'biz_category_code', label: '分类编码'},
] as const
type Catalog = typeof catalogs[number]
type Query = Parameters<DataView['bindQueryExecutor']>[0]['executeQuery']

function catalogFixture({model, key, field}: Catalog, access: 'visible' | 'invisible' | 'masked' = 'visible') {
  const data = DataSet.fromJson({scenarioId: 'S', tables: {[model]: {
    modelBinding: {modelName: model, modelId: 'M'}, views: {default: {autoLoad: false}},
    columns: [{name: key, type: 'string', isPrimaryKey: true}, {name: field, type: 'string'},
      ...Object.keys(model === 'Bil_Dimension_Definition' ? revision : {}).map(name => ({name, type: 'string'}))],
  }}})
  const view = data.getView(model)!
  const rows: DataRow[] = []
  const executeQuery = vi.fn<Query>(async () => ({
    rows: structuredClone(rows), total: rows.length, countReported: true, resultPrimaryKey: key,
    rowKey: row => row[key], assertIdentity: () => undefined, readFieldAccess: () => access,
    fieldAccess: () => ({read: access, write: 'denied', component: 'readonly', required: false, writeMode: 'readonly'}),
    addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
    createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
  }))
  view.bindQueryExecutor({executeQuery})
  const rule = dimensionDirectoryCodeRule(view.dataTable!, value => value === 1 || value === 0 ? value : undefined)
  const validate = (...changes: DataTableQueryReferenceChange[]) => rule.references!.validate({changes})
  const create = (value: string): DataTableQueryReferenceChange => ({
    kind: 'create', values: {[field]: value}, changedFields: [field], matchesKey: id => id === 'A',
  })
  const update = (value: string): DataTableQueryReferenceChange => ({
    ...create(value), kind: 'update', originalValues: {...(model === 'Bil_Dimension_Definition' ? revision : {}), [field]: 'old'},
  })
  return {data, view, rows, executeQuery, rule, validate, create, update}
}

it.each(catalogs)('$model rejects a duplicate within the same dispatch prefix without reading the catalog', async entry => {
  const f = catalogFixture(entry)
  try {
    expect(f.rule.references?.operations).toEqual(['create', 'update'])
    expect(f.rule.references?.triggerFields).toEqual(entry.key === 'id'
      ? [entry.field, 'version_no', 'effective_from', 'effective_to', 'status'] : [entry.field])
    expect(() => f.rule.validate({values: {[entry.field]: '  '}, created: true, changedFields: []})).toThrow(entry.label)
    await expect(f.validate(f.create('cost'), f.update(' cost '))).rejects.toThrow(`${entry.label}已存在`)
    expect(f.executeQuery).not.toHaveBeenCalled()
  } finally {f.data.destroy()}
})

it.each(catalogs)('$model excludes only the original key on update and does not exclude a creation with the same key', async entry => {
  const f = catalogFixture(entry)
  try {
    f.rows.push({...(entry.key === 'id' ? revision : {}), [entry.key]: 'A', [entry.field]: 'old'})
    await f.validate(f.update('old'))
    await f.validate(f.update('new'))
    await expect(f.validate(f.create('old'))).rejects.toThrow(`${entry.label}已存在`)
    f.rows.push({[entry.key]: 'B', [entry.field]: 'new'})
    await expect(f.validate(f.update('new'))).rejects.toThrow(`${entry.label}已存在`)
    expect(f.view.rows).toHaveLength(0)
    expect(Object.keys(f.view.dataTable!.views)).toEqual(['default'])
  } finally {f.data.destroy()}
})

it.each(catalogs)('$model refuses a replacement key, an unrelated row and a narrowed empty query', async entry => {
  const f = catalogFixture(entry)
  try {
    f.rows.push({[entry.key]: 'B', [entry.field]: 'old'})
    await expect(f.validate(f.update('new'))).rejects.toThrow('原目录编码或身份')
    await expect(f.validate(f.create('new'))).rejects.toThrow('范围外')
    f.rows.length = 0
    f.view.filterExpression = {field: entry.field, operator: 'eq', value: 'ignored'}
    await expect(f.validate(f.create('new'))).rejects.toThrow('查询范围')
    expect(f.executeQuery).toHaveBeenCalledTimes(2)
  } finally {f.data.destroy()}
})

it.each(catalogs)('$model sends only visible variants of the requested code', async entry => {
  for (const access of ['visible', 'invisible', 'masked'] as const) {
    const f = catalogFixture(entry, access)
    try {
      f.rows.push({[entry.key]: 'A', [entry.field]: ' cost '}, {[entry.key]: 'B', [entry.field]: ' other '})
      expect((await f.view.loadFromServer()).success).toBe(true)
      f.rows.length = 0
      await f.validate(f.create('cost'))
      const value = access === 'visible' ? ['cost', ' cost '] : ['cost']
      expect(f.executeQuery.mock.calls.at(-1)?.[1]).toMatchObject({filter: {field: entry.field, operator: 'in', value}})
    } finally {f.data.destroy()}
  }
})

it('pins a revision change to the original key, without claiming the code again', async () => {
  const f = catalogFixture(catalogs[0])
  try {
    const prior = {...revision, id: 'A', definition_code: 'old'}
    f.rows.push(prior)
    expect((await f.view.loadFromServer()).success).toBe(true)
    const change: DataTableQueryReferenceChange = {...f.update('old'), changedFields: ['version_no'],
      values: {...revision, definition_code: 'old', version_no: 8}}
    await f.validate(change)
    expect(f.executeQuery.mock.calls.at(-1)?.[1]).toMatchObject({filter: {field: 'id', operator: 'in', value: ['A']}})
    f.rows[0] = {...prior, version_no: 8}
    await expect(f.validate(change)).rejects.toThrow('定义版本已变化')
    f.rows[0] = {...prior, effective_from: undefined}
    await expect(f.validate(change)).rejects.toThrow('缺失')
    expect(f.view.rows[0]?.['version_no']).toBe(7)
    expect(Object.keys(f.view.dataTable!.views)).toEqual(['default'])
  } finally {f.data.destroy()}
})

it('uses the definition revision contract on create and activation, never on a business category', () => {
  const definition = catalogFixture(catalogs[0]), category = catalogFixture(catalogs[1])
  try {
    const values = {...revision, definition_code: 'cost', version_no: 0}
    expect(() => definition.rule.validate({values, changedFields: [], created: true})).toThrow('定义版本')
    expect(() => definition.rule.validate({values, changedFields: ['status'], created: false})).toThrow('定义版本')
    expect(() => definition.rule.validate({values: {...values, status: 3}, changedFields: ['status'], created: false})).toThrow('状态')
    expect(category.rule.validate({values: {biz_category_code: 'cost'}, created: true, changedFields: []})).toBeUndefined()
  } finally {
    definition.data.destroy()
    category.data.destroy()
  }
})
