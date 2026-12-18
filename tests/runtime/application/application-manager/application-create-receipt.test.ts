import {expect, it, vi} from 'vitest'
import {bodyText, click, fillCreate, http, open, pageUi, rowButtonFor, session} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it.each(['重复回执', '混入删除'])('应用主记录新增遇到%s时不派发后继操作，也不重复创建', async mode => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    const receipts = result.results[0]?.data?.viewResults
    const receipt = receipts?.[0]
    if (!receipts || !receipt) throw Error('缺少主记录回执')
    if (mode === '重复回执') receipts.push({...receipt})
    else receipts[0] = {...receipt, deletedCount: 1}
    return result
  })
  await click('保存')
  expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
  expect(bodyText()).toContain('应用主记录缺少原键新增回执')
  await click('保存')
  expect(http.saves).toHaveLength(1)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
})

it.each([
  {table: 'Base_AppAndSource_Relation', error: '默认数据库回读未确认', retry: '核验开通关联'},
  {table: 'Base_NavigationInfo', error: '导航根回读未确认', retry: '核验开通关联'},
  {table: 'Base_MainBody_RoleUser', error: '原关系回读未确认', retry: '核验负责人'},
])('开通分项 $table 新增同时报告删除时不认领成功且不重发', async ({table, error, retry}) => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(dispatch).mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    const receipts = result.results.flatMap(item => item.data?.viewResults ?? [])
    const receipt = receipts.find(item => item.tableName === table)
    if (!receipt) throw Error('缺少原开通分项')
    receipt.deletedCount = 1
    return result
  })
  await click('保存')
  expect(http.saves).toHaveLength(4)
  expect(bodyText()).toContain(error)
  await click(retry)
  expect(bodyText()).toContain(error)
  expect(http.saves).toHaveLength(4)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
})

it.each(['错批次', '错主键', '少分项'])('应用原次核验遇到%s不接纳，下一次仍只核原请求', async mode => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet()
  let phase = 0
  http.beforeSave = async () => {if (++phase === (mode === '错批次' ? 1 : 2)) http.failAfterWrite = true}
  await click('保存')
  const count = http.saves.length, batchId = ds.saveJournal.batchId
  expect(batchId).toBeTruthy()
  const verify = ds.verifySaveJournalAndRead.bind(ds)
  const calls = vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async options => {
    const result = await verify(options)
    const {journal} = result
    if (mode === '错批次') return {...result, journal: {...journal, batchId: 'OTHER'}}
    const views = mode === '少分项' ? journal.views.slice(1)
      : journal.views.map((item, index) => index ? item : {...item, ids: ['OTHER']})
    return {...result, journal: {...journal, views}}
  })
  await click('核验原提交')
  expect(bodyText()).toContain('原保存批次或办理对象已变化')
  expect(ds.saveJournal.batchId).toBe(batchId)
  await click('核验原提交')
  expect(bodyText()).toContain('原请求终态')
  expect(calls.mock.calls.map(([options]) => options.batchId)).toEqual([batchId, batchId])
  expect(http.saves).toHaveLength(count)
})

it('原次核验缺少批次时不调用保存，恢复批次后只核验原主记录', async () => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet()
  http.failAfterWrite = true
  await click('保存')
  const original = ds.saveJournal
  const save = vi.spyOn(ds, 'saveChanges')
  const verify = vi.spyOn(ds, 'verifySaveJournalAndRead')
  const journal = vi.spyOn(ds, 'saveJournal', 'get').mockReturnValue({...original, batchId: null})
  try {
    await click('核验原提交')
    expect(bodyText()).toContain('原保存批次或办理对象已变化')
    expect(save).not.toHaveBeenCalled()
    expect(verify).not.toHaveBeenCalled()
  } finally {journal.mockRestore()}
  await click('核验原提交')
  expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({batchId: original.batchId}))
  expect(http.saves).toHaveLength(1)
})

it.each(['EntId', 'CreateUser'].flatMap(field => ['create', 'edit', 'readback'].map(mode => ({field, mode}))))(
  'keeps creation identity fixed for $field during $mode', async ({field, mode}) => {
    const {wrapper, view} = await open()
    if (mode === 'edit') {
      rowButtonFor(wrapper, 'needle description', '编辑').click()
      await settle()
    } else await fillCreate(view)
    const main = view('Base_AppSystemList', 'form')
    const id = main.getPkKey(main.rows[0]!)!
    const prior = main.getEditingRow(id)?.[field]
    expect(prior).toEqual(expect.any(String))
    if (mode === 'readback') {
      http.amendReadResult = (table, response) => {
        if (table === 'Base_AppSystemList' && http.saves.length === 1 && Array.isArray(response['Items'])) {
          Object.assign(response['Items'][0], {[field]: ` ${prior}`})
        }
      }
      try {
        await click('保存')
        expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
        expect(bodyText()).toContain('应用主记录回读未确认')
      } finally {delete http.amendReadResult}
      await click('核验应用主记录')
      expect(http.saves).toHaveLength(1)
      expect(bodyText()).toContain('仍有依附记录待提交')
      return
    }
    main.updateEditingValue(id, field, 'OTHER')
    await click('保存')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('应用创建归属不可更改')
    main.updateEditingValue(id, field, prior)
    main.updateEditingValue(id, 'AppDesc', '正常维护')
    await click('保存')
    const writes = http.saves.filter(save => save.table === 'Base_AppSystemList')
    expect(writes).toHaveLength(1)
    if (mode === 'edit') expect(writes[0]?.changed).toEqual([{rowid: id, AppDesc: '正常维护'}])
    else expect(writes[0]?.added[0]).toMatchObject({EntId: 'ENT-1', CreateUser: 'USER-1'})
  },
)

it.each(['user', 'enterprise'])('rejects padded %s identity before application creation', async mode => {
  const {view} = await open()
  await fillCreate(view)
  const {userId} = session.identity, {id} = session.enterprise
  try {
    if (mode === 'user') session.identity.userId = ` ${userId}`
    else session.enterprise.id = `${id} `
    await click('保存')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('无法新增应用系统')
  } finally {
    session.identity.userId = userId
    session.enterprise.id = id
  }
})

it.each([
  {field: 'AppName', value: ' n'},
  {field: 'AppDesc', value: 'd '},
  {field: 'AppType', value: ' 1'},
  {field: 'Memo', value: false},
  {field: 'Memo', value: ' '},
])('创建主记录回读的 $field 与提交原文不符时只核原键，确认前不建依附项', async ({field, value}) => {
  const {view} = await open()
  await fillCreate(view)
  http.amendReadResult = (table, response) => {
    if (table === 'Base_AppSystemList' && http.saves.length === 1 && Array.isArray(response['Items']) && response['Items'].length === 1) {
      Object.assign(response['Items'][0], {[field]: value})
    }
  }
  try {
    await click('保存')
    expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
    expect(bodyText()).toContain('应用主记录回读未确认')
  } finally {delete http.amendReadResult}
  await click('核验应用主记录')
  expect(http.saves).toHaveLength(1)
  expect(bodyText()).toContain('仍有依附记录待提交')
  await click('保存')
  expect(http.saves.map(save => save.table).sort()).toEqual([
    'Base_AppAndSource_Relation', 'Base_AppSystemList', 'Base_MainBody_RoleUser', 'Base_NavigationInfo',
  ])
})

it.each(['opening', 'submit'])('人员所属企业与创建企业不一致时禁止登记应用 %s', async phase => {
  const {view} = await open()
  const original = session.identity.enterpriseId
  try {
    if (phase === 'submit') await fillCreate(view)
    session.identity.enterpriseId = 'ENT-2'
    await click(phase === 'submit' ? '保存' : '新增')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('无法新增应用系统')
    if (phase === 'opening') {
      expect(document.querySelector('.el-dialog__title')?.textContent).not.toBe('新增应用系统')
      expect(view('Base_AppSystemList', 'form').dirtyTracking.hasPendingChanges()).toBe(false)
    }
  } finally {session.identity.enterpriseId = original}
})

it('主记录原文一致才按显示规则建立导航根，不改登记正文', async () => {
  const {view} = await open()
  await fillCreate(view)
  const main = view('Base_AppSystemList', 'form')
  const id = main.getPkKey(main.rows[0]!)!
  const text = {AppName: ' 新系统 ', AppDesc: ' 简称 ', Memo: ' 备注 '}
  for (const [field, value] of Object.entries(text)) main.updateEditingValue(id, field, value)
  await click('保存')
  const added = (table: string) => http.saves.find(save => save.table === table)?.added[0]
  expect(added('Base_AppSystemList')).toMatchObject({rowid: id, ...text})
  expect(added('Base_NavigationInfo')).toMatchObject({rowid: id, name: '新系统', FunName: '简称', memo: '备注'})
  expect(http.saves).toHaveLength(4)
})

it.each([['EntId', 'OTHER'], ['CreateUser', 'OTHER'], ['AppType', '6']])(
  '补办开通关联前按原应用键复查 %s，恢复后不重复登记', async (field, replacement) => {
    const {view} = await open()
    await fillCreate(view)
    let calls = 0
    http.beforeSave = async () => {if (++calls === 1) http.rejectNextSave = true}
    await click('保存')
    expect(bodyText()).toContain('应用系统已创建，默认数据库、负责人或导航根未写入')
    const main = 'Base_AppSystemList'
    const id = http.saves[0]?.added[0]?.['rowid']
    const original = http.records[main]?.find(row => row['rowid'] === id)
    if (!id || !original) throw Error('缺少已登记应用主记录')
    const prior = original[field]
    original[field] = replacement
    await click('保存')
    expect(http.saves.map(item => item.table)).toEqual([main])
    expect(bodyText()).toContain('应用主记录回读未确认')
    original[field] = prior
    await click('核验应用主记录')
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).toContain('仍有依附记录待提交')
    original[field] = replacement
    await click('保存')
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).toContain('应用主记录回读未确认')
    original[field] = prior
    await click('核验应用主记录')
    await click('保存')
    expect(http.saves.map(item => item.table).sort()).toEqual([
      'Base_AppAndSource_Relation', main, 'Base_MainBody_RoleUser', 'Base_NavigationInfo',
    ])
    expect(http.saves.find(item => item.table === 'Base_NavigationInfo')?.added[0]?.['rowid']).toBe(id)
  },
)

it.each(['Base_AppSystemList', 'Base_AppAndSource_Relation', 'Base_NavigationInfo'])(
  '新应用登记前检查 %s 的完整性和占用，冲突解除后可重新打开', async table => {
    const {view} = await open()
    const main = view('Base_AppSystemList', 'form')
    for (const mode of ['occupied', 'incomplete']) {
      http.amendReadResult = (name, response) => {
        if (name !== table) return
        if (mode === 'incomplete') delete response['Count']
        else {
          const id = main.queryContext?.['appId']
          const record = table === 'Base_AppAndSource_Relation'
            ? {rowid: 'occupied', sysid: id, type: 'database', isRef: 0}
            : {rowid: id, SysId: id, prowid: '000000'}
          Object.assign(response, {Items: [record], Count: 1})
        }
      }
      try {await click('新增')} finally {delete http.amendReadResult}
      expect(bodyText()).toContain(mode === 'occupied' ? '新应用键已存在' : '数据资源分页缺少后端总数')
      expect(main.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(view('Base_MainBody_RoleUser').dirtyTracking.hasPendingChanges()).toBe(false)
      expect(http.saves).toHaveLength(0)
    }
    await click('新增')
    expect(bodyText()).toContain('新增应用系统')
    expect(main.dirtyTracking.hasPendingChanges()).toBe(true)
  },
)

it.each([
  ['IsProjectRelation', 0], ['isSass', false], ['isWeChat', 0], ['Icon', 'old-icon'],
  ['WeChatUrl', '/old'], ['WeChartimg', '/old.png'], ['isdel', 1], ['IsSys', 0],
  ['isSass', undefined], ['WeChartimg', '隐藏'],
] as const)('应用登记附加字段 %s 回读异常 %s 时只核主记录，恢复后再办关联', async (field, replacement) => {
  const {view} = await open()
  await fillCreate(view)
  const table = 'Base_AppSystemList', main = view(table, 'form')
  const id = main.rows[0]?.['rowid']
  if (typeof id !== 'string') throw Error('缺少应用键')
  const extras = {IsProjectRelation: true, isWeChat: true, Icon: 'icon', WeChatUrl: '/mini', WeChartimg: '/image.png'}
  for (const [key, value] of Object.entries(extras)) main.updateEditingValue(id, key, value)
  if (replacement === '隐藏') http.hiddenFieldsById = {[table]: {[id]: [field]}}
  http.amendReadResult = (name, data) => {
    if (name !== table || replacement === '隐藏' || !http.saves.length || !Array.isArray(data['Items'])) return
    for (const row of data['Items']) if (row['rowid'] === id) {
      if (replacement === undefined) delete row[field]
      else row[field] = replacement
    }
  }
  try {await click('保存')} finally {
    delete http.amendReadResult
    http.hiddenFieldsById = {}
  }
  expect(http.saves[0]?.added[0]).toMatchObject({...extras, IsProjectRelation: 1, isWeChat: 1, isSass: 0, isdel: 0, IsSys: 1})
  expect(http.saves.map(item => item.table)).toEqual([table])
  expect(bodyText()).toContain('应用主记录回读未确认')
  await click('核验应用主记录')
  expect(bodyText()).toContain('仍有依附记录待提交')
  expect(http.saves).toHaveLength(1)
  await click('保存')
  expect(http.saves.map(item => item.table).sort()).toEqual([
    'Base_AppAndSource_Relation', table, 'Base_MainBody_RoleUser', 'Base_NavigationInfo',
  ])
  expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success')
})

it.each([['IsSys', 0], ['isdel', 1], ['isWeChat', 2], ['IsProjectRelation', '1'], ['isSass', null]] as const)(
  '应用登记附加字段 %s 与正式初始标记或开关列类型不符时不派发', async (field, value) => {
    const {view} = await open()
    await fillCreate(view)
    const main = view('Base_AppSystemList', 'form'), id = main.rows[0]?.['rowid']
    if (typeof id !== 'string') throw Error('缺少原应用键')
    main.updateEditingValue(id, field, value)
    await click('保存')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('应用登记标记或开关不符合原列约定')
    expect(main.dirtyTracking.isPendingCreate(id)).toBe(true)
  },
)

it.each([
  ['conid', 'OTHER'], ['conType', 'other'], ['NavigationUrl', '/other'], ['MobileUrl', '/other'],
  ['IsShowAtNav', 0], ['NavigationOrderValue', 2], ['NavigationShowType', 1], ['NavigationType', 1],
] as const)('应用开通导航根 %s 与原提交不同，只核原键不重发', async (field, value) => {
  const {view} = await open()
  await fillCreate(view)
  const table = 'Base_NavigationInfo'
  http.amendReadResult = (name, data) => {
    if (name === table && Array.isArray(data['Items'])) for (const row of data['Items']) row[field] = value
  }
  try {await click('保存')} finally {delete http.amendReadResult}
  expect(http.saves).toHaveLength(4)
  expect(bodyText()).toContain('导航根回读未确认')
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
  await click('核验开通关联')
  expect(http.saves).toHaveLength(4)
  expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success')
})

it.each(['NavigationUrl', 'modid', 'FunName'])('应用开通导航根暂存的 %s 已偏离原登记时不写关联', async field => {
  const {view} = await open()
  await fillCreate(view)
  const root = view('Base_NavigationInfo'), add = root.addRowWithIdentity.bind(root)
  vi.spyOn(root, 'addRowWithIdentity').mockImplementationOnce(async (identity, values) => {
    const row = await add(identity, values)
    root.updateEditingValue(identity.value, field, 'OTHER')
    return row
  })
  await click('保存')
  expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
  expect(bodyText()).toContain('导航根草稿与原应用登记不一致')
  await click('保存')
  expect(http.saves).toHaveLength(1)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
  const id = http.saves[0]?.added[0]?.['rowid']
  if (typeof id !== 'string') throw Error('缺少原应用键')
  root.updateEditingValue(id, field, field === 'NavigationUrl' ? '' : field === 'modid' ? id : 'd')
  await click('保存')
  expect(http.saves).toHaveLength(4)
  expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success')
})

it('应用开通导航根在关联校验中改指时不得写入新入口', async () => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const root = view('Base_NavigationInfo'), relation = view('Base_MainBody_RoleUser')
  const apply = relation.applyEditingRows.bind(relation)
  let changed = false
  vi.spyOn(relation, 'applyEditingRows').mockImplementationOnce(async ids => {
    const result = await apply(ids)
    const id = http.saves[0]?.added[0]?.['rowid']
    if (typeof id !== 'string') throw Error('缺少原应用键')
    root.updateEditingValue(id, 'NavigationUrl', '/other')
    changed = true
    return result
  })
  await click('保存')
  expect(changed).toBe(true)
  expect(dataSet().saveJournal.batchId).toBeNull()
  expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
  const id = http.saves[0]?.added[0]?.['rowid']
  if (typeof id !== 'string') throw Error('缺少原应用键')
  root.updateEditingValue(id, 'NavigationUrl', '')
  await click('保存')
  expect(http.saves).toHaveLength(4)
  expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success')
})

it.each([
  ['sysid', 'another-app'], ['type', 'file'], ['isRef', 1],
] as const)('默认库作用范围 %s 改变时分阶段阻止应用登记和开通，恢复不重复创建', async (field, other) => {
  const {view} = await open()
  await fillCreate(view)
  const table = 'Base_AppAndSource_Relation', relation = view(table)
  const row = relation.rows[0], id = row && relation.getPkKey(row)
  if (!row || id === undefined) throw Error('缺少默认库关系')
  const original = relation.getEditingRow(id)?.[field]
  relation.updateEditingValue(id, field, other)
  await click('保存')
  expect(http.saves).toHaveLength(0)
  expect(bodyText()).toContain('原默认数据库草稿已变化')
  relation.updateEditingValue(id, field, original)
  const root = view('Base_NavigationInfo'), add = root.addRowWithIdentity.bind(root)
  vi.spyOn(root, 'addRowWithIdentity').mockImplementationOnce(async (identity, values) => {
    const result = await add(identity, values)
    relation.updateEditingValue(id, field, other)
    return result
  })
  await click('保存')
  expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
  expect(bodyText()).toContain('原默认数据库草稿已变化')
  relation.updateEditingValue(id, field, original)
  await click('保存')
  expect(http.saves).toHaveLength(4)
  expect(http.saves.find(item => item.table === table)?.added[0]).toMatchObject({
    sysid: http.saves[0]?.added[0]?.['rowid'], type: 'database', isRef: 0, conid: 'DATABASE-1',
  })
  expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success')
})
