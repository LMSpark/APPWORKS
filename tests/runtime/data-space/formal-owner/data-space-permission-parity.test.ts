import { describe, expect, it } from 'vitest'
import type { DataRow } from '@spark-appworks/spark-data'
import { DataSpaceRowPermission, DataSpaceQueryTable, DataSpaceQueryContext } from '@spark-appworks/spark-data'
import { DataSpaceFixtureHttpClient, connectedView } from './runtime-api.fixture'

function queryContext(rows: readonly Record<string, unknown>[], allowAdd = false) {
  const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Orders' })
  return new DataSpaceQueryContext({ identity: table.identity, snapshot: table.applyResult({ Result: {
    data: rows, primaryKeyFields: 'id', allowAdd,
  } }), scope: 'scope', readScope: () => 'scope' })
}

describe('SPARK query context permission baseline', () => {
  it('strips permission wire fields from consumer rows but retains both channels internally', () => {
    const context = queryContext([{ id: 0, lingma_sys_key: 'secret', lingma_sys_params: { h: ['name'], e: ['name'], r: ['name'], d: true } }], true)
    expect(context.rows).toEqual([{ id: 0 }])
    expect(context.fieldAccess(' 0 ', 'name')).toMatchObject({ read: 'invisible', write: 'allowed', required: true })
    expect(context.editActionState(0)).toBe('enabled')
    expect(context.deleteActionState('0', false)).toBe('disabled')
    expect(context.addActionState()).toBe('enabled')
  })

  it.each([undefined, null, '', '   '].map(key => ({ key })))('does not address keyless rows with $key', ({ key }) => {
    const context = queryContext([{ lingma_sys_params: { e: ['name'], d: true } }])
    expect(context.editActionState(key)).toBe('disabled')
    expect(context.deleteActionState(key)).toBe('disabled')
    expect(context.viewActionState(key)).toBe('disabled')
  })

  it('rejects duplicate normalized identities without selecting a row or draft template', () => {
    const context = queryContext([{ id: 1, lingma_sys_params: { e: ['name'], d: true } },
      { id: ' 1 ', lingma_sys_params: { r: ['name'], e: ['name'], d: true } }])
    expect(context.editActionState('1')).toBe('hidden')
    expect(context.deleteActionState(1)).toBe('hidden')
    expect(context.viewActionState(' 1 ')).toBe('disabled')
    expect(context.fieldAccess(1, 'name')).toMatchObject({ read: 'invisible', write: 'denied', required: false })
  })

  it.each([undefined, null, '', '   ', 'missing'])('denies fields for unreturned key %s without copying the first row', key => {
    const context = queryContext([{ id: '1', lingma_sys_params: { m: ['name'], e: ['name'], r: ['name'] } }], false)
    expect(context.addActionState()).toBe('hidden')
    expect(context.fieldAccess(key, 'name')).toMatchObject({ read: 'invisible', write: 'denied', required: false })
    expect(context.editActionState('missing')).toBe('hidden')
    expect(context.viewActionState('missing')).toBe('disabled')
  })

  it('does not authorize absent rows from an empty result or independent add permission', () => {
    const context = queryContext([], true)
    expect(context.addActionState()).toBe('enabled')
    expect(context.fieldAccess(undefined, 'name')).toMatchObject({ write: 'denied', required: false })
    expect(context.fieldAccess('missing', 'name')).toMatchObject({ write: 'denied', required: false })
  })

  it('keeps returned row permissions independent of first row order', () => {
    const rows = [{ id: '1', lingma_sys_params: { e: ['name'], r: ['name'] } },
      { id: '2', lingma_sys_params: { h: ['name'] } }]
    const first = queryContext(rows)
    const reversed = queryContext([...rows].reverse())
    for (const key of ['1', '2', 'missing']) {
      expect(first.fieldAccess(key, 'name')).toEqual(reversed.fieldAccess(key, 'name'))
    }
  })

  it('does not conflate unique returned row membership with edit permission', () => {
    const context = queryContext([{ id: false, lingma_sys_params: {} }])
    expect(context.viewActionState('false')).toBe('enabled')
    expect(context.editActionState(false)).toBe('hidden')
    expect(context.viewActionState(false, false)).toBe('disabled')
  })

  it.each(['OrderKey', ''])('does not authorize conventional ids when the declared key is %s and absent', primaryKeyField => {
    const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Orders' })
    const context = new DataSpaceQueryContext({ identity: table.identity, scope: 'scope', readScope: () => 'scope',
      snapshot: table.applyResult({ Result: { primaryKeyField, data: [{ id: 'other', rowid: 'row',
        lingma_sys_params: { e: ['name'], d: true, c: true } }] } }) })
    expect(context.rows).toEqual([{ id: 'other', rowid: 'row' }])
    for (const key of ['other', 'row']) {
      expect(context.editActionState(key)).toBe('hidden')
      expect(context.deleteActionState(key)).toBe('hidden')
      expect(context.createChildActionState(key)).toBe('hidden')
      expect(context.fieldAccess(key, 'name').write).toBe('denied')
    }
  })

  it('rejects cross-resource and stale scope use', () => {
    const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Orders' })
    let scope = 'first'
    const context = new DataSpaceQueryContext({ identity: table.identity, snapshot: table.applyResult({ Result: { data: [] } }),
      scope, readScope: () => scope })
    expect(() => context.assertIdentity({ scenarioId: 'OTHER', metaName: 'Orders' })).toThrow('IDENTITY')
    expect(() => context.assertIdentity({ scenarioId: 'SCENE', metaName: 'OtherModel' })).toThrow('IDENTITY')
    scope = 'next'
    expect(() => context.addActionState()).toThrow('STALE')
    expect(() => context.rows).toThrow('STALE')
  })

  it('invalidates all access to a disposed result', () => {
    const context = queryContext([])
    context.invalidate()
    expect(() => context.fieldAccess(undefined, 'name')).toThrow('STALE')
    expect(() => context.viewActionState('1')).toThrow('STALE')
  })

  it('keeps a prior query baseline when the same table registers later rows', () => {
    const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Orders' })
    const first = new DataSpaceQueryContext({ identity: table.identity, scope: 'scope', readScope: () => 'scope',
      snapshot: table.applyResult({ Result: { primaryKeyFields: 'id', allowAdd: false,
        data: [{ id: '1', name: 'old', lingma_sys_params: { e: ['name'] } }] } }) })
    const second = new DataSpaceQueryContext({ identity: table.identity, scope: 'scope', readScope: () => 'scope',
      snapshot: table.applyResult({ Result: { primaryKeyFields: 'id', allowAdd: true,
        data: [{ id: '1', name: 'new', lingma_sys_params: { h: ['name'] } }] } }) })
    expect(first.rows[0]).toEqual({ id: '1', name: 'old' })
    expect(first.fieldAccess('1', 'name')).toMatchObject({ read: 'visible', write: 'allowed' })
    expect(first.allowAdd).toBe(false)
    expect(second.fieldAccess('1', 'name')).toMatchObject({ read: 'invisible', write: 'denied' })
    expect(second.allowAdd).toBe(true)
  })
})

describe('SPARK sparse row permission parity', () => {
  it('accepts the backend default-edit row without r and self-reference rows with c', () => {
    const editableRow = { id: 'editable', lingma_sys_params: { e: ['name'], h: [], m: [], d: true } } satisfies DataRow
    const parentRow = { id: 'parent', lingma_sys_params: { e: [], h: [], m: [], d: false, c: true } } satisfies DataRow
    const context = queryContext([editableRow, parentRow])
    expect(context.fieldAccess('editable', 'name')).toMatchObject({ write: 'allowed', required: false })
    expect(context.deleteActionState('editable')).toBe('enabled')
    expect(context.createChildActionState('editable')).toBe('hidden')
    expect(context.editActionState('parent')).toBe('hidden')
    expect(context.createChildActionState('parent')).toBe('enabled')
    expect(context.addActionState()).toBe('hidden')
  })

  it.each([true, false, undefined, null, 'true', 1])('only accepts explicit child permission %s', c => {
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_params: { c, e: ['name'], d: true } } })
    expect(permission.allowAddChild()).toBe(c === true)
  })

  it('never derives child permission from missing auth or existing fields', () => {
    expect(new DataSpaceRowPermission({ row: {} }).allowAddChild()).toBe(false)
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_params: { c: true } } })
    expect(permission.allowAddChild()).toBe(true)
    expect(permission.allowEdit()).toBe(false)
    expect(permission.allowDelete()).toBe(false)
  })

  it('projects child permission from the unique parent snapshot independently of add and edit', () => {
    const context = queryContext([{ id: 0, lingma_sys_params: { c: true } },
      { id: 1, lingma_sys_params: { c: false, e: ['name'], d: true } },
      { id: 2, lingma_sys_params: { c: true } }, { id: '2', lingma_sys_params: { c: true } }])
    expect(context.createChildActionState(0)).toBe('enabled')
    expect(context.createChildActionState(0, false)).toBe('disabled')
    expect(context.createChildActionState(1)).toBe('hidden')
    expect(context.createChildActionState(2)).toBe('hidden')
    expect(context.createChildActionState('missing')).toBe('hidden')
    expect(context.createChildActionState(undefined)).toBe('disabled')
    expect(context.addActionState()).toBe('hidden')
    context.invalidate()
    expect(() => context.createChildActionState(0)).toThrow('STALE')
  })

  it('captures child permission before the input row changes', () => {
    const row = { lingma_sys_params: { c: true } }
    const permission = new DataSpaceRowPermission({ row })
    row.lingma_sys_params.c = false
    expect(permission.allowAddChild()).toBe(true)
  })

  it.each(Array.from({ length: 16 }, (_, channels) => ({ channels }))
    .filter(({ channels }) => !(channels & 1) || Boolean(channels & 2)))('preserves backend R-subset-E channel combinations $channels', ({ channels }) => {
    const required = Boolean(channels & 1)
    const editable = Boolean(channels & 2)
    const hidden = Boolean(channels & 4)
    const masked = Boolean(channels & 8)
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_params: {
      r: required ? ['field'] : [], e: editable ? ['field'] : [],
      h: hidden ? ['field'] : [], m: masked ? ['field'] : [],
    } } })
    const writable = editable
    expect(permission.fieldAccess('field')).toEqual({
      read: hidden ? 'invisible' : masked ? 'masked' : 'visible',
      write: writable ? 'allowed' : 'denied',
      component: writable ? 'editable' : hidden ? 'hidden' : 'readonly',
      required, writeMode: writable ? required ? 'required' : 'editable' : 'readonly',
    })
    expect(permission.allowEdit()).toBe(writable)
  })

  it('does not require a field outside the actual E write whitelist', () => {
    const permission = new DataSpaceRowPermission({row:{lingma_sys_params:{r:['orphan'],e:[]}}})
    expect(permission.fieldAccess('orphan')).toMatchObject({write:'denied',required:false,writeMode:'readonly'})
  })

  it('projects independent channels and required writes without inventing visibility rules', () => {
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_params: {
      r: ['required'], e: ['hidden', 'masked', 'required'], h: ['hidden', 'overlap'],
      m: ['masked', 'overlap'], d: true,
    } } })
    expect(permission.fieldAccess('hidden')).toEqual({ read: 'invisible', write: 'allowed',
      component: 'editable', required: false, writeMode: 'editable' })
    expect(permission.fieldAccess('masked').read).toBe('masked')
    expect(permission.fieldAccess('required')).toMatchObject({ required: true, write: 'allowed', writeMode: 'required' })
    expect(permission.fieldAccess('overlap')).toMatchObject({ read: 'invisible', write: 'denied', component: 'hidden' })
    expect(permission.fieldAccess('omitted')).toMatchObject({ read: 'visible', write: 'denied' })
    expect(permission.allowEdit()).toBe(true)
    expect(permission.allowDelete()).toBe(true)
  })

  it('keeps empty sparse sets visible but denies editing and deletion', () => {
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_params: {} } })
    expect(permission.fieldAccess('name')).toMatchObject({ read: 'visible', write: 'denied' })
    expect(permission.allowEdit()).toBe(false)
    expect(permission.allowDelete()).toBe(false)
  })

  it.each(['visible', 'invisible', 'masked'] as const)('keeps backend required fields editable with %s read state', read => {
    const context = queryContext([{ id: '1', name: null, lingma_sys_params: { r: ['name'], e: ['name'],
      h: read === 'invisible' ? ['name'] : [], m: read === 'masked' ? ['name'] : [] } }])
    expect(context.fieldAccess('1', 'name')).toEqual({ read, write: 'allowed',
      component: 'editable', required: true, writeMode: 'required' })
    expect(context.editActionState('1')).toBe('enabled')
  })

  it.each([
    { policy: 'allow', keyed: false, read: 'visible', write: 'allowed' },
    { policy: 'deny', keyed: false, read: 'invisible', write: 'denied' },
    { policy: 'visible-readonly', keyed: false, read: 'visible', write: 'denied' },
    { policy: 'deny-when-system-key', keyed: false, read: 'visible', write: 'allowed' },
    { policy: 'deny-when-system-key', keyed: true, read: 'invisible', write: 'denied' },
  ] as const)('respects missing auth $policy keyed=$keyed', ({ policy, keyed, read, write }) => {
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_key: keyed ? 'token' : '' }, missingAuthPolicy: policy })
    expect(permission.fieldAccess('name')).toMatchObject({ read, write })
    expect(permission.allowEdit()).toBe(write === 'allowed')
    expect(permission.allowDelete()).toBe(write === 'allowed')
  })

  it('rejects string deletion flags and keeps string-only channel members', () => {
    const permission = new DataSpaceRowPermission({ row: { lingma_sys_params: {
      r: [12, null], e: ['name', false], h: 'name', m: null, d: 'false',
    } } })
    expect(permission.fieldAccess('name')).toMatchObject({ read: 'visible', write: 'allowed', required: false })
    expect(permission.allowDelete()).toBe(false)
  })

  it.each([true, false, undefined, null, 'true', 'false', 1, 0])('requires explicit deletion permission %s', d => {
    const context = queryContext([{id: 1, lingma_sys_params: {d, e: ['name'], c: true}}])
    expect(context.deleteActionState(1)).toBe(d === true ? 'enabled' : 'hidden')
  })

  it('captures permission sets so later row edits cannot change the baseline', () => {
    const editable = ['name']
    const row = { lingma_sys_params: { e: editable, d: true } }
    const permission = new DataSpaceRowPermission({ row })
    editable.length = 0
    row.lingma_sys_params.d = false
    expect(permission.allowEdit()).toBe(true)
    expect(permission.allowDelete()).toBe(true)
  })
})

describe('同一行键在实体和只读结果中的查询权限', () => {
  const samples = [
    {label: '缺载荷', wire: {}, read: 'visible', write: 'allowed'},
    {label: '空值', wire: {lingma_sys_params: null}, read: 'visible', write: 'allowed'},
    {label: '空对象', wire: {lingma_sys_params: {}}, read: 'visible', write: 'denied'},
    {label: '仅必填', wire: {lingma_sys_params: {r: ['name']}}, read: 'visible', write: 'denied'},
    {label: '隐藏且可改', wire: {lingma_sys_params: {h: ['name'], e: ['name']}}, read: 'invisible', write: 'allowed'},
    {label: '脱敏只读', wire: {lingma_sys_params: {m: ['name']}}, read: 'masked', write: 'denied'},
  ] as const

  // 记录当前实体兼容策略，不能据此认定服务方允许缺载荷写入。
  it.each(samples)('实体 $label 有无系统键均按本次结果取值', ({wire, read, write}) => {
    for (const key of [{}, {lingma_sys_key: 'fixture'}]) {
      const context = queryContext([{id: 'K', name: null, ...key, ...wire}])
      const row = context.rows[0]!
      expect(row).toEqual({id: 'K', name: null})
      expect(context.fieldAccess('K', 'name')).toMatchObject({read, write, required: false})
      expect(context.readFieldAccess(row, 'name')).toBe(read)
      expect(context.readFieldAccess({...row}, 'name')).toBe('invisible')
      expect(context.createChildActionState('K')).toBe('hidden')
      context.invalidate()
      expect(() => context.fieldAccess('K', 'name')).toThrow('SPARK_QUERY_CONTEXT_STALE')
    }
  })

  for (const resultKind of ['join', 'navigation', 'hierarchy'] as const) {
    it.each(samples)(`${resultKind} 投影 $label 不产生实体动作`, ({wire, read}) => {
      const table = new DataSpaceQueryTable({scenarioId: 'SCENE', metaName: 'Orders'})
      const snapshot = table.applyResult({Result: {primaryKeyFields: 'id', allowAdd: true,
        data: [{id: 'K', name: null, lingma_sys_key: 'fixture', ...wire}]}})
      const context = new DataSpaceQueryContext({identity: table.identity, snapshot, resultKind,
        scope: 'scope', readScope: () => 'scope'})
      const row = context.rows[0]!
      expect(context.readFieldAccess(row, 'name')).toBe(read)
      expect(context.readFieldAccess({...row}, 'name')).toBe('invisible')
      expect(context.addActionState()).toBe('hidden')
      expect(context.editActionState('K')).toBe('hidden')
      expect(context.deleteActionState('K')).toBe('hidden')
      expect(context.fieldAccess('K', 'name').write).toBe('denied')
      expect(() => context.buildSaveRequest({changed: [{id: 'K', name: 'new'}]})).toThrow(/RESULT_READONLY/)
    })
  }
})

it.each([false, 0, '', '{}', []].map(raw => ({raw})))('同批次有非法权限载荷时拒绝整次查询 $raw', ({raw}) => {
  expect(() => queryContext([
    {id: 'first', lingma_sys_params: {e: ['name']}},
    {id: 'second', lingma_sys_key: 'fixture', lingma_sys_params: raw},
  ])).toThrow('SPARK_ROW_PERMISSION_FORMAT')
})

it.each([true, false, 'false', 1, null, undefined])('separates root grant %j from explicit parent permission', raw => {
  const table = new DataSpaceQueryTable({scenarioId: 'SCENE', metaName: 'Orders'})
  const snapshot = table.applyResult({Result: {primaryKeyField: 'id', allowAdd: raw,
    data: [{id: 'P', lingma_sys_params: {c: true}}, {id: 'Q', lingma_sys_params: {c: false}}]}})
  const context = new DataSpaceQueryContext({identity: table.identity, snapshot, scope: 'scope', readScope: () => 'scope'})
  expect(context.newRowFieldAccess('name').write).toBe(raw === true ? 'allowed' : 'denied')
  expect(context.createChildActionState('P')).toBe('enabled')
  expect(context.createChildActionState('Q')).toBe('hidden')
})

it.each(['false', 'true', '0', 1, {}, [true]].map(raw => ({raw})))(
  'does not create a draft from a non-boolean table grant %j', async ({raw}) => {
    const http = new DataSpaceFixtureHttpClient()
    http.result = {primaryKeyField: 'rowid', allowAdd: raw, lingma_sys_key: 'TABLE-KEY',
      data: {Items: [{rowid: 'ROW-1', salary: 100, lingma_sys_params: {e: ['salary'], c: true}}], Count: 1}}
    const {ds, view} = connectedView(http)
    try {
      await view.loadFromServer()
      expect(view.addActionState()).toBe('hidden')
      await expect(view.addRow({})).rejects.toThrow('DATA_VIEW_ADD_DISABLED')
      await expect(view.addRow({salary: 200})).rejects.toThrow('DATA_VIEW_NEW_ROW_FIELD_DENIED')
      await expect(view.addRowWithIdentity({field: 'rowid', value: 'NEW'}, {salary: 300})).rejects.toThrow('DATA_VIEW_ADD_DISABLED')
      expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(view.rows).toHaveLength(1)
      expect(http.saveRequests).toHaveLength(0)
    } finally {ds.destroy()}
  })
