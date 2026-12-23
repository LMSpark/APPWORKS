import {afterEach, describe, expect, it, vi} from 'vitest'
import {dataSpacePageFixture} from '../data-space-page.fixture'
import {fixtures, source, field, prepared, setup} from './data-space-model-source-edit.fixtures'

afterEach(() => {vi.restoreAllMocks(); fixtures.splice(0).forEach(f => f.dispose())})

describe('explicit source field contract synchronization', () => {
  async function contractSync(type: 'table' | 'databaseView' = 'databaseView', originalType = 'varchar',
    options: Omit<NonNullable<Parameters<typeof dataSpacePageFixture>[0]>, 'fixturePrimaryKey'> = {}) {
    const result = await setup({formalProjection: type === 'table' ? {kind:'source',name:'code'} : {kind:'model'}, overviewOnly: true, deferDefinition: true,
      // 表同步使用来源中的新主键，视图仍取正式模型自己的声明。
      editableFieldProperties: ['FieldType', 'IsPKey', 'IsOutput'],
      sourceFields: [{...field, FieldType: originalType, rowid: 'F1', dataModelId: 'M1'},
        {...field, rowid: 'F2', dataModelId: 'M1', Name: 'code', AsName: 'businessCode', IsPKey: 0, IsOutput: 0}],
      businessRows: {Orders: [{rowid: 'OLD', businessCode: 41}]}, ...options})
    const {f, session, owner, reader} = result
    owner.discard(); f.setModelValues({Type: type === 'table' ? '数据库表' : '数据库视图', PrimaryKeyFields: 'rowid'})
    await session.metadataDataSet.getView('Base_DataModel')!.loadFromServer()
    const bound = {...source, type, id: 'CURRENT', name: 'OrderSource', dbid: 'DB', databaseName: 'old-database'}
    reader.query.mockResolvedValue({rows: [bound], total: 1})
    reader.prepare.mockResolvedValue({...prepared, source: bound, model: {...prepared.model, Type: type === 'table' ? '数据库表' : '数据库视图', MetaName: bound.name, DbId: bound.dbid, DbName: bound.databaseName},
      fields: [{...field, IsPKey: 0}, {...field, Name: 'code', FieldType: 'int'}]})
    await owner.previewBoundSource()
    return result
  }

  it.each(['table', 'databaseView'] as const)('requires explicit confirmation and saves the final %s key and type through the original batch before independent reopening', async type => {
    const {f, session, owner, writes} = await contractSync(type)
    await expect(owner.save()).rejects.toThrow('主键合同')
    owner.confirmFieldContract({fieldId: 'F1', accepted: true})
    await expect(owner.save()).rejects.toThrow('主键合同')
    owner.confirmFieldContract({fieldId: 'F2', accepted: true})
    expect(owner.getState().preview?.problems).toEqual([])
    expect(owner.getState().preview?.modelChanges).toContainEqual({property: 'PrimaryKeyFields', before: 'rowid', after: 'code'})
    await expect(owner.save()).resolves.toBe('M1')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    session.dispose()
    const reopened = await f.open('A', {deferDefinition: true})
    const fields = await reopened.loadModelFields('M1')
    expect(fields.rows).toContainEqual(expect.objectContaining({rowid: 'F1', IsPKey: 0}))
    expect(fields.rows).toContainEqual(expect.objectContaining({rowid: 'F2', Name: 'code', AsName: 'businessCode', FieldType: 'int', IsPKey: 1, IsOutput: 1}))
    await reopened.loadDefinition()
    const view = reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(view.primaryKey).toBe('businessCode')
    expect(view.columns.find(column => column.name === 'businessCode')?.type).toBe('int')
    expect((await view.loadFromServer()).success).toBe(true)
    expect(view.rows[0]?.['businessCode']).toBe(41)
  })

  it('drops contract choices on cancellation and rechecks the exact source before dispatch', async () => {
    const {owner, reader, writes} = await contractSync()
    owner.confirmFieldContract({fieldId: 'F1', accepted: true}); owner.confirmFieldContract({fieldId: 'F2', accepted: true})
    owner.discard(); await owner.previewBoundSource()
    expect(owner.getState().preview?.contractChanges.every(change => !change.accepted)).toBe(true)
    expect(writes()).toHaveLength(0)
    owner.confirmFieldContract({fieldId: 'F1', accepted: true}); owner.confirmFieldContract({fieldId: 'F2', accepted: true})
    const changed = structuredClone(await reader.prepare.mock.results.at(-1)!.value)
    changed.fields[1]!.FieldType = 'decimal'; reader.prepare.mockResolvedValue(changed)
    await expect(owner.save()).rejects.toThrow('来源或元数据已变化')
    expect(writes()).toHaveLength(0)
  })

  it('rechecks write permission after confirmation without widening the original guard', async () => {
    const {f, owner, writes} = await contractSync()
    owner.confirmFieldContract({fieldId: 'F1', accepted: true}); owner.confirmFieldContract({fieldId: 'F2', accepted: true})
    f.denySourceWrite()
    await expect(owner.save()).rejects.toThrow('不允许修改')
    expect(writes()).toHaveLength(0)
  })

  it('keeps a lost migration receipt pending without replaying the batch', async () => {
    const {f, owner, writes} = await contractSync()
    owner.confirmFieldContract({fieldId: 'F1', accepted: true}); owner.confirmFieldContract({fieldId: 'F2', accepted: true})
    f.loseNextResponse(); await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
    expect(owner.getState().status).toBe('idle')
    expect(writes()).toHaveLength(1)
  })

  it.each(['duplicate-key', 'ambiguous-declaration'] as const)('keeps %s contract changes blocked after confirmation', async kind => {
    const {f, session, owner, reader, writes} = await contractSync()
    owner.discard()
    const changed = structuredClone(await reader.prepare.mock.results.at(-1)!.value)
    if (kind === 'duplicate-key') changed.fields[0]!.IsPKey = 1
    if (kind === 'ambiguous-declaration') {
      f.setModelValues({PrimaryKeyFields: 'unknownKey'})
      await session.metadataDataSet.getView('Base_DataModel')!.loadFromServer()
    }
    reader.prepare.mockResolvedValue(changed); await owner.previewBoundSource()
    for (const change of owner.getState().preview!.contractChanges) owner.confirmFieldContract({fieldId: change.id, accepted: true})
    await expect(owner.save()).rejects.toThrow('主键')
    expect(writes()).toHaveLength(0)
  })

  async function newPrimarySync(removeOld: boolean, type: 'table' | 'databaseView' = 'databaseView') {
    const result = await contractSync(type, 'varchar', {allowFieldAdd: true, allowDelete: true,
      formalProjection: type === 'table' ? {kind:'source',name:'newKey'} : {kind:'model'},
      businessRows: {Orders: [{rowid: 'OLD', newKey: 73}]}})
    const {owner, reader} = result
    owner.discard()
    const next = structuredClone(await reader.prepare.mock.results.at(-1)!.value)
    next.fields = [...removeOld ? [] : [{...field, IsPKey: 0}], {...field, Name: 'code', IsPKey: 0, IsOutput: 0},
      {...field, Name: 'newKey', FieldType: 'int', IsOutput: 0}]
    reader.prepare.mockResolvedValue(next)
    await owner.previewBoundSource()
    for (const change of owner.getState().preview!.contractChanges) owner.confirmFieldContract({fieldId: change.id, accepted: true})
    return result
  }

  it.each(['table', 'databaseView'].flatMap(type => [false, true].map(removeOld => ({type: type as 'table' | 'databaseView', removeOld}))))('adds a new source primary identity in the original batch and reopens it ($type/removeOld=$removeOld)', async ({type, removeOld}) => {
    const {f, session, owner, writes} = await newPrimarySync(removeOld, type)
    expect(owner.getState().preview?.problems).toEqual([])
    expect(owner.getState().preview?.modelChanges).toContainEqual({property: 'PrimaryKeyFields', before: 'rowid', after: 'newKey'})
    expect(writes()).toHaveLength(0)
    await expect(owner.save()).resolves.toBe('M1')
    expect(writes()).toHaveLength(1)
    const row = f.created.get('Base_DataModel_Field')?.find(item => item['Name'] === 'newKey')
    expect(row).toMatchObject({dataModelId: 'M1', Name: 'newKey', IsPKey: 1, IsOutput: 1})
    expect(row?.['rowid']).toEqual(expect.any(String)); expect(row?.['rowid']).not.toMatch(/^new:/)
    expect(f.modelRow()).toMatchObject({PrimaryKeyFields: 'newKey'})
    session.dispose()
    const reopened = await f.open('A', {deferDefinition: true}); await reopened.loadDefinition()
    const view = reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(view.primaryKey).toBe('newKey')
    expect(view.columns.some(column => column.name === 'rowid')).toBe(!removeOld)
    expect((await view.loadFromServer()).success).toBe(true); expect(view.rows[0]?.['newKey']).toBe(73)
    expect(f.stored.get('A')).not.toContain('new:')
  })

  it.each([false, true])('keeps an unknown new primary batch pending without repeating additions or deletions (removeOld=%s)', async removeOld => {
    const {f, owner, writes} = await newPrimarySync(removeOld)
    f.loseNextResponse(); await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
    expect(owner.getState().status).toBe('idle')
    expect(writes()).toHaveLength(1)
    expect(f.created.get('Base_DataModel_Field')?.filter(row => row['Name'] === 'newKey')).toHaveLength(1)
  })

  it('cancels new primary synchronization without allocating or saving formal fields', async () => {
    const {f, session, owner, writes} = await newPrimarySync(true)
    owner.discard()
    expect(owner.getState().pending).toBe(false)
    expect(writes()).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    expect(f.created.get('Base_DataModel_Field') ?? []).toHaveLength(0)
    expect(['Base_DataModel', 'Base_DataModel_Field', 'Base_DataModel_Relation'].some(name => session.metadataDataSet.getTable(name)!.viewList.some(view => view.dirtyTracking.hasPendingChanges()))).toBe(false)
  })

  it.each(['newKey', 'unknownKey'])('recovers a model with no fields while preserving its explicit key declaration %s', async declared => {
    const {f, session, owner, reader, writes} = await setup({formalProjection: {kind:'model'}, overviewOnly: true, deferDefinition: true,
      allowFieldAdd: true, sourceFields: []})
    owner.discard(); f.setModelValues({Type: '数据库视图', PrimaryKeyFields: declared})
    await session.metadataDataSet.getView('Base_DataModel')!.loadFromServer()
    const bound = {...source, type: 'databaseView' as const, name: 'OrderSource', dbid: 'DB', databaseName: 'old-database'}
    reader.query.mockResolvedValue({rows: [bound], total: 1})
    reader.prepare.mockResolvedValue({...prepared, source: bound, model: {...prepared.model, Type: '数据库视图', MetaName: bound.name, DbId: bound.dbid},
      fields: [{...field, Name: 'newKey', IsOutput: 0}]})
    await owner.previewBoundSource()
    if (declared === 'unknownKey') {
      await expect(owner.save()).rejects.toThrow('主键')
      expect(writes()).toHaveLength(0)
    } else {
      await expect(owner.save()).resolves.toBe('M1'); expect(writes()).toHaveLength(1)
      expect(f.created.get('Base_DataModel_Field')).toContainEqual(expect.objectContaining({Name: 'newKey', IsPKey: 1, IsOutput: 1}))
    }
    expect(f.modelRow()).toMatchObject({PrimaryKeyFields: declared})
  })

  it('rechecks new primary field creation permission before dispatch', async () => {
    const {f, owner, writes} = await newPrimarySync(true)
    f.denyFieldAdd()
    await expect(owner.save()).rejects.toThrow('不允许新增字段')
    expect(writes()).toHaveLength(0); expect(f.created.get('Base_DataModel_Field') ?? []).toHaveLength(0)
  })

  it('does not treat replacing the primary declaration as permission to delete a tree field reference', async () => {
    const {f, session, owner, writes} = await newPrimarySync(true)
    owner.discard(); f.setModelValues({parentField: 'rowid'})
    await session.metadataDataSet.getView('Base_DataModel')!.loadFromServer()
    await owner.previewBoundSource()
    await expect(owner.save()).rejects.toThrow('parentField')
    expect(f.modelRow()).toMatchObject({PrimaryKeyFields: 'rowid'}); expect(writes()).toHaveLength(0)
  })

  it('preserves named-view tree references to the removed primary and refuses implicit field removal', async () => {
    const {f, session, owner, writes} = await newPrimarySync(true)
    owner.discard(); session.dispose()
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.OrdersAlias.views.shared.treeConfig = {idField: 'rowid', parentIdField: 'rowid'}
    const text = JSON.stringify(config); f.stored.set('A', text)
    const reopened = await f.open('A', {deferDefinition: true}), edit = reopened.getModelSourceEdit('M1')
    await edit.previewBoundSource()
    await expect(edit.save()).rejects.toThrow('treeConfig.idField 不是当前正式输出字段')
    expect(f.stored.get('A')).toBe(text); expect(writes()).toHaveLength(0)
  })

  it('recovers the fixed projection phase without allocating the newly saved primary field again', async () => {
    const {f, session, owner, writes} = await newPrimarySync(false)
    owner.discard(); session.dispose()
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.OrdersAlias.views.shared.fieldProjection = [{fieldId: 'F1', source: 'resource', resourceFieldId: 'F1', resourceField: 'rowid', viewField: 'rowid', type: 'varchar',
      label: 'ID', output: true, primaryKey: true, expression: '', value: '', valueFunction: '', group: 0, distinct: false, sortOrder: 0, sortDirection: null}]
    f.stored.set('A', JSON.stringify(config))
    const reopened = await f.open('A', {deferDefinition: true}), edit = reopened.getModelSourceEdit('M1')
    await edit.previewBoundSource(); edit.confirmFieldContract({fieldId: 'F1', accepted: true})
    f.loseNextFileResponse(); await expect(edit.save()).rejects.toThrow()
    expect(edit.getState().status).toBe('configuration')
    expect(await edit.verify()).toEqual({confirmed: true, modelId: 'M1'})
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    const added = f.created.get('Base_DataModel_Field')?.filter(row => row['Name'] === 'newKey')
    expect(added).toHaveLength(1); expect(added?.[0]?.['rowid']).not.toMatch(/^new:/)
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.views.shared.fieldProjection[0]).toMatchObject({fieldId: 'F1', primaryKey: false})
    reopened.dispose()
    const fresh = await f.open('A', {deferDefinition: true}); await fresh.loadDefinition()
    const view = fresh.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(view.primaryKey).toBe('newKey'); expect((await view.loadFromServer()).success).toBe(true)
    expect(view.rows[0]?.['newKey']).toBe(73)
  })

  async function projectedSync(nextType = 'int', viewFieldId = 'F1') {
    const originalType = nextType === '' ? '' : 'varchar'
    const result = await contractSync('databaseView', originalType), {f, owner, session, reader} = result
    owner.discard(); session.dispose()
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.OrdersAlias.views.shared.fieldProjection = [{fieldId: viewFieldId, source: 'resource', resourceFieldId: 'F1', resourceField: 'rowid', viewField: 'rowid', type: originalType || 'string',
      label: 'ID', output: true, primaryKey: true, expression: '', value: '', valueFunction: '', group: 0, distinct: false, sortOrder: 0, sortDirection: null}]
    config.tables.OrdersAlias.views.shared.pageSize = 7
    f.stored.set('A', JSON.stringify(config))
    const next = structuredClone(await reader.prepare.mock.results.at(-1)!.value)
    next.fields[0]!.FieldType = nextType; reader.prepare.mockResolvedValue(next)
    const reopened = await f.open('A', {deferDefinition: true}), edit = reopened.getModelSourceEdit('M1')
    await edit.previewBoundSource(); edit.confirmFieldContract({fieldId: 'F1', accepted: true}); edit.confirmFieldContract({fieldId: 'F2', accepted: true})
    return {...result, session: reopened, owner: edit, config}
  }

  function acceptCurrentSourceContracts(owner: Awaited<ReturnType<typeof contractSync>>['owner']) {
    for (const change of owner.getState().preview?.contractChanges ?? []) owner.confirmFieldContract({fieldId: change.id, accepted: true})
  }

  it('keeps unchanged captured selectors pending when the original receipt is lost', async () => {
    const {f, session, owner, writes} = await contractSync('databaseView', 'varchar', {omitModelWrite: true, omitAllFieldChanges: true})
    acceptCurrentSourceContracts(owner)
    const fileBefore = f.stored.get('A')
    const modelBefore = structuredClone(f.modelRow())
    const dataSet = session.metadataDataSet, nativeSave = dataSet.saveChanges.bind(dataSet)
    const batches: Parameters<typeof dataSet.saveChanges>[0][] = []
    vi.spyOn(dataSet, 'saveChanges').mockImplementation(async options => {batches.push(options); return nativeSave(options)})
    f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    expect(batches).toHaveLength(1)

    const sibling = dataSet.getView('Base_DataSet', 'default')!
    sibling.updateEditingValue('A', 'inputParams', '[{"Name":"keep-sibling"}]')
    await expect(owner.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    expect(owner.getState().status).toBe('unknown')
    expect(batches).toHaveLength(2)
    expect(batches[1]?.views).toEqual(batches[0]?.views)
    expect(writes()).toHaveLength(1)
    expect(f.modelRow()).toEqual(modelBefore)
    expect(f.fileWrites).toHaveLength(0)

    await expect(owner.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    expect(batches).toHaveLength(3)
    expect(batches[2]?.views).toEqual(batches[0]?.views)
    await expect(owner.verify({abandonNotApplied: true})).rejects.toThrow()
    expect(owner.getState()).toMatchObject({status: 'unknown', pending: true})
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
    expect(f.stored.get('A')).toBe(fileBefore)
    expect(sibling.getEditingRow('A')?.['inputParams']).toBe('[{"Name":"keep-sibling"}]')
    expect(sibling.hasEditingChanges('A')).toBe(true)
  })

  it.each(['overlay', 'applied'] as const)('rejects a late %s edit across first native not-applied verification and preserves the original save count', async editKind => {
    const {f, session, owner, writes} = await contractSync('databaseView', 'varchar', {omitModelWrite: true, omitAllFieldChanges: true})
    acceptCurrentSourceContracts(owner)
    f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()
    const dataSet = session.metadataDataSet, nativeSave = dataSet.saveChanges.bind(dataSet)
    let enter!: () => void, release!: () => void
    const entered = new Promise<void>(resolve => {enter = resolve}), gate = new Promise<void>(resolve => {release = resolve})
    const recoverySaves: Parameters<typeof dataSet.saveChanges>[0][] = []
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      recoverySaves.push(options); enter(); await gate; return nativeSave(options)
    })
    const verification = owner.verify()
    await entered
    const fields = dataSet.getTable('Base_DataModel_Field')!.viewList.find(view => view.hasUnconfirmedSave)!
    fields.updateEditingValue('F1', 'FieldType', 'late-local-type')
    if (editKind === 'applied') expect((await fields.applyEditingRows(['F1'])).success).toBe(true)
    release()
    await expect(verification).rejects.toThrow()
    await expect(owner.verify()).rejects.toThrow()
    expect(fields.getEditingRow('F1')?.['FieldType']).toBe('late-local-type')
    expect(recoverySaves).toHaveLength(1)
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
    expect(() => owner.acceptCurrent()).toThrow()
  })

  it.each(['malformed', 'duplicate', 'incomplete'] as const)('keeps a %s DataSet receipt unresolved without accepting or replaying the source batch', async receiptKind => {
    const {f, session, owner, writes} = await contractSync()
    acceptCurrentSourceContracts(owner)
    const fileBefore = f.stored.get('A'), dataSet = session.metadataDataSet, nativeSave = dataSet.saveChanges.bind(dataSet)
    const saveCalls: Parameters<typeof dataSet.saveChanges>[0][] = []
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      saveCalls.push(options)
      const result = await nativeSave(options)
      const data = result.data
      if (!data) throw new Error('native DataSet save returned no receipt data')
      if (receiptKind === 'malformed') {
        return {...result, data: {...data, viewResults: data.viewResults.map((view, index) => index === 0 ? {...view, viewId: 'wrong-view'} : view)}}
      }
      if (receiptKind === 'duplicate') {
        const first = data.viewResults[0]
        return first ? {...result, data: {...data, viewCount: data.viewCount + 1, viewResults: [...data.viewResults, first]}} : result
      }
      return {...result, data: {...data, viewCount: Math.max(0, data.viewCount - 1), viewResults: data.viewResults.slice(0, -1)}}
    })
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.verify()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.verify()).rejects.toThrow()
    expect(() => owner.acceptCurrent()).toThrow()
    expect(saveCalls).toHaveLength(1)
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
    expect(f.stored.get('A')).toBe(fileBefore)
  })

  it.each(['changed-query', 'missing-view', 'replaced-view'] as const)('rejects original capture identity drift (%s) without accept-current, DB replay, or file completion', async identityChange => {
    const {f, session, owner, writes} = await contractSync()
    acceptCurrentSourceContracts(owner)
    f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()
    const dataSet = session.metadataDataSet, table = dataSet.getTable('Base_DataModel_Field')!
    const original = table.viewList.find(view => view.hasUnconfirmedSave)!
    if (identityChange === 'changed-query') original.queryContext = {...original.queryContext, proofScope: 'changed'}
    else {
      table.destroyView(original.viewId)
      if (identityChange === 'replaced-view') table.getOrCreateView(original.viewId)
    }
    const save = dataSet.saveChanges.bind(dataSet), calls: Parameters<typeof dataSet.saveChanges>[0][] = []
    vi.spyOn(dataSet, 'saveChanges').mockImplementation(async options => {calls.push(options); return save(options)})
    await expect(owner.verify()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.verify()).rejects.toThrow()
    expect(() => owner.acceptCurrent()).toThrow()
    expect(calls).toHaveLength(0)
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
  })

  it('discards only captured applied edits, keeps unrelated and post-click drafts, then completes the confirmed file plan once', async () => {
    const {f, session, owner, writes} = await projectedSync()
    const dataSet = session.metadataDataSet, models = dataSet.getView('Base_DataModel', 'default')!
    const loadModel = models.loadFromServer.bind(models)
    const releaseSave = f.holdModelResponse()
    const saving = owner.save()
    await vi.waitFor(() => expect(writes()).toHaveLength(1))
    f.failNextModelRead(); releaseSave()
    await expect(saving).rejects.toThrow('model read unavailable')
    expect(owner.getState().status).toBe('readback')
    expect(owner.getState().pending).toBe(true)
    expect(f.fileWrites).toHaveLength(0)

    const fields = dataSet.getTable('Base_DataModel_Field')!.viewList.find(view => view.viewId.startsWith('sourceSync:'))!
    const fieldId = 'F1'
    fields.updateEditingValue(fieldId, 'FieldType', 'local-applied-type')
    expect((await fields.applyEditingRows([fieldId])).success).toBe(true)
    expect(fields.dirtyTracking.hasPendingChanges(fieldId)).toBe(true)
    const sibling = dataSet.getView('Base_DataSet', 'default')!
    sibling.updateEditingValue('A', 'inputParams', '[{"Name":"unrelated-before-click"}]')

    let enter!: () => void, release!: () => void
    const entered = new Promise<void>(resolve => {enter = resolve}), gate = new Promise<void>(resolve => {release = resolve})
    vi.spyOn(models, 'loadFromServer').mockImplementationOnce(async options => {
      const result = await loadModel(options); enter(); await gate; return result
    })
    const verification = owner.verify({discardLocalChanges: true})
    expect(fields.hasEditingChanges(fieldId)).toBe(false)
    expect(fields.dirtyTracking.hasPendingChanges(fieldId)).toBe(false)
    await entered
    sibling.updateEditingValue('A', 'inputParams', '[{"Name":"post-click"}]')
    release()
    await expect(verification).resolves.toEqual({confirmed: true, modelId: 'M1'})
    expect(owner.getState()).toMatchObject({status: 'idle', pending: false})
    expect(fields.hasEditingChanges(fieldId)).toBe(false)
    expect(fields.dirtyTracking.hasPendingChanges(fieldId)).toBe(false)
    expect(sibling.getEditingRow('A')?.['inputParams']).toBe('[{"Name":"post-click"}]')
    expect(sibling.hasEditingChanges('A')).toBe(true)
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(1)
    await expect(owner.verify()).rejects.toThrow()
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(1)
  })

  it.each(['overlay', 'applied'] as const)('preserves a captured F1 %s edit made during the domain readback after explicit discard', async editKind => {
    const {f, session, owner, writes} = await projectedSync()
    const dataSet = session.metadataDataSet, models = dataSet.getView('Base_DataModel', 'default')!
    const loadModel = models.loadFromServer.bind(models)
    const releaseSave = f.holdModelResponse()
    const saving = owner.save()
    await vi.waitFor(() => expect(writes()).toHaveLength(1))
    f.failNextModelRead(); releaseSave()
    await expect(saving).rejects.toThrow('model read unavailable')
    expect(owner.getState().status).toBe('readback')
    expect(owner.getState().pending).toBe(true)

    const fields = dataSet.getTable('Base_DataModel_Field')!.viewList.find(view => view.viewId.startsWith('sourceSync:'))!
    const fieldId = 'F1'
    fields.updateEditingValue(fieldId, 'FieldType', 'pre-click-applied-type')
    expect((await fields.applyEditingRows([fieldId])).success).toBe(true)
    expect(fields.dirtyTracking.hasPendingChanges(fieldId)).toBe(true)

    let enter!: () => void, release!: () => void
    const entered = new Promise<void>(resolve => {enter = resolve}), gate = new Promise<void>(resolve => {release = resolve})
    vi.spyOn(models, 'loadFromServer').mockImplementationOnce(async options => {
      const result = await loadModel(options); enter(); await gate; return result
    })
    const verification = owner.verify({discardLocalChanges: true})
    expect(fields.hasEditingChanges(fieldId)).toBe(false)
    expect(fields.dirtyTracking.hasPendingChanges(fieldId)).toBe(false)
    await entered
    fields.updateEditingValue(fieldId, 'FieldType', `late-${editKind}-type`)
    if (editKind === 'applied') expect((await fields.applyEditingRows([fieldId])).success).toBe(true)
    release()

    await expect(verification).rejects.toThrow()
    expect(owner.getState()).toMatchObject({status: 'readback', pending: true})
    expect(fields.getEditingRow(fieldId)?.['FieldType']).toBe(`late-${editKind}-type`)
    expect(fields.hasEditingChanges(fieldId)).toBe(editKind === 'overlay')
    expect(fields.dirtyTracking.hasPendingChanges(fieldId)).toBe(editKind === 'applied')
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)

    await expect(owner.verify()).rejects.toThrow()
    expect(owner.getState()).toMatchObject({status: 'readback', pending: true})
    expect(fields.getEditingRow(fieldId)?.['FieldType']).toBe(`late-${editKind}-type`)
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
  })

  it.each([['int','F1'],['','F1'],['int','VIEW-ID'],['','VIEW-ID']])('coordinates the confirmed source contract and reopens the saved projection (type=%s, field=%s)', async (nextType, viewFieldId) => {
    const {f, session, owner, config, writes} = await projectedSync(nextType, viewFieldId)
    expect(owner.getState().preview?.viewChanges).toContainEqual(expect.objectContaining({tableName: 'OrdersAlias', viewId: 'shared', fieldId: 'F1'}))
    await expect(owner.save()).resolves.toBe('M1')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    config.tables.OrdersAlias.views.shared.fieldProjection[0].type = nextType || 'string'
    config.tables.OrdersAlias.views.shared.fieldProjection[0].primaryKey = false
    expect(JSON.parse(f.stored.get('A')!)).toEqual(config)
    session.dispose()
    const reopened = await f.open('A', {deferDefinition: true}); await reopened.loadDefinition()
    const view = reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(view.primaryKey).toBe('businessCode'); expect(view.pageSize).toBe(7)
    expect(view.fieldProjection[0]).toMatchObject({fieldId: viewFieldId, resourceFieldId: 'F1', type: nextType || 'string', primaryKey: false})
    expect((await view.loadFromServer()).success).toBe(true)
    expect(view.rows[0]?.['businessCode']).toBe(41)
  })

  it.each(['database', 'file'] as const)('handles a lost %s receipt without replaying the database phase', async phase => {
    const {f, owner, writes} = await projectedSync()
    if (phase === 'database') f.loseNextResponse(); else f.loseNextFileResponse()
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe(phase === 'database' ? 'unknown' : 'configuration')
    if (phase === 'database') {
      await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
      expect(owner.getState().status).toBe('idle')
      expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
      return
    }
    await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.views.shared.fieldProjection[0]).toMatchObject({type: 'int', primaryKey: false})
  })

  it('keeps a captured metadata edit made while the file plan is completing', async () => {
    const {f, session, owner, writes} = await projectedSync()
    const release = f.holdFileResponse()
    const saving = owner.save()
    await vi.waitFor(() => expect(f.fileWrites).toHaveLength(1))
    const models = session.metadataDataSet.getView('Base_DataModel', 'default')!
    models.updateEditingValue('M1', 'description', '文件完成期间的本地修改')
    release()
    await expect(saving).rejects.toThrow(/原来源批次目标|正式注册名未确认|其他元数据草稿/)
    expect(models.getEditingRow('M1')?.['description']).toBe('文件完成期间的本地修改')
    expect(owner.getState().status).toBe('configuration')
    await expect(owner.verify()).rejects.toThrow(/原来源批次目标|正式注册名未确认|远端配置已改变|其他元数据草稿/)
    expect(models.getEditingRow('M1')?.['description']).toBe('文件完成期间的本地修改')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('rejects remote configuration changes before dispatch without losing the other document', async () => {
    const {f, owner, config, writes} = await projectedSync()
    config.tables.CustomersAlias.views.shared.pageSize = 99
    const remote = JSON.stringify(config); f.stored.set('A', remote)
    await expect(owner.save()).rejects.toThrow('远端视图配置已变化')
    expect(writes()).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    expect(f.stored.get('A')).toBe(remote)
  })

  it('retains an unknown file submission at its baseline and confirms late arrival without replaying either phase', async () => {
    const {f, owner, config, writes} = await projectedSync()
    vi.spyOn(f.stored, 'set').mockImplementationOnce(() => {throw new Error('file write did not reach storage')})
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('configuration')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(JSON.parse(f.stored.get('A')!)).toEqual(config)
    const captured = f.workspaces.at(-1)?.getScenarioViews('A')?.submission
    expect(captured).toBeDefined()
    if (!captured) throw Error('Original file submission missing')
    await expect(owner.verify()).rejects.toThrow('SCENARIO_VIEW_RECOVERY_UNRESOLVED:')
    expect(owner.getState().status).toBe('configuration')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    await expect(owner.verify()).rejects.toThrow('SCENARIO_VIEW_RECOVERY_UNRESOLVED:')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    // 模拟原请求迟到，而非由核验重新派发文件保存。
    f.stored.set('A', captured.text)
    expect(await owner.verify()).toEqual({confirmed: true, modelId: 'M1'})
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.views.shared.fieldProjection[0]).toMatchObject({type: 'int', primaryKey: false})
  })

  it('retains a post-database remote conflict and resumes only the file phase once the baseline is restored', async () => {
    const {f, session, owner, config, writes} = await projectedSync()
    const baseline = JSON.stringify(config), remote = structuredClone(config)
    remote.tables.CustomersAlias.views.shared.pageSize = 99
    const save = session.metadataDataSet.saveChanges.bind(session.metadataDataSet)
    vi.spyOn(session.metadataDataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options); f.stored.set('A', JSON.stringify(remote)); return result
    })
    await expect(owner.save()).rejects.toThrow('远端场景配置已变化')
    expect(owner.getState().status).toBe('configuration')
    await expect(owner.verify()).rejects.toThrow('远端配置已改变')
    expect(owner.getState().status).toBe('configuration')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(JSON.parse(f.stored.get('A')!)).toEqual(remote)
    f.stored.set('A', baseline)
    expect(await owner.verify()).toEqual({confirmed: true, modelId: 'M1'})
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('preserves a foreign definition draft and allows resuming after the user cancels it', async () => {
    const {f, session, owner, writes} = await projectedSync()
    const view = session.metadataDataSet.getView('DataViewDefinition')!
    expect((await view.loadFromServer()).success).toBe(true)
    const row = view.rows.find(row => row['tableName'] === 'CustomersAlias' && row['viewId'] === 'shared')!, id = view.getPkKey(row)!
    view.updateEditingValue(id, 'pageSize', 91)
    await expect(owner.save()).rejects.toThrow()
    expect(view.getEditingRow(id)?.['pageSize']).toBe(91)
    expect(writes()).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    view.discardPendingChanges([id]); await expect(owner.save()).resolves.toBe('M1')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })
})
