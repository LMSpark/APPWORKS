import {afterEach, describe, expect, it, vi} from 'vitest'
import {dataSpacePageFixture} from '../data-space-page.fixture'
import {DataSpaceSourceControls} from '@/views/features/data-platform/data-set-management/design/model/source/data-space-source-controls'
import {fixtures, source, field, prepared, setup, synchronize} from './data-space-model-source-edit.fixtures'

afterEach(() => {vi.restoreAllMocks(); fixtures.splice(0).forEach(f => f.dispose())})

it.each([false,true])('releases its own search edits while preserving an existing formal draft=%s',async retainedDraft=>{
  const {session}=await setup(),ds=session.metadataDataSet,formal=ds.getView('Base_DataSet','default')!
  if(retainedDraft)formal.updateEditingValue('A','inputParams','[{"Name":"unrelated draft"}]')
  const before=structuredClone(formal.getEditingRow('A')),changed=vi.fn(),controls=new DataSpaceSourceControls(ds,changed)
  let observedDirty=false
  const updated=vi.fn(()=>{observedDirty=Object.values(ds.tables).flatMap(table=>table.viewList).some(view=>view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges())})
  const off=ds.onAnyViewChange({editingChanged:updated})
  try{
    controls.search.updateEditingValue('search','keyword','NextOrders')
    expect(observedDirty).toBe(true)
    const calls=updated.mock.calls.length,ownerCalls=changed.mock.calls.length
    controls.dispose()
    expect(updated.mock.calls.length).toBeGreaterThan(calls)
    expect(observedDirty).toBe(retainedDraft)
    expect(formal.getEditingRow('A')).toEqual(before)
    expect(formal.hasEditingChanges('A')).toBe(retainedDraft)
    expect(Object.keys(ds.tables).some(name=>name.startsWith('ModelSourceControls_'))).toBe(false)
    expect(changed).toHaveBeenCalledTimes(ownerCalls)
  }finally{off();controls.dispose()}
})

describe('complete source model columns', () => {
  async function schemaCase(operation: 'replace' | 'synchronize', conflict?: 'formal' | 'local') {
    const bound = {...source, id: 'CURRENT', name: 'OrderSource', dbid: 'DB', databaseName: 'old-database'}
    const selected = operation === 'replace' ? source : bound
    const next = {...prepared, source: selected, model: {...prepared.model, MetaName: selected.name, DbId: selected.dbid, DbName: selected.databaseName},
      fields: [field, {...field, Name: 'newField', IsPKey: 0, IsOutput: 0}]}
    const reader = {query: vi.fn(async () => ({rows: [bound], total: 1})), prepare: vi.fn(async () => structuredClone(next))}
    const f = dataSpacePageFixture({formalProjection: {kind:'source',name:'rowid'}, overviewOnly: true, deferDefinition: true, allowSourceEdit: true,
      allowFieldAdd: true, modelSources: reader, sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'},
        ...conflict === 'formal' ? [{...field, rowid: 'CALC', dataModelId: 'M1', Name: 'computed', AsName: 'newField', FieldType: '计算字段', IsPKey: 0, IsOutput: 0}] : []]})
    fixtures.push(f)
    const configuration = {scenarioId: 'A', schemaVersion: 2, tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'},
      ...conflict === 'local' ? {columns: [{name: 'newField', type: 'number', computeExpression: '1'}]} : {}, views: {default: {}, shared: {pageSize: 7}}}}}
    f.stored.set('A', JSON.stringify(configuration))
    const session = await f.open('A'), owner = session.getModelSourceEdit('M1')
    if (operation === 'replace') {await owner.preview(source); await owner.includeField({sourceName: 'newField', included: true})}
    else await owner.previewBoundSource()
    return {f, session, owner, configuration, writes: () => f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')}
  }

  it.each((['replace', 'synchronize'] as const).flatMap(operation => (['formal', 'local'] as const).map(conflict => ({operation, conflict}))))(
    'blocks $operation when the complete candidate conflicts with a $conflict column before accepting or submitting', async ({operation, conflict}) => {
      const {f, session, owner, configuration, writes} = await schemaCase(operation, conflict)
      expect.soft(owner.getState().preview?.problems.join('；')).toMatch(conflict === 'formal' ? /字段重复/ : /本地计算列/)
      await expect(owner.save()).rejects.toThrow(conflict === 'formal' ? /字段重复/ : /本地计算列/)
      expect(writes()).toEqual([]); expect(f.fileWrites).toEqual([])
      expect(f.stored.get('A')).toBe(JSON.stringify(configuration))
      owner.discard()
      expect(owner.getState()).toMatchObject({status: 'idle', pending: false})
      expect(session.metadataDataSet.getTable('Base_DataModel_Field')!.viewList.every(view => !view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges())).toBe(true)
    })

  it.each(['replace', 'synchronize'] as const)('saves a valid %s candidate and independently reopens its model and two view projections', async operation => {
    const {f, owner, configuration, writes} = await schemaCase(operation)
    expect(owner.getState().preview?.problems).toEqual([])
    await owner.save()
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toEqual([])
    const reopened = await f.open('A'), definitions = await reopened.loadModelFields('M1')
    const output = operation === 'replace' ? 1 : 0
    expect(definitions.rows.find(row => row['Name'] === 'newField')).toMatchObject({IsOutput: output, IsPKey: 0})
    await reopened.loadDefinition()
    const table = reopened.definitionDataSet!.getTable('OrdersAlias')!
    expect(table.columns.some(column => column.name === 'newField')).toBe(true)
    for (const viewId of ['default', 'shared']) expect(table.getOrCreateView(viewId).fieldProjection.find(column => column.resourceField === 'newField')?.output).toBe(output === 1)
    expect(f.stored.get('A')).toBe(JSON.stringify(configuration))
  })
})

describe('source edit capture recovery A3.3', () => {
  it('does not abandon an unrelated sibling view capture while verifying this source edit', async () => {
    const {owner, session, f, writes} = await setup({allowFieldEdit: true})
    f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()

    const sibling = session.metadataDataSet.getView('Base_DataSet', 'default')!
    sibling.updateEditingValue('A', 'inputParams', '[{"rowid":"P1","Name":"sibling change"}]')
    expect(sibling.hasEditingChanges('A')).toBe(true)
    expect((await sibling.applyEditingRows(['A'])).success).toBe(true)
    f.loseNextResponse()
    await expect(session.metadataDataSet.saveChanges({applyEditingRows: false, views: [
      {tableName: sibling.tableName, viewId: sibling.viewId, ids: ['A']},
    ]})).rejects.toThrow()
    expect(sibling.hasUnconfirmedSave).toBe(true)

    await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
    expect(writes()).toHaveLength(2)
    expect(sibling.hasUnconfirmedSave).toBe(true)
  })

  it('keeps an invalid partial receipt unresolved and blocks accepting the current result', async () => {
    const {owner, f, writes} = await setup({allowFieldAdd: true, omitFieldReceipt: true, omitFieldWrite: true, formalProjection: {kind:'source',name:'rowid'}})
    await owner.includeField({sourceName: 'extra', included: true})
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')

    await expect(owner.verify()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    expect(writes()).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
    expect(() => owner.acceptCurrent()).toThrow()
  })

  it('does not re-sign a late edit made during the first native capture verification await', async () => {
    const {owner, session, f, writes, reader} = await setup({allowFieldEdit: true})
    reader.prepare.mockResolvedValue({...prepared, fields: [field, {...field, Name: 'parentCode', IsPKey: 0}]})
    await owner.preview(source)
    await owner.mapField({fieldId: 'F2', sourceName: 'parentCode'})
    f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()

    const dataSet = session.metadataDataSet
    const nativeSave = dataSet.saveChanges.bind(dataSet)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const held = vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      await gate
      return nativeSave(options)
    })
    const verification = expect(owner.verify()).rejects.toThrow('原定义核验期间出现新字段编辑；修改已保留，请重新核验')
    await vi.waitFor(() => expect(held).toHaveBeenCalledTimes(1))
    const fields = dataSet.getView('Base_DataModel_Field', 'sourceReplace:M1')!
    fields.updateEditingValue('F2', 'AsName', 'late edit')
    release()
    await verification

    expect(fields.getEditingRow('F2')?.['AsName']).toBe('late edit')
    await expect(owner.verify()).rejects.toThrow('原来源批次已确认，但目标仍有本地新修改草稿')
    expect(fields.getEditingRow('F2')?.['AsName']).toBe('late edit')
    expect(writes()).toHaveLength(1)
  })

  it('preflights every captured view before discarding any late edits when a later target is busy', async () => {
    const {owner, session, reader, f, writes} = await setup({allowFieldEdit: true})
    owner.discard()
    reader.prepare.mockResolvedValue({...prepared, fields: [field, {...field, Name: 'parentCode', IsPKey: 0}, prepared.fields[2]!]})
    await owner.preview(source)
    await owner.mapField({fieldId: 'F2', sourceName: 'parentCode'})
    f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()

    const models = session.metadataDataSet.getView('Base_DataModel', 'default')!
    const fields = session.metadataDataSet.getView('Base_DataModel_Field', 'sourceReplace:M1')!
    models.updateEditingValue('M1', 'description', '后续模型草稿')
    fields.updateEditingValue('F2', 'AsName', '后续字段草稿')
    fields.mutating = true
    const discardModelRows = vi.spyOn(models, 'discardPendingChanges')
    await expect(owner.verify({discardLocalChanges: true})).rejects.toThrow('原来源批次仍在操作')
    expect(discardModelRows).not.toHaveBeenCalled()
    expect(models.getEditingRow('M1')?.['description']).toBe('后续模型草稿')
    expect(fields.getEditingRow('F2')?.['AsName']).toBe('后续字段草稿')
    expect(writes()).toHaveLength(1)
    fields.mutating = false
  })
})

describe('explicit replacement field contracts', () => {
  async function replacement(moveKey = false) {
    const result = await setup({formalProjection: {kind:'model'}, overviewOnly: true, deferDefinition: true, allowFieldEdit: true,
      editableFieldProperties: ['FieldType', 'IsPKey', 'IsOutput'],
      businessRows: {Orders: [{rowid: 11, parentId: 22}]}})
    const {f, session, owner, reader} = result
    owner.discard(); session.dispose(); f.setModelValues({PrimaryKeyFields: 'rowid'})
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.OrdersAlias.views.shared.fieldProjection = [{fieldId: 'F1', source: 'resource', resourceFieldId: 'F1', resourceField: 'rowid', viewField: 'rowid', type: 'varchar',
      label: 'ID', output: true, primaryKey: true, expression: '', value: '', valueFunction: '', group: 0, distinct: false, sortOrder: 0, sortDirection: null}]
    config.tables.OrdersAlias.views.shared.pageSize = 7; f.stored.set('A', JSON.stringify(config))
    const next = {...prepared, source: {...source, type: 'databaseView' as const}, model: {...prepared.model, Type: '数据库视图'},
      fields: [{...field, Name: 'nextId', FieldType: 'int', IsPKey: moveKey ? 0 : 1},
        {...field, Name: 'parentCode', FieldType: 'int', IsPKey: moveKey ? 1 : 0}]}
    reader.prepare.mockResolvedValue(next)
    const reopened = await f.open('A', {deferDefinition: true}), edit = reopened.getModelSourceEdit('M1')
    await edit.preview(next.source)
    return {...result, session: reopened, owner: edit, config, next}
  }

  async function mapAndConfirm(owner: Awaited<ReturnType<typeof replacement>>['owner']) {
    await owner.mapField({fieldId: 'F1', sourceName: 'nextId'})
    await owner.mapField({fieldId: 'F2', sourceName: 'parentCode'})
    for (const change of owner.getState().preview!.contractChanges) owner.confirmFieldContract({fieldId: change.id, accepted: true})
  }

  it.each([false, true])('maps different types and keys explicitly, merges the record delta and reopens the saved view (moveKey=%s)', async moveKey => {
    const {f, session, owner, writes, config} = await replacement(moveKey)
    expect(owner.getState().preview!.fieldChoices[0]!.candidates).toContain('nextId')
    await owner.mapField({fieldId: 'F1', sourceName: 'nextId'})
    await owner.mapField({fieldId: 'F2', sourceName: 'parentCode'})
    await expect(owner.save()).rejects.toThrow('请先处理')
    expect(writes()).toHaveLength(0)
    expect(owner.getState().preview!.viewChanges).toContainEqual(expect.objectContaining({fieldId: 'F1', viewId: 'shared'}))
    for (const change of owner.getState().preview!.contractChanges) owner.confirmFieldContract({fieldId: change.id, accepted: true})
    expect(owner.getState().preview!.problems).toEqual([])
    await expect(owner.save()).resolves.toBe('M1')
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    config.tables.OrdersAlias.views.shared.fieldProjection[0].type = 'int'
    config.tables.OrdersAlias.views.shared.fieldProjection[0].primaryKey = !moveKey
    expect(JSON.parse(f.stored.get('A')!)).toEqual(config)
    session.dispose()
    const reopened = await f.open('A', {deferDefinition: true}), fields = await reopened.loadModelFields('M1')
    expect(fields.rows).toContainEqual(expect.objectContaining({rowid: 'F1', Name: 'nextId', AsName: 'rowid', FieldType: 'int', IsPKey: moveKey ? 0 : 1}))
    expect(fields.rows).toContainEqual(expect.objectContaining({rowid: 'F2', Name: 'parentCode', AsName: 'parentId', FieldType: 'int', IsPKey: moveKey ? 1 : 0}))
    await reopened.loadDefinition()
    const view = reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(view.primaryKey).toBe(moveKey ? 'parentId' : 'rowid'); expect(view.pageSize).toBe(7)
    expect((await view.loadFromServer()).success).toBe(true); expect(view.rows[0]?.['rowid']).toBe(11)
  })

  it.each(['database', 'file'] as const)('handles the %s phase without repeating the replacement batch', async phase => {
    const {f, owner, writes} = await replacement(true); await mapAndConfirm(owner)
    if (phase === 'database') f.loseNextResponse(); else f.loseNextFileResponse()
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe(phase === 'database' ? 'unknown' : 'configuration')
    if (phase === 'database') {
      await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
      expect(owner.getState().status).toBe('idle')
    } else await expect(owner.verify()).resolves.toEqual({confirmed: true, modelId: 'M1'})
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('clears a mapped field confirmation when its source changes and rejects duplicate mappings', async () => {
    const {owner, writes} = await replacement(true); await mapAndConfirm(owner)
    await owner.mapField({fieldId: 'F1', sourceName: 'parentCode'})
    expect(owner.getState().preview!.contractChanges.find(change => change.id === 'F1')?.accepted).toBe(false)
    expect(owner.getState().preview!.problems.join()).toContain('同一来源字段')
    await expect(owner.save()).rejects.toThrow(); expect(writes()).toHaveLength(0)
    owner.discard(); expect(owner.getState().status).toBe('idle')
  })

  it.each(['cancel', 'scope'] as const)('does not adopt a late mapping plan after %s', async kind => {
    const {f, session, owner, writes} = await replacement()
    await owner.mapField({fieldId: 'F1', sourceName: 'nextId'})
    let release = () => {}
    const waiting = new Promise<void>(resolve => {release = resolve}), originalRead = session.previewRemoteViews.bind(session)
    const read = vi.spyOn(session, 'previewRemoteViews').mockImplementationOnce(async () => {await waiting; return originalRead()})
    const pending = owner.mapField({fieldId: 'F2', sourceName: 'parentCode'})
    const outcome = pending.then(() => null, error => error)
    await vi.waitFor(() => expect(read).toHaveBeenCalled())
    expect(owner.getState().status).toBe('previewing')
    if (kind === 'cancel') owner.discard(); else f.invalidate()
    release()
    const error = await outcome
    if (kind === 'cancel') {expect(error).toBeNull(); expect(owner.getState()).toMatchObject({status: 'idle', preview: null})}
    else expect(error).toBeInstanceOf(Error)
    expect(writes()).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('rechecks field permissions after replacement confirmation', async () => {
    const {f, owner, writes} = await replacement(); await mapAndConfirm(owner)
    f.denyFieldProperty('FieldType')
    await expect(owner.save()).rejects.toThrow('不允许修改映射字段')
    expect(writes()).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it.each(['none', 'tree', 'view', 'permission'] as const)('explicitly introduces a replacement key and checks removed-key references (%s)', async dependency => {
    const {f, session, owner, reader, writes} = await setup({formalProjection: {kind:'model'}, overviewOnly: true, deferDefinition: true,
      allowFieldAdd: true, allowDelete: true, denyDeleteIds: dependency === 'permission' ? ['F1'] : [],
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}], businessRows: {Orders: [{nextId: 31}]}})
    owner.discard(); f.setModelValues({PrimaryKeyFields: 'rowid', ...dependency === 'tree' ? {parentField: 'rowid'} : {}})
    await session.metadataDataSet.getView('Base_DataModel')!.loadFromServer()
    let edit = owner, active = session
    if (dependency === 'view') {
      session.dispose()
      const config = JSON.parse(f.stored.get('A')!)
      config.tables.OrdersAlias.views.shared.treeConfig = {idField: 'rowid', parentIdField: 'rowid'}
      f.stored.set('A', JSON.stringify(config))
      active = await f.open('A', {deferDefinition: true}); edit = active.getModelSourceEdit('M1')
    }
    const next = {...prepared, source: {...source, type: 'databaseView' as const}, model: {...prepared.model, Type: '数据库视图'},
      fields: [{...field, Name: 'nextId', FieldType: 'int', IsOutput: 0}]}
    reader.prepare.mockResolvedValue(next); await edit.preview(next.source)
    await edit.includeField({sourceName: 'nextId', included: true})
    await edit.removeField({fieldId: 'F1', removed: true})
    if (dependency !== 'none') {
      await expect(edit.save()).rejects.toThrow(); expect(writes()).toHaveLength(0)
      expect(f.modelRow()).toMatchObject({PrimaryKeyFields: 'rowid'})
      return
    }
    expect(edit.getState().preview!.problems).toEqual([])
    await expect(edit.save()).resolves.toBe('M1'); expect(writes()).toHaveLength(1)
    expect(f.created.get('Base_DataModel_Field')).toContainEqual(expect.objectContaining({Name: 'nextId', IsPKey: 1, IsOutput: 1}))
    active.dispose()
    const reopened = await f.open('A', {deferDefinition: true}); await reopened.loadDefinition()
    const view = reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(view.primaryKey).toBe('nextId'); expect(view.columns.some(column => column.name === 'rowid')).toBe(false)
    expect((await view.loadFromServer()).success).toBe(true); expect(view.rows[0]?.['nextId']).toBe(31)
  })
})
