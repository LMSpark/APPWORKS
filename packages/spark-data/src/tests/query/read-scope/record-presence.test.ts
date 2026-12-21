import {expect, it} from 'vitest'
import {DataSet} from '../../../dataset/dataset'
import {queryRecordPresence} from '../../../data-view/data-view-query-scope'
import {query} from '../../crud/validation/query-save.fixture'

it.each(['one', 'empty', 'count', 'type', 'ambiguous', 'scope'] as const)('independent key query verifies the original owner and result (%s)', async mode => {
  const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {Items: {
    modelBinding: {modelId: 'I', modelName: 'Items'}, columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
    views: {default: {commitMode: 'staged'}},
  }}})
  const view = dataSet.getView('Items')!
  try {
    view.queryContext = {scope: 'A'}
    view.bindQueryExecutor({async executeQuery(probe) {
      if (probe === view) return {...query('Items', [{id: 'S'}]), countReported: true}
      expect(probe.filterExpression).toEqual({field: 'id', operator: 'eq', value: '1'})
      expect(probe.queryContext).toEqual({scope: 'A'})
      if (mode === 'scope') view.queryContext = {scope: 'B'}
      const rows = mode === 'empty' || mode === 'count' ? [] : [{id: mode === 'type' ? 1 : '1'}]
      return {...query('Items', rows), countReported: mode !== 'count', total: mode === 'ambiguous' ? 2 : rows.length}
    }})
    await view.executeFilter({field: 'id', operator: 'eq', value: 'S'})
    const original = view.rows[0]!
    view.setSelectedRows([original])
    const result = queryRecordPresence(view, '1', 'readSaved')
    if (mode === 'one' || mode === 'empty') await expect(result).resolves.toBe(mode === 'one')
    else await expect(result).rejects.toThrow(/DATA_VIEW_RECORD_/)
    expect(Object.keys(view.dataTable!.views)).toEqual(['default'])
    expect(view.filterExpression).toEqual({field: 'id', operator: 'eq', value: 'S'})
    if (mode !== 'scope') {
      expect(view.rows[0]).toBe(original)
      expect(view.getSelectedValues()).toEqual(['S'])
    }
  } finally {dataSet.destroy()}
})
