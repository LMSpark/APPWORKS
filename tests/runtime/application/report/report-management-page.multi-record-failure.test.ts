import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {getSparkNodeChildren} from '@spark-appworks/spark-data'
import {FieldText, FieldTextarea, RendererButton, RendererDialog, RendererTable} from '@spark-appworks/spark-component'
import {readPersistedReport} from './report.fixture'
import {installReportPageLifecycle, state, scenario, open, seed, rowAction, infoRow, confirmBox} from './report-management-page.fixtures'
import type {PageRuntime} from '@spark-appworks/spark-project-model'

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

describe('报表多记录修改的失败收敛', () => {
  it('keeps delete drafts out of receipt recovery when transport preparation rejects both models', async () => {
    const f = await open()
    await seed(f)
    const remove = f.http.interceptors.request.use({onRequest: config => {
      if (config.url.endsWith('/BatchTableOperateRequestByCRUD')) throw new Error('formal report request preparation rejected')
      return config
    }})
    try {
      await rowAction(f, '删除', infoRow(f))
      await confirmBox(true)
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('formal report request preparation rejected'))

      expect(f.http.saves).toHaveLength(0)
      expect(f.dataSet.saveJournal.views.map(item => [item.tableName, item.state])).toEqual([
        ['Base_ReportInfo', 'not-applied'], ['Base_Report', 'not-applied'],
      ])
      expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '核验原保存结果')).toBe(false)
      const reopened = await readPersistedReport(scenario, f.http)
      expect(reopened.info.rows.map(row => row['rowid'])).toEqual(['R1'])
      expect(reopened.versions.rows.map(row => row['rowid'])).toEqual(['V1', 'V2'])
      expect(f.http.saves).toHaveLength(0)
    } finally {remove()}
  })

  it('行操作绑定报表目录的正式完整视图键', async () => {
    const f = await open()
    await seed(f)
    const actions = getSparkNodeChildren(f.wrapper.getComponent(RendererTable).props('actions')?.children)
    expect(actions.map(item => item.props?.['label'])).toEqual(['编辑', '删除', '历史版本', '模型', '核对出件来源'])
    for (const action of actions) {
      expect(typeof action.props?.['dataViewKey']).toBe('string')
      expect(action.props?.['dataViewKey']).toBe(`${scenario}@Base_ReportInfo@default`)
    }
  })

  it('规则驱动的编辑表单只保存原报表及重新映射的应用名称', async () => {
    const f = await open()
    await seed(f)
    f.http.records['Base_ReportInfo']![0]!['modname'] = '旧名称'
    await f.info.refresh()
    await rowAction(f, '编辑', infoRow(f))
    const field = f.wrapper.findAllComponents(FieldTextarea).find(item => item.props('field') === 'RptDesc')
    if (!field) throw new Error('报表编辑规则未渲染描述字段')
    await field.get('textarea').setValue('更新后的描述')
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid: 'R1', RptDesc: '更新后的描述', modname: '应用'})])
  })

  it('删除回执中断后保留原删除捕获，即使独立重开已读不到目录与版本', async () => {
    const f = await open()
    await seed(f)
    f.http.failAfterWrite = true
    f.http.beforeSave = vi.fn()
    await rowAction(f, '删除', infoRow(f))
    await confirmBox(true)
    await vi.waitFor(() => expect(document.body.textContent).toContain('核验原保存结果'))
    expect(f.http.saves).toHaveLength(2)
    expect(f.instance.isDirty).toBe(true)
    expect(state.preserveRuntime?.()).toBe(true)
    state.setReloadBlocked?.(true)
    await flushPromises()
    expect(f.wrapper.text()).toContain('当前仍显示原报表')
    const switchButton = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '切换到当前导航')
    expect(switchButton?.props('disabled')).toBe(true)
    const verifyButton = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '核验原保存结果')
    expect(verifyButton?.props('disabled')).toBe(false)
    await f.click('新增')
    expect(f.info.dirtyTracking.hasPendingChanges()).toBe(true)
    await f.click('核验原保存结果')
    expect(f.wrapper.text()).toContain('仍缺少原请求终态')
    expect(f.instance.isDirty).toBe(true)
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.info.dirtyTracking.pendingDeleteIds).toEqual(new Set(['R1']))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    expect(versions.hasUnconfirmedSave).toBe(true)
    expect(versions.dirtyTracking.pendingDeleteIds).toEqual(new Set(['V1', 'V2']))
    const persisted = await readPersistedReport(scenario, f.http)
    expect(f.http.beforeSave).toHaveBeenCalledOnce()
    expect(f.http.saves).toHaveLength(2)
    expect(persisted.info).toMatchObject({rows: [], total: 0})
    expect(persisted.versions).toMatchObject({rows: [], total: 0})
  })

  it.each(['报表头', '历史版本'] as const)('%s标准编辑在匹配行可读后仍待核验', async source => {
    const f = await open()
    await seed(f)
    f.http.failAfterWrite = true
    let view = f.info
    if (source === '报表头') {
      await rowAction(f, '编辑', infoRow(f))
      const field = f.wrapper.findAllComponents(FieldTextarea).find(item => item.props('field') === 'RptDesc')
      if (!field) throw new Error('缺少报表描述')
      await field.get('textarea').setValue('报表描述已修改')
    } else {
      await rowAction(f, '历史版本', infoRow(f))
      const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
      if (!versions) throw new Error('缺少版本视图')
      view = versions
      await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
      const original = versions.rows.find(row => row['rowid'] === 'V2')
      if (!original) throw new Error('缺少原版本')
      await rowAction(f, '编辑', original, 1)
      const editor = f.wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '编辑版本')
      if (!editor) throw new Error('缺少版本编辑表单')
      await editor.getComponent(FieldText).get('input').setValue('版本名称已修改')
    }
    await f.click('确定')
    await vi.waitFor(() => expect(view.hasUnconfirmedSave).toBe(true))
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('仍缺少原请求终态')
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(f.http.saves).toHaveLength(1)
    const reopened = await readPersistedReport(scenario, f.http)
    if (source === '报表头') {
      expect(reopened.info.rows).toMatchObject([{rowid: 'R1', RptDesc: '报表描述已修改'}])
    } else {
      expect(reopened.versions.rows).toContainEqual(expect.objectContaining({rowid: 'V2', Version: '版本名称已修改'}))
    }
  })

  it('删除只核原键，原回执待定时不刷新目录', async () => {
    const f = await open()
    await seed(f)
    f.http.failAfterWrite = true
    f.http.beforeSave = vi.fn()
    await rowAction(f, '删除', infoRow(f))
    await confirmBox(true)
    await vi.waitFor(() => expect(document.body.textContent).toContain('核验原保存结果'))
    const dataSet = f.info.dataSet
    if (!dataSet) throw new Error('Missing original report DataSet')
    const before = dataSet.saveJournal.batchId
    const readsBefore = f.http.reads.length
    await f.click('核验原保存结果')
    expect(f.wrapper.text()).toContain('仍缺少原请求终态')
    expect(dataSet.saveJournal).toMatchObject({batchId: before, completed: false})
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.http.beforeSave).toHaveBeenCalledOnce()
    expect(f.http.saves).toHaveLength(2)
    const reads = f.http.reads.slice(readsBefore)
    expect(reads).toHaveLength(2)
    expect(reads).toEqual(expect.arrayContaining([
      expect.objectContaining({table: 'Base_ReportInfo', data: expect.objectContaining({Table: [
        expect.objectContaining({Filter: expect.objectContaining({Field: 'rowid', ValueFun: {Type: 'GetConstValue', Value: ['R1']}})}),
      ]})}),
      expect.objectContaining({table: 'Base_Report', data: expect.objectContaining({Table: [
        expect.objectContaining({Filter: expect.objectContaining({Field: 'rowid',
          ValueFun: {Type: 'GetConstValue', Value: expect.arrayContaining(['V1', 'V2'])}})}),
      ]})}),
    ]))
    const reopened = await readPersistedReport(scenario, f.http)
    expect(reopened.info.rows).toHaveLength(0)
    expect(reopened.versions.rows).toHaveLength(0)
  })


  it('AW-03 ordinary report delete separates a confirmed receipt and readback failure', async () => {
    const f = await open()
    await seed(f)
    f.http.beforeSave = vi.fn()
    let directoryReads = 0
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Base_ReportInfo') {
        if (!f.http.saves.length) return
        directoryReads++
        throw new Error('报表目录来源暂不可用')
      }
    }
    try {
      await rowAction(f, '删除', infoRow(f))
      await confirmBox(true)
      await vi.waitFor(() => expect(directoryReads).toBe(1))
      await vi.waitFor(() => expect(f.info.loadingError?.message).toContain('报表目录来源暂不可用'))
      expect(f.info.dataSet?.saveJournal).toMatchObject({completed: true})
      expect(f.info.hasUnconfirmedSave).toBe(false)
      expect(f.http.beforeSave).toHaveBeenCalledOnce()
      expect(f.http.saves).toHaveLength(2)
    } finally {delete f.http.beforeDefinitionRead}
    const reopened = await readPersistedReport(scenario, f.http)
    expect(reopened.info.rows).toHaveLength(0)
    expect(reopened.versions.rows).toHaveLength(0)
    expect(document.body.textContent).toContain('删除成功')
    expect(f.wrapper.text()).toContain('目录回读失败')
    expect(f.wrapper.text()).toContain('重读删除结果')
    await f.click('重读删除结果')
    expect(f.wrapper.text()).not.toContain('重读删除结果')
    expect(f.http.saves).toHaveLength(2)
  })


  it.each(['原报表','筛选外报表','原版本','改挂版本','新关联版本'] as const)('整份删除回执已确认但仍有%s时只重读原目标', async mode => {
    const f = await open()
    await seed(f)
    if (mode === '筛选外报表') {
      await f.info.executeFilter({field:'RptName',operator:'eq',value:'报表一'})
    }
    const previous = new Set(document.querySelectorAll('.el-message'))
    const notices = () => Array.from(document.querySelectorAll('.el-message')).filter(element => !previous.has(element))
      .map(element => element.textContent).join(' ')
    const header = {...f.http.records['Base_ReportInfo']![0]!}
    const version = {...f.http.records['Base_Report']![1]!}
    f.http.beforeDefinitionRead = async table => {
      if (f.http.saves.length !== 2) return
      if (table === 'Base_ReportInfo' && (mode === '原报表' || mode === '筛选外报表')) {
        f.http.records[table] = [{...header, RptName:mode === '原报表' ? '报表一' : '改名后'}]
      }
      if (table === 'Base_Report' && mode.endsWith('版本')) {
        f.http.records[table] = [{...version, rowid:mode === '新关联版本' ? 'V3' : 'V2', RptID:mode === '改挂版本' ? 'R2' : 'R1'}]
      }
    }
    try {
      await rowAction(f,'删除',infoRow(f))
      await confirmBox(true)
      await flushPromises()
      expect(f.http.saves).toHaveLength(2)
      expect(f.wrapper.text()).toContain(mode.endsWith('版本') ? '版本仍可见' : '原报表仍可见')
      expect(notices()).not.toContain('删除成功')
      expect(f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '新增')?.props('disabled')).toBe(true)
      if (mode === '筛选外报表') {
        expect(f.info.rows).toHaveLength(0)
        expect(f.info.filterExpression).toMatchObject({field:'RptName',value:'报表一'})
      }
      await f.click('重读删除结果')
      expect(f.wrapper.text()).toContain('重读删除结果')
      delete f.http.beforeDefinitionRead
      f.http.records['Base_ReportInfo'] = []
      f.http.records['Base_Report'] = []
      await f.click('重读删除结果')
      await vi.waitFor(() => expect(f.wrapper.text()).not.toContain('重读删除结果'))
      expect(notices()).toContain('原报表和版本已从当前查询范围移除')
      expect(f.http.saves).toHaveLength(2)
    } finally {delete f.http.beforeDefinitionRead}
  })

  it('requires a receipt for the exact report deletion after all drafts are withdrawn', async () => {
    const f=await open()
    await seed(f)
    const dataSet=f.info.dataSet
    if(!dataSet)throw Error('Missing report DataSet')
    const save=dataSet.saveChanges.bind(dataSet)
    const withdraw=vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(options=>{
      for(const target of options?.views??[])dataSet.getView(target.tableName,target.viewId)?.discardPendingChanges(target.ids)
      return save(options)
    })
    try{
      await rowAction(f,'删除',infoRow(f));await confirmBox(true);await flushPromises()
      expect(withdraw).toHaveBeenCalledOnce()
      expect(f.http.saves).toHaveLength(0)
      expect(f.http.records['Base_ReportInfo']).toHaveLength(1)
      expect(f.http.records['Base_Report']).toHaveLength(2)
      expect(f.wrapper.text()).toContain('没有已确认的报表保存回执')
      expect(document.body.textContent).not.toContain('删除成功')
    }finally{withdraw.mockRestore()}
  })

  it('requires a receipt for the exact report activation when only its versions were saved', async () => {
    const f=await open()
    await seed(f)
    await rowAction(f,'历史版本',infoRow(f))
    const versions=f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
    const dataSet=f.info.dataSet
    if(!versions||!dataSet)throw Error('Missing report views')
    await vi.waitFor(()=>expect(versions.rows).toHaveLength(2))
    const version=versions.rows.find(row=>row['rowid']==='V2')
    if(!version)throw Error('Missing version')
    const previous=f.http.records['Base_ReportInfo']?.[0]?.['version_id']
    const save=dataSet.saveChanges.bind(dataSet)
    const withdraw=vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(options=>{
      const target=options?.views?.find(item=>item.tableName===f.info.tableName)
      if(target)f.info.discardPendingChanges(target.ids)
      return save(options)
    })
    try{
      await rowAction(f,'启动',version,1);await flushPromises()
      expect(withdraw).toHaveBeenCalledOnce()
      expect(f.http.saves).toHaveLength(1)
      expect(f.http.records['Base_ReportInfo']?.[0]?.['version_id']).toBe(previous)
      expect(f.http.records['Base_Report']?.find(row=>row['rowid']==='V2')?.['State']).toBe('1')
      expect(document.body.textContent).toContain('报表保存仅部分确认')
      expect(document.body.textContent).not.toContain('已启动版本')
    }finally{withdraw.mockRestore()}
  })


  it.each(['both','one'] as const)('keeps unchanged report model targets out of the original write (%s)', async scope => {
    const f=await open()
    await seed(f)
    const head=f.http.records['Base_ReportInfo']?.[0]
    if(!head)throw Error('Missing report')
    if(scope==='one'){head['version_dataid']='D2';await f.info.refresh()}
    await rowAction(f,'模型',infoRow(f))
    const picker=f.runtime.resolveView(`${scenario}@Base_DataSet@picker`)
    if(!picker)throw Error('Missing model picker')
    await vi.waitFor(()=>expect(picker.rows).toHaveLength(2))
    const choose=f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick')
    const target=picker.rows.find(row=>row['rowid']==='D1')
    if(!choose||!target)throw Error('Missing original model')
    await choose(target,undefined,undefined,{cancel:false})
    await flushPromises()
    await f.click('确定')
    if(scope==='both'){
      expect(document.body.textContent).toContain('当前报表已绑定该模型，无需修改')
      expect(f.http.saves).toHaveLength(0)
    }else{
      expect(f.http.saves).toHaveLength(1)
      expect(f.http.records['Base_ReportInfo']?.[0]?.['version_dataid']).toBe('D1')
      expect(f.http.records['Base_Report']?.find(row=>row['rowid']==='V1')?.['DataFormID']).toBe('D1')
    }
  })

  it('does not claim the already active version was saved again', async () => {
    const f=await open()
    await seed(f)
    await rowAction(f,'历史版本',infoRow(f))
    const view=f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
    if(!view)throw Error('Missing report versions')
    await vi.waitFor(()=>expect(view.rows).toHaveLength(2))
    const active=view.rows.find(row=>row['rowid']==='V1')
    if(!active)throw Error('Missing active version')
    await rowAction(f,'启动',active,1)
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('当前版本已启动，无需修改')
  })

  it('删除在写入前被拒绝时撤销本地删除并刷新，可再次删除', async () => {
    const f = await open()
    await seed(f)
    f.http.rejectNextSave = true
    await rowAction(f, '删除', infoRow(f))
    await confirmBox(true)
    await vi.waitFor(() => expect(document.body.textContent).toContain('已撤销原捕获中明确未生效的本地修改'))
    expect(f.instance.isDirty).toBe(false)
    expect(f.info.rows).toHaveLength(1)
    expect(f.http.records['Base_Report']).toHaveLength(2)
    await rowAction(f, '删除', infoRow(f))
    await confirmBox(true)
    await vi.waitFor(() => expect(document.body.textContent).toContain('删除成功'))
    expect(f.http.records['Base_ReportInfo']).toHaveLength(0)
    expect(f.http.records['Base_Report']).toHaveLength(0)
  })

  it.each(['refreshed', 'partial'] as const)('拒绝使用失效报表或不完整版本删除 (%s)', async mode => {
    const f = await open()
    await seed(f)
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    const paging = mode === 'partial' ? vi.spyOn(versions, 'nextPageAvailable', 'get').mockReturnValue(true) : undefined
    try {
      await rowAction(f, '删除', infoRow(f))
      if (mode === 'refreshed') {await f.info.refresh(); await confirmBox(true)}
      await vi.waitFor(() => expect(document.body.textContent).toContain(
        mode === 'refreshed' ? '原查询身份或行已变化' : '报表版本未完整读取'))
      expect(f.http.saves).toHaveLength(0)
      expect(f.info.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(versions.dirtyTracking.hasPendingChanges()).toBe(false)
    } finally {paging?.mockRestore()}
  })

  it('取消删除确认不提交', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '删除', infoRow(f))
    await confirmBox(false)
    expect(f.http.saves).toHaveLength(0)
    expect(f.instance.isDirty).toBe(false)
    expect(state.preserveRuntime?.()).toBe(false)
  })

  it.each(['confirmed', 'mismatch'] as const)('新增版本核对启用版本配置 (%s)', async mode => {
    const f = await open()
    await seed(f)
    f.http.records['Base_Report']![0]!['isMerg'] = '1'
    f.http.records['Base_Report']![0]!['isDashboards'] = '1'
    if (mode === 'mismatch') {
      f.http.records['Base_ReportInfo']![0]!['version_id'] = 'V2'
      await f.info.refresh()
    }
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const dialog = [...document.querySelectorAll('.el-dialog')].find(item => item.textContent?.includes('报表历史版本'))
    const add = [...dialog?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '新增')
    if (!add) throw new Error('缺少新增版本入口')
    add.click()
    await flushPromises()
    if (mode === 'confirmed') {
      const id = [...versions.dirtyTracking.pendingCreateIds][0]
      if (id === undefined) throw new Error('缺少新版本草稿')
      expect(versions.getEditingRow(id)).toMatchObject({RptID: 'R1', State: '0', isMerg: '1', isDashboards: '1'})
    } else {
      expect(dialog?.textContent).toContain('报表头与启用版本不一致')
      expect(versions.dirtyTracking.hasPendingChanges()).toBe(false)
    }
    expect(f.http.saves).toHaveLength(0)
  })

  it('版本规则表单校验名称并只保存原版本行', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const original = versions.rows.find(row => row['rowid'] === 'V2')
    if (!original) throw new Error('缺少原版本')
    await rowAction(f, '编辑', original, 1)
    const editor = f.wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '编辑版本')
    if (!editor) throw new Error('缺少版本编辑表单')
    const input = editor.getComponent(FieldText).get('input')
    await input.setValue('')
    await f.click('确定')
    expect(document.body.textContent).toContain('请填写版本名称')
    expect(f.http.saves).toHaveLength(0)
    await input.setValue('修订版')
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.changed).toEqual([expect.objectContaining({rowid: 'V2', Version: '修订版'})])
  })

  it('历史版本刷新后拒绝编辑或删除同主键旧行', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const stale = versions.rows.find(row => row['rowid'] === 'V2')
    if (!stale) throw new Error('缺少原版本')
    await versions.refresh()
    await rowAction(f, '编辑', stale, 1)
    expect(f.wrapper.findAllComponents(RendererDialog).some(dialog => dialog.props('title') === '编辑版本')).toBe(false)
    await rowAction(f, '删除', stale, 1)
    expect(document.body.textContent).toContain('缺少唯一原查询行')
    expect(f.http.saves).toHaveLength(0)
    expect(versions.dirtyTracking.hasPendingChanges()).toBe(false)
  })


  it.each(['启动', '删除'])('AW-03 ordinary report version %s separates confirmation and readback', async action => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
    if (!versions) throw new Error('缺少版本视图')
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const version = versions.rows.find(row => row['rowid'] === 'V2')
    if (!version) throw new Error('缺少版本二')
    f.http.beforeSave = vi.fn()
    let versionReads = 0
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Base_Report') {
        versionReads++
        throw new Error('报表版本来源暂不可用')
      }
    }
    try {
      await rowAction(f, action, version, 1)
      await vi.waitFor(() => expect(document.body.textContent).toContain('报表版本来源暂不可用'))
      expect(versionReads).toBe(1)
      expect(f.info.dataSet?.saveJournal).toMatchObject({completed: true})
      expect(versions.hasUnconfirmedSave).toBe(false)
      expect(f.http.beforeSave).toHaveBeenCalledOnce()
    } finally {delete f.http.beforeDefinitionRead}
    const reopened = await readPersistedReport(scenario, f.http)
    if (action === '启动') {
      expect(reopened.info.rows).toMatchObject([{rowid: 'R1', version_id: 'V2'}])
      expect(reopened.versions.rows.find(row => row['rowid'] === 'V2')?.['State']).toBe('1')
    } else {
      expect(reopened.versions.rows.map(row => row['rowid'])).toEqual(['V1'])
    }
    expect(document.body.textContent).toContain('版本回读失败')
    expect(document.body.textContent).toMatch(action === '启动' ? /已启动版本|启动版本已确认/ : /删除成功|删除版本已确认/)
  })

  it('启动版本被拒绝时撤销两表本地修改，未知回执须在目录核验', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const dialog = () => {
      const found = Array.from(document.querySelectorAll<HTMLElement>('.el-dialog')).find(item => item.textContent?.includes('报表历史版本'))
      if (!found) throw new Error('版本窗缺失')
      return found
    }
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)
    if (!versions) throw new Error('缺少版本视图')
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const second = () => {
      const found = versions.rows.find(row => row['rowid'] === 'V2')
      if (!found) throw new Error('缺少版本二')
      return found
    }
    await rowAction(f, '启动', {...second()}, 1)
    expect(f.http.saves).toHaveLength(0)
    expect(versions.hasEditingChanges()).toBe(false)
    expect(f.info.hasEditingChanges()).toBe(false)
    const originalAccess = versions.fieldAccess.bind(versions)
    const restricted = vi.spyOn(versions, 'fieldAccess').mockImplementation((row, field) => {
      const access = originalAccess(row, field)
      return row?.['rowid'] === 'V1' && field === 'State' ? {...access, read: 'invisible'} : access
    })
    try {
      await rowAction(f, '启动', second(), 1)
      expect(f.http.saves).toHaveLength(0)
      expect(versions.hasEditingChanges()).toBe(false)
      expect(f.info.hasEditingChanges()).toBe(false)
    } finally {restricted.mockRestore()}
    f.http.rejectNextSave = true
    await rowAction(f, '启动', second(), 1)
    await vi.waitFor(() => expect(dialog().textContent).toContain('已撤销原捕获中明确未生效的本地修改'))
    expect(versions.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.info.hasEditingChanges()).toBe(false)
    expect(f.info.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.http.records['Base_ReportInfo']?.[0]?.['version_id']).toBe('V1')

    f.http.failAfterWrite = true
    await rowAction(f, '启动', second(), 1)
    await vi.waitFor(() => expect(dialog().textContent).toContain('结果未确认'))
    const saves = f.http.saves.length
    await rowAction(f, '删除', second(), 1)
    expect(f.http.saves).toHaveLength(saves)
    expect(dialog().textContent).toContain('结果未确认')
    const close = f.wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '报表历史版本')
    if (!close) throw new Error('版本窗组件缺失')
    close.vm.$emit('update:model-value', false)
    await flushPromises()
    expect(document.body.textContent).toContain('结果未确认')
    f.info.updateEditingValue('R1', 'RptDesc', '稍后补充的说明')
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('仍缺少原请求终态')
    expect(f.instance.isDirty).toBe(true)
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(versions.hasUnconfirmedSave).toBe(true)
    expect(f.info.getEditingPatch('R1')).toMatchObject({RptDesc: '稍后补充的说明'})
    const persisted = await readPersistedReport(scenario, f.http)
    expect(f.http.saves).toHaveLength(saves)
    expect(persisted.info.rows).toMatchObject([{rowid: 'R1', version_id: 'V2', RptDesc: ''}])
    expect(persisted.versions.rows.find(row => row['rowid'] === 'V2')?.['State']).toBe('1')
    expect(persisted.versions.rows.find(row => row['rowid'] === 'V1')?.['State']).toBe('0')
  })
  it.each(['version', 'picker'] as const)('拒绝使用失效版本或候选绑定模型 (%s)', async changed => {
    const f = await open()
    await seed(f)
    await rowAction(f, '模型', infoRow(f))
    const picker = f.runtime.resolveView(`${scenario}@Base_DataSet@picker`)!
    await vi.waitFor(() => expect(picker.rows).toHaveLength(2))
    const choose = f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick') as ((row: Record<string, unknown>) => void) | undefined
    const target = picker.rows.find(row => row['rowid'] === 'D2')
    if (!choose || !target) throw new Error('模型选择入口缺失')
    choose(target)
    await flushPromises()
    if (changed === 'version') {
      f.http.records['Base_ReportInfo']![0]!['version_id'] = 'V2'
      await f.info.refresh()
    } else await picker.refresh()
    await f.click('确定')
    expect(document.body.textContent).toContain('原查询身份或行已变化')
    expect(f.http.saves).toHaveLength(0)
    expect(f.info.hasEditingChanges()).toBe(false)
    expect(f.report.hasEditingChanges()).toBe(false)
  })

  it('绑定模型被拒绝时撤销两表修改，回执中断后关窗核验不重发', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '模型', infoRow(f))
    const picker = f.runtime.resolveView(`${scenario}@Base_DataSet@picker`)
    if (!picker) throw new Error('缺少模型候选视图')
    await vi.waitFor(() => expect(picker.rows).toHaveLength(2))
    const table = f.wrapper.findAllComponents(RendererTable).at(1)
    const choose = table?.props('onRowClick') as ((row: Record<string, unknown>) => void) | undefined
    const target = picker.rows.find(row => row['rowid'] === 'D2')
    if (!choose || !target) throw new Error('模型选择入口缺失')
    choose(target)
    await flushPromises()
    f.http.rejectNextSave = true
    await f.click('确定')
    await vi.waitFor(() => expect(document.body.textContent).toContain('已撤销原捕获中明确未生效的本地修改'))
    expect(f.info.hasEditingChanges()).toBe(false)
    expect(f.report.hasEditingChanges()).toBe(false)
    expect(f.info.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.report.dirtyTracking.hasPendingChanges()).toBe(false)

    await f.click('取消')
    await rowAction(f, '模型', infoRow(f))
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick')).toBeTypeOf('function'))
    const reopened = f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick')
    const current = picker.rows.find(row => row['rowid'] === 'D2')
    if (!reopened || !current) throw new Error('重新打开后缺少正式模型候选')
    choose(current)
    await flushPromises()
    expect(document.body.textContent).not.toContain('已选择：')
    await reopened(current, undefined, undefined, {cancel: false})
    await flushPromises()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(document.body.textContent).toContain('结果未确认'))
    const saves = f.http.saves.length
    await f.click('确定')
    expect(f.http.saves).toHaveLength(saves)
    await f.click('取消')
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('仍缺少原请求终态')
    expect(f.instance.isDirty).toBe(true)
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    const persisted = await readPersistedReport(scenario, f.http)
    expect(f.http.saves).toHaveLength(saves)
    expect(persisted.info.rows).toMatchObject([{rowid: 'R1', version_dataid: 'D2'}])
    expect(persisted.versions.rows.find(row => row['rowid'] === 'V1')?.['DataFormID']).toBe('D2')
  })

  it('模型对话框派发后直接核验仍保留原待定批次及同一行后续编辑', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '模型', infoRow(f))
    const picker = f.runtime.resolveView(`${scenario}@Base_DataSet@picker`)
    if (!picker) throw new Error('缺少模型候选视图')
    await vi.waitFor(() => expect(picker.rows).toHaveLength(2))
    const choose = f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick') as
      ((row: Record<string, unknown>) => void) | undefined
    const target = picker.rows.find(row => row['rowid'] === 'D2')
    if (!choose || !target) throw new Error('模型选择入口缺失')
    choose(target)
    await flushPromises()
    let entered = false, release: (() => void) | undefined
    const gate = new Promise<void>(resolve => {release = resolve})
    f.http.beforeSave = async () => {entered = true; await gate}
    const saveChanges = f.dataSet.saveChanges.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveChanges').mockImplementation(async options => {
      try {
        return await saveChanges(options)
      } catch (cause) {
        if (f.info.hasUnconfirmedSave || f.report.hasUnconfirmedSave) await f.dataSet.verifySaveJournal()
        throw cause
      }
    })
    f.http.failAfterWrite = true
    try {
      await f.click('确定')
      await vi.waitFor(() => expect(entered).toBe(true))
      f.info.updateEditingValue('R1', 'RptDesc', '保存后补充的说明')
      release?.()
      await vi.waitFor(() => expect(document.body.textContent).toContain('绑定模型失败'))
      expect(f.info.hasUnconfirmedSave).toBe(true)
      expect(f.report.hasUnconfirmedSave).toBe(true)
      expect(f.info.getEditingPatch('R1')).toMatchObject({RptDesc: '保存后补充的说明'})
      expect(f.http.saves).toHaveLength(2)
      const persisted = await readPersistedReport(scenario, f.http)
      expect(persisted.info.rows).toMatchObject([{rowid: 'R1', version_dataid: 'D2', RptDesc: ''}])
      expect(persisted.versions.rows.find(row => row['rowid'] === 'V1')?.['DataFormID']).toBe('D2')
    } finally {release?.()}
  })
})

describe('报表删除范围', () => {
  it.each(['新增', '减少', '同数换键', '查询替换', '切换导航', '总数未知', '截断'])('确认期间%s不提交', async mode => {
    const f = await open()
    await seed(f)
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    const rows = f.http.records['Base_Report']!
    await rowAction(f, '删除', infoRow(f))
    const original = {...rows[1], rowid: 'V3'}
    if (mode === '新增') rows.push(original)
    if (mode === '减少') rows.pop()
    if (mode === '同数换键') rows[1] = original
    if (mode === '查询替换') await versions.refresh()
    if (mode === '切换导航') state.setReloadBlocked?.(true)
    const spy = mode === '总数未知' ? vi.spyOn(versions, 'countReported', 'get').mockReturnValue(false)
      : mode === '截断' ? vi.spyOn(versions, 'nextPageAvailable', 'get').mockReturnValue(true) : undefined
    try {
      await confirmBox(true)
      await flushPromises()
      expect(f.http.saves).toHaveLength(0)
      expect(f.info.rows).toHaveLength(1)
      expect(f.instance.isDirty).toBe(false)
      expect(f.wrapper.text()).toMatch(/版本范围已变化|原正式查询结果已失效|未完整读取|原报表已失效/)
    } finally {spy?.mockRestore()}
  })

  it.each(['版本未标记', '报表未标记', '标记后切换', '标记被撤销', '版本归属改变'])('本地%s时不派发部分删除', async mode => {
    const f = await open()
    await seed(f)
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    const target = mode === '报表未标记' ? f.info : versions
    const remove = target.removeRow.bind(target)
    const spy = vi.spyOn(target, 'removeRow').mockImplementationOnce(async id => {
      if (mode === '版本未标记' || mode === '报表未标记') return false
      const result = await remove(id)
      if (mode === '标记后切换') state.setReloadBlocked?.(true)
      else if (mode === '版本归属改变') versions.rows.find(row => row['rowid'] !== id)!['RptID'] = 'R2'
      else versions.discardPendingChanges([id])
      return result
    })
    try {
      await rowAction(f, '删除', infoRow(f))
      await confirmBox(true)
      expect(spy).toHaveBeenCalled()
      expect(f.http.saves).toHaveLength(0)
      expect(f.info.rows).toHaveLength(1)
      expect(versions.rows).toHaveLength(2)
      expect(f.instance.isDirty).toBe(false)
      expect(f.wrapper.text()).toMatch(/未完整标记|原报表已失效|原正式字段已变化/)
    } finally {spy.mockRestore()}
  })

  it.each(['额外筛选','非标量版本引用'])('拒绝按局部或无效的版本集合删除整份报表（%s）', async mode => {
    const f = await open()
    await seed(f)
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    if (mode === '额外筛选') versions.filterExpression = {field:'rowid',operator:'eq',value:'V1'}
    else {
      f.http.records['Base_ReportInfo']![0]!['version_id'] = ['V1']
      await f.info.refresh()
    }
    await rowAction(f, '删除', infoRow(f))
    if (document.querySelector('.el-message-box__btns')) await confirmBox(true)
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.records['Base_Report']).toHaveLength(2)
    expect(f.wrapper.text()).toContain(mode === '额外筛选' ? '报表版本未完整读取' : '核对原引用')
  })

  it('无版本且未启用时只删除确认的同名报表', async () => {
    const f = await open()
    await seed(f)
    f.http.records['Base_ReportInfo']!.push({rowid:'R2', RptName:'报表一', version_id:'', version_dataid:''})
    await f.info.refresh()
    await rowAction(f, '删除', f.info.rows.find(row => row['rowid'] === 'R2')!)
    const prompt = document.body.textContent
    await confirmBox(true)
    expect(prompt).toContain('报表编号 R2')
    expect(prompt).toContain('0 个版本')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.records['Base_ReportInfo']).toMatchObject([{rowid:'R1'}])
    expect(f.http.records['Base_Report']).toHaveLength(2)
  })

  it('报表头引用的版本未读到时不允许删除', async () => {
    const f = await open()
    await seed(f)
    f.http.records['Base_Report'] = []
    await rowAction(f, '删除', infoRow(f))
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('未读到启用版本')
  })

  it.each(['报表改名','切换启用版本','更换应用','目录消失','删除撤权'])('整表删除确认期间%s时不提交', async mode => {
    const f = await open()
    await seed(f)
    await rowAction(f, '删除', infoRow(f))
    const head = f.http.records['Base_ReportInfo']![0]!
    if (mode === '报表改名') head['RptName'] = '已改名'
    if (mode === '更换应用') head['modid'] = 'OTHER'
    if (mode === '删除撤权') f.http.denyDelete.add('Base_ReportInfo')
    if (mode === '目录消失') f.http.records['Base_ReportInfo'] = []
    if (mode === '切换启用版本') {
      head['version_id'] = 'V2'
      head['version_dataid'] = 'D2'
      for (const version of f.http.records['Base_Report']!) version['State'] = version['rowid'] === 'V2' ? '1' : '0'
    }
    await confirmBox(true)
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.records['Base_Report']).toHaveLength(2)
  })

  it('显示原报表键和版本数，排序变化不改变已确认集合', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '删除', infoRow(f))
    const prompt = document.body.textContent
    f.http.records['Base_Report']!.reverse()
    await confirmBox(true)
    await vi.waitFor(() => expect(f.http.saves).toHaveLength(2))
    expect(prompt).toContain('报表编号 R1')
    expect(prompt).toContain('2 个版本')
    expect(f.http.records['Base_ReportInfo']).toHaveLength(0)
    expect(f.http.records['Base_Report']).toHaveLength(0)
  })
})

describe('版本与报表头', () => {
  it.each(['删除', '启动'])('%s拒绝不一致或不可核对的启用关系', async action => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const header = f.http.records['Base_ReportInfo']![0]!
    const first = f.http.records['Base_Report']![0]!
    for (const mode of ['头指向停用版本', '模型不一致', '缺失引用', '未知状态', '未报总数', '头字段不可读', '双启用', '引用带空格']) {
      header['version_id'] = mode === '头指向停用版本' ? 'V2' : mode === '缺失引用' ? 'MISSING' : mode === '引用带空格' ? ' V1 ' : 'V1'
      header['version_dataid'] = mode === '模型不一致' ? 'D9' : 'D1'
      first['State'] = mode === '未知状态' ? '?' : '1'
      f.http.records['Base_Report']![1]!['State'] = mode === '双启用' ? '1' : '0'
      await Promise.all([f.info.refresh(), versions.refresh()])
      const access = f.info.fieldAccess.bind(f.info)
      const spy = mode === '未报总数' ? vi.spyOn(versions, 'countReported', 'get').mockReturnValue(false)
        : mode === '头字段不可读' ? vi.spyOn(f.info, 'fieldAccess').mockImplementation((row, field) =>
          field === 'version_id' ? {...access(row, field), read:'invisible'} : access(row, field)) : undefined
      try {
        await rowAction(f, action, versions.rows.find(row => row['rowid'] === 'V2')!, 1)
        expect(f.http.saves, mode).toHaveLength(0)
        expect(f.instance.isDirty, mode).toBe(false)
        expect(document.body.textContent, mode).toMatch(/报表头与启用版本不一致|版本状态无效|未完整读取|原正式字段不可读/)
      } finally {spy?.mockRestore()}
    }
  })

  it.each(['标记失败', '报表重查', '兄弟换属'])('单版本删除期间%s不提交', async mode => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const remove = versions.removeRow.bind(versions)
    const spy = vi.spyOn(versions, 'removeRow').mockImplementationOnce(async id => {
      if (mode === '标记失败') return false
      const result = await remove(id)
      if (mode === '兄弟换属') versions.rows[0]!['RptID'] = 'R2'
      else await f.info.refresh()
      return result
    })
    try {
      await rowAction(f, '删除', versions.rows.find(row => row['rowid'] === 'V2')!, 1)
      expect(spy).toHaveBeenCalledOnce()
      expect(f.http.saves).toHaveLength(0)
      expect(versions.rows).toHaveLength(2)
      expect(f.instance.isDirty).toBe(false)
      expect(document.body.textContent).toMatch(mode === '兄弟换属' ? /原正式字段已变化/ : /未标记|原查询身份或行已变化/)
    } finally {spy.mockRestore()}
  })

  it('新增期间报表头同键重查时只清除原新增草稿', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    const dialog = [...document.querySelectorAll('.el-dialog')].find(item => item.textContent?.includes('报表历史版本'))
    const button = [...dialog?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '新增')
    if (!button) throw Error('缺少新增版本入口')
    const add = versions.addRow.bind(versions)
    const spy = vi.spyOn(versions, 'addRow').mockImplementationOnce(async input => {
      const row = await add(input)
      await f.info.refresh()
      return row
    })
    try {
      button.click()
      await flushPromises()
      expect(spy).toHaveBeenCalledOnce()
      expect(versions.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(versions.rows).toHaveLength(2)
      expect(f.http.saves).toHaveLength(0)
      expect(dialog?.textContent).toContain('原查询身份或行已变化')
    } finally {spy.mockRestore()}
  })

  it('双表回读一致但已被另一版本取代时保留原回执并提示复核', async () => {
    const f = await open()
    await seed(f)
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    f.http.beforeDefinitionRead = async () => {
      if (f.http.saves.length !== 2) return
      Object.assign(f.http.records['Base_ReportInfo']![0]!, {version_id:'V1', version_dataid:'D1'})
      for (const row of f.http.records['Base_Report']!) row['State'] = row['rowid'] === 'V1' ? '1' : '0'
    }
    try {
      await rowAction(f, '启动', versions.rows.find(row => row['rowid'] === 'V2')!, 1)
      await vi.waitFor(() => expect(document.body.textContent).toContain('启动版本已确认，回读与本次目标不一致'))
      expect(f.http.saves).toHaveLength(2)
      expect(infoRow(f)['version_id']).toBe('V1')
      expect(versions.hasUnconfirmedSave).toBe(false)
    } finally {delete f.http.beforeDefinitionRead}
  })

  it('没有启用版本时可首次启动指定版本', async () => {
    const f = await open()
    await seed(f)
    Object.assign(f.http.records['Base_ReportInfo']![0]!, {version_id:'', version_dataid:''})
    f.http.records['Base_Report']![0]!['State'] = '0'
    await f.info.refresh()
    await rowAction(f, '历史版本', infoRow(f))
    const versions = f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
    await vi.waitFor(() => expect(versions.rows).toHaveLength(2))
    await rowAction(f, '启动', versions.rows.find(row => row['rowid'] === 'V2')!, 1)
    await vi.waitFor(() => expect(f.http.saves).toHaveLength(2))
    const reopened = await readPersistedReport(scenario, f.http)
    expect(reopened.info.rows).toMatchObject([{rowid:'R1', version_id:'V2', version_dataid:'D2'}])
    expect(reopened.versions.rows.filter(row => row['State'] === '1')).toMatchObject([{rowid:'V2'}])
  })
})

describe('模型绑定原目标', () => {
  async function selectModel() {
    const f = await open()
    await seed(f)
    await rowAction(f, '模型', infoRow(f))
    const picker = f.runtime.resolveView(`${scenario}@Base_DataSet@picker`)!
    await vi.waitFor(() => expect(picker.rows).toHaveLength(2))
    const choose = f.wrapper.findAllComponents(RendererTable).at(1)?.props('onRowClick')
    const target = picker.rows.find(row => row['rowid'] === 'D2')
    if (!target || !choose) throw Error('缺少候选模型')
    await choose(target, undefined, undefined, {cancel:false})
    await flushPromises()
    return {f, picker}
  }

  it.each(['应用切换','应用不可读','兄弟行缺失'])('P18 绑定确认前%s不写入', async mode=>{
    const {f}=await selectModel()
    const access=f.info.fieldAccess.bind(f.info)
    const spy=vi.spyOn(f.info,'fieldAccess').mockImplementation((row,field)=>mode==='应用不可读' && field==='modid'
      ? {...access(row,field),read:'invisible'} : access(row,field))
    if(mode==='应用切换')infoRow(f)['modid']='OTHER'
    if(mode==='兄弟行缺失')f.report.rows.splice(1)
    try{
      await f.click('确定')
      expect(f.http.saves).toHaveLength(0)
      expect(f.instance.isDirty).toBe(false)
    }finally{spy.mockRestore()}
  })

  it.each(['应用切换','兄弟版本移走','读失败','并发新增'])('P18 绑定回读%s按原目标恢复',async mode=>{
    const {f}=await selectModel()
    f.http.beforeDefinitionRead=async table=>{
      if(f.http.saves.length!==2)return
      const rows=f.http.records['Base_Report']!
      if(mode==='应用切换')f.http.records['Base_ReportInfo']![0]!['modid']='OTHER'
      if(mode==='兄弟版本移走')f.http.records['Base_Report']![1]!['RptID']='OTHER'
      if(mode==='读失败' && table==='Base_Report')throw Error('原版本暂不可读')
      if(mode==='并发新增' && rows.length===2)rows.push({...rows[1]!,rowid:'V3'})
    }
    try{
      await f.click('确定')
      await flushPromises()
      expect(f.http.saves).toHaveLength(2)
      if(mode==='并发新增'){
        expect(f.report.rows).toHaveLength(3)
        expect(f.wrapper.text()).not.toContain('回读失败')
        expect(document.body.textContent).not.toContain('重读原绑定')
        return
      }
      expect(document.body.textContent).toContain('绑定模型已确认')
      expect(document.body.textContent).toContain('重读原绑定')
      expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(1)
      await f.click('重读原绑定')
      expect(document.body.textContent).toContain('重读原绑定')
      delete f.http.beforeDefinitionRead
      f.http.records['Base_ReportInfo']![0]!['modid']='APP'
      f.http.records['Base_Report']![1]!['RptID']='R1'
      if(mode==='应用切换'){
        f.info.updateEditingValue('R1','RptDesc','保留草稿')
        await f.click('重读原绑定')
        expect(f.info.getEditingPatch('R1')).toMatchObject({RptDesc:'保留草稿'})
        expect(document.body.textContent).toContain('待处理修改')
        f.info.discardPendingChanges(['R1'])
      }
      if(mode==='读失败'){
        const deferred=vi.spyOn(f.report,'requestRefresh').mockResolvedValueOnce({success:true,refreshStatus:'deferred'})
        try{
          await f.click('重读原绑定')
          expect(document.body.textContent).toContain('模型绑定回读已延期')
        }finally{deferred.mockRestore()}
      }
      await f.click('重读原绑定')
      await vi.waitFor(()=>expect(document.body.textContent).not.toContain('重读原绑定'))
      expect(f.wrapper.text()).not.toContain('绑定模型已确认')
      expect(infoRow(f)['version_dataid']).toBe('D2')
      expect(f.report.rows.find(row=>row['rowid']==='V1')?.['DataFormID']).toBe('D2')
      expect(f.http.saves).toHaveLength(2)
    }finally{delete f.http.beforeDefinitionRead}
  })

  it.each(['重复启用','版本键重复','候选键重复','版本范围不全','头草稿','版本草稿'])('选择后%s不派发也不丢草稿', async mode => {
    const {f, picker} = await selectModel()
    const other = f.report.rows.find(row => row['rowid'] === 'V2')!
    if (mode === '重复启用') other['State'] = '1'
    if (mode === '版本键重复') other['rowid'] = 'V1'
    if (mode === '候选键重复') picker.rows.find(row => row['rowid'] === 'D1')!['rowid'] = 'D2'
    if (mode === '头草稿') f.info.updateEditingValue('R1', 'RptDesc', '原草稿')
    if (mode === '版本草稿') f.report.updateEditingValue('V1', 'Version', '原草稿')
    const spy = mode === '版本范围不全' ? vi.spyOn(f.report, 'countReported', 'get').mockReturnValue(false) : undefined
    try {
      await f.click('确定')
      expect(f.http.saves).toHaveLength(0)
      if (mode === '头草稿') expect(f.info.getEditingPatch('R1')).toMatchObject({RptDesc:'原草稿'})
      else if (mode === '版本草稿') expect(f.report.getEditingPatch('V1')).toMatchObject({Version:'原草稿'})
      else expect(f.instance.isDirty).toBe(false)
    } finally {spy?.mockRestore()}
  })

  it.each(['头','版本','两表','启用切换'])('已确认但%s回读偏离原模型时提示复核且不重发', async mode => {
    const {f} = await selectModel()
    f.http.beforeDefinitionRead = async () => {
      if (f.http.saves.length !== 2) return
      const head = f.http.records['Base_ReportInfo']![0]!
      const rows = f.http.records['Base_Report']!
      if (mode === '头' || mode === '两表') head['version_dataid'] = 'D1'
      if (mode === '版本' || mode === '两表') rows[0]!['DataFormID'] = 'D1'
      if (mode === '启用切换') {
        head['version_id'] = 'V2'
        rows[0]!['State'] = '0'
        rows[1]!['State'] = '1'
      }
    }
    try {
      await f.click('确定')
      await flushPromises()
      expect(f.http.saves).toHaveLength(2)
      expect(f.wrapper.text()).toContain('绑定模型已确认')
      expect(f.wrapper.text()).toContain('回读与原目标不一致')
      expect(f.instance.isDirty).toBe(false)
    } finally {delete f.http.beforeDefinitionRead}
  })
})

it.each(['缺页','未报总数','换报表','同键重查','归属不可读','重复启用','无效状态'])('P18 历史版本在%s时不展示并允许只读恢复',async mode=>{
  const f=await open()
  await seed(f)
  const versions=f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
  const refresh=versions.refresh.bind(versions)
  const access=versions.fieldAccess.bind(versions)
  const hidden=vi.spyOn(versions,'fieldAccess').mockImplementation((row,key)=>mode==='归属不可读' && key==='RptID'
    ? {...access(row,key),read:'invisible'} : access(row,key))
  const count=mode==='未报总数'?vi.spyOn(versions,'countReported','get').mockReturnValue(false)
    :mode==='缺页'?vi.spyOn(versions,'total','get').mockReturnValue(3):undefined
  const spy=vi.spyOn(versions,'refresh').mockImplementationOnce(async()=>{
    const original=f.http.records['Base_Report']!
    if(mode==='重复启用'||mode==='无效状态'){
      f.http.records['Base_Report']=original.map(row=>({...row,State:mode==='重复启用'?'1':'unknown'}))
    }
    try{
      const result=await refresh()
      if(mode==='同键重查')await f.info.refresh()
      if(mode==='换报表')versions.queryContext={reportId:'R2'}
      return result
    }finally{f.http.records['Base_Report']=original}
  })
  try{
    await rowAction(f,'历史版本',infoRow(f))
    await vi.waitFor(()=>expect(spy).toHaveBeenCalledOnce())
    await flushPromises()
    expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(1)
    expect(document.body.textContent).toContain('重读版本')
    if(mode==='重复启用')expect(document.body.textContent).toContain('多个启用版本')
    if(mode==='无效状态')expect(document.body.textContent).toContain('版本状态无效')
    hidden.mockRestore()
    count?.mockRestore()
    await f.click('重读版本')
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(2))
    expect(versions.queryContext['reportId']).toBe('R1')
    expect(f.http.saves).toHaveLength(0)
  }finally{hidden.mockRestore();count?.mockRestore();spy.mockRestore()}
})

it('P18 删除已确认但原版本仍在时只重读不再次删除',async()=>{
  const f=await open()
  await seed(f)
  const original={...f.http.records['Base_Report']![1]!}
  await rowAction(f,'历史版本',infoRow(f))
  const versions=f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
  await vi.waitFor(()=>expect(versions.rows).toHaveLength(2))
  f.http.beforeDefinitionRead=async table=>{
    if(table==='Base_Report' && f.http.saves.length===1)f.http.records['Base_Report']=[f.http.records['Base_Report']![0]!,original]
  }
  try{
    await rowAction(f,'删除',versions.rows.find(row=>row['rowid']==='V2')!,1)
    await flushPromises()
    expect(document.body.textContent).toContain('删除版本已确认')
    expect(document.body.textContent).toContain('原版本仍可见')
    expect(document.body.textContent).not.toContain('删除成功')
    expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(1)
    delete f.http.beforeDefinitionRead
    f.http.records['Base_Report']!.splice(1)
    await f.click('重读版本')
    await vi.waitFor(()=>expect(versions.rows).toHaveLength(1))
    expect(f.http.saves).toHaveLength(1)
  }finally{delete f.http.beforeDefinitionRead}
})

it.each(['删除','启动'])('P18 %s后漏读兄弟版本时保留原回执，只重查两表',async action=>{
  const f=await open()
  await seed(f)
  const sibling={rowid:'V3',RptID:'R1',Version:'三',State:'0',DataFormID:'D3'}
  f.http.records['Base_Report']!.push(sibling)
  await rowAction(f,'历史版本',infoRow(f))
  const versions=f.runtime.resolveView(`${scenario}@Base_Report@byReport`)!
  await vi.waitFor(()=>expect(versions.rows).toHaveLength(3))
  const saves=action==='启动'?2:1
  f.http.beforeDefinitionRead=async table=>{
    if(table==='Base_Report' && f.http.saves.length===saves){
      f.http.records['Base_Report']=f.http.records['Base_Report']!.filter(item=>item['rowid']!=='V3')
    }
  }
  try{
    await rowAction(f,action,versions.rows.find(row=>row['rowid']==='V2')!,1)
    await flushPromises()
    expect(document.body.textContent).toContain(`${action}版本已确认`)
    expect(document.body.textContent).toContain('缺少原兄弟版本')
    expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(1)
    delete f.http.beforeDefinitionRead
    const head=vi.spyOn(f.info,'refresh').mockRejectedValueOnce(Error('暂时无法读取报表头'))
    await f.click('重读版本')
    expect(document.body.textContent).toContain(`${action}版本已确认，暂时无法读取报表头`)
    await f.click('重读版本')
    expect(document.body.textContent).toContain('缺少原兄弟版本')
    f.http.records['Base_Report']!.push(sibling)
    await f.click('重读版本')
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(2))
    expect(head).toHaveBeenCalledTimes(3)
    expect(f.http.saves).toHaveLength(saves)
    head.mockRestore()
  }finally{delete f.http.beforeDefinitionRead}
})
