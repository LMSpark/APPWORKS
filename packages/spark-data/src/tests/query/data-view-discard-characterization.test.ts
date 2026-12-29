import {afterEach, describe, expect, it, vi} from 'vitest'
import {DataSet} from '../../dataset/dataset'
import type {DataView} from '../../data-view/data-view'
import {NewRowDelegate} from '../../strategies/query/new-row-delegate'
import {createQueryFixture, type QueryFixture, type QueryFixtureOptions} from './query-characterization-fixture'

/**
 * Characterization of discardPendingChanges, recorded before it moves into a delegate. Expectations describe
 * observed behavior (return counts, restored row order, events, retained recovery state), not design intent.
 */
const open: QueryFixture[] = []
const locals: DataSet[] = []
async function start(options: QueryFixtureOptions = {}): Promise<QueryFixture> {
  const fixture = await createQueryFixture(options)
  open.push(fixture)
  await fixture.view.refresh()
  return fixture
}
afterEach(() => {
  open.splice(0).forEach(fixture => fixture.dataSet.destroy())
  locals.splice(0).forEach(dataSet => dataSet.destroy())
})

const FOUR = [{id: '1', name: 'one'}, {id: '2', name: 'two'}, {id: '3', name: 'three'}, {id: '4', name: 'four'}]
const baselineRows = FOUR.map(row => ({...row}))
const ids = (view: DataView): unknown[] => view.rows.map(row => row['id'])
const snapshot = (view: DataView): unknown[] => view.rows.map(row => ({id: row['id'], name: row['name']}))
const recordDiscards = (view: DataView): Array<ReadonlyArray<string | number> | undefined> => {
  const payloads: Array<ReadonlyArray<string | number> | undefined> = []
  view.events.on('editingDiscarded', payload => {payloads.push(payload)})
  return payloads
}
/** Overlay on 1, dirty 2, pending delete 3, overlay on 4, pending create N. */
async function stageEverything(f: QueryFixture): Promise<void> {
  f.view.updateEditingValue('1', 'name', 'overlay-1')
  await f.view.editRowById('2', {name: 'dirty-2'})
  await f.view.removeRow('3')
  f.view.updateEditingValue('4', 'name', 'overlay-4')
  await f.view.addRowWithIdentity({field: 'id', value: 'N'}, {name: 'created'})
}
function newRowDelegate(view: DataView): NewRowDelegate {
  const delegate: unknown = Reflect.get(view, 'newRowDelegate')
  if (!(delegate instanceof NewRowDelegate)) throw new Error('fixture: new-row delegate unavailable')
  return delegate
}

describe('discard scope and restoration', () => {
  it('restores every kind of pending state to the query baseline in one all-ids discard and announces it once without ids', async () => {
    const f = await start({rows: FOUR})
    await stageEverything(f)
    const payloads = recordDiscards(f.view)
    let editingChanges = 0
    f.view.events.on('editingChanged', () => {editingChanges += 1})
    expect(f.view.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(ids(f.view)).toEqual(['1', '2', '4', 'N'])

    expect(f.view.discardPendingChanges()).toBe(5)
    expect(snapshot(f.view)).toEqual(baselineRows)
    expect(f.view.total).toBe(4)
    expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(payloads).toEqual([undefined])
    expect(editingChanges).toBe(1)
    expect(f.queries).toHaveLength(1)
    expect(f.saveCalls()).toBe(0)
  })

  it('discards only the named ids, deduplicates them in the announcement and ignores ids that are not pending', async () => {
    const f = await start({rows: FOUR})
    await stageEverything(f)
    const payloads = recordDiscards(f.view)

    expect(f.view.discardPendingChanges(['2', '2'])).toBe(1)
    expect(f.view.rows.find(row => row['id'] === '2')?.['name']).toBe('two')
    expect(f.view.dirtyTracking.isDirty('2')).toBe(false)
    expect(f.view.dirtyTracking.isPendingDelete('3')).toBe(true)
    expect(f.view.dirtyTracking.pendingCreateIds.has('N')).toBe(true)
    expect(f.view.getEditingPatch('1')).toEqual({name: 'overlay-1'})
    expect(f.view.getEditingPatch('4')).toEqual({name: 'overlay-4'})

    expect(f.view.discardPendingChanges(['3', 'N', 'unknown'])).toBe(2)
    expect(ids(f.view)).toEqual(['1', '2', '3', '4'])
    expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.view.hasEditingChanges('1')).toBe(true)
    expect(payloads).toEqual([['2'], ['3', 'N', 'unknown']])
  })

  it('drops an editing overlay by replacing only that row object with a fresh baseline copy', async () => {
    const f = await start({rows: FOUR})
    f.view.updateEditingValue('1', 'name', 'overlay')
    const before = f.view.rows.slice()
    expect(f.view.discardPendingChanges(['1'])).toBe(1)
    expect(f.view.getEditingPatch('1')).toBeUndefined()
    expect(f.view.rows).toHaveLength(before.length)
    expect(f.view.rows[0]).not.toBe(before[0])
    expect(f.view.rows[0]).toEqual(before[0])
    f.view.rows.slice(1).forEach((row, index) => expect(row).toBe(before[index + 1]))
  })

  const deleteCases: ReadonlyArray<readonly [string, readonly string[], ReadonlyArray<string> | undefined, readonly string[]]> = [
    ['head, middle and tail deletes, all discarded', ['1', '3', '4'], undefined, ['1', '2', '3', '4']],
    ['head and middle deletes, only the middle discarded', ['1', '3'], ['3'], ['2', '3', '4']],
    ['adjacent deletes, only the first discarded', ['2', '3'], ['2'], ['1', '2', '4']],
    ['adjacent deletes, only the second discarded', ['2', '3'], ['3'], ['1', '3', '4']],
    ['everything deleted, the last discarded', ['1', '2', '3', '4'], ['4'], ['4']],
  ]
  it.each(deleteCases)('restores deleted rows at their baseline position: %s', async (_label, removed, discarded, expected) => {
    const f = await start({rows: FOUR})
    for (const id of removed) await f.view.removeRow(id)
    expect(f.view.discardPendingChanges(discarded === undefined ? undefined : [...discarded])).toBe(discarded?.length ?? removed.length)
    expect(ids(f.view)).toEqual(expected)
    const stillDeleted = removed.filter(id => !expected.includes(id))
    expect(stillDeleted.every(id => f.view.dirtyTracking.isPendingDelete(id))).toBe(true)
  })

  it('removes a created row and restores a dirty parent link in the tree cache', async () => {
    const f = await start({rows: [{id: '1', name: 'a', parentId: null, rank: 1}, {id: '2', name: 'b', parentId: '1', rank: 1}, {id: '3', name: 'c', parentId: null, rank: 2}]})
    f.view.setTreeConfig({idField: 'id', parentIdField: 'parentId'})
    await f.view.refresh()
    await f.view.editRowById('2', {parentId: '3'})
    expect(f.view.treeManager?.getNode('2')?.parentId).toBe('3')
    expect(f.view.discardPendingChanges(['2'])).toBe(1)
    expect(f.view.rows.find(row => row['id'] === '2')?.['parentId']).toBe('1')
    expect(f.view.treeManager?.getNode('2')?.parentId).toBe('1')
  })
})

describe('discard preconditions', () => {
  it('returns zero and still announces when nothing is pending, but returns silently for an empty id list', async () => {
    const f = await start({rows: FOUR})
    const payloads = recordDiscards(f.view)
    expect(f.view.discardPendingChanges()).toBe(0)
    expect(f.view.discardPendingChanges(['1'])).toBe(0)
    expect(f.view.discardPendingChanges([])).toBe(0)
    expect(payloads).toEqual([undefined, ['1']])
  })

  it('announces an untargeted discard when ids were given but none is pending', async () => {
    const f = await start({rows: FOUR})
    f.view.updateEditingValue('1', 'name', 'overlay')
    const payloads = recordDiscards(f.view)
    expect(f.view.discardPendingChanges(['4', '4'])).toBe(0)
    expect(payloads).toEqual([['4']])
    expect(f.view.getEditingPatch('1')).toEqual({name: 'overlay'})
  })

  it('refuses while a query is loading, except that an empty id list is answered before the busy check', async () => {
    const f = await start({rows: FOUR})
    const release = f.holdNext()
    const loading = f.view.loadFromServer()
    expect(() => f.view.discardPendingChanges()).toThrow('DATA_VIEW_DISCARD_BUSY: 保存或查询期间不能丢弃待处理变更')
    expect(() => f.view.discardPendingChanges(['1'])).toThrow('DATA_VIEW_DISCARD_BUSY')
    expect(f.view.discardPendingChanges([])).toBe(0)
    release()
    await expect(loading).resolves.toMatchObject({success: true})
  })

  it('requires the original query owner and baseline: a local view with a draft keeps it and announces nothing', () => {
    const dataSet = DataSet.fromJson({dataSetName: 'Local', tables: {T: {tableName: 'T',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {commitMode: 'staged', rows: [{id: 1, name: 'one'}]}}}}})
    locals.push(dataSet)
    const view = dataSet.getView('T')
    if (view === undefined) throw new Error('fixture view missing')
    const payloads = recordDiscards(view)
    view.updateEditingValue(1, 'name', 'draft')
    expect(() => view.discardPendingChanges()).toThrow('DATA_VIEW_DISCARD_OWNER: 丢弃需要原查询 owner 与强查询基线')
    expect(view.getEditingPatch(1)).toEqual({name: 'draft'})
    expect(payloads).toEqual([])
  })

  it('rejects an unresolvable baseline before changing any pending row', async () => {
    const f = await start({rows: [{id: '1', name: 'one'}, {name: 'anonymous'}]})
    await f.view.editRowById('1', {name: 'dirty'})
    const rows = f.view.rows.slice()
    expect(() => f.view.discardPendingChanges()).toThrow('DATA_VIEW_DISCARD_BASELINE: 查询基线缺少唯一行身份')
    expect(f.view.rows).toHaveLength(rows.length)
    expect(f.view.dirtyTracking.isDirty('1')).toBe(true)
    expect(f.view.rows[0]?.['name']).toBe('dirty')
  })
})

describe('discard while a save is unconfirmed', () => {
  async function childAndDirty(f: QueryFixture): Promise<void> {
    f.view.newRowFields = ['name', 'parentId']
    await f.view.refresh()
    await f.view.addChildRow({parentRow: f.view.rows[0] ?? {}, parentField: 'id', childForeignKey: 'parentId',
      identity: {field: 'id', value: 'C1'}, data: {name: 'child'}})
    await f.view.editRowById('2', {name: 'dirty-2'})
    expect(newRowDelegate(f.view).getChildCreateParent('C1')).toBeDefined()
    expect(newRowDelegate(f.view).hasExplicitNewRowId('C1')).toBe(true)
  }

  it('drops the local drafts but keeps the parent proof, the unconfirmed state and the mutation error', async () => {
    const f = await start()
    await childAndDirty(f)
    await expect(f.dataSet.saveChanges()).rejects.toThrow('acknowledgement lost')
    expect(f.view.hasUnconfirmedSave).toBe(true)

    expect(f.view.discardPendingChanges()).toBe(2)
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.rows.find(row => row['id'] === '2')?.['name']).toBe('two')
    expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(newRowDelegate(f.view).hasExplicitNewRowId('C1')).toBe(false)
    expect(newRowDelegate(f.view).getChildCreateParent('C1')).toBeDefined()
    expect(f.view.hasUnconfirmedSave).toBe(true)
    expect(f.view.mutatingError?.message).toBe('acknowledgement lost')
    expect(f.saveCalls()).toBe(1)
  })

  it('forgets the parent proof and clears the mutation error once the owner no longer reports the save as pending', async () => {
    const f = await start()
    await childAndDirty(f)
    await expect(f.dataSet.saveChanges()).rejects.toThrow('acknowledgement lost')
    f.settleUnconfirmed()
    expect(f.view.hasUnconfirmedSave).toBe(false)

    expect(f.view.discardPendingChanges()).toBe(2)
    expect(newRowDelegate(f.view).getChildCreateParent('C1')).toBeUndefined()
    expect(newRowDelegate(f.view).hasExplicitNewRowId('C1')).toBe(false)
    expect(f.view.mutatingError).toBeNull()
  })
})

describe('按原查询只撤回单字段草稿', () => {
  it.each(['editing','staged','both'])('保留其他行、同一行其他字段与原行身份 %s', async mode => {
    const f=await start({rows:[{id:'1',name:'甲',rank:1},{id:'2',name:'乙'}]})
    const view=f.view
    view.setCurrentRowById('1')
    view.setSelectedRows([view.currentRow!])
    view.updateEditingValue('2','name','乙改')
    if(mode!=='editing') await view.editRowById('1',{name:'暂存',rank:2})
    if(mode!=='staged') view.updateEditingValue('1','name','选择')
    view.updateEditingValue('1','parentId','父')
    const discard=view.captureFieldDiscard('1','name')!
    discard()
    expect(view.currentRow?.['name']).toBe('甲')
    expect(view.selectedRows[0]).toBe(view.currentRow)
    expect(view.getEditingPatch('1')).toEqual({parentId:'父'})
    expect(view.getEditingPatch('2')).toEqual({name:'乙改'})
    expect(view.getDirtyChanges('1')).toEqual(mode==='editing'?{}:{rank:{from:1,to:2}})
    expect(()=>discard()).toThrow()
    expect(view.captureFieldDiscard('1','name')).toBeUndefined()
    view.updateEditingValue('1','name','暂存')
    expect(view.getEditingPatch('1')?.['name']).toBe('暂存')
    expect(f.saveCalls()).toBe(0)
  })

  it('撤回处理方式时保留两个编辑层的 JSON 兄弟成员，最后一项撤回后不制造空提交',async()=>{
    const f=await start({rows:[{id:'1',name:'{ "type": "old", "name": "甲" }'}]})
    const {view}=f
    const type={field:'name',path:['type']} as const
    await view.editRowById('1',{name:'{"type":"new","name":"乙"}'})
    view.updateEditingValue('1','name','{"type":"third","name":"丙"}')
    view.captureFieldDiscard('1',type)!()
    expect(view.getDirtyChanges('1')['name']?.to).toBe('{"type":"old","name":"乙"}')
    expect(view.getEditingPatch('1')).toEqual({name:'{"type":"old","name":"丙"}'})
    expect(view.captureFieldDiscard('1',type)).toBeUndefined()
    view.captureFieldDiscard('1',{field:'name',path:['name']})!()
    expect(view.hasEditingChanges()).toBe(false)
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(view.rows[0]?.['name']).toBe('{ "type": "old", "name": "甲" }')
    expect(f.saveCalls()).toBe(0)
  })

  it('待新增仅撤回选值，保留显式键和其余新增字段',async()=>{
    const {view}=await start()
    await view.addRowWithIdentity({field:'id',value:'N'},{name:'标题'})
    view.updateEditingValue('N','rank',4)
    view.captureFieldDiscard('N','rank')!()
    expect(view.dirtyTracking.isPendingCreate('N')).toBe(true)
    expect(view.getEditingRow('N')).toMatchObject({id:'N',name:'标题'})
    expect(view.hasEditingChanges('N')).toBe(false)
  })

  it.each(['隐藏','禁写','禁改'])('字段撤回也要按当前原行权限复核 %s',async mode=>{
    const {view}=await start()
    view.updateEditingValue('1','name','未提交')
    const undo=view.captureFieldDiscard('1','name')!
    const access=view.fieldAccess(view.rows[0]!,'name')
    if(mode==='禁改')vi.spyOn(view,'editActionState').mockReturnValue('disabled')
    else vi.spyOn(view,'fieldAccess').mockReturnValue(mode==='隐藏'?{...access,read:'invisible'}:{...access,write:'denied'})
    expect(()=>undo()).toThrow()
    expect(view.captureFieldDiscard('1','name')).toBeUndefined()
    expect(view.getEditingPatch('1')).toEqual({name:'未提交'})
  })

  it('旧撤回动作不动同值重选、重查和回执未知的行',async()=>{
    const f=await start()
    const {view}=f
    view.updateEditingValue('1','name','新')
    const old=view.captureFieldDiscard('1','name')!
    view.updateEditingValue('1','name','one')
    view.updateEditingValue('1','name','新')
    expect(()=>old()).toThrow()
    const reload=view.captureFieldDiscard('1','name')!
    view.discardPendingChanges()
    await view.refresh()
    await view.editRowById('1',{name:'新'})
    expect(()=>reload()).toThrow()
    const beforeSave=view.captureFieldDiscard('1','name')!
    await expect(f.dataSet.saveChanges()).rejects.toThrow('acknowledgement lost')
    expect(()=>beforeSave()).toThrow()
    expect(view.captureFieldDiscard('1','name')).toBeUndefined()
    expect(view.getDirtyChanges('1')['name']?.to).toBe('新')
    expect(f.saveCalls()).toBe(1)
  })
})
