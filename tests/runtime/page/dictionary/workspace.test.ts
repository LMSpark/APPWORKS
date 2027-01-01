// @vitest-environment node
import {describe, expect, it, vi} from 'vitest'
import {RequestState} from '@spark-appworks/spark-data'
import {DictionarySchema} from '@spark-appworks/spark-reference-data'
import {DictionaryHttp, fixture, initialDefinition, initialEntry} from './workspace.fixture'

describe('Dictionary resource through formal DataViews', () => {
  it('opens and saves a readable selected dictionary from another application without changing its AppId', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictType']![0]!['AppId'] = 'OTHER-APP'
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      expect(workspace.definition.rows).toHaveLength(1)
      expect(workspace.definition.rows[0]?.['AppId']).toBe('OTHER-APP')
      workspace.definition.updateEditingValue('D1', 'TypeName', '跨应用可读字典')
      await workspace.saveDesign()
      expect(http.records['_Base_DictType']![0]).toMatchObject({rowid: 'D1', AppId: 'OTHER-APP', TypeName: '跨应用可读字典'})
      const payload = http.saves[0]!.data as Array<{TableName: string; CrudModel: {Changed: Array<Record<string, unknown>>}}>
      expect(payload).toHaveLength(1)
      expect(payload[0]!.TableName).toBe('_Base_DictType')
      expect(payload[0]!.CrudModel.Changed[0]).toMatchObject({rowid: 'D1', TypeName: '跨应用可读字典'})
      expect(payload[0]!.CrudModel.Changed[0]).not.toHaveProperty('AppId')
    } finally {dataSet.destroy()}
  })

  it('initializes creation time once for a new dictionary definition through its native DataView', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictType'] = []
    http.records['_Base_DictData'] = []
    const {workspace, dataSet} = fixture(http, true)
    try {
      await workspace.load()
      const created = workspace.definition.getEditingRow('D1')
      const createdAt = created?.['crttime']
      expect(createdAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
      expect(created?.['AppId']).toBe('')
      workspace.definition.updateEditingValue('D1', 'AppId', 'APP')
      workspace.definition.updateEditingValue('D1', 'TypeName', '新字典')
      workspace.definition.updateEditingValue('D1', 'functiondesc', '正式新增时间合同')
      await workspace.saveDesign()
      expect(workspace.definition.getEditingRow('D1')?.['crttime']).toBe(createdAt)
      const payload = http.saves[0]!.data as Array<{TableName: string; CrudModel: {Added: Array<Record<string, unknown>>}}>
      expect(payload[0]!.TableName).toBe('_Base_DictType')
      expect(payload[0]!.CrudModel.Added[0]?.['crttime']).toBe(createdAt)
    } finally {dataSet.destroy()}
  })

  it('requires an application selection before saving a new definition and preserves creation time', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictType'] = []
    http.records['_Base_DictData'] = []
    const {workspace, dataSet} = fixture(http, true)
    try {
      await workspace.load()
      const createdAt = workspace.definition.getEditingRow('D1')?.['crttime']
      workspace.definition.updateEditingValue('D1', 'TypeName', '缺少应用')
      workspace.definition.updateEditingValue('D1', 'functiondesc', '必须先选择应用')
      await expect(workspace.saveDesign()).rejects.toThrow('新建字典必须选择所属应用')
      expect(http.saves).toHaveLength(0)
      workspace.definition.updateEditingValue('D1', 'AppId', 'APP-SELECTED')
      await workspace.saveDesign()
      expect(http.records['_Base_DictType']![0]).toMatchObject({rowid: 'D1', AppId: 'APP-SELECTED', crttime: createdAt})
    } finally {dataSet.destroy()}
  })

  it('rejects changing AppId on an existing definition without submitting a reassignment', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.definition.updateEditingValue('D1', 'AppId', 'OTHER-APP')
      await expect(workspace.saveDesign()).rejects.toThrow('字典所属应用不可修改')
      expect(http.saves).toHaveLength(0)
      expect(http.records['_Base_DictType']![0]?.['AppId']).toBe('APP')
    } finally {dataSet.destroy()}
  })

  it.each(['', null])('preserves a historical AppId value %j while saving other fields on an existing definition', async appId => {
    const http = new DictionaryHttp()
    http.records['_Base_DictType']![0]!['AppId'] = appId
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      workspace.definition.updateEditingValue('D1', 'TypeName', '共享字典')
      await workspace.saveDesign()
      expect(http.records['_Base_DictType']![0]).toMatchObject({rowid: 'D1', AppId: appId, TypeName: '共享字典'})
      const payload = http.saves[0]!.data as Array<{CrudModel: {Changed: Array<Record<string, unknown>>}}>
      expect(payload[0]!.CrudModel.Changed[0]).not.toHaveProperty('AppId')
    } finally {dataSet.destroy()}
  })

  it('requires AppId to remain formally readable on an existing definition', async () => {
    const {workspace, dataSet, http} = fixture()
    http.hidden = ['AppId']
    try {
      await expect(workspace.load()).rejects.toThrow('字典所属应用不可读或缺少正式字段')
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('keeps a new entry creation time stable and out of the sort-only existing-row patch', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData']![0]!['ordIdx'] = 5
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      await workspace.addEntry()
      const createdId = workspace.entries.getPkKey(workspace.entries.currentRow!)!
      const createdAt = workspace.entries.getEditingRow(createdId)?.['crttime']
      expect(createdAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
      workspace.entries.updateEditingValue(createdId, 'val', 'new')
      workspace.entries.updateEditingValue(createdId, 'txt', '新条目')
      expect(workspace.canApplyDisplayedOrder).toBe(true)
      await workspace.applyDisplayedOrder()
      expect(workspace.entries.getEditingRow(createdId)?.['crttime']).toBe(createdAt)
      await workspace.saveData()
      expect(workspace.entries.getEditingRow(createdId)?.['crttime']).toBe(createdAt)
      const payload = http.saves[0]!.data as Array<{TableName: string; CrudModel: {
        Added: Array<Record<string, unknown>>; Changed: Array<Record<string, unknown>>
      }}>
      expect(payload[0]!.TableName).toBe('_Base_DictData')
      expect(payload[0]!.CrudModel.Added[0]?.['crttime']).toBe(createdAt)
      expect(payload[0]!.CrudModel.Changed.map(row => Object.fromEntries(Object.entries(row)
        .filter(([field]) => !field.startsWith('lingma_sys_'))))).toEqual([{rowid: 'E1', ordIdx: 1}])
    } finally {dataSet.destroy()}
  })

  it('applies only the displayed order through entry edits and persists the default query order', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData'] = [
      {...initialEntry, rowid: 'C', ordIdx: 1, val: 'C'},
      {...initialEntry, rowid: 'A', ordIdx: 2, val: 'A'},
      {...initialEntry, rowid: 'B', ordIdx: 3, val: 'B'},
    ]
    const {workspace, dataSet} = fixture(http)
    let destroyed = false
    try {
      await workspace.load()
      expect(workspace.entries.rows.map(row => row['rowid'])).toEqual(['C', 'A', 'B'])
      await workspace.entries.setSort([{field: 'val', direction: 'asc'}])
      expect(workspace.entries.rows.map(row => row['rowid'])).toEqual(['A', 'B', 'C'])
      const readsBeforeApply = http.reads.length

      expect(workspace.canApplyDisplayedOrder).toBe(true)
      await workspace.applyDisplayedOrder()

      expect(http.reads).toHaveLength(readsBeforeApply)
      expect(http.saves).toHaveLength(0)
      expect(workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['ordIdx'])).toEqual([1, 2, 3])
      expect(workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['val'])).toEqual(['A', 'B', 'C'])
      await workspace.applyDisplayedOrder()
      expect(http.saves).toHaveLength(0)
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      const submitted = http.saves[0]!.data as Array<{TableName: string; CrudModel: {Changed: Array<Record<string, unknown>>}}>
      expect(submitted).toHaveLength(1)
      expect(submitted[0]!.TableName).toBe('_Base_DictData')
      expect(submitted[0]!.CrudModel.Changed.map(row => Object.fromEntries(Object.entries(row)
        .filter(([field]) => !field.startsWith('lingma_sys_'))))).toEqual([
        {rowid: 'A', ordIdx: 1}, {rowid: 'B', ordIdx: 2}, {rowid: 'C', ordIdx: 3},
      ])
      expect(http.saves[0]!.data).toHaveLength(1)

      dataSet.destroy()
      destroyed = true
      const reopened = fixture(http)
      await reopened.workspace.load()
      expect(reopened.workspace.entries.rows.map(row => row['rowid'])).toEqual(['A', 'B', 'C'])
      reopened.dataSet.destroy()
    } finally { if (!destroyed) dataSet.destroy() }
  })

  it.each(['denied', 'hidden'] as const)('rejects displayed-order preflight when ordIdx is %s without changing any overlay or issuing a write', async protection => {
    const {workspace, dataSet, http} = fixture()
    http[protection] = ['ordIdx']
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '已有草稿')
      const before = workspace.entries.getEditingRow('E1')
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(workspace.entries.getEditingRow('E1')).toEqual(before)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('preflights every displayed row before writing when only the later row is denied', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData'] = [
      {...initialEntry, rowid: 'A', ordIdx: 10, val: 'A'},
      {...initialEntry, rowid: 'B', ordIdx: 20, val: 'B'},
      {...initialEntry, rowid: 'C', ordIdx: 30, val: 'C'},
    ]
    http.deniedByRow['C'] = ['ordIdx']
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      expect(workspace.entries.fieldAccess(workspace.entries.rows[0]!, 'ordIdx').write).toBe('allowed')
      expect(workspace.entries.fieldAccess(workspace.entries.rows.at(-1)!, 'ordIdx').write).toBe('denied')
      const before = workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['ordIdx'])
      expect(before).toEqual([10, 20, 30])
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['ordIdx'])).toEqual(before)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('reports no displayed-order command for an empty loaded collection', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData'] = []
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      const readsBefore = http.reads.length
      expect(workspace.entries.rows).toEqual([])
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await workspace.applyDisplayedOrder()
      expect(http.reads).toHaveLength(readsBefore)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('ranks only loaded displayed IDs when the formal result reports unloaded rows', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData'] = [
      {...initialEntry, rowid: 'C', ordIdx: 10, val: 'C'},
      {...initialEntry, rowid: 'A', ordIdx: 20, val: 'A'},
      {...initialEntry, rowid: 'B', ordIdx: 30, val: 'B'},
    ]
    http.responseLimit = 2
    const {workspace, dataSet} = fixture(http)
    try {
      workspace.entries.queryConfig = {...workspace.entries.queryConfig, allPages: false}
      await workspace.load()
      expect(workspace.entries.rows.map(row => row['rowid'])).toEqual(['C', 'A'])
      expect(workspace.entries.total).toBe(3)
      expect(workspace.entries.rows.map(row => row['ordIdx'])).toEqual([10, 20])
      const readsBefore = http.reads.length
      expect(workspace.canApplyDisplayedOrder).toBe(true)
      await workspace.applyDisplayedOrder()
      expect(http.reads).toHaveLength(readsBefore)
      expect(workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['ordIdx']))
        .toEqual([1, 2])
      expect(workspace.entries.getEditingRow('B')).toBeNull()
      expect(http.records['_Base_DictData']!.find(row => row['rowid'] === 'B')?.['ordIdx']).toBe(30)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('keeps an unrelated edit and a stable pending create in the same native DataView batch', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData']![0]!['ordIdx'] = 7
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '保留的无关草稿')
      await workspace.addEntry()
      const createdId = workspace.entries.getPkKey(workspace.entries.currentRow!)!
      const createdRow = workspace.entries.getEditingRow(createdId)
      workspace.entries.updateEditingValue(createdId, 'val', 'new')
      workspace.entries.updateEditingValue(createdId, 'txt', '新条目')
      expect(workspace.canApplyDisplayedOrder).toBe(true)
      await workspace.applyDisplayedOrder()
      await workspace.applyDisplayedOrder()
      expect(workspace.entries.getPkKey(workspace.entries.currentRow!)).toBe(createdId)
      expect(workspace.entries.getEditingRow(createdId)).toMatchObject({ordIdx: 2})
      expect(workspace.entries.getEditingRow('E1')).toMatchObject({exVal_4: '保留的无关草稿', ordIdx: 1})
      expect(createdRow?.['rowid']).toBe(createdId)
      expect(http.saves).toHaveLength(0)
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      expect(http.saves[0]!.data).toHaveLength(1)
      expect(http.saves[0]!.data).toMatchObject([{TableName: '_Base_DictData', CrudModel: {
        Added: [expect.objectContaining({ordIdx: 2})],
        Changed: [{rowid: 'E1', exVal_4: '保留的无关草稿', ordIdx: 1}],
      }}])
    } finally {dataSet.destroy()}
  })

  it('cancels displayed-order overlays by rereading the original entry values', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData'] = [
      {...initialEntry, rowid: 'C', ordIdx: 1, val: 'C'},
      {...initialEntry, rowid: 'A', ordIdx: 2, val: 'A'},
      {...initialEntry, rowid: 'B', ordIdx: 3, val: 'B'},
    ]
    const {workspace, dataSet} = fixture(http)
    try {
      await workspace.load()
      await workspace.entries.setSort([{field: 'val', direction: 'asc'}])
      expect(workspace.canApplyDisplayedOrder).toBe(true)
      await workspace.applyDisplayedOrder()
      await workspace.load(true)
      expect(Object.fromEntries(workspace.entries.rows.map(row => [row['rowid'], row['ordIdx']]))).toEqual({A: 2, B: 3, C: 1})
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('rejects declared ordIdx bounds before writing any displayed-order overlay', async () => {
    const http = new DictionaryHttp()
    http.records['_Base_DictData'] = [
      {...initialEntry, rowid: 'A', ordIdx: 10, val: 'A'},
      {...initialEntry, rowid: 'B', ordIdx: 20, val: 'B'},
      {...initialEntry, rowid: 'C', ordIdx: 30, val: 'C'},
    ]
    const {workspace, dataSet} = fixture(http, false, 'SCENE', [], {max: 2})
    try {
      await workspace.load()
      const before = workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['ordIdx'])
      expect(before).toEqual([10, 20, 30])
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(workspace.entries.rows.map(row => workspace.entries.getEditingRow(workspace.entries.getPkKey(row)!)?.['ordIdx'])).toEqual(before)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('rejects a failed or wrong-scope query result before displayed-order edits', async () => {
    const failed = fixture()
    failed.http.failReads = true
    try {
      await expect(failed.workspace.load()).rejects.toThrow('读取失败')
      const failedReads = failed.http.reads.length
      expect(failed.workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => failed.workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(failed.http.reads).toHaveLength(failedReads)
      expect(failed.http.saves).toHaveLength(0)
    } finally {failed.dataSet.destroy()}

    const wrongScope = fixture()
    wrongScope.http.records['_Base_DictData']![0]!['typeid'] = 'OTHER'
    try {
      await expect(wrongScope.workspace.load()).rejects.toThrow('归属')
      expect(wrongScope.workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => wrongScope.workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(wrongScope.http.saves).toHaveLength(0)
    } finally {wrongScope.dataSet.destroy()}
  })

  it('rejects when the native DataView query scope no longer matches its accepted result', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      http.scopeToken = 'next-scope'
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(workspace.entries.getEditingPatch('E1')).toBeUndefined()
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('rejects displayed-order execution while the query is loading', async () => {
    const {workspace, dataSet, http} = fixture()
    let release!: () => void, started!: () => void
    const waiting = new Promise<void>(resolve => {started = resolve})
    const gate = new Promise<void>(resolve => {release = resolve})
    http.beforeRead = async config => {
      if (config.url === '/api/DataOperation/GetData') {delete http.beforeRead; started(); await gate}
    }
    try {
      const loading = workspace.load()
      await waiting
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(http.saves).toHaveLength(0)
      release()
      await loading
    } finally {dataSet.destroy()}
  })

  it('rejects displayed-order execution while the native save owner is busy', async () => {
    const {workspace, dataSet, http} = fixture()
    let release!: () => void, started!: () => void
    const waiting = new Promise<void>(resolve => {started = resolve})
    const gate = new Promise<void>(resolve => {release = resolve})
    http.afterResponse = async config => {
      if (config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
        delete http.afterResponse
        started()
        await gate
      }
    }
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '待保存草稿')
      const saving = workspace.saveData()
      await waiting
      const before = workspace.entries.getEditingRow('E1')
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      expect(workspace.entries.getEditingRow('E1')).toEqual(before)
      expect(http.saves).toHaveLength(1)
      release()
      await saving
    } finally {dataSet.destroy()}
  })

  it('does not apply order or replay a write while a save receipt is unknown', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '原有草稿')
      http.failAfterWrite = true
      await expect(workspace.saveData()).rejects.toThrow()
      const before = workspace.entries.getEditingRow('E1')
      expect(workspace.requiresVerification).toBe(true)
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      await expect(Promise.resolve().then(() => workspace.applyDisplayedOrder())).rejects.toThrow()
      await expect(workspace.saveData()).rejects.toThrow()
      expect(workspace.entries.getEditingRow('E1')).toEqual(before)
      expect(http.saves).toHaveLength(1)
    } finally {dataSet.destroy()}
  })

  it.each(['', '   '])('rejects a new design with empty description %j before writing and retains its input', async description => {
    const http = new DictionaryHttp()
    http.records = {_Base_DictType: [], _Base_DictData: []}
    const {workspace, dataSet} = fixture(http, true)
    try {
      await workspace.load()
      workspace.definition.updateEditingValue('D1', 'TypeName', '未描述设计')
      workspace.definition.updateEditingValue('D1', 'functiondesc', description)
      workspace.definition.updateEditingValue('D1', 'AppId', 'APP')
      await expect(workspace.saveDesign()).rejects.toThrow('功能描述')
      expect(http.saves).toHaveLength(0)
      expect(workspace.definition.getEditingRow('D1')?.['TypeName']).toBe('未描述设计')
      expect(workspace.pending).toBe(true)
    } finally {dataSet.destroy()}
  })
  it('rejects clearing an existing description but preserves an untouched historical empty one', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.definition.updateEditingValue('D1', 'fiveValue', '新标题')
      await workspace.saveDesign()
      expect(http.records['_Base_DictType']![0]!['functiondesc']).toBe('')
      workspace.definition.updateEditingValue('D1', 'functiondesc', '可维护的说明')
      await workspace.saveDesign()
      workspace.definition.updateEditingValue('D1', 'functiondesc', '  ')
      await expect(workspace.saveDesign()).rejects.toThrow('功能描述')
      expect(http.saves).toHaveLength(2)
      expect(http.records['_Base_DictType']![0]!['functiondesc']).toBe('可维护的说明')
    } finally {dataSet.destroy()}
  })
  it.each((['hidden', 'masked', 'missing'] as const).flatMap(unavailable =>
    (['edit', 'add'] as const).map(operation => ({unavailable, operation}))))('rejects $operation when design encoding type is $unavailable and retains the draft', async ({unavailable, operation}) => {
    const {workspace, dataSet, http} = fixture()
    if (unavailable === 'missing') delete http.records['_Base_DictType']![0]!['dictionaryType']
    else http[unavailable] = ['dictionaryType']
    try {
      await workspace.load()
      if (operation === 'add') await workspace.addEntry()
      const id = operation === 'edit' ? 'E1' : workspace.entries.getPkKey(workspace.entries.currentRow!)!
      workspace.entries.updateEditingValue(id, 'val', '12')
      if (operation === 'add') workspace.entries.updateEditingValue(id, 'txt', '新条目')
      await expect(workspace.saveData()).rejects.toThrow(/编码类型.*不可读|编码类型.*缺失/)
      expect(http.saves).toHaveLength(0)
      expect(workspace.entries.getEditingRow(id)?.['val']).toBe('12')
      expect(workspace.pending).toBe(true)
    } finally {dataSet.destroy()}
  })
  it('does not require encoding type for an unrelated extension edit', async () => {
    const {workspace, dataSet, http} = fixture()
    http.hidden = ['dictionaryType']
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '可独立维护')
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      expect(http.records['_Base_DictData']![0]).toMatchObject({val: '00', exVal_4: '可独立维护'})
    } finally {dataSet.destroy()}
  })
  it('keeps all six output fields, including extensions without titles', async () => {
    const {workspace, dataSet} = fixture()
    await workspace.load()
    expect(DictionarySchema.fields.map(field => field.name)).toEqual(['val', 'txt', 'exVal_1', 'exVal_2', 'exVal_3', 'exVal_4'])
    expect(workspace.entries.rows[0]).toMatchObject(initialEntry)
    workspace.definition.updateEditingValue('D1', 'fiveValue', '')
    expect(workspace.fieldLabel('exVal_4')).toBe('第五文本')
    expect(workspace.entries.rows[0]!['exVal_4']).toBeNull()
    dataSet.destroy()
  })
  it('saves design first, then maintains data independently with titles from the saved design', async () => {
    const {workspace, dataSet, http} = fixture()
    await workspace.load()
    workspace.definition.updateEditingValue('D1', 'secondValue', 'HEX')
    await workspace.saveDesign()
    expect(http.saves[0]!.data).toMatchObject([{TableName: '_Base_DictType'}])
    expect(http.saves[0]!.data).toHaveLength(1)
    for (let i = 1; i <= 4; i++) workspace.entries.updateEditingValue('E1', `exVal_${i}`, `扩展${i}`)
    await workspace.saveData()
    expect(http.saves).toHaveLength(2)
    expect(http.saves[1]!.data).toMatchObject([{TableName: '_Base_DictData'}])
    expect(http.saves[1]!.data).toHaveLength(1)
    expect(workspace.pending).toBe(false)
    dataSet.destroy()
    const next = fixture(http)
    await next.workspace.load()
    expect(next.workspace.fieldLabel('exVal_1')).toBe('HEX')
    expect(next.workspace.entries.rows[0]).toMatchObject({val: '00', exVal_1: '扩展1', exVal_2: '扩展2', exVal_3: '扩展3', exVal_4: '扩展4'})
    next.dataSet.destroy()
  })
  it('uses original field permissions on extended fields before dispatch', async () => {
    const {workspace, http, dataSet} = fixture()
    http.denied = ['exVal_4']
    await workspace.load()
    expect(workspace.entries.fieldAccess(workspace.entries.rows[0]!, 'exVal_4').write).toBe('denied')
    workspace.entries.updateEditingValue('E1', 'exVal_4', '未授权')
    expect(workspace.pending).toBe(true)
    await expect(workspace.saveData()).rejects.toThrow()
    expect(http.saves).toHaveLength(0)
    dataSet.destroy()
  })
  it('never replays an uncertain write and rereads the actual six-field result', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '已写但回执丢失')
    http.failAfterWrite = true
    await expect(workspace.saveData()).rejects.toThrow()
    expect(workspace.requiresVerification).toBe(true)
    await expect(workspace.saveData()).rejects.toThrow()
    expect(http.saves).toHaveLength(1)
    await expect(workspace.load(true)).resolves.toBeUndefined()
    expect(workspace.entries.hasUnconfirmedSave).toBe(false)
    expect(workspace.pending).toBe(false)
    const reopened = fixture(http)
    try {
      await reopened.workspace.load()
      expect(reopened.workspace.entries.rows).toMatchObject([{...initialEntry, exVal_4: '已写但回执丢失'}])
    } finally {reopened.dataSet.destroy()}
    expect(http.saves).toHaveLength(1)
    dataSet.destroy()
  })
  it('does not let an ordinary discard-and-reload erase a partially applied original capture', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_1', '新值一')
    workspace.entries.updateEditingValue('E1', 'exVal_2', '新值二')
    http.failAfterWrite = true
    http.afterWriteBeforeFailure = () => {http.records['_Base_DictData']![0]!['exVal_2'] = '基础'}
    await expect(workspace.saveData()).rejects.toThrow()
    expect(workspace.entries.hasUnconfirmedSave).toBe(true)
    http.failAfterWrite = false

    const reads = http.reads.length
    await expect(workspace.load(true)).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE/)

    expect(http.saves).toHaveLength(1)
    expect(workspace.entries.hasUnconfirmedSave).toBe(true)
    expect(workspace.entries.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(workspace.requiresVerification).toBe(true)
    expect(workspace.pending).toBe(true)
    expect(http.reads).toHaveLength(reads + 1)
    const reopened = fixture(http)
    try {
      await reopened.workspace.load()
      expect(reopened.workspace.entries.rows).toMatchObject([{rowid: 'E1', exVal_1: '新值一', exVal_2: '基础'}])
      expect(workspace.entries.getEditingRow('E1')).toMatchObject({exVal_1: '新值一', exVal_2: '新值二'})
    } finally {reopened.dataSet.destroy()}
    dataSet.destroy()
  })
  it('fails closed on dictionary deletion without complete global reference coverage', async () => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      expect(workspace.canRemoveDefinition).toBe(false)
      await expect(workspace.removeDefinition()).rejects.toThrow(/持久引用及定义、条目结果合同/)
      expect(workspace.pending).toBe(false)
      expect(workspace.definition.rows).toHaveLength(1)
      expect(workspace.entries.rows).toHaveLength(1)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it.each(['clearAll', 'resetState', 'loading', 'failed', 'definition-only-loaded', 'entries-only-loaded', 'both-views-loaded'] as const)(
    'keeps dictionary deletion closed after public view state: %s', async state => {
      const {workspace, http, dataSet} = fixture()
      const definition = workspace.definition
      const entries = workspace.entries
      try {
        await workspace.load()
        if (state === 'clearAll') {definition.clearAll(); entries.clearAll()}
        if (state === 'resetState') {definition.resetState(); entries.resetState()}
        if (state === 'loading') {definition.requestState = RequestState.Loading}
        if (state === 'failed') {definition.requestState = RequestState.Failed; definition.loadingError = new Error('查询失败')}
        if (state === 'definition-only-loaded') entries.resetState()
        if (state === 'entries-only-loaded') definition.resetState()
        if (state === 'both-views-loaded') {
          expect(definition.requestState).toBe(RequestState.Loaded)
          expect(entries.requestState).toBe(RequestState.Loaded)
        }

        expect(workspace.canRemoveDefinition).toBe(false)
        await expect(workspace.removeDefinition()).rejects.toThrow(/持久引用及定义、条目结果合同/)
        expect(definition.hasEditingChanges()).toBe(false)
        expect(entries.hasEditingChanges()).toBe(false)
        expect(definition.dirtyTracking.hasPendingChanges()).toBe(false)
        expect(entries.dirtyTracking.hasPendingChanges()).toBe(false)
        expect(http.saves).toHaveLength(0)
      } finally {dataSet.destroy()}
    })
  it('retains the original capture and draft when the independent reader is unavailable', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '已写但回执丢失')
    http.failAfterWrite = true
    await expect(workspace.saveData()).rejects.toThrow()
    expect(workspace.entries.hasUnconfirmedSave).toBe(true)
    http.failAfterWrite = false
    http.failReads = true

    const reads = http.reads.length
    await expect(workspace.load(true)).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE/)
    expect(http.reads).toHaveLength(reads + 1)
    const reopened = fixture(http)
    try { await expect(reopened.workspace.load()).rejects.toThrow('读取失败') }
    finally {reopened.dataSet.destroy()}

    expect(http.saves).toHaveLength(1)
    expect(workspace.entries.hasUnconfirmedSave).toBe(true)
    expect(workspace.entries.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(workspace.entries.rows[0]!['exVal_4']).toBe('已写但回执丢失')
    expect(workspace.requiresVerification).toBe(true)
    expect(workspace.pending).toBe(true)
    expect(http.reads).toHaveLength(reads + 2)
    dataSet.destroy()
  })
  it.each([false, true])('keeps verification locked when the original capture disappears before explicit reload (pending sibling=%s)', async sibling => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '待核草稿')
      http.failBeforeWrite = true
      await expect(workspace.saveData()).rejects.toThrow()
      expect(workspace.entries.hasUnconfirmedSave).toBe(true)
      dataSet.abandonUnconfirmedSaves()
      if (sibling) {
        workspace.definition.updateEditingValue('D1', 'TypeName', '单独的设计草稿')
        await expect(dataSet.saveChanges({views: [{tableName: '_Base_DictType', viewId: 'default'}]})).rejects.toThrow()
      }
      const reads = http.reads.length
      await expect(workspace.load(true)).rejects.toThrow(/原捕获/)
      expect(workspace.requiresVerification).toBe(true)
      expect(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('待核草稿')
      expect(http.reads).toHaveLength(reads)
      expect(workspace.definition.hasUnconfirmedSave).toBe(sibling)
      expect(http.saves).toHaveLength(sibling ? 2 : 1)
    } finally {dataSet.destroy()}
  })
  it.each(['原待核值', '另一次待核值'])('does not verify a replacement capture on the same view and row when its submitted value is %s', async value => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      const entries = workspace.entries
      entries.updateEditingValue('E1', 'exVal_4', '原待核值')
      http.failBeforeWrite = true
      await expect(workspace.saveData()).rejects.toThrow()
      await expect(workspace.load(true)).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE/)
      const original = entries.mutatingError!
      expect(entries.hasUnconfirmedSaveFor(['E1'], original)).toBe(true)
      expect(entries.abandonUnconfirmedSave()).toBe(true)
      entries.updateEditingValue('E1', 'exVal_4', value)
      await expect(dataSet.saveChanges({views: [{tableName: entries.tableName, viewId: entries.viewId, ids: ['E1']}]})).rejects.toThrow()
      const replacement = entries.mutatingError!
      expect(entries.hasUnconfirmedSaveFor(['E1'], original)).toBe(false)
      expect(entries.hasUnconfirmedSaveFor(['E1'], replacement)).toBe(true)
      const reads = http.reads.length
      await expect(workspace.load(true)).rejects.toThrow(/原捕获/)
      expect(entries.hasUnconfirmedSaveFor(['E1'], replacement)).toBe(true)
      expect(entries.getEditingRow('E1')?.['exVal_4']).toBe(value)
      expect(workspace.requiresVerification).toBe(true)
      expect(http.saves).toHaveLength(2)
      expect(http.reads).toHaveLength(reads)
    } finally {dataSet.destroy()}
  })
  it('preserves edits made while a confirmed save is awaiting its first readback query', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '原草稿')

    let entered!: () => void, release!: () => void
    const waiting = new Promise<void>(resolve => {entered = resolve})
    const gate = new Promise<void>(resolve => {release = resolve})
    let firstRead = true
    http.beforeRead = async config => {
      if (config.url === '/api/DataOperation/GetData' && firstRead) {firstRead = false; entered(); await gate}
    }
    const reload = workspace.saveData()
    await waiting
    workspace.entries.updateEditingValue('E1', 'exVal_3', '等待期间应用的新编辑')
    expect((await workspace.entries.applyEditingRows()).success).toBe(true)
    workspace.entries.updateEditingValue('E1', 'txt', '等待期间的新编辑')
    release()

    await expect(reload).rejects.toThrow(/DATA_VIEW_UNSAVED_CHANGES/)

    expect(http.saves).toHaveLength(1)
    expect(workspace.entries.getEditingRow('E1')?.['txt']).toBe('等待期间的新编辑')
    expect(workspace.entries.rows[0]!['exVal_3']).toBe('等待期间应用的新编辑')
    expect(workspace.entries.hasEditingChanges()).toBe(true)
    expect(workspace.entries.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(workspace.entries.hasUnconfirmedSave).toBe(false)
    expect(http.reads).toHaveLength(3)
    const reopened = fixture(http)
    try {
      await reopened.workspace.load()
      expect(reopened.workspace.entries.rows).toMatchObject([{rowid: 'E1', txt: '白', exVal_3: '', exVal_4: '原草稿'}])
    } finally {reopened.dataSet.destroy()}
    dataSet.destroy()
  })
  it('keeps the original draft locked when transport failed after dispatch and the stored row is unchanged', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '尚未写入的草稿')
    http.failBeforeWrite = true
    await expect(workspace.saveData()).rejects.toThrow()
    expect(workspace.entries.hasUnconfirmedSave).toBe(true)
    http.failBeforeWrite = false

    const reads = http.reads.length
    await expect(workspace.load(true)).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE/)

    expect(http.saves).toHaveLength(1)
    expect(workspace.entries.hasUnconfirmedSave).toBe(true)
    expect(workspace.entries.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(workspace.entries.rows[0]!['exVal_4']).toBe('尚未写入的草稿')
    expect(workspace.requiresVerification).toBe(true)
    expect(workspace.pending).toBe(true)
    await expect(workspace.load(true)).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE/)
    expect(http.reads).toHaveLength(reads + 2)
    const reopened = fixture(http)
    try {
      await reopened.workspace.load()
      expect(reopened.workspace.entries.rows).toMatchObject([{rowid: 'E1', exVal_4: null}])
    } finally {reopened.dataSet.destroy()}
    expect(http.saves).toHaveLength(1)
    dataSet.destroy()
  })
  it('keeps an explicit server rejection editable and allows a later deliberate retry', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '被拒后保留的草稿')
    http.rejectWrite = {code: 400, message: '字典条目业务拒绝'}

    await expect(workspace.saveData()).rejects.toThrow('字典条目业务拒绝')

    expect.soft(workspace.entries.hasUnconfirmedSave).toBe(false)
    expect.soft(workspace.requiresVerification).toBe(false)
    expect.soft(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('被拒后保留的草稿')
    expect.soft(workspace.pending).toBe(true)
    expect.soft(http.saves).toHaveLength(1)
    delete http.rejectWrite

    await expect.soft(workspace.saveData()).resolves.toBeUndefined()

    expect.soft(http.saves).toHaveLength(2)
    expect.soft(http.records['_Base_DictData']![0]!['exVal_4']).toBe('被拒后保留的草稿')
    dataSet.destroy()
  })
  it('keeps a real DataSet preflight validation failure correctable without a false unknown state', async () => {
    const {workspace, http, dataSet} = fixture(new DictionaryHttp(), false, 'SCENE', ['_Base_DictData.exVal_4'])
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '')

    await expect(workspace.saveData()).rejects.toThrow('DATA_VIEW_SAVE_VALIDATION')

    expect(workspace.entries.hasUnconfirmedSave).toBe(false)
    expect(workspace.requiresVerification).toBe(false)
    expect(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('')
    expect(workspace.pending).toBe(true)
    expect(http.saves).toHaveLength(0)
    workspace.entries.updateEditingValue('E1', 'exVal_4', '修正后的值')
    await workspace.saveData()
    expect(http.saves).toHaveLength(1)
    expect(http.records['_Base_DictData']![0]!['exVal_4']).toBe('修正后的值')
    dataSet.destroy()
  })
  it('keeps a lost creation receipt pending when the new design is readable in another workspace', async () => {
    const http = new DictionaryHttp()
    http.records = {_Base_DictType: [], _Base_DictData: []}
    const {workspace, dataSet} = fixture(http, true)
    await workspace.load()
    workspace.definition.updateEditingValue('D1', 'AppId', 'APP')
    workspace.definition.updateEditingValue('D1', 'TypeName', '新字典')
    workspace.definition.updateEditingValue('D1', 'functiondesc', '新字典用途')
    http.failAfterWrite = true
    await expect(workspace.saveDesign()).rejects.toThrow()
    expect(workspace.definition.hasUnconfirmedSave).toBe(true)
    http.failAfterWrite = false

    await expect(workspace.load(true)).resolves.toBeUndefined()
    expect(workspace.requiresVerification).toBe(false)
    expect(workspace.pending).toBe(false)
    await expect(workspace.addEntry()).resolves.toBeUndefined()
    expect(http.saves).toHaveLength(1)
    const reopened = fixture(http)
    try {
      await reopened.workspace.load()
      expect(reopened.workspace.definition.rows).toMatchObject([{rowid: 'D1', AppId: 'APP', TypeName: '新字典', functiondesc: '新字典用途'}])
      await reopened.workspace.addEntry()
      const entries = reopened.workspace.entries, id = entries.getPkKey(entries.currentRow!)!
      entries.updateEditingValue(id, 'val', 'A')
      entries.updateEditingValue(id, 'txt', '新条目')
      await reopened.workspace.saveData()
    } finally {reopened.dataSet.destroy()}
    expect(workspace.definition.hasUnconfirmedSave).toBe(false)
    expect(http.saves).toHaveLength(2)
    expect(http.saves[1]!.data).toMatchObject([{TableName: '_Base_DictData'}])
    expect(http.records['_Base_DictData']).toMatchObject([{typeid: 'D1', val: 'A', txt: '新条目'}])
    dataSet.destroy()
  })
  it('discards a staged added row and an edited extension without a write', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load(); await workspace.addEntry()
    workspace.entries.updateEditingValue('E1', 'exVal_2', '本地')
    await workspace.load(true)
    expect(workspace.entries.rows).toHaveLength(1)
    expect(workspace.entries.rows[0]!['exVal_2']).toBe('基础')
    expect(http.saves).toHaveLength(0)
    dataSet.destroy()
  })
  it('refuses records outside the input dictionary', async () => {
    const {workspace, http, dataSet} = fixture()
    http.records['_Base_DictData']![0]!['typeid'] = 'OTHER'
    await expect(workspace.load()).rejects.toThrow('归属')
    expect(http.saves).toHaveLength(0)
    dataSet.destroy()
  })
  it('edits extensions without requiring unmodified legacy titles or encoding type', async () => {
    const {workspace, http, dataSet} = fixture()
    Object.assign(http.records['_Base_DictType']![0]!, {val: null, txt: null, dictionaryType: null})
    http.records['_Base_DictData']!.push({...initialEntry, rowid: 'OLD', val: null, txt: null})
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '保留旧定义')
    await workspace.saveData()
    expect(http.records['_Base_DictData']![0]!['exVal_4']).toBe('保留旧定义')
    expect(http.records['_Base_DictData']![1]!['val']).toBeNull()
    expect(http.records['_Base_DictType']![0]!['dictionaryType']).toBeNull()
    dataSet.destroy()
  })
  it('validates all existing codes when switching to numeric dictionary', async () => {
    const {workspace, http, dataSet} = fixture()
    http.records['_Base_DictData']![0]!['val'] = 'legacy-code'
    await workspace.load()
    workspace.definition.updateEditingValue('D1', 'dictionaryType', '1')
    await expect(workspace.saveDesign()).rejects.toThrow('十进制')
    expect(http.saves).toHaveLength(0)
    dataSet.destroy()
  })
  it('requires a persisted design before data maintenance and keeps the two commits separate', async () => {
    const http = new DictionaryHttp()
    http.records = {_Base_DictType: [], _Base_DictData: []}
    const {workspace, dataSet} = fixture(http, true)
    await workspace.load()
    expect(workspace.definition.fieldAccess(workspace.definition.rows[0]!, 'TypeName').write).toBe('allowed')
    workspace.definition.updateEditingValue('D1', 'TypeName', '新增测试')
    workspace.definition.updateEditingValue('D1', 'functiondesc', '新字典用途')
    await expect(workspace.addEntry()).rejects.toThrow('先保存字典设计')
    await expect(workspace.saveData()).rejects.toThrow('先保存字典设计')
    workspace.definition.updateEditingValue('D1', 'AppId', 'APP')
    await workspace.saveDesign()
    await workspace.addEntry()
    expect(workspace.entries.fieldAccess(workspace.entries.rows[0]!, 'exVal_4').write).toBe('allowed')
    const id = workspace.entries.getPkKey(workspace.entries.rows[0]!)!
    workspace.entries.updateEditingValue(id, 'val', 'new')
    workspace.entries.updateEditingValue(id, 'txt', '新增条目')
    workspace.entries.updateEditingValue(id, 'exVal_4', '扩展四')
    await workspace.saveData()
    expect(http.saves).toHaveLength(2)
    expect(http.saves[0]!.data).toMatchObject([{TableName: '_Base_DictType'}])
    expect(http.saves[0]!.data).toHaveLength(1)
    expect(http.saves[1]!.data).toMatchObject([{TableName: '_Base_DictData'}])
    expect(http.saves[1]!.data).toHaveLength(1)
    expect(workspace.entries.rows[0]).toMatchObject({typeid: 'D1', val: 'new', txt: '新增条目', exVal_4: '扩展四'})
    expect(workspace.pending).toBe(false)
    dataSet.destroy()
  })
  it('refuses mixed design and data edits without dispatching either save', async () => {
    const {workspace, http, dataSet} = fixture()
    await workspace.load()
    workspace.definition.updateEditingValue('D1', 'fiveValue', '标题草稿')
    workspace.entries.updateEditingValue('E1', 'exVal_4', '数据草稿')
    await expect(workspace.saveDesign()).rejects.toThrow('分别维护和保存')
    await expect(workspace.saveData()).rejects.toThrow('分别维护和保存')
    expect(http.saves).toHaveLength(0)
    expect(workspace.pending).toBe(true)
    dataSet.destroy()
  })

  it('allows only declared local draft fields and revokes draft presentation on cancellation', async () => {
    const {workspace, dataSet} = fixture()
    await workspace.load(); await workspace.addEntry()
    const row = workspace.entries.currentRow!
    const id = workspace.entries.getPkKey(row)!
    expect(workspace.entries.fieldAccess(row, 'exVal_4')).toMatchObject({read: 'visible', write: 'allowed'})
    expect(workspace.entries.fieldAccess(row, 'rowid').write).toBe('denied')
    expect(workspace.entries.fieldAccess(row, 'unregistered')).toMatchObject({read: 'invisible', write: 'denied'})
    expect(workspace.entries.fieldAccess({rowid: 'UNOWNED'}, 'exVal_4').write).toBe('denied')
    await workspace.removeEntry(id)
    expect(workspace.entries.fieldAccess(row, 'exVal_4').write).toBe('denied')
    expect(workspace.pending).toBe(false)
    dataSet.destroy()
  })
  it('does not create inputs when the formal query denies add', async () => {
    const {workspace, http, dataSet} = fixture()
    http.allowAdd = false
    await workspace.load()
    await expect(workspace.addEntry()).rejects.toThrow('不允许新增')
    expect(workspace.entries.rows).toHaveLength(1)
    expect(http.saves).toHaveLength(0)
    dataSet.destroy()
  })
  it('exposes batch candidate staging through the existing entries DataView', async () => {
    const {workspace, dataSet} = fixture()
    try {
      await workspace.load()
      expect((workspace as unknown as {appendEntries?: unknown}).appendEntries).toBeTypeOf('function')
    } finally {dataSet.destroy()}
  })
  it('preflights every candidate before staging any entry and preserves existing edits', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '先前条目草稿')
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await expect(appendEntries.call(workspace, [
        {val: 'AI-1', txt: '有效候选', exVal_4: '保留扩展'},
        {val: '', txt: '后一个候选无效'},
      ])).rejects.toThrow()
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('先前条目草稿')
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('stages valid candidates in entries and leaves persistence to the existing saveData command', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '已有修改')
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await appendEntries.call(workspace, [{val: 'AI-1', txt: '建议条目', exVal_4: '扩展'}])
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(1)
      expect(workspace.entries.rows).toHaveLength(2)
      expect(workspace.entries.rows.find(row => row['val'] === 'AI-1')).toMatchObject({
        typeid: 'D1', val: 'AI-1', txt: '建议条目', exVal_4: '扩展',
      })
      expect(workspace.entries.rows.find(row => row['val'] === 'AI-1')).not.toHaveProperty('exVal_1')
      expect(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('已有修改')
      expect(http.saves).toHaveLength(0)
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      expect(http.saves[0]!.data).toMatchObject([{TableName: '_Base_DictData'}])
      expect(http.records['_Base_DictData']).toHaveLength(2)
    } finally {dataSet.destroy()}
  })
  it('stages formally enabled ordIdx and createuser values while using the domain order default only when absent', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      expect(workspace.entries.columns.find(column => column.name === 'ordIdx')?.allowAIAdd).toBe(true)
      expect(workspace.entries.columns.find(column => column.name === 'createuser')?.allowAIAdd).toBe(true)
      await expect(workspace.appendEntries([{val: 'AI-ORDERED', txt: '带排序候选', ordIdx: 4, createuser: 'AI-USER'}]))
        .resolves.toBeUndefined()
      const firstId = [...workspace.entries.dirtyTracking.pendingCreateIds][0]
      expect(workspace.entries.getEditingRow(firstId!) ).toMatchObject({typeid: 'D1', ordIdx: 4, createuser: 'AI-USER'})
      await expect(workspace.appendEntries([{val: 'AI-DEFAULT', txt: '默认排序'}])).resolves.toBeUndefined()
      const defaultId = [...workspace.entries.dirtyTracking.pendingCreateIds].find(id =>
        workspace.entries.getEditingRow(id)?.['val'] === 'AI-DEFAULT')
      expect(workspace.entries.getEditingRow(defaultId!)?.['ordIdx']).toBe(0)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('stages absent non-AI val and txt for manual completion and keeps full save validation', async () => {
    const {workspace, dataSet, http} = fixture(new DictionaryHttp(), false, 'SCENE', [], {}, {
      val: {allowAIAdd: false}, txt: {allowAIAdd: false},
    })
    try {
      await workspace.load()
      expect(workspace.entries.columns.find(column => column.name === 'val')?.allowAIAdd).toBe(false)
      expect(workspace.entries.columns.find(column => column.name === 'txt')?.allowAIAdd).toBe(false)
      let appendError: unknown
      try {await workspace.appendEntries([{exVal_4: '扩展先录'}])} catch (error) {appendError = error}
      expect.soft(appendError).toBeUndefined()
      expect.soft(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(1)
      const id = [...workspace.entries.dirtyTracking.pendingCreateIds][0]
      if (id !== undefined) {
        const draft = workspace.entries.getEditingRow(id)
        expect.soft(draft).not.toHaveProperty('val')
        expect.soft(draft).not.toHaveProperty('txt')
        await expect(workspace.saveData()).rejects.toThrow(/必填|不能为空|val|txt|文本或数值/i)
        expect(http.saves).toHaveLength(0)
        workspace.entries.updateEditingValue(id, 'val', '补全编码')
        workspace.entries.updateEditingValue(id, 'txt', '补全名称')
        await workspace.saveData()
        expect(http.saves).toHaveLength(1)
        expect(http.records['_Base_DictData']).toEqual(expect.arrayContaining([
          expect.objectContaining({val: '补全编码', txt: '补全名称', exVal_4: '扩展先录'}),
        ]))
      }
    } finally {dataSet.destroy()}
  })
  it('rejects loaded-code duplicates after applying an existing entry editing overlay without touching drafts', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'val', ' Blue ')
      const duplicate = [{val: 'blue', txt: '重复编码'}]
      expect.soft(workspace.entryAppendError(duplicate)).toMatch(/重复/)
      let appendError: unknown
      try {await workspace.appendEntries(duplicate)} catch (error) {appendError = error}
      expect.soft(appendError).toBeInstanceOf(Error)
      expect.soft(appendError instanceof Error ? appendError.message : '').toMatch(/重复/)
      expect.soft(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect.soft(workspace.entries.getEditingRow('E1')?.['val']).toBe(' Blue ')
      expect.soft(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('rejects duplicates across the full batch and against an earlier staged new row', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      const duplicateBatch = [{val: 'Batch-Code', txt: '首项'}, {val: ' batch-code ', txt: '重复项'}]
      expect.soft(workspace.entryAppendError(duplicateBatch)).toMatch(/重复/)
      let appendError: unknown
      try {await workspace.appendEntries(duplicateBatch)} catch (error) {appendError = error}
      expect.soft(appendError instanceof Error ? appendError.message : '').toMatch(/重复/)
      expect.soft(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect.soft(workspace.entries.rows.filter(row => row['val'] === 'Batch-Code' || row['val'] === ' batch-code ')).toHaveLength(0)

      await workspace.appendEntries([{val: 'Earlier-Draft', txt: '已暂存'}])
      let secondError: unknown
      try {await workspace.appendEntries([{val: ' earlier-draft ', txt: '后续重复'}])} catch (error) {secondError = error}
      expect.soft(secondError instanceof Error ? secondError.message : '').toMatch(/重复/)
      expect.soft(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(1)
      expect.soft(workspace.entries.rows.filter(row => String(row['val']).trim().toLowerCase() === 'earlier-draft')).toHaveLength(1)
      expect.soft(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('fails closed when a supplied code cannot be read', async () => {
    const unreadable = fixture()
    unreadable.http.hidden = ['val']
    try {
      await unreadable.workspace.load()
      await expect(unreadable.workspace.appendEntries([{val: 'new-code', txt: '候选'}])).rejects.toThrow(/编码|重复|不可读/)
      expect(unreadable.workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
    } finally {unreadable.dataSet.destroy()}
  })

  it('allows a batch without val when val and other omitted fields are unreadable or not writable', async () => {
    const partial = fixture(new DictionaryHttp(), false, 'SCENE', [], {}, {
      val: {allowAIAdd: false}, txt: {allowAIAdd: false},
    })
    partial.http.hidden = ['val']
    partial.http.denied = ['val', 'txt', 'exVal_1', 'exVal_2', 'exVal_3']
    try {
      await partial.workspace.load()
      expect(partial.workspace.entries.columns.find(column => column.name === 'val')?.allowAIAdd).toBe(false)
      expect(partial.workspace.entries.fieldAccess(partial.workspace.entries.rows[0] ?? null, 'val').write).toBe('denied')
      expect(partial.workspace.entries.newRowFieldAccess('val').write).toBe('allowed')
      expect(partial.workspace.entries.newRowFieldAccess('txt').write).toBe('allowed')
      expect(partial.workspace.entries.newRowFieldAccess('exVal_4').write).toBe('allowed')
      let appendError: unknown
      try {await partial.workspace.appendEntries([{exVal_4: '唯一提供的扩展'}])} catch (error) {appendError = error}
      expect.soft(appendError).toBeUndefined()
      expect.soft(partial.workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(1)
      expect.soft(partial.http.saves).toHaveLength(0)
    } finally {partial.dataSet.destroy()}
  })
  it('does not require permissions on omitted extension fields', async () => {
    const {workspace, dataSet, http} = fixture()
    http.denied = ['exVal_1', 'exVal_2', 'exVal_3']
    try {
      await workspace.load()
      expect(workspace.entries.fieldAccess(workspace.entries.rows[0] ?? null, 'exVal_1').write).toBe('denied')
      expect(workspace.entries.fieldAccess(workspace.entries.rows[0] ?? null, 'exVal_2').write).toBe('denied')
      expect(workspace.entries.fieldAccess(workspace.entries.rows[0] ?? null, 'exVal_3').write).toBe('denied')
      let appendError: unknown
      try {await workspace.appendEntries([{val: 'ONLY-SUPPLIED', txt: '仅提供正式启用列', exVal_4: '末项'}])} catch (error) {appendError = error}
      expect.soft(appendError).toBeUndefined()
      expect.soft(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('does not write omitted extension values as null', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      await workspace.appendEntries([{val: 'ONLY-SUPPLIED', txt: '仅提供正式启用列', exVal_4: '末项'}])
      const id = [...workspace.entries.dirtyTracking.pendingCreateIds][0]
      const candidate = workspace.entries.getEditingRow(id!)
      expect(candidate).toMatchObject({val: 'ONLY-SUPPLIED', txt: '仅提供正式启用列', exVal_4: '末项'})
      expect(candidate).not.toHaveProperty('exVal_1')
      expect(candidate).not.toHaveProperty('exVal_2')
      expect(candidate).not.toHaveProperty('exVal_3')
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('persists ordIdx 0 on AI Added rows without changing existing rows or their drafts', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '保留既有草稿')
      await workspace.appendEntries([{val: 'AI-1', txt: '候选'}])
      const addedId = [...workspace.entries.dirtyTracking.pendingCreateIds][0]
      expect(workspace.entries.getEditingRow(addedId!)?.['ordIdx']).toBe(0)
      expect(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('保留既有草稿')
      await workspace.saveData()
      const groups = http.saves[0]!.data as Array<{TableName: string; CrudModel: {Added: Array<Record<string, unknown>>; Changed: Array<Record<string, unknown>>}}>
      expect(groups).toMatchObject([{TableName: '_Base_DictData', CrudModel: {Added: [expect.objectContaining({val: 'AI-1', ordIdx: 0})],
        Changed: [{rowid: 'E1', exVal_4: '保留既有草稿'}]}}])
      expect(http.records['_Base_DictData']?.find(row => row['val'] === 'AI-1')).toMatchObject({typeid: 'D1', ordIdx: 0})
      expect(http.records['_Base_DictData']?.find(row => row['rowid'] === 'E1')?.['ordIdx']).toBe(1)
    } finally {dataSet.destroy()}
  })
  it.each(['computed', 'allowAdd', 'min'])('preflights ordIdx %s for the whole AI batch and preserves existing drafts', async restriction => {
    const http = new DictionaryHttp()
    if (restriction === 'allowAdd') http.allowAdd = false
    const setup = restriction === 'min' ? fixture(http, false, 'SCENE', [], {min: 1}) : fixture(http)
    try {
      await setup.workspace.load()
      setup.workspace.entries.updateEditingValue('E1', 'exVal_4', '保留既有草稿')
      if (restriction === 'computed') setup.dataSet.getTable('_Base_DictData')!.updateColumn('ordIdx', {isComputed: true, computeExpression: '1'})
      await expect(setup.workspace.appendEntries([{val: 'AI-1', txt: '有效候选'}, {val: 'AI-2', txt: '后续候选'}])).rejects.toThrow()
      expect(setup.workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(setup.workspace.entries.rows).toHaveLength(1)
      expect(setup.workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('保留既有草稿')
      expect(setup.http.saves).toHaveLength(0)
    } finally {setup.dataSet.destroy()}
  })
  it('initializes manually added entries with ordIdx 0 and persists that same value', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      await workspace.addEntry()
      const row = workspace.entries.currentRow!
      const id = workspace.entries.getPkKey(row)!
      expect(workspace.entries.getEditingRow(id)?.['ordIdx']).toBe(0)
      expect(workspace.entries.getEditingRow(id)?.['val']).toBe('')
      expect(workspace.entries.getEditingRow(id)?.['txt']).toBe('')
      workspace.entries.updateEditingValue(id, 'val', 'HAND-1')
      workspace.entries.updateEditingValue(id, 'txt', '手工条目')
      await workspace.saveData()
      const groups = http.saves[0]!.data as Array<{TableName: string; CrudModel: {Added: Array<Record<string, unknown>>}}>
      expect(groups).toMatchObject([{TableName: '_Base_DictData', CrudModel: {Added: [expect.objectContaining({ordIdx: 0})]}}])
      expect(http.records['_Base_DictData']?.find(item => item['rowid'] === id)?.['ordIdx']).toBe(0)
    } finally {dataSet.destroy()}
  })
  it.each(['computed', 'allowAdd', 'min'])('refuses manual add before creating a row when ordIdx is %s', async restriction => {
    const http = new DictionaryHttp()
    if (restriction === 'allowAdd') http.allowAdd = false
    const setup = restriction === 'min' ? fixture(http, false, 'SCENE', [], {min: 1}) : fixture(http)
    try {
      await setup.workspace.load()
      setup.workspace.entries.updateEditingValue('E1', 'exVal_4', '保留既有草稿')
      if (restriction === 'computed') setup.dataSet.getTable('_Base_DictData')!.updateColumn('ordIdx', {isComputed: true, computeExpression: '1'})
      await expect(setup.workspace.addEntry()).rejects.toThrow()
      expect(setup.workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(setup.workspace.entries.rows).toHaveLength(1)
      expect(setup.workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('保留既有草稿')
      expect(setup.http.saves).toHaveLength(0)
    } finally {setup.dataSet.destroy()}
  })
  it('allows manual and candidate additions when ordIdx is denied only on the existing row', async () => {
    const {workspace, dataSet, http} = fixture()
    http.denied = ['ordIdx']
    try {
      await workspace.load()
      expect(workspace.entries.fieldAccess(workspace.entries.rows[0]!, 'ordIdx').write).toBe('denied')
      await workspace.addEntry()
      expect(workspace.entries.getEditingRow(workspace.entries.getPkKey(workspace.entries.currentRow!)!)?.['ordIdx']).toBe(0)
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await appendEntries.call(workspace, [{val: 'AI-1', txt: '候选'}])
      const aiId = [...workspace.entries.dirtyTracking.pendingCreateIds].find(id =>
        workspace.entries.getEditingRow(id)?.['val'] === 'AI-1')
      expect(workspace.entries.getEditingRow(aiId!)?.['ordIdx']).toBe(0)
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(2)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('preserves existing and new entry drafts after the original save explicitly refuses the batch', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', '原条目草稿')
      await workspace.appendEntries([{val: 'AI-1', txt: '候选'}])
      const addedId = [...workspace.entries.dirtyTracking.pendingCreateIds][0]
      http.rejectWrite = {code: 1004, message: '明确拒绝保存'}
      await expect(workspace.saveData()).rejects.toThrow('明确拒绝保存')
      expect(workspace.entries.dirtyTracking.pendingCreateIds.has(addedId!)).toBe(true)
      expect(workspace.entries.getEditingRow(addedId!)?.['ordIdx']).toBe(0)
      expect(workspace.entries.getEditingRow('E1')?.['exVal_4']).toBe('原条目草稿')
      expect(http.records['_Base_DictData']).toHaveLength(1)
    } finally {dataSet.destroy()}
  })
  it.each(['val', 'typeid', 'crttime', 'exVal_4'])('uses new-row input rules instead of borrowing existing-row %s permission', async field => {
    const {workspace, dataSet, http} = fixture()
    http.denied = [field]
    try {
      await workspace.load()
      expect(workspace.entries.fieldAccess(workspace.entries.rows[0]!, field).write).toBe('denied')
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await appendEntries.call(workspace, [{val: 'AI-1', txt: '候选', exVal_4: '扩展'}])
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(1)
      expect(workspace.entries.rows).toHaveLength(2)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('refuses candidate staging when the current query hides dictionaryType', async () => {
    const {workspace, dataSet, http} = fixture()
    http.hidden = ['dictionaryType']
    try {
      await workspace.load()
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await expect(appendEntries.call(workspace, [{val: 'AI-1', txt: '候选'}])).rejects.toThrow(/编码类型不可读/)
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
    } finally {dataSet.destroy()}
  })
  it('refuses candidate staging when the native query does not allow new rows', async () => {
    const {workspace, dataSet, http} = fixture()
    http.allowAdd = false
    try {
      await workspace.load()
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await expect(appendEntries.call(workspace, [{val: 'AI-1', txt: '候选'}])).rejects.toThrow()
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(workspace.entries.rows).toHaveLength(1)
    } finally {dataSet.destroy()}
  })
  it('rejects reserved identity and formally disabled fields while accepting configured business columns', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await expect(appendEntries.call(workspace, [{rowid: 'AI-ROW', typeid: 'D1', val: 'AI-1', txt: '候选'}])).rejects.toThrow()
      await expect(appendEntries.call(workspace, [{val: 'AI-1', txt: '候选', exVal_1: '未启用'}])).rejects.toThrow(/未启用/)
      await expect(appendEntries.call(workspace, [{val: 'AI-2', txt: '候选', ordIdx: 1}])).resolves.toBeUndefined()
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(1)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('treats an empty candidate batch as a no-op on the native DataView', async () => {
    const {workspace, dataSet, http} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'exVal_4', 'existing draft')
      const before = workspace.entries.getEditingRow('E1')
      const appendEntries = (workspace as unknown as {appendEntries(values: readonly Readonly<Record<string, unknown>>[]): Promise<void>}).appendEntries
      await appendEntries.call(workspace, [])
      expect(workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(workspace.entries.getEditingRow('E1')).toEqual(before)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
  it('rejects computed reserved columns and formal maxLength constraints before adding any row', async () => {
    const computed = fixture()
    try {
      await computed.workspace.load()
      computed.dataSet.getTable('_Base_DictData')!.updateColumn('typeid', {isComputed: true, computeExpression: "'D1'"})
      await expect(computed.workspace.appendEntries([{val: 'AI-1', txt: '候选'}])).rejects.toThrow()
      expect(computed.workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(computed.workspace.entries.rows).toHaveLength(1)
      expect(computed.http.saves).toHaveLength(0)
    } finally {computed.dataSet.destroy()}

    const lengthLimited = fixture(new DictionaryHttp(), false, 'SCENE', [], {}, {exVal_4: {maxLength: 3}})
    try {
      await lengthLimited.workspace.load()
      await expect(lengthLimited.workspace.appendEntries([{val: 'AI-1', txt: '候选', exVal_4: '超过长度'}])).rejects.toThrow()
      expect(lengthLimited.workspace.entries.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(lengthLimited.workspace.entries.rows).toHaveLength(1)
      expect(lengthLimited.http.saves).toHaveLength(0)
    } finally {lengthLimited.dataSet.destroy()}
  })
  it.each(['0', 0, '-1.5', '1e2'])('accepts numeric code %s without converting stored values', value => {
    const row = {...initialEntry, val: value}
    DictionarySchema.validateEntry(row, {...initialDefinition, dictionaryType: '1'})
    expect(row.val).toBe(value)
  })
  it.each(['', 'Infinity', '0x10', 'abc'])('rejects invalid numeric code %s', value => {
    expect(() => DictionarySchema.validateEntry({...initialEntry, val: value}, {...initialDefinition, dictionaryType: '1'})).toThrow()
  })
})

it('settles the same DataSet dictionary batch after an original read temporarily fails', async () => {
  const {workspace, http, dataSet} = fixture()
  try {
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '实际提交值')
    http.failAfterWrite = true
    await expect(workspace.saveData()).rejects.toThrow()
    const batchId = dataSet.saveJournal.batchId
    expect(dataSet.saveJournal.views).toMatchObject([{tableName: '_Base_DictData', state: 'unknown'}])
    http.failAfterWrite = false
    http.failReads = true
    const before = http.reads.length
    await expect(workspace.load(true)).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE/)
    expect(http.reads).toHaveLength(before + 1)
    expect(dataSet.saveJournal).toMatchObject({batchId, completed: false})
    http.failReads = false
    await expect(workspace.load(true)).resolves.toBeUndefined()
    expect(http.saves).toHaveLength(1)
    expect(dataSet.saveJournal).toMatchObject({batchId, completed: true,
      views: [{tableName: '_Base_DictData', state: 'applied'}]})
    const reopened = fixture(http)
    try {
      await reopened.workspace.load()
      expect(reopened.workspace.entries.rows[0]?.['exVal_4']).toBe('实际提交值')
    } finally {reopened.dataSet.destroy()}
  } finally {dataSet.destroy()}
})

it('verifies the dictionary capture without consuming a separate pending definition', async () => {
  const {workspace, http, dataSet} = fixture()
  try {
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'exVal_4', '已写的条目')
    http.failAfterWrite = true
    await expect(workspace.saveData()).rejects.toThrow()
    const batchId = dataSet.saveJournal.batchId
    http.failAfterWrite = false
    http.failBeforeWrite = true
    workspace.definition.updateEditingValue('D1', 'TypeName', '独立待核定义')
    await expect(dataSet.saveChanges({views: [{tableName: workspace.definition.tableName,
      viewId: workspace.definition.viewId, ids: ['D1']}]})).rejects.toThrow()
    http.failBeforeWrite = false
    const reads = http.reads.length
    await expect(workspace.load(true)).rejects.toThrow('仍有随后发生的编辑')
    expect(http.reads).toHaveLength(reads + 1)
    expect(http.saves).toHaveLength(2)
    expect(workspace.entries.hasUnconfirmedSave).toBe(false)
    expect(workspace.definition.hasUnconfirmedSave).toBe(true)
    expect(dataSet.saveJournal).toMatchObject({batchId, completed: true,
      views: [{tableName: '_Base_DictData', state: 'applied'}]})
  } finally {dataSet.destroy()}
})

describe('dictionary code uniqueness at save', () => {
  it.each(['edit', 'add', 'candidate', 'two-edits'] as const)('keeps %s duplicates in the original draft without dispatch', async mode => {
    const {http, workspace, dataSet} = fixture()
    http.records['_Base_DictData']!.push({...initialEntry, rowid: 'E2', val: 'Blue'})
    try {
      await workspace.load()
      const entries = workspace.entries
      let id: string | number = 'E1'
      if (mode === 'add' || mode === 'candidate') {
        if (mode === 'add') await workspace.addEntry()
        else await workspace.appendEntries([{val: 'green', txt: '新选项'}])
        id = entries.getPkKey(entries.currentRow!)!
        entries.updateEditingValue(id, 'txt', '新选项')
      }
      if (mode === 'two-edits') entries.updateEditingValue('E2', 'val', 'red')
      const code = mode === 'two-edits' ? ' RED ' : ' blue '
      entries.updateEditingValue(id, 'val', code)
      await expect(workspace.saveData()).rejects.toThrow(/编码重复/)
      expect(http.saves).toHaveLength(0)
      expect(entries.getEditingRow(id)?.['val']).toBe(code)
      entries.updateEditingValue(id, 'val', 'Ready')
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      expect(http.records['_Base_DictData']!.some(row => row['val'] === 'Ready')).toBe(true)
    } finally {dataSet.destroy()}
  })

  it('compares final codes rather than original rows when swapping codes with identical labels', async () => {
    const {http, workspace, dataSet} = fixture()
    http.records['_Base_DictData']!.push({...initialEntry, rowid: 'E2', val: 'Blue'})
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'val', 'Blue')
      workspace.entries.updateEditingValue('E2', 'val', '00')
      await workspace.saveData()
      expect(http.records['_Base_DictData']!.map(row => row['val'])).toEqual(['Blue', '00'])
    } finally {dataSet.destroy()}
  })

  it('refuses code changes and candidates against partial results but preserves label-only maintenance', async () => {
    const {http, workspace, dataSet} = fixture()
    http.records['_Base_DictData']!.push({...initialEntry, rowid: 'E2', val: 'Blue'})
    http.responseLimit = 1
    workspace.entries.queryConfig = {...workspace.entries.queryConfig, allPages: false}
    try {
      await workspace.load()
      expect.soft(workspace.entryAppendError([{val: 'Blue', txt: '新选项'}])).toMatch(/完整/)
      workspace.entries.updateEditingValue('E1', 'val', 'Blue')
      await expect(workspace.saveData()).rejects.toThrow(/完整/)
      expect(http.saves).toHaveLength(0)
      workspace.entries.discardPendingChanges()
      workspace.entries.updateEditingValue('E1', 'txt', '新名称')
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
    } finally {dataSet.destroy()}
  })
})

it('requires the original complete entry query for both candidate and edited codes', async () => {
  const {http, workspace, dataSet} = fixture()
  try {
    await workspace.load()
    await workspace.entries.refresh()
    expect(workspace.entryAppendError([{val: '01', txt: '白'}])).toMatch(/失效/)
    workspace.entries.updateEditingValue('E1', 'val', '01')
    await expect(workspace.saveData()).rejects.toThrow(/失效/)
    expect(http.saves).toHaveLength(0)
    await workspace.load(true)
    expect(workspace.entryAppendError([{val: '01', txt: '白'}])).toBeUndefined()
  } finally {dataSet.destroy()}
})

describe('dictionary entry removal scope', () => {
  it.each(['definition', 'entries', 'application'] as const)('does not stage a removal after an independent %s refresh', async mode => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      expect(workspace.canRemoveEntry('E1')).toBe(true)
      if (mode === 'application') http.records['_Base_DictType']![0]!['AppId'] = 'OTHER'
      const target = mode === 'entries' ? workspace.entries : workspace.definition
      await target.refresh()
      expect(target.loadingError).toBeNull()
      expect.soft(workspace.canRemoveEntry('E1')).toBe(false)
      await expect(workspace.removeEntry('E1')).rejects.toThrow(/不允许|失效|变化/)
      expect(workspace.pending).toBe(false)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('retains the staged deletion without dispatch after the definition moves to another application', async () => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      await workspace.removeEntry('E1')
      http.records['_Base_DictType']![0]!['AppId'] = 'OTHER'
      await workspace.definition.refresh()
      expect(workspace.definition.rows[0]?.['AppId']).toBe('OTHER')
      await expect(workspace.saveData()).rejects.toThrow(/失效|变化/)
      expect(http.saves).toHaveLength(0)
      expect(workspace.entries.dirtyTracking.pendingDeleteIds.has('E1')).toBe(true)
      await workspace.load(true)
      expect(workspace.pending).toBe(false)
      expect(workspace.canRemoveEntry('E1')).toBe(true)
      expect(http.records['_Base_DictData']).toHaveLength(1)
    } finally {dataSet.destroy()}
  })

  it('does not accept the old entry query if its parent refreshes while entries load', async () => {
    const {workspace, http, dataSet} = fixture()
    try {
      http.beforeRead = async () => {
        if (http.reads.length === 2) await workspace.definition.refresh()
      }
      await expect(workspace.load()).rejects.toThrow(/失效|变化/)
      expect(workspace.canRemoveEntry('E1')).toBe(false)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })
})

it('不能用等量删除回执确认字典改名', async () => {
  const {workspace, dataSet} = fixture(new DictionaryHttp())
  try {
    await workspace.load()
    workspace.definition.updateEditingValue('D1', 'TypeName', '变更')
    const save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const batch = result.data!
      return {...result, data: {...batch, deletedCount: batch.savedCount, savedCount: 0,
        viewResults: batch.viewResults.map(item => ({...item, deletedCount: item.savedCount, savedCount: 0}))}}
    })
    await expect(workspace.saveDesign()).rejects.toThrow('字典保存分项')
  } finally {
    dataSet.destroy()
  }
})

it.each(['revoked', 'rebound', 'changed', 'missing', 'allowed'] as const)(
  '只暂存删除时按原条目和本人最新许可复查 %s', async mode => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      await workspace.removeEntry('E1')
      if (mode === 'revoked') http.denyDeleteIds = ['E1']
      if (mode === 'rebound') http.records['_Base_DictType']![0]!['AppId'] = 'OTHER'
      if (mode === 'changed') http.records['_Base_DictData']![0]!['val'] = 'OTHER'
      if (mode === 'missing') http.records['_Base_DictData'] = []
      if (mode === 'allowed') {
        await workspace.saveData()
        expect(http.saves).toHaveLength(1)
        expect(http.records['_Base_DictData']).toHaveLength(0)
      } else {
        await expect(workspace.saveData()).rejects.toThrow(/不允许|变化/)
        expect(http.saves).toHaveLength(0)
        expect(workspace.entries.dirtyTracking.pendingDeleteIds.has('E1')).toBe(true)
      }
    } finally {dataSet.destroy()}
  },
)
