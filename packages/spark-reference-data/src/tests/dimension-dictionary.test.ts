import {afterEach, expect, it} from 'vitest'
import {DataSet, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {readDimensionDictionary} from '../index'

const itemModel = 'Bil_Dimension_Dict_Item', typeModel = 'Bil_Dimension_Dict_Type'
const filter = {field: 'dict_type_code', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'dictTypeCode'}} as const
const spaces: DataSet[] = []
afterEach(() => spaces.splice(0).forEach(space => space.destroy()))

function item(item_code: string, parent_code: unknown, dict_type_code = 'A'): DataRow {
  return {item_code, parent_code, dict_type_code}
}

async function dictionary(rows: DataRow[], countReported = true) {
  const columns = ['rowid', 'dict_type_code', 'item_code', 'parent_code'].map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'}))
  const data = DataSet.fromJson({scenarioId: 'S', tables: {
    [typeModel]: {modelBinding: {modelName: typeModel, modelId: 'T'}, views: {default: {autoLoad: false}}, columns: columns.slice(0, 2)},
    [itemModel]: {modelBinding: {modelName: itemModel, modelId: 'I'}, columns,
      views: {default: {autoLoad: false}, byType: {autoLoad: false, autoCurrentFirst: false, filterExpression: filter}}},
  }})
  spaces.push(data)
  const types = data.getView(typeModel)!, items = data.getView(itemModel, 'byType')!
  async function bind(view: DataView, records: DataRow[]): Promise<void> {
    view.bindQueryExecutor({executeQuery: async () => ({
      rows: records.map((row, index) => ({...row, rowid: String(index)})), total: records.length,
      countReported: view === types || countReported, resultPrimaryKey: 'rowid', rowKey: row => row['rowid'],
      assertIdentity: () => undefined, readFieldAccess: () => 'visible',
      fieldAccess: () => ({read: 'visible', write: 'denied', component: 'readonly', required: false, writeMode: 'readonly'}),
      addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
      createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
    })})
    expect((await view.loadFromServer()).success).toBe(true)
    view.setCurrentRowById('0')
  }
  await bind(types, [{dict_type_code: 'A'}, {dict_type_code: 'B'}])
  items.queryContext = {dictTypeCode: 'A'}
  await bind(items, rows)
  return {types, items, data, read: () => readDimensionDictionary(types, items)}
}

it('follows exact codes in parent order, preserving leading zeroes, service order and selection', async () => {
  const f = await dictionary([item('leaf', '01'), item('1', ''), item('01', '0'), item('0', null)])
  expect(f.read()).toEqual({typeCode: 'A', showItems: true, path: ['0', '01', 'leaf']})
  expect(f.items.rows.map(row => row['item_code'])).toEqual(['leaf', '1', '01', '0'])
  expect(f.items.currentRow).toBe(f.items.rows[0])
  f.items.setCurrentRowById('1')
  expect(f.read().path).toEqual(['1'])
  f.items.setCurrentRowById(null)
  expect(f.read().path).toBeUndefined()
})

it.each([
  {rows: [item('x', 'x')], problem: '循环'},
  {rows: [item('child', 'x'), item('x', 'y'), item('y', 'x')], problem: '循环'},
  {rows: [item('child', 'x'), item('x', null), item('x', '')], problem: '不唯一'},
  {rows: [item('child', 'X'), item('x', null)], problem: '可读范围内无法定位'},
  {rows: [item('child', undefined)], problem: '父项编码'},
  {rows: [item('child', ' ')], problem: '父项编码'},
  {rows: [item('child', 0)], problem: '父项编码'},
  {rows: [item('child', 'x'), item('x', null, 'B')], problem: '字典类型'},
])('returns no selected path for $problem', async ({rows, problem}) => {
  const result = (await dictionary(rows)).read()
  expect(result.path).toBeUndefined()
  expect(result.notice).toContain(problem)
})

it('reports a separate cycle before an item is selected and keeps a valid branch usable', async () => {
  const f = await dictionary([item('ok', null), item('x', 'y'), item('y', 'x')])
  f.items.setCurrentRowById(null)
  expect(f.read().notice).toContain('循环')
  f.items.setCurrentRowById('0')
  expect(f.read().path).toEqual(['ok'])
  f.items.setCurrentRowById('2')
  expect(f.read().path).toBeUndefined()
})

it('requires the original query, declared scope and explicit total before inferring ancestry', async () => {
  const f = await dictionary([item('x', 'y')], false)
  expect(f.read().notice).toContain('未读全')
  const fresh = await dictionary([item('x', null)])
  expect(readDimensionDictionary(f.types, fresh.items).showItems).toBeFalsy()
  fresh.types.setCurrentRowById('1')
  expect(fresh.read().showItems).toBeFalsy()
  fresh.types.setCurrentRowById('0')
  fresh.items.filterExpression = {field: 'item_code', operator: 'eq', value: 'x'}
  await fresh.items.refresh()
  expect(fresh.read().showItems).toBeFalsy()
  fresh.data.destroy()
  expect(fresh.read().path).toBeUndefined()
})

it('handles a reverse-ordered chain across the configured first page without recursive traversal', async () => {
  const size = 620
  const f = await dictionary(Array.from({length: size}, (_, index) =>
    item(String(index), index === size - 1 ? null : String(index + 1))))
  const path = f.read().path
  expect(path).toHaveLength(size)
  expect(path?.[0]).toBe('619')
  expect(path?.at(-1)).toBe('0')
})

it('ignores neither a changed original value nor a missing parent column', async () => {
  const f = await dictionary([item('x', null)])
  expect(f.read().path).toEqual(['x'])
  f.items.rows[0]!['parent_code'] = 'x'
  expect(f.read().notice).toContain('无法核对层级')
  const incomplete = await dictionary([{item_code: 'x', dict_type_code: 'A'}])
  expect(incomplete.read().notice).toContain('父项编码')
})
