import {describe, expect, it, vi} from 'vitest'
import {DataSet, hasDetachedCreateDrafts} from '@spark-appworks/spark-data'
import {HttpClientBase, isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {DataSpaceDesignApi} from '../../../../src/platform-adapters/api/platform/data-space/design/data-space-design-api'

type Model = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
const model: Model = {id: 'MODEL', metaName: 'Orders', name: 'Orders', sourceName: 'PhysicalOrders', sourceId: 'RESOURCE',
  sourceType: 'table', primaryKey: 'id', businessMain: true, raw: {}, fields: [
    {id: 'KEY', modelId: 'MODEL', name: 'rowid', canonicalName: 'id', type: 'string', primaryKey: true,
      description: '', output: true, computed: false, order: 0, orderType: '', raw: {}},
    {id: 'TITLE', modelId: 'MODEL', name: 'title', canonicalName: 'caption', type: 'string', primaryKey: false,
      description: '', output: true, computed: false, order: 0, orderType: '', raw: {}},
    {id: 'STATE', modelId: 'MODEL', name: 'STATE', canonicalName: 'state', type: 'string', primaryKey: false,
      description: '', output: false, computed: false, order: 0, orderType: '', raw: {}},
    {id: 'COMPUTED', modelId: 'MODEL', name: 'computed', canonicalName: 'computed', type: 'string', primaryKey: false,
      description: '', output: false, computed: true, order: 0, orderType: '', raw: {}},
  ]}

class InputHttp extends HttpClientBase {
  readonly queries: RequestConfig[] = []
  readonly saves: RequestConfig[] = []
  allowAdd = true
  childAdd = false
  lateRows: ReadonlyArray<Readonly<Record<string, unknown>>> | undefined
  saveError: Error | undefined
  saveGate?: Promise<void>
  saveStarted?: () => void
  renameAddition = false
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    if (config.url === '/api/DataOperation/GetData') {
      this.queries.push(config)
      return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
        primaryKeyField: 'rowid', allowAdd: this.allowAdd, lingma_sys_key: 'ADD-SIGNED',
        data: {Count: this.lateRows?.length ?? 1, Items: this.lateRows ?? [{id: 'A', caption: 'before', ...(this.childAdd ? {parentId: 'ROOT'} : {}), lingma_sys_key: 'ROW-SIGNED',
          lingma_sys_params: {e: ['caption', 'state', 'parentId'], h: ['state'], c: this.childAdd}}]},
      }}}
    }
    if (config.url !== '/api/DataOperation/BatchTableOperateRequestByCRUD') throw new Error('Unexpected endpoint')
    this.saves.push(config)
    this.saveStarted?.()
    await this.saveGate
    if (this.saveError) throw this.saveError
    const command = Array.isArray(config.data) ? config.data[0] : undefined
    const crud = isRecord(command) ? command['CrudModel'] : undefined
    const rows = isRecord(crud) ? crud['Added'] : undefined
    const changed = isRecord(crud) ? crud['Changed'] : undefined
    if (!Array.isArray(rows) || !Array.isArray(changed)) throw new Error('Missing native batch')
    const accepted = this.renameAddition ? rows.map(row => ({...row, rowid: 'DIFFERENT'})) : rows
    return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200,
      Result: {maplistadd: [{PhysicalOrders: accepted}], maplistedit: [{PhysicalOrders: changed}]}}}
  }
}

function fixture(newRowFields?: readonly string[], child = false) {
  const formal: Model = child ? {...model, raw: {ParentField: 'parent_id', TopValue: 'ROOT'}, fields: [...model.fields,
    {...model.fields[2]!, id: 'PARENT', name: 'parent_id', canonicalName: 'parentId', output: true}]} : model
  const ds = DataSet.fromJson({scenarioId: 'SCENE', tables: {Orders: {
    modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, columns: [
      {name: 'id', type: 'string', isPrimaryKey: true}, {name: 'caption', type: 'string'},
      {name: 'state', type: 'string'}, {name: 'computed', type: 'string', isComputed: true},
      ...(child ? [{name: 'parentId', type: 'string'}] : []),
    ], views: {default: {commitMode: 'staged', queryConfig: {fields: ['id', 'caption', ...(child ? ['parentId'] : [])], cacheType: 'browser'},
      ...(newRowFields === undefined ? {} : {newRowFields})}},
  }}})
  const view = ds.getView('Orders')!, http = new InputHttp()
  http.childAdd = child
  const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'SCOPE', headers: {}})})
  runtime.bindModelView(view, formal)
  return {ds, view, http, runtime}
}

describe('formal new-row inputs separate from query output', () => {
  it.each([
    {identity: 'generated', outcome: 'confirmed'}, {identity: 'explicit', outcome: 'confirmed'},
    {identity: 'generated', outcome: 'confirmed', treeMode: 'child'},
    {identity: 'explicit', outcome: 'confirmed', treeMode: 'parent'},
    {identity: 'generated', outcome: 'parent permission lost'}, {identity: 'explicit', outcome: 'key changed by receipt'},
  ] as const)('reviews a $identity child through readback and a sibling save ($outcome $treeMode)', async options => {
    const {identity, outcome} = options
    const treeMode = 'treeMode' in options ? options.treeMode : undefined
    const {ds, view, http} = fixture(['caption'], true)
    let deliver = (): void => {}
    try {
      if (treeMode) view.queryConfig = {...view.queryConfig, tree: {keyField: 'id', parentField: 'parentId', nodeId: 'ROOT', mode: treeMode}}
      await view.refresh()
      const input = view.queryContext, root = await view.addRow({caption: 'first'})
      if ('success' in root) throw Error('Expected staged root')
      const rootId = view.getPkKey(root)
      if (rootId === undefined) throw Error('Expected root key')
      http.saveGate = new Promise<void>(resolve => {deliver = resolve})
      const started = new Promise<void>(resolve => {http.saveStarted = resolve})
      const writing = Promise.allSettled([ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [rootId]}]})])
      let childId: string | number | undefined
      try {
        await Promise.race([started, writing.then(() => {throw Error('Expected the root save to reach its owner')})])
        await view.editRowById(rootId, {caption: 'after'})
        const child = await view.addChildRow({parentRow: view.rows[0]!, parentField: 'id', childForeignKey: 'parentId', data: {caption: 'child'},
          ...(identity === 'explicit' ? {identity: {field: 'id', value: 'CHILD'}} : {})})
        if ('success' in child) throw Error('Expected staged child')
        childId = view.getPkKey(child)
        view.queryContext = {...input, laterSelection: true}
        view.queryContext = input
      } finally {deliver(); await writing}
      if (childId === undefined) throw Error('Expected child key')
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      http.allowAdd = false
      http.lateRows = [
        {id: 'A', caption: 'before', parentId: 'ROOT', lingma_sys_key: 'FRESH-PARENT',
          lingma_sys_params: {e: ['caption', 'parentId'], c: outcome !== 'parent permission lost'}},
        {id: rootId, caption: 'first', parentId: '', lingma_sys_key: 'FRESH-ROOT', lingma_sys_params: {e: ['caption']}},
      ]
      const result = await view.requestRefresh({defer: false})
      if (outcome === 'parent permission lost') {
        expect(result).toMatchObject({success: false, refreshStatus: 'failed'})
        expect(view.dirtyTracking.isPendingCreate(childId)).toBe(true)
        expect(hasDetachedCreateDrafts(view)).toBe(true)
        expect(http.saves).toHaveLength(1)
        return
      }
      expect(result).toMatchObject({success: true, refreshStatus: 'read'})
      if (treeMode) expect(http.queries.at(-1)?.data).toMatchObject({nodeid: 'ROOT', type: treeMode, keyField: 'rowid', parentField: 'parent_id'})
      expect(view.getEditingPatch(rootId)).toEqual({caption: 'after'})
      expect(view.newRowFieldAccess('caption').write).toBe('denied')
      expect(view.fieldAccess(view.rows.find(row => view.getPkKey(row) === childId)!, 'caption').write).toBe('allowed')
      expect(http.saves).toHaveLength(1)
      expect((await ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [rootId]}]})).success).toBe(true)
      expect(view.dirtyTracking.isPendingCreate(childId)).toBe(true)
      if (outcome === 'key changed by receipt') {
        http.renameAddition = true
        await expect(ds.saveChanges({views: [view]})).rejects.toThrow('SPARK_SAVE_RECEIPT_EXPLICIT_IDENTITY')
        expect(view.hasUnconfirmedSaveFor([childId])).toBe(true)
        expect(view.dirtyTracking.isPendingCreate(childId)).toBe(true)
      } else expect((await ds.saveChanges({views: [view]})).success).toBe(true)
      expect(http.saves).toHaveLength(3)
      expect(http.saves[2]?.data).toEqual([{TableName: 'Orders', CrudModel: {
        Added: [{rowid: childId, title: 'child', parent_id: 'A', lingma_sys_key: 'FRESH-PARENT'}], Changed: [], Deleted: [],
      }}])
    } finally {deliver(); ds.destroy()}
  })

  it.each(['generated', 'explicit'] as const)('keeps the original parent child-add contract with %s identity when root creation is disabled and its input range omits the foreign key', async identity => {
    const {ds, view, http} = fixture(['caption'], true)
    try {
      http.allowAdd = false
      await view.refresh()
      expect(view.newRowFieldAccess('caption').write).toBe('denied')
      const created = await view.addChildRow({parentRow: view.rows[0]!, parentField: 'id', childForeignKey: 'parentId', data: {caption: 'child'},
        ...(identity === 'explicit' ? {identity: {field: 'id', value: 'CHILD'}} : {})})
      if ('success' in created) throw new Error('Expected native staged child')
      expect(view.fieldAccess(created, 'caption').write).toBe('allowed')
      expect(view.fieldAccess(created, 'parentId').write).toBe('denied')
      expect((await ds.saveChanges({views: [view]})).success).toBe(true)
      expect(http.saves[0]?.data).toEqual([{TableName: 'Orders', CrudModel: {
        Added: [{rowid: expect.any(String), title: 'child', parent_id: 'A', lingma_sys_key: 'ROW-SIGNED'}], Changed: [], Deleted: [],
      }}])
    } finally {ds.destroy()}
  })

  it('retains the original child capture and local cancellation when a fresh query finds the child', async () => {
    const {ds, view, http} = fixture(['caption'], true)
    try {
      http.allowAdd = false
      await view.refresh()
      await view.addChildRow({parentRow: view.rows[0]!, parentField: 'id', childForeignKey: 'parentId', data: {caption: 'child'}})
      http.saveError = new Error('lost receipt')
      await expect(ds.saveChanges({views: [view]})).rejects.toThrow()
      expect(view.hasUnconfirmedSave).toBe(true)
      const command = Array.isArray(http.saves[0]?.data) ? http.saves[0]?.data[0] : undefined
      const crud = isRecord(command) ? command['CrudModel'] : undefined
      const row = isRecord(crud) && Array.isArray(crud['Added']) ? crud['Added'][0] : undefined
      if (!isRecord(row) || typeof row['rowid'] !== 'string') throw new Error('Missing original child capture')
      view.discardPendingChanges()
      expect(view.hasUnconfirmedSave).toBe(true)
      http.saveError = undefined
      http.lateRows = [{id: row['rowid'], caption: row['title'], parentId: row['parent_id'],
        lingma_sys_key: 'CHILD-SIGNED', lingma_sys_params: {e: ['caption'], d: true}}]
      const reads = http.queries.length
      await expect(ds.saveChanges({views: [view]})).resolves.toMatchObject({success:true})
      expect(http.queries).toHaveLength(reads + 1)
      const fresh = view.createQueryView('childReadback')
      try {
        await fresh.refresh()
        expect(http.queries).toHaveLength(reads + 2)
        expect(fresh.rows).toMatchObject([{id: row['rowid'], caption: 'child', parentId: 'A'}])
      } finally {fresh.destroy()}
      expect(view.hasUnconfirmedSaveFor([row['rowid']])).toBe(false)
      expect(view.rows.some(child => child['id'] === row['rowid'])).toBe(false)
      expect(http.saves).toHaveLength(1)
      expect(view.dirtyTracking.pendingCreateIds.has(row['rowid'])).toBe(false)
      expect(view.dirtyTracking.pendingDeleteIds.has(row['rowid'])).toBe(false)
    } finally {ds.destroy()}
  })
  it('submits an explicitly declared non-output input through the original DataSet without granting existing-row access', async () => {
    const {ds, view, http} = fixture(['caption', 'state'])
    try {
      await view.refresh()
      expect(view.getColumn('state')).toBeUndefined()
      expect(JSON.stringify(http.queries[0]?.data)).not.toContain('STATE')
      expect(view.fieldAccess(view.rows[0]!, 'state')).toMatchObject({read: 'invisible', write: 'denied'})
      expect(view.newRowFieldAccess('state').write).toBe('allowed')
      const created = await view.addRow({caption: 'new', state: '1'})
      if ('success' in created) throw new Error('Expected native staged creation')
      expect(view.fieldAccess(created, 'state')).toMatchObject({read: 'visible', write: 'allowed'})
      expect((await ds.saveChanges({views: [view]})).success).toBe(true)
      expect(http.saves).toHaveLength(1)
      expect(http.saves[0]?.data).toEqual([{TableName: 'Orders', CrudModel: {
        Added: [{rowid: expect.any(String), title: 'new', STATE: '1', lingma_sys_key: 'ADD-SIGNED'}], Changed: [], Deleted: [],
      }}])
      const saved = view.rows.find(row => row['caption'] === 'new')
      expect(saved).toBeDefined()
      expect(saved).not.toHaveProperty('state')
      expect(view.fieldAccess(saved!, 'state')).toMatchObject({read: 'invisible', write: 'denied'})
    } finally {ds.destroy()}
  })

  it('persists the complete input range and isolates changed ranges from an earlier cached query', async () => {
    const {ds, view, http} = fixture(['caption', 'state'])
    try {
      await view.loadFromServer()
      expect(view.toJson().newRowFields).toEqual(['caption', 'state'])
      view.newRowFields = ['caption']
      expect(view.newRowFieldAccess('state').write).toBe('denied')
      await view.loadFromServer()
      expect(http.queries).toHaveLength(2)
      await expect(view.addRow({caption: 'new', state: '1'})).rejects.toThrow(/NEW_ROW/)
      expect(http.saves).toHaveLength(0)
    } finally {ds.destroy()}
  })

  it('retains the original table-level add refusal even when inputs are configured', async () => {
    const {ds, view, http} = fixture(['caption', 'state'])
    try {
      http.allowAdd = false
      await view.refresh()
      expect(view.newRowFieldAccess('state').write).toBe('denied')
      await expect(view.addRow({caption: 'new', state: '1'})).rejects.toThrow(/NEW_ROW/)
      expect(http.saves).toHaveLength(0)
    } finally {ds.destroy()}
  })

  it('enforces the captured complete range again at the SDK save boundary', async () => {
    const {ds, view, http, runtime} = fixture(['state'])
    const query = vi.spyOn(runtime, 'executeQuery')
    try {
      await view.refresh()
      const first = query.mock.results[0]
      if (!first || first.type !== 'return') throw new Error('Missing original query')
      const context = await first.value
      for (const field of ['caption', 'STATE', 'computed', 'unknown']) {
        const row = context.prepareNewRow({state: '1', [field]: 'outside'})
        expect(() => context.buildSaveRequest({added: [row]})).toThrow('SPARK_MODEL_SAVE_FIELD')
      }
      expect(http.saves).toHaveLength(0)
    } finally {query.mockRestore(); ds.destroy()}
  })

  it.each(['id', 'STATE', 'computed', 'missing'])('rejects an invalid declared input %s without issuing a write', async field => {
    const {ds, view, http} = fixture([field])
    try {
      await view.refresh()
      expect(view.loadingError?.message).toContain('SPARK_NEW_ROW_INPUT')
      expect(view.rows).toEqual([])
      expect(http.saves).toHaveLength(0)
    } finally {ds.destroy()}
  })

  it('preserves pending input and the captured range until native cancellation', async () => {
    const fields = ['caption', 'state'], {ds, view, http} = fixture(fields)
    try {
      fields.pop()
      await view.refresh()
      expect(view.newRowFields).toEqual(['caption', 'state'])
      await view.addRow({caption: 'new', state: '1'})
      expect(() => {view.newRowFields = ['caption']}).toThrow('DATA_VIEW_UNSAVED_CHANGES')
      expect(view.newRowFields).toEqual(['caption', 'state'])
      view.discardPendingChanges()
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(http.saves).toHaveLength(0)
    } finally {ds.destroy()}
  })

  it('keeps the original uncertain submission and prevents replacing its input range', async () => {
    const {ds, view, http} = fixture(['caption', 'state'])
    try {
      await view.refresh()
      await view.addRow({caption: 'new', state: '1'})
      http.saveError = new Error('lost receipt')
      await expect(ds.saveChanges({views: [view]})).rejects.toThrow()
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(() => {view.newRowFields = ['caption']}).toThrow('DATA_VIEW_UNCONFIRMED_SAVE')
      expect(view.newRowFields).toEqual(['caption', 'state'])
      expect(http.saves).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it.each(['blank', 'infinite', 'missing', 'empty', 'duplicate', 'foreign', 'original', 'remapped'])(
    'settles one created order only with a valid supplied identity mapping %s', async mode => {
      const {ds, view, http} = fixture(['caption'])
      try {
        await view.refresh()
        const row = await view.addRow({caption: 'new'})
        if ('success' in row) throw Error('Expected staged row')
        const id = view.getPkKey(row)!
        http.renameAddition = mode === 'remapped'
        const save = ds.saveChanges.bind(ds)
        vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
          const result = await save(options)
          const item = result.data!.viewResults[0]!
          const entry = item.createdIdentities![0]!
          if (mode === 'blank') item.createdIdentities = [{...entry, savedId: '  '}]
          if (mode === 'infinite') item.createdIdentities = [{...entry, savedId: Infinity}]
          if (mode === 'missing') Reflect.deleteProperty(entry, 'savedId')
          if (mode === 'empty') item.createdIdentities = []
          if (mode === 'duplicate') item.createdIdentities = [entry, entry]
          if (mode === 'foreign') item.createdIdentities = [{...entry, submittedId: 'other'}]
          return result
        })
        const pending = ds.saveRecord(view, id)
        if (mode === 'original' || mode === 'remapped') {
          expect((await pending).viewResults[0]?.createdIdentities).toEqual([
            {submittedId: id, savedId: mode === 'original' ? id : 'DIFFERENT'},
          ])
        } else await expect(pending).rejects.toThrow('原记录没有已确认的保存回执')
        expect(http.saves).toHaveLength(1)
        expect(view.dirtyTracking.isPendingCreate(id)).toBe(false)
      } finally {ds.destroy()}
    })
})
