import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {DataSet, DataViewLocalQuery, getSparkNodeChildren, type DataSetSaveJournal, type DataSetSaveRecoverableAction, type DataView} from '@spark-appworks/spark-data'
import {RendererButton, RendererDialog, RendererTable, RendererToolbar} from '@spark-appworks/spark-component'
import {createReportRuntime, readPersistedReport} from './report.fixture'
import {sha256} from '@spark-appworks/spark-utils'
import {commitReportChanges,describeReportScope} from '@spark-appworks/spark-report'
import {installReportPageLifecycle, scenario, open, seed, rowAction, infoRow, confirmBox} from './report-management-page.fixtures'
import type {PageRuntime} from '@spark-appworks/spark-project-model'

const scope = vi.hoisted(()=>({models:vi.fn(),relations:vi.fn(),token:'app1',send:vi.fn(),hash:vi.fn()}))
vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeHttp:{request:scope.send},lowcodeApi:{
  session:{get:()=>({enterprise:{shortName:'tenant'}})}, design:{readFileHash:scope.hash},
  readRequestScope:()=>({headers:{'X-AppId':'APP','tenant-id':'T'},token:scope.token}),
  dataSpace:{design:{readModels:scope.models,readRelations:scope.relations}},
}}))

vi.mock('@/views/features/shared/runtime/use-feature-page-runtime', async () => {
  const {ref} = await import('vue')
  const {PAGE_RUNTIME, useSparkComponent} = await import('@spark-appworks/spark-component')
  const {scenario, state} = await import('./report-management-page.fixtures')
  return {useFeaturePageRuntime: (options: {preserveRuntime: () => boolean}) => {
    state.preserveRuntime = options.preserveRuntime
    const reloadBlocked = ref(false)
    state.setReloadBlocked = value => {reloadBlocked.value = value}
    if (!state.runtime) throw new Error('缺少测试运行实例')
    const {sparkProvide} = useSparkComponent({type: 'report-test-runtime'})
    sparkProvide(PAGE_RUNTIME, state.runtime)
    return {viewKey: ref(`${scenario}@Base_ReportInfo@default`), session: {runtime: state.runtime, isCurrent: (runtime: PageRuntime) => state.runtime === runtime},
      ready: ref(true), loading: ref(false), error: ref(''), reloadBlocked, loadCurrentRoute: vi.fn()}
  }}
})
// 预热页面模块，与拆分前的顶层导入时机一致；open() 复用同一模块缓存。
await import('@/views/features/integration/report/ui/report-management-page.vue')
installReportPageLifecycle()

it('centers the three configured report values without changing the other columns', async () => {
  const {wrapper, http} = await open()
  const column = (label: string) => wrapper.get(`.report-page [data-label="${label}"]`)
  expect(column('报表名称').attributes('align')).toBe('left')
  for (const label of ['创建时间', '启用版本名称', '使用状态']) {
    expect(column(label).attributes('align')).toBe('center')
  }
  expect(http.saves).toHaveLength(0)
})

describe('报表系统页的新增生命周期', () => {
  it('初始化第二条记录后发生错误时，撤销两条本地新增', async () => {
    const f = await open()
    vi.spyOn(f.info, 'updateEditingValue').mockImplementation(() => {throw new Error('不能关联初始版本')})
    await f.click('新增')
    expect(document.body.textContent).toContain('不能关联初始版本')
    expect(f.info.rows).toHaveLength(0)
    expect(f.report.rows).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
    expect(f.instance.isDirty).toBe(false)
  })

  it('草稿阻止关闭和路由切换，取消后允许离开', async () => {
    const f = await open()
    await f.click('新增')
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(true))
    expect(() => f.dynamic.closeSystemPageInstance(f.instance.instanceId)).toThrow('未保存')
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/report')
    await f.click('取消')
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(false))
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/clean')
    expect(f.http.saves).toHaveLength(0)
  })

  it('ignores a submit callback from the preceding report creation dialog', async () => {
    const f = await open()
    await f.click('新增')
    const oldSubmit = f.wrapper.findAllComponents(RendererToolbar)
      .flatMap(toolbar => getSparkNodeChildren(toolbar.props('children')))
      .find(node => node.id === 'submitCreateReport')?.props?.['onClick']
    if (typeof oldSubmit !== 'function') throw Error('缺少原报表新增确认动作')
    await f.click('取消')
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(false))
    await f.click('新增')
    const row = f.info.rows[0]
    const id = row ? f.info.getPkKey(row) : undefined
    if (id === undefined) throw Error('缺少第二份报表草稿')
    f.info.updateEditingValue(id, 'RptName', '第二份报表')
    f.info.updateEditingValue(id, 'modid', 'APP')
    await flushPromises()
    await oldSubmit()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.info.dirtyTracking.isPendingCreate(id)).toBe(true)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(2)
    const persisted = await readPersistedReport(scenario, f.http)
    expect(persisted.info.rows).toMatchObject([{rowid: id, RptName: '第二份报表'}])
    expect(persisted.versions.rows).toMatchObject([{RptID: id}])
  })

  it('明确拒绝的新增可以按原批次取消并开始下一份报表', async () => {
    const f=await open()
    await f.click('新增')
    const row=f.info.rows[0]
    if(!row)throw new Error('缺少本地报表')
    const id=f.info.getPkKey(row)
    if(id===undefined)throw new Error('缺少本地报表身份')
    f.info.updateEditingValue(id,'RptName','拒绝后取消')
    f.info.updateEditingValue(id,'modid','APP')
    f.http.rejectNextSave=true
    await f.click('确定')
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererButton)
      .find(button=>button.props('label')==='取消')?.props('disabled')).toBe(false))
    await f.click('取消')
    await vi.waitFor(()=>expect(f.instance.isDirty).toBe(false))
    await f.click('新增')
    expect(f.info.rows).toHaveLength(1)
    expect(f.info.hasUnconfirmedSave).toBe(false)
  })

  it.each([false, true])('新增只在收到双记录回执后释放系统页（回执中断=%s）', async lost => {
    const f = await open()
    await f.click('新增')
    const row = f.info.rows[0]
    if (!row) throw new Error('缺少本地报表')
    const id = f.info.getPkKey(row)
    if (id === undefined) throw new Error('缺少本地报表身份')
    f.info.updateEditingValue(id, 'RptName', '测试报表')
    f.info.updateEditingValue(id, 'modid', 'APP')
    f.http.failAfterWrite = lost
    f.http.beforeSave = vi.fn()
    await f.click('确定')
    if (lost) {
      await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
      await f.router.push('/clean')
      expect(f.router.currentRoute.value.path).toBe('/report')
      const dataSet = f.info.dataSet
      if (!dataSet) throw Error('缺少原报表 DataSet')
      const save = vi.spyOn(dataSet, 'saveChanges')
      const verify = vi.spyOn(dataSet, 'verifySaveJournalAndRead')
      const batchId = dataSet.saveJournal.batchId
      await f.click('核验原保存结果')
      expect(save).not.toHaveBeenCalled()
      expect(verify).toHaveBeenCalledExactlyOnceWith({batchId, receiptViews: [f.info, f.report], readbackViews: []})
      await vi.waitFor(() => expect(document.body.textContent).toContain('仍缺少原请求终态'))
      expect(f.info.hasUnconfirmedSave).toBe(true)
      expect(f.report.hasUnconfirmedSave).toBe(true)
      expect(dataSet.saveJournal).toMatchObject({batchId, completed: false})
    }
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(lost))
    const persisted = await readPersistedReport(scenario, f.http)
    expect(persisted.info.rows).toMatchObject([{rowid: id, RptName: '测试报表', modid: 'APP'}])
    expect(persisted.versions.rows).toMatchObject([{rowid: persisted.info.rows[0]?.['version_id'], RptID: id}])
    expect(f.http.beforeSave).toHaveBeenCalledOnce()
    expect(f.http.saves).toHaveLength(2)
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe(lost ? '/report' : '/clean')
  })

  it('用户明确放弃部分结果核验后，目录保留原目标与非回滚提示', async () => {
    const f = await open()
    await f.click('新增')
    const infoRow = f.info.rows[0], reportRow = f.report.rows[0]
    if (!infoRow || !reportRow) throw new Error('缺少本地新增记录')
    const infoId = f.info.getPkKey(infoRow), reportId = f.report.getPkKey(reportRow)
    if (infoId === undefined || reportId === undefined) throw new Error('缺少本地新增身份')
    f.info.updateEditingValue(infoId, 'RptName', '部分结果')
    f.info.updateEditingValue(infoId, 'modid', 'APP')
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    f.http.records['Base_Report'] = []
    await f.click('核验原保存结果')
    await f.click('放弃核验并返回')
    const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>('.el-message-box__btns button')).reverse()
      .find(button => button.textContent?.trim() === '放弃核验')
    if (!confirm) throw new Error('放弃核验确认框缺少确认按钮')
    confirm.click()
    await flushPromises()
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(false))
    expect(document.body.textContent).toContain('服务端可能已部分或全部生效')
    expect(document.body.textContent).toContain(String(infoId))
    expect(document.body.textContent).toContain(String(reportId))
    expect(f.http.records['Base_ReportInfo']).toHaveLength(1)
    expect(f.http.records['Base_Report']).toHaveLength(0)
    expect(f.http.saves).toHaveLength(2)
  })
})

function recoveryFixture() {
  const dataSet = DataSet.fromJson({scenarioId: 'report-recovery', tables: {
    ReportInfo: {columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}], views: {default: {commitMode: 'staged'}}},
    ReportVersion: {columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}], views: {default: {commitMode: 'staged'}}},
  }})
  const info = dataSet.getView('ReportInfo'), version = dataSet.getView('ReportVersion')
  if (!info || !version) throw new Error('报表恢复测试视图缺失')
  return {dataSet, info, version}
}

function journal(
  entries: ReadonlyArray<Readonly<{view: DataView; state: 'applied' | 'not-applied' | 'unknown'}>>,
  action: DataSetSaveRecoverableAction,
  completed = false,
): DataSetSaveJournal {
  const views = entries.map(entry => ({
    tableName: entry.view.tableName, viewId: entry.view.viewId, ids: ['original-id'],
    resourceType: undefined, owner: 'database' as const, completed: entry.state === 'applied',
    state: entry.state, confirmedCount: entry.state === 'applied' ? 1 : 0,
    originalError: entry.state === 'unknown' ? new Error('receipt unavailable') : undefined,
  }))
  const phaseState = completed ? 'completed' as const : views.some(item => item.state === 'unknown') ? 'unknown' as const
    : views.some(item => item.state === 'not-applied') ? 'not-applied' as const : 'pending' as const
  return {
    batchId: 'original-report-batch', completed, completedPhases: completed ? 1 : 0,
    originalError: views.find(item => item.originalError)?.originalError,
    currentRecoverableAction: action, retainedDraft: false,
    phases: [{index: 0, completed, state: phaseState, views}],
    views,
  }
}

describe('报表保存只沿原SPARK Data日志恢复', () => {
  it('明确未生效且原草稿已变化时只交给日志保护，保留后续编辑', async () => {
    const f = recoveryFixture()
    const original = journal([{view: f.info, state: 'not-applied'}, {view: f.version, state: 'not-applied'}], 'discard-not-applied')
    vi.spyOn(f.dataSet, 'saveJournal', 'get').mockReturnValue(original)
    vi.spyOn(f.dataSet, 'saveChanges').mockRejectedValue(new Error('source rejected'))
    const discardJournal = vi.spyOn(f.dataSet, 'discardSaveJournalNotApplied').mockImplementation(() => {
      throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED')
    })
    const discardView = vi.spyOn(f.info, 'discardPendingChanges')
    try {
      await expect(commitReportChanges({label: '删除报表', kind: 'delete', targets: [
        {view: f.info, ids: ['report-id']}, {view: f.version, ids: ['version-id']},
      ]})).rejects.toThrow('原未生效草稿已保留')
      expect(discardJournal).toHaveBeenCalledOnce()
      expect(discardView).not.toHaveBeenCalled()
    } finally {f.dataSet.destroy()}
  })
})

it.each(['selection','extra','duplicate'] as const)('按派发时的报表目标核对回执，拒绝多余或重复分项 (%s)', async mode => {
  const {ApiBackend} = await import('../../page/api-provider/api-provider.fixture')
  const http = new ApiBackend()
  const ids = ['CAPTURED']
  http.records = {Base_ReportInfo: [{rowid: 'CAPTURED', RptName: '报表', RptDesc: '原稿'}], Base_Report: []}
  const f = await createReportRuntime('report-save-selection', http)
  try {
    await f.info.editRowById('CAPTURED', {RptDesc: '已修改'})
    const save = f.dataSet.saveChanges.bind(f.dataSet)
    const dispatch = vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const data = result.data
      const receipt = data?.viewResults[0]
      if (!data || !receipt) throw Error('缺少原报表回执')
      if (mode === 'selection') {
        ids.push('LATER')
        return result
      }
      const extra = mode === 'extra' ? {...receipt, viewId: 'another'} : receipt
      return {...result, data: {...data, viewCount: 2, savedCount: 2, appliedEditingRows: 2 * data.appliedEditingRows,
        viewResults: [receipt, extra]}}
    })
    const pending = commitReportChanges({label: '保存报表说明', kind: 'update', targets: [{view: f.info, ids}]})
    if (mode === 'selection') await expect(pending).resolves.toMatchObject({savedCount: 1})
    else await expect(pending).rejects.toThrow('报表保存')
    expect(dispatch).toHaveBeenCalledOnce()
    expect(http.saves).toHaveLength(1)
    const reopened = await readPersistedReport('report-save-selection', http)
    expect(reopened.info.rows[0]?.['RptDesc']).toBe('已修改')
  } finally {f.runtime.dispose()}
})

it('keeps the original report receipt in its own runtime when the same record is edited twice', async () => {
  const {ApiBackend} = await import('../../page/api-provider/api-provider.fixture')
  const http = new ApiBackend()
  http.records = {
    Base_ReportInfo: [{rowid: 'RECOVERY-REPORT', RptName: '复核报表', RptDesc: '提交前'}],
    Base_Report: [],
  }
  const scenario = 'report-runtime-receipt-test'
  const [first, second] = await Promise.all([createReportRuntime(scenario, http), createReportRuntime(scenario, http)])
  const target = 'RECOVERY-REPORT'
  const save = (view: DataView) => commitReportChanges({label: '保存报表说明', kind: 'update', targets: [{view, ids: [target]}]})
  try {
    await first.info.editRowById(target, {RptDesc: '本次提交'})
    http.failAfterWrite = true
    await expect(save(first.info)).rejects.toThrow('核验原保存结果')
    await second.info.editRowById(target, {RptDesc: '本次提交'})
    const readsBefore = http.reads.length
    await expect(save(second.info)).rejects.toThrow('SPARK_SAVE_OTHER_RECEIPT_PENDING')
    expect(http.reads).toHaveLength(readsBefore)
    expect(http.saves).toHaveLength(1)
    expect(first.dataSet.saveJournal.views).toMatchObject([{state: 'unknown', ids: [target]}])
    expect(second.info.hasUnconfirmedSave).toBe(false)
    expect(second.dataSet.saveJournal.views).toMatchObject([{state: 'not-applied', ids: [target], completed: true}])
    const batchId = first.dataSet.saveJournal.batchId
    if (!batchId) throw new Error('Missing original report save batch')
    await expect(first.dataSet.verifySaveJournalAndRead({batchId, receiptViews: [first.info], readbackViews: []}))
      .resolves.toMatchObject({settlement: 'unknown', journal: {batchId, completed: false},
        verificationError: expect.objectContaining({message: expect.stringContaining('仍缺少原请求终态')})})
    expect(http.reads).toHaveLength(readsBefore + 1)
    expect(http.saves).toHaveLength(1)
    const reopened = await readPersistedReport(scenario, http)
    expect(reopened.info.rows.find(row => row['rowid'] === target)?.['RptDesc']).toBe('本次提交')
    expect(first.info.hasUnconfirmedSave).toBe(true)
    expect(first.dataSet.saveJournal).toMatchObject({batchId, completed: false})
  } finally {
    first.runtime.dispose()
    second.runtime.dispose()
  }
})

it.each(['delete','activate'] as const)('reports partial receipt and independent readback failure (%s)', async mode => {
  const f = await open()
  await seed(f)
  const dataSet = f.info.dataSet
  if (!dataSet) throw Error('Missing report DataSet')
  const previous = f.http.records['Base_ReportInfo']?.[0]?.['version_id']
  const beforeSave = dataSet.saveChanges.bind(dataSet)
  const withdraw = vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(options => {
    const target = options?.views?.find(item => item.tableName === f.info.tableName)
    if (!target) throw Error('Missing report header selection')
    f.info.discardPendingChanges(target.ids)
    return beforeSave(options)
  })
  const relevantTable = mode === 'delete' ? 'Base_ReportInfo' : 'Base_Report'
  let readbacks = 0
  f.http.beforeDefinitionRead = async table => {
    if (table === relevantTable && f.http.saves.length > 0) {
      readbacks++
      throw Error('隔离夹具回读失败')
    }
  }
  try {
    if (mode === 'delete') {
      await rowAction(f, '删除', infoRow(f))
      await confirmBox(true)
    } else {
      await rowAction(f, '历史版本', infoRow(f))
      const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
      await vi.waitFor(() => expect(versions?.rows).toHaveLength(2))
      const version = versions?.rows.find(row => row['rowid'] === 'V2')
      if (!version) throw Error('Missing version')
      await rowAction(f, '启动', version, 1)
    }
    await vi.waitFor(() => expect(readbacks).toBe(1))
    await flushPromises()
    expect(withdraw).toHaveBeenCalledOnce()
    expect(f.http.saves.map(save => save.table)).toEqual(['Base_Report'])
    expect(f.http.records['Base_ReportInfo']).toHaveLength(1)
    expect(f.http.records['Base_ReportInfo']?.[0]?.['version_id']).toBe(previous)
    if (mode === 'delete') expect(f.http.records['Base_Report']).toHaveLength(0)
    else expect(f.http.records['Base_Report']?.find(row => row['rowid'] === 'V2')?.['State']).toBe('1')
    expect(document.body.textContent).toContain('报表保存仅部分确认')
    expect(document.body.textContent).toContain(mode === 'delete' ? '目录回读失败' : '版本回读失败')
    expect(document.body.textContent).toContain('隔离夹具回读失败')
  } finally {
    delete f.http.beforeDefinitionRead
    withdraw.mockRestore()
  }
  const reopened = await readPersistedReport(scenario, f.http)
  expect(reopened.info.rows).toHaveLength(1)
  expect(reopened.info.rows[0]?.['version_id']).toBe(previous)
  if (mode === 'delete') expect(reopened.versions.rows).toHaveLength(0)
  else expect(reopened.versions.rows.find(row => row['rowid'] === 'V2')?.['State']).toBe('1')
})

it('reports a zero-dispatch version deletion and independent readback failure', async () => {
  const f = await open()
  await seed(f)
  await rowAction(f, '历史版本', infoRow(f))
  const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
  const dataSet = f.info.dataSet
  if (!versions || !dataSet) throw Error('Missing report views')
  await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
  const version = versions.rows.find(row => row['rowid'] === 'V2')
  if (!version) throw Error('Missing version')
  const submit = dataSet.saveChanges.bind(dataSet)
  let collected = false, readbacks = 0
  const withdraw = vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(options => {
    versions.discardPendingChanges(['V2'])
    collected = true
    return submit(options)
  })
  f.http.beforeDefinitionRead = async table => {
    if (table === 'Base_Report' && collected) {
      readbacks++
      throw Error('隔离夹具回读失败')
    }
  }
  try {
    await rowAction(f, '删除', version, 1)
    await vi.waitFor(() => expect(readbacks).toBe(1))
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.records['Base_Report']).toHaveLength(2)
    expect(document.body.textContent).toContain('没有已确认的报表保存回执')
    expect(document.body.textContent).toContain('版本回读失败')
  } finally {
    delete f.http.beforeDefinitionRead
    withdraw.mockRestore()
  }
  const reopened = await readPersistedReport(scenario, f.http)
  expect(reopened.versions.rows.map(row => row['rowid'])).toEqual(['V1', 'V2'])
})

it.each(['readable', 'confirmed', 'partial'] as const)('AW-03 model binding settles the original receipt and readback (%s)', async mode => {
  const f = await open()
  await seed(f)
  await rowAction(f, '模型', infoRow(f))
  const picker = f.runtime.resolveView(`${scenario}@Base_DataSet@picker`)
  await vi.waitFor(() => expect(picker?.rows).toHaveLength(2))
  const choose = f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick')
  const target = picker?.rows.find(row => row['rowid'] === 'D2')
  if (!choose || !target) throw Error('Missing model picker')
  await choose(target, undefined, undefined, {cancel: false})
  await flushPromises()
  const submit = f.dataSet.saveChanges.bind(f.dataSet)
  if (mode === 'partial') vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(options => {
    f.info.discardPendingChanges(['R1'])
    return submit(options)
  })
  let readbacks = 0
  f.http.beforeDefinitionRead = async table => {
    if (table === 'Base_ReportInfo' && f.http.saves.length > 0) {
      readbacks++
      if (mode !== 'readable') throw Error('隔离夹具回读失败')
    }
  }
  try {
    await f.click('确定')
    const expected = mode === 'partial' ? ['Base_Report'] : ['Base_ReportInfo', 'Base_Report']
    await vi.waitFor(() => expect(f.http.saves.map(save => save.table).sort()).toEqual(expected.sort()))
    await flushPromises()
    expect(f.http.records['Base_ReportInfo']?.[0]?.['version_dataid']).toBe(mode === 'partial' ? 'D1' : 'D2')
    expect(f.http.records['Base_Report']?.find(row => row['rowid'] === 'V1')?.['DataFormID']).toBe('D2')
    if (mode === 'partial') expect(document.body.textContent).toContain('报表保存仅部分确认')
    expect.soft(readbacks).toBe(1)
    if (mode === 'readable') {
      expect.soft(document.body.textContent).not.toContain('隔离夹具回读失败')
      expect.soft(f.wrapper.findAllComponents(RendererDialog).some(dialog => dialog.props('title') === '选择模型')).toBe(false)
    } else expect.soft(document.body.textContent).toContain('隔离夹具回读失败')
    if (mode === 'confirmed') expect.soft(document.body.textContent).toContain('绑定模型已确认')
  } finally {
    delete f.http.beforeDefinitionRead
  }
  const reopened = await readPersistedReport(scenario, f.http)
  expect(reopened.info.rows[0]?.['version_dataid']).toBe(mode === 'partial' ? 'D1' : 'D2')
  expect(reopened.versions.rows.find(row => row['rowid'] === 'V1')?.['DataFormID']).toBe('D2')
})

it('checks output against fresh report, version and model reads without producing a file or changing the catalog', async () => {
  const f = await open()
  await seed(f)
  f.http.records['Base_DataSet'] = [{rowid:'D1',Name:'采购单'}]
  f.http.records['Base_AppSystemList'] = [{rowid:'APP',AppDesc:'本次应用'}]
  const original = infoRow(f)
  const main = {id:'M1',name:'订单',sourceId:'DB',sourceType:'表',sourceName:'orders',businessMain:true,primaryKey:'单号'}
  scope.models.mockResolvedValue([main,{...main,id:'M2',name:'明细',businessMain:false}])
  scope.relations.mockResolvedValue([{sourceRelationId:'R',filterExpression:{toJSON:()=>({field:'fk',operator:'eq',value:'A'})},parentModelId:'M1',childModelId:'M2'}])
  const review = () => rowAction(f,'核对出件来源',original)
  await review()
  await vi.waitFor(()=>expect(f.wrapper.text()).toContain('启用版本 V1，模型 采购单（D1）'))
  expect(f.wrapper.text()).toContain('未执行出件')
  expect(f.wrapper.text()).toContain('所属应用系统 本次应用（APP）')
  expect(scope.models).toHaveBeenCalledWith(expect.objectContaining({dataSpaceId:'D1'}))
  expect(scope.relations).toHaveBeenCalledWith(expect.objectContaining({dataSpaceId:'D1'}))
  expect(f.wrapper.text()).toContain('主表 订单，业务主键 单号，关联明细 明细')
  scope.models.mockResolvedValueOnce([])
  await review()
  expect(f.wrapper.text()).toContain('唯一')
  expect(f.wrapper.text()).not.toContain('业务主键 单号')
  scope.relations.mockImplementationOnce(async()=>{scope.token='app2';return []})
  await review()
  expect(f.wrapper.text()).not.toContain('业务主键 单号')
  f.http.records['Base_AppSystemList'] = [{rowid:'other',AppDesc:'本次应用'}]
  await review()
  expect(f.wrapper.text()).toContain('未读到唯一')
  expect(f.wrapper.text()).not.toContain('模型 采购单（D1）')
  f.http.records['Base_AppSystemList'] = [{rowid:'APP',AppDesc:'本次应用'}]
  f.http.records['Base_DataSet'] = []
  await review()
  expect(f.wrapper.text()).toContain('未读到唯一')
  expect(f.wrapper.text()).not.toContain('模型 采购单（D1）')
  f.http.records['Base_Report']![0]!['DataFormID'] = 'D2'
  await review()
  expect(f.wrapper.text()).toContain('报表头与启用版本不一致')
  f.http.records['Base_ReportInfo']![0]!['version_id'] = 'V2'
  await review()
  expect(f.wrapper.text()).toContain('报表配置已变化')
  expect(infoRow(f)).toBe(original)
  expect(f.http.saves).toEqual([])
  expect(f.http.invocations).toEqual([])
})

it.each(['confirmed','reopen','replaced','stale','revoked','unknown','contradictory'] as const)('checks real business view before report output %s',async mode=>{
  const ds=DataSet.fromJson({scenarioId:'D1',tables:{Order:{
    resourceType:'database-table',resourceId:'orders',modelBinding:{modelId:'M1',modelName:'Order'},
    columns:[{name:'orderId',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}},
  }}})
  const business=ds.getView('Order')!
  business.bindQueryExecutor({executeQuery:async view=>DataViewLocalQuery.readonlyResult({
    view,primaryKey:'orderId',params:{},fields:new Set(['orderId']),rows:[{orderId:'O1'},{orderId:'O2'}],serverTotal:2,guard:()=>undefined,
  })})
  await business.refresh()
  business.setCurrentRow(business.rows[0]!)
  const outputId=crypto.randomUUID()
  const order={business,outputId,rowId:'O1',reportId:'R1',version:'V1',saveType:'upload',savePath:'original/01',
    format:'pdf' as const,assertCurrent:()=>undefined,claim:()=>undefined,receive:()=>undefined}
  const receive=vi.fn()
  let allowed=true
    const model={id:'M1',name:'Order',sourceId:'DB',sourceType:'表',sourceName:'orders',businessMain:true,primaryKey:'orderId'}
    const scopeHash=await sha256(describeReportScope([model],[]).binding)
  const identity=JSON.stringify(['APP','D1','M1','orderId','V1',scopeHash,
    {rowid:'O1',reportid:'R1',saveType:'upload',savePath:`original/01/${outputId}`,format:'pdf',isCrossEnt:false}])
  const reopen=mode==='reopen'||mode==='replaced'
  scope.hash.mockReset().mockResolvedValue((mode==='replaced'?'b':'a').repeat(64))
  scope.send.mockReset().mockImplementation(async request=>{
    request.onTransportAttempt(true)
    if(mode==='unknown')throw Error('offline')
    return {Code:200,Type:mode==='contradictory'?'error':'success',Result:{state:'success',fileName:'O1.pdf',filePath:`tenant/original/01/${outputId}/O1.pdf`}}
  })
  try {
    const f=await open({...order,receive,assertCurrent:()=>{if(!allowed)throw Error('已撤权')},
      ...(reopen?{original:{outputId,identity,tenantId:'T',sha256:'a'.repeat(64)}}:{})})
    await seed(f)
    scope.models.mockResolvedValue([model])
    scope.relations.mockResolvedValue([])
    const review=()=>rowAction(f,'核对出件来源',infoRow(f))
    await review()
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('业务行 O1'))
    if(mode==='stale')business.setCurrentRow(business.rows[1]!)
    if(mode==='revoked')allowed=false
    await f.click(reopen?'复核原成果':'按原业务行出件')
    const expected = {confirmed:'文件摘要已回读',reopen:'原成果摘要一致',unknown:'禁止重发',contradictory:'禁止重发',revoked:'已撤权',stale:'业务行或出件参数已变化',replaced:'原报表文件、目录或内容已变化'}
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain(expected[mode]))
    expect(scope.send,f.wrapper.text()).toHaveBeenCalledTimes(mode==='confirmed'||mode==='unknown'||mode==='contradictory'?1:0)
    if(mode==='unknown'||mode==='contradictory'){
      expect(scope.hash).not.toHaveBeenCalled()
      await review()
      await vi.waitFor(()=>expect(f.wrapper.text()).toContain('业务行 O1'))
      await f.click('按原业务行出件')
      await vi.waitFor(()=>expect(f.wrapper.text()).toContain('不得重复提交'))
      expect(scope.send).toHaveBeenCalledOnce()
    }
    if(mode==='confirmed'||mode==='reopen')expect(receive).toHaveBeenCalledWith({outputId,identity,tenantId:'T',sha256:'a'.repeat(64)})
    else expect(receive).not.toHaveBeenCalled()
  } finally {ds.destroy()}
})
