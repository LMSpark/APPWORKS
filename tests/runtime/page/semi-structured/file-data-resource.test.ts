import {File as NodeFile} from 'node:buffer'
import {DataSet} from '@spark-appworks/spark-data'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import {HttpClientBase, type RequestConfig, type HttpResponse} from '@spark-appworks/spark-utils'
import {LowcodeDesignApi, LowcodeApiError,type LowcodeBinaryFileUploadReceipt} from '@/platform-adapters/api'
import {FILE_DATA_COLUMNS, FILE_DATA_RESOURCE_ID, FILE_DATA_TABLE, FILE_DATA_VIEWS, FileDataResource} from '@/platform-adapters/resources/semi-structured/file-data/file-data-resource'

import {config,flushPromises,mount} from '@vue/test-utils'
import {defineComponent,h} from 'vue'
import {createMemoryHistory,createRouter,RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {RendererTable,Spark,SparkPageRenderer,registerAllRenderers} from '@spark-appworks/spark-component'
import FileManager from '@/views/FileDataManager/FileManager/index.vue'
import {getVuePageEntry} from '@/registries/vue-page-registry'
import {provideTestPageService} from '../../../support/helpers/page-service-host'
import configText from '../../../../config/pages/semi-structured/file-manager/pagedata.json?raw'

const runtimeSource=vi.hoisted(()=>({dataSet:undefined as DataSet|undefined}))
vi.mock('@/platform-adapters/data-space/runtime',()=>({
  loadLowcodeRuntimeScenario:vi.fn(async()=>runtimeSource.dataSet),
}))

vi.mock('@spark-appworks/spark-app',async importOriginal=>({
  ...await importOriginal<typeof import('@spark-appworks/spark-app')>(),
  useSystemPageDirtySource:vi.fn(),
}))
function fixture(formalDataSet?:DataSet, assertCurrent: () => void = () => undefined) {
  const names = ['a.txt']
  const api = {
    readFileBytes: vi.fn(async () => new Uint8Array([0,255,42])),
    listFiles: vi.fn(async (input: {appType: string; folderPath: string}) => {
      expect(input).toEqual({appType: 'filedata', folderPath: ''})
      return names.map((name, index) => ({name, lastModified: 1769848151208 + index}))
    }),
    removeFile: vi.fn(async (input: {appType: string; customPath: string; fileName: string}, assertReady?: () => void) => {
      assertReady?.()
      expect(input).toMatchObject({appType: 'filedata', customPath: ''})
      names.splice(names.indexOf(input.fileName), 1)
    }),
  }
  const fileUpload = {
    uploadBinaryVersion: vi.fn(async (command: {file: File; scenarioId: string; fieldName: string; appType: string; customPath: string; assertReady?:()=>void}) => {
      command.assertReady?.()
      expect(command).toMatchObject({appType: 'filedata', customPath: '', fieldName: 'files', scenarioId: formalDataSet?.scenarioId ?? 'FILES'})
      names.push(command.file.name)
      const receipt: LowcodeBinaryFileUploadReceipt = {templatePath: `/NewApp/${command.file.name}`,
        locator: {appType: 'filedata', customPath: '', fileName: command.file.name, isCrossEnterprise: false}}
      return receipt
    }),
    verifyBinaryVersion: vi.fn(async () => undefined),
  }
  const dataSet = formalDataSet ?? DataSet.fromJson({scenarioId: 'FILES', tables: {
    [FILE_DATA_TABLE]: {resourceType: 'file', resourceId: FILE_DATA_RESOURCE_ID, columns: [...FILE_DATA_COLUMNS], views: FILE_DATA_VIEWS},
  }})
  const resource = new FileDataResource({api, fileUpload, assertCurrent})
  const view = dataSet.getView(FILE_DATA_TABLE, 'default')!
  for(const item of dataSet.getTable(FILE_DATA_TABLE)!.viewList)item.bindQueryExecutor(resource, {resource: {resourceType: 'file', resourceId: FILE_DATA_RESOURCE_ID}})
  return {api, fileUpload, dataSet, view}
}

// jsdom File 经 Node structuredClone 会丢失原型；浏览器结构化克隆保留 File，测试改用可克隆的原生 File。
beforeEach(() => {vi.stubGlobal('File', NodeFile)})
afterEach(() => {vi.unstubAllGlobals()})

describe('filedata DataView resource', () => {
  it('lists the filedata root as read-only rows', async () => {
    const {api, dataSet, view} = fixture()
    try {
      expect((await view.requestRefresh()).success).toBe(true)
      expect(view.rows).toMatchObject([{fileName: 'a.txt', path: 'filedata/a.txt'}])
      expect(String(view.rows[0]!['lastModified'])).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
      expect(view.fieldAccess(view.rows[0]!, 'fileName')).toMatchObject({read: 'visible', write: 'denied'})
      expect(()=>view.captureReadRow(view.rows[0]!, ['fileName','path'])()).not.toThrow()
      expect(api.listFiles).toHaveBeenCalledOnce()
    } finally {dataSet.destroy()}
  })

  it('reads exact download bytes only for the current formal directory row', async()=>{
    const {api,dataSet,view}=fixture()
    try{
      await view.refresh()
      const download=dataSet.getView(FILE_DATA_TABLE,'download')!
      download.queryContext={fileName:'missing.txt'}
      await download.refresh()
      expect(download.loadingError?.message).toContain('当前正式目录')
      expect(api.readFileBytes).not.toHaveBeenCalled()
      download.queryContext={fileName:'a.txt'}
      await download.refresh()
      const bytes=download.readSnapshot().rows[0]?.['content'] as Uint8Array
      expect(ArrayBuffer.isView(bytes)).toBe(true)
      expect(Array.from(bytes)).toEqual([0,255,42])
      expect(api.readFileBytes).toHaveBeenCalledWith({appType:'filedata',customPath:'',fileName:'a.txt'})
    }finally{dataSet.destroy()}
  })

  it('uploads the picked File, verifies its bytes and accepts the listed row', async () => {
    const {fileUpload, dataSet, view} = fixture()
    try {
      await view.requestRefresh()
      const file = new File(['smoke'], 'b.txt', {type: 'text/plain'})
      await view.addRow({content: file})
      const result = await view.saveChanges()
      expect(result.success).toBe(true)
      expect(fileUpload.uploadBinaryVersion).toHaveBeenCalledOnce()
      expect(fileUpload.verifyBinaryVersion).toHaveBeenCalledOnce()
      await view.refresh()
      expect(view.rows.map(row => row['fileName'])).toEqual(['a.txt', 'b.txt'])
    } finally {dataSet.destroy()}
  })

  it('does not issue a success receipt while the target is still present after RemoveFile', async () => {
    const {api, dataSet, view} = fixture()
    try {
      api.removeFile.mockResolvedValueOnce(undefined)
      await view.requestRefresh()
      await view.removeRow('a.txt')
      await expect(view.saveChanges()).rejects.toThrow('删除后仍出现在目录中')
      expect(view.hasUnconfirmedSave).toBe(true)
      await expect(view.saveChanges()).rejects.toThrow('删除后仍出现在目录中')
      expect(api.removeFile).toHaveBeenCalledOnce()
      expect(api.listFiles).toHaveBeenCalledTimes(3)
    } finally {dataSet.destroy()}
  })

  it('recovers the original uploaded bytes after ACK without another upload',async()=>{
    const {fileUpload,dataSet,view}=fixture()
    try{
      fileUpload.verifyBinaryVersion.mockRejectedValueOnce(new Error('read unavailable'))
      await view.refresh()
      await view.addRow({content:new File(['sample'],'b.txt')})
      await expect(view.saveChanges()).rejects.toThrow('read unavailable')
      expect(view.hasUnconfirmedSave).toBe(true)
      expect((await view.saveChanges()).success).toBe(true)
      expect(fileUpload.uploadBinaryVersion).toHaveBeenCalledOnce()
      expect(fileUpload.verifyBinaryVersion).toHaveBeenCalledTimes(2)
      expect(view.hasUnconfirmedSave).toBe(false)
    }finally{dataSet.destroy()}
  })

  it('holds an upload without its original ACK and never retries or guesses the filename',async()=>{
    const {api,fileUpload,dataSet,view}=fixture()
    try{
      fileUpload.uploadBinaryVersion.mockImplementationOnce(async command=>{
        command.assertReady?.()
        throw new Error('ACK lost')
      })
      await view.refresh()
      await view.addRow({content:new File(['sample'],'b.txt')})
      await expect(view.saveChanges()).rejects.toThrow('ACK lost')
      expect(view.hasUnconfirmedSave).toBe(true)
      await expect(view.saveChanges()).rejects.toThrow('缺少正式文件定位')
      expect(fileUpload.uploadBinaryVersion).toHaveBeenCalledOnce()
      expect(fileUpload.verifyBinaryVersion).not.toHaveBeenCalled()
      expect(api.listFiles).toHaveBeenCalledOnce()
    }finally{dataSet.destroy()}
  })

  it('deletes a listed file through RemoveFile', async () => {
    const {api, dataSet, view} = fixture()
    try {
      await view.requestRefresh()
      await view.removeRow('a.txt')
      expect((await view.saveChanges()).success).toBe(true)
      expect(api.removeFile).toHaveBeenCalledWith({appType: 'filedata', customPath: '', fileName: 'a.txt'}, expect.any(Function))
      await view.refresh()
      expect(view.rows).toEqual([])
    } finally {dataSet.destroy()}
  })
})

async function mountFormalFileManager(file?:File){
  const formal=DataSet.fromJson(JSON.parse(configText))
  const resource=fixture(formal),{dataSet}=resource
  runtimeSource.dataSet=dataSet
  registerAllRenderers()
  const stubs=config.global.stubs
  const activeStubs={...stubs}
  for(const key of ['SparkComponentRenderer','spark-component-renderer','el-table','el-table-column'])delete activeStubs[key]
  config.global.stubs=activeStubs
  const path = '/FileDataManager/FileManager/index'
  const registered = getVuePageEntry(path)
  if (!registered?.navigationId || !registered.dataSpaceId) throw new Error('文件管理缺少正式导航或场景登记')
  const {title, navigationId, dataSpaceId} = registered
  expect(dataSpaceId).toBe(formal.scenarioId)
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, applicationPathPrefix: '/apps/:projectId', pageComponent: FileManager,
    componentMap: {[path]: FileManager}, loadNavigation: async () => ({id: 'root', title: 'app', projectId: 'app', childPlacement: 'header',
      items: [{id: navigationId, title, itemKind: 'system-page', path, blueprintScenarioId: dataSpaceId}]})})
  await dynamic.registerRoutes()
  await router.push(`/apps/app${path}`)
  expect(router.currentRoute.value.meta).toMatchObject({nodeId: navigationId, blueprintScenarioId: dataSpaceId})
  const confirm:{resolve?:(value:boolean)=>void}={}
  const messages=vi.fn()
  const wrapper=mount(defineComponent({setup(){
    const service=provideTestPageService(router)
    service.showConfirm=()=>new Promise(resolve=>{confirm.resolve=resolve})
    service.showMessage=messages
    service.browseFiles=async()=>file?[{file,name:file.name,lastModified:file.lastModified,type:file.type,size:file.size}]:[]
    return()=>h(RouterView)
  }}),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  const close=()=>{wrapper.unmount();config.global.stubs=stubs;runtimeSource.dataSet=undefined;if(!dataSet.destroyed)dataSet.destroy()}
  try{
    await vi.waitFor(()=>expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true))
    expect(wrapper.getComponent(SparkPageRenderer).props('pageRuntime')?.getDataSet(formal.scenarioId!)).toBe(dataSet)
    const remove=()=>wrapper.getComponent(RendererTable).get('tbody tr').findAll('button').find(button=>button.text()==='删除')!
    await vi.waitFor(()=>expect(remove().text()).toBe('删除'))
    return {...resource,wrapper,remove,confirm,messages,close}
  }catch(cause){close();throw cause}
}

it('downloads through the host page service instead of creating a browser anchor', async()=>{
  const downloadFile=vi.fn(async(_options:{fileName:string;bytes:Uint8Array})=>{})
  const clicked:HTMLAnchorElement[]=[]
  const browserClick=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){clicked.push(this)})
  const formal=DataSet.fromJson(JSON.parse(configText))
  const resource=fixture(formal),{dataSet}=resource
  runtimeSource.dataSet=dataSet
  registerAllRenderers()
  const stubs=config.global.stubs
  const activeStubs={...stubs}
  for(const key of ['SparkComponentRenderer','spark-component-renderer','el-table','el-table-column'])delete activeStubs[key]
  config.global.stubs=activeStubs
  const path = '/FileDataManager/FileManager/index'
  const registered = getVuePageEntry(path)
  if (!registered?.navigationId || !registered.dataSpaceId) throw new Error('文件管理缺少正式导航或场景登记')
  const {title, navigationId, dataSpaceId} = registered
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, applicationPathPrefix: '/apps/:projectId', pageComponent: FileManager,
    componentMap: {[path]: FileManager}, loadNavigation: async () => ({id: 'root', title: 'app', projectId: 'app', childPlacement: 'header',
      items: [{id: navigationId, title, itemKind: 'system-page', path, blueprintScenarioId: dataSpaceId}]})})
  await dynamic.registerRoutes()
  await router.push(`/apps/app${path}`)
  const wrapper=mount(defineComponent({setup(){
    const service=provideTestPageService(router)
    service.downloadFile=downloadFile
    return()=>h(RouterView)
  }}),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try{
    await vi.waitFor(()=>expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true))
    const download=()=>wrapper.getComponent(RendererTable).get('tbody tr').findAll('button').find(button=>button.text()==='下载')!
    await vi.waitFor(()=>expect(download().text()).toBe('下载'))
    await download().trigger('click')
    await vi.waitFor(()=>expect(downloadFile).toHaveBeenCalledOnce())
    const downloaded = downloadFile.mock.calls[0]?.[0]
    if (!downloaded) throw new Error('downloadFile was not called')
    expect(downloaded).toEqual({fileName:'a.txt', bytes:expect.any(Uint8Array)})
    expect(Array.from(downloaded.bytes)).toEqual([0,255,42])
    expect(clicked).toHaveLength(0)
  }finally{
    browserClick.mockRestore()
    wrapper.unmount()
    config.global.stubs=stubs
    runtimeSource.dataSet=undefined
    if(!dataSet.destroyed)dataSet.destroy()
  }
})

it('consumes the file catalog tool and verifies the original row again after confirming deletion', async()=>{
  const {wrapper,view,api,dataSet,remove,confirm,messages,close}=await mountFormalFileManager()
  try{
    const createObjectURL=vi.fn((_blob:Blob)=>'blob:file-download-test')
    const revokeObjectURL=vi.fn()
    const browserURL=URL
    vi.stubGlobal('URL',class extends browserURL {
      static override createObjectURL=createObjectURL
      static override revokeObjectURL=revokeObjectURL
    })
    const clicked:HTMLAnchorElement[]=[]
    const browserClick=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){clicked.push(this)})
    try{
      const buttons=()=>wrapper.getComponent(RendererTable).get('tbody tr').findAll('button')
      await buttons().find(button=>button.text()==='下载')!.trigger('click')
      await vi.waitFor(()=>expect(clicked).toHaveLength(1))
      expect(clicked[0]?.download).toBe('a.txt')
      expect(clicked[0]?.href).toBe('blob:file-download-test')
      const blob=createObjectURL.mock.calls[0]![0]
      const bytes=await new Promise<ArrayBuffer>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result as ArrayBuffer)
        reader.onerror=()=>reject(reader.error)
        reader.readAsArrayBuffer(blob)
      })
      expect(Array.from(new Uint8Array(bytes))).toEqual([0,255,42])
      expect(api.readFileBytes).toHaveBeenCalledOnce()
      await vi.waitFor(()=>expect(revokeObjectURL).toHaveBeenCalledWith('blob:file-download-test'),{timeout:2000})
    }finally{browserClick.mockRestore()}
    await remove().trigger('click')
    expect(confirm.resolve).toBeDefined()
    await view.refresh()
    confirm.resolve!(true)
    await flushPromises()
    expect(api.removeFile).not.toHaveBeenCalled()
    delete confirm.resolve
    const deleteOriginal=api.removeFile.getMockImplementation()!
    api.removeFile.mockImplementationOnce(async input=>{
      await deleteOriginal(input)
      throw new Error('receipt lost')
    })
    await remove().trigger('click')
    expect(confirm.resolve).toBeDefined()
    confirm.resolve!(true)
    await vi.waitFor(()=>expect(api.removeFile).toHaveBeenCalledOnce())
    await vi.waitFor(()=>expect(view.hasUnconfirmedSave).toBe(true))
    const verify=()=>wrapper.findAll('button').find(button=>button.text()==='核验原文件操作')
    await vi.waitFor(()=>expect(verify()).toBeDefined())
    const ordinary=vi.spyOn(dataSet,'saveChanges'),localSave=vi.spyOn(view,'saveChanges'),verifyBatch=vi.spyOn(dataSet,'verifySaveJournalAndRead')
    await verify()!.trigger('click')
    await vi.waitFor(()=>expect(view.hasUnconfirmedSave).toBe(false))
    expect(ordinary).not.toHaveBeenCalled()
    expect(localSave).not.toHaveBeenCalled()
    expect(verifyBatch).toHaveBeenCalledOnce()
    expect(view.rows).toEqual([])
    expect(api.removeFile).toHaveBeenCalledOnce()
    await vi.waitFor(()=>expect(messages).toHaveBeenCalledWith('原文件操作已确认','success'))
  }finally{close()}
})

it.each(['upload','delete'] as const)('reports zero dispatch when the %s draft is withdrawn',async operation=>{
  const f=await mountFormalFileManager(new File(['sample'],'b.txt'))
  try{
    const readCount=f.api.listFiles.mock.calls.length
    if(operation==='upload'){
      const add=f.view.addRow.bind(f.view)
      vi.spyOn(f.view,'addRow').mockImplementationOnce(async row=>{
        const staged=await add(row)
        f.view.discardPendingChanges()
        return staged
      })
      await f.wrapper.findAll('button').find(button=>button.text()==='上传')!.trigger('click')
    }else{
      const remove=f.view.removeRow.bind(f.view)
      vi.spyOn(f.view,'removeRow').mockImplementationOnce(async key=>{
        const staged=await remove(key)
        f.view.discardPendingChanges([key])
        return staged
      })
      await f.remove().trigger('click')
      f.confirm.resolve!(true)
    }
    await flushPromises()
    expect(f.messages).toHaveBeenCalledWith(expect.stringMatching(/未提交|没有已确认/),'error')
    expect(f.messages).not.toHaveBeenCalledWith(expect.anything(),'success')
    expect(f.api.removeFile).not.toHaveBeenCalled()
    expect(f.fileUpload.uploadBinaryVersion).not.toHaveBeenCalled()
    expect(f.api.listFiles).toHaveBeenCalledTimes(readCount)
  }finally{f.close()}
})

it.each(['upload','delete'] as const)('keeps the confirmed %s when the subsequent directory read fails',async operation=>{
  const f=await mountFormalFileManager(new File(['sample'],'b.txt'))
  try{
    const read=f.api.listFiles.getMockImplementation()!,before=f.api.listFiles.mock.calls.length
    f.api.listFiles.mockImplementationOnce(read).mockRejectedValueOnce(new Error('目录暂不可读'))
    if(operation==='upload')await f.wrapper.findAll('button').find(button=>button.text()==='上传')!.trigger('click')
    else{await f.remove().trigger('click');f.confirm.resolve!(true)}
    await vi.waitFor(()=>expect(f.messages).toHaveBeenCalledWith(expect.stringContaining('文件操作已确认，但目录回读失败'),'error'))
    expect(f.api.listFiles).toHaveBeenCalledTimes(before+2)
    expect(f.fileUpload.uploadBinaryVersion).toHaveBeenCalledTimes(operation==='upload'?1:0)
    expect(f.api.removeFile).toHaveBeenCalledTimes(operation==='delete'?1:0)
    expect(f.view.hasUnconfirmedSave).toBe(false)
    await f.view.requestRefresh({defer:false})
    expect(f.view.rows.map(row=>row['fileName'])).toEqual(operation==='upload'?['a.txt','b.txt']:[])
    expect(f.fileUpload.uploadBinaryVersion).toHaveBeenCalledTimes(operation==='upload'?1:0)
    expect(f.api.removeFile).toHaveBeenCalledTimes(operation==='delete'?1:0)
  }finally{f.close()}
})

it('verifies an acknowledged upload by the original batch without uploading again',async()=>{
  const f=await mountFormalFileManager(new File(['sample'],'b.txt'))
  try{
    f.fileUpload.verifyBinaryVersion.mockRejectedValueOnce(new Error('原字节暂不可读'))
    await f.wrapper.findAll('button').find(button=>button.text()==='上传')!.trigger('click')
    await vi.waitFor(()=>expect(f.view.hasUnconfirmedSave).toBe(true))
    const original=f.dataSet.saveJournal.batchId
    const verify=vi.spyOn(f.dataSet,'verifySaveJournalAndRead'),ordinary=vi.spyOn(f.dataSet,'saveChanges')
    await f.wrapper.findAll('button').find(button=>button.text()==='核验原文件操作')!.trigger('click')
    await vi.waitFor(()=>expect(f.messages).toHaveBeenCalledWith('原文件操作已确认','success'))
    expect(verify).toHaveBeenCalledWith({batchId:original,receiptViews:[f.view],readbackViews:[]})
    expect(ordinary).not.toHaveBeenCalled()
    expect(f.fileUpload.uploadBinaryVersion).toHaveBeenCalledOnce()
    expect(f.fileUpload.verifyBinaryVersion).toHaveBeenCalledTimes(2)
    expect(f.view.rows.map(row=>row['fileName'])).toEqual(['a.txt','b.txt'])
  }finally{f.close()}
})

it.each(['upload','delete'])('keeps a rejected %s out of verification even when the directory later changes',async operation=>{
  const {api,fileUpload,view,dataSet}=fixture()
  try{
    await view.refresh()
    const refusal=new LowcodeApiError(403,'denied')
    if(operation==='delete'){
      await view.removeRow('a.txt')
      api.removeFile.mockRejectedValueOnce(refusal)
    }else{
      await view.addRow({content:new File(['sample'],'b.txt')})
      fileUpload.uploadBinaryVersion.mockImplementationOnce(async command=>{command.assertReady?.();throw refusal})
    }
    await expect(view.saveChanges()).rejects.toThrow('denied')
    expect(view.hasUnconfirmedSave).toBe(false)
    view.discardPendingChanges()
    api.listFiles.mockResolvedValueOnce([{name:'b.txt',lastModified:1769848151210}])
    await view.refresh()
    expect(view.rows).toMatchObject([{fileName:'b.txt'}])
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(api.removeFile).toHaveBeenCalledTimes(operation==='delete'?1:0)
    expect(fileUpload.uploadBinaryVersion).toHaveBeenCalledTimes(operation==='upload'?1:0)
    expect(fileUpload.verifyBinaryVersion).not.toHaveBeenCalled()
  }finally{dataSet.destroy()}
})

it.each([true, false])('文件删除在发送前复核原目录，拦截期间失效 %s', async stale => {
  let current = true
  const {api, view, dataSet} = fixture(undefined, () => {
    if (!current) throw new Error('目录已失效')
  })
  const sent: RequestConfig[] = []
  class DirectoryTransport extends HttpClientBase {
    protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
      sent.push(config)
      return {data: {Code: 200, Result: []}, status: 200, statusText: 'OK', headers: {}}
    }
  }
  const http = new DirectoryTransport()
  http.interceptors.request.use({onRequest: config => {current = !stale; return config}})
  const design = new LowcodeDesignApi({http, readScope: () => ({token: 'test', headers: {}})})
  api.removeFile.mockImplementationOnce(design.removeFile.bind(design))
  try {
    await view.refresh()
    await view.removeRow('a.txt')
    if (!stale) {
      api.listFiles.mockResolvedValueOnce([])
      expect((await view.saveChanges()).success).toBe(true)
      expect(sent.map(request => request.url)).toEqual(['/api/File/RemoveFile', '/api/File/list'])
      return
    }
    await expect(view.saveChanges()).rejects.toThrow()
    expect(api.removeFile).toHaveBeenCalledOnce()
    expect(sent).toHaveLength(0)
    current = true
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(view.dirtyTracking.pendingDeleteIds.has('a.txt')).toBe(true)
  } finally {dataSet.destroy()}
})

it('does not retry deletion when only its follow-up listing was refused',async()=>{
  const {api,view,dataSet}=fixture()
  try{
    await view.refresh()
    await view.removeRow('a.txt')
    api.removeFile.mockRejectedValueOnce(Object.assign(new LowcodeApiError(403,'listing denied'),{fileResourceMutationMayHaveApplied:true}))
    await expect(view.saveChanges()).rejects.toThrow('listing denied')
    expect(view.hasUnconfirmedSave).toBe(true)
    api.listFiles.mockResolvedValueOnce([])
    expect((await view.saveChanges()).success).toBe(true)
    expect(api.removeFile).toHaveBeenCalledOnce()
  }finally{dataSet.destroy()}
})

it.each(['removed','relisted','denied'] as const)('expires the download snapshot with the original directory result (%s)',async mode=>{
  const {api,fileUpload,dataSet,view}=fixture()
  try{
    await view.refresh()
    const download=dataSet.getView(FILE_DATA_TABLE,'download')!
    download.queryContext={fileName:'a.txt'}
    const bytes=()=>{
      const value=download.readSnapshot().rows[0]?.['content']
      if(!ArrayBuffer.isView(value))throw new Error('missing bytes')
      return Array.from(new Uint8Array(value.buffer,value.byteOffset,value.byteLength))
    }
    for(let pass=0;pass<2;pass++){
      await download.refresh()
      expect(bytes()).toEqual([0,255,42])
    }
    if(mode==='removed')api.listFiles.mockResolvedValueOnce([])
    if(mode==='denied')api.listFiles.mockRejectedValueOnce(new LowcodeApiError(403,'directory denied'))
    await view.refresh()
    expect(()=>download.readSnapshot()).toThrow()
    if(mode!=='relisted'){
      await download.refresh()
      expect(download.loadingError).toBeTruthy()
      expect(api.readFileBytes).toHaveBeenCalledTimes(2)
      await view.refresh()
    }
    api.readFileBytes.mockResolvedValueOnce(new Uint8Array([3]))
    await download.refresh()
    expect(bytes()).toEqual([3])
    expect(api.readFileBytes).toHaveBeenCalledTimes(3)
    expect(fileUpload.uploadBinaryVersion).not.toHaveBeenCalled()
    expect(api.removeFile).not.toHaveBeenCalled()
  }finally{dataSet.destroy()}
})

it('downloads twice through the catalog page and refuses a third read after access is revoked',async()=>{
  const f=await mountFormalFileManager()
  const createObjectURL=vi.fn(()=>'blob:original')
  const clicked=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>undefined)
  const browserURL=URL
  vi.stubGlobal('URL',class extends browserURL {
    static override createObjectURL=createObjectURL
    static override revokeObjectURL=vi.fn()
  })
  try{
    const open=()=>f.wrapper.getComponent(RendererTable).get('tbody tr').findAll('button').find(button=>button.text()==='下载')!.trigger('click')
    for(let pass=1;pass<=2;pass++){
      await open()
      await vi.waitFor(()=>expect(clicked).toHaveBeenCalledTimes(pass))
      expect(()=>f.dataSet.getView(FILE_DATA_TABLE,'download')!.readSnapshot()).toThrow()
    }
    f.api.readFileBytes.mockRejectedValueOnce(new LowcodeApiError(403,'file denied'))
    await open()
    await vi.waitFor(()=>expect(f.messages).toHaveBeenCalledWith(expect.stringContaining('file denied'),'error'))
    expect(f.api.readFileBytes).toHaveBeenCalledTimes(3)
    expect(createObjectURL).toHaveBeenCalledTimes(2)
    expect(clicked).toHaveBeenCalledTimes(2)
    expect(f.fileUpload.uploadBinaryVersion).not.toHaveBeenCalled()
    expect(f.api.removeFile).not.toHaveBeenCalled()
  }finally{clicked.mockRestore();f.close()}
})
