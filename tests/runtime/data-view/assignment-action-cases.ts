import {expect, it, vi} from 'vitest'
import {SparkData, type DataRow, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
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
  const open = async (editableFields: string[], ids = ['K']) => {
    const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', scenarioId: 'SCENE', tables: {
      Tickets: {tableName: 'Tickets', modelBinding: {modelId: 'MODEL', modelName: 'Tickets'},
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'},
          {name: 'assignee', type: 'string'}],
        views: {default: {commitMode: 'staged', rows: ids.map(id => ({id, title: 'Ticket', assignee: 'Original'}))}}},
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
          dataViewKey: 'SCENE@Tickets@default' as DataViewKey, confirmMessage: 'Assign?',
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
        const base = {target: 'scope' as const, dataViewKey: 'SCENE@Tickets@default' as DataViewKey, confirmMessage: 'Confirm?',
          then: {action: 'show-message' as const, message: 'continued'}}
        await executeActionDescriptor(action === 'patch' ? {...base, action, field: 'assignee', value: 'Assigned'}
          : action === 'delete' ? {...base, action}
          : action === 'move' ? {...base, action, newParentId: null}
          : {...base, action: 'move', targetParentSource: 'field', targetParentField: 'title'},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null,
          resolveView: key => key === base.dataViewKey ? view : null}, {scope: {row}})
        expect(confirm).toHaveBeenCalledOnce()
        expect(remove.mock.calls).toEqual(!replace && action === 'delete' ? [['K']] : [])
        expect(edit.mock.calls).toEqual(!replace && action === 'patch' ? [['K', {assignee: 'Assigned'}, expect.any(Function)]] : [])
        expect(move.mock.calls).toEqual(!replace && action.startsWith('move')
          ? [['K', action === 'move' ? null : 'Ticket', undefined]] : [])
        expect(vi.mocked(service.showMessage).mock.calls.some(([message]) => message === 'continued')).toBe(!replace)
      } finally {local.dataSet.destroy(); foreign.dataSet.destroy()}
    }
  })

  it.each(['stable', 'parent before', 'node before', 'parent after', 'parent failure', 'stable failure', 'node after'])(
    'moves the current node to a distinct trigger parent (%s)', async mode => {
      const dataSet = SparkData.createDataSet({dataSetName: 'Tree', scenarioId: 'SCENE', tables: {
        Tickets: {tableName: 'Tickets', modelBinding: {modelId: 'MODEL', modelName: 'Tickets'},
          columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'parentId', type: 'string'}, {name: 'name', type: 'string'}],
          views: {default: {treeConfig: {idField: 'id', parentIdField: 'parentId', textField: 'name'},
            rows: ['K', 'P', 'Q'].map(id => ({id, parentId: null, name: id}))}}},
      }})
      try {
        const view = dataSet.getView('Tickets')!
        await grantDataViewPermission(view, {editableFields: ['parentId']})
        view.setCurrentRowById('K')
        const row: DataRow = {}
        const bind = (source: DataRow) => syncReactiveRow(row, {id: 'display'}, {sourceRow: source})
        const other = view.rows[2]!
        bind(view.rows[1]!)
        const service = createPageService({showConfirm: vi.fn(async () => {
          if (mode === 'parent before') bind(other)
          if (mode === 'node before') view.setCurrentRowById('Q')
          return true
        })})
        const original = view.moveTreeNode.bind(view)
        const move = vi.spyOn(view, 'moveTreeNode').mockImplementation(async (...args) => {
          if (mode === 'parent after' || mode === 'parent failure') bind(other)
          if (mode === 'node after') view.setCurrentRowById('Q')
          if (mode.endsWith('failure')) throw Error('late failure')
          return original(...args)
        })
        await executeActionDescriptor({action: 'move', target: 'current', targetParentSource: 'scope',
          confirmMessage: 'Move?', successMessage: 'moved', then: {action: 'show-message', message: 'continued'}},
        {getDataSet: () => dataSet, getDataSource: () => view, getPageService: () => service,
          getRouter: () => null, resolveView: () => null}, {scope: {row}})
        expect(service.showConfirm).toHaveBeenCalledOnce()
        expect(move.mock.calls).toEqual(mode.endsWith('before') ? [] : [['K', 'P', undefined]])
        expect(view.rows.find(item => item['id'] === 'K')?.['parentId']).toBe(
          mode === 'stable' || mode.endsWith('after') ? 'P' : null)
        const messages = vi.mocked(service.showMessage).mock.calls.map(([message]) => message)
        expect(messages.includes('continued')).toBe(mode === 'stable')
        if (mode.endsWith('after') || mode === 'parent failure') expect(messages).toEqual([])
        if (mode === 'stable failure') expect(messages).toEqual([expect.stringContaining('late failure')])
      } finally {dataSet.destroy()}
    })

  it.each(['static', 'prompt'].flatMap(input =>
    ['stable', 'stable failure', 'current', 'scope', 'view', 'scope failure', 'view failure'].map(change => ({input, change}))))(
    'keeps $input feedback on the original patch target ($change)', async ({input, change}) => {
      const local = await open(['assignee'])
      const other = await open(['assignee'])
      const {view, dataSet} = local
      try {
        const row: DataRow = {}
        const bind = (source: DataRow) => syncReactiveRow(row, source, {sourceRow: source})
        bind(view.rows[0]!)
        view.setCurrentRowById('K')
        let active = view
        const service = createPageService({showPrompt: vi.fn(async () => 'Assigned')})
        const original = view.editRowById.bind(view)
        const edit = vi.spyOn(view, 'editRowById').mockImplementation(async (...args) => {
          const failed = change.endsWith('failure')
          const result = failed ? false : await original(...args)
          if (change.startsWith('scope')) bind(other.view.rows[0]!)
          if (change.startsWith('view')) active = other.view
          if (change === 'current') view.setCurrentRow(null)
          if (failed) throw Error('assignment rejected')
          return result
        })
        await executeActionDescriptor({action: 'patch', target: change === 'current' ? 'current' : 'scope',
          dataViewKey: 'SCENE@Tickets@default' as DataViewKey, successMessage: 'assigned',
          ...(input === 'prompt' ? {prompt: {field: 'assignee'}} : {patch: {assignee: 'Assigned'}}),
          then: {action: 'show-message', message: 'continued'}},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null, resolveView: () => active},
        {scope: {row}})
        expect(edit).toHaveBeenCalledOnce()
        expect(view.rows[0]?.['assignee']).toBe(change.endsWith('failure') ? 'Original' : 'Assigned')
        expect(other.view.rows[0]?.['assignee']).toBe('Original')
        const messages = vi.mocked(service.showMessage).mock.calls.map(([message]) => message)
        if (change === 'stable') expect(messages).toEqual(['assigned', 'continued'])
        else if (change === 'stable failure') expect(messages).toEqual([expect.stringContaining('assignment rejected')])
        else expect(messages).toEqual([])
      } finally {local.dataSet.destroy(); other.dataSet.destroy()}
    })

  it.each(['stable', 'partial', 'equivalent', 'first reorder', 'first replacement', 'first selection', 'first view', 'last selection', 'last view', 'last failure', 'stable failure'])(
    'keeps batch patch feedback on the original selection (%s)', async mode => {
      const local = await open(['assignee'], ['K', 'L', 'M'])
      const other = await open(['assignee'], ['K', 'L', 'M'])
      try {
        const {view, dataSet} = local
        let active = view
        const service = createPageService({})
        view.setSelectedRows(view.rows.slice(0, 2))
        const edit = view.editRowById.bind(view)
        const dispatch = vi.spyOn(view, 'editRowById').mockImplementation(async (...args) => {
          const last = args[0] === 'L'
          const failure = last && mode.endsWith('failure')
          if (last && mode === 'partial') return false
          const result = failure ? false : await edit(...args)
          if (!last && mode === 'equivalent') {
            view.setSelectedRows([view.rows[1]!, view.rows[0]!])
            expect(view.selectedRows.map(row => row['id'])).toEqual(['K', 'L'])
          }
          if (mode.startsWith(last ? 'last' : 'first')) {
            if (mode.endsWith('view')) active = other.view
            else if (mode === 'first reorder') {
              view.setSelectedRows([])
              view.setSelectedRows([view.rows[1]!, view.rows[0]!])
              expect(view.selectedRows.map(row => row['id'])).toEqual(['L', 'K'])
            }
            else if (mode === 'first replacement') view.updateRowById('K', {title: 'Replacement'})
            else view.setSelectedRows([view.rows[2]!, view.rows[1]!])
          }
          if (failure) throw Error('batch rejected')
          return result
        })
        await executeActionDescriptor({action: 'patch', target: 'selected', field: 'assignee', value: 'Assigned',
          dataViewKey: 'SCENE@Tickets@default' as DataViewKey, successMessage: 'assigned',
          then: {action: 'show-message', message: 'continued'}},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null, resolveView: () => active})
        expect(dispatch.mock.calls.map(([id]) => id)).toEqual(mode.startsWith('first') ? ['K'] : ['K', 'L'])
        expect(view.rows.map(row => row['assignee'])).toEqual(['Assigned',
          mode === 'partial' || mode.startsWith('first') || mode.endsWith('failure') ? 'Original' : 'Assigned', 'Original'])
        expect(other.view.dirtyTracking.hasPendingChanges()).toBe(false)
        const messages = vi.mocked(service.showMessage).mock.calls.map(([message]) => message)
        if (mode === 'stable' || mode === 'equivalent') expect(messages).toEqual(['assigned', 'continued'])
        else if (mode === 'partial') expect(messages).toEqual(['已更新 1/2 条记录，其余未确认'])
        else if (mode === 'stable failure') expect(messages).toEqual([expect.stringContaining('batch rejected')])
        else expect(messages).toEqual([])
      } finally {local.dataSet.destroy(); other.dataSet.destroy()}
    })

  it.each(['stable', 'partial', 'first selection', 'last selection', 'first failure', 'last failure',
    'stable failure', 'first replacement', 'partial replacement'])(
    'keeps batch deletion feedback on the remaining original rows (%s)', async mode => {
      const {dataSet, view} = await open(['assignee'], ['K', 'L', 'M'])
      try {
        const service = createPageService({})
        view.setSelectedRows(view.rows.slice(0, 2))
        const remove = view.removeRow.bind(view)
        const dispatch = vi.spyOn(view, 'removeRow').mockImplementation(async id => {
          if (mode.startsWith('partial') && id === 'K') return false
          const changed = id === (mode.startsWith('first') ? 'K' : 'L')
          const failure = changed && mode.endsWith('failure')
          const result = failure ? false : await remove(id)
          if (changed && mode.endsWith('replacement')) {
            view.updateRowById(id === 'K' ? 'L' : 'K', {title: 'Replacement'})
          } else if (changed && mode !== 'stable failure' && (failure || mode.endsWith('selection'))) {
            view.setSelectedRows([view.rows.find(item => item['id'] === 'M')!])
          }
          if (failure) throw Error('deletion rejected')
          return result
        })
        await executeActionDescriptor({action: 'delete', target: 'selected', confirmMessage: '',
          dataViewKey: 'SCENE@Tickets@default' as DataViewKey, successMessage: 'deleted',
          then: {action: 'show-message', message: 'continued'}},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null, resolveView: () => view})
        expect(dispatch.mock.calls.map(([id]) => id)).toEqual(mode.startsWith('first') ? ['K'] : ['K', 'L'])
        const kept = ['M']
        if (mode.startsWith('first') || mode.endsWith('failure')) kept.unshift('L')
        if (mode.startsWith('partial') || mode === 'first failure') kept.unshift('K')
        expect(view.rows.map(row => row['id'])).toEqual(kept)
        const messages = vi.mocked(service.showMessage).mock.calls.map(([message]) => message)
        if (mode === 'stable') expect(messages).toEqual(['deleted', 'continued'])
        else if (mode === 'partial') expect(messages).toEqual(['已删除 1/2 条记录，其余未确认'])
        else if (mode === 'stable failure') expect(messages).toEqual([expect.stringContaining('deletion rejected')])
        else expect(messages).toEqual([])
      } finally {dataSet.destroy()}
    })

  it.each(['scoped', 'explicit'].flatMap(binding =>
    ['stable', 'current', 'replaced', 'view', 'late failure', 'stable failure'].map(change => ({binding, change}))))(
    'keeps silent field actions on the original row ($binding, $change)', async ({binding, change}) => {
      const local = await open(['assignee', 'title'], ['K', 'L'])
      const other = await open(['assignee', 'title'])
      try {
        const {dataSet, view} = local
        view.setCurrentRowById('K')
        other.view.setCurrentRowById('K')
        let active = view
        const service = createPageService({})
        const edit = view.editRowById.bind(view)
        const call = vi.spyOn(view, 'editRowById').mockImplementationOnce(async (...args) => {
          if (change === 'late failure') active = other.view
          if (change.endsWith('failure')) throw Error('original edit rejected')
          const result = await edit(...args)
          if (change === 'current') view.setCurrentRowById('L')
          if (change === 'replaced') view.updateRowById('K', {assignee: 'Replacement'})
          if (change === 'view') active = other.view
          return result
        })
        const source = binding === 'explicit' ? {dataViewKey: 'SCENE@Tickets@default' as DataViewKey} : {}
        await executeActionDescriptor({...source, action: 'set-field', field: 'assignee', value: 'Assigned',
          then: {...source, action: 'set-field', field: 'title', value: 'Continued'}},
        {getDataSet: () => dataSet, getPageService: () => service, getRouter: () => null,
          getDataSource: () => binding === 'scoped' ? active : null,
          resolveView: key => key === source.dataViewKey ? active : null})
        expect(call).toHaveBeenCalledTimes(change === 'stable' ? 2 : 1)
        expect(view.rows[0]?.['assignee']).toBe(change.endsWith('failure') ? 'Original'
          : change === 'replaced' ? 'Replacement' : 'Assigned')
        expect(view.rows.map(row => row['title'])).toEqual([change === 'stable' ? 'Continued' : 'Ticket', 'Ticket'])
        expect(other.view.dirtyTracking.hasPendingChanges()).toBe(false)
        if (change === 'stable failure') expect(service.showMessage).toHaveBeenCalledOnce()
        else expect(service.showMessage).not.toHaveBeenCalled()
      } finally {local.dataSet.destroy(); other.dataSet.destroy()}
    })
}
