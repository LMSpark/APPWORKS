import {describe, expect, it, vi} from 'vitest'
import {
  bodyText, click, confirmBox, databasePicker, fillCreate, http, inputValues, open, pageUi, pickDatabase, rowButtonFor,
} from './application-manager-page-test-setup'
import {DOMWrapper} from '@vue/test-utils'
import {settle} from './application-manager-page-harness'
import {DATABASE_RELATIONS_SCENARIO} from './application-manager.fixture'

async function searchDatabases(value: string): Promise<void> {
  const dialog = databasePicker()
  const input = dialog.querySelector<HTMLInputElement>('.renderer-table-filters input')
  if (!input) throw new Error('数据库名称筛选未渲染')
  await new DOMWrapper(input).setValue(value)
  await settle()
  const search = [...dialog.querySelectorAll('button')].find(item => item.textContent?.trim() === '查询')
  if (!search) throw new Error('数据库查询按钮未渲染')
  search.click()
  await settle()
}
async function nextDatabasePage(): Promise<void> {
  const next = databasePicker().querySelector<HTMLButtonElement>('.btn-next, [data-action="next-page"]')
  if (!next || next.disabled) throw Error('数据库下一页不可用')
  next.click()
  await settle()
}
type DatabaseCandidateTable = '_base_dbInfo' | 'db_relation_sel'
type DatabaseCandidateChange = 'revoked' | 'duplicate' | 'unreadable'

function changeDatabaseCandidate(table: DatabaseCandidateTable, mode: DatabaseCandidateChange): void {
  const rows = http.records[table]!
  const candidate = rows.find(row => row['Id'] === 'DATABASE-2')!
  if (mode === 'revoked') http.records[table] = rows.filter(row => row !== candidate)
  if (mode === 'duplicate') rows.push({...candidate})
  if (mode === 'unreadable') http.hiddenFieldsById[table] = {'DATABASE-2': ['Remark']}
}
function seedDatabaseCandidates(table: DatabaseCandidateTable): void {
  http.records[table]?.push(...Array.from({length: 11}, (_, index) => ({
    Id: `DATABASE-PAGE-${index}`, Name: `候选库${String(index).padStart(2, '0')}`,
    ServerName: `page server ${index}`, Port: 4100 + index, Type: 'MySql', SchemaName: '', Remark: `候选描述${index}`,
  })))
}
function assertExactDatabaseRead(query: unknown, id: string): void {
  const issue = document.body.querySelector('.el-dialog [role="alert"]')?.textContent?.trim()
  expect(query, issue).toMatchObject({PageParam: {index: 1, size: 2}})
  expect(JSON.stringify(query)).toContain(`"Field":"Id","Operator":"equal","Value":null,"ValueFun":{"Type":"GetConstValue","Value":"${id}"}`)
}

describe('application database pickers through original routes', () => {
  it('pages and filters default database candidates, then reads the chosen formal key and reopens the saved relation', async () => {
    seedDatabaseCandidates('_base_dbInfo')
    const {wrapper, view} = await open()
    await click('新增')
    const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
    const appId = main.getPkKey(main.rows[0]!)!
    main.updateEditingValue(appId, 'AppName', 'paged database app')
    main.updateEditingValue(appId, 'AppDesc', 'paged database description')
    main.updateEditingValue(appId, 'WebUrl', '/paged-database')
    owner.updateEditingValue(owner.getPkKey(owner.currentRow!)!, 'UserIdField', 'USER-1')
    const reads = () => http.reads.filter(read => read.table === '_base_dbInfo').map(read => read.data)

    await click('选择')
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 1, size: 10}})
    await nextDatabasePage()
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 2, size: 10}})
    await searchDatabases('候选库10')
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 1, size: 10}})
    expect(JSON.stringify(reads().at(-1))).toContain('候选库10')
    expect(databasePicker().textContent).not.toContain('候选库09')
    expect(databasePicker().textContent).not.toContain('刷新候选')
    await pickDatabase('page server 10')
    assertExactDatabaseRead(reads().at(-1), 'DATABASE-PAGE-10')
    expect(inputValues()).toContain('候选库10 / 候选描述10')
    expect(http.saves).toEqual([])

    const relationReadsBefore = http.reads.length
    await click('保存')
    const relation = http.saves.find(save => save.table === 'Base_AppAndSource_Relation')?.added[0]
    expect(relation).toMatchObject({sysid: appId, type: 'database', conid: 'DATABASE-PAGE-10',
      conName: '候选库10', cnName: '候选描述10', isRef: 0})
    await vi.waitFor(() => expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success'))
    const relationReads = http.reads.slice(relationReadsBefore).filter(read => read.table === 'Base_AppAndSource_Relation')
    expect(relationReads.some(read => JSON.stringify(read.data).includes(`"Value":["${String(relation?.['rowid'])}"]`))).toBe(true)
    expect(relationReads.some(read => JSON.stringify(read.data).includes(`"Field":"sysid","Operator":"equal","Value":null,"ValueFun":{"Type":"GetConstValue","Value":"${appId}"}`))).toBe(true)

    await wrapper.get('.renderer-table-filters input').setValue('paged database description')
    await click('查询')
    rowButtonFor(wrapper, 'paged database description', '编辑').click()
    await vi.waitFor(() => expect(inputValues()).toContain('候选库10 / 候选描述10'))
  })

  it.each(['revoked', 'duplicate', 'unreadable'] as const)(
    'does not stage or save a default database if the formal candidate is %s', async mode => {
      const {view} = await open()
      await click('新增')
      const main = view('Base_AppSystemList', 'form')
      const appId = main.getPkKey(main.rows[0]!)!
      await click('选择')
      changeDatabaseCandidate('_base_dbInfo', mode)
      const readsBefore = http.reads.length
      await pickDatabase('server 2')
      const exact = http.reads.slice(readsBefore).find(read => read.table === '_base_dbInfo')
      assertExactDatabaseRead(exact?.data, 'DATABASE-2')
      expect(databasePicker().querySelector('[role="alert"]')?.textContent).toBeTruthy()
      expect(inputValues()).not.toContain('database 2 / 数据库 2')
      expect(view('Base_AppAndSource_Relation').rows.every(row => row['sysid'] !== appId)).toBe(true)
      expect(http.saves).toEqual([])
    },
  )

  it.each(['search', 'page', 'confirm', 'replace', 'stage'])('retires default database selection on lost application draft during %s', async action => {
    seedDatabaseCandidates('_base_dbInfo')
    const {view} = await open()
    await click('新增')
    const main = view('Base_AppSystemList', 'form'), relation = view('Base_AppAndSource_Relation')
    const appId = main.getPkKey(main.rows[0]!)!
    await click('选择')
    const reads = () => http.reads.filter(read => read.table === '_base_dbInfo').length
    const before = reads()
    const add = relation.addRow.bind(relation)
    const stage = vi.spyOn(relation, 'addRow')
    if (action === 'stage') {
      stage.mockImplementationOnce(async (...args) => {
        const draft = await add(...args)
        main.discardPendingChanges([appId])
        return draft
      })
    } else {
      main.discardPendingChanges([appId])
      if (action === 'replace') {
        await main.addRowWithIdentity({field: 'rowid', value: appId}, {AppName: 'replacement'})
        expect(main.dirtyTracking.isPendingCreate(appId)).toBe(true)
      }
    }
    if (action === 'search') await searchDatabases('候选库10')
    else if (action === 'page') await nextDatabasePage()
    else await pickDatabase('server 2')
    expect(reads()).toBe(before + (action === 'stage' ? 1 : 0))
    expect(stage).toHaveBeenCalledTimes(action === 'stage' ? 1 : 0)
    expect(relation.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(http.saves).toEqual([])
    expect(databasePicker().textContent).toContain('请重开选择')
  })

  it('replaces a default database on the same live application draft', async () => {
    const {view} = await open()
    await fillCreate(view)
    const relation = view('Base_AppAndSource_Relation')
    const id = relation.getPkKey(relation.rows[0]!)!
    await click('选择')
    await pickDatabase('server 2')
    expect(relation.getEditingRow(id)?.['conid']).toBe('DATABASE-2')
    expect(relation.rows).toHaveLength(1)
    expect(http.saves).toEqual([])
  })

  it('does not dispatch application creation when the chosen default database is revoked before saving', async () => {
    const {view} = await open()
    await fillCreate(view)
    expect(inputValues()).toContain('database 1 / 数据库 1')
    http.records['_base_dbInfo'] = http.records['_base_dbInfo']!.filter(row => row['Id'] !== 'DATABASE-1')
    const readsBefore = http.reads.length
    await click('保存')
    expect(http.saves).toEqual([])
    const exact = http.reads.slice(readsBefore).find(read => read.table === '_base_dbInfo')
    assertExactDatabaseRead(exact?.data, 'DATABASE-1')
    expect(bodyText()).toContain('新增应用系统')
  })

  it.each([
    {entry: 'manager', sysid: 'APP-3', linkedDatabase: 'DATABASE-3', server: 'server 3'},
    {entry: 'relations', sysid: 'APP-1', linkedDatabase: 'DATABASE-1', server: 'server 1'},
  ] as const)(
    'pages and filters the $entry association candidates and confirms the original relation', async ({entry, sysid, linkedDatabase, server}) => {
      seedDatabaseCandidates('db_relation_sel')
      const {wrapper} = await open(true, entry)
      if (entry === 'manager') rowButtonFor(wrapper, 'fixture record 3', '关联数据库').click()
      await vi.waitFor(() => expect(bodyText()).toContain(server))
      const reads = () => http.reads.filter(read => read.table === 'db_relation_sel').map(read => read.data)
      const context = {Table: [{Name: 'db_relation_sel', inputParams: [
        {Name: 'conidsArray', Value: [linkedDatabase]}, {Name: 'database', Value: 'database'}, {Name: 'sysid', Value: sysid},
      ]}]}
      await click('添加')
      expect(reads().at(-1)).toMatchObject({...context, PageParam: {index: 1, size: 10}})
      await nextDatabasePage()
      expect(reads().at(-1)).toMatchObject({...context, PageParam: {index: 2, size: 10}})
      await searchDatabases('候选库10')
      expect(reads().at(-1)).toMatchObject({...context, PageParam: {index: 1, size: 10}})
      expect(JSON.stringify(reads().at(-1))).toContain('候选库10')
      expect(databasePicker().textContent).not.toContain('候选库09')
      const readsBefore = http.reads.length
      await pickDatabase('候选库10', '选择')
      assertExactDatabaseRead(reads().at(-1), 'DATABASE-PAGE-10')
      expect(reads().at(-1)).toMatchObject(context)
      expect(http.saves).toHaveLength(1)
      const relation = http.saves[0]?.added[0]
      expect(relation).toMatchObject({sysid, type: 'database', conid: 'DATABASE-PAGE-10',
        conName: '候选库10', cnName: '候选描述10', isRef: 1})
      const readback = http.reads.slice(readsBefore).find(read => read.table === 'Base_AppAndSource_Relation'
        && JSON.stringify(read.data).includes(`"Field":"rowid","Operator":"equal","Value":null,"ValueFun":{"Type":"GetConstValue","Value":"${String(relation?.['rowid'])}"}`))
      expect(readback?.data).toMatchObject({PageParam: {index: 1, size: 2}})
      expect(JSON.stringify(readback?.data)).toContain(sysid)
      expect(bodyText()).toContain('关联成功')
      expect(bodyText()).toContain('候选库10')
    },
  )

  it.each(['revoked', 'duplicate', 'unreadable'] as const)(
    'does not save an association if the original database candidate is %s', async mode => {
      await open(true, 'relations')
      await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
      await click('添加')
      changeDatabaseCandidate('db_relation_sel', mode)
      const readsBefore = http.reads.length
      await pickDatabase('database 2', '选择')
      const exact = http.reads.slice(readsBefore).find(read => read.table === 'db_relation_sel')
      assertExactDatabaseRead(exact?.data, 'DATABASE-2')
      expect(databasePicker().querySelector('[role="alert"]')?.textContent).toBeTruthy()
      expect(http.saves).toEqual([])
      expect(http.records['Base_AppAndSource_Relation']?.filter(row => row['sysid'] === 'APP-1'))
        .toEqual([expect.objectContaining({rowid: 'RELATION-1', conid: 'DATABASE-1'})])
    },
  )

  it.each(['hidden', 'incomplete'] as const)(
    'does not transmit association inputs when the original relation result is %s', async mode => {
      if (mode === 'hidden') http.hiddenFieldsById['Base_AppAndSource_Relation'] = {'RELATION-1': ['conid']}
      else http.amendReadResult = (table, response) => {
        if (table === 'Base_AppAndSource_Relation') delete response['Count']
      }
      await open(true, 'relations')
      await click('添加')
      expect(http.reads.filter(read => read.table === 'db_relation_sel')).toEqual([])
      expect(bodyText()).not.toContain('选择数据库')
      expect(http.saves).toEqual([])
    },
  )

  it.each(['changed-database', 'became-default', 'invalid-flag', 'text-flag', 'revoked-delete', 'expired-proof', 'lost-receipt', 'changed-row', 'unchanged'])(
    'rechecks the original database reference before removal (%s)', async mode => {
      const table = 'Base_AppAndSource_Relation'
      const reference = {rowid: 'REF-X', sysid: 'APP-1', type: 'database', conid: 'DATABASE-2', conName: '同名库', isRef: 1}
      http.records[table]?.push(reference)
      const {observed} = await open(true, 'relations')
      await vi.waitFor(() => expect(bodyText()).toContain('同名库'))
      const target = [...observed].find(runtime => runtime.getDataSet(DATABASE_RELATIONS_SCENARIO))
        ?.getDataSet(DATABASE_RELATIONS_SCENARIO)?.getView(table)
      const row = target?.rows.find(item => item['rowid'] === 'REF-X')
      const other = target?.rows.find(item => item['rowid'] !== 'REF-X')
      if (!target || !row || !other) throw Error('缺少应用原关联或默认库')
      if (mode === 'expired-proof') {
        const remove = target.removeRow.bind(target)
        vi.spyOn(target, 'removeRow').mockImplementationOnce(async id => {
          const result = await remove(id)
          target.dataSet?.getView(table, 'readback')?.resetState()
          return result
        })
      }
      target.setCurrentRow(row)
      await settle()
      confirmBox.mockImplementationOnce(async () => {
        if (mode === 'changed-database') reference.conid = 'DATABASE-3'
        if (mode === 'became-default') reference.isRef = 0
        if (mode === 'invalid-flag') Object.assign(reference, {isRef: '1e0'})
        if (mode === 'text-flag') Object.assign(reference, {isRef: '1'})
        if (mode === 'revoked-delete') http.denyDelete.add(table)
        if (mode === 'lost-receipt') http.failAfterWrite = true
        if (mode === 'changed-row') target.setCurrentRow(other)
        return 'confirm'
      })
      await click('删除')
      expect(confirmBox).toHaveBeenCalledOnce()
      if (mode === 'lost-receipt') {
        expect(bodyText()).toContain('删除结果未知')
        expect(target.hasUnconfirmedSave).toBe(true)
        expect(target.dirtyTracking.isPendingDelete('REF-X')).toBe(true)
        await click('核验原提交')
        expect(http.saves).toHaveLength(1)
        return
      }
      if (mode === 'unchanged' || mode === 'text-flag') {
        expect(http.saves).toEqual([{table, added: [], changed: [], deleted: [expect.objectContaining({rowid: 'REF-X'})]}])
        expect(bodyText()).toContain('删除成功')
        return
      }
      expect(http.saves).toHaveLength(0)
      expect(bodyText()).toContain('删除数据库关联失败')
      expect(target.dirtyTracking.hasPendingChanges()).toBe(false)
    },
  )

  it.each(['search', 'page', 'choose'])('stops %s after the original relation query is replaced', async action => {
    seedDatabaseCandidates('db_relation_sel')
    const {observed} = await open(true, 'relations')
    await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
    const scenario = DATABASE_RELATIONS_SCENARIO
    const target = [...observed].find(runtime => runtime.getDataSet(scenario))?.getDataSet(scenario)?.getView('Base_AppAndSource_Relation')
    if (!target) throw Error('缺少原应用关联视图')
    await click('添加')
    const reads = () => http.reads.filter(read => read.table === 'db_relation_sel')
    expect(reads()).toHaveLength(1)
    await target.refresh()
    await settle()
    if (action === 'search') await searchDatabases('候选库10')
    else if (action === 'page') await nextDatabasePage()
    else await pickDatabase('database 2', '选择')
    expect(reads()).toHaveLength(1)
    expect(http.saves).toEqual([])
    expect(databasePicker().textContent).toContain('请重开选择')
  })

  it('does not save or retain an association draft when its database is revoked while staging the row', async () => {
    const {observed} = await open(true, 'relations')
    await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
    const scenarioId = DATABASE_RELATIONS_SCENARIO
    const dataSet = [...observed].find(runtime => runtime.getDataSet(scenarioId))?.getDataSet(scenarioId)
    const target = dataSet?.getView('Base_AppAndSource_Relation')
    if (!target) throw new Error('缺少正式关联视图')
    const add = target.addRow.bind(target)
    const stage = vi.spyOn(target, 'addRow').mockImplementationOnce(async (...args) => {
      const draft = await add(...args)
      changeDatabaseCandidate('db_relation_sel', 'revoked')
      return draft
    })
    await click('添加')
    await pickDatabase('database 2', '选择')
    expect(stage).toHaveBeenCalledOnce()
    expect(http.saves).toEqual([])
    expect(target.rows.some(row => row['conid'] === 'DATABASE-2')).toBe(false)
    expect(http.records['Base_AppAndSource_Relation']?.filter(row => row['sysid'] === 'APP-1'))
      .toEqual([expect.objectContaining({rowid: 'RELATION-1', conid: 'DATABASE-1'})])
  })
})

it.each(['近似引用', '地址不可读', '身份不可读', '正常'])('关联库详情只显示原键且可读的字段（%s）', async mode => {
  const table = '_base_dbInfo'
  if (mode === '近似引用') http.records['Base_AppAndSource_Relation']![0]!['conid'] = ' DATABASE-1 '
  if (mode === '地址不可读') http.hiddenFieldsById[table] = {'DATABASE-1': ['ServerName']}
  if (mode === '身份不可读') http.hiddenFieldsById[table] = {'DATABASE-1': ['Id']}
  await open(true, 'relations')
  await vi.waitFor(() => expect(bodyText()).toContain('数据库 1'))
  await settle()
  if (mode === '正常') expect(bodyText()).toContain('server 1')
  else expect(bodyText()).not.toContain('server 1')
  if (mode === '地址不可读') expect(bodyText()).toContain('3306')
  expect(http.saves).toEqual([])
})

it.each(['removed-visible', 'created-replaced', 'missing-count'] as const)(
  'requires the association directory to agree with the original receipt and retries reads only (%s)', async mode => {
    const table = 'Base_AppAndSource_Relation'
    const reference = {rowid: 'REF-X', sysid: 'APP-1', type: 'database', conid: 'DATABASE-2', conName: '原引用库', isRef: 1}
    if (mode === 'removed-visible') http.records[table]?.push(reference)
    const {observed, wrapper} = await open(true, mode === 'missing-count' ? 'manager' : 'relations')
    if (mode === 'missing-count') rowButtonFor(wrapper, 'needle description', '关联数据库').click()
    await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
    const target = [...observed].find(runtime => runtime.getDataSet(DATABASE_RELATIONS_SCENARIO))
      ?.getDataSet(DATABASE_RELATIONS_SCENARIO)?.getView(table)
    if (!target) throw Error('缺少原关联视图')
    const refresh = target.requestRefresh.bind(target)
    vi.spyOn(target, 'requestRefresh').mockImplementationOnce(options => {
      http.amendReadResult = (name, result) => {
        if (name !== table || !Array.isArray(result['Items'])) return
        if (mode === 'missing-count') delete result['Count']
        else if (mode === 'removed-visible') Object.assign(result['Items'][0], reference)
        else Object.assign(result['Items'].find(row => row['conid'] === 'DATABASE-2'), {rowid: 'OTHER'})
      }
      return refresh(options)
    })
    if (mode === 'removed-visible') {
      target.setCurrentRowById('REF-X')
      await settle()
      confirmBox.mockResolvedValueOnce('confirm')
      await click('删除')
    } else {
      await click('添加')
      await pickDatabase('database 2', '选择')
    }
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).toContain('已确认，关联列表回读失败')
    expect(bodyText()).not.toContain('选择数据库')
    delete http.amendReadResult
    if (mode === 'missing-count') {
      await click('关闭')
      rowButtonFor(wrapper, 'fixture record 3', '关联数据库').click()
      await vi.waitFor(() => expect(bodyText()).toContain('server 3'))
      expect(bodyText()).not.toContain('重读原关联')
      await click('关闭')
      rowButtonFor(wrapper, 'needle description', '关联数据库').click()
      await vi.waitFor(() => expect(bodyText()).toContain('重读原关联'))
    }
    await click('重读原关联')
    expect(bodyText()).toContain(mode === 'removed-visible' ? '删除成功' : '关联成功')
    expect(bodyText()).not.toContain('重读原关联')
    expect(http.saves).toHaveLength(1)
  },
)

it.each(['relations', 'manager'] as const)('关联库详情在目录失效后撤下原地址和端口，重读只取新值（%s）', async host => {
  const {wrapper, observed} = await open(true, host)
  if (host === 'manager') rowButtonFor(wrapper, 'needle description', '关联数据库').click()
  await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
  const table = '_base_dbInfo'
  const catalog = [...observed].find(runtime => runtime.getDataSet(DATABASE_RELATIONS_SCENARIO))
    ?.getDataSet(DATABASE_RELATIONS_SCENARIO)?.getView(table)
  if (!catalog) throw Error('缺少关联数据库目录')
  catalog.filterExpression = {field: 'Id', operator: 'eq', value: 'DATABASE-1'}
  await settle()
  expect(bodyText()).not.toContain('server 1')
  expect(bodyText()).not.toContain('3306')
  expect((await catalog.requestRefresh({defer: false})).refreshStatus).toBe('read')
  await settle()
  expect(bodyText()).not.toContain('server 1')
  expect(bodyText()).toContain('数据库目录范围已变化')
  catalog.filterExpression = undefined
  http.beforeDefinitionRead = async name => {if (name === table) throw Error('目录暂不可用')}
  expect((await catalog.requestRefresh({defer: false})).success).toBe(false)
  await settle()
  expect(bodyText()).not.toContain('server 1')
  expect(bodyText()).toContain('获取数据库信息失败')
  delete http.beforeDefinitionRead
  const record = http.records[table]!.find(row => row['Id'] === 'DATABASE-1')!
  http.amendReadResult = (name, result) => {if (name === table) delete result['Count']}
  await click('重读数据库信息')
  expect(bodyText()).not.toContain('server 1')
  expect(bodyText()).toContain('重读数据库信息')
  delete http.amendReadResult
  record['ServerName'] = 'updated-host'
  await click('重读数据库信息')
  await vi.waitFor(() => expect(bodyText()).toContain('updated-host'))
  expect(bodyText()).not.toContain('server 1')
  expect(http.saves).toEqual([])
})

it.each(['absent', 'more'])('缺少逻辑视图明确末页时拒绝回填数据库并保持零写（%s）', async mode => {
  await open(true, 'relations')
  await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
  await click('添加')
  http.amendReadResult = (table, result) => {
    if (table !== 'db_relation_sel') return
    if (mode === 'absent') delete result['hasNextPage']
    else result['hasNextPage'] = true
  }
  const start = http.reads.length
  await pickDatabase('database 2', '选择')
  assertExactDatabaseRead(http.reads.slice(start).find(read => read.table === 'db_relation_sel')?.data, 'DATABASE-2')
  expect(databasePicker().querySelector('[role="alert"]')?.textContent).toBeTruthy()
  expect(http.saves).toEqual([])
})
