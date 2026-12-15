import {expect, it, vi} from 'vitest'
import {SparkData, type DataRow, type DataView} from '@spark-appworks/spark-data'
import type {PageServiceCapability} from '@spark-appworks/spark-component'

/** Exercise the bridge's real action executor and formal query permissions for independent same-key rows. */
export function registerAssignmentCases({
  grantDataViewPermission, createPageService, executeActionDescriptor, syncReactiveRow,
}: {
  grantDataViewPermission(view: DataView, options: {editableFields: string[]}): Promise<void>
  createPageService(options: Partial<PageServiceCapability>): PageServiceCapability
  executeActionDescriptor: typeof import('../../../packages/spark-component/src/page/actions/action-executor').executeActionDescriptor
  syncReactiveRow: typeof import('../../../packages/spark-component/src/components/containers/support/scope/row-mirror-sync').syncReactiveRow
}) {
  const open = async (editableFields: string[]) => {
    const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', scenarioId: 'SCENE', tables: {
      Tickets: {tableName: 'Tickets', modelBinding: {modelId: 'MODEL', modelName: 'Tickets'},
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'},
          {name: 'assignee', type: 'string'}],
        views: {default: {commitMode: 'staged', rows: [{id: 'K', title: 'Ticket', assignee: 'Original'}]}}},
    }})
    const view = dataSet.getView('Tickets')!
    await grantDataViewPermission(view, {editableFields})
    return {dataSet, view}
  }
  it.each(['field denied', 'foreign row', 'foreign mirror', 'same-key copy', 'own row', 'own mirror'])(
    'stages assignment only for an authorized original query row (%s)', async mode => {
      const a = await open(['title'])
      const b = await open(['assignee'])
      try {
        const {view, dataSet} = mode === 'field denied' ? a : b
        const source = mode.startsWith('own') ? b.view.rows[0]! : a.view.rows[0]!
        const row: DataRow = mode.endsWith('mirror') ? {} : mode === 'same-key copy' ? {...b.view.rows[0]} : source
        if (mode.endsWith('mirror')) syncReactiveRow(row, source, {sourceRow: source})
        const edit = vi.spyOn(view, 'editRowById')
        const confirm = vi.fn(async () => true)
        const service = createPageService({showConfirm: confirm})
        const control = {cancel: false}
        expect(view.editActionState(view.rows[0]!)).toBe('enabled')
        await executeActionDescriptor({action: 'patch', target: 'scope', field: 'assignee', value: 'Assigned',
          dataViewKey: 'SCENE@Tickets@default', confirmMessage: 'Assign?',
          then: {action: 'show-message', message: 'continued'}},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null,
          resolveView: key => key === 'SCENE@Tickets@default' ? view : null},
        {control, scope: {row}})
        const allowed = mode.startsWith('own')
        expect(control.cancel).toBe(!allowed)
        expect(confirm).toHaveBeenCalledTimes(allowed ? 1 : 0)
        expect(edit).toHaveBeenCalledTimes(allowed ? 1 : 0)
        expect(view.rows[0]?.['assignee']).toBe(allowed ? 'Assigned' : 'Original')
        expect(view.dirtyTracking.hasPendingChanges()).toBe(allowed)
        expect(view.hasEditingChanges()).toBe(false)
        expect(vi.mocked(service.showMessage).mock.calls.some(([message]) => message === 'continued')).toBe(allowed)
      } finally {a.dataSet.destroy(); b.dataSet.destroy()}
    })

  it.each(['patch', 'delete', 'move', 'move by field'] as const)('rechecks the original scoped mirror for %s', async action => {
    for (const replace of [true, false]) {
      const local = await open(['assignee'])
      const foreign = await open(['assignee'])
      const {view, dataSet} = local
      try {
        const row: DataRow = {}
        syncReactiveRow(row, {...view.rows[0], id: 'display', title: 'display parent'}, {sourceRow: view.rows[0]!})
        const confirm = vi.fn(async () => {
          if (replace) syncReactiveRow(row, foreign.view.rows[0], {sourceRow: foreign.view.rows[0]!})
          return true
        })
        const service = createPageService({showConfirm: confirm})
        const edit = vi.spyOn(view, 'editRowById')
        const remove = vi.spyOn(view, 'removeRow')
        const move = vi.spyOn(view, 'moveTreeNode').mockResolvedValue(view.rows[0]!)
        const base = {target: 'scope' as const, dataViewKey: 'SCENE@Tickets@default', confirmMessage: 'Confirm?',
          then: {action: 'show-message' as const, message: 'continued'}}
        await executeActionDescriptor(action === 'patch' ? {...base, action, field: 'assignee', value: 'Assigned'}
          : action === 'delete' ? {...base, action}
          : action === 'move' ? {...base, action, newParentId: null}
          : {...base, action: 'move', targetParentSource: 'field', targetParentField: 'title'},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null,
          resolveView: key => key === base.dataViewKey ? view : null}, {scope: {row}})
        expect(confirm).toHaveBeenCalledOnce()
        expect(remove.mock.calls).toEqual(!replace && action === 'delete' ? [['K']] : [])
        expect(edit.mock.calls).toEqual(!replace && action === 'patch' ? [['K', {assignee: 'Assigned'}]] : [])
        expect(move.mock.calls).toEqual(!replace && action.startsWith('move')
          ? [['K', action === 'move' ? null : 'Ticket', undefined]] : [])
        expect(vi.mocked(service.showMessage).mock.calls.some(([message]) => message === 'continued')).toBe(!replace)
      } finally {local.dataSet.destroy(); foreign.dataSet.destroy()}
    }
  })
}
