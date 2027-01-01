import {flushPromises} from '@vue/test-utils'
import {expect, it, vi} from 'vitest'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {departments, people, jobs, open, openRowDetail, departmentDialog, positionDialog, openPositionForAppointments, setEditorInput} from './hr-master-directory.fixture'

function directoryButton(wrapper: Awaited<ReturnType<typeof open>>['wrapper'], label: string) {
  const button = wrapper.findAll('button').find(item => item.text() === label)
  if (!button) throw Error(`缺少部门目录操作：${label}`)
  return button
}

it('opens an HR department detail from a tree result outside the filtered directory list', async () => {
  const f = await open()
  try {
    const [root, child] = f.http.records[departments.model] ?? []
    if (!root || !child) throw Error('缺少部门测试记录')
    root['Prowid'] = '000000'
    child['Prowid'] = 'D-101'
    delete f.http.hiddenFieldsById[departments.model]
    await f.navigate(departments)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('经营中心'))
    await f.wrapper.get('input[placeholder^="搜索"]').setValue('经营中心')
    await directoryButton(f.wrapper, '查询').trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).not.toContain('研发中心'))
    const readCount = f.http.reads.length
    await directoryButton(f.wrapper, '机构树').trigger('click')
    await vi.waitFor(() => expect(f.wrapper.get('[data-tree-department-label]').text()).toBe('经营中心'))
    expect(f.http.reads[readCount]?.data).toMatchObject({Table: [{Filter: {Field: 'Prowid', Operator: 'in',
      ValueFun: {Value: ['000000']}}}]})
    await directoryButton(f.wrapper, '展开下级').trigger('click')
    const childNode = () => f.wrapper.findAll('[data-tree-department-label]').find(node => node.text() === '研发中心')
    await vi.waitFor(() => expect(childNode()).toBeDefined())
    await childNode()?.trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('D-KEY-2'))
    expect(f.http.reads[readCount + 1]?.data).toMatchObject({Table: [{Filter: {Field: 'Prowid', Operator: 'in',
      ValueFun: {Value: ['000000', 'D-101']}}}]})
    expect(f.http.reads[readCount + 2]?.data).toMatchObject({Table: [{Filter: {Field: 'rowid', Operator: 'equal',
      ValueFun: {Value: 'D-KEY-2'}}}]})
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps an unreadable HR branch out of the tree and releases the view on returning to the list', async () => {
  const f = await open()
  try {
    const [root, child] = f.http.records[departments.model] ?? []
    if (!root || !child) throw Error('缺少部门测试记录')
    root['Prowid'] = '000000'
    child['Prowid'] = 'D-101'
    await f.navigate(departments)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('经营中心'))
    await directoryButton(f.wrapper, '机构树').trigger('click')
    await vi.waitFor(() => expect(f.wrapper.get('[data-tree-department-label]').text()).toBe('经营中心'))
    await directoryButton(f.wrapper, '展开下级').trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('机构树读取失败'))
    expect(f.wrapper.findAll('[data-tree-department-label]')).toHaveLength(0)
    await directoryButton(f.wrapper, '机构列表').trigger('click')
    expect(f.wrapper.text()).toContain('研发中心')
    expect(f.dataSets[0]?.getView(departments.model, 'directoryTree')?.rows).toEqual([])
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each([
  {entry: departments, label: '部门代字', field: 'DepShortName', code: 'ALIAS-OPS', name: '经营中心', excluded: '研发中心', key: 'D-KEY-1',
    names: ['经营中心']},
  {entry: people, label: '工号', field: 'WorkNo', code: 'WORK-B', name: '人员乙', excluded: '无任职人员甲', key: 'P-KEY-B',
    names: ['人员乙', '同编号另一档案']},
])('finds and reads a master record by its additional directory identifier $field', async ({entry, label, field, code, name, excluded, key, names}) => {
  const f = await open()
  try {
    await f.navigate(entry)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain(name))
    await f.wrapper.get('input[placeholder^="搜索"]').setValue(code)
    const search = f.wrapper.findAll('button').find(button => button.text().trim() === '查询')
    if (!search) throw Error('Missing directory search action')
    await search.trigger('click')
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Type: 'or', Filters: expect.arrayContaining([expect.objectContaining({Type: 'cond', Field: field, Operator: 'contains',
        ValueFun: {Type: 'GetConstValue', Value: code}})]),
    }}]})
    await vi.waitFor(() => {
      expect(f.wrapper.text()).not.toContain(excluded)
      expect(f.wrapper.text()).toContain(code)
    })
    expect(f.wrapper.text()).toContain(label)
    expect(f.wrapper.text()).toContain(code)
    for (const resultName of names) expect(f.wrapper.text()).toContain(resultName)
    await openRowDetail(f.wrapper, name)
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(code))
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{
      Fields: expect.arrayContaining([expect.objectContaining({Name: field, IsOutput: true})]),
      Filter: {Field: entry.key, Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: key}},
    }]})
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each([
  {entry: departments, field: 'DepShortName', code: 'ALIAS-OPS', name: '经营中心', key: 'D-KEY-1'},
  {entry: people, field: 'WorkNo', code: 'WORK-B', name: '人员乙', key: 'P-KEY-B'},
])('hides the private directory identifier $field for the current query', async ({entry, field, code, name, key}) => {
  const f = await open()
  try {
    const hidden = f.http.hiddenFieldsById[entry.model]
    if (!hidden) throw Error('Missing field access fixture')
    hidden[key] = [field]
    const selected = f.http.records[entry.model]?.find(row => row[entry.key] === key)
    if (!selected) throw Error('Missing protected record')
    const hiddenCode = `HIDDEN-${code}`
    selected[field] = hiddenCode
    await f.navigate(entry)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain(name))
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Fields: expect.arrayContaining([expect.objectContaining({Name: field, IsOutput: true})])}]})
    expect(f.wrapper.text()).not.toContain(hiddenCode)
    await openRowDetail(f.wrapper, name)
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(key))
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Fields: expect.arrayContaining([expect.objectContaining({Name: field, IsOutput: true})])}]})
    expect(departmentDialog()?.textContent).not.toContain(hiddenCode)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

async function departmentOrderButton(label: string): Promise<HTMLButtonElement> {
  return vi.waitFor(() => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
      .find(item => item.textContent?.trim() === label)
    if (!button || button.disabled) throw Error(`Missing department order action ${label}`)
    return button
  })
}

async function openDepartmentOrder(f: Awaited<ReturnType<typeof open>>): Promise<HTMLInputElement> {
  await f.navigate(departments)
  await openRowDetail(f.wrapper, '经营中心')
  const edit = await departmentOrderButton('调整部门排序')
  edit.click()
  return vi.waitFor(() => {
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input[placeholder="输入整数排序"]')
    if (!input) throw Error('Missing department order field')
    return input
  })
}

function personnelEditor(): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'))
    .find(item => item.getAttribute('aria-label') === '编辑人员资料' || item.querySelector('.el-dialog__title')?.textContent === '编辑人员资料')
}

it.each(['confirmed', 'read-only', 'hidden-memo', 'unknown', 'readback-mismatch', 'changed-before', 'changed-after'] as const)(
  'maintains personal profile fields on the selected formal dossier (%s)', async outcome => {
    const f = await open()
    try {
      if (outcome === 'read-only') f.http.readonlyFields[people.model] = ['Address', 'memo']
      if (outcome === 'hidden-memo') f.http.hiddenFieldsById[people.model] = {'P-KEY-A': ['memo']}
      await f.navigate(people)
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('无任职人员甲'))
      const listQuery = JSON.stringify(f.http.reads.at(-1)?.data)
      expect(listQuery).not.toMatch(/"Name":"(Address|memo)"/u)
      expect(f.wrapper.text()).not.toContain('隔离地址甲')
      if (outcome === 'changed-before') {
        const person = f.http.records[people.model]?.find(item => item['ID'] === 'P-KEY-A')
        if (!person) throw Error('缺少人员档案')
        person['rowid'] = 'U-NEW'
        await openRowDetail(f.wrapper, '无任职人员甲')
        await vi.waitFor(() => expect(document.body.textContent).toContain('人员主档与原查询范围不一致'))
        expect(document.body.textContent).not.toContain('隔离地址甲')
        expect(document.body.textContent).not.toContain('编辑人员资料')
        expect(f.http.saves).toHaveLength(0)
        return
      }
      await openRowDetail(f.wrapper, '无任职人员甲')
      await vi.waitFor(() => expect(document.body.textContent).toContain('隔离地址甲'))

      const assertDetailRead = () => expect(f.http.reads.at(-1)?.data).toMatchObject({
        Table: [{Name: people.model, Filter: {Field: 'ID', Operator: 'equal',
          ValueFun: {Type: 'GetConstValue', Value: 'P-KEY-A'}},
        Fields: expect.arrayContaining([
          expect.objectContaining({Name: 'Address', IsOutput: true}), expect.objectContaining({Name: 'memo', IsOutput: true}),
        ])}],
      })
      assertDetailRead()
      if (outcome === 'read-only') {
        expect(document.body.textContent).not.toContain('编辑人员资料')
        expect(f.http.saves).toEqual([])
        return
      }

      const edit = await departmentOrderButton('编辑人员资料')
      edit.click()
      const address = await vi.waitFor(() => {
        const input = personnelEditor()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写通讯地址"]')
        if (!input) throw Error('缺少原档案的通讯地址输入')
        return input
      })
      expect(address.value).toBe('隔离地址甲')
      await setEditorInput(address, '本次样本地址')
      const memo = personnelEditor()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写档案备注"]')
      if (outcome === 'hidden-memo') {
        expect(personnelEditor()?.textContent).not.toContain('隔离备注甲')
        expect(memo?.value).not.toBe('隔离备注甲')
        if (memo) expect(memo.disabled).toBe(true)
      } else if (outcome === 'confirmed') {
        expect(memo?.value).toBe('隔离备注甲')
        if (!memo) throw Error('缺少原档案的备注输入')
        await setEditorInput(memo, '本次样本备注')
      }
      if (outcome === 'unknown') f.http.failAfterWrite = true
      const recorded = f.http.records[people.model]?.find(row => row['ID'] === 'P-KEY-A')
      if (!recorded) throw Error('缺少隔离档案')
      if (outcome === 'changed-after') f.http.beforeDefinitionRead = async table => {
        if (table === people.model && f.http.saves.length === 1) recorded['rowid'] = 'U-NEW'
      }
      if (outcome === 'readback-mismatch') f.http.beforeDefinitionRead = async table => {
        if (table === people.model && f.http.saves.length === 1) recorded['Address'] = '其它回读地址'
      }
      const save = await departmentOrderButton('保存人员资料')
      save.click()
      await vi.waitFor(() => expect(f.http.saves).toEqual([{
        table: people.model, added: [], changed: [{
          ID: 'P-KEY-A', Address: '本次样本地址', ...(outcome === 'confirmed' ? {memo: '本次样本备注'} : {}),
        }], deleted: [],
      }]))
      if (outcome === 'unknown') {
        const check = await departmentOrderButton('核验原保存结果')
        check.click()
        await vi.waitFor(() => expect(personnelEditor()?.textContent).toContain('仍缺少原请求终态'))
        expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Name: people.model,
          Filter: {Field: 'ID', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['P-KEY-A']}}}]})
        expect(f.http.saves).toHaveLength(1)
        return
      }
      if (outcome === 'readback-mismatch' || outcome === 'changed-after') {
        await vi.waitFor(() => expect(personnelEditor()?.textContent).toContain('人员资料已保存，原档案回读未完成'))
        delete f.http.beforeDefinitionRead
        if (outcome === 'changed-after') recorded['rowid'] = 'U-111'
        else recorded['Address'] = '本次样本地址'
        const check = await departmentOrderButton('核对人员资料')
        check.click()
      }
      await vi.waitFor(() => expect(personnelEditor()).toBeUndefined())
      await vi.waitFor(() => expect(f.http.reads.at(-1)?.data).toMatchObject({PageParam: {index: 1, size: 20}}))
      await flushPromises()
      await openRowDetail(f.wrapper, '无任职人员甲')
      await vi.waitFor(() => expect(document.body.textContent).toContain('本次样本地址'))
      assertDetailRead()
      expect(document.body.textContent).not.toContain('同编号的另一地址')
      expect(f.http.saves).toHaveLength(1)
    } finally {f.wrapper.unmount()}
  },
)

it.each(['confirmed', 'precise', 'changed-reference', 'lost', 'readback-mismatch', 'invalid', 'rejected'] as const)(
  'maintains department ordering through its original formal details (%s)', async outcome => {
    const f = await open()
    try {
      const input = await openDepartmentOrder(f)
      expect(input.value).toBe('10')
      const order = outcome === 'precise' ? '9999999999999999' : '30'
      await setEditorInput(input, outcome === 'invalid' ? '123xyz' : order)
      if (outcome === 'lost') f.http.failAfterWrite = true
      if (outcome === 'rejected') f.http.rejectNextSave = true
      if (outcome === 'readback-mismatch' || outcome === 'changed-reference') {
        f.http.beforeDefinitionRead = async table => {
          if (table !== departments.model || f.http.saves.length !== 1) return
          const original = f.http.records[table]?.find(row => row['rowid'] === 'D-KEY-1')
          if (original && outcome === 'changed-reference') original['DepID'] = 'D-NEW'
          else if (original) original['DepCode'] = 29
        }
      }
      const save = await departmentOrderButton('保存部门排序')
      save.click()
      if (outcome === 'invalid') {
        await vi.waitFor(() => expect(document.body.textContent).toContain('请输入有效的整数排序'))
        expect(f.http.saves).toEqual([])
        return
      }
      if (outcome === 'rejected') {
        await vi.waitFor(() => expect(document.body.textContent).toContain('Rejected before write'))
        expect(f.http.saves).toEqual([])
        const discard = await departmentOrderButton('放弃未生效的修改')
        discard.click()
        await vi.waitFor(() => expect(document.querySelector('input[placeholder="输入整数排序"]')).toBeNull())
        expect(f.dataSets[0]?.getView(departments.model, 'byId')?.dirtyTracking.hasPendingChanges()).toBe(false)
        expect(f.http.saves).toEqual([])
        return
      }
      await vi.waitFor(() => expect(f.http.saves).toHaveLength(1))
      expect(f.http.saves[0]).toMatchObject({table: departments.model, changed: [{rowid:'D-KEY-1'}], added: [], deleted: []})
      expect(String(f.http.saves[0]?.changed[0]?.['DepCode'])).toBe(order)
      expect(Object.keys(f.http.saves[0]?.changed[0] ?? {}).sort()).toEqual(['DepCode','rowid'])
      if (outcome === 'lost') {
        const verify = await departmentOrderButton('核验原保存结果')
        const reads = f.http.reads.length
        verify.click()
        await vi.waitFor(() => expect(document.body.textContent).toContain('仍缺少原请求终态'))
        expect(f.http.reads).toHaveLength(reads + 1)
        expect(JSON.stringify(f.http.reads.at(-1)?.data)).toContain('D-KEY-1')
        expect(f.dataSets[0]?.getView(departments.model,'byId')?.hasUnconfirmedSave).toBe(true)
        expect(f.http.saves).toHaveLength(1)
        return
      }
      if (outcome === 'readback-mismatch' || outcome === 'changed-reference') {
        await vi.waitFor(() => expect(document.body.textContent).toContain('排序已保存，原部门回读未完成'))
        delete f.http.beforeDefinitionRead
        const row = f.http.records[departments.model]?.find(record => record['rowid'] === 'D-KEY-1')
        if (!row) throw Error('Missing original department fixture')
        if (outcome === 'changed-reference') row['DepID'] = 'D-101'
        else row['DepCode'] = 30
        const readOnly = await departmentOrderButton('核对部门排序')
        readOnly.click()
      }
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
      await vi.waitFor(() => expect(f.http.reads.at(-1)?.data).toMatchObject({
        Table: [{Fields: expect.arrayContaining([expect.objectContaining({Name:'DepCode', IsOutput:true, OrderType:'ascending', Order:3})])}],
      }))
      await openRowDetail(f.wrapper,'经营中心')
      await departmentOrderButton('调整部门排序')
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(order)
      expect(f.http.saves).toHaveLength(1)
    } finally {f.wrapper.unmount()}
  },
)

it.each(['denied','hidden'] as const)('requires a readable and writable department ordering field (%s)', async access => {
  const f = await open()
  try {
    if (access === 'denied') f.http.readonlyFields[departments.model]=['DepCode']
    else f.http.hiddenFieldsById[departments.model]={'D-KEY-1':['DepCode']}
    await f.navigate(departments)
    await openRowDetail(f.wrapper,'经营中心')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('档案键'))
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('调整部门排序')
    expect(f.http.saves).toEqual([])
  } finally {f.wrapper.unmount()}
})

it('stops department ordering dispatch if its original login changes during HTTP preparation', async () => {
  const f = await open()
  let authenticationRevision = 0
  const auth = vi.spyOn(lowcodeApi.platform,'captureAuthenticationScope').mockImplementation(() => {
    const original = authenticationRevision
    return () => authenticationRevision === original
  })
  try {
    const input = await openDepartmentOrder(f)
    await setEditorInput(input,'32')
    const release = f.http.interceptors.request.use({onRequest(request) {
      if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') authenticationRevision++
      return request
    }})
    try {
      const save = await departmentOrderButton('保存部门排序')
      save.click()
      await vi.waitFor(() => expect(document.body.textContent).toContain('原部门排序办理范围已失效'))
    } finally {release()}
    expect(authenticationRevision).toBe(1)
    expect(f.http.saves).toEqual([])
    expect(f.dataSets[0]?.getView(departments.model,'byId')?.hasUnconfirmedSave).toBe(false)
  } finally {auth.mockRestore(); f.wrapper.unmount()}
})

async function selectJobLevel(wrapper: Awaited<ReturnType<typeof open>>['wrapper'], name: string): Promise<void> {
  await vi.waitFor(() => expect(wrapper.text()).toContain(name))
  const tab = wrapper.findAll('[role="tab"]').find(candidate => candidate.text() === name)
  if (!tab) throw Error(`Missing job level tab ${name}`)
  await tab.trigger('click')
}

it.each([
  {entry: departments, rowName: '经营中心', key: 'masterRecordId', changedValue: 'D-KEY-2', recordId: 'D-KEY-1', detailText: 'D-KEY-1'},
  {entry: people, rowName: '无任职人员甲', key: 'masterRecordId', changedValue: 'P-KEY-D', recordId: 'P-KEY-A', detailText: 'P-KEY-A'},
  {entry: jobs, rowName: '总部统筹', key: 'departmentLevelCode', changedValue: '20', recordId: 'JOB-A', detailText: '总部业务统筹'},
])('keeps the original $entry.title detail scope after configuration notification', async ({entry, rowName, key, changedValue, recordId, detailText}) => {
  const f = await open()
  try {
    await f.navigate(entry)
    if (entry === jobs) {
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('总部级'), {timeout: 7000})
      await selectJobLevel(f.wrapper, '总部级')
    }
    await vi.waitFor(() => expect(f.wrapper.text()).toContain(rowName))
    const detail = f.dataSets[0]?.getView(entry.model, 'byId')
    if (!detail) throw Error('Missing formal HR detail')
    const change = () => {
      detail.events.off('configChanged', change)
      detail.queryContext = {...detail.queryContext, [key]: changedValue}
    }
    detail.events.on('configChanged', change)
    const originalReadCount = f.http.reads.length
    await openRowDetail(f.wrapper, rowName)
    await flushPromises()
    expect(f.http.reads).toHaveLength(originalReadCount)
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('详情查询范围已变化'))
    const close = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent?.trim() === '关闭')
    if (!close) throw Error('Missing detail close')
    close.click()
    await flushPromises()
    await openRowDetail(f.wrapper, rowName)
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain(detailText))
    expect(f.http.reads).toHaveLength(originalReadCount + 1)
    expect(JSON.stringify(f.http.reads.at(-1)?.data)).toContain(recordId)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('opens the original job entry with its own dictionaries and reads only the selected level', async () => {
  const f = await open()
  try {
    await f.navigate(jobs)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('请选择机构级别查看岗位'))
    expect(f.http.reads.map(read => read.table).sort()).toEqual(['ISExclusiveJob', 'pt_depRank'])
    const levels = f.dataSets[0]?.getView('pt_depRank')
    if (!levels) throw Error('Missing formal level view')
    await vi.waitFor(() => expect(levels.rows.map(row => [row['txt'], levels.fieldAccess(row, 'val').read])).toEqual([
      ['总部级', 'visible'], ['部门级', 'visible'],
    ]))
    await selectJobLevel(f.wrapper, '部门级')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('部门运营'))
    expect(f.wrapper.text()).not.toContain('总部统筹')
    expect(f.wrapper.text()).toContain('直属岗位')
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'DepLevelCode', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: '20'},
    }}]})
    await openRowDetail(f.wrapper, '部门运营')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('组织部门运营'))
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Type: 'and', Filters: [
        {Field: 'ID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'JOB-B'}},
        {Field: 'DepLevelCode', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: '20'}},
      ],
    }}]})
    expect(f.http.reads.some(read => read.table === 'Base_DepartInfo')).toBe(false)
    expect(f.http.saves).toHaveLength(0)
    await f.changeJobScope(departments.scenarioId)
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    expect(f.dataSets[0]?.destroyed).toBe(true)
  } finally {f.wrapper.unmount()}
})

function jobDefinitionDialog(): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'))
    .find(item => item.querySelector('.renderer-dialog-title')?.textContent === '编辑岗位说明')
}

it.each(['confirmed', 'readonly', 'hidden-qualifications', 'hidden-code', 'changed-code', 'changed-after', 'unknown', 'missing-cleared-field', 'readback-mismatch', 'invalid'] as const)(
  'maintains the original job definition and exposes the committed fields to the department (%s)', async outcome => {
    const f = await open()
    try {
      f.http.records['pt_depRank']?.push({rowid: 'LEVEL-OPS', val: 'D-LVL-A', txt: '示例机构级', ordIdx: 3})
      if (outcome === 'readonly') f.http.readonlyFields[jobs.model] = ['JobDuty', 'JobQualifications']
      if (outcome === 'hidden-qualifications') f.http.hiddenFieldsById[jobs.model] = {'D-JOB-1': ['JobQualifications']}
      if (outcome === 'hidden-code') f.http.hiddenFieldsById[jobs.model] = {'D-JOB-1': ['JobCode']}
      await f.navigate(jobs)
      await selectJobLevel(f.wrapper, '示例机构级')
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('机构专属岗'))
      expect(f.wrapper.text()).not.toContain('专属岗位职责样本')
      if (outcome === 'changed-code') {
        const job = f.http.records[jobs.model]?.find(item => item['ID'] === 'D-JOB-1')
        if (!job) throw Error('缺少原岗位')
        job['JobCode'] = 'D-OTHER'
        await openRowDetail(f.wrapper, '机构专属岗')
        await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('岗位与原查询范围不一致'))
        expect(positionDialog()?.textContent).not.toContain('编辑岗位说明')
        expect(f.http.saves).toHaveLength(0)
        return
      }
      await openRowDetail(f.wrapper, '机构专属岗')
      await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('专属岗位职责样本'))
      const assertOriginalRead = () => expect(f.http.reads.at(-1)?.data).toMatchObject({
        Table: [{Name: jobs.model, Filter: {Type: 'and', Filters: [
          {Field: 'ID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-JOB-1'}},
          {Field: 'DepLevelCode', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-LVL-A'}},
        ]}}],
      })
      assertOriginalRead()
      if (outcome === 'readonly') {
        expect(positionDialog()?.textContent).not.toContain('编辑岗位说明')
        expect(f.http.saves).toEqual([])
        return
      }

      const edit = await departmentOrderButton('编辑岗位说明')
      edit.click()
      const duty = await vi.waitFor(() => {
        const input = jobDefinitionDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写岗位职责"]')
        if (!input) throw Error('缺少岗位职责输入')
        return input
      })
      expect(duty.value).toBe('专属岗位职责样本')
      const expectedDuty = outcome === 'missing-cleared-field' ? '' : '已修改的岗位职责样本'
      await setEditorInput(duty, outcome === 'invalid' ? '甲'.repeat(1001) : expectedDuty)
      const requirement = jobDefinitionDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职要求"]')
      if (outcome === 'hidden-qualifications') {
        expect(jobDefinitionDialog()?.textContent).not.toContain('专属岗位要求样本')
        expect(requirement?.value).not.toBe('专属岗位要求样本')
        if (requirement) expect(requirement.disabled).toBe(true)
      } else if (outcome === 'confirmed') {
        expect(requirement?.value).toBe('专属岗位要求样本')
        if (!requirement) throw Error('缺少岗位任职要求输入')
        await setEditorInput(requirement, '已修改的任职要求样本')
      }
      if (outcome === 'unknown') f.http.failAfterWrite = true
      const original = f.http.records[jobs.model]?.find(row => row['ID'] === 'D-JOB-1')
      if (!original) throw Error('缺少隔离岗位定义')
      if (outcome === 'readback-mismatch' || outcome === 'changed-after' || outcome === 'missing-cleared-field') f.http.beforeDefinitionRead = async table => {
        if (table !== jobs.model || f.http.saves.length !== 1) return
        if (outcome === 'missing-cleared-field') delete original['JobDuty']
        else if (outcome === 'changed-after') original['JobCode'] = 'D-OTHER'
        else original['JobDuty'] = '重查暂不匹配'
      }
      const save = await departmentOrderButton('保存岗位说明')
      save.click()
      if (outcome === 'invalid') {
        await vi.waitFor(() => expect(jobDefinitionDialog()?.textContent).toContain('岗位职责最多填写 1000 个字符'))
        expect(f.http.saves).toEqual([])
        return
      }
      await vi.waitFor(() => expect(f.http.saves).toEqual([{
        table: jobs.model, added: [], changed: [{
          ID: 'D-JOB-1', JobDuty: expectedDuty,
          ...(outcome === 'confirmed' ? {JobQualifications: '已修改的任职要求样本'} : {}),
        }], deleted: [],
      }]))
      if (outcome === 'unknown') {
        const verify = await departmentOrderButton('核验原保存结果')
        verify.click()
        await vi.waitFor(() => expect(jobDefinitionDialog()?.textContent).toContain('仍缺少原请求终态'))
        expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Name: jobs.model,
          Filter: {Field: 'ID', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['D-JOB-1']}}}]})
        expect(f.http.saves).toHaveLength(1)
        return
      }
      if (outcome === 'readback-mismatch' || outcome === 'changed-after' || outcome === 'missing-cleared-field') {
        await vi.waitFor(() => expect(jobDefinitionDialog()?.textContent).toContain('岗位说明已保存，原岗位回读未完成'))
        delete f.http.beforeDefinitionRead
        if (!expectedDuty) expect(jobDefinitionDialog()?.textContent).toContain('原记录未返回全部提交字段')
        if (outcome === 'changed-after') original['JobCode'] = 'D-CODE'
        else original['JobDuty'] = expectedDuty
        const verify = await departmentOrderButton('核对岗位说明')
        verify.click()
      }
      await vi.waitFor(() => expect(positionDialog()).toBeUndefined())
      assertOriginalRead()
      await openRowDetail(f.wrapper, '机构专属岗')
      await vi.waitFor(() => expect(positionDialog()?.textContent).toContain(expectedDuty || '专属岗位要求样本'))
      if (!expectedDuty) expect(positionDialog()?.textContent).not.toContain('专属岗位职责样本')
      if (outcome === 'confirmed') {
        expect(positionDialog()?.textContent).toContain('已修改的任职要求样本')
        await openPositionForAppointments(f, '机构专属岗', '已修改的岗位职责样本')
        expect(positionDialog()?.textContent).toContain('已修改的任职要求样本')
        expect(positionDialog()?.textContent).not.toContain('编辑岗位说明')
      }
      expect(f.http.saves).toHaveLength(1)
    } finally {f.wrapper.unmount()}
  },
)

it('does not open the original job detail when the same job has moved to another level', async () => {
  const f = await open()
  try {
    await f.navigate(jobs)
    await selectJobLevel(f.wrapper, '总部级')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('总部统筹'))
    const moved = f.http.records[jobs.model]?.find(row => row['ID'] === 'JOB-A')
    if (!moved) throw Error('Missing job record for the level change')
    moved['DepLevelCode'] = '20'
    moved['JobDuty'] = '调级后的岗位职责'
    await openRowDetail(f.wrapper, '总部统筹')
    const dialog = () => document.querySelector('[role="dialog"]')?.textContent
    await vi.waitFor(() => expect(dialog()).toContain('未能按原岗位键确认唯一详情'))
    expect(dialog()).not.toContain('调级后的岗位职责')
    expect(f.http.reads.filter(read => read.table === jobs.model)).toHaveLength(2)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each(['list', 'detail'] as const)('requires a readable original job level on the %s result', async (phase) => {
  const f = await open()
  try {
    await f.navigate(jobs)
    const hideLevel = () => {f.http.hiddenFieldsById[jobs.model] = {'JOB-A': ['DepLevelCode']}}
    if (phase === 'list') hideLevel()
    await selectJobLevel(f.wrapper, '总部级')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('总部统筹'))
    if (phase === 'detail') hideLevel()
    await openRowDetail(f.wrapper, '总部统筹')
    if (phase === 'list') {
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('当前查询的原岗位键不可读取或已失效'))
      expect(f.http.reads.filter(read => read.table === jobs.model)).toHaveLength(1)
      expect(document.querySelector('[role="dialog"]')).toBeNull()
    } else {
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"] [role="alert"]')).not.toBeNull())
      expect(f.http.reads.filter(read => read.table === jobs.model)).toHaveLength(2)
      expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('总部业务统筹')
      const detail = f.dataSets[0]?.getView(jobs.model, 'byId')
      expect(detail?.rows).toEqual([])
      expect(detail?.currentRow).toBeNull()
    }
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps the latest job level after an earlier level query returns late', async () => {
  const f = await open()
  let release: (() => void) | undefined
  const pending = new Promise<void>(resolve => {release = resolve})
  try {
    await f.navigate(jobs)
    f.http.beforeDefinitionRead = async model => {
      if (model === jobs.model && f.http.reads.filter(read => read.table === jobs.model).length === 1) await pending
    }
    await selectJobLevel(f.wrapper, '总部级')
    await vi.waitFor(() => expect(f.http.reads.filter(read => read.table === jobs.model)).toHaveLength(1))
    await selectJobLevel(f.wrapper, '部门级')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('部门运营'))
    release?.()
    await flushPromises()
    expect(f.wrapper.text()).toContain('部门运营')
    expect(f.wrapper.text()).not.toContain('总部统筹')
  } finally {release?.(); f.wrapper.unmount()}
})

it('allows level-based jobs and retry when the job type dictionary fails independently', async () => {
  const f = await open()
  try {
    f.http.beforeDefinitionRead = async model => {if (model === 'ISExclusiveJob') throw Error('测试字典暂不可用')}
    await f.navigate(jobs)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('岗位类型读取失败'))
    await selectJobLevel(f.wrapper, '总部级')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('总部统筹'))
    delete f.http.beforeDefinitionRead
    await f.wrapper.findAll('button').find(button => button.text() === '重试岗位类型')?.trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('直属岗位'))
    await vi.waitFor(() => expect(f.wrapper.text()).not.toContain('岗位类型读取失败'))
    expect(f.http.reads.filter(read => read.table === 'ISExclusiveJob')).toHaveLength(2)
    expect(f.http.reads.filter(read => read.table === jobs.model)).toHaveLength(1)
  } finally {f.wrapper.unmount()}
})
