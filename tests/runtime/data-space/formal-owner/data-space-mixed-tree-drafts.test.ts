import {hasDetachedCreateDrafts, type QueryParams} from '@spark-appworks/spark-data'
import {describe, expect, it} from 'vitest'
import {connectedView, DataSpaceFixtureHttpClient} from './runtime-api.fixture'

const tree = (nodeId: string, mode: 'child' | 'parent') => ({nodeId, mode, keyField: 'rowid', parentField: 'parentId'})

function payload(options: Readonly<{originalOnly?: boolean; firstParent?: string; firstSalary?: number; firstRank?: string | number}> = {}) {
  const items = [{rowid: 'ROW-1', parentId: options.firstParent ?? 'ROOT', salary: options.firstSalary ?? 100, rank: options.firstRank ?? 1,
    lingma_sys_key: 'FRESH-TREE-1', lingma_sys_params: {r: ['salary', 'parentId', 'rank'], e: ['salary', 'parentId'], d: true}}]
  if (!options.originalOnly) items.push({rowid: 'ROW-2', parentId: 'ROOT', salary: 210, rank: 2,
    lingma_sys_key: 'FRESH-TREE-2', lingma_sys_params: {r: ['salary', 'parentId', 'rank'], e: ['salary', 'parentId'], d: true}})
  return {primaryKeyField: 'rowid', allowAdd: true, lingma_sys_key: 'TREE-TABLE', data: {Count: items.length, Items: items}}
}

type Setup = Readonly<{
  mode: 'child' | 'parent'
  oneTime?: QueryParams
  later?: 'remove' | 'edit'
  draft?: 'edit' | 'create' | 'move'
  order?: boolean
}>

async function stageTree({mode, oneTime, later = 'edit', draft, order}: Setup) {
  const http = new DataSpaceFixtureHttpClient(), {ds, view} = connectedView(http)
  view.treeConfig = {idField: draft === 'create' ? 'salary' : 'rowid', parentIdField: 'parentId',
    treeMode: mode === 'parent' ? 'nested' : 'flat', ...(order ? {orderField: 'rank'} : {})}
  view.queryConfig = {tree: tree('ROOT', mode)}
  http.result = payload({originalOnly: true})
  await view.loadFromServer(oneTime)
  const originalInput = view.queryContext
  const created = await view.addRow({salary: 200})
  if ('success' in created) throw Error('Expected a staged tree row')
  const id = view.getPkKey(created)
  if (id === undefined) throw Error('Expected the staged key')
  http.saveResult = {maplistadd: [{physical: [{rowid: 'ROW-2', salary: 210, parentId: 'ROOT'}]}]}
  let release = (): void => {}
  http.saveGate = new Promise<void>(resolve => {release = resolve})
  const started = new Promise<void>(resolve => {http.saveStarted = resolve})
  const writing = Promise.allSettled([ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [id]}]})])
  try {
    await Promise.race([started, writing.then(() => {throw Error('Expected the write to reach its owner')})])
    if (later === 'remove') await view.removeRow(id)
    else await view.editRowById(id, {salary: 250})
    if (draft === 'edit') view.updateEditingValue('ROW-1', 'salary', 150)
    if (draft === 'move') view.updateEditingValue('ROW-1', 'parentId', 'LOCAL-PARENT')
    if (draft === 'create') await view.addRowWithIdentity({field: 'rowid', value: 'FIXED'}, {salary: 700})
    view.queryContext = {...originalInput, selection: 'later'}
    view.queryContext = originalInput
    release()
    await writing
    expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
    expect(hasDetachedCreateDrafts(view)).toBe(true)
    http.saveGate = undefined
    return {http, ds, view}
  } catch (cause) {
    release()
    await writing
    ds.destroy()
    throw cause
  }
}

describe('explicit readback of a formal SelfRef tree with pending drafts', () => {
  it.each(['child', 'parent', 'one-time'] as const)('reuses the %s node and direction and saves only with fresh row proof', async mode => {
    const oneTime = mode === 'one-time' ? {tree: tree('FOCUS', 'parent')} : undefined
    const {http, ds, view} = await stageTree({mode: mode === 'one-time' ? 'child' : mode, draft: 'edit', ...(oneTime ? {oneTime} : {})})
    try {
      http.result = payload()
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      const last = http.queryRequests.at(-1)?.data
      expect(last).toMatchObject({nodeid: mode === 'one-time' ? 'FOCUS' : 'ROOT', type: mode === 'one-time' ? 'parent' : mode,
        Table: [{Name: 'Payroll', OutputType: 'SelfRefData'}]})
      expect(last).not.toHaveProperty('PageParam')
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(view.getEditingPatch('ROW-2')).toEqual({salary: 250})
      expect(http.saveRequests).toHaveLength(1)
      http.saveResult = {maplistedit: [{physical: [{rowid: 'ROW-1', salary: 150}, {rowid: 'ROW-2', salary: 250}]}]}
      expect((await ds.saveChanges({views: [view]})).success).toBe(true)
      expect(JSON.stringify(http.saveRequests[1]?.data)).toContain('FRESH-TREE-1')
      expect(JSON.stringify(http.saveRequests[1]?.data)).toContain('FRESH-TREE-2')
    } finally {ds.destroy()}
  })

  it.each(['node moved', 'local move', 'node alias collision'] as const)('keeps the original working state on %s', async problem => {
    const {http, ds, view} = await stageTree({mode: 'parent', draft: problem === 'node moved' ? 'edit' : problem === 'local move' ? 'move' : 'create'})
    try {
      http.result = payload(problem === 'node moved' ? {firstParent: 'OTHER'} : problem === 'node alias collision' ? {firstSalary: 700} : {})
      const before = http.queryRequests.length, rows = view.rows
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'failed'})
      expect(http.queryRequests).toHaveLength(before + 1)
      expect(view.rows).toBe(rows)
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it('only restores a detached deletion in its original tree and clears that node from the cache', async () => {
    const {http, ds, view} = await stageTree({mode: 'child', oneTime: {tree: tree('ROOT', 'parent')}, later: 'remove'})
    try {
      http.result = payload()
      await view.loadFromServer({tree: tree('OTHER', 'parent')})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(view.rows.some(row => row['rowid'] === 'ROW-2')).toBe(true)
      await view.loadFromServer({tree: tree('ROOT', 'parent')})
      expect(hasDetachedCreateDrafts(view)).toBe(false)
      expect(view.dirtyTracking.isPendingDelete('ROW-2')).toBe(true)
      expect(view.rows.map(row => row['rowid'])).toEqual(['ROW-1'])
      expect(view.treeManager?.getAllNodes().map(row => row.id)).toEqual(['ROW-1'])
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it('leaves a detached node pending when the original branch does not contain it', async () => {
    const {http, ds, view} = await stageTree({mode: 'child', draft: 'edit'})
    try {
      http.result = payload({originalOnly: true})
      const before = http.queryRequests.length
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(http.queryRequests).toHaveLength(before + 1)
      expect(http.queryRequests.at(-1)?.data).toMatchObject({nodeid: 'ROOT', type: 'child'})
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(view.getEditingPatch('ROW-2')).toBeUndefined()
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it('invalidates the tree read when the display mode changes and returns during it', async () => {
    const {http, ds, view} = await stageTree({mode: 'child', draft: 'edit'})
    let release = (): void => {}
    http.queryGate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {http.queryStarted = resolve})
    http.result = payload()
    const reading = view.requestRefresh({defer: false})
    try {
      await Promise.race([started, reading.then(() => {throw Error('Expected the tree read to reach its owner')})])
      const oldRows = view.rows
      view.treeMode = 'nested'
      view.treeMode = 'flat'
      release()
      expect(await reading).toMatchObject({success: false, refreshStatus: 'invalidated'})
      expect(view.rows).toBe(oldRows)
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {release(); await reading; ds.destroy()}
  })

  it('keeps the existing tree cache when fresh rows cannot be projected', async () => {
    const {http, ds, view} = await stageTree({mode: 'parent', draft: 'edit', order: true})
    try {
      const cache = view.treeManager
      if (!cache) throw new Error('fixture tree cache is missing')
      const node = cache.getNode('ROW-1'), oldRows = view.rows
      expect(node).toBeDefined()
      http.result = payload({firstRank: 'invalid'})
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'failed',
        message: expect.stringContaining('TREE_ORDER_FIELD')})
      expect(view.rows).toBe(oldRows)
      expect(cache.getNode('ROW-1')).toBe(node)
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
    } finally {ds.destroy()}
  })
})
