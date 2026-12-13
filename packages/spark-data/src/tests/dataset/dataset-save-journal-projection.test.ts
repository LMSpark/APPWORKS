import { describe, expect, it } from 'vitest'
import { DataSet, type DataSetSaveJournal } from '@spark-appworks/spark-data'

/** Observe the unmodified public projections, as a consumer of the DataSet facade. */
class ObservedDataSet extends DataSet {
  readonly projections = new WeakSet<DataSetSaveJournal>()

  override get saveJournal(): DataSetSaveJournal {
    const journal = super.saveJournal
    this.projections.add(journal)
    return journal
  }
}

describe('original save batch as observed through the DataSet facade', () => {
  it('checks one original draft without opening a journal or accepting same-value replacement', () => {
    const dataSet = new DataSet({ dataSetName: 'Orders', tables: {} })
    const view = dataSet.addTableFromJson({
      tableName: 'Orders', resourceType: 'static-data',
      columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'title', type: 'string' }],
      views: { default: { autoLoad: false, commitMode: 'staged', rows: [{ id: 'A' }, { id: 'B' }] } },
    }).getView('default')!
    try {
      const batch = dataSet.saveJournal.batchId
      expect(() => dataSet.capturePendingRowDraft(view, 'A')).toThrow('DATA_SET_DRAFT_MISSING')
      view.updateEditingValue('A', 'title', 'draft')
      const matches = dataSet.capturePendingRowDraft(view, 'A')
      view.updateEditingValue('B', 'title', 'other')
      expect(matches()).toBe(true)
      view.discardEditingRows(['A'])
      view.updateEditingValue('A', 'title', 'draft')
      expect(matches()).toBe(false)
      expect(dataSet.saveJournal.batchId).toBe(batch)
      const current = dataSet.capturePendingRowDraft(view, 'A')
      dataSet.destroy()
      expect(current()).toBe(false)
    } finally { dataSet.destroy() }
  })

  it.each(['single', 'phased'] as const)('returns the public projection when a %s batch is prepared and cancelled', mode => {
    const dataSet = new ObservedDataSet({ dataSetName: 'Reports', scenarioId: 'report-space', tables: {} })
    try {
      const table = dataSet.addTableFromJson({
        tableName: 'Reports', resourceType: 'static-data',
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'title', type: 'string' }],
        views: { default: { autoLoad: false, commitMode: 'staged', rows: [{ id: 'R1', title: 'Original' }] } },
      })
      const view = table.getView('default')
      if (!view) throw new Error('missing report view')
      view.updateEditingValue('R1', 'title', 'Later draft')
      const selection = { views: [{ tableName: 'Reports', viewId: 'default', ids: ['R1'] }] }
      const prepared = mode === 'single'
        ? dataSet.prepareSaveJournal(selection)
        : dataSet.prepareSaveJournalPhases([selection])
      expect(prepared).toMatchObject({ batchId: expect.any(String), views: [{ ids: ['R1'], state: 'pending' }] })
      expect(dataSet.projections.has(prepared)).toBe(true)

      const cancelled = dataSet.cancelPreparedSaveJournal(selection, prepared.batchId)
      expect(cancelled).toMatchObject({ batchId: null, views: [] })
      expect(dataSet.projections.has(cancelled)).toBe(true)
      expect(view.getEditingRow('R1')?.['title']).toBe('Later draft')
    } finally {
      dataSet.destroy()
    }
  })
})
