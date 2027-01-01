import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {config, flushPromises} from '@vue/test-utils'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {RendererForm, RendererButton, RendererTable} from '@spark-appworks/spark-component'
import {FieldJson, RendererDialog} from '@spark-appworks/spark-component'
import {createApiService, API, META, pagedata} from './api-provider.fixture'
import {createApiPagesHarness} from './api-pages.fixtures'

const api = vi.hoisted(() => ({current: undefined as unknown as ReturnType<typeof import('./api-provider.fixture')['createApiService']>}))
const confirmBox = vi.hoisted(() => vi.fn<(message: string, title: string, _options?: unknown) => Promise<string>>().mockResolvedValue('confirm'))
// Vitest strips CSS imports by default. Use the actual tool stylesheet.
vi.mock('@/views/features/integration/api-management/ui/interface-list/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/integration/api-management/ui/interface-list/style.css', 'utf8')}
})
vi.mock('@/views/features/integration/api-management/ui/provider-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/integration/api-management/ui/provider-tool/style.css', 'utf8')}
})
vi.mock('element-plus', async importOriginal => {
  const original = await importOriginal<typeof import('element-plus')>()
  return {...original, ElMessageBox: {...original.ElMessageBox, confirm: confirmBox}}
})
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.current.state.http},
  lowcodeApi: {readRequestScope: (...args: unknown[]) => api.current.service.readRequestScope(...args),
    dataSpace: {get design() {return api.current.service}, get runtime() {return api.current.state.runtime}}},
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('API provider page fixture must not upload scenario files')},
    uploadTextVersion: async () => {throw new Error('API provider page fixture must not upload scenario versions')},
  },
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readScope: () => 'scope', readText: async (id: string) => pagedata[id] ?? null,
    writeText: async () => {throw new Error('pages must not write scenario files')}}}),
}))
const {default: InterfacePage} = await import('@/views/features/integration/api-management/ui/api-interface-list-page.vue')

api.current = createApiService()
const {mountAt, button, records, bindingFixture, interfaceFixture} = createApiPagesHarness({api, confirmBox, InterfacePage})
describe('external API pages assembled through the standard scenario entry', () => {
  it.each(['not-submitted', 'rejected', 'unknown', 'follow-up-failed', 'readback-with-draft', 'readback-blocked', 'confirmed'] as const)(
    'reports the shared table save result (%s)', async mode => {
      const {runFeatureTableAction} = await import('@/views/features/shared/table/feature-table-actions')
      const f = await interfaceFixture()
      f.select('I1')
      await flushPromises()
      const view = f.ds.getView('_Base_ParamList')!
      await vi.waitFor(() => expect(view.rows.some(row => view.getPkKey(row) === 'A1')).toBe(true))
      view.updateEditingValue('A1', 'pardesc', '更新描述')
      const showMessage = vi.fn()
      const readback = vi.fn(() => view)
      const submit = () => runFeatureTableAction(view, 'save', {ui: {showMessage}, readback})
      const withLaterDraft = mode === 'readback-with-draft' || mode === 'readback-blocked'

      if (mode === 'not-submitted') {
        const save = f.ds.saveChanges.bind(f.ds)
        vi.spyOn(f.ds, 'saveChanges').mockImplementationOnce(options => {
          view.discardPendingChanges(['A1'])
          return save(options)
        })
      }
      if (mode === 'rejected') f.http.rejectNextSave = true
      if (mode === 'unknown') f.http.failAfterWrite = true
      if (mode === 'follow-up-failed') {
        f.ds.setSaveCompletionHandler(() => {throw Error('后续操作故障')})
      }
      if (withLaterDraft) {
        f.ds.setSaveCompletionHandler(() => {
          view.updateEditingValue('A1', 'pardesc', '后来草稿')
          if (mode === 'readback-blocked') {
            const savedRow = records('_Base_ParamList').find(row => row['parid'] === 'A1')
            if (!savedRow) throw new Error('Expected saved parameter A1')
            savedRow['pardesc'] = '服务端并发更新'
          }
        })
      }

      if (mode === 'rejected') await expect(submit()).rejects.toThrow('Rejected before write')
      else if (mode === 'unknown') {
        await expect(submit()).rejects.toThrow('保存结果未知，请核验原提交')
        await expect(submit()).rejects.toThrow('保存结果未知，请核验原提交')
        expect(view.hasUnconfirmedSave).toBe(true)
      } else await submit()

      expect(f.http.saves).toHaveLength(mode === 'not-submitted' || mode === 'rejected' ? 0 : 1)
      expect(readback).toHaveBeenCalledTimes(mode === 'confirmed' || withLaterDraft ? 1 : 0)
      if (mode === 'confirmed' || mode === 'readback-with-draft') expect(showMessage).toHaveBeenCalledExactlyOnceWith('保存成功', 'success')
      else if (mode === 'not-submitted') expect(showMessage).toHaveBeenCalledExactlyOnceWith('本次未提交变更', 'info')
      else if (mode === 'follow-up-failed') expect(showMessage).toHaveBeenCalledExactlyOnceWith('保存已确认，后续操作失败：后续操作故障', 'warning')
      else if (mode === 'readback-blocked') expect(showMessage).toHaveBeenCalledExactlyOnceWith('保存已确认，关联数据回读失败', 'warning')
      else expect(showMessage).not.toHaveBeenCalled()

      if (withLaterDraft) {
        expect(f.http.saves[0]?.changed[0]?.['pardesc']).toBe('更新描述')
        expect(view.refreshPending).toBe(false)
        expect(view.getEditingRow('A1')?.['pardesc']).toBe('后来草稿')
      }
    },
  )

  it('keeps confirmed saves separate from a replacement page with the same table name', async () => {
    const {runFeatureTableAction} = await import('@/views/features/shared/table/feature-table-actions')
    const {DataSet} = await import('@spark-appworks/spark-data')
    const f = await interfaceFixture()
    f.select('I1')
    await flushPromises()
    const view = f.ds.getView('_Base_ParamList')!
    await vi.waitFor(() => expect(view.rows.some(row => view.getPkKey(row) === 'A1')).toBe(true))
    view.updateEditingValue('A1', 'pardesc', '原页修改')
    const {scenarioId} = f.ds
    if (!scenarioId) throw Error('Expected the published interface scenario')
    const other = DataSet.fromJson({scenarioId, tables: {
      _Base_ParamList: {columns: [{name: 'parid', isPrimaryKey: true}], views: {default: {}}},
    }})
    try {
      const foreign = other.getView('_Base_ParamList')!
      const refresh = vi.spyOn(foreign, 'requestRefresh')
      const showMessage = vi.fn()
      await runFeatureTableAction(view, 'save', {ui: {showMessage}, readback: () => foreign})
      expect(f.http.saves).toHaveLength(1)
      expect(refresh).not.toHaveBeenCalled()
      expect(showMessage).toHaveBeenCalledExactlyOnceWith('保存已确认，关联数据回读失败', 'warning')
    } finally {other.destroy()}
  })

  it('selects the original interface from the configured sidebar',async()=>{
    const f=await interfaceFixture()
    const sidebar=f.wrapper.find('.interface-list__sidebar')
    await vi.waitFor(()=>expect(sidebar.text()).toContain('查询'))
    const item=sidebar.findAll('.renderer-list-item-shell').find(node=>node.text()==='查询')!
    await item.trigger('click')
    await vi.waitFor(()=>expect(f.interfaces.currentRow?.['rowid']).toBe('I2'))
    expect(f.interfaces.selectedRows.map(row=>row['rowid'])).toEqual(['I2'])
    expect(f.http.saves).toEqual([])
  })
  it('ignores a request header action captured before the selected interface changed', async () => {
    const f = await interfaceFixture()
    const headers = f.ds.getView('Base_InterfaceApi_Headers')!
    f.select('I1')
    await f.tab('Header')
    const headerTable = () => f.wrapper.findAllComponents(RendererTable).find(table =>
      table.props('dataViewKey') === `${API}@Base_InterfaceApi_Headers@default`)
    await vi.waitFor(() => expect(headerTable()?.props('toolbar')).toBeDefined())
    const add = headerTable()?.props('toolbar')?.children?.find(node =>
      isRecord(node) && isRecord(node['props']) && node['props']['label'] === '新增')
    const oldAdd = isRecord(add) && isRecord(add['props']) ? add['props']['onClick'] : undefined
    if (typeof oldAdd !== 'function') throw Error('原接口请求头工具栏缺少新增动作')
    const sidebar = f.wrapper.get('.interface-list__sidebar')
    await sidebar.findAll('.renderer-list-item-shell').find(node => node.text() === '查询')!.trigger('click')
    await vi.waitFor(() => expect(headers.rows.map(row => row['rowid'])).toEqual(['X1']))
    await oldAdd()
    expect(headers.rows.map(row => row['rowid'])).toEqual(['X1'])
    expect(headers.dirtyTracking.hasPendingChanges()).toBe(false)
    await f.tab('Header')
    await vi.waitFor(() => expect(headerTable()?.findAll('button').some(item => item.text() === '新增')).toBe(true))
    await headerTable()!.findAll('button').find(item => item.text() === '新增')!.trigger('click')
    await vi.waitFor(() => expect(headers.rows).toHaveLength(2))
    expect(headers.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(f.http.saves).toEqual([])
  })
  it('hosts the API interface catalog runtime through the shared native session', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/integration/api-management/ui/api-interface-list-page.vue'), 'utf8')
    expect(source).toContain('deferredScenarioIds: [DATA_SPACE_DESIGN_FORM_KEY]')
    expect(source).toContain('scenarioInputs: {[scenarioId]: {providerId}}')
  })
  it('configures providers inside the catalog runtime instead of a second session', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/integration/api-management/ui/api-config-page.vue'), 'utf8')
    expect(source).toContain('sparkConsume(PAGE_RUNTIME)')
    expect(source).not.toContain('NativePageRuntimeSession')
  })
  it('assembles the external API catalog through the shared feature runtime with the config space as peer', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/integration/api-management/ui/api-management-page.vue'), 'utf8')
    expect(source).toContain('useFeaturePageRuntime({')
    expect(source).toContain('peerScenarioIds: [configScenarioId]')
    expect(source).not.toContain('NativePageRuntimeSession')
  })
  it('cancels cross-interface parameter rebinding without writing or changing the original row',async()=>{
    const f=await bindingFixture();expect(f.wrapper.findAllComponents(RendererForm).some(form=>form.props('contextRowId')==='Q3')).toBe(true)
    await f.click('取消参数重绑')
    expect(api.current.state.http.saves).toHaveLength(0);expect(f.parameters.hasEditingChanges()).toBe(false)
    expect(records('Base_Interface_PublicParam').find(row=>row['rowid']==='Q3')).toMatchObject({interfaceId:'I2',outputfield:'data',paramName:'second_token',desc:'保留说明'})
  })
  it('updates only the selected parameter rowid and permits two names to use the same saved output',async()=>{
    const f=await bindingFixture();await f.click('确认替换原绑定')
    await vi.waitFor(()=>expect(api.current.state.http.saves).toHaveLength(1))
    expect(api.current.state.http.saves[0]).toMatchObject({table:'Base_Interface_PublicParam',added:[],deleted:[],changed:[{rowid:'Q3',interfaceId:'I1',outputfield:'token',interfaceName:'取令牌',accessPath:'/token'}]})
    expect(records('Base_Interface_PublicParam').find(row=>row['rowid']==='Q3')).toMatchObject({providerId:'P1',paramName:'second_token',desc:'保留说明',interfaceId:'I1',outputfield:'token'})
    expect(records('Base_Interface_PublicParam').filter(row=>row['interfaceId']==='I1'&&row['outputfield']==='token')).toHaveLength(2)
    const {loadLowcodeRuntimeScenario}=await import('@/platform-adapters/data-space/runtime')
    const reopened:PageRuntime=new PageRuntime({pageId:'parameter-binding-reopen',scenarioIds:[API,META],deferredScenarioIds:[META],scenarioInputs:{[API]:{providerId:'P1'}},loadScenario:id=>loadLowcodeRuntimeScenario({projectId:'APP',scenarioId:id,getPage:()=>reopened})})
    try{await reopened.load();const parameters=reopened.getDataSet(API)!.getView('Base_Interface_PublicParam','outputBinding')!;await parameters.refresh()
      expect(parameters.rows.find(row=>row['rowid']==='Q3')).toMatchObject({interfaceId:'I1',outputfield:'token',paramName:'second_token'})
    }finally{reopened.dispose()}
  })
  it('refuses confirmation when another parameter field acquired an editing patch',async()=>{
    const f=await bindingFixture();f.parameters.updateEditingValue('Q3','desc','later unrelated draft')
    await f.click('确认替换原绑定')
    expect(api.current.state.http.saves).toHaveLength(0);expect(f.parameters.getEditingRow('Q3')?.['desc']).toBe('later unrelated draft')
  })
  it.each(['hidden','masked'] as const)('does not disclose or bind a %s interface title despite write permission',async mode=>{
    const secret='private-interface-title';records('Base_DataServiceInterface')[0]!['Name']=secret
    const permissions=mode==='hidden'?api.current.state.http.hiddenFields:api.current.state.http.maskedFields
    permissions['Base_DataServiceInterface']=['Name']
    const f=await bindingFixture();expect(f.parent.fieldAccess(f.parent.currentRow!,'Name').read).toBe(mode==='hidden'?'invisible':'masked')
    expect(document.body.textContent).not.toContain(secret)
    await f.click('确认替换原绑定');expect(f.http.saves).toHaveLength(0)
  })
  it.each(['hidden','masked'] as const)('does not disclose or replace a %s original binding title',async mode=>{
    const secret='private-original-binding-title',permissions=mode==='hidden'?api.current.state.http.hiddenFields:api.current.state.http.maskedFields
    permissions['Base_Interface_PublicParam']=['interfaceName']
    const f=await bindingFixture({interfaceName:secret})
    expect(document.body.textContent).not.toContain(secret);await f.click('确认替换原绑定');expect(f.http.saves).toHaveLength(0)
  })
  it.each(['hidden','masked'] as const)('does not disclose or bind a %s output name',async mode=>{
    const secret='private-output-name',permissions=mode==='hidden'?api.current.state.http.hiddenFields:api.current.state.http.maskedFields
    records('Base_TblField')[0]!['enname']=secret;permissions['Base_TblField']=['enname']
    const f=await bindingFixture();expect(document.body.textContent).not.toContain(secret)
    await f.click('确认替换原绑定');expect(f.http.saves).toHaveLength(0)
  })
  it('keeps the captured parameter identity when external selection changes',async()=>{
    const f=await bindingFixture();f.parameters.setSelectedRows([f.parameters.rows.find(row=>row['rowid']==='Q1')!])
    await f.click('确认替换原绑定');await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
    expect(f.http.saves[0]?.changed.map(row=>row['rowid'])).toEqual(['Q3'])
  })
  it('does not submit after the original output query replaced its source row',async()=>{
    const f=await bindingFixture();await f.outputs.refresh();await f.click('确认替换原绑定')
    expect(f.http.saves).toHaveLength(0);expect(f.parameters.hasEditingChanges()).toBe(false)
  })
  it('keeps an unknown binding pending without replaying its change',async()=>{
    const f=await bindingFixture();f.http.failAfterWrite=true;await f.click('确认替换原绑定')
    await vi.waitFor(()=>expect(f.parameters.hasUnconfirmedSave).toBe(true))
    const batchId=f.ds.saveJournal.batchId
    const ordinarySave=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead')
    await f.click('核验原参数重绑')
    await vi.waitFor(()=>expect(f.parameters.hasUnconfirmedSave).toBe(false))
    expect(ordinarySave).not.toHaveBeenCalled()
    expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.parameters],readbackViews:[]})
    expect(document.body.textContent).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.http.saves).toHaveLength(1)
  })
  it('does not write when source selection changes during the original formal reference query',async()=>{
    const f=await bindingFixture();let entered=false,release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve})
    f.http.beforeDefinitionRead=async table=>{if(table==='Base_Interface_PublicParam'&&!entered){entered=true;await gate}}
    try{
      await f.click('确认替换原绑定');await vi.waitFor(()=>expect(entered).toBe(true))
      f.parent.setCurrentRowById('I2');f.parent.setSelectedRows([f.parent.currentRow!]);await flushPromises();release();await flushPromises()
      await vi.waitFor(()=>expect(f.parameters.mutating).toBe(false));expect(f.http.saves).toHaveLength(0)
    }finally{release()}
  })
  it('lets the shared save proof reject a later unrelated patch during reference validation',async()=>{
    const f=await bindingFixture();let entered=false,release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve})
    f.http.beforeDefinitionRead=async table=>{if(table==='Base_Interface_PublicParam'&&!entered){entered=true;await gate}}
    try{
      await f.click('确认替换原绑定');await vi.waitFor(()=>expect(entered).toBe(true))
      f.parameters.updateEditingValue('Q3','desc','late draft');release();await flushPromises()
      await vi.waitFor(()=>expect(f.parameters.mutating).toBe(false));expect(f.http.saves).toHaveLength(0)
      expect(f.parameters.getEditingRow('Q3')?.['desc']).toBe('late draft')
    }finally{release()}
  })
  it('keeps the dispatched binding pending after a late source change without replaying it',async()=>{
    const f=await bindingFixture();let entered=false,release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve})
    f.http.beforeSave=async()=>{entered=true;await gate}
    try{
      await f.click('确认替换原绑定');await vi.waitFor(()=>expect(entered).toBe(true))
      f.parent.setCurrentRowById('I2');f.parent.setSelectedRows([f.parent.currentRow!]);f.http.failAfterWrite=true;release();await flushPromises()
      await vi.waitFor(()=>expect(f.parameters.hasUnconfirmedSave).toBe(true));await f.click('核验原参数重绑')
      await vi.waitFor(()=>expect(f.parameters.hasUnconfirmedSave).toBe(false))
      expect(document.body.textContent).not.toContain('SPARK_SAVE_UNVERIFIABLE')
      expect(f.http.saves).toHaveLength(1)
      expect(records('Base_Interface_PublicParam').find(row=>row['rowid']==='Q3')?.['interfaceId']).toBe('I1')
    }finally{release()}
  })
  it('handles a known failed binding from an explicit original pending interaction',async()=>{
    const f=await bindingFixture();f.http.rejectNextSave=true;await f.click('确认替换原绑定')
    await vi.waitFor(()=>expect(f.parameters.dirtyTracking.hasPendingChanges('Q3')).toBe(true));expect(f.parameters.hasUnconfirmedSave).toBe(false)
    await f.click('关闭并保留参数修改');await f.click('编辑选中参数绑定');await f.click('继续保存原参数修改')
    await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1));expect(f.http.saves[0]?.changed.map(row=>row['rowid'])).toEqual(['Q3'])
  })
  it('keeps a confirmed binding saved when the separate function catalog refresh fails',async()=>{
    const f=await bindingFixture();f.http.interceptors.request.use({onRequest:request=>{
      const body=request.data,table=isRecord(body)&&Array.isArray(body['Table'])?body['Table'][0]:undefined
      if(request.url==='/api/DataOperation/GetData'&&isRecord(table)&&table['Name']==='Base_Interface_PublicParam'&&Array.isArray(table['Fields'])&&table['Fields'].length===4)throw Error('Function catalog refresh failed')
      return request
    }})
    await f.click('确认替换原绑定');await vi.waitFor(()=>expect(f.wrapper.text()).toContain('绑定已保存'))
    expect(f.http.saves).toHaveLength(1);expect(f.wrapper.findAllComponents(RendererButton).some(item=>item.props('label')==='确认替换原绑定')).toBe(false)
    expect(records('Base_Interface_PublicParam').find(row=>row['rowid']==='Q3')?.['interfaceId']).toBe('I1')
  })
  it('creates an interface staged under the provider and requires the parameter type before saving',async()=>{
    const f=await interfaceFixture()
    await button(f.wrapper,'新建')!.trigger('click');await flushPromises()
    const id=f.interfaces.getPkKey(f.interfaces.currentRow!)!
    expect(f.interfaces.dirtyTracking.isPendingCreate(id)).toBe(true)
    expect(f.interfaces.getEditingRow(id)).toMatchObject({ProviderID:'P1',Name:'新建接口'})
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('服务甲 / 新建接口'))
    await button(f.wrapper,'保存')!.trigger('click');await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    f.interfaces.updateEditingValue(id,'RequestType','Body');f.interfaces.updateEditingValue(id,'LinkUrl','/new/{code}');f.interfaces.updateEditingValue(id,'request','POST');await flushPromises()
    await button(f.wrapper,'保存')!.trigger('click')
    await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
    expect(f.http.saves[0]).toMatchObject({table:'Base_DataServiceInterface',changed:[],deleted:[],
      added:[expect.objectContaining({ProviderID:'P1',Name:'新建接口',RequestType:'Body',LinkUrl:'/new/{code}',PathStr:'{"code":""}'})]})
  })
  it('syncs path parameters from the request address and clears an incompatible body on parameter type switch',async()=>{
    const f=await interfaceFixture();f.select('I1');await flushPromises()
    const keep=JSON.stringify({Type:'GetInputParam',ParamName:'user'})
    f.interfaces.updateEditingValue('I1','PathStr',JSON.stringify({id:keep}))
    f.interfaces.updateEditingValue('I1','LinkUrl','/u/{id}/{name}');await flushPromises()
    expect(JSON.parse(String(f.interfaces.getEditingRow('I1')?.['PathStr']))).toEqual({id:keep,name:''})
    f.interfaces.updateEditingValue('I1','LinkUrl','/u');await flushPromises()
    expect(f.interfaces.getEditingRow('I1')?.['PathStr']).toBe('')
    f.interfaces.updateEditingValue('I1','BodyParamJsonStr','{"a":1}')
    f.interfaces.updateEditingValue('I1','RequestType','FormData');await flushPromises()
    expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe('')
    expect(f.http.saves).toHaveLength(0)
  })
  async function openJsonImport(wrapper: Awaited<ReturnType<typeof interfaceFixture>>['wrapper']) {
    // jsdom 没有文字布局，给 CodeMirror 创建的 Range 提供空测量结果。
    const createRange = document.createRange.bind(document)
    vi.spyOn(document, 'createRange').mockImplementation(() => Object.assign(createRange(), {
      getClientRects: () => document.body.getClientRects(),
      getBoundingClientRect: () => new DOMRect(),
    }))
    await button(wrapper,'导入JSON')!.trigger('click')
    await vi.waitFor(()=>expect(document.body.textContent).toContain('JSON输入'))
    const dialog=wrapper.findAllComponents(RendererDialog).find(node=>node.props('title')==='JSON输入')!
    const editor = dialog.getComponent(FieldJson)
    await vi.waitFor(() => expect(editor.find('.cm-content[contenteditable="true"]').exists()).toBe(true), {timeout: 3000})
    const content = editor.get('.cm-content')
    const enterJson = async (text: string) => {
      content.get('.cm-line').element.textContent = text
      await content.trigger('input')
      await vi.waitFor(() => expect(editor.emitted('update:modelValue')?.at(-1)).toEqual([text]))
    }
    return {dialog, content, enterJson}
  }

  it('keeps invalid JSON out of the original body and preserves exact text on adoption', async () => {
    const f = await interfaceFixture()
    f.select('I1')
    f.interfaces.updateEditingValue('I1', 'RequestType', 'Body')
    await f.tab('Body/Json')
    const {dialog, content, enterJson} = await openJsonImport(f.wrapper)
    const original = f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']
    const confirm = dialog.findAllComponents(RendererButton).find(node => node.props('label') === '保存')!
    await content.trigger('input')
    await confirm.trigger('click')
    expect(document.body.textContent).toContain('请等待 JSON 输入处理完成')
    expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe(original)
    await enterJson('{"code":0,"code":1}')
    await confirm.trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('JSON 字段重复'))
    expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe(original)
    const source = '{"code": "9007199254740993", "amount": 1.2300}'
    await enterJson(source)
    await confirm.trigger('click')
    await vi.waitFor(() => expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe(source))
    expect(f.http.saves).toHaveLength(0)
  })

  it('switches configured request tabs and opens JSON import for the selected request type',async()=>{
    const f=await interfaceFixture()
    f.select('I1')
    await f.tab('Body/Json')
    const activeTab=()=>f.wrapper.find('.interface-edit__request .el-tabs__item.is-active').text()
    expect(activeTab()).toBe('Body/Json')
    f.interfaces.updateEditingValue('I1','RequestType','FormData')
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('参数类型选择 Body/Json 后维护 JSON 请求体'))
    await f.tab('Body/FormData')
    expect(activeTab()).toBe('Body/FormData')
    const {dialog, enterJson}=await openJsonImport(f.wrapper)
    const original=f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']
    const confirm=dialog.findAllComponents(RendererButton).find(node=>node.props('label')==='保存')!
    await enterJson('{}')
    await confirm.trigger('click')
    await vi.waitFor(()=>expect(document.body.textContent).toContain('Body/FormData 须输入 JSON 数组'))
    expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe(original)
    await enterJson('[{"name":"code","value":9007199254740993}]')
    await confirm.trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('JSON 数值精度丢失'))
    expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe(original)
    await enterJson('[{"name":"code","value":1}]')
    await confirm.trigger('click')
    const normalized='[{"fieldName":"code","fieldType":"string","defaultValue":"1","valueFun":""}]'
    await vi.waitFor(()=>expect(f.interfaces.getEditingRow('I1')?.['BodyParamJsonStr']).toBe(normalized))
    expect(f.http.saves).toHaveLength(0)
    await button(f.wrapper,'保存')!.trigger('click')
    await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
    expect(f.http.saves[0]).toMatchObject({table:'Base_DataServiceInterface',changed:[expect.objectContaining({rowid:'I1',RequestType:'FormData',BodyParamJsonStr:normalized})]})
    await vi.waitFor(()=>expect(f.interfaces.dirtyTracking.hasPendingChanges()).toBe(false))
    f.select('I2')
    await vi.waitFor(()=>expect(activeTab()).toBe('Params'))
    expect(document.body.textContent).not.toContain('JSON输入')
  })
  it('refuses to delete an interface that still owns parameters, outputs or public parameters',async()=>{
    confirmBox.mockReset().mockResolvedValue('confirm')
    const f=await interfaceFixture();f.select('I1');await flushPromises()
    await button(f.wrapper,'删除')!.trigger('click')
    await vi.waitFor(() => {
      expect(f.wrapper.text()).toContain('接口“取令牌”仍有输入参数 1 个、输出字段 1 个、公共参数 1 个')
    }, {timeout: 5_000})
    expect(confirmBox).not.toHaveBeenCalled();expect(f.http.saves).toHaveLength(0)
  })
  it('deletes a childless interface by its original identity after confirmation',async()=>{
    records('Base_DataServiceInterface').push({rowid:'I4',ProviderID:'P1',Name:'空接口',LinkUrl:'/empty',request:'GET',requiresAuth:0,RequestType:'Body'})
    confirmBox.mockReset().mockResolvedValue('confirm')
    const f=await interfaceFixture();f.select('I4');await flushPromises()
    await button(f.wrapper,'删除')!.trigger('click')
    await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
    expect(confirmBox).toHaveBeenCalledWith('确定要删除接口“空接口”吗？','删除确认',expect.anything())
    expect(f.http.saves[0]).toMatchObject({table:'Base_DataServiceInterface',added:[],changed:[],deleted:[expect.objectContaining({rowid:'I4'})]})
  })

  it('reports that a command draft removed before dispatch has no interface receipt',async()=>{
    const f=await interfaceFixture()
    f.select('I1');await flushPromises()
    await f.tab('调用输出')
    const calls=f.ds.getView('InterfaceCallRequest')!
    const removeStagedCommand=()=>{
      if(!calls.currentRow)return
      calls.events.off('currentRowChanged',removeStagedCommand)
      calls.discardPendingChanges()
    }
    calls.events.on('currentRowChanged',removeStagedCommand)
    try{
      await button(f.wrapper,'调用')!.trigger('click')
      await flushPromises()
      expect(f.http.invocations).toEqual([])
      expect(calls.rows).toEqual([])
      expect(calls.hasUnconfirmedSave).toBe(false)
      expect(f.wrapper.text()).toContain('原记录没有已确认的保存回执')
    }finally{calls.events.off('currentRowChanged',removeStagedCommand)}
  })

  it.each(['测试值','过滤','重查'] as const)('原调用结果在%s变化后退出展示，保留原回执', async change=>{
    const f=await interfaceFixture()
    f.select('I1')
    await f.tab('调用输出')
    const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!
    await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
    await button(f.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(calls.currentRow?.['result']).toContain('abc'))
    await flushPromises()
    expect(f.wrapper.text()).not.toContain('点击调用查看接口返回结果')
    if(change==='过滤')f.ds.getView('Base_DataServiceInterface')!.updateEditingValue('I1','resultPath','$.data')
    if(change==='测试值')inputs.updateEditingValue('A1','testvalue','changed')
    if(change==='重查')await inputs.refresh()
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('点击调用查看接口返回结果'))
    expect(calls.currentRow?.['result']).toContain('abc')
    expect(f.http.invocations).toHaveLength(1)
    f.http.invocationResult={fresh:true}
    await button(f.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(calls.currentRow?.['result']).toContain('fresh'))
    await vi.waitFor(()=>expect(f.wrapper.text()).not.toContain('点击调用查看接口返回结果'))
    expect(f.http.invocations).toHaveLength(2)
  })
  it.each([true,false])('原调用结果在暂存首项后失效时拒绝部分保存，撤销后可重新采样（直接保存 %s）',async direct=>{
    const f=await interfaceFixture()
    f.select('I1')
    await f.tab('输出内容')
    const outputs=f.ds.getView('Base_TblField')!
    await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
    const change=()=>{
      if(outputs.rows.length!==2)return
      outputs.events.off('rowsChanged',change)
      f.ds.getView('_Base_ParamList')!.updateEditingValue('A1','testvalue','changed')
    }
    outputs.events.on('rowsChanged',change)
    try{
      await button(f.wrapper,'重新设置输出')!.trigger('click')
      await vi.waitFor(()=>expect(f.wrapper.text()).toContain('请核对已暂存的输出修改'))
      expect(outputs.rows).toHaveLength(2)
      const save=()=>f.wrapper.find('.interface-output').findAll('button').find(item=>item.text()==='保存')!
      expect(save().attributes('disabled')).toBeDefined()
      if(direct)expect(await f.ds.saveView(outputs)).toMatchObject({state:'failed',error:{message:expect.stringContaining('输出重设未完成')}})
      expect(outputs.hasUnconfirmedSave).toBe(false)
      await button(f.wrapper,'撤销输出修改')!.trigger('click')
      await vi.waitFor(()=>expect(button(f.wrapper,'重新设置输出')?.attributes('disabled')).toBeUndefined())
      await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
      expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.ds.getView('_Base_ParamList')!.getEditingRow('A1')?.['testvalue']).toBe('changed')
      expect(f.http.invocations).toHaveLength(1)
      expect(f.http.saves).toEqual([])
      await button(f.wrapper,'重新设置输出')!.trigger('click')
      await vi.waitFor(()=>expect(outputs.rows).toHaveLength(3))
      await vi.waitFor(()=>expect(save().attributes('disabled')).toBeUndefined())
      await save().trigger('click')
      await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
      expect(f.http.saves[0]).toMatchObject({table:'Base_TblField',added:[expect.anything(),expect.anything()]})
      expect(f.http.invocations).toHaveLength(2)
      await vi.waitFor(()=>expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false))
      expect(f.ds.getView('_Base_ParamList')!.hasEditingChanges('A1')).toBe(true)
    }finally{outputs.events.off('rowsChanged',change)}
  })
  it('原调用结果在公共参数查询期间失效时不修改输出草稿',async()=>{
    const f=await interfaceFixture()
    records('Base_Interface_PublicParam').splice(0)
    f.http.invocationResult={token:1,added:true}
    f.select('I1')
    await f.tab('输出内容')
    const outputs=f.ds.getView('Base_TblField')!
    await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
    f.http.beforeDefinitionRead=async table=>{
      if(table==='Base_Interface_PublicParam')f.ds.getView('_Base_ParamList')!.updateEditingValue('A1','testvalue','changed')
    }
    await button(f.wrapper,'重新设置输出')!.trigger('click')
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('原调用结果已失效'))
    expect(outputs.getEditingPatch('F1')).toBeUndefined()
    expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.http.invocations).toHaveLength(1)
    expect(f.http.saves).toEqual([])
  })
  it('invokes the selected interface once through the call command and shows the result',async()=>{
    const f=await interfaceFixture();f.select('I1');await flushPromises()
    await f.tab('调用输出')
    await button(f.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(f.http.invocations).toHaveLength(1))
    expect(f.http.invocations[0]).toMatchObject({url:'/api/dataInterface/callApi/Body',params:{qy_provider:'P1',qy_api:'取令牌'},data:{qy_is_filter:'$'}})
    await vi.waitFor(()=>expect(f.ds.getView('InterfaceCallRequest')!.currentRow?.['result']).toContain('"token": "abc"'))
    expect(f.http.saves).toHaveLength(0)
  })
  it.each([{tab: '调用输出', action: '调用'}, {tab: '输出内容', action: '重新设置输出'}])(
    'blocks $action before dispatch when the original parameter query is no longer loaded',
    async ({tab, action}) => {
      const f = await interfaceFixture()
      f.select('I1')
      const inputs = f.ds.getView('_Base_ParamList')!
      const outputs = f.ds.getView('Base_TblField')!
      await vi.waitFor(() => expect(inputs.rows).toHaveLength(1))
      await f.tab(tab)
      inputs.resetState()
      await button(f.wrapper, action)!.trigger('click')
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('请先完整读取当前接口的输入参数'))
      expect(f.http.invocations).toEqual([])
      expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.http.saves).toEqual([])
    },
  )
  it.each([
    {tab: '调用输出', action: '调用', requestType: 'Body', failure: 'malformed'},
    {tab: '输出内容', action: '重新设置输出', requestType: 'FormData', failure: 'malformed'},
    {tab: '调用输出', action: '调用', requestType: 'FormData', failure: 'gateway'},
    {tab: '输出内容', action: '重新设置输出', requestType: 'Body', failure: 'gateway'},
  ])('keeps the original receipt unknown for $requestType $action ($failure)', async ({tab, action, requestType, failure}) => {
    const original = records('Base_DataServiceInterface').find(row => row['rowid'] === 'I1')
    if (!original) throw Error('缺少登记接口原键')
    original['RequestType'] = requestType
    const f = await interfaceFixture()
    f.select('I1')
    const inputs = f.ds.getView('_Base_ParamList')!
    const outputs = f.ds.getView('Base_TblField')!
    const calls = f.ds.getView('InterfaceCallRequest')!
    await vi.waitFor(() => expect(inputs.rows).toHaveLength(1))
    await f.tab(tab)
    if (tab === '输出内容') await vi.waitFor(() => expect(outputs.rows).toHaveLength(1))
    const initialOutput = outputs.rows.map(row => row['enname'])
    f.http.invocationResult = {unprovenOutput: 'response fixture'}
    const disconnect = f.http.interceptors.response.use({
      onResponse: response => {
        if (!isRecord(response.data) || !isRecord(response.data['Result']) || !Object.hasOwn(response.data['Result'], 'unprovenOutput')) return response
        if (failure === 'malformed') {
          Object.assign(response.data, {Code: '200'})
          return response
        }
        throw Object.assign(new Error('HTTP 502 after dispatch'), {
          name: 'RequestError', status: 502, config: f.http.invocations[0], response: response.data,
        })
      },
    })
    try {
      await button(f.wrapper, action)!.trigger('click')
      await vi.waitFor(() => expect(f.http.invocations).toHaveLength(1))
      await flushPromises()
      await vi.waitFor(() => expect(calls.mutating).toBe(false))
      await flushPromises()
      expect(f.http.invocations[0]?.url).toBe(`/api/dataInterface/callApi/${requestType}`)
      expect(calls.hasUnconfirmedSave).toBe(true)
      const journal = f.ds.saveJournal
      expect(journal.views).toMatchObject([{tableName: 'InterfaceCallRequest', state: 'unknown'}])
      expect(journal.views[0]?.ids).toEqual(calls.rows.map(row => calls.getPkKey(row)))
      expect(calls.currentRow?.['result']).toBeFalsy()
      expect(outputs.rows.map(row => row['enname'])).toEqual(initialOutput)
      expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
      await vi.waitFor(() => expect(button(f.wrapper, action)?.attributes('disabled')).toBeDefined())
      await button(f.wrapper, action)!.trigger('click')
      await flushPromises()
      expect(f.http.invocations).toHaveLength(1)
      expect(f.ds.saveJournal.batchId).toBe(journal.batchId)
      expect(f.http.saves).toHaveLength(0)
    } finally {disconnect()}
  })

  it('lets the user abandon an unknown external call without clearing the input draft or resending it',async()=>{
    const f=await interfaceFixture()
    f.select('I1');await flushPromises()
    await f.tab('调用输出')
    const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!
    inputs.updateEditingValue('A1','pardesc','input before external call')
    f.http.invocationResult=new Error('response lost after dispatch')
    await button(f.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(calls.hasUnconfirmedSave).toBe(true))
    const abandon=button(f.wrapper,'放弃未知结果')!
    expect(abandon.attributes('disabled')).toBeUndefined()
    await abandon.trigger('click')
    await vi.waitFor(()=>expect(calls.hasUnconfirmedSave).toBe(false))
    expect(f.http.invocations).toHaveLength(1)
    expect(inputs.getEditingRow('A1')?.['pardesc']).toBe('input before external call')

    f.http.invocationResult={token:'second'}
    await button(f.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(f.http.invocations).toHaveLength(2))
    await vi.waitFor(()=>expect(calls.currentRow?.['result']).toContain('second'))
    expect(calls.hasUnconfirmedSave).toBe(false)

    expect(f.http.saves).toEqual([])
  })
  it('releases only the staged command when parameter proof changes before actual dispatch', async () => {
    const f = await interfaceFixture()
    f.select('I1')
    const inputs = f.ds.getView('_Base_ParamList')!
    const calls = f.ds.getView('InterfaceCallRequest')!
    await vi.waitFor(() => expect(inputs.rows).toHaveLength(1))
    await f.tab('调用输出')
    const replaceInput = () => {
      if (!calls.rows.length) return
      calls.events.off('rowsChanged', replaceInput)
      inputs.queryContext = {...inputs.queryContext, fixtureRevision: 'replacement'}
    }
    calls.events.on('rowsChanged', replaceInput)
    try {
      await button(f.wrapper, '调用')!.trigger('click')
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('DATA_VIEW_READ_RESULT'))
      expect(calls.rows).toEqual([])
      expect(calls.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.http.invocations).toEqual([])
    } finally {
      calls.events.off('rowsChanged', replaceInput)
    }
  })
  it('resets outputs from the call result keeping same-name rows and saves only the output view',async()=>{
    const f=await interfaceFixture();f.select('I1');await flushPromises()
    await f.tab('输出内容')
    const outputs=f.ds.getView('Base_TblField')!;await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
    f.ds.getView('_Base_ParamList')!.updateEditingValue('A1','pardesc','keep input draft')
    await button(f.wrapper,'重新设置输出')!.trigger('click')
    await vi.waitFor(()=>expect(outputs.rows).toHaveLength(3))
    const panel=f.wrapper.find('.interface-output'),save=panel.findAll('button').find(item=>item.text()==='保存')!
    await save.trigger('click')
    await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
    expect(f.http.saves[0]).toMatchObject({table:'Base_TblField',changed:[],deleted:[],added:[
      expect.objectContaining({tblid:'I1',tblname:'api_output_info',enname:'expires',DataType:'int'}),
      expect.objectContaining({tblid:'I1',tblname:'api_output_info',enname:'ratio',DataType:'double'})]})
    expect(records('Base_TblField').find(row=>row['rowid']==='F1')).toMatchObject({enname:'token',DataType:'string'})
    expect(f.ds.getView('_Base_ParamList')!.hasEditingChanges('A1')).toBe(true)
  })
  it.each(['not loaded', 'unreadable'] as const)('blocks output reset with a %s baseline before sampling', async state => {
    const f = await interfaceFixture()
    if (state === 'unreadable') f.http.hiddenFields['Base_TblField'] = ['enname']
    f.select('I1')
    await f.tab('输出内容')
    const outputs = f.ds.getView('Base_TblField')!
    await vi.waitFor(() => expect(outputs.rows).toHaveLength(1))
    if (state === 'not loaded') outputs.resetState()
    await button(f.wrapper, '重新设置输出')!.trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain(state === 'not loaded' ? '请先完整读取当前接口的输出定义' : '输出定义字段不可读'))
    expect(f.http.invocations).toEqual([])
    expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.http.saves).toEqual([])
  })
  it('keeps the output when the original public parameter reference is unreadable', async () => {
    const f = await interfaceFixture()
    f.http.invocationResult = {replacement: true}
    f.http.hiddenFields['Base_Interface_PublicParam'] = ['outputfield']
    f.select('I1')
    await f.tab('输出内容')
    const outputs = f.ds.getView('Base_TblField')!
    await vi.waitFor(() => expect(outputs.rows).toHaveLength(1))
    await button(f.wrapper, '重新设置输出')!.trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('Base_Interface_PublicParam.outputfield不可读'))
    expect(outputs.rows.map(row => row['rowid'])).toEqual(['F1'])
    expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.http.invocations).toHaveLength(1)
    expect(f.http.saves).toEqual([])
  })
  it('keeps the existing type when its public parameter still references the output', async () => {
    const f = await interfaceFixture()
    f.http.invocationResult = {token: 1}
    f.select('I1')
    await f.tab('输出内容')
    const outputs = f.ds.getView('Base_TblField')!
    await vi.waitFor(() => expect(outputs.rows).toHaveLength(1))
    await button(f.wrapper, '重新设置输出')!.trigger('click')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('输出字段 token 已设置公共参数'))
    expect(outputs.getEditingPatch('F1')).toBeUndefined()
    expect(f.http.invocations).toHaveLength(1)
    expect(f.http.saves).toEqual([])
  })
  it('stages new outputs when the full query confirms an empty original definition', async () => {
    const f = await interfaceFixture()
    records('Base_TblField').splice(0)
    records('Base_Interface_PublicParam').splice(0)
    f.select('I1')
    await f.tab('输出内容')
    const outputs = f.ds.getView('Base_TblField')!
    await vi.waitFor(() => expect(outputs.countReported).toBe(true))
    expect(outputs.rows).toEqual([])
    await button(f.wrapper, '重新设置输出')!.trigger('click')
    await vi.waitFor(() => expect(outputs.rows.map(row => row['enname'])).toEqual(['token', 'expires', 'ratio']))
    expect(outputs.rows.every(row => row['tblid'] === 'I1')).toBe(true)
    expect(f.http.invocations).toHaveLength(1)
    expect(f.http.saves).toEqual([])
  })
  it('drops a confirmed sample when its interface changes during reference readback', async () => {
    const f = await interfaceFixture()
    f.select('I1')
    await f.tab('输出内容')
    const outputs = f.ds.getView('Base_TblField')!
    await vi.waitFor(() => expect(outputs.rows).toHaveLength(1))
    records('Base_Interface_PublicParam').splice(0)
    f.http.invocationResult = {replacement: true}
    let entered = false, release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Base_Interface_PublicParam') {entered = true; await gate}
    }
    try {
      await button(f.wrapper, '重新设置输出')!.trigger('click')
      await vi.waitFor(() => expect(entered).toBe(true))
      f.select('I2')
      await vi.waitFor(() => expect(outputs.rows.map(row => row['rowid'])).toEqual(['F2']))
      release()
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('当前接口已切换，未重新设置输出'))
      expect(outputs.rows.map(row => row['rowid'])).toEqual(['F2'])
      expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.ds.getView('InterfaceCallRequest')!.rows[0]).toMatchObject({interfaceId: 'I1', result: expect.stringContaining('replacement')})
      expect(f.http.invocations).toHaveLength(1)
      expect(f.http.saves).toEqual([])
    } finally {release()}
  })
  it('keeps all output fields untouched when one operation cannot be staged', async () => {
    const f = await interfaceFixture()
    f.http.denyAdd.add('Base_TblField')
    f.http.invocationResult = {token: 1, replacement: true}
    f.select('I1'); await f.tab('输出内容')
    const outputs = f.ds.getView('Base_TblField')!, calls = f.ds.getView('InterfaceCallRequest')!
    await vi.waitFor(() => expect(outputs.rows.map(row => row['rowid'])).toEqual(['F1']))
    await button(f.wrapper, '重新设置输出')!.trigger('click')
    await vi.waitFor(() => expect(calls.rows[0]).toMatchObject({interfaceId:'I1', result:expect.stringContaining('replacement')}), {timeout: 5_000})
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('当前查询不允许新增输出字段'), {timeout: 3_000})
    expect(outputs.getEditingPatch('F1')).toBeUndefined()
    expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(f.http.invocations).toHaveLength(1)
    expect(f.http.saves).toEqual([])
  })
  it('verifies the original output save without submitting the input draft',async()=>{
    const f=await interfaceFixture()
    f.select('I1');await flushPromises()
    await f.tab('输出内容')
    const outputs=f.ds.getView('Base_TblField')!,inputs=f.ds.getView('_Base_ParamList')!
    await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
    inputs.updateEditingValue('A1','pardesc','keep original input draft')
    await button(f.wrapper,'重新设置输出')!.trigger('click')
    await vi.waitFor(()=>expect(outputs.rows).toHaveLength(3))
    f.http.failAfterWrite=true
    await f.wrapper.find('.interface-output').findAll('button').find(item=>item.text()==='保存')!.trigger('click')
    await vi.waitFor(()=>expect(outputs.hasUnconfirmedSave).toBe(true))
    expect(button(f.wrapper,'撤销输出修改')!.attributes('disabled')).toBeDefined()
    const batchId = f.ds.saveJournal.batchId
    expect(batchId).toEqual(expect.any(String))
    expect(f.ds.saveJournal.views).toMatchObject([{tableName:'Base_TblField', viewId:'default', state:'unknown'}])
    expect(f.ds.saveJournal.completed).toBe(false)
    const beforeReadback = f.http.reads.length
    await button(f.wrapper,'核验原保存结果')!.trigger('click')
    await vi.waitFor(()=>expect(outputs.hasUnconfirmedSave).toBe(false))
    expect(f.http.saves.map(item=>item.table)).toEqual(['Base_TblField'])
    expect(f.http.reads.slice(beforeReadback).some(read=>read.table==='Base_TblField')).toBe(true)
    const savedOutputs = f.http.saves[0]!.added
    expect(savedOutputs.length).toBeGreaterThan(0)
    for (const saved of savedOutputs) {
      const recovered = outputs.rows.find(row => Object.is(row['rowid'], saved['rowid']))
      expect(recovered?.['enname']).toBe(saved['enname'])
    }
    expect(inputs.getEditingRow('A1')?.['pardesc']).toBe('keep original input draft')
    expect(inputs.hasEditingChanges('A1')).toBe(true)
    expect(f.ds.saveJournal.batchId).toBe(batchId)
    expect(f.ds.saveJournal.views).toMatchObject([{tableName:'Base_TblField', viewId:'default', state:'applied'}])
    expect(f.ds.saveJournal.completed).toBe(true)
  })
  it('refuses to reset outputs that would remove a field bound to a public parameter',async()=>{
    const f=await interfaceFixture();f.http.invocationResult={other:1};f.select('I1');await flushPromises()
    await f.tab('输出内容')
    const outputs=f.ds.getView('Base_TblField')!;await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
    await button(f.wrapper,'重新设置输出')!.trigger('click')
    await vi.waitFor(async()=>{await flushPromises();expect(f.wrapper.text()).toContain('输出字段 token 已设置公共参数')})
    expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false);expect(f.http.saves).toHaveLength(0)
  })
  it.each([{component:InterfacePage,scenario:API}])('provides its original deferred metadata host for $scenario',async({component,scenario})=>{
    const observed=new Set<PageRuntime>(),original=PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype,'load').mockImplementation(function(this:PageRuntime){observed.add(this);return original.call(this)})
    await mountAt(component,{providerId:'P1'})
    const runtime=[...observed].find(p=>p.getDataSet(scenario))!
    expect(runtime).toBeDefined();expect(runtime.getDataSet(META)).toBeUndefined()
    const ds=runtime.getDataSet(scenario)!,v=ds.getView('Base_TblField')!.createQueryView('host-proof')
    v.commitMode='staged';v.queryConfig={fields:['rowid','tblid','enname','DataType','IsPKey'],allPages:true};v.filterExpression={field:'tblid',operator:'eq',value:'I1'};await v.refresh()
    api.current.state.http.records['Base_Interface_PublicParam']=[]
    v.updateEditingValue('F1','enname','host_verified')
    expect((await ds.saveChanges({views:[{tableName:v.tableName,viewId:v.viewId}]})).success).toBe(true)
    expect(runtime.getDataSet(META)).toBeDefined()
  })
})

it.each(['qy_is_filter','qy_provider','qy_api'].flatMap(field=>[
  ['调用输出','调用',field],['输出内容','重新设置输出',field],
]))('FormData 保留字段冲突阻止%s的%s %s',async(tab,action,field)=>{
  records('Base_DataServiceInterface').find(row=>row['rowid']==='I1')!['RequestType']='FormData'
  records('_Base_ParamList').find(row=>row['pid']==='I1')!['parname']=` ${field} `
  const f=await interfaceFixture()
  f.select('I1')
  const calls=f.ds.getView('InterfaceCallRequest')!,outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(f.ds.getView('_Base_ParamList')!.rows).toHaveLength(1))
  await f.tab(tab)
  if(tab==='输出内容')await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  const original=outputs.rows.map(row=>row['enname'])
  f.http.invocationResult={unexpected:true}
  await button(f.wrapper,action)!.trigger('click')
  await flushPromises()
  expect(f.http.invocations).toHaveLength(0)
  expect(calls.rows).toEqual([])
  expect(calls.hasUnconfirmedSave).toBe(false)
  expect(outputs.rows.map(row=>row['enname'])).toEqual(original)
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain(field==='qy_is_filter'?'与结果过滤字段冲突':'与寻址字段冲突')
})

it.each([['Name','新令牌'],['LinkUrl','/token2']])('接口寻址保存前核公共参数并保留 %s 草稿',async(field,value)=>{
  const f=await interfaceFixture()
  f.select('I1')
  await flushPromises()
  f.interfaces.updateEditingValue('I1',field,value)
  await flushPromises()
  await button(f.wrapper,'保存')!.trigger('click')
  await vi.waitFor(()=>expect(f.wrapper.text()).toContain('原接口仍有公共参数引用'))
  expect(f.interfaces.getEditingRow('I1')?.[field]).toBe(value)
  expect(f.http.saves).toEqual([])
  expect(f.http.invocations).toEqual([])
  expect(f.interfaces.hasUnconfirmedSave).toBe(false)
})

it.each([
 {tab:'调用输出',action:'调用',RequestType:'Unknown',parzdtype:'string',testvalue:'ok',message:'请求类型'},
 {tab:'调用输出',action:'调用',RequestType:'Body',parzdtype:'object',testvalue:'[]',message:'JSON 对象'},
 {tab:'输出内容',action:'重新设置输出',RequestType:'Body',parzdtype:'array',testvalue:'{}',message:'JSON 数组'},
 {tab:'输出内容',action:'重新设置输出',RequestType:'FormData',parzdtype:'object',testvalue:'null',message:'JSON 对象'},
])('调用合同阻止 $action 派发 $RequestType $parzdtype 错形值',async({tab,action,RequestType,parzdtype,testvalue,message})=>{
  records('Base_DataServiceInterface').find(row=>row['rowid']==='I1')!['RequestType']=RequestType
  Object.assign(records('_Base_ParamList').find(row=>row['pid']==='I1')!,{parzdtype,testvalue})
  const f=await interfaceFixture()
  f.select('I1')
  const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!,outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  await f.tab(tab)
  if(tab==='输出内容')await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  const names=outputs.rows.map(row=>row['enname'])
  await button(f.wrapper,action)!.trigger('click')
  await flushPromises()
  expect(f.http.invocations).toEqual([])
  expect(calls.rows).toEqual([])
  expect(calls.hasUnconfirmedSave).toBe(false)
  expect(outputs.rows.map(row=>row['enname'])).toEqual(names)
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(f.http.saves).toEqual([])
  expect(f.wrapper.text()).toContain(message)
})

it.each([['调用输出','调用'],['输出内容','重新设置输出']])('调用寻址同提供方后到重名时停止%s的%s，消除重名后可手动重试',async(tab,action)=>{
  const f=await interfaceFixture()
  f.select('I1')
  const calls=f.ds.getView('InterfaceCallRequest')!,outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(f.ds.getView('_Base_ParamList')!.rows).toHaveLength(1))
  await f.tab(tab)
  if(tab==='输出内容')await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  const rows=records('Base_DataServiceInterface')
  rows.push({...rows.find(row=>row['rowid']==='I1')!,rowid:'I9'})
  // 控制定义查询，区分复查中的临时命令与明确拒绝后的清理结果。
  let entered=false,release=()=>{}
  const pending=new Promise<void>(resolve=>{release=resolve})
  f.http.beforeDefinitionRead=async table=>{
    if(table!=='Base_DataServiceInterface'||entered)return
    entered=true
    await pending
  }
  try{
    await button(f.wrapper,action)!.trigger('click')
    await vi.waitFor(()=>expect(entered).toBe(true))
    expect(calls.rows).toMatchObject([{interfaceId:'I1'}])
    expect(f.http.invocations).toEqual([])
  }finally{delete f.http.beforeDefinitionRead;release()}
  await vi.waitFor(()=>expect(f.wrapper.text()).toContain('接口寻址不唯一'))
  expect(f.http.invocations).toEqual([])
  expect(calls.hasUnconfirmedSave).toBe(false)
  expect(calls.rows).toEqual([])
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  rows.pop()
  await button(f.wrapper,action)!.trigger('click')
  await vi.waitFor(()=>expect(f.http.invocations).toHaveLength(1))
  expect(f.http.saves).toEqual([])
})

it.each(['切换提供方','路径不可读','输入变化'])('调用寻址复查期间%s时原命令不派发',async change=>{
  const f=await interfaceFixture()
  f.select('I1')
  const calls=f.ds.getView('InterfaceCallRequest')!,inputs=f.ds.getView('_Base_ParamList')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  await f.tab('调用输出')
  let checked=false
  f.http.beforeDefinitionRead=async table=>{
    if(table!=='Base_DataServiceInterface')return
    checked=true
    if(change==='切换提供方')f.interfaces.queryContext={...f.interfaces.queryContext,providerId:'P2'}
    if(change==='路径不可读')f.http.hiddenFields[table]=['LinkUrl']
    if(change==='输入变化')inputs.updateEditingValue('A1','testvalue','changed')
  }
  await button(f.wrapper,'调用')!.trigger('click')
  await vi.waitFor(()=>expect(checked).toBe(true))
  await vi.waitFor(()=>expect(calls.rows).toEqual([]))
  expect(f.http.invocations).toEqual([])
  expect(calls.hasUnconfirmedSave).toBe(false)
  expect(f.http.saves).toEqual([])
})

it.each([{}, {replacement:1}, {token:42,extra:'x'}])('输出采样缺少旧字段时不暂存删除、改型或新增 %#',async sample=>{
  const f=await interfaceFixture()
  records('Base_Interface_PublicParam').splice(0)
  const rows=records('Base_TblField')
  rows.push({...rows.find(row=>row['rowid']==='F1')!,rowid:'F3',enname:'optional'})
  f.http.invocationResult=sample
  f.select('I1')
  await f.tab('输出内容')
  const outputs=f.ds.getView('Base_TblField')!,calls=f.ds.getView('InterfaceCallRequest')!
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(2))
  await button(f.wrapper,'重新设置输出')!.trigger('click')
  await flushPromises()
  expect(outputs.rows.map(row=>row['rowid'])).toEqual(['F1','F3'])
  expect(outputs.hasEditingChanges()).toBe(false)
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(f.wrapper.text()).toContain('样本未覆盖')
  expect(f.wrapper.text()).toContain('optional')
  expect(JSON.parse(String(calls.currentRow?.['result']))).toEqual(sample)
  expect(f.http.invocations).toHaveLength(1)
  expect(f.http.saves).toEqual([])
})

it('输出采样复用原回执不重发，输入失效后只能明确重新调用',async()=>{
  const f=await interfaceFixture()
  f.select('I1')
  await f.tab('调用输出')
  const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!,outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  await button(f.wrapper,'调用')!.trigger('click')
  await vi.waitFor(()=>expect(calls.currentRow?.['result']).toContain('expires'))
  const original=calls.currentRow
  f.http.invocationResult={token:'ok',replacement:1}
  await f.tab('输出内容')
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  expect(f.wrapper.text()).toContain('会再次调用接口')
  confirmBox.mockClear()
  await button(f.wrapper,'采用上次结果')!.trigger('click')
  await vi.waitFor(()=>expect(outputs.rows.map(row=>row['enname'])).toEqual(['token','expires','ratio']))
  await vi.waitFor(()=>expect(button(f.wrapper,'撤销输出修改')!.attributes('disabled')).toBeUndefined())
  expect(confirmBox).not.toHaveBeenCalled()
  expect(calls.currentRow).toBe(original)
  expect(f.http.invocations).toHaveLength(1)
  await button(f.wrapper,'撤销输出修改')!.trigger('click')
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  const prior=inputs.rows[0]!['testvalue']
  inputs.updateEditingValue('A1','testvalue','changed')
  await flushPromises()
  expect(button(f.wrapper,'采用上次结果')!.attributes('disabled')).toBeDefined()
  inputs.updateEditingValue('A1','testvalue',prior)
  await flushPromises()
  expect(button(f.wrapper,'采用上次结果')!.attributes('disabled')).toBeDefined()
  expect(outputs.rows).toHaveLength(1)
  expect(f.http.invocations).toHaveLength(1)
  await button(f.wrapper,'重新设置输出')!.trigger('click')
  await vi.waitFor(()=>expect(outputs.rows.map(row=>row['enname'])).toEqual(['token','replacement']))
  expect(calls.currentRow).not.toBe(original)
  expect(f.http.invocations).toHaveLength(2)
  expect(f.http.saves).toEqual([])
})

it.each([['调用输出','调用'],['输出内容','重新设置输出']])('P19 参数复查在%s的%s前拒绝新增定义，保留草稿并允许重新核对',async(tab,action)=>{
  const f=await interfaceFixture()
  f.select('I1')
  const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  await f.tab(tab)
  if(tab==='输出内容')await vi.waitFor(()=>expect(f.ds.getView('Base_TblField')!.rows).toHaveLength(1))
  inputs.updateEditingValue('A1','testvalue','本次测试')
  const source=records('_Base_ParamList')
  source.push({...source.find(row=>row['parid']==='A1')!,parid:'A9',parname:'other'})
  await button(f.wrapper,action)!.trigger('click')
  await vi.waitFor(()=>expect(f.wrapper.text()).toContain('输入参数定义已变化'))
  expect(f.http.invocations).toHaveLength(0)
  expect(calls.rows).toEqual([])
  expect(calls.hasUnconfirmedSave).toBe(false)
  expect(inputs.getEditingRow('A1')?.['testvalue']).toBe('本次测试')
  source.pop()
  await button(f.wrapper,action)!.trigger('click')
  await vi.waitFor(()=>expect(f.http.invocations).toHaveLength(1))
  expect(f.http.saves).toHaveLength(0)
})
it.each(['parname','parzdtype','pid','parid'])('P19 参数复查期间撤回 %s 读取权限不调用',async field=>{
  const f=await interfaceFixture()
  f.select('I1')
  const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  await f.tab('调用输出')
  const original=inputs.rows[0]
  f.http.hiddenFieldsById['_Base_ParamList']={A1:[field]}
  await button(f.wrapper,'调用')!.trigger('click')
  await vi.waitFor(()=>expect(f.wrapper.text()).toContain(`_Base_ParamList.${field}不可读`))
  expect(f.http.invocations).toEqual([])
  expect(calls.rows).toEqual([])
  expect(calls.hasUnconfirmedSave).toBe(false)
  expect(inputs.rows[0]).toBe(original)
  expect(f.http.saves).toEqual([])
})

it.each(['受理','未知'])('P19 调用输出区分%s与外部终态',async outcome=>{
  const f=await interfaceFixture()
  f.select('I1')
  await f.tab('调用输出')
  const inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  f.http.invocationResult=outcome==='受理'?{accepted:true}:new Error('lost response')
  await button(f.wrapper,'调用')!.trigger('click')
  await vi.waitFor(()=>expect(f.http.invocations).toHaveLength(1))
  await flushPromises()
  if(outcome==='受理'){
    expect(calls.currentRow?.['result']).toContain('accepted')
    expect(f.wrapper.text()).toContain('外部处理和接收情况仍需核对')
    inputs.updateEditingValue('A1','testvalue','change')
    await vi.waitFor(()=>expect(f.wrapper.text()).not.toContain('外部处理和接收情况仍需核对'))
  }else{
    expect(calls.hasUnconfirmedSave).toBe(true)
    expect(f.wrapper.text()).toContain('放弃不会撤销外部操作')
    await f.tab('输出内容')
    expect(f.wrapper.text()).toContain('勿重复调用')
    expect(f.wrapper.text()).not.toContain('外部处理和接收情况仍需核对')
  }
  expect(f.http.invocations).toHaveLength(1)
})

it.each(['取消','接口','参数','过滤','参数改回','过滤改回','确认'])('P19 输出取样确认期间%s仅允许原目标和输入',async mode=>{
  const f=await interfaceFixture()
  f.select('I1')
  await f.tab('输出内容')
  const inputs=f.ds.getView('_Base_ParamList')!,outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(inputs.rows).toHaveLength(1))
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  inputs.updateEditingValue('A1','testvalue','private-input')
  let dispatched=-1
  confirmBox.mockClear().mockImplementationOnce(async()=>{
    dispatched=f.http.invocations.length
    if(mode==='取消')throw Error('cancel')
    if(mode==='接口')f.select('I2')
    if(mode==='参数')inputs.updateEditingValue('A1','testvalue','other')
    if(mode==='过滤')f.interfaces.updateEditingValue('I1','resultPath','$.new')
    if(mode==='参数改回'){
      inputs.updateEditingValue('A1','testvalue','other')
      inputs.updateEditingValue('A1','testvalue','private-input')
    }
    if(mode==='过滤改回'){
      const original=f.interfaces.getEditingRow('I1')?.['resultPath']
      f.interfaces.updateEditingValue('I1','resultPath','$.new')
      f.interfaces.updateEditingValue('I1','resultPath',original)
    }
    return 'confirm'
  })
  await button(f.wrapper,'重新设置输出')!.trigger('click')
  await flushPromises()
  expect(confirmBox).toHaveBeenCalledTimes(1)
  expect(dispatched).toBe(0)
  const message=confirmBox.mock.calls[0]?.[0]
  for(const value of ['P1','取令牌','I1','user','真实调用','业务变更'])expect(message).toContain(value)
  expect(message).not.toContain('private-input')
  if(mode==='确认')await vi.waitFor(()=>expect(outputs.rows).toHaveLength(3))
  expect(f.http.invocations).toHaveLength(mode==='确认'?1:0)
  if(mode!=='确认')expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  if(mode==='参数改回'||mode==='过滤改回'){
    expect(f.wrapper.text()).toContain('请重新确认')
    confirmBox.mockResolvedValueOnce('confirm')
    await button(f.wrapper,'重新设置输出')!.trigger('click')
    await vi.waitFor(()=>expect(outputs.rows).toHaveLength(3))
    expect(f.http.invocations).toHaveLength(1)
    expect(confirmBox).toHaveBeenCalledTimes(2)
  }
  expect(f.http.saves).toEqual([])
})
it.each(['',' bad','bad ','TOKEN','FRESH'])('P19 结果交付拒绝无效样本字段 %j，保留回执和其他草稿',async name=>{
  const f=await interfaceFixture()
  f.select('I1')
  await f.tab('输出内容')
  const outputs=f.ds.getView('Base_TblField')!,inputs=f.ds.getView('_Base_ParamList')!,calls=f.ds.getView('InterfaceCallRequest')!
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  inputs.updateEditingValue('A1','pardesc','keep')
  const sample={token:'ok',fresh:1,[name]:false}
  f.http.invocationResult=sample
  await button(f.wrapper,'重新设置输出')!.trigger('click')
  await flushPromises()
  expect(outputs.rows.map(row=>row['rowid'])).toEqual(['F1'])
  expect(outputs.hasEditingChanges()||outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(f.wrapper.text()).toContain('输出名称')
  expect(inputs.getEditingRow('A1')?.['pardesc']).toBe('keep')
  expect(JSON.parse(String(calls.currentRow?.['result']))).toEqual(sample)
  await button(f.wrapper,'采用上次结果')!.trigger('click')
  await flushPromises()
  expect(outputs.rows).toHaveLength(1)
  expect(f.http.invocations).toHaveLength(1)
  expect(f.http.saves).toEqual([])
})

it.each([' token','TOKEN'])('P19 结果交付在原定义存在 %j 时不另发取样',async name=>{
  const rows=records('Base_TblField')
  rows.push({...rows[0]!,rowid:'F3',enname:name})
  const f=await interfaceFixture()
  f.select('I1')
  await f.tab('输出内容')
  const outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(2))
  confirmBox.mockClear()
  await button(f.wrapper,'重新设置输出')!.trigger('click')
  await flushPromises()
  expect(confirmBox).not.toHaveBeenCalled()
  expect(f.http.invocations).toEqual([])
  expect(f.wrapper.text()).toContain('输出名称')
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
})

it('P19 结果交付由新实例按原接口读取新增输出键和类型，不借用原调用结果',async()=>{
  const f=await interfaceFixture()
  f.select('I1')
  await f.tab('输出内容')
  const outputs=f.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  f.http.invocationResult={token:'ok',amount:0,ratio:0.5}
  await button(f.wrapper,'重新设置输出')!.trigger('click')
  await vi.waitFor(()=>expect(outputs.rows).toHaveLength(3))
  await f.wrapper.find('.interface-output').findAll('button').find(item=>item.text()==='保存')!.trigger('click')
  await vi.waitFor(()=>expect(f.http.saves).toHaveLength(1))
  await flushPromises()
  const added=f.http.saves[0]!.added
  expect(added.map(row=>row['DataType'])).toEqual(['int','double'])
  vi.mocked(PageRuntime.prototype.load).mockRestore()
  const next=await interfaceFixture()
  expect(next.ds).not.toBe(f.ds)
  next.select('I1')
  await next.tab('输出内容')
  const read=next.ds.getView('Base_TblField')!
  await vi.waitFor(()=>expect(read.rows).toHaveLength(3))
  for(const row of added){
    expect(row['rowid']).toBeTruthy()
    const saved=read.rows.find(item=>read.getPkKey(item)===row['rowid'])
    expect(saved).toMatchObject({tblid:'I1',enname:row['enname'],DataType:row['DataType']})
  }
  const {default:BindingDialog}=await import('@/views/features/integration/api-management/ui/public-parameter-binding/api-public-parameter-binding-dialog.vue')
  const row=read.rows.find(item=>item['enname']==='ratio')!
  const actions=()=>next.wrapper.findAllComponents(RendererButton).filter(item=>item.props('label')==='设置公共参数')
  await vi.waitFor(()=>expect(actions()).toHaveLength(3))
  await actions()[read.rows.indexOf(row)]!.trigger('click')
  await vi.waitFor(()=>expect(next.wrapper.getComponent(BindingDialog).props()).toMatchObject({interfaceId:'I1',outputId:read.getPkKey(row)}))
  expect(read.currentRow).toBe(row)
  expect(next.ds.getView('InterfaceCallRequest')!.rows).toEqual([])
  expect(next.http.invocations).toHaveLength(1)
})
it.each(['成功','业务拒绝','传输异常'])('P19 同应用切换企业后迟到%s只留原命令待核，不干扰新企业复用',async outcome=>{
  const selectTenant=(tenant:string)=>api.current.service.readRequestScope.mockReturnValue({
    token:tenant,headers:{'X-AppId':'APP','tenant-id':tenant,'visit-tenant-id':tenant,'x-FirstFolder':tenant},
  })
  selectTenant('A')
  const first=await interfaceFixture()
  first.select('I1')
  await first.tab('调用输出')
  const old=first.ds.getView('InterfaceCallRequest')!
  await vi.waitFor(()=>expect(first.ds.getView('_Base_ParamList')!.rows).toHaveLength(1))
  first.http.invocationResult={token:'A-only',fromA:42}
  let release=()=>{}
  const wait=new Promise<void>(resolve=>{release=resolve})
  let pending=false
  const disconnect=first.http.interceptors.response.use({onResponse:async response=>{
    if(!isRecord(response.data)||!isRecord(response.data['Result'])||response.data['Result']['token']!=='A-only')return response
    pending=true
    await wait
    if(outcome==='业务拒绝')Object.assign(response.data,{Code:500,Message:'A-only 拒绝信息'})
    if(outcome==='传输异常')throw Error('A-only 传输信息')
    return response
  }})
  try{
    await button(first.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(pending).toBe(true))
    selectTenant('B')
    vi.mocked(PageRuntime.prototype.load).mockRestore()
    const second=await interfaceFixture()
    second.select('I1')
    await second.tab('调用输出')
    const current=second.ds.getView('InterfaceCallRequest')!
    await vi.waitFor(()=>expect(second.ds.getView('_Base_ParamList')!.rows).toHaveLength(1))
    second.http.invocationResult={token:'B-only',fromB:1}
    await button(second.wrapper,'调用')!.trigger('click')
    await vi.waitFor(()=>expect(current.currentRow?.['result']).toContain('B-only'))
    const receipt=current.currentRow
    release()
    await vi.waitFor(()=>expect(old.hasUnconfirmedSave).toBe(true))
    await flushPromises()
    expect(first.ds.saveJournal.views).toMatchObject([{tableName:'InterfaceCallRequest',state:'unknown'}])
    expect(old.rows[0]?.['result']).toBeFalsy()
    expect(first.wrapper.text()).toContain('请在原执行域核对原请求')
    expect(first.wrapper.text()).not.toContain('A-only')
    expect(second.wrapper.text()).not.toContain('A-only')
    expect(old.rows[0]?.['commandId']).not.toBe(receipt?.['commandId'])
    expect(current.currentRow).toBe(receipt)
    expect(current.hasUnconfirmedSave).toBe(false)
    await second.tab('输出内容')
    await button(second.wrapper,'采用上次结果')!.trigger('click')
    await vi.waitFor(()=>expect(second.ds.getView('Base_TblField')!.rows.map(row=>row['enname'])).toEqual(['token','fromB']))
    expect(second.http.invocations.map(request=>request.headers?.['tenant-id'])).toEqual(['A','B'])
    expect(second.http.invocations.every(request=>request.headers?.['X-AppId']==='APP')).toBe(true)
    expect(second.http.saves).toEqual([])
  }finally{release();disconnect()}
})
it.each([true, false])('路径同步区分原值和未绑定参数，保存核对公共引用 %s', async bound => {
  if (!bound) records('Base_Interface_PublicParam').splice(0)
  const f = await interfaceFixture()
  f.select('I1')
  await flushPromises()
  const inputs = {empty: null, enabled: false, count: 0, literal: ''}
  f.interfaces.updateEditingValue('I1', 'PathStr', JSON.stringify(inputs))
  f.interfaces.updateEditingValue('I1', 'LinkUrl', '/items/{empty}/{enabled}/{count}/{literal}/{toString}/{newKey}')
  await flushPromises()
  const expected = JSON.stringify({...inputs, toString: '', newKey: ''})
  expect(f.interfaces.getEditingRow('I1')?.['PathStr']).toBe(expected)
  await button(f.wrapper, '保存')!.trigger('click')
  if (bound) {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('API_INTERFACE_PUBLIC'))
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.invocations).toHaveLength(0)
    return
  }
  await vi.waitFor(() => expect(f.http.saves).toHaveLength(1))
  expect(f.http.saves[0]?.changed).toMatchObject([{rowid: 'I1', PathStr: expected}])
  expect(f.http.invocations).toHaveLength(0)
})
