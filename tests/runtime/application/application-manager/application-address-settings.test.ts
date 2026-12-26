import {expect, it, vi} from 'vitest'
import {RendererButton} from '@spark-appworks/spark-component'
import {bodyText, click, http, open, pageUi, rowButtonFor, session} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it.each([false, 0, '   '])('运行地址 %j 不得当作显式清空或有效路径保存', async value => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const form = view('Base_AppSystemList', 'form')
  form.updateEditingValue('APP-1', 'WebUrl', value)
  await click('保存')
  expect(http.saves).toHaveLength(0)
  expect(bodyText()).toContain('站点运行')
  expect(form.getEditingRow('APP-1')?.['WebUrl']).toBe(value)
})

it('运行地址按校验后的路径写入并回读，保留其他应用的配置', async () => {
  const {wrapper, view} = await open()
  const other = () => http.records['Base_AppSystemList']?.find(row => row['rowid'] === 'APP-2')
  const original = {...other()}
  expect(original['rowid']).toBe('APP-2')
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'WebUrl', '  /new-route  ')
  await click('保存')
  expect(http.saves).toMatchObject([{changed: [{rowid: 'APP-1', WebUrl: '/new-route'}]}])
  expect(other()).toEqual(original)
  expect(bodyText()).not.toContain('编辑应用系统')
})

it.each(['重复回执', '混入删除', '混入新增'])('运行地址%s时不能确认保存或重复写入', async mode => {
  const {wrapper, view, dataSet} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'WebUrl', '/new-route')
  const ds = dataSet()
  const dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    const receipts = result.results[0]?.data?.viewResults
    const receipt = receipts?.[0]
    if (!receipts || !receipt) throw Error('缺少地址回执')
    if (mode === '重复回执') receipts.push({...receipt})
    else if (mode === '混入删除') receipt.deletedCount = 1
    else receipt.createdCount = 1
    return result
  })
  await click('保存')
  expect(bodyText()).toContain('运行地址没有原应用保存回执')
  await click('保存')
  expect(bodyText()).toContain('运行地址没有原应用保存回执')
  expect(http.saves).toHaveLength(1)
})

it.each(['同键重读', '应用键隐藏', '地址被替换', '切换企业'])('目录运行地址拒绝旧触发行，%s', async mode => {
  const {wrapper, view} = await open()
  const table = 'Base_AppSystemList', list = view(table)
  if (mode === '应用键隐藏') {
    http.hiddenFieldsById = {[table]: {'APP-1': ['rowid']}}
    await list.refresh()
    await settle()
  }
  const original = list.rows.find(row => row['AppDesc'] === 'needle description')
  if (!original) throw Error('缺少原应用行')
  const action = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === '应用链接')
  const invoke = action?.props('onClick')
  if (typeof invoke !== 'function') throw Error('缺少应用链接动作')
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
  const tenant = session.enterprise.id
  try {
    if (mode === '同键重读') await list.refresh()
    if (mode === '地址被替换') original['WebUrl'] = '/later'
    if (mode === '切换企业') {
      session.enterprise.id = session.identity.enterpriseId = 'ENT-2'
      session.revision++
    }
    await invoke(original)
    expect(openWindow).not.toHaveBeenCalled()
    expect(pageUi.showMessage).toHaveBeenCalledWith(expect.stringContaining('应用链接不可用'), 'error')
  } finally {
    session.enterprise.id = session.identity.enterpriseId = tenant
    http.hiddenFieldsById = {}
  }
})

it('同步选行后立即打开另一行，目录不重复写回旧定位', async () => {
  const {wrapper, view} = await open()
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
  const list = view('Base_AppSystemList')
  const selection = list.selection
  const apply = selection.setCurrentRow.bind(selection)
  let calls = 0
  // 限制反复回写，避免失败时微任务循环阻塞整个测试进程。
  vi.spyOn(selection, 'setCurrentRow').mockImplementation((row, origin) => {
    if (++calls <= 12) apply(row, origin)
  })
  list.setCurrentRowById('APP-2')
  expect(list.currentRow?.['rowid']).toBe('APP-2')
  rowButtonFor(wrapper, 'needle description', '打开应用').click()
  await settle()
  expect(calls).toBeLessThanOrEqual(3)
  expect(list.currentRow?.['rowid']).toBe('APP-1')
  expect(openWindow).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/apps/APP-1`, '_blank', 'noopener,noreferrer')
})

it('目录运行地址按触发行消费，两企业重开同一应用，切回也不复活旧目录', async () => {
  const tenant = session.enterprise.id
  const first = await open()
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
  const table = 'Base_AppSystemList'
  const shared = http.records[table]?.find(row => row['rowid'] === 'APP-1')
  if (!shared) throw Error('缺少原应用')
  await first.wrapper.findAll('.el-table__body tr')[1]?.trigger('click')
  await settle()
  expect(first.view(table).currentRow?.['rowid']).toBe('APP-2')
  rowButtonFor(first.wrapper, 'needle description', '打开应用').click()
  await settle()
  expect(openWindow).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/apps/APP-1`, '_blank', 'noopener,noreferrer')
  try {
    session.enterprise.id = session.identity.enterpriseId = 'ENT-2'
    session.revision++
    shared['WebUrl'] = '/published'
    rowButtonFor(first.wrapper, 'needle description', '应用链接').click()
    await settle()
    expect(openWindow).toHaveBeenCalledTimes(1)
    const reload = async (attempt: string) => {
      const previous = first.view(table)
      await first.router.replace({query: {attempt}})
      await settle()
      await vi.waitFor(() => expect(first.view(table) !== previous).toBe(true))
      await settle()
    }
    await reload('2')
    rowButtonFor(first.wrapper, 'needle description', '应用链接').click()
    await settle()
    expect(openWindow).toHaveBeenCalledTimes(2)
    expect(openWindow).toHaveBeenLastCalledWith(`${window.location.origin}/published`, '_blank', 'noopener,noreferrer')
    session.enterprise.id = session.identity.enterpriseId = tenant
    session.revision++
    rowButtonFor(first.wrapper, 'needle description', '打开应用').click()
    await settle()
    expect(openWindow).toHaveBeenCalledTimes(2)
    await reload('3')
    rowButtonFor(first.wrapper, 'needle description', '打开应用').click()
    await settle()
    expect(openWindow).toHaveBeenCalledTimes(3)
    expect(openWindow).toHaveBeenLastCalledWith(`${window.location.origin}/published`, '_blank', 'noopener,noreferrer')
  } finally {
    session.enterprise.id = session.identity.enterpriseId = tenant
    session.revision++
  }
})

it('opens application links through the standard link opener instead of a page-owned window.open', async () => {
  const {wrapper, view} = await open()
  http.records['Base_AppSystemList']![0]!['WebUrl'] = 'https://external.example/path?app=1#home'
  await view('Base_AppSystemList').refresh(); await settle()
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(window)
  rowButtonFor(wrapper, 'needle description', '应用链接').click(); await settle()
  expect(document.querySelector('.r-link-opener')).not.toBeNull()
  expect(openWindow).toHaveBeenCalledWith('https://external.example/path?app=1#home', '_blank', 'noopener,noreferrer')
  expect(pageUi.showMessage).toHaveBeenCalledWith('已请求打开应用链接；浏览器打开状态无法确认。', 'info')
})
