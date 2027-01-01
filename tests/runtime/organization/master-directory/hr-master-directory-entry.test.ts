import {flushPromises} from '@vue/test-utils'
import {expect, it, vi} from 'vitest'
import {getNavHomePath} from '@spark-appworks/spark-app'
import {isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {projectId, departments, people, assignmentModel, departmentRosterModel, departmentPositionsModel, jobs, open, openRowDetail, openDepartmentPositions, openApplicablePosition, departmentDialog, positionDialog, openPositionForAppointments, setEditorInput} from './hr-master-directory.fixture'

it('opens the two original directory entries and searches one personnel master record per physical key', async () => {
  const f = await open()
  try {
    await f.navigate(departments)
    // Each directory loads its registered scenario module after navigation.
    await vi.dynamicImportSettled()
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('经营中心'))
    expect(f.wrapper.text()).toContain('D-101')
    expect(f.http.reads.map(read => read.table)).toEqual(['Base_DepartInfo'])
    await f.navigate(people)
    await vi.dynamicImportSettled()
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('无任职人员甲'))
    expect(f.wrapper.text()).not.toContain('隐藏姓名')
    expect(f.wrapper.text()).toContain('U-111')
    expect(f.dataSets[0]?.destroyed).toBe(true)
    expect(f.dataSets[1]?.getView('Base_UserInfo')?.primaryKey).toBe('ID')
    expect(f.http.reads.map(read => read.table)).toEqual(['Base_DepartInfo', 'Base_UserInfo'])
    expect(f.http.reads.at(-1)?.data).toMatchObject({PageParam: {index: 1, size: 20}})
    await f.wrapper.get('input[placeholder^="搜索"]').setValue('U-111')
    await f.wrapper.findAll('button').find(button => button.text().trim() === '查询')?.trigger('click')
    await vi.waitFor(() => {
      expect(f.wrapper.text()).not.toContain('人员乙')
      expect(f.wrapper.text()).toContain('无任职人员甲')
    })
    expect(f.wrapper.text()).toContain('无任职人员甲')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('rejects an original route granted to another project or the wrong scene and releases the withdrawn view', async () => {
  const f = await open()
  try {
    await f.navigate(people, 'B148791F126D73AF6A0D321FD569EC0D')
    expect(f.http.reads).toHaveLength(0)
    await f.navigate(people)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('无任职人员甲'))
    await f.changePersonScope(departments.scenarioId)
    await vi.waitFor(() => expect(f.dataSets[0]?.destroyed).toBe(true))
    await f.navigate(people)
    expect(f.http.reads.map(read => read.table)).toEqual(['Base_UserInfo'])
    expect(f.wrapper.text()).not.toContain('无任职人员甲')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('opens the original workbench as the project home and only links currently authorized directories', async () => {
  const f = await open()
  try {
    const homePath = getNavHomePath()
    expect(homePath).toContain('/workbench')
    await f.router.push(`/apps/${projectId}${homePath}`)
    await vi.waitFor(() => expect(f.wrapper.findAll('a').map(link => link.text())).toEqual(['部门管理', '岗位管理', '人员管理']))
    expect(f.http.reads).toHaveLength(0)
    await f.changePersonScope(departments.scenarioId)
    await f.changeJobScope(departments.scenarioId)
    await vi.waitFor(() => expect(f.wrapper.findAll('a').map(link => link.text())).toEqual(['部门管理']))
    await f.wrapper.get('a').trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('经营中心'))
    expect(f.http.reads.map(read => read.table)).toEqual(['Base_DepartInfo'])
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('reads the original department row and exposes its recorded parent only when readable', async () => {
  const f = await open()
  try {
    await f.navigate(departments)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('经营中心'))
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('D-PARENT'))
    expect(f.http.reads.map(read => read.table)).toEqual(['Base_DepartInfo', 'Base_DepartInfo'])
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-KEY-1'},
    }}], PageParam: {index: 1, size: 2}})
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('研发中心'))
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('D-HIDDEN-PARENT')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('上级机构编号不可读取')
    expect(f.http.reads).toHaveLength(3)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

function openDirectReports(): void {
  const action = Array.from(departmentDialog()?.querySelectorAll('button') ?? [])
    .find(button => button.textContent?.trim() === '查看直接下级')
  if (!action) throw Error('Missing direct reports action')
  action.click()
}

function directReportsReads(http: ApiBackend) {
  return http.reads.filter(read => read.table === departments.model && JSON.stringify(read.data).includes('"Field":"Prowid"'))
}

it('reads and pages direct reports by the original department number alongside its appointments', async () => {
  const f = await open()
  try {
    for (let index = 1; index <= 21; index++) {
      f.http.records[departments.model]?.push({rowid: `D-REPORT-${index}`, DepID: `D-R-${index}`, DepName: `直接下级 ${index}`,
        Prowid: 'D-101', DepCode: 100 + index})
    }
    f.http.records[departments.model]?.push({rowid: 'D-GRANDCHILD', DepID: 'D-G', DepName: '孙级机构', Prowid: 'D-R-1', DepCode: 200})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    expect(directReportsReads(f.http)).toHaveLength(0)
    openDirectReports()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('直接下级 20'))
    expect(departmentDialog()?.textContent).not.toMatch(/直接下级 21|孙级机构/u)
    expect(directReportsReads(f.http)[0]?.data).toMatchObject({
      Table: [{Name: departments.model, Filter: {Field: 'Prowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-101'}}}],
      PageParam: {index: 1, size: 20},
    })
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('合同复核'))
    departmentDialog()?.querySelector<HTMLButtonElement>('button.btn-next:not([disabled])')?.click()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('直接下级 21'))
    expect(departmentDialog()?.textContent).toContain('合同复核')
    expect(directReportsReads(f.http)[1]?.data).toMatchObject({PageParam: {index: 2, size: 20}})
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each(['hidden', 'duplicate', 'root'] as const)('does not read children of an unconfirmed parent (%s)', async fault => {
  const f = await open()
  try {
    if (fault === 'hidden') f.http.hiddenFieldsById[departments.model]!['D-KEY-1'] = ['DepID']
    if (fault === 'duplicate') f.http.records[departments.model]?.push({rowid: 'OTHER-D-101', DepID: 'D-101', DepName: '同编号机构'})
    if (fault === 'root') Object.assign(f.http.records[departments.model]?.[0] ?? {}, {DepID: '000000'})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    if (fault === 'duplicate') openDirectReports()
    const expected = fault === 'duplicate' ? '无法确认直接下级对象' : fault === 'hidden' ? '机构编号不可读取' : '机构编号是根占位值'
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(expected))
    expect(departmentDialog()?.textContent).toContain('直接下级')
    expect(directReportsReads(f.http)).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('retries a direct report page after its parent field becomes readable', async () => {
  const f = await open()
  try {
    f.http.records[departments.model]?.push({rowid: 'D-CHILD', DepID: 'D-101-A', DepName: '隔离直辖机构', Prowid: 'D-101', DepCode: 30})
    f.http.hiddenFieldsById[departments.model]!['D-CHILD'] = ['Prowid']
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDirectReports()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('下级结果含有无法核对的上级编号或机构键'))
    expect(departmentDialog()?.textContent).not.toContain('隔离直辖机构')
    delete f.http.hiddenFieldsById[departments.model]?.['D-CHILD']
    openDirectReports()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('隔离直辖机构'))
    expect(directReportsReads(f.http)).toHaveLength(2)
  } finally {f.wrapper.unmount()}
})

it('discards a late direct report response when another department detail has opened', async () => {
  const f = await open()
  let release: () => void = () => undefined
  try {
    f.http.records[departments.model]?.push(
      {rowid: 'D-CHILD-A', DepID: 'D-A', DepName: '经营组下级', Prowid: 'D-101', DepCode: 30},
      {rowid: 'D-CHILD-B', DepID: 'D-B', DepName: '研发组下级', Prowid: 'D-102', DepCode: 40},
    )
    const pending = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async model => {
      if (model !== departments.model) return
      const reports = directReportsReads(f.http)
      if (reports.length === 1 && f.http.reads.at(-1) === reports[0]) await pending
    }
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDirectReports()
    await vi.waitFor(() => expect(directReportsReads(f.http)).toHaveLength(1))
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-2'))
    openDirectReports()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('研发组下级'))
    release()
    await flushPromises()
    expect(departmentDialog()?.textContent).not.toContain('经营组下级')
    expect(directReportsReads(f.http)).toHaveLength(2)
  } finally {release(); f.wrapper.unmount()}
})

it.each([
  {name: '机构专属岗', id: 'D-JOB-1', description: '专属岗位职责样本', qualification: '专属岗位要求样本'},
  {name: '空值级别岗', id: 'D-JOB-2', description: '通用岗位职责样本', qualification: '通用岗位要求样本'},
])('opens applicable position $id with the exact key and original department scope', async ({name, id, description, qualification}) => {
  const f = await open()
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(name))
    openApplicablePosition(name)
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain(description))
    expect(positionDialog()?.textContent).toContain(qualification)
    expect(f.http.reads.at(-1)?.data).toMatchObject({
      Table: [{Name: departmentPositionsModel, Filter: {Type: 'and', Filters: expect.arrayContaining([
        expect.objectContaining({Field: 'ID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: id}}),
        expect.objectContaining({Field: 'DepLevelCode', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-LVL-A'}}),
        expect.objectContaining({Type: 'or', Filters: expect.arrayContaining([
          expect.objectContaining({Field: 'Depid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-101'}}),
        ])}),
        expect.objectContaining({Field: 'lingma_sys_is_delete'}),
      ])}}],
      PageParam: {index: 1, size: 2},
    })
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('does not accept an applicable position detail when the returned department field is unreadable', async () => {
  const f = await open()
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('机构专属岗'))
    f.http.hiddenFieldsById[departmentPositionsModel] = {'D-JOB-1': ['Depid']}
    openApplicablePosition('机构专属岗')
    await vi.waitFor(() => expect(positionDialog()?.querySelector('[role="alert"]')).toBeTruthy())
    expect(positionDialog()?.textContent).toContain('适用范围')
    expect(positionDialog()?.textContent).not.toContain('专属岗位职责样本')
    expect(departmentDialog()?.textContent).toContain('经营中心')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('drops a pending applicable position detail when the original department changes', async () => {
  const f = await open()
  let release: () => void = () => undefined
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('机构专属岗'))
    const pending = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async model => {if (model === departmentPositionsModel) await pending}
    openApplicablePosition('机构专属岗')
    await vi.waitFor(() => expect(f.http.reads.filter(read => read.table === departmentPositionsModel)).toHaveLength(2))
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-2'))
    release()
    await flushPromises()
    expect(positionDialog()).toBeUndefined()
    expect(departmentDialog()?.textContent).not.toContain('专属岗位职责样本')
  } finally {release(); f.wrapper.unmount()}
})

function seedPositionAppointments(http: ApiBackend): void {
  http.records[departmentRosterModel] = [
    {rowid: 'RA-1', UserID: 'U-101', DepID: 'D-101', DepName: '经营中心', JobID: 'P-REF-A', JobName: '登记专属岗', UserName: '岗位甲人员',
      JobRespon: '原样本职责', Memo: '原样本备注', lingma_sys_is_delete: 0},
    {rowid: 'RA-2', DepID: 'D-101', DepName: '经营中心', JobID: 'P-REF-A', JobName: '登记专属岗', UserName: '同人另一笔任职',
      lingma_sys_is_delete: null},
    {rowid: 'RA-3', DepID: 'D-101', DepName: '经营中心', JobID: 'P-REF-B', JobName: '登记通用岗', UserName: '岗位乙人员',
      lingma_sys_is_delete: 0},
    {rowid: 'RA-4', DepID: 'D-101', DepName: '经营中心', JobID: 'D-JOB-1', JobName: '详情主键冲突', UserName: '同名错误任职',
      lingma_sys_is_delete: 0},
    {rowid: 'RA-5', DepID: 'D-102', DepName: '研发中心', JobID: 'P-REF-A', JobName: '其他部门岗位', UserName: '其他部门任职',
      lingma_sys_is_delete: 0},
    {rowid: 'RA-6', DepID: 'D-101', DepName: '经营中心', JobID: 'P-REF-A', JobName: '登记专属岗', UserName: '已删除岗位任职',
      lingma_sys_is_delete: 1},
  ]
}

function positionButton(label: string): HTMLButtonElement {
  const button = Array.from(positionDialog()?.querySelectorAll('button') ?? []).find(item => item.textContent?.trim() === label)
  if (!button) throw Error(`缺少岗位详情操作：${label}`)
  return button
}

it('reads position appointments by the physical job reference and leaves the department register independent', async () => {
  const f = await open()
  try {
    seedPositionAppointments(f.http)
    await openPositionForAppointments(f, '机构专属岗', '专属岗位职责样本')
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
    positionButton('查看岗位任职').click()
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('岗位甲人员'))
    expect(positionDialog()?.textContent).toContain('同人另一笔任职')
    expect(positionDialog()?.textContent).not.toMatch(/岗位乙人员|同名错误任职|其他部门任职|已删除岗位任职/u)
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Name: departmentRosterModel, Filter: {Type: 'and',
      Filters: expect.arrayContaining([
        expect.objectContaining({Field: 'JobID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'P-REF-A'}}),
        expect.objectContaining({Field: 'DepID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-101'}}),
        expect.objectContaining({Field: 'DepName', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: '经营中心'}}),
      ])}}], PageParam: {index: 1, size: 20}})
    positionButton('关闭').click()
    await vi.waitFor(() => expect(positionDialog()).toBeUndefined())
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('岗位乙人员'))
    const departmentQuery = f.http.reads.at(-1)?.data
    expect(departmentQuery).toMatchObject({Table: [{Filter: {Type: 'and'}}]})
    expect(JSON.stringify(departmentQuery)).not.toContain('"Field":"JobID"')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

function appointmentDialog(): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).find(dialog => dialog.getAttribute('aria-label') === '任职详情'
    || dialog.querySelector('.el-dialog__title')?.textContent === '任职详情')
}

async function selectAppointment(): Promise<void> {
  await vi.waitFor(() => {
    const row = Array.from(positionDialog()?.querySelectorAll('tr') ?? []).find(item => item.textContent?.includes('岗位甲人员'))
    const button = Array.from(row?.querySelectorAll('button') ?? []).find(item => item.textContent?.trim() === '查看任职详情')
    if (!button) throw Error('缺少原任职详情入口')
    button.click()
  })
}

async function appointmentButton(label: string): Promise<HTMLButtonElement> {
  return vi.waitFor(() => {
    const button = Array.from(appointmentDialog()?.querySelectorAll('button') ?? []).find(item => item.textContent?.trim() === label)
    if (!button || button.disabled) throw Error(`缺少任职操作：${label}`)
    return button
  })
}

it.each(['confirmed', 'lost', 'readback-mismatch', 'person-replaced', 'changed-before-open', 'readonly', 'wrong-scope', 'rejected'] as const)(
  'maintains the exact position appointment (%s)', async outcome => {
    const f = await open()
    try {
      seedPositionAppointments(f.http)
      if (outcome === 'readonly') f.http.readonlyFields[departmentRosterModel] = ['JobRespon', 'Memo']
      await openPositionForAppointments(f, '机构专属岗', '专属岗位职责样本')
      positionButton('查看岗位任职').click()
      await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('岗位甲人员'))
      if (outcome === 'changed-before-open') {
        const appointment = f.http.records[departmentRosterModel]?.find(row => row['rowid'] === 'RA-1')
        if (!appointment) throw Error('缺少原岗位任职')
        appointment['UserID'] = 'U-102'
        await selectAppointment()
        await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('任职与原查询范围不一致'))
        expect(appointmentDialog()?.textContent).not.toContain('保存任职')
        expect(f.http.saves).toEqual([])
        return
      }
      if (outcome === 'wrong-scope') f.http.hiddenFieldsById[departmentRosterModel] = {'RA-1': ['JobID']}
      await selectAppointment()
      const exact = [
        {field: 'rowid', value: 'RA-1'}, {field: 'DepID', value: 'D-101'},
        {field: 'DepName', value: '经营中心'}, {field: 'JobID', value: 'P-REF-A'},
      ].map(({field, value}) => expect.objectContaining({Field: field, Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: value}}))
      const assertDetailRead = () => expect(f.http.reads.at(-1)?.data).toMatchObject({
        Table: [{Name: departmentRosterModel, Filter: {Type: 'and', Filters: expect.arrayContaining(exact)}}], PageParam: {index: 1, size: 2},
      })
      if (outcome === 'wrong-scope') {
        await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('原正式字段不可读：JobID'))
        assertDetailRead()
        expect(f.http.saves).toEqual([])
        return
      }
      const duty = await vi.waitFor(() => {
        const field = appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')
        if (!field) throw Error('缺少原任职职责字段')
        return field
      })
      expect(duty.value).toBe('原样本职责')
      assertDetailRead()
      if (outcome === 'readonly') {
        expect(duty.disabled).toBe(true)
        expect(appointmentDialog()?.textContent).not.toContain('保存任职')
        expect(f.http.saves).toEqual([])
        return
      }
      await setEditorInput(duty, '复验任职职责')
      if (outcome === 'lost') f.http.failAfterWrite = true
      if (outcome === 'rejected') f.http.rejectNextSave = true
      const original = f.http.records[departmentRosterModel]?.find(record => record['rowid'] === 'RA-1')
      if (!original) throw Error('缺少样本原行')
      if (outcome === 'readback-mismatch') f.http.beforeDefinitionRead = async model => {
        if (model === departmentRosterModel && f.http.saves.length === 1) original['JobRespon'] = '回读暂不一致'
      }
      if (outcome === 'person-replaced') f.http.beforeDefinitionRead = async model => {
        if (model === departmentRosterModel && f.http.saves.length === 1) original['UserID'] = 'U-102'
      }
      const save = await appointmentButton('保存任职')
      save.click()
      if (outcome === 'rejected') {
        await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('Rejected before write'))
        expect(f.http.saves).toEqual([])
        const discard = await appointmentButton('放弃未生效的修改')
        discard.click()
        await vi.waitFor(() => expect(appointmentDialog()).toBeUndefined())
        await selectAppointment()
        const reopened = await vi.waitFor(() => {
          const field = appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')
          if (!field) throw Error('缺少重新打开的任职职责字段')
          return field
        })
        expect(reopened.value).toBe('原样本职责')
        await setEditorInput(reopened, '复验任职职责')
        const retry = await appointmentButton('保存任职')
        retry.click()
      }
      await vi.waitFor(() => expect(f.http.saves).toEqual([
        {table: departmentRosterModel, added: [], changed: [{rowid: 'RA-1', JobRespon: '复验任职职责'}], deleted: []},
      ]))
      if (outcome === 'lost') {
        const verifyOriginal = await appointmentButton('核验原保存结果')
        verifyOriginal.click()
        await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('仍缺少原请求终态'))
        expect(f.http.saves).toHaveLength(1)
        expect(f.http.reads.at(-1)?.data).toMatchObject({
          Table: [{Name: departmentRosterModel,
            Filter: {Field: 'rowid', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['RA-1']}}}],
          PageParam: {index: 1, size: 1},
        })
        return
      }
      if (outcome === 'readback-mismatch' || outcome === 'person-replaced') {
        await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('任职已保存，原记录回读未完成'))
        delete f.http.beforeDefinitionRead
        if (outcome === 'person-replaced') original['UserID'] = 'U-101'
        else original['JobRespon'] = '复验任职职责'
        const readOnly = await appointmentButton('核对原任职')
        readOnly.click()
      }
      await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('已保存并核对原任职'))
      assertDetailRead()
      const close = await appointmentButton('关闭')
      close.click()
      await vi.waitFor(() => expect(appointmentDialog()).toBeUndefined())
      await selectAppointment()
      await vi.waitFor(() => expect(appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')?.value)
        .toBe('复验任职职责'))
      expect(f.http.saves).toHaveLength(1)
    } finally {f.wrapper.unmount()}
  },
)

it('does not request position appointments when the original physical job reference is unreadable', async () => {
  const f = await open()
  try {
    seedPositionAppointments(f.http)
    f.http.hiddenFieldsById[departmentPositionsModel] = {'D-JOB-1': ['rowid']}
    await openPositionForAppointments(f, '机构专属岗', '专属岗位职责样本')
    expect(positionDialog()?.textContent).toContain('岗位引用键不可读取')
    expect(positionDialog()?.textContent).not.toContain('查看岗位任职')
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('rejects and retries a position appointment page with an unreadable job condition', async () => {
  const f = await open()
  try {
    seedPositionAppointments(f.http)
    await openPositionForAppointments(f, '机构专属岗', '专属岗位职责样本')
    f.http.hiddenFieldsById[departmentRosterModel] = {'RA-1': ['JobID']}
    positionButton('查看岗位任职').click()
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('任职结果含有无法核对的岗位或机构登记'))
    expect(positionDialog()?.textContent).not.toContain('岗位甲人员')
    expect(positionDialog()?.textContent).toContain('专属岗位职责样本')
    const attempted = f.http.reads.at(-1)?.data
    delete f.http.hiddenFieldsById[departmentRosterModel]
    positionButton('查看岗位任职').click()
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('岗位甲人员'))
    expect(f.http.reads.at(-1)?.data).toEqual(attempted)
  } finally {f.wrapper.unmount()}
})

it('drops a late position appointment page after opening a different applicable position', async () => {
  const f = await open()
  let release = () => {}
  try {
    seedPositionAppointments(f.http)
    await openPositionForAppointments(f, '机构专属岗', '专属岗位职责样本')
    const pending = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async model => {if (model === departmentRosterModel) await pending}
    positionButton('查看岗位任职').click()
    await vi.waitFor(() => expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(1))
    positionButton('关闭').click()
    await vi.waitFor(() => expect(positionDialog()).toBeUndefined())
    delete f.http.beforeDefinitionRead
    openApplicablePosition('空值级别岗')
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('通用岗位职责样本'))
    positionButton('查看岗位任职').click()
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('岗位乙人员'))
    release()
    await flushPromises()
    expect(positionDialog()?.textContent).not.toContain('岗位甲人员')
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(2)
    expect(f.http.saves).toHaveLength(0)
  } finally {release(); f.wrapper.unmount()}
})

it('lists exact-level dedicated and general positions without loading appointment records', async () => {
  const f = await open()
  try {
    f.http.records[departments.model]?.push({rowid: 'D-DELETED', DepID: 'D-101', DepName: '已删除同编号机构',
      DepLevelCode: 'D-LVL-A', lingma_sys_is_delete: 1})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    expect(f.http.reads.every(read => read.table === departments.model)).toBe(true)
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('空串级别岗'))
    const rows = Array.from(departmentDialog()?.querySelectorAll('tr') ?? [])
    expect(rows.find(row => row.textContent?.includes('机构专属岗'))?.textContent).toContain('本机构')
    expect(rows.find(row => row.textContent?.includes('空值级别岗'))?.textContent).toContain('级别通用')
    expect(rows.find(row => row.textContent?.includes('空串级别岗'))?.textContent).toContain('级别通用')
    expect(departmentDialog()?.textContent).not.toMatch(/同级其他机构岗|同机构异级岗位|已删除本机构岗|删除标志空值岗位|研发通用岗/u)
    const positionRead = f.http.reads.at(-1)
    expect(positionRead?.data).toMatchObject({Table: [{Name: departmentPositionsModel,
      Fields: [{Name: 'ID'}, {Name: 'rowid'}, {Name: 'JobCode'}, {Name: 'JobName'}, {Name: 'DepLevelCode'}, {Name: 'Depid'}]}], PageParam: {index: 1, size: 20}})
    expect(JSON.stringify(positionRead?.data)).toContain('D-101')
    expect(JSON.stringify(positionRead?.data)).toContain('D-LVL-A')
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps the appointment entry when the department level is unreadable', async () => {
  const f = await open()
  try {
    f.http.hiddenFieldsById[departments.model]!['D-KEY-1'] = ['DepLevelCode']
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('机构编号或级别不可读取'))
    expect(departmentDialog()?.textContent).not.toContain('查看适用岗位')
    expect(departmentDialog()?.textContent).toContain('查看任职登记')
    expect(f.http.reads.filter(read => read.table === departmentPositionsModel)).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('rejects positions with an unreadable scope and keeps the already read appointment list', async () => {
  const f = await open()
  try {
    f.http.hiddenFieldsById[departmentPositionsModel] = {'D-JOB-2': ['Depid']}
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('合同复核'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('岗位结果含有无法核对的适用范围或岗位键'))
    expect(departmentDialog()?.textContent).not.toMatch(/机构专属岗|空值级别岗/u)
    expect(departmentDialog()?.textContent).toContain('合同复核')
  } finally {f.wrapper.unmount()}
})

it('stops the position lookup when two current visible departments use the same number', async () => {
  const f = await open()
  try {
    f.http.records[departments.model]?.push({rowid: 'D-OTHER-KEY', DepID: 'D-101', DepName: '另一个同号机构',
      DepLevelCode: 'D-LVL-B', lingma_sys_is_delete: 0})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('无法确认适用岗位对象'))
    expect(f.http.reads.filter(read => read.table === departmentPositionsModel)).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('discards a late positions page when the operator opens another department', async () => {
  const f = await open()
  let release: () => void = () => undefined
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    const pending = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async model => {
      if (model === departmentPositionsModel && f.http.reads.filter(read => read.table === model).length === 1) await pending
    }
    openDepartmentPositions()
    await vi.waitFor(() => expect(f.http.reads.filter(read => read.table === departmentPositionsModel)).toHaveLength(1))
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-2'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('研发通用岗'))
    release()
    await flushPromises()
    expect(departmentDialog()?.textContent).not.toMatch(/机构专属岗|空值级别岗/u)
    expect(f.http.saves).toHaveLength(0)
  } finally {release(); f.wrapper.unmount()}
})

function openDepartmentRoster(): void {
  const button = Array.from(departmentDialog()?.querySelectorAll('button') ?? [])
    .find(candidate => candidate.textContent?.trim() === '查看任职登记')
  if (!button) throw Error('Missing department roster action')
  button.click()
}

it('reads department appointment records by the visible original number and name', async () => {
  const f = await open()
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    expect(f.http.reads.every(read => read.table === departments.model)).toBe(true)
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('合同复核'))
    const displayed = departmentDialog()?.textContent ?? ''
    expect(displayed).toContain('项目统筹')
    expect(displayed.match(/林甲/gu)).toHaveLength(2)
    expect(displayed).not.toMatch(/同号异名人员|其他机构人员|已删除登记/u)
    const requests = f.http.reads.filter(read => read.table === departmentRosterModel)
    expect(requests).toHaveLength(1)
    expect(requests[0]?.data).toMatchObject({Table: [{Name: departmentRosterModel, Fields: [
      {Name: 'rowid'}, {Name: 'DepID'}, {Name: 'DepName'}, {Name: 'JobID'}, {Name: 'UserID'}, {Name: 'UserName'}, {Name: 'JobName'},
    ]}], PageParam: {index: 1, size: 20}})
    expect(JSON.stringify(requests[0]?.data)).toContain('D-101')
    expect(JSON.stringify(requests[0]?.data)).toContain('经营中心')
    expect(f.http.reads.at(-2)?.data).toMatchObject({Table: [{Name: departments.model, Filter: {
      Field: 'DepID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-101'},
    }}], PageParam: {index: 1, size: 2}})
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

async function openRosterAppointment(f: Awaited<ReturnType<typeof open>>, entry: 'department' | 'personnel', jobReference?: string): Promise<void> {
  const fromDepartment = entry === 'department'
  await f.navigate(fromDepartment ? departments : people)
  await openRowDetail(f.wrapper, fromDepartment ? '经营中心' : '人员乙')
  await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('查看任职登记'))
  openDepartmentRoster()
  await vi.waitFor(() => {
    const row = Array.from(departmentDialog()?.querySelectorAll('tr') ?? []).find(item =>
      item.textContent?.includes('跨入口验收岗') && (!jobReference || item.textContent.includes(jobReference)))
    const action = Array.from(row?.querySelectorAll('button') ?? []).find(item => item.textContent?.trim() === '查看任职详情')
    if (!action) throw Error('当前任职登记缺少详情入口')
    action.click()
  })
}

function seedSharedRosterAppointment(http: ApiBackend): void {
  http.records[departmentRosterModel]?.push({rowid: 'ROSTER-ORIGINAL', UserID: 'U-222', UserName: '人员乙',
    DepID: 'D-101', DepName: '经营中心', JobName: '跨入口验收岗', JobID: 'JOB-X',
    JobRespon: '原样例职责', Memo: '原样例备注', lingma_sys_is_delete: 0})
}

const appointmentEntryKeys = [
  ['department','UserID'], ['department','JobID'], ['personnel','DepID'], ['personnel','JobID'],
] as const

it.each(appointmentEntryKeys)('does not accept a same-name replacement from %s after %s changes during readback', async (entry, field) => {
  const f = await open()
  try {
    seedSharedRosterAppointment(f.http)
    await openRosterAppointment(f, entry)
    const duty = await vi.waitFor(() => {
      const input = appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')
      if (!input) throw Error('缺少任职职责')
      return input
    })
    const original = f.http.records[departmentRosterModel]!.find(row => row['rowid'] === 'ROSTER-ORIGINAL')!
    const previous = original[field]
    await setEditorInput(duty, '任职变更复验')
    f.http.beforeDefinitionRead = async model => {
      if (model === departmentRosterModel && f.http.saves.length === 1) original[field] = 'OTHER'
    }
    ;(await appointmentButton('保存任职')).click()
    await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('任职已保存，原记录回读未完成'))
    expect(appointmentDialog()?.textContent).not.toContain('已保存并核对原任职')
    expect(appointmentDialog()?.textContent).not.toContain('任职变更复验')
    delete f.http.beforeDefinitionRead
    original[field] = previous
    ;(await appointmentButton('核对原任职')).click()
    await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('已保存并核对原任职'))
    await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('任职变更复验'))
    expect(f.http.saves).toHaveLength(1)
  } finally {f.wrapper.unmount()}
})

it.each(appointmentEntryKeys)('keeps the list but refuses appointment detail from %s when %s is hidden', async (entry, field) => {
  const f = await open()
  try {
    seedSharedRosterAppointment(f.http)
    f.http.hiddenFieldsById[departmentRosterModel] = {'ROSTER-ORIGINAL': [field]}
    await openRosterAppointment(f, entry)
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前查询的原任职键不可读取或已失效'))
    expect(departmentDialog()?.textContent).toContain('跨入口验收岗')
    if (field === 'JobID') expect(departmentDialog()?.textContent).not.toContain('JOB-X')
    expect(appointmentDialog()).toBeUndefined()
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(1)
    expect(f.http.saves).toEqual([])
  } finally {f.wrapper.unmount()}
})

it('closes an open appointment editor when the personnel viewer loses the department entry', async () => {
  const f = await open()
  try {
    seedSharedRosterAppointment(f.http)
    await openRosterAppointment(f, 'personnel')
    const save = await appointmentButton('保存任职')
    const duty = appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')
    if (!duty) throw Error('缺少任职职责')
    await setEditorInput(duty, '未提交的职责')
    expect(save.disabled).toBe(false)
    await f.setDepartmentGrant(false)
    await vi.waitFor(() => expect(appointmentDialog()).toBeUndefined())
    expect(departmentDialog()?.textContent).toContain('当前没有获准的部门任职读取入口')
    expect(departmentDialog()?.textContent).toContain('P-KEY-B')
    save.click()
    await flushPromises()
    expect(f.http.saves).toEqual([])
  } finally {f.wrapper.unmount()}
})

it.each(['department', 'personnel'] as const)('opens, maintains and independently reopens the same roster appointment from %s', async entry => {
  const f = await open()
  try {
    seedSharedRosterAppointment(f.http)
    const roster = f.http.records[departmentRosterModel]!
    const original = roster.find(record => record['rowid'] === 'ROSTER-ORIGINAL')!
    const other = {...original, rowid: 'ROSTER-OTHER', JobID: 'JOB-Y', JobRespon: '同名另一岗职责'}
    const before = structuredClone(other)
    roster.splice(roster.indexOf(original), 0, other)
    await openRosterAppointment(f, entry, 'JOB-X')
    const duty = await vi.waitFor(() => {
      const field = appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')
      if (!field) throw Error('缺少可以维护的原任职职责')
      expect(field.value).toBe('原样例职责')
      return field
    })
    const query = f.http.reads.filter(read => read.table === departmentRosterModel).at(-1)?.data
    expect(query).toMatchObject({PageParam: {index: 1, size: 2}})
    const wire = JSON.stringify(query)
    expect(wire).toContain('ROSTER-ORIGINAL')
    if (entry === 'department') {
      expect(wire).toContain('D-101')
      expect(wire).toContain('经营中心')
    } else {
      expect(wire).toContain('U-222')
      expect(wire).not.toContain('P-KEY-B')
    }
    await setEditorInput(duty, '跨入口更新的职责')
    ;(await appointmentButton('保存任职')).click()
    await vi.waitFor(() => expect(appointmentDialog()?.textContent).toContain('已保存并核对原任职'))
    expect(f.http.saves).toEqual([{table: departmentRosterModel, added: [],
      changed: [{rowid: 'ROSTER-ORIGINAL', JobRespon: '跨入口更新的职责'}], deleted: []}])
    ;(await appointmentButton('关闭')).click()
    await vi.waitFor(() => expect(appointmentDialog()).toBeUndefined())
    const persisted = f.http.records[departmentRosterModel]!
    expect(persisted.find(record => record['rowid'] === 'ROSTER-OTHER')).toEqual(before)
    persisted.reverse()
    await openRosterAppointment(f, entry === 'department' ? 'personnel' : 'department', 'JOB-X')
    await vi.waitFor(() => expect(appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')?.value)
      .toBe('跨入口更新的职责'))
    expect(f.http.saves).toHaveLength(1)
  } finally {f.wrapper.unmount()}
})

it('leaves the personnel master available when the formal appointment has no editable fields', async () => {
  const f = await open()
  try {
    seedSharedRosterAppointment(f.http)
    f.http.readonlyFields[departmentRosterModel] = ['JobRespon', 'Memo']
    await openRosterAppointment(f, 'personnel')
    await vi.waitFor(() => expect(appointmentDialog()?.querySelector<HTMLTextAreaElement>('textarea[placeholder="填写任职职责"]')?.value)
      .toBe('原样例职责'))
    expect(appointmentDialog()?.textContent).not.toContain('保存任职')
    expect(departmentDialog()?.textContent).toContain('P-KEY-B')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('stops the original department roster at a hidden source number', async () => {
  const f = await open()
  try {
    f.http.hiddenFieldsById[departments.model]!['D-KEY-1'] = ['DepID']
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('机构编号或名称不可读取'))
    expect(departmentDialog()?.textContent).not.toContain('查看任职登记')
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('stops before reading appointments when two visible institutions use the same number', async () => {
  const f = await open()
  try {
    f.http.records[departments.model]?.push({rowid: 'D-OTHER-KEY', DepID: 'D-101', DepName: '另一个同号机构'})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前可见范围内存在同编号机构'))
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
    expect(departmentDialog()?.textContent).toContain('D-KEY-1')
  } finally {f.wrapper.unmount()}
})

type HrRelationPageFault = 'empty' | 'partial' | 'past-end' | 'missing-count'

class HrRelationPageBackend extends ApiBackend {
  faultEnabled = true

  constructor(private readonly relationModel: string, private readonly fault: HrRelationPageFault) {super()}

  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    const response = await super.executeRequest(request)
    if (!this.faultEnabled || !isRecord(request.data)) return response
    const tables = request.data['Table'], first = Array.isArray(tables) ? tables[0] : undefined
    if (!isRecord(first) || first['Name'] !== this.relationModel) return response
    const paging = request.data['PageParam']
    if (this.fault === 'past-end' && (!isRecord(paging) || paging['index'] !== 2)) return response
    const envelope = response.data, result = isRecord(envelope) ? envelope['Result'] : undefined
    const page = isRecord(result) ? result['data'] : undefined
    if (!isRecord(envelope) || !isRecord(result) || !isRecord(page) || typeof page['Count'] !== 'number' || page['Count'] < 1) {
      throw Error('Expected a populated relationship response')
    }
    if (this.fault === 'missing-count') {
      const incomplete = {...page}
      delete incomplete['Count']
      return {...response, data: {...envelope, Result: {...result, data: incomplete}}}
    }
    const faultyPage = this.fault === 'empty' ? {...page, Items: []}
      : {...page, Count: this.fault === 'partial' ? page['Count'] + 1 : 20}
    return {...response, data: {...envelope, Result: {...result, data: faultyPage}}}
  }
}

const hrRelationshipEntries = [
  {view: '适用岗位', mode: 'positions', expected: '机构专属岗'},
  {view: '任职登记', mode: 'department', expected: '合同复核'},
  {view: '任职登记', mode: 'personnel', expected: '核验后恢复的岗位'},
] as const

it.each(hrRelationshipEntries.flatMap(entry => (['empty', 'partial', 'missing-count'] as const).map(fault => ({...entry, fault}))))(
  'preserves the original detail and rejects incomplete relationship page $mode ($fault)', async ({view, mode, expected, fault}) => {
  const relation = mode === 'positions' ? jobs.model : departmentRosterModel
    const http = new HrRelationPageBackend(relation, fault)
  const f = await open(http)
  try {
    const personnel = mode === 'personnel'
    if (personnel) http.records[departmentRosterModel]?.push({
      rowid: 'HR-PAGINATION-DJ', UserID: 'U-222', DepName: '资料组', JobName: expected, lingma_sys_is_delete: 0,
    })
    await f.navigate(personnel ? people : departments)
    await openRowDetail(f.wrapper, personnel ? '人员乙' : '经营中心')
    const key = personnel ? 'P-KEY-B' : 'D-KEY-1'
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(key))
    const read = mode === 'positions' ? openDepartmentPositions : openDepartmentRoster
    read()
    const issue = fault === 'missing-count' ? `数据资源分页缺少后端总数: ${relation}` : `无法确认${view}的分页结果`
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(issue))
    expect(departmentDialog()?.textContent).toContain(key)
    expect(departmentDialog()?.textContent).not.toContain(expected)

      http.faultEnabled = false
    read()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(expected))
    const requests = http.reads.filter(record => record.table === relation)
    expect(requests).toHaveLength(2)
    expect(requests[1]?.data).toEqual(requests[0]?.data)
    expect(http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
  },
)

it('rejects relationship rows beyond the reported last page and retries the original department query', async () => {
  const http = new HrRelationPageBackend(departmentRosterModel, 'past-end')
  const f = await open(http)
  try {
    for (let index = 1; index <= 20; index++) {
      http.records[departmentRosterModel]?.push({rowid: `DJ-BOUNDARY-${index}`, DepID: 'D-101', DepName: '经营中心',
        UserName: `同机构人员 ${index}`, JobName: `分页登记 ${index}`, lingma_sys_is_delete: 0})
    }
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.querySelector('button.btn-next')).not.toBeNull())
    departmentDialog()?.querySelector<HTMLButtonElement>('button.btn-next')?.click()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('正式查询总数与分页范围不一致'))
    expect(departmentDialog()?.textContent).toContain('D-KEY-1')
    expect(departmentDialog()?.querySelector('button.btn-next')).toBeNull()

    http.faultEnabled = false
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.querySelector('button.btn-prev')).not.toBeNull())
    const requests = http.reads.filter(read => read.table === departmentRosterModel)
    expect(requests).toHaveLength(3)
    expect(requests[1]?.data).toMatchObject({PageParam: {index: 2, size: 20}})
    expect(requests[2]?.data).toEqual(requests[1]?.data)
    expect(http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps appointment pagination scoped to the original department and resets on switching records', async () => {
  const f = await open()
  try {
    for (let index = 1; index <= 20; index++) {
      f.http.records[departmentRosterModel]?.push({rowid: `DJ-P${index}`, DepID: 'D-101', DepName: '经营中心',
        UserName: `同机构人员 ${index}`, JobName: `岗位登记 ${index}`, lingma_sys_is_delete: 0})
    }
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.querySelector('button.btn-next')).not.toBeNull())
    departmentDialog()?.querySelector<HTMLButtonElement>('button.btn-next')?.click()
    await vi.waitFor(() => expect(f.http.reads.at(-1)?.data).toMatchObject({PageParam: {index: 2, size: 20}}))
    expect(JSON.stringify(f.http.reads.at(-1)?.data)).toContain('D-101')
    expect(JSON.stringify(f.http.reads.at(-1)?.data)).toContain('经营中心')
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-2'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('研发工程师'))
    expect(f.http.reads.at(-1)?.data).toMatchObject({PageParam: {index: 1, size: 20}})
    expect(JSON.stringify(f.http.reads.at(-1)?.data)).toContain('D-102')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('hides denied appointment names and rejects unreadable assignment scope', async () => {
  const f = await open()
  try {
    f.http.hiddenFieldsById[departmentRosterModel] = {'DJ-A': ['UserName']}
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('项目统筹'))
    expect(departmentDialog()?.textContent?.match(/林甲/gu)).toHaveLength(1)
    f.http.hiddenFieldsById[departmentRosterModel]['DJ-B'] = ['DepName']
    const roster = f.dataSets[0]?.getView(departmentRosterModel, 'default')
    if (!roster) throw Error('Missing formal roster view')
    await roster.refresh()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('任职结果含有无法核对的机构登记'))
    expect(departmentDialog()?.textContent).not.toContain('项目统筹')
    expect(departmentDialog()?.textContent).toContain('D-KEY-1')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('discards the earlier roster when another exact department record opens', async () => {
  const f = await open()
  let release: () => void = () => undefined
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    const pending = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async model => {
      if (model === departmentRosterModel && f.http.reads.filter(read => read.table === model).length === 1) await pending
    }
    openDepartmentRoster()
    await vi.waitFor(() => expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(1))
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-2'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('研发工程师'))
    release()
    await flushPromises()
    expect(departmentDialog()?.textContent).not.toMatch(/项目统筹|合同复核/u)
    expect(f.http.saves).toHaveLength(0)
  } finally {release(); f.wrapper.unmount()}
})

function checkParentCode(): void {
  const button = Array.from(departmentDialog()?.querySelectorAll('button') ?? [])
    .find(candidate => candidate.textContent?.includes('核对上级编号'))
  if (!button) throw Error('Missing parent-code action')
  button.click()
}

it('checks a visible institution by the exact recorded parent code, separately from the physical detail key', async () => {
  const f = await open()
  try {
    f.http.records[departments.model]?.push({rowid: 'PARENT-ROW-KEY', DepID: 'D-PARENT', DepName: '集团总部', Prowid: '000000'},
      {rowid: 'D-PARENT', DepID: 'OTHER-CODE', DepName: '物理键相同的其他机构'})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-PARENT'))
    expect(f.http.reads).toHaveLength(2)
    checkParentCode()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('集团总部'))
    expect(departmentDialog()?.textContent).toContain('按登记编号找到 1 条可见机构')
    expect(departmentDialog()?.textContent).not.toContain('物理键相同的其他机构')
    expect(f.http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'DepID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'D-PARENT'},
    }, Fields: [{Name: 'rowid'}, {Name: 'DepID'}, {Name: 'DepName'}]}], PageParam: {index: 1, size: 2}})
    await openRowDetail(f.wrapper, '集团总部')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('本档案登记为顶级机构'))
    expect(f.http.reads).toHaveLength(4)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each([
  ['duplicate', '当前可见范围内存在同编号机构，无法区分'],
  ['missing', '当前查询未返回可见的同编号机构'],
  ['masked-name', '同编号机构的名称不可读取'],
] as const)('keeps the original department detail when the parent-code result is %s', async (mode, message) => {
  const f = await open()
  try {
    if (mode !== 'missing') {
      f.http.records[departments.model]?.push({rowid: 'PARENT-ROW-1', DepID: 'D-PARENT', DepName: '候选机构一'})
    }
    if (mode === 'duplicate') {
      f.http.records[departments.model]?.push(
        {rowid: 'PARENT-ROW-2', DepID: 'D-PARENT', DepName: '候选机构二'},
        {rowid: 'PARENT-ROW-3', DepID: 'D-PARENT', DepName: '候选机构三'},
      )
    }
    if (mode === 'masked-name') f.http.hiddenFieldsById[departments.model]!['PARENT-ROW-1'] = ['DepName']
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-PARENT'))
    checkParentCode()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(message))
    expect(departmentDialog()?.textContent).toContain('经营中心')
    expect(departmentDialog()?.textContent).not.toContain('候选机构')
    expect(f.http.reads).toHaveLength(3)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('rejects an incomplete parent-code page and retries the same formal query', async () => {
  const http = new HrRelationPageBackend(departments.model, 'empty')
  http.faultEnabled = false
  const f = await open(http)
  try {
    http.records[departments.model]?.push({rowid: 'PARENT-ROW-KEY', DepID: 'D-PARENT', DepName: '集团总部'})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-PARENT'))
    http.faultEnabled = true
    checkParentCode()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('无法确认上级编号查询的完整结果'))
    expect(departmentDialog()?.textContent).not.toMatch(/当前查询未返回可见的同编号机构|集团总部/u)

    http.faultEnabled = false
    checkParentCode()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('集团总部'))
    expect(departmentDialog()?.textContent).toContain('经营中心')
    expect(http.reads).toHaveLength(4)
    expect(http.reads[3]?.data).toEqual(http.reads[2]?.data)
    expect(http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('does not dispatch a lookup when the department points to its own number', async () => {
  const f = await open()
  try {
    f.http.records[departments.model]![0]!['Prowid'] = 'D-101'
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('登记的上级编号与本机构编号相同'))
    expect(f.http.reads).toHaveLength(2)
  } finally {f.wrapper.unmount()}
})

it('retries a parent lookup for the same detail and drops the reply if the detail closes', async () => {
  const f = await open()
  let release: () => void = () => undefined
  try {
    f.http.records[departments.model]?.push({rowid: 'PARENT-ROW-1', DepID: 'D-PARENT', DepName: '候选机构一'})
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-PARENT'))
    f.http.beforeDefinitionRead = async () => {throw Error('测试上级编号查询暂不可用')}
    checkParentCode()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('测试上级编号查询暂不可用'))
    const pending = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async () => {if (f.http.reads.length === 4) await pending}
    checkParentCode()
    await vi.waitFor(() => expect(f.http.reads).toHaveLength(4))
    await openRowDetail(f.wrapper, '研发中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('研发中心'))
    release()
    await flushPromises()
    expect(departmentDialog()?.textContent).not.toContain('候选机构一')
    expect(departmentDialog()?.textContent).toContain('上级机构编号不可读取')
    expect(f.http.saves).toHaveLength(0)
  } finally {release(); f.wrapper.unmount()}
})

it('uses personnel physical keys for two records with the same business number and clears the detail on query change', async () => {
  const f = await open()
  try {
    await f.navigate(people)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('同编号另一档案'))
    await openRowDetail(f.wrapper, '无任职人员甲')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('P-KEY-A'))
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('同编号另一档案')
    expect(f.http.reads.filter(read => read.table === people.model).at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'ID', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'P-KEY-A'},
    }}]})
    await openRowDetail(f.wrapper, '同编号另一档案')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('P-KEY-D'))
    const list = f.dataSets[0]?.getView('Base_UserInfo')
    if (!list) throw Error('Missing personnel list')
    await list.requestRefresh({defer: false})
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('opens personnel appointments only on request using the visible business number and raw assignment rows', async () => {
  const f = await open()
  try {
    f.http.records[departmentRosterModel]?.push(
      {rowid: 'PERSON-DJ-1', UserID: 'U-222', DepName: '资料组', JobName: '主档维护', lingma_sys_is_delete: 0},
      {rowid: 'PERSON-DJ-2', UserID: 'U-222', DepName: '检验组', JobName: '质量复核', lingma_sys_is_delete: 0},
      {rowid: 'WRONG-DJ', UserID: 'P-KEY-B', DepName: '错键组', JobName: '物理档案键误配', lingma_sys_is_delete: 0},
      {rowid: 'WORK-DJ', UserID: 'WORK-B', DepName: '错键组', JobName: '工号误配', lingma_sys_is_delete: 0},
      {rowid: 'DELETED-DJ', UserID: 'U-222', DepName: '历史组', JobName: '已删除的记录', lingma_sys_is_delete: 1},
    )
    await f.navigate(people)
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-B'))
    expect(f.http.reads.map(read => read.table)).toEqual([people.model, people.model])
    expect(f.dataSets.map(set => set.scenarioId)).toEqual([people.scenarioId])
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('质量复核'))
    expect(departmentDialog()?.textContent).toContain('主档维护')
    expect(departmentDialog()?.textContent).not.toMatch(/物理档案键误配|工号误配|已删除的记录/u)
    const requests = f.http.reads.filter(read => read.table === departmentRosterModel)
    expect(JSON.stringify(requests[0]?.data)).toContain('U-222')
    expect(JSON.stringify(requests[0]?.data)).not.toMatch(/P-KEY-B|WORK-B/u)
    expect(requests[0]?.data).toMatchObject({PageParam: {index: 1, size: 20}})
    expect(f.http.reads.some(read => read.table === assignmentModel)).toBe(false)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps personnel details and does not load appointments without the authorized department entry', async () => {
  const f = await open()
  try {
    await f.navigate(people)
    await f.setDepartmentGrant(false)
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前没有获准的部门任职读取入口'))
    expect(departmentDialog()?.textContent).toContain('P-KEY-B')
    expect(departmentDialog()?.textContent).not.toContain('查看任职登记')
    expect(f.dataSets.map(set => set.scenarioId)).toEqual([people.scenarioId])
    expect(f.http.reads.map(read => read.table)).toEqual([people.model, people.model])
  } finally {f.wrapper.unmount()}
})

it('does not use an ambiguous visible personnel number as an appointment key', async () => {
  const f = await open()
  try {
    await f.navigate(people)
    await openRowDetail(f.wrapper, '同编号另一档案')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-D'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前可见范围内存在同编号人员'))
    expect(departmentDialog()?.textContent).not.toContain('交付经理')
    expect(f.dataSets.map(set => set.scenarioId)).toEqual([people.scenarioId])
    expect(f.http.reads.map(read => read.table)).toEqual([people.model, people.model, people.model])
  } finally {f.wrapper.unmount()}
})

it.each(['rowid', 'UserID'] as const)('keeps personnel details while an appointment identity field %s is unreadable', async field => {
  const f = await open()
  try {
    f.http.records[departmentRosterModel]?.push({rowid: 'PERSON-DJ-1', UserID: 'U-222', DepName: '待核机构', JobName: '待核岗位', lingma_sys_is_delete: 0})
    f.http.hiddenFieldsById[departmentRosterModel] = {'PERSON-DJ-1': [field]}
    await f.navigate(people)
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-B'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('任职结果含有无法核对的人员编号或任职键'))
    expect(departmentDialog()?.textContent).toContain('P-KEY-B')
    expect(departmentDialog()?.textContent).not.toContain('待核岗位')
  } finally {f.wrapper.unmount()}
})

it('ignores a late appointment result when another personnel record opens', async () => {
  const f = await open()
  let release: (() => void) | undefined
  const pending = new Promise<void>(resolve => {release = resolve})
  try {
    const first = f.http.records[people.model]?.[0]
    if (!first) throw Error('Missing original personnel fixture')
    first['rowid'] = 'U-NONE'
    f.http.records[departmentRosterModel]?.push({rowid: 'PERSON-DJ-1', UserID: 'U-222', DepName: '原机构', JobName: '原人员岗位', lingma_sys_is_delete: 0})
    await f.navigate(people)
    f.http.beforeDefinitionRead = async model => {
      if (model === departmentRosterModel && f.http.reads.filter(read => read.table === model).length === 1) await pending
    }
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-B'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(1))
    await openRowDetail(f.wrapper, '无任职人员甲')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-A'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前查询没有匹配的可见任职登记'))
    release?.()
    await flushPromises()
    expect(departmentDialog()?.textContent).not.toContain('原人员岗位')
  } finally {release?.(); f.wrapper.unmount()}
})

it('retries a failed appointment lookup without refreshing the physical master detail', async () => {
  const f = await open()
  try {
    f.http.records[departmentRosterModel]?.push({rowid: 'PERSON-DJ-1', UserID: 'U-222', DepName: '原机构', JobName: '可恢复岗位', lingma_sys_is_delete: 0})
    f.http.beforeDefinitionRead = async model => {if (model === departmentRosterModel) throw Error('测试任职暂不可用')}
    await f.navigate(people)
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-B'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('测试任职暂不可用'))
    expect(departmentDialog()?.textContent).toContain('P-KEY-B')
    delete f.http.beforeDefinitionRead
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('可恢复岗位'))
    expect(f.http.reads.map(read => read.table)).toEqual([people.model, people.model, people.model, departmentRosterModel, people.model, departmentRosterModel])
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('removes appointment rows when the authorized department entry is withdrawn and keeps the master detail', async () => {
  const f = await open()
  try {
    f.http.records[departmentRosterModel]?.push({rowid: 'PERSON-DJ-1', UserID: 'U-222', DepName: '原机构', JobName: '原可见岗位', lingma_sys_is_delete: 0})
    await f.navigate(people)
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('P-KEY-B'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('原可见岗位'))
    const assignments = f.dataSets.find(set => set.scenarioId === departments.scenarioId)
    const originalView = assignments?.getView(departmentRosterModel, 'byPersonnelNumber')
    if (!originalView) throw Error('Missing department appointment view')
    await f.setDepartmentGrant(false)
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前没有获准的部门任职读取入口'))
    expect(departmentDialog()?.textContent).not.toContain('原可见岗位')
    expect(departmentDialog()?.textContent).toContain('P-KEY-B')
    expect(assignments?.destroyed).toBe(true)
    const dispatched = f.http.reads.length
    await originalView.setPage(2).catch(() => undefined)
    expect(f.http.reads).toHaveLength(dispatched)
  } finally {f.wrapper.unmount()}
})

it('keeps a formal personnel response with an unreadable key out of the detail view', async () => {
  const f = await open()
  try {
    await f.navigate(people)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('人员乙'))
    const detail = f.dataSets[0]?.getView(people.model, 'byId')
    if (!detail) throw Error('Missing original personnel detail')
    f.http.hiddenFieldsById[people.model]!['P-KEY-B'] = ['ID']
    await openRowDetail(f.wrapper, '人员乙')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"] [role="alert"]')).not.toBeNull())
    expect(detail.rows).toEqual([])
    expect(detail.currentRow).toBeNull()
    expect(departmentDialog()?.textContent).not.toContain('P-KEY-B')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('does not display the cached personnel name when the exact query returns no row', async () => {
  const f = await open()
  try {
    await f.navigate(people)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('无任职人员甲'))
    f.http.records[people.model] = [{ID: 'P-KEY-D', rowid: 'U-111', UserName: '同编号另一档案'}]
    await openRowDetail(f.wrapper, '无任职人员甲')
    const dialog = () => document.querySelector('[role="dialog"]')?.textContent
    await vi.waitFor(() => expect(dialog()).toContain('未能按原人员主档键确认唯一详情'))
    expect(dialog()).not.toContain('无任职人员甲')
    expect(dialog()).not.toContain('同编号另一档案')
  } finally {f.wrapper.unmount()}
})

it('does not display the previous department after its read returns on another authorized route', async () => {
  const f = await open()
  let release: (() => void) | undefined
  const pending = new Promise<void>(resolve => {release = resolve})
  try {
    await f.navigate(departments)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('经营中心'))
    f.http.beforeDefinitionRead = async model => {if (model === departments.model) await pending}
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(f.http.reads).toHaveLength(2))
    await f.navigate(people)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('无任职人员甲'))
    release?.()
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(f.wrapper.text()).toContain('无任职人员甲')
    expect(f.wrapper.text()).not.toContain('D-PARENT')
    expect(f.dataSets[0]?.destroyed).toBe(true)
  } finally {release?.(); f.wrapper.unmount()}
})

it.each([
  {label: 'department parent', entry: departments, master: '经营中心', model: departments.model, token: 'D-PARENT',
    start: checkParentCode, visible: '隔离上级机构'},
  {label: 'applicable positions', entry: departments, master: '经营中心', model: departmentPositionsModel, token: 'D-101',
    start: openDepartmentPositions, visible: '机构专属岗'},
  {label: 'department appointments', entry: departments, master: '经营中心', model: departmentRosterModel, token: 'D-101',
    start: openDepartmentRoster, visible: '合同复核'},
  {label: 'personnel number', entry: people, master: '人员乙', model: people.model, token: 'U-222',
    start: openDepartmentRoster, visible: '隔离任职岗位'},
])('stops $label before transport once its original detail closes', async target => {
  const f = await open()
  let reachedPreparation: () => void = () => undefined
  let releaseQuery: () => void = () => undefined
  const pause = new Promise<void>(resolve => {releaseQuery = resolve})
  const preparing = new Promise<void>(resolve => {reachedPreparation = resolve})
  try {
    f.http.records[departments.model]?.push({rowid: 'PARENT-KEY', DepID: 'D-PARENT', DepName: '隔离上级机构', Prowid: '000000'})
    f.http.records[departmentRosterModel]?.push({rowid: 'PERSONNEL-ASSIGNMENT', UserID: 'U-222',
      DepName: '隔离任职机构', JobName: '隔离任职岗位', lingma_sys_is_delete: 0})
    await f.navigate(target.entry)
    await openRowDetail(f.wrapper, target.master)
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(
      target.entry === people ? 'P-KEY-B' : 'D-KEY-1'))
    const relatedReads = () => f.http.reads.filter(item => item.table === target.model && JSON.stringify(item.data).includes(target.token))
    const initialCount = relatedReads().length
    let held = false
    const remove = f.http.interceptors.request.use({onRequest: async request => {
      const data = JSON.stringify(request.data)
      if (!held && request.url === '/api/DataOperation/GetData'
        && data.includes(`"Name":"${target.model}"`) && data.includes(target.token)) {
        held = true
        reachedPreparation()
        await pause
      }
      return request
    }})
    try {
      target.start()
      await preparing
      expect(relatedReads()).toHaveLength(initialCount)
      const close = Array.from(departmentDialog()?.querySelectorAll('button') ?? [])
        .find(button => button.textContent?.trim() === '关闭')
      if (!close) throw Error('Missing close detail action')
      close.click()
      await vi.waitFor(() => expect(departmentDialog()).toBeNull())
      releaseQuery()
      await flushPromises()
      expect(relatedReads()).toHaveLength(initialCount)
    } finally {remove()}
    await openRowDetail(f.wrapper, target.master)
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(
      target.entry === people ? 'P-KEY-B' : 'D-KEY-1'))
    target.start()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(target.visible))
    expect(relatedReads()).toHaveLength(initialCount + 1)
    expect(f.http.saves).toHaveLength(0)
  } finally {releaseQuery(); f.wrapper.unmount()}
})

it('shows an empty appointment register for the verified department', async () => {
  const f = await open()
  try {
    f.http.records[departmentRosterModel] = []
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentRoster()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('当前查询没有匹配的可见任职登记'))
    expect(departmentDialog()?.textContent).toContain('D-KEY-1')
    const reads = f.http.reads.filter(read => read.table === departmentRosterModel)
    expect(reads).toHaveLength(1)
    expect(JSON.stringify(reads[0]?.data)).toContain('D-101')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('rejects a replaced job reference under the same applicable position ID', async () => {
  const f = await open()
  try {
    await f.navigate(departments)
    await openRowDetail(f.wrapper, '经营中心')
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
    openDepartmentPositions()
    await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('机构专属岗'))
    const job = f.http.records[departmentPositionsModel]?.find(item => item['ID'] === 'D-JOB-1')
    if (!job) throw Error('缺少机构岗位')
    job['rowid'] = 'P-REF-B'
    openApplicablePosition('机构专属岗')
    await vi.waitFor(() => expect(positionDialog()?.textContent).toContain('适用岗位与原查询范围不一致'))
    expect(positionDialog()?.textContent).not.toContain('查看岗位任职')
    expect(f.http.reads.filter(read => read.table === departmentRosterModel)).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})
