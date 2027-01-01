import { describe, expect, it, vi } from 'vitest'
import { DataSet } from '../../../dataset/dataset'
import type { DataRow, DataSetMetadata, DataColumn } from '../../../types'

type Command = { changes: ReadonlyArray<{ identity: { metaName: string }; changes: { added?: readonly DataRow[]; changed?: readonly DataRow[] } }> }

let sequence = 0
function query(tableName: string, rows: DataRow[], scenarioId = 'SPACE') {
  return {
    rows, total: rows.length,
    assertIdentity(identity: { scenarioId: string; metaName: string }) {
      if (identity.scenarioId !== scenarioId || identity.metaName !== tableName) throw new Error('identity mismatch')
    },
    rowKey: (row: DataRow) => row['id'],
    prepareNewRow: (row: DataRow) => ({ ...row, id: `NEW${++sequence}` }),
    fieldAccess: () => ({ read: 'visible' as const, write: 'allowed' as const,
      component: 'editable' as const, required: false, writeMode: 'editable' as const }),
    readFieldAccess: () => 'visible' as const,
    addActionState: (available?: boolean) => available === false ? 'disabled' as const : 'enabled' as const,
    editActionState: () => 'enabled' as const,
    deleteActionState: (_key: unknown, available?: boolean) => available === false ? 'disabled' as const : 'enabled' as const,
    createChildActionState: () => 'enabled' as const, viewActionState: () => 'enabled' as const,
  }
}

/** 每个表的远端行；filter 读取本次查询上下文，模拟来源按调用参数限定范围。 */
type Source = Readonly<{ rows: DataRow[]; filter?: (row: DataRow, context: Record<string, unknown>) => boolean }>

async function open(tables: DataSetMetadata['tables'], sources: Record<string, Source>, extra?: Partial<DataSetMetadata>) {
  const scenarioId = extra?.scenarioId ?? 'SPACE'
  const dataSet = DataSet.fromJson({ scenarioId, dataSetName: scenarioId, tables, ...extra })
  const save = vi.fn(async (_command: Command): Promise<never> => { throw new Error('owner reached') })
  for (const [tableName, table] of Object.entries(tables)) {
    for (const viewId of Object.keys(table.views ?? {})) {
      dataSet.getView(tableName, viewId)!.bindQueryExecutor({ save, executeQuery: async (_view, params) => {
        const source = sources[tableName] ?? { rows: [] }
        const context = { ...params?.context }
        return query(tableName, source.rows.filter(row => source.filter?.(row, context) ?? true).map(row => ({ ...row })), scenarioId)
      } })
    }
  }
  return { dataSet, save }
}

const id: DataColumn = { name: 'id', type: 'string', isPrimaryKey: true }
const model = (name: string) => ({ modelId: name, modelName: name })

describe('declared save rules', () => {
  it('rejects or normalizes surrounding whitespace and treats blank text as empty', async () => {
    const { dataSet, save } = await open({ Items: { tableName: 'Items', modelBinding: model('Items'), columns: [id,
      { name: 'code', type: 'string', trim: 'reject' }, { name: 'title', type: 'string', required: true, trim: 'normalize' }],
    views: { default: { commitMode: 'staged' } } } }, { Items: { rows: [{ id: '1', code: 'A', title: 'T' }] } })
    try {
      const view = dataSet.getView('Items')!
      await view.loadFromServer()
      view.updateEditingValue('1', 'code', ' A ')
      await expect(dataSet.saveChanges()).rejects.toThrow('Items@default.code')
      view.updateEditingValue('1', 'code', 'B')
      view.updateEditingValue('1', 'title', '   ')
      await expect(dataSet.saveChanges()).rejects.toThrow('Items@default.title')
      view.updateEditingValue('1', 'title', '  New  ')
      await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
      expect(save.mock.calls[0]![0].changes[0]!.changes.changed![0]).toMatchObject({ code: 'B', title: 'New' })
    } finally { dataSet.destroy() }
  })

  it('uses the formal normalized value for every selected row of a complete phase', async () => {
    const {dataSet, save} = await open({Items: {tableName: 'Items', modelBinding: model('Items'), columns: [id,
      {name: 'title', type: 'string', trim: 'normalize'}], views: {default: {commitMode: 'staged'}}}},
    {Items: {rows: [{id: '1', title: 'Before 1'}, {id: '2', title: 'Before 2'}]}})
    try {
      const view = dataSet.getView('Items')!
      await view.refresh()
      view.updateEditingValue('1', 'title', ' One ')
      view.updateEditingValue('2', 'title', ' Two ')
      await expect(dataSet.saveChanges({views: [{tableName: 'Items'}], requireCompletePhase: true})).rejects.toThrow('owner reached')
      expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({changes: [expect.objectContaining({changes: expect.objectContaining({
        changed: [expect.objectContaining({id: '1', title: 'One'}), expect.objectContaining({id: '2', title: 'Two'})],
      })})]}))
    } finally {dataSet.destroy()}
  })

  it('checks uniqueness across retained rows, immutability after creation and the declared field range', async () => {
    const { dataSet, save } = await open({ Items: { tableName: 'Items', modelBinding: model('Items'), columns: [id,
      { name: 'name', type: 'string', unique: true, immutable: true }, { name: 'desc', type: 'string' }, { name: 'secret', type: 'string' }],
    views: { default: { commitMode: 'staged', queryConfig: { fields: ['id', 'name', 'desc'] } } } } },
    { Items: { rows: [{ id: '1', name: 'a', desc: '', secret: '' }, { id: '2', name: 'b', desc: '', secret: '' }] } })
    try {
      const view = dataSet.getView('Items')!
      await view.loadFromServer()
      expect(view.fieldAccess(view.rows.find(row => row['id'] === '1') ?? null, 'name').write).toBe('denied')
      const created = await view.addRow({ name: 'a' })
      expect(view.fieldAccess(created, 'name').write).toBe('allowed')
      await expect(dataSet.saveChanges()).rejects.toThrow('Items@default.name: name 重复：a')
      const rejectedBatch = dataSet.saveJournal.batchId
      view.updateRowById(view.getPkKey(created)!, { name: 'c' })
      await view.editRowById('1', { name: 'z' })
      await expect(dataSet.saveChanges()).rejects.toThrow('创建后不能修改')
      expect(dataSet.saveJournal.batchId).not.toBe(rejectedBatch)
      expect(save).not.toHaveBeenCalled()
      await view.editRowById('1', { name: 'a', secret: 'x' })
      await expect(dataSet.saveChanges()).rejects.toThrow('Items@default.secret: 字段不在当前视图的保存范围内')
      await view.editRowById('1', { secret: '', desc: 'ok' })
      await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
      expect(save).toHaveBeenCalledTimes(1)
    } finally { dataSet.destroy() }
  })

  it('disables deletion of existing rows while still allowing a local draft to be withdrawn', async () => {
    const { dataSet } = await open({ Items: { tableName: 'Items', modelBinding: model('Items'), columns: [id],
      views: { default: { commitMode: 'staged', allowDelete: false } } } }, { Items: { rows: [{ id: '1' }] } })
    try {
      const view = dataSet.getView('Items')!
      await view.loadFromServer()
      expect(view.deleteActionState(view.rows.find(row => row['id'] === '1') ?? null)).toBe('disabled')
      await expect(view.removeRow('1')).rejects.toThrow('DATA_VIEW_DELETE_DISABLED')
      const draft = await view.addRow({})
      await expect(view.removeRow(view.getPkKey(draft)!)).resolves.toBe(true)
      expect(view.toJson().allowDelete).toBe(false)
    } finally { dataSet.destroy() }
  })

  it('validates option references with row context and fills matched option fields before capture', async () => {
    const { dataSet, save } = await open({
      Params: { tableName: 'Params', modelBinding: model('Params'), columns: [id, { name: 'interfaceId', type: 'string', required: true,
        optionsView: { tableName: 'Apis', valueField: 'rowid', fill: { interfaceName: 'Name' } } },
      { name: 'output', type: 'string', optionsView: { tableName: 'Fields', valueField: 'enname', context: { interfaceId: 'interfaceId' } } },
      { name: 'interfaceName', type: 'string' }], views: { default: { commitMode: 'staged' } } },
      Apis: { tableName: 'Apis', modelBinding: model('Apis'), columns: [{ name: 'rowid', type: 'string', isPrimaryKey: true }, { name: 'Name', type: 'string' }], views: { default: {} } },
      Fields: { tableName: 'Fields', modelBinding: model('Fields'), columns: [{ name: 'rowid', type: 'string', isPrimaryKey: true }, { name: 'tblid', type: 'string' }, { name: 'enname', type: 'string' }], views: { default: {} } },
    }, {
      Params: { rows: [] },
      Apis: { rows: [{ rowid: 'A1', Name: 'Api one' }] },
      Fields: { rows: [{ rowid: 'F1', tblid: 'A1', enname: 'token' }], filter: (row, context) => row['tblid'] === context['interfaceId'] },
    })
    try {
      const view = dataSet.getView('Params')!
      await view.loadFromServer()
      const row = await view.addRow({ interfaceId: 'MISSING' })
      const key = view.getPkKey(row)!
      await expect(dataSet.saveChanges()).rejects.toThrow('Params@default.interfaceId: interfaceId 不在当前可选范围内或不唯一')
      view.updateEditingValue(key, 'interfaceId', 'A1')
      view.updateEditingValue(key, 'output', 'absent')
      await expect(dataSet.saveChanges()).rejects.toThrow('Params@default.output')
      view.updateEditingValue(key, 'output', 'token')
      await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
      expect(save.mock.calls[0]![0].changes[0]!.changes.added![0]).toMatchObject({ interfaceId: 'A1', output: 'token', interfaceName: 'Api one' })
    } finally { dataSet.destroy() }
  })

  it('preserves edits made while option fill is awaiting its source', async () => {
    const {dataSet, save} = await open({
      Params: { tableName: 'Params', modelBinding: model('Params'), columns: [id,
        {name: 'source', type: 'string', optionsView: {tableName: 'Apis', valueField: 'id', fill: {title: 'title'}}},
        {name: 'title', type: 'string'}], views: {default: {commitMode: 'staged'}}},
      Apis: { tableName: 'Apis', modelBinding: model('Apis'), columns: [id, {name: 'title', type: 'string'}], views: {default: {}}},
    }, {Params: {rows: [{id: '1', source: '', title: ''}]}})
    try {
      const view = dataSet.getView('Params')!
      await view.refresh()
      let release = () => {}
      let entered = () => {}
      let gating = false
      const started = new Promise<void>(resolve => {entered = resolve})
      const gate = new Promise<void>(resolve => {release = resolve})
      vi.spyOn(dataSet.getView('Apis')!, 'queryOptionRows').mockImplementation(async () => {
        if (gating) { entered(); await gate }
        return [{id: 'A1', title: 'Old title'}, {id: 'A2', title: 'New title'}]
      })
      view.updateEditingValue('1', 'source', 'A1')
      await vi.waitFor(() => expect(view.getEditingRow('1')).toMatchObject({title: 'Old title'}))
      gating = true
      const saving = dataSet.saveChanges()
      const rejected = expect(saving).rejects.toThrow('DATA_VIEW_SAVE_STALE')
      await started
      view.updateEditingValue('1', 'source', 'A2')
      view.updateEditingValue('1', 'title', 'User edit')
      release()
      await rejected
      expect(view.getEditingRow('1')).toMatchObject({source: 'A2', title: 'User edit'})
      expect(save).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

  describe('option fill while editing', () => {
    const fillTables = (): DataSetMetadata['tables'] => ({
      Params: { tableName: 'Params', modelBinding: model('Params'), columns: [id,
        {name: 'source', type: 'string', optionsView: {tableName: 'Apis', valueField: 'id', fill: {title: 'title', kind: 'kind'}}},
        {name: 'title', type: 'string'}, {name: 'kind', type: 'string'}],
      views: {default: {commitMode: 'staged'}}},
      Apis: { tableName: 'Apis', modelBinding: model('Apis'), columns: [id, {name: 'title', type: 'string'}, {name: 'kind', type: 'string'}], views: {default: {}}},
    })
    const apis = {rows: [{id: 'A1', title: 'One', kind: 'table'}, {id: 'A2', title: 'Two', kind: 'view'}]}

    it('stops a multi-field fill when the first write retires the target page', async () => {
      const {dataSet} = await open(fillTables(), {Params: {rows: [{id: '1', source: '', title: '', kind: ''}]}, Apis: apis})
      try {
        const view = dataSet.getView('Params')!
        await view.refresh()
        let current = true
        dataSet.bindFormalQueryGuard(() => {if (!current) throw Error('retired')})
        view.events.on('editingFieldChanged', event => {if (event.field === 'title') current = false})
        view.updateEditingValue('1', 'source', 'A2')
        await vi.waitFor(() => expect(current).toBe(false))
        expect(view.getEditingRow('1')).toMatchObject({title: 'Two', kind: ''})
        view.updateEditingValue('1', 'source', '')
        expect(view.getEditingRow('1')).toMatchObject({title: 'Two', kind: ''})
      } finally {dataSet.destroy()}
    })

    it('fills matched option fields on edit and clears them when the source is cleared', async () => {
      const {dataSet} = await open(fillTables(), {Params: {rows: [{id: '1', source: '', title: '', kind: ''}]}, Apis: apis})
      try {
        const view = dataSet.getView('Params')!
        await view.refresh()
        view.updateEditingValue('1', 'source', 'A2')
        await vi.waitFor(() => expect(view.getEditingRow('1')).toMatchObject({title: 'Two', kind: 'view'}))
        view.updateEditingValue('1', 'source', '')
        await vi.waitFor(() => expect(view.getEditingRow('1')).toMatchObject({title: '', kind: ''}))
      } finally { dataSet.destroy() }
    })

    it('keeps only the latest edit and never overwrites a target edited meanwhile', async () => {
      const {dataSet} = await open(fillTables(), {Params: {rows: [{id: '1', source: '', title: '', kind: ''}]}, Apis: apis})
      try {
        const view = dataSet.getView('Params')!
        await view.refresh()
        const gates: Array<() => void> = []
        vi.spyOn(dataSet.getView('Apis')!, 'queryOptionRows').mockImplementation(async () => {
          await new Promise<void>(resolve => gates.push(resolve))
          return apis.rows
        })
        view.updateEditingValue('1', 'source', 'A1')
        view.updateEditingValue('1', 'source', 'A2')
        view.updateEditingValue('1', 'title', 'Manual')
        await vi.waitFor(() => expect(gates).toHaveLength(2))
        gates[1]!(); gates[0]!()
        await vi.waitFor(() => expect(view.getEditingRow('1')).toMatchObject({kind: 'view'}))
        expect(view.getEditingRow('1')).toMatchObject({source: 'A2', title: 'Manual'})
      } finally { dataSet.destroy() }
    })

    it('waits for pending fills before saving', async () => {
      const {dataSet, save} = await open(fillTables(), {Params: {rows: [{id: '1', source: '', title: '', kind: ''}]}, Apis: apis})
      try {
        const view = dataSet.getView('Params')!
        await view.refresh()
        view.updateEditingValue('1', 'source', 'A1')
        await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
        expect(save.mock.calls[0]![0].changes[0]!.changes.changed![0]).toMatchObject({source: 'A1', title: 'One', kind: 'table'})
      } finally { dataSet.destroy() }
    })

    it.each(['formal fill', 'other row', 'later change', 'edit during fill notification', 'withdrawn', 'last reference'] as const)(
      'guards a complete phase during editing and reference checks (%s)', async mode => {
        const rows = ['1', '2', '3'].map(id => ({id, source: '', title: '', kind: ''}))
        const {dataSet, save} = await open(fillTables(), {Params: {rows}, Apis: apis})
        try {
          const view = dataSet.getView('Params')!
          await view.refresh()
          let release = () => {}, reads = 0
          const gate = new Promise<void>(resolve => {release = resolve})
          vi.spyOn(dataSet.getView('Apis')!, 'queryOptionRows').mockImplementation(async () => {
            await gate
            if (++reads === 3 && mode === 'last reference') view.discardPendingChanges(['2'])
            return apis.rows
          })
          if (mode === 'edit during fill notification') view.events.on('editingFieldChanged', event => {
            if (event.rowId === '1' && event.field === 'title') view.updateEditingValue('2', 'title', 'Listener change')
          })
          view.updateEditingValue('1', 'source', 'A1')
          view.updateEditingValue('2', 'title', 'Captured 2')
          const selection = {views: [{tableName: 'Params', ids: ['1', '2']}], requireCompletePhase: true}
          const prepared = dataSet.prepareSaveJournal(selection)
          const shouldSend = mode === 'formal fill' || mode === 'other row'
          const pending = expect(dataSet.saveChanges(selection)).rejects.toThrow(shouldSend ? 'owner reached' : /原整组|原待派发/)
          if (mode === 'other row') view.updateEditingValue('3', 'title', 'Outside capture')
          if (mode === 'later change') view.updateEditingValue('2', 'title', 'New value')
          if (mode === 'withdrawn') view.discardPendingChanges(['2'])
          release()
          await pending
          expect(dataSet.saveJournal.batchId).toBe(prepared.batchId)
          if (shouldSend) {
            expect(save).toHaveBeenCalledOnce()
            expect(save.mock.calls[0]![0].changes[0]!.changes.changed).toEqual([
              expect.objectContaining({id: '1', source: 'A1', title: 'One', kind: 'table'}),
              expect.objectContaining({id: '2', title: 'Captured 2'}),
            ])
            if (mode === 'other row') expect(view.getEditingRow('3')?.['title']).toBe('Outside capture')
          } else {
            expect(save).not.toHaveBeenCalled()
            expect(dataSet.saveJournal.phases[0]?.dispatched).toBeUndefined()
            if (mode === 'later change') expect(view.getEditingRow('2')?.['title']).toBe('New value')
            if (mode === 'edit during fill notification') expect(view.getEditingRow('2')?.['title']).toBe('Listener change')
          }
        } finally {dataSet.destroy()}
      },
    )

    it('keeps a later row edit outside the batch while awaiting the original row fill', async () => {
      const rows = ['1', '2'].map(id => ({id, source: '', title: '', kind: ''}))
      const {dataSet, save} = await open(fillTables(), {Params: {rows}, Apis: apis})
      try {
        const view = dataSet.getView('Params')!
        await view.refresh()
        let release = () => {}
        const gate = new Promise<void>(resolve => { release = resolve })
        vi.spyOn(dataSet.getView('Apis')!, 'queryOptionRows').mockImplementation(async () => {
          await gate
          return apis.rows
        })
        view.updateEditingValue('1', 'source', 'A1')
        const pending = expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
        view.updateEditingValue('2', 'title', 'Later draft')
        release()
        await pending
        expect(save).toHaveBeenCalledOnce()
        expect(save.mock.calls[0]![0].changes[0]!.changes.changed).toEqual([
          expect.objectContaining({id: '1', source: 'A1', title: 'One', kind: 'table'}),
        ])
        expect(view.getEditingRow('2')?.['title']).toBe('Later draft')
        expect(dataSet.saveJournal.views).toMatchObject([{tableName: 'Params', ids: ['1']}])
      } finally { dataSet.destroy() }
    })
  })

  describe('option sources in a peer DataSet', () => {
    const fields = {rows: [{id: 'F1', modelId: 'M1', name: 'amount'}, {id: 'F2', modelId: 'M2', name: 'code'}],
      filter: (row: DataRow, context: Record<string, unknown>) => context['modelId'] === undefined || row['modelId'] === context['modelId']}
    const openPeer = () => open({Fields: {tableName: 'Fields', modelBinding: model('Fields'),
      columns: [id, {name: 'modelId', type: 'string'}, {name: 'name', type: 'string'}], views: {default: {valueField: 'id', labelField: 'name'}}}},
    {Fields: fields}, {scenarioId: 'PEER'})

    async function peerFill() {
      const {dataSet: peer} = await openPeer()
      const {dataSet, save} = await open({Params: {tableName: 'Params', modelBinding: model('Params'), columns: [id,
        {name: 'fieldId', type: 'string', optionsView: {scope: 'PEER', tableName: 'Fields', valueField: 'id', fill: {fieldName: 'name'}}},
        {name: 'fieldName', type: 'string'}], views: {default: {commitMode: 'staged'}}}},
      {Params: {rows: [{id: '1', fieldId: '', fieldName: ''}]}})
      return {peer, dataSet, save}
    }

    it.each(['source', 'target'])('ignores a peer fill after the %s retires', async mode => {
      const {peer, dataSet} = await peerFill()
      try {
        dataSet.bindPeerDataSets(id => id === 'PEER' ? peer : undefined)
        const view = dataSet.getView('Params')!, options = peer.getView('Fields')!
        await view.refresh()
        let current = true
        const guarded = mode === 'target' ? dataSet : peer
        guarded.bindFormalQueryGuard(() => {if (!current) throw Error('retired')})
        const query = options.queryOptionRows.bind(options)
        vi.spyOn(options, 'queryOptionRows').mockImplementation(async input => {
          const rows = await query(input)
          current = false
          return rows
        })
        view.updateEditingValue('1', 'fieldId', 'F2')
        await vi.waitFor(() => expect(current).toBe(false))
        expect(view.getEditingRow('1')).toMatchObject({fieldId: 'F2', fieldName: ''})
      } finally {dataSet.destroy(); peer.destroy()}
    })

    it('fills and validates a scoped column option source through the bound peer and fails while the peer is absent', async () => {
      const {peer, dataSet, save} = await peerFill()
      try {
        const view = dataSet.getView('Params')!
        await view.refresh()
        expect(() => dataSet.resolveOptionView({scope: 'PEER', tableName: 'Fields'})).toThrow('OPTION_SOURCE_SCOPE')
        expect(() => dataSet.resolveOptionView({scope: 'SPACE', tableName: 'Params'})).toThrow('OPTION_SOURCE_SCOPE')
        dataSet.bindPeerDataSets(scenarioId => scenarioId === 'PEER' ? peer : undefined)
        view.updateEditingValue('1', 'fieldId', 'F2')
        await vi.waitFor(() => expect(view.getEditingRow('1')).toMatchObject({fieldName: 'code'}))
        view.updateEditingValue('1', 'fieldId', 'MISSING')
        await expect(dataSet.saveChanges()).rejects.toThrow('不在当前可选范围内或不唯一')
        view.updateEditingValue('1', 'fieldId', 'F1')
        await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
        expect(save.mock.calls[0]![0].changes[0]!.changes.changed![0]).toMatchObject({fieldId: 'F1', fieldName: 'amount'})
      } finally { dataSet.destroy(); peer.destroy() }
    })

    async function peerCascade() {
      const {dataSet: peer} = await openPeer()
      const {dataSet} = await open({Params: {tableName: 'Params', modelBinding: model('Params'),
        columns: [id, {name: 'modelId', type: 'string'}, {name: 'fieldId', type: 'string'}], views: {default: {commitMode: 'staged'}}}},
      {Params: {rows: [{id: '1', modelId: 'M1', fieldId: 'F1'}]}}, {viewCascades: [{kind: 'field', cascadeId: 'model-field', tableName: 'Params', viewId: 'default',
        valueFormat: 'native', targetField: 'fieldId', parents: [{tableName: 'Params', viewId: 'default', field: 'modelId', parameter: 'modelId'}],
        optionsView: {scope: 'PEER', tableName: 'Fields', viewId: 'default'}, valuePolicy: {mode: 'retain-valid', clearValue: ''}}]})
      return {peer, dataSet}
    }

    it.each(['source', 'target', 'cached'])('rejects a retired %s during peer field cascade', async mode => {
      const {peer, dataSet} = await peerCascade()
      try {
        dataSet.bindPeerDataSets(id => id === 'PEER' ? peer : undefined)
        const view = dataSet.getView('Params')!, options = peer.getView('Fields')!
        await view.refresh()
        const address = {tableName: 'Params', viewId: 'default', field: 'fieldId'}
        let current = true
        const guarded = mode === 'target' ? dataSet : peer
        guarded.bindFormalQueryGuard(() => {if (!current) throw Error('retired')})
        if (mode === 'cached') {
          expect((await dataSet.refreshFieldCascade(address)).status).toBe('ready')
          current = false
        } else {
          const query = options.queryOptionRows.bind(options)
          vi.spyOn(options, 'queryOptionRows').mockImplementation(async input => {
            const rows = await query(input)
            current = false
            return rows
          })
          view.updateEditingValue('1', 'modelId', 'M2')
          await vi.waitFor(() => expect(current).toBe(false))
        }
        expect(view.getEditingRow('1')?.['fieldId'] ?? view.rows[0]?.['fieldId']).toBe('F1')
        expect(dataSet.getFieldCascadeState(address)).toMatchObject({status: 'error', options: [], error: 'retired'})
      } finally {dataSet.destroy(); peer.destroy()}
    })

    it('runs a field cascade whose options view belongs to the peer DataSet', async () => {
      const {peer, dataSet} = await peerCascade()
      try {
        dataSet.bindPeerDataSets(scenarioId => scenarioId === 'PEER' ? peer : undefined)
        const view = dataSet.getView('Params')!
        await view.refresh()
        const address = {tableName: 'Params', viewId: 'default', field: 'fieldId'}
        await expect(dataSet.refreshFieldCascade(address)).resolves.toMatchObject({status: 'ready', valueStatus: 'valid'})
        view.updateEditingValue('1', 'modelId', 'M2')
        await vi.waitFor(() => expect(view.getEditingRow('1')).toMatchObject({fieldId: ''}))
        expect(dataSet.getFieldCascadeState(address).options.map(row => row['id'])).toEqual(['F2'])
      } finally { dataSet.destroy(); peer.destroy() }
    })
  })

  it('applies view-level option sources per view, including a named option catalog', async () => {
    const {dataSet, save} = await open({
      Maps: {tableName: 'Maps', modelBinding: model('Maps'), columns: [id, {name: 'kind', type: 'string'},
        {name: 'sourceId', type: 'string', required: true}, {name: 'sourceName', type: 'string'}],
      views: {
        default: {},
        model: {commitMode: 'staged', filterExpression: {field: 'kind', operator: 'eq', value: 'model'},
          fieldOptions: {sourceId: {tableName: 'Fields', valueField: 'id', fill: {sourceName: 'name'}}}},
        contract: {commitMode: 'staged', filterExpression: {field: 'kind', operator: 'eq', value: 'contract'},
          fieldOptions: {sourceId: {tableName: 'ContractField', valueField: 'value', fill: {sourceName: 'name'}}}},
      }},
      Fields: {tableName: 'Fields', modelBinding: model('Fields'), columns: [id, {name: 'name', type: 'string'}], views: {default: {}}},
    }, {Maps: {rows: [{id: '1', kind: 'model', sourceId: '', sourceName: ''}, {id: '2', kind: 'contract', sourceId: '', sourceName: ''}]},
      Fields: {rows: [{id: 'F1', name: 'amount'}]}})
    const {DataViewOptionCatalog} = await import('../../../query/data-view-option-catalog')
    const catalog = new DataViewOptionCatalog(dataSet, {tableName: 'ContractField', fields: ['name']})
    try {
      expect(() => new DataViewOptionCatalog(dataSet, {tableName: 'ContractField'})).toThrow('选项目录表已存在')
      expect(() => catalog.replace([{value: 'status', label: '状态', extra: 'x'}])).toThrow('声明的文本字段')
      catalog.replace([{value: 'status', label: '任务状态', name: 'taskStatus'}])
      await expect(catalog.view.queryOptionRows({fields: ['value', 'name']})).resolves.toEqual([{value: 'status', name: 'taskStatus'}])
      const byModel = dataSet.getView('Maps', 'model')!, byContract = dataSet.getView('Maps', 'contract')!
      await byModel.refresh(); await byContract.refresh()
      expect(byModel.columns.find(column => column.name === 'sourceId')?.optionsView?.tableName).toBe('Fields')
      expect(byContract.columns.find(column => column.name === 'sourceId')?.optionsView?.tableName).toBe('ContractField')
      expect(byModel.toJson().fieldOptions).toEqual({sourceId: {tableName: 'Fields', valueField: 'id', fill: {sourceName: 'name'}}})
      byModel.updateEditingValue('1', 'sourceId', 'F1')
      byContract.updateEditingValue('2', 'sourceId', 'status')
      await vi.waitFor(() => {
        expect(byModel.getEditingRow('1')).toMatchObject({sourceName: 'amount'})
        expect(byContract.getEditingRow('2')).toMatchObject({sourceName: 'taskStatus'})
      })
      byContract.updateEditingValue('2', 'sourceId', 'F1')
      await expect(dataSet.saveChanges()).rejects.toThrow('Maps@contract.sourceId')
      byContract.updateEditingValue('2', 'sourceId', 'status')
      await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
      const changed = save.mock.calls.flatMap(call => call[0].changes.flatMap(change => change.changes.changed ?? []))
      expect(changed).toEqual(expect.arrayContaining([expect.objectContaining({sourceId: 'status', sourceName: 'taskStatus'})]))
    } finally { catalog.dispose(); dataSet.destroy() }
  })

  it('rechecks an earlier prepared view when a later view awaits options', async () => {
    const params = (name: string) => ({tableName: name, modelBinding: model(name), columns: [id,
      {name: 'source', type: 'string' as const, optionsView: {tableName: `${name}Options`, valueField: 'id', fill: {title: 'title'}}},
      {name: 'title', type: 'string' as const}], views: {default: {commitMode: 'staged' as const}}})
    const options = (name: string) => ({tableName: name, modelBinding: model(name), columns: [id, {name: 'title', type: 'string' as const}], views: {default: {}}})
    const {dataSet, save} = await open({A: params('A'), B: params('B'), AOptions: options('AOptions'), BOptions: options('BOptions')},
      {A: {rows: [{id: '1', source: '', title: ''}]}, B: {rows: [{id: '2', source: '', title: ''}]}})
    try {
      const first = dataSet.getView('A')!, second = dataSet.getView('B')!
      await first.refresh(); await second.refresh()
      const rows = [{id: 'A1', title: 'Old title'}, {id: 'A2', title: 'New title'}]
      vi.spyOn(dataSet.getView('AOptions')!, 'queryOptionRows').mockResolvedValue(rows)
      let release = () => {}, entered = () => {}, gating = false
      const started = new Promise<void>(resolve => {entered = resolve})
      const gate = new Promise<void>(resolve => {release = resolve})
      vi.spyOn(dataSet.getView('BOptions')!, 'queryOptionRows').mockImplementation(async () => {if (gating) {entered(); await gate}; return rows})
      first.updateEditingValue('1', 'source', 'A1'); second.updateEditingValue('2', 'source', 'A1')
      await vi.waitFor(() => expect(second.getEditingRow('2')).toMatchObject({title: 'Old title'}))
      gating = true
      const rejected = expect(dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_STALE')
      await started
      first.updateEditingValue('1', 'source', 'A2')
      first.updateEditingValue('1', 'title', 'User edit')
      release()
      await rejected
      expect(first.getEditingRow('1')).toMatchObject({source: 'A2', title: 'User edit'})
      expect(save).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

  it('validates value functions against declared candidate sources', async () => {
    const { dataSet, save } = await open({
      Headers: { tableName: 'Headers', modelBinding: model('Headers'), columns: [id,
        { name: 'value', type: 'string', valueFunction: { format: 'text', capabilities: ['huoshan'],
          sources: { apiPublicParams: { tableName: 'Publics', valueField: 'paramName', labelField: 'desc' } } } },
        { name: 'body', type: 'string', valueFunction: { format: 'json-object' } }],
      views: { default: { commitMode: 'staged' } } },
      Publics: { tableName: 'Publics', modelBinding: model('Publics'), columns: [{ name: 'rowid', type: 'string', isPrimaryKey: true },
        { name: 'paramName', type: 'string' }, { name: 'desc', type: 'string' }], views: { default: {} } },
    }, { Headers: { rows: [{ id: '1', value: 'plain', body: '' }] }, Publics: { rows: [{ rowid: 'P', paramName: 'token', desc: 'Token' }] } })
    try {
      const view = dataSet.getView('Headers')!
      await view.loadFromServer()
      view.updateEditingValue('1', 'body', '[1]')
      await expect(dataSet.saveChanges()).rejects.toThrow('Headers@default.body: 须为JSON对象')
      view.updateEditingValue('1', 'body', '{"a":"b"}')
      view.updateEditingValue('1', 'value', JSON.stringify({ Type: 'GetApiPublicParam', ParamName: 'other' }))
      await expect(dataSet.saveChanges()).rejects.toThrow('Headers@default.value')
      view.updateEditingValue('1', 'value', 'just text')
      await expect(dataSet.saveChanges()).rejects.toThrow('owner reached')
      expect(save).toHaveBeenCalledTimes(1)
    } finally { dataSet.destroy() }
  })
})

describe('declared view operations', () => {
  const tables: DataSetMetadata['tables'] = {
    Apis: { tableName: 'Apis', modelBinding: model('Apis'), columns: [id, { name: 'ProviderID', type: 'string' }, { name: 'Name', type: 'string' }],
      views: { default: { commitMode: 'staged' as const, lockCurrentWhilePending: true, queryContext: { providerId: 'P1' },
        filterExpression: { field: 'ProviderID', operator: 'eq' as const, value: { Type: 'GetInputParam', ParamName: 'providerId' } } } } },
    Params: { tableName: 'Params', modelBinding: model('Params'), columns: [id, { name: 'pid', type: 'string' }, { name: 'parname', type: 'string' }],
      views: { default: { commitMode: 'staged' as const } } },
  }
  const sources: Record<string, Source> = {
    Apis: { rows: [{ id: 'A1', ProviderID: 'P1', Name: 'one' }, { id: 'A2', ProviderID: 'P1', Name: 'two' }] },
    Params: { rows: [{ id: 'X', pid: 'A1', parname: 'x' }] },
  }
  const cascades = [{ kind: 'query' as const, cascadeId: 'apis-params', parentTable: 'Apis', parentViewId: 'default',
    childTable: 'Params', childViewId: 'default', filterBindings: [{ targetField: 'pid' }], autoLoad: false }]

  it('fills ownership from the view scope and gates child additions while the parent is a local draft', async () => {
    const { dataSet } = await open(tables, sources, { viewCascades: cascades })
    try {
      const apis = dataSet.getView('Apis')!, params = dataSet.getView('Params')!
      await apis.loadFromServer(); await params.loadFromServer()
      expect(apis.selectionExplicit).toBe(false)
      apis.setCurrentRowById('A1'); apis.setSelectedRows([apis.rows.find(row => row['id'] === 'A1')!])
      expect(params.rows).toEqual([])
      await expect(params.addRow({})).rejects.toThrow('DATA_VIEW_NEW_ROW_OWNER')
      await params.refresh()
      expect(params.rows.map(row => row['id'])).toEqual(['X'])
      expect((await params.addRow({}))).toMatchObject({ pid: 'A1' })
      params.discardPendingChanges()
      const draft = await apis.addRow({})
      expect(draft).toMatchObject({ ProviderID: 'P1' })
      apis.setCurrentRow(draft); apis.setSelectedRows([draft])
      expect(params.rows).toEqual([])
      expect(params.addActionState()).toBe('hidden')
      expect(params.newRowFieldAccess('parname').write).toBe('denied')
      await expect(params.addRow({})).rejects.toThrow('DATA_VIEW_ADD_PARENT_PENDING')
      await params.refresh()
      expect(params.addActionState()).toBe('disabled')
      expect(params.newRowFieldAccess('parname').write).toBe('denied')
      await expect(params.addRow({})).rejects.toThrow('DATA_VIEW_ADD_PARENT_PENDING')
    } finally { dataSet.destroy() }
  })

  it('loads no child rows and grants no add permission while the parent has no selection', async () => {
    const reads = vi.fn(() => true)
    const { dataSet } = await open(tables, { ...sources, Params: { rows: sources['Params']!.rows, filter: reads } }, { viewCascades: cascades })
    try {
      const apis = dataSet.getView('Apis')!, params = dataSet.getView('Params')!
      await apis.loadFromServer()
      apis.setSelectedRows([])
      await params.refresh()
      expect(reads).not.toHaveBeenCalled()
      expect(params.rows).toEqual([])
      expect(params.addActionState()).toBe('hidden')
      apis.setSelectedRows([apis.rows.find(row => row['id'] === 'A1')!])
      await params.refresh()
      expect(params.rows.map(row => row['id'])).toEqual(['X'])
    } finally { dataSet.destroy() }
  })

  it('locks the current row while the view or its query children are pending and reloads after discarding', async () => {
    const { dataSet } = await open(tables, sources, { viewCascades: cascades })
    try {
      const apis = dataSet.getView('Apis')!, params = dataSet.getView('Params')!
      await apis.loadFromServer(); await params.loadFromServer()
      apis.setCurrentRowById('A1')
      params.updateEditingValue('X', 'parname', 'changed')
      expect(() => apis.setCurrentRowById('A2')).toThrow('DATA_VIEW_SELECTION_LOCKED')
      expect(apis.currentRow?.['id']).toBe('A1')
      await dataSet.discardAndReload({ views: [{ tableName: 'Params', viewId: 'default' }] })
      expect(params.hasEditingChanges()).toBe(false)
      apis.setCurrentRowById('A2')
      expect(apis.currentRow?.['id']).toBe('A2')
      await apis.editRowById('A2', { Name: 'renamed' })
      await apis.discardAndReload()
      expect(apis.rows.find(row => row['id'] === 'A2')?.['Name']).toBe('two')
    } finally { dataSet.destroy() }
  })
})
