import {describe, expect, it, vi} from 'vitest'
import {SparkData, DataSpaceQueryContext, DataSpaceQueryTable} from '@spark-appworks/spark-data'

async function openItems(readRows?: () => Array<{id: string; name: string}>) {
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
  view.bindQueryExecutor({executeQuery: async () => {
    const source = readRows?.() ?? view.rows.map(row => ({id: String(row['id']), name: String(row['name'])}))
    const rows = source.map(row => ({...row, lingma_sys_params: {r: [], e: ['name'], d: true, h: [], m: []}}))
    return new DataSpaceQueryContext({
      identity, scope: 'fixture', readScope: () => 'fixture',
      snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: rows.length}}}),
    })
  }})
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
      const currentRowChanged = vi.fn()
      const selectedRowsChanged = vi.fn()
      view.events.on('currentRowChanged', currentRowChanged)
      view.events.on('selectedRowsChanged', selectedRowsChanged)
      view.setCurrentRowById('A')
      expect(view.currentRowExplicit).toBe(true)
      expect(currentRowChanged).toHaveBeenCalled()
      view.setSelectedRows([view.rows[0]!])
      expect(view.selectionExplicit).toBe(true)
      expect(selectedRowsChanged).toHaveBeenCalled()
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[1]!])
      expect(view.currentRow?.['id']).toBe('B')
      expect(view.currentRowExplicit).toBe(true)
      expect(view.selectionExplicit).toBe(true)
      await view.refresh()
      expect(view.currentRow?.['id']).toBe('B')
      expect(view.selectedRows.map(row => row['id'])).toEqual(['B'])
      expect(view.currentRowExplicit).toBe(true)
      expect(view.selectionExplicit).toBe(true)
      const refreshedCurrentRowChanged = vi.fn()
      view.events.on('currentRowChanged', refreshedCurrentRowChanged)
      await view.refresh()
      expect(view.currentRow?.['id']).toBe('B')
      expect(view.currentRowExplicit).toBe(true)
      expect(refreshedCurrentRowChanged).toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

  it('keeps an explicit current row and selection when auto selection runs again', async () => {
    const {dataSet, view} = await openItems()
    try {
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[1]!])
      view.updateEditingValue('B', 'name', 'draft-B')
      view.initAutoSelection()
      expect(view.currentRow?.['id']).toBe('B')
      expect(view.selectedRows.map(row => row['id'])).toEqual(['B'])
      expect(view.currentRowExplicit).toBe(true)
      expect(view.selectionExplicit).toBe(true)
      expect(view.getEditingPatch('B')).toEqual({name: 'draft-B'})
    } finally {dataSet.destroy()}
  })

  it('returns to the auto pointer when a refresh drops the explicit row', async () => {
    let rows = [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]
    const {dataSet, view} = await openItems(() => rows)
    try {
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[1]!])
      rows = [{id: 'A', name: 'first'}]
      await view.refresh()
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.currentRowExplicit).toBe(false)
      expect(view.selectionExplicit).toBe(false)
    } finally {dataSet.destroy()}
  })

  it('keeps remaining explicit selected keys after a refresh drops only some rows', async () => {
    let rows = [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}, {id: 'C', name: 'third'}]
    const {dataSet, view} = await openItems(() => rows)
    try {
      view.setSelectedRows([view.rows[0]!, view.rows[1]!])
      expect(view.selectionExplicit).toBe(true)
      rows = [{id: 'A', name: 'first'}, {id: 'C', name: 'third'}]
      await view.refresh()
      expect(view.rows.map(row => row['id'])).toEqual(['A', 'C'])
      expect(view.selectedRows.map(row => row['id'])).toEqual(['A'])
      expect(view.selectionExplicit).toBe(true)
      expect(view.value).toBe('A')
    } finally {dataSet.destroy()}
  })

  it('prunes stale selection after updateFromServer drops the selected row', () => {
    const dataSet = SparkData.createDataSet({
      dataSetName: 'Items',
      tables: {Items: {
        tableName: 'Items',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
        views: {default: {rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}], autoCurrentFirst: false, autoSelectFirst: false}},
      }},
    })
    const view = dataSet.getView('Items', 'default')
    if (!view) throw new Error('Items@default missing')
    try {
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[1]!])
      expect(view.value).toBe('B')
      expect(view.selectionExplicit).toBe(true)
      view.updateFromServer([{id: 'A', name: 'first'}])
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.selectedRows).toEqual([])
      expect(view.value).toBe('')
      expect(view.selectionExplicit).toBe(false)
      expect(view.currentRow).toBeNull()
      expect(view.currentRowExplicit).toBe(false)
    } finally {dataSet.destroy()}
  })

  it('keeps remaining explicit selected keys after updateFromServer drops only some rows', () => {
    const dataSet = SparkData.createDataSet({
      dataSetName: 'Items',
      tables: {Items: {
        tableName: 'Items',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
        views: {default: {rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}, {id: 'C', name: 'third'}], autoCurrentFirst: false, autoSelectFirst: false}},
      }},
    })
    const view = dataSet.getView('Items', 'default')
    if (!view) throw new Error('Items@default missing')
    try {
      view.setSelectedRows([view.rows[0]!, view.rows[1]!])
      view.updateFromServer([{id: 'A', name: 'first'}, {id: 'C', name: 'third'}])
      expect(view.selectedRows.map(row => row['id'])).toEqual(['A'])
      expect(view.value).toBe('A')
      expect(view.selectionExplicit).toBe(true)
    } finally {dataSet.destroy()}
  })
})
