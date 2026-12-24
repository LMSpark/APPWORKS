import {describe, expect, it} from 'vitest'
import {SparkData, DataSpaceQueryContext, DataSpaceQueryTable} from '@spark-appworks/spark-data'

async function openItems() {
  const dataSet = SparkData.createDataSet({
    scenarioId: 'SCENE', dataSetName: 'Items',
    tables: {Items: {
      tableName: 'Items', modelBinding: {modelId: 'MODEL', modelName: 'Items'},
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]}},
    }},
  })
  const view = dataSet.getView('Items', 'default')
  if (!view) throw new Error('Items@default missing')
  const identity = {scenarioId: 'SCENE', metaName: 'Items'}
  const table = new DataSpaceQueryTable(identity)
  const rows = view.rows.map(row => ({...row, lingma_sys_params: {r: [], e: ['name'], d: true, h: [], m: []}}))
  const context = new DataSpaceQueryContext({
    identity, scope: 'fixture', readScope: () => 'fixture',
    snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: rows.length}}}),
  })
  view.bindQueryExecutor({executeQuery: async () => context})
  await view.loadFromServer()
  return {dataSet, view}
}

describe('DataView selection origin', () => {
  it('marks auto first pointers separately from explicit clicks and checks', async () => {
    const {dataSet, view} = await openItems()
    try {
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.selectedRows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRowExplicit).toBe(false)
      expect(view.selectionExplicit).toBe(false)
      view.setCurrentRowById('A')
      expect(view.currentRowExplicit).toBe(true)
      view.setSelectedRows([view.rows[0]!])
      expect(view.selectionExplicit).toBe(true)
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[1]!])
      expect(view.currentRow?.['id']).toBe('B')
      expect(view.currentRowExplicit).toBe(true)
      expect(view.selectionExplicit).toBe(true)
      await view.refresh()
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.selectedRows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRowExplicit).toBe(false)
      expect(view.selectionExplicit).toBe(false)
    } finally {dataSet.destroy()}
  })
})
